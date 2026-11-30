use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use quick_xml::events::Event;
use quick_xml::{Reader, XmlVersion};
use reqwest::cookie::{CookieStore, Jar};
use reqwest::Client;
use std::sync::Arc;
use std::time::Duration;

use crate::vault::VaultError;

const DEFAULT_BASE_URL: &str = "https://lastpass.com";
const USER_AGENT: &str = "LastPass-CLI/1.6.0";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HttpSessionInfo {
    pub token: String,
    pub session_id: String,
    pub private_key_enc: String,
    pub accts_version: String,
    pub uid: String,
    pub url_encryption: bool,
    pub url_logging: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HttpLoginResult {
    Ok(HttpSessionInfo),
    OtpRequired {
        cause: String,
        prompt: String,
    },
    OutOfBandRequired {
        outofband_type: String,
        outofband_name: String,
        retry_id: String,
        prompt: String,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OutOfBandMode<'a> {
    None,
    /// Premier appel après `outofbandrequired` : déclenche l'envoi du Push sur l'appareil mobile.
    TriggerPush,
    /// Appels de suivi avec le `retryid` retourné par le serveur.
    RetryPush { retry_id: &'a str },
}

#[derive(Debug, Clone)]
pub struct HttpLoginParams<'a> {
    pub username: &'a str,
    pub login_hash: &'a str,
    pub iterations: u32,
    pub otp: Option<&'a str>,
    pub device_uuid: Option<&'a str>,
    pub outofband: OutOfBandMode<'a>,
}

#[derive(Clone)]
pub struct LastPassHttpClient {
    client: Client,
    jar: Arc<Jar>,
    base_url: String,
}

impl LastPassHttpClient {
    pub fn new() -> Result<Self, VaultError> {
        Self::with_base_url(DEFAULT_BASE_URL)
    }

    pub fn with_base_url(base_url: &str) -> Result<Self, VaultError> {
        let jar = Arc::new(Jar::default());
        let client = Client::builder()
            .cookie_provider(jar.clone())
            .https_only(base_url.starts_with("https://"))
            .user_agent(USER_AGENT)
            .connect_timeout(Duration::from_secs(15))
            .timeout(Duration::from_secs(45))
            .build()
            .map_err(|e| VaultError::Io(format!("Initialisation client HTTP impossible : {e}")))?;

        Ok(Self {
            client,
            jar,
            base_url: base_url.trim_end_matches('/').to_string(),
        })
    }

    pub async fn fetch_iterations(&self, email: &str) -> Result<u32, VaultError> {
        let url = format!("{}/iterations.php", self.base_url);
        let normalized = email.trim().to_lowercase();
        let resp = self
            .client
            .post(&url)
            .form(&[("email", normalized.as_str())])
            .send()
            .await
            .map_err(|e| VaultError::CommandFailed(format!("Erreur réseau iterations.php : {e}")))?;

        if !resp.status().is_success() {
            return Err(VaultError::CommandFailed(format!(
                "iterations.php a retourné HTTP {}",
                resp.status()
            )));
        }

        let text = resp
            .text()
            .await
            .map_err(|e| VaultError::ParseError(format!("Lecture iterations.php échouée : {e}")))?;
        let iterations: u32 = text.trim().parse().map_err(|_| {
            VaultError::ParseError(format!("Nombre d'itérations invalide : {}", text.trim()))
        })?;
        if iterations == 0 {
            return Err(VaultError::ParseError(
                "Le serveur a retourné 0 itérations PBKDF2.".into(),
            ));
        }
        Ok(iterations)
    }

    pub async fn login(&self, params: HttpLoginParams<'_>) -> Result<HttpLoginResult, VaultError> {
        let url = format!("{}/login.php", self.base_url);
        let normalized = params.username.trim().to_lowercase();
        let iterations_str = params.iterations.to_string();

        let mut form: Vec<(&str, String)> = vec![
            ("method", "cli".into()),
            ("xml", "1".into()),
            ("username", normalized),
            ("hash", params.login_hash.to_string()),
            ("iterations", iterations_str),
            ("includeprivatekeyenc", "1".into()),
            ("outofbandsupported", "1".into()),
        ];

        if let Some(uuid) = params.device_uuid.filter(|s| !s.trim().is_empty()) {
            form.push(("uuid", uuid.trim().to_string()));
        }
        if let Some(otp) = params.otp.filter(|s| !s.trim().is_empty()) {
            form.push(("otp", otp.trim().to_string()));
        }
        match params.outofband {
            OutOfBandMode::None => {}
            OutOfBandMode::TriggerPush => {
                form.push(("outofbandrequest", "1".into()));
            }
            OutOfBandMode::RetryPush { retry_id } => {
                form.push(("outofbandrequest", "1".into()));
                form.push(("outofbandretry", "1".into()));
                if !retry_id.trim().is_empty() {
                    form.push(("outofbandretryid", retry_id.trim().to_string()));
                }
            }
        }

        let resp = self
            .client
            .post(&url)
            .form(&form)
            .send()
            .await
            .map_err(|e| VaultError::CommandFailed(format!("Erreur réseau login.php : {e}")))?;

        if resp.status() == reqwest::StatusCode::TOO_MANY_REQUESTS {
            let retry_after = resp
                .headers()
                .get(reqwest::header::RETRY_AFTER)
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.trim().parse::<u64>().ok())
                .unwrap_or(8);
            return Err(VaultError::CommandFailed(format!(
                "RATE_LIMITED:{retry_after}"
            )));
        }

        if !resp.status().is_success() {
            return Err(VaultError::CommandFailed(format!(
                "login.php a retourné HTTP {}",
                resp.status()
            )));
        }

        let resp_url = resp.url().clone();
        let xml = resp
            .text()
            .await
            .map_err(|e| VaultError::ParseError(format!("Lecture réponse login.php : {e}")))?;
        let parsed = parse_login_xml(&xml)?;
        if let HttpLoginResult::Ok(ref info) = parsed {
            if !info.session_id.is_empty() {
                let has_phpsessid = self
                    .jar
                    .cookies(&resp_url)
                    .and_then(|v| v.to_str().ok().map(|s| s.contains("PHPSESSID=")))
                    .unwrap_or(false);
                if !has_phpsessid {
                    self.jar.add_cookie_str(
                        &format!("PHPSESSID={}; Path=/; Secure", info.session_id),
                        &resp_url,
                    );
                }
            }
        }
        Ok(parsed)
    }

    pub async fn trust_device(
        &self,
        token: &str,
        device_uuid: &str,
        trust_label: &str,
    ) -> Result<(), VaultError> {
        let url = format!("{}/trust.php", self.base_url);
        let resp = self
            .client
            .post(&url)
            .form(&[
                ("token", token),
                ("uuid", device_uuid),
                ("trustlabel", trust_label),
            ])
            .send()
            .await
            .map_err(|e| VaultError::CommandFailed(format!("Erreur réseau trust.php : {e}")))?;

        if !resp.status().is_success() {
            return Err(VaultError::CommandFailed(format!(
                "trust.php a retourné HTTP {}",
                resp.status()
            )));
        }
        Ok(())
    }

    pub async fn fetch_vault_blob(&self) -> Result<Vec<u8>, VaultError> {
        let url = format!(
            "{}/getaccts.php?mobile=1&b64=1&hash=0.0&hasplugin=4.1.0&requestsrc=cli",
            self.base_url
        );
        let resp = self
            .client
            .get(&url)
            .send()
            .await
            .map_err(|e| VaultError::CommandFailed(format!("Erreur téléchargement coffre : {e}")))?;

        if !resp.status().is_success() {
            return Err(VaultError::CommandFailed(format!(
                "getaccts.php a retourné HTTP {}",
                resp.status()
            )));
        }

        let bytes = resp
            .bytes()
            .await
            .map_err(|e| VaultError::ParseError(format!("Lecture blob impossible : {e}")))?;

        decode_blob_payload(&bytes)
    }

    pub async fn check_revision(&self, current_version: &str) -> Result<Option<String>, VaultError> {
        let url = format!(
            "{}/login_check.php?accts_version={}",
            self.base_url, current_version
        );
        let resp = self
            .client
            .get(&url)
            .send()
            .await
            .map_err(|e| VaultError::CommandFailed(format!("Erreur login_check.php : {e}")))?;

        if !resp.status().is_success() {
            return Err(VaultError::NotLoggedIn);
        }

        let xml = resp
            .text()
            .await
            .map_err(|e| VaultError::ParseError(format!("Lecture login_check.php : {e}")))?;
        Ok(parse_login_check_version(&xml))
    }

    pub async fn logout(&self) -> Result<(), VaultError> {
        let url = format!("{}/logout.php", self.base_url);
        let _ = self
            .client
            .post(&url)
            .form(&[("mobile", "1"), ("noredirect", "1")])
            .send()
            .await;
        Ok(())
    }

    pub fn raw_client(&self) -> &Client {
        &self.client
    }

    pub fn base_url(&self) -> &str {
        &self.base_url
    }
}

pub fn decode_blob_payload(bytes: &[u8]) -> Result<Vec<u8>, VaultError> {
    if bytes.starts_with(b"LPAV") {
        return Ok(bytes.to_vec());
    }

    let cleaned: Vec<u8> = bytes
        .iter()
        .copied()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();

    if cleaned.is_empty() {
        return Err(VaultError::ParseError("Blob LastPass vide.".into()));
    }

    BASE64
        .decode(&cleaned)
        .map_err(|e| VaultError::ParseError(format!("Décodage base64 du blob échoué : {e}")))
}

pub fn parse_login_xml(xml: &str) -> Result<HttpLoginResult, VaultError> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(true);

    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(ref e)) | Ok(Event::Empty(ref e)) => {
                let name = e.name();
                if name.as_ref() == "ok" {
                    let mut info = HttpSessionInfo {
                        token: String::new(),
                        session_id: String::new(),
                        private_key_enc: String::new(),
                        accts_version: String::new(),
                        uid: String::new(),
                        url_encryption: false,
                        url_logging: false,
                    };
                    for attr in e.attributes().flatten() {
                        let key = attr.key.as_ref();
                        let val = attr
                            .normalized_value(XmlVersion::Implicit1_0)
                            .map(|c| c.into_owned())
                            .unwrap_or_default();
                        match key {
                            "token" => info.token = val,
                            "sessionid" => info.session_id = val,
                            "privatekeyenc" => info.private_key_enc = val,
                            "accts_version" => info.accts_version = val,
                            "uid" => info.uid = val,
                            "url_encryption" => info.url_encryption = val == "1",
                            "url_logging" => info.url_logging = val == "1",
                            _ => {}
                        }
                    }
                    return Ok(HttpLoginResult::Ok(info));
                } else if name.as_ref() == "error" {
                    let mut cause = String::new();
                    let mut message = String::new();
                    let mut oob_type = String::new();
                    let mut oob_name = String::new();
                    let mut retry_id = String::new();

                    for attr in e.attributes().flatten() {
                        let key = attr.key.as_ref();
                        let val = attr
                            .normalized_value(XmlVersion::Implicit1_0)
                            .map(|c| c.into_owned())
                            .unwrap_or_default();
                        match key {
                            "cause" => cause = val,
                            "message" => message = val,
                            "outofbandtype" => oob_type = val,
                            "outofbandname" => oob_name = val,
                            "retryid" => retry_id = val,
                            _ => {}
                        }
                    }

                    return map_login_error(&cause, &message, &oob_type, &oob_name, &retry_id);
                }
            }
            Ok(Event::Eof) => break,
            Err(e) => {
                return Err(VaultError::ParseError(format!(
                    "XML login.php invalide : {e}"
                )))
            }
            _ => {}
        }
        buf.clear();
    }

    Err(VaultError::ParseError(
        "Réponse XML login.php inattendue (ni <ok> ni <error>).".into(),
    ))
}

fn map_login_error(
    cause: &str,
    message: &str,
    oob_type: &str,
    oob_name: &str,
    retry_id: &str,
) -> Result<HttpLoginResult, VaultError> {
    let lower_cause = cause.to_lowercase();
    let display_msg = if message.trim().is_empty() {
        cause.to_string()
    } else {
        message.to_string()
    };

    if lower_cause == "outofbandrequired" {
        let prompt = if !oob_name.is_empty() {
            format!("Notification Push envoyée vers {oob_name}. Approuvez sur votre appareil ou saisissez un code à 6 chiffres.")
        } else {
            "Notification Push LastPass Authenticator envoyée. Approuvez sur votre téléphone ou saisissez un code à 6 chiffres.".to_string()
        };
        return Ok(HttpLoginResult::OutOfBandRequired {
            outofband_type: oob_type.to_string(),
            outofband_name: oob_name.to_string(),
            retry_id: retry_id.to_string(),
            prompt,
        });
    }

    if lower_cause == "googleauthrequired"
        || lower_cause == "otprequired"
        || lower_cause == "microsoftauthrequired"
        || lower_cause == "yubikeyrestricted"
        || lower_cause == "multifactorresponsefailed"
    {
        let prompt = match lower_cause.as_str() {
            "googleauthrequired" | "microsoftauthrequired" => {
                "Saisissez le code à 6 chiffres de votre application d'authentification.".into()
            }
            "yubikeyrestricted" => "Touchez votre clé YubiKey ou saisissez le code OTP.".into(),
            "multifactorresponsefailed" => {
                "Code 2FA invalide ou expiré. Réessayez avec un nouveau code.".into()
            }
            _ => display_msg,
        };
        return Ok(HttpLoginResult::OtpRequired {
            cause: cause.to_string(),
            prompt,
        });
    }

    if lower_cause == "invalidpassword"
        || lower_cause == "unknownemail"
        || lower_cause == "password"
        || lower_cause == "incorrect"
    {
        return Err(VaultError::InvalidCredentials(display_msg));
    }

    Err(VaultError::CommandFailed(display_msg))
}

fn parse_login_check_version(xml: &str) -> Option<String> {
    let mut reader = Reader::from_str(xml);
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(ref e)) | Ok(Event::Empty(ref e)) => {
                if e.name().as_ref() == "ok" {
                    for attr in e.attributes().flatten() {
                        if attr.key.as_ref() == "accts_version" {
                            return attr
                                .normalized_value(XmlVersion::Implicit1_0)
                                .ok()
                                .map(|c| c.into_owned());
                        }
                    }
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_ok_login_xml() {
        let xml = r#"<response><ok uid="12345" sessionid="sess" token="csrf_tok" accts_version="42" privatekeyenc="abc123" url_encryption="1" url_logging="0"/></response>"#;
        let res = parse_login_xml(xml).expect("parse ok");
        assert_eq!(
            res,
            HttpLoginResult::Ok(HttpSessionInfo {
                token: "csrf_tok".into(),
                session_id: "sess".into(),
                private_key_enc: "abc123".into(),
                accts_version: "42".into(),
                uid: "12345".into(),
                url_encryption: true,
                url_logging: false,
            })
        );
    }

    #[test]
    fn parses_totp_and_push_2fa_xml() {
        let totp_xml = r#"<response><error cause="googleauthrequired" message="Google Authenticator code required"/></response>"#;
        let totp = parse_login_xml(totp_xml).expect("parse totp");
        assert!(matches!(totp, HttpLoginResult::OtpRequired { .. }));

        let push_xml = r#"<response><error cause="outofbandrequired" outofbandtype="lastpassauth" outofbandname="iPhone" retryid="retry_99" message="Approve push"/></response>"#;
        let push = parse_login_xml(push_xml).expect("parse push");
        assert_eq!(
            push,
            HttpLoginResult::OutOfBandRequired {
                outofband_type: "lastpassauth".into(),
                outofband_name: "iPhone".into(),
                retry_id: "retry_99".into(),
                prompt: "Notification Push envoyée vers iPhone. Approuvez sur votre appareil ou saisissez un code à 6 chiffres.".into(),
            }
        );
    }

    #[test]
    fn parses_invalid_credentials_error() {
        let xml = r#"<response><error cause="invalidpassword" message="Invalid password"/></response>"#;
        let err = parse_login_xml(xml).unwrap_err();
        assert!(matches!(err, VaultError::InvalidCredentials(_)));
    }
}
