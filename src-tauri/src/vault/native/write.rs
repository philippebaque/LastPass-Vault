use quick_xml::events::Event;
use quick_xml::{Reader, XmlVersion};
use zeroize::Zeroizing;

use super::blob::{ParsedAccount, ParsedShare};
use super::crypto::{encrypt_aes256_cbc_b64, MasterKey};
use super::http::LastPassHttpClient;
use crate::vault::{CreateItemRequest, UpdateItemRequest, VaultError};

pub struct WriteContext<'a> {
    pub http: &'a LastPassHttpClient,
    pub token: &'a str,
    pub master_key: &'a MasterKey,
    pub shares: &'a [ParsedShare],
    pub url_encryption: bool,
    pub url_logging: bool,
}

#[derive(Debug, Clone)]
pub struct WriteTarget<'a> {
    pub share: Option<&'a ParsedShare>,
    pub grouping: String,
    pub key: &'a [u8; 32],
}

/// Résout le dossier cible (coffre personnel ou dossier partagé `SHAR`) et la clé AES correspondante.
pub fn resolve_write_target<'a>(
    group_input: &str,
    master_key: &'a MasterKey,
    shares: &'a [ParsedShare],
) -> Result<WriteTarget<'a>, VaultError> {
    let clean = group_input.trim().trim_matches(['/', '\\']);
    if clean.is_empty() {
        return Ok(WriteTarget {
            share: None,
            grouping: String::new(),
            key: master_key.as_bytes(),
        });
    }

    for share in shares {
        if clean == share.name {
            if share.readonly {
                return Err(VaultError::CommandFailed(format!(
                    "Le dossier partagé « {} » est en lecture seule.",
                    share.name
                )));
            }
            return Ok(WriteTarget {
                share: Some(share),
                grouping: String::new(),
                key: share.key.as_bytes(),
            });
        }
        let prefix_bs = format!("{}\\", share.name);
        let prefix_fs = format!("{}/", share.name);
        if let Some(sub) = clean
            .strip_prefix(&prefix_bs)
            .or_else(|| clean.strip_prefix(&prefix_fs))
        {
            if share.readonly {
                return Err(VaultError::CommandFailed(format!(
                    "Le dossier partagé « {} » est en lecture seule.",
                    share.name
                )));
            }
            return Ok(WriteTarget {
                share: Some(share),
                grouping: sub.trim().to_string(),
                key: share.key.as_bytes(),
            });
        }
    }

    Ok(WriteTarget {
        share: None,
        grouping: clean.to_string(),
        key: master_key.as_bytes(),
    })
}

pub fn build_create_form(
    ctx: &WriteContext<'_>,
    req: &CreateItemRequest,
) -> Result<Vec<(String, String)>, VaultError> {
    let target = resolve_write_target(&req.group, ctx.master_key, ctx.shares)?;
    let url_plain = if req.is_secure_note {
        "http://sn".to_string()
    } else {
        req.url.trim().to_string()
    };
    let username_plain = if req.is_secure_note { "" } else { &req.username };
    let password_plain = if req.is_secure_note { "" } else { &req.password };

    let name_enc = encrypt_aes256_cbc_b64(target.key, req.name.trim())?;
    let group_enc = encrypt_aes256_cbc_b64(target.key, &target.grouping)?;
    let user_enc = encrypt_aes256_cbc_b64(target.key, username_plain)?;
    let pass_enc = Zeroizing::new(encrypt_aes256_cbc_b64(target.key, password_plain)?);
    let note_enc = Zeroizing::new(encrypt_aes256_cbc_b64(target.key, &req.note)?);
    let url_hex = hex::encode(url_plain.as_bytes());
    let url_param = if ctx.url_encryption && !req.is_secure_note {
        encrypt_aes256_cbc_b64(target.key, &url_plain)?
    } else {
        url_hex.clone()
    };

    let mut form = vec![
        ("extjs".into(), "1".into()),
        ("token".into(), ctx.token.to_string()),
        ("method".into(), "cli".into()),
        ("aid".into(), "0".into()),
        ("name".into(), name_enc),
        ("grouping".into(), group_enc),
        ("url".into(), url_param),
        ("username".into(), user_enc),
        ("password".into(), pass_enc.to_string()),
        ("extra".into(), note_enc.to_string()),
        ("pwprotect".into(), "off".into()),
    ];

    if ctx.url_logging {
        form.push(("recordUrl".into(), url_hex));
    }
    if let Some(share) = target.share {
        form.push(("sharedfolderid".into(), share.id.clone()));
    }

    Ok(form)
}

pub fn build_update_form(
    ctx: &WriteContext<'_>,
    current: &ParsedAccount,
    req: &UpdateItemRequest,
) -> Result<Vec<(String, String)>, VaultError> {
    // Si l'utilisateur ne change pas le groupe affiché d'une entrée dans un sous-dossier partagé,
    // `current.share` + `current.group` reconstituent le chemin complet du dossier partagé.
    let target = if !current.share.is_empty()
        && req.group.trim() == current.group
        && !req.group.trim().starts_with(&current.share)
    {
        let share = ctx
            .shares
            .iter()
            .find(|s| Some(&s.id) == current.share_id.as_ref() || s.name == current.share)
            .ok_or_else(|| {
                VaultError::ParseError("Dossier partagé d'origine introuvable.".into())
            })?;
        if share.readonly {
            return Err(VaultError::CommandFailed(format!(
                "Le dossier partagé « {} » est en lecture seule.",
                share.name
            )));
        }
        WriteTarget {
            share: Some(share),
            grouping: current.group.clone(),
            key: share.key.as_bytes(),
        }
    } else {
        resolve_write_target(&req.group, ctx.master_key, ctx.shares)?
    };

    let url_plain = if current.is_secure_note {
        "http://sn".to_string()
    } else {
        req.url.trim().to_string()
    };
    let username_plain = if current.is_secure_note {
        ""
    } else {
        &req.username
    };
    let password_plain = if current.is_secure_note {
        ""
    } else {
        &req.password
    };

    let name_enc = encrypt_aes256_cbc_b64(target.key, req.name.trim())?;
    let group_enc = encrypt_aes256_cbc_b64(target.key, &target.grouping)?;
    let user_enc = encrypt_aes256_cbc_b64(target.key, username_plain)?;
    let pass_enc = Zeroizing::new(encrypt_aes256_cbc_b64(target.key, password_plain)?);
    let note_enc = Zeroizing::new(encrypt_aes256_cbc_b64(target.key, &req.note)?);
    let url_hex = hex::encode(url_plain.as_bytes());
    let url_param = if ctx.url_encryption && !current.is_secure_note {
        encrypt_aes256_cbc_b64(target.key, &url_plain)?
    } else {
        url_hex.clone()
    };

    let mut form = vec![
        ("extjs".into(), "1".into()),
        ("token".into(), ctx.token.to_string()),
        ("method".into(), "cli".into()),
        ("aid".into(), current.id.clone()),
        ("name".into(), name_enc),
        ("grouping".into(), group_enc),
        ("url".into(), url_param),
        ("username".into(), user_enc),
        ("password".into(), pass_enc.to_string()),
        ("extra".into(), note_enc.to_string()),
        (
            "pwprotect".into(),
            if current.pwprotect { "on" } else { "off" }.into(),
        ),
        ("fav".into(), if current.favorite { "1" } else { "0" }.into()),
    ];

    if ctx.url_logging {
        form.push(("recordUrl".into(), url_hex));
    }

    let orig_share_id = current.share_id.as_deref();
    let target_share_id = target.share.map(|s| s.id.as_str());

    if orig_share_id != target_share_id {
        form.push((
            "origsharedfolderid".into(),
            orig_share_id.unwrap_or("0").to_string(),
        ));
        form.push((
            "sharedfolderid".into(),
            target_share_id.unwrap_or("0").to_string(),
        ));
    } else if let Some(sid) = target_share_id {
        form.push(("sharedfolderid".into(), sid.to_string()));
    }

    Ok(form)
}

pub fn build_delete_form(
    token: &str,
    current: &ParsedAccount,
    url_logging: bool,
) -> Vec<(String, String)> {
    let mut form = vec![
        ("extjs".into(), "1".into()),
        ("delete".into(), "1".into()),
        ("aid".into(), current.id.clone()),
        ("token".into(), token.to_string()),
    ];
    if let Some(ref sid) = current.share_id {
        form.push(("sharedfolderid".into(), sid.clone()));
    }
    if url_logging && !current.url.is_empty() {
        form.push(("recordUrl".into(), hex::encode(current.url.as_bytes())));
    }
    form
}

pub async fn post_show_website(
    http: &LastPassHttpClient,
    form: &[(String, String)],
) -> Result<(), VaultError> {
    let url = format!("{}/show_website.php", http.base_url());
    let resp = http
        .raw_client()
        .post(&url)
        .form(form)
        .send()
        .await
        .map_err(|e| VaultError::CommandFailed(format!("Erreur réseau show_website.php : {e}")))?;

    if !resp.status().is_success() {
        return Err(VaultError::CommandFailed(format!(
            "show_website.php a retourné HTTP {}",
            resp.status()
        )));
    }

    let body = resp
        .text()
        .await
        .map_err(|e| VaultError::ParseError(format!("Lecture réponse show_website.php : {e}")))?;
    parse_write_response(&body)
}

fn sanitized_preview(s: &str) -> String {
    s.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(180)
        .collect()
}

pub fn parse_write_response(body: &str) -> Result<(), VaultError> {
    let trimmed = body.trim();
    // `show_website.php` retourne fréquemment un corps vide en HTTP 200 lors d'un succès
    // (comportement accepté tel quel par `lastpass-cli` avant resynchronisation du coffre).
    if trimmed.is_empty() {
        return Ok(());
    }

    let mut reader = Reader::from_str(trimmed);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut saw_ok = false;
    let mut response_rc: Option<String> = None;

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(ref e)) => {
                let tag = e.name();
                if tag.as_ref() == "error" {
                    return Err(VaultError::CommandFailed(extract_error_message(
                        e,
                        Some(&mut reader),
                        trimmed,
                    )));
                } else {
                    handle_non_error_tag(e, &mut saw_ok, &mut response_rc)?;
                }
            }
            Ok(Event::Empty(ref e)) => {
                let tag = e.name();
                if tag.as_ref() == "error" {
                    return Err(VaultError::CommandFailed(extract_error_message(
                        e,
                        None,
                        trimmed,
                    )));
                } else {
                    handle_non_error_tag(e, &mut saw_ok, &mut response_rc)?;
                }
            }
            Ok(Event::Eof) => break,
            Err(e) => {
                return Err(VaultError::ParseError(format!(
                    "XML show_website.php invalide ({e}) : {}",
                    sanitized_preview(trimmed)
                )));
            }
            _ => {}
        }
        buf.clear();
    }

    if saw_ok {
        Ok(())
    } else if let Some(rc) = response_rc {
        Err(VaultError::CommandFailed(format!(
            "Échec LastPass (rc={rc}) : {}",
            sanitized_preview(trimmed)
        )))
    } else {
        Err(VaultError::ParseError(format!(
            "Réponse inattendue de show_website.php : {}",
            sanitized_preview(trimmed)
        )))
    }
}

fn extract_error_message(
    e: &quick_xml::events::BytesStart<'_>,
    reader: Option<&mut Reader<&[u8]>>,
    raw_trimmed: &str,
) -> String {
    let mut msg = String::new();
    let mut cause = String::new();
    let mut reason = String::new();
    let mut code = String::new();
    let mut other_attrs = Vec::new();

    for attr in e.attributes().flatten() {
        let key_str = attr.key.as_ref();
        let val = attr
            .normalized_value(XmlVersion::Implicit1_0)
            .map(|c| c.into_owned())
            .unwrap_or_default();
        if val.is_empty() {
            continue;
        }
        match key_str {
            "message" | "msg" => msg = val,
            "cause" => cause = val,
            "reason" | "error" => reason = val,
            "code" | "rc" => code = val,
            _ => other_attrs.push(format!("{key_str}={val}")),
        }
    }

    let mut inner_text = String::new();
    if let Some(r) = reader {
        let mut inner_buf = Vec::new();
        loop {
            match r.read_event_into(&mut inner_buf) {
                Ok(Event::Text(t)) => {
                    let s = t.trim();
                    if !s.is_empty() {
                        if !inner_text.is_empty() {
                            inner_text.push(' ');
                        }
                        inner_text.push_str(s);
                    }
                }
                Ok(Event::CData(c)) => {
                    let s = c.trim();
                    if !s.is_empty() {
                        if !inner_text.is_empty() {
                            inner_text.push(' ');
                        }
                        inner_text.push_str(s);
                    }
                }
                Ok(Event::End(end)) if end.name().as_ref() == "error" => break,
                Ok(Event::Eof) | Err(_) => break,
                _ => {}
            }
            inner_buf.clear();
        }
    }

    for candidate in [&msg, &cause, &reason, &inner_text] {
        if !candidate.is_empty() {
            return candidate.clone();
        }
    }
    if !code.is_empty() {
        return format!("Erreur LastPass (code={code})");
    }
    if !other_attrs.is_empty() {
        return format!("Erreur LastPass ({})", other_attrs.join(", "));
    }
    format!(
        "Échec de l'opération LastPass ({})",
        sanitized_preview(raw_trimmed)
    )
}

fn handle_non_error_tag(
    e: &quick_xml::events::BytesStart<'_>,
    saw_ok: &mut bool,
    response_rc: &mut Option<String>,
) -> Result<(), VaultError> {
    let tag = e.name();
    if tag.as_ref() == "result" {
        let mut msg = String::new();
        let mut err = String::new();
        for attr in e.attributes().flatten() {
            let val = attr
                .normalized_value(XmlVersion::Implicit1_0)
                .map(|c| c.into_owned())
                .unwrap_or_default();
            match attr.key.as_ref() {
                "msg" => msg = val,
                "error" => err = val,
                _ => {}
            }
        }
        if !err.is_empty() {
            return Err(VaultError::CommandFailed(err));
        }
        if msg == "accountadded"
            || msg == "accountupdated"
            || msg == "accountdeleted"
            || msg == "ok"
        {
            *saw_ok = true;
        }
    } else if tag.as_ref() == "ok" {
        *saw_ok = true;
    } else if tag.as_ref() == "lastpass" || tag.as_ref() == "response" {
        for attr in e.attributes().flatten() {
            if attr.key.as_ref() == "rc" {
                let val = attr
                    .normalized_value(XmlVersion::Implicit1_0)
                    .map(|c| c.into_owned())
                    .unwrap_or_default();
                if val.eq_ignore_ascii_case("ok") {
                    *saw_ok = true;
                } else if !val.is_empty() {
                    *response_rc = Some(val);
                }
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::native::crypto::{decrypt_aes256_b64, derive_master_key, ShareKey};

    fn mk_share(id: &str, name: &str, key_byte: u8, readonly: bool) -> ParsedShare {
        ParsedShare {
            id: id.into(),
            name: name.into(),
            key: ShareKey::from_bytes([key_byte; 32]),
            readonly,
            key_source: "rsa",
        }
    }

    #[test]
    fn create_and_update_forms_encrypt_with_matching_key() {
        let master = derive_master_key("alice@example.com", "pw", 10).unwrap();
        let shares = vec![
            mk_share("900", "Shared-Equipe", 0x33, false),
            mk_share("901", "Shared-RO", 0x44, true),
        ];
        let http = LastPassHttpClient::new().unwrap();
        let ctx = WriteContext {
            http: &http,
            token: "tok123",
            master_key: &master,
            shares: &shares,
            url_encryption: false,
            url_logging: false,
        };

        // 1. Création dans coffre personnel
        let form = build_create_form(
            &ctx,
            &CreateItemRequest {
                name: "GitHub".into(),
                group: "Dev\\Rust".into(),
                username: "alice".into(),
                password: "secret-password".into(),
                url: "https://github.com".into(),
                note: "Mon compte".into(),
                is_secure_note: false,
            },
        )
        .expect("create form");

        let find = |k: &str| form.iter().find(|(fk, _)| fk == k).map(|(_, v)| v.as_str()).unwrap();
        assert_eq!(find("aid"), "0");
        assert_eq!(find("token"), "tok123");
        assert_eq!(find("method"), "cli");
        assert!(form.iter().all(|(fk, _)| fk != "save_all"));
        assert_eq!(
            decrypt_aes256_b64(master.as_bytes(), find("name")).unwrap(),
            "GitHub"
        );
        assert_eq!(
            decrypt_aes256_b64(master.as_bytes(), find("grouping")).unwrap(),
            "Dev\\Rust"
        );
        assert_eq!(
            decrypt_aes256_b64(master.as_bytes(), find("password")).unwrap(),
            "secret-password"
        );
        assert_eq!(
            String::from_utf8(hex::decode(find("url")).unwrap()).unwrap(),
            "https://github.com"
        );

        // 2. Création dans dossier partagé -> chiffrée avec ShareKey et sharedfolderid=900
        let shared_form = build_create_form(
            &ctx,
            &CreateItemRequest {
                name: "AWS".into(),
                group: "Shared-Equipe\\Infra".into(),
                username: "ops".into(),
                password: "aws-secret".into(),
                url: "https://aws.amazon.com".into(),
                note: "".into(),
                is_secure_note: false,
            },
        )
        .expect("shared create form");
        let sfind = |k: &str| shared_form.iter().find(|(fk, _)| fk == k).map(|(_, v)| v.as_str()).unwrap();
        assert_eq!(sfind("sharedfolderid"), "900");
        assert_eq!(
            decrypt_aes256_b64(&[0x33u8; 32], sfind("grouping")).unwrap(),
            "Infra"
        );
        assert_eq!(
            decrypt_aes256_b64(&[0x33u8; 32], sfind("password")).unwrap(),
            "aws-secret"
        );
        assert_eq!(sfind("extra"), "");

        // 3. url_encryption + url_logging activés
        let enc_ctx = WriteContext {
            http: &http,
            token: "tok123",
            master_key: &master,
            shares: &shares,
            url_encryption: true,
            url_logging: true,
        };
        let enc_form = build_create_form(
            &enc_ctx,
            &CreateItemRequest {
                name: "Linear".into(),
                group: "".into(),
                username: "alice".into(),
                password: "pw".into(),
                url: "https://linear.app".into(),
                note: "".into(),
                is_secure_note: false,
            },
        )
        .expect("url encrypted create form");
        let efind = |k: &str| enc_form.iter().find(|(fk, _)| fk == k).map(|(_, v)| v.as_str()).unwrap();
        assert_eq!(
            decrypt_aes256_b64(master.as_bytes(), efind("url")).unwrap(),
            "https://linear.app"
        );
        assert_eq!(
            String::from_utf8(hex::decode(efind("recordUrl")).unwrap()).unwrap(),
            "https://linear.app"
        );

        // 4. Refus dossier partagé lecture seule
        let ro_err = build_create_form(
            &ctx,
            &CreateItemRequest {
                name: "Test".into(),
                group: "Shared-RO".into(),
                username: "u".into(),
                password: "p".into(),
                url: "https://x.com".into(),
                note: "".into(),
                is_secure_note: false,
            },
        )
        .unwrap_err();
        assert!(matches!(ro_err, VaultError::CommandFailed(_)));
    }

    #[test]
    fn parses_show_website_xml_responses() {
        assert!(parse_write_response("").is_ok());
        assert!(parse_write_response("   \n").is_ok());
        assert!(parse_write_response(r#"<lastpass rc="OK"/>"#).is_ok());
        assert!(parse_write_response(r#"<lastpass><result msg="accountadded" aid="555"/></lastpass>"#).is_ok());
        assert!(parse_write_response(r#"<lastpass><result msg="accountupdated"/></lastpass>"#).is_ok());
        assert!(parse_write_response(r#"<lastpass><result msg="accountdeleted"/></lastpass>"#).is_ok());
        assert!(parse_write_response(r#"<response><error message="Bad token"/></response>"#).is_err());
        let inner_err = parse_write_response(r#"<response><error>Invalid CSRF token</error></response>"#).unwrap_err();
        assert!(inner_err.to_string().contains("Invalid CSRF token"));
        assert!(parse_write_response(r#"<html><body>Login</body></html>"#).is_err());
    }
}
