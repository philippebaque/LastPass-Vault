use super::{
    AuthStatus, CreateItemRequest, CustomField, LoginOutcome, LoginRequest, ProviderKind, SyncMode,
    UpdateItemRequest, VaultError, VaultItemDetail, VaultItemSummary, VaultProvider,
};
use async_trait::async_trait;
use serde::Deserialize;
use std::io::{BufRead, BufReader, Write};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::UnixListener;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

pub const ASKPASS_SOCK_ENV: &str = "LPASS_MAC_ASKPASS_SOCK";

pub struct LpassCliProvider {
    binary: PathBuf,
}

impl LpassCliProvider {
    pub fn new() -> Result<Self, VaultError> {
        let binary = find_lpass_binary().ok_or(VaultError::CliNotFound)?;
        Ok(Self { binary })
    }

    async fn run_lpass(&self, args: &[&str], stdin_data: Option<&str>) -> Result<String, VaultError> {
        let mut cmd = Command::new(&self.binary);
        cmd.args(args)
            .env("LPASS_DISABLE_PINENTRY", "1")
            .env("LPASS_AGENT_TIMEOUT", "3600")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        if stdin_data.is_some() {
            cmd.stdin(Stdio::piped());
        } else {
            cmd.stdin(Stdio::null());
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| VaultError::Io(format!("Impossible de lancer lpass : {e}")))?;

        if let Some(data) = stdin_data {
            if let Some(mut stdin) = child.stdin.take() {
                stdin
                    .write_all(data.as_bytes())
                    .await
                    .map_err(|e| VaultError::Io(format!("Échec d'écriture stdin : {e}")))?;
                stdin
                    .shutdown()
                    .await
                    .map_err(|e| VaultError::Io(format!("Échec fermeture stdin : {e}")))?;
            }
        }

        let output = tokio::time::timeout(Duration::from_secs(45), child.wait_with_output())
            .await
            .map_err(|_| VaultError::CommandFailed("Délai dépassé lors de l'appel à lpass.".into()))?
            .map_err(|e| VaultError::Io(format!("Erreur d'attente lpass : {e}")))?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        if output.status.success() {
            Ok(stdout)
        } else {
            let combined = format!("{stderr} {stdout}").trim().to_string();
            if combined.contains("Could not find decryption key")
                || combined.contains("Not logged in")
                || combined.contains("Login failed")
            {
                Err(VaultError::NotLoggedIn)
            } else if combined.contains("Could not find specified account") {
                Err(VaultError::NotFound(combined))
            } else {
                Err(VaultError::CommandFailed(if combined.is_empty() {
                    format!("lpass a échoué avec le code {:?}", output.status.code())
                } else {
                    combined
                }))
            }
        }
    }

    async fn cli_version(&self) -> Option<String> {
        self.run_lpass(&["--version"], None)
            .await
            .ok()
            .map(|s| s.trim().to_string())
    }
}

#[async_trait]
impl VaultProvider for LpassCliProvider {
    fn provider_name(&self) -> &'static str {
        "LastPass CLI (lpass)"
    }

    async fn status(&self) -> Result<AuthStatus, VaultError> {
        let cli_version = self.cli_version().await;
        let mut cmd = Command::new(&self.binary);
        cmd.args(["status", "--color=never"])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let output = cmd
            .output()
            .await
            .map_err(|e| VaultError::Io(format!("Erreur lpass status : {e}")))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let username = parse_status_output(&stdout);

        Ok(AuthStatus {
            logged_in: output.status.success() && username.is_some(),
            username,
            provider_name: self.provider_name().to_string(),
            provider_kind: ProviderKind::LpassCli,
            cli_version,
        })
    }

    async fn login(&self, req: LoginRequest) -> Result<LoginOutcome, VaultError> {
        let current_exe = std::env::current_exe()
            .map_err(|e| VaultError::Io(format!("Impossible de localiser l'exécutable : {e}")))?;

        let temp_dir = TempAskpassDir::create()?;
        let sock_path = temp_dir.path.join("askpass.sock");
        let listener = UnixListener::bind(&sock_path)
            .map_err(|e| VaultError::Io(format!("Erreur socket askpass : {e}")))?;
        let _ = std::fs::set_permissions(&sock_path, std::fs::Permissions::from_mode(0o600));

        #[derive(Default)]
        struct PromptState {
            password_sent: bool,
            otp_sent: bool,
            otp_requested_prompt: Option<String>,
        }

        let state = Arc::new(Mutex::new(PromptState::default()));
        let state_clone = Arc::clone(&state);
        let password = req.password.clone();
        let otp = req.otp.clone().filter(|s| !s.trim().is_empty());

        let server_handle = std::thread::spawn(move || {
            for stream_res in listener.incoming() {
                let mut stream = match stream_res {
                    Ok(s) => s,
                    Err(_) => break,
                };
                let mut reader = BufReader::new(match stream.try_clone() {
                    Ok(s) => s,
                    Err(_) => break,
                });
                let mut prompt = String::new();
                if reader.read_line(&mut prompt).is_err() {
                    continue;
                }
                let prompt_trimmed = prompt.trim().to_string();
                if prompt_trimmed == "__STOP__" {
                    break;
                }

                let mut guard = match state_clone.lock() {
                    Ok(g) => g,
                    Err(_) => break,
                };

                let lower = prompt_trimmed.to_lowercase();
                let is_otp_prompt = lower.contains("code")
                    || lower.contains("otp")
                    || lower.contains("two-factor")
                    || lower.contains("2fa")
                    || lower.contains("yubikey")
                    || lower.contains("authenticator")
                    || lower.contains("token")
                    || lower.contains("verification")
                    || lower.contains("pin");

                let reply: Option<String> = if is_otp_prompt {
                    if let Some(ref code) = otp {
                        if !guard.otp_sent {
                            guard.otp_sent = true;
                            Some(code.clone())
                        } else {
                            None
                        }
                    } else {
                        guard.otp_requested_prompt = Some(prompt_trimmed);
                        None
                    }
                } else if !guard.password_sent {
                    guard.password_sent = true;
                    Some(password.clone())
                } else {
                    None
                };

                if let Some(secret) = reply {
                    let _ = writeln!(stream, "{secret}");
                }
                let _ = stream.flush();
            }
        });

        let mut args = vec!["login", "--color=never"];
        if req.trust_device {
            args.push("--trust");
        }
        args.push(req.username.trim());

        let mut cmd = Command::new(&self.binary);
        cmd.args(&args)
            .env("LPASS_DISABLE_PINENTRY", "1")
            .env("LPASS_ASKPASS", &current_exe)
            .env(ASKPASS_SOCK_ENV, &sock_path)
            .env("LPASS_AGENT_TIMEOUT", "3600")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let output_res = tokio::time::timeout(Duration::from_secs(75), cmd.output()).await;

        // Wake and stop the askpass listener thread cleanly
        if let Ok(mut s) = std::os::unix::net::UnixStream::connect(&sock_path) {
            let _ = writeln!(s, "__STOP__");
        }
        let _ = server_handle.join();

        let otp_prompt = state
            .lock()
            .ok()
            .and_then(|g| g.otp_requested_prompt.clone());

        if let Some(prompt) = otp_prompt {
            return Ok(LoginOutcome::RequiresOtp { prompt });
        }

        let output = output_res
            .map_err(|_| {
                VaultError::CommandFailed(
                    "Délai expiré (vérifiez la notification push LastPass si activée).".into(),
                )
            })?
            .map_err(|e| VaultError::Io(format!("Échec lancement lpass login : {e}")))?;

        if output.status.success() {
            let auth = self.status().await?;
            Ok(LoginOutcome::LoggedIn { auth })
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
            let msg = if !stderr.is_empty() { stderr } else { stdout };
            if msg.to_lowercase().contains("invalid password")
                || msg.to_lowercase().contains("incorrect")
                || msg.to_lowercase().contains("authentication")
            {
                Err(VaultError::InvalidCredentials(msg))
            } else {
                Err(VaultError::CommandFailed(msg))
            }
        }
    }

    async fn logout(&self) -> Result<(), VaultError> {
        let _ = self.run_lpass(&["logout", "--force", "--color=never"], None).await?;
        Ok(())
    }

    async fn sync(&self) -> Result<(), VaultError> {
        let _ = self.run_lpass(&["sync", "--color=never"], None).await?;
        Ok(())
    }

    async fn list_items(&self, sync_mode: SyncMode) -> Result<Vec<VaultItemSummary>, VaultError> {
        let sync_arg = sync_mode.as_lpass_arg();
        let csv_text = self
            .run_lpass(
                &[
                    "export",
                    sync_arg,
                    "--color=never",
                    "--fields=id,url,username,name,fav,grouping,group,fullname,last_touch,last_modified_gmt",
                ],
                None,
            )
            .await?;
        parse_export_csv(&csv_text)
    }

    async fn get_item(&self, id: &str) -> Result<VaultItemDetail, VaultError> {
        let json_text = self
            .run_lpass(&["show", "--json", "--sync=no", "--color=never", id], None)
            .await?;
        parse_show_json(&json_text)
    }

    async fn create_item(&self, req: CreateItemRequest) -> Result<(), VaultError> {
        let target_name = format_target_name(&req.group, &req.name);
        let template = build_add_template(&req);
        self.run_lpass(
            &["add", "--sync=now", "--non-interactive", "--color=never", &target_name],
            Some(&template),
        )
        .await?;
        Ok(())
    }

    async fn update_item(&self, id: &str, req: UpdateItemRequest) -> Result<(), VaultError> {
        let current = self.get_item(id).await?;

        if req.name.trim() != current.name {
            let line = format!("{}\n", req.name.trim());
            self.run_lpass(
                &["edit", "--sync=no", "--non-interactive", "--color=never", "--name", id],
                Some(&line),
            )
            .await?;
        }

        if !current.is_secure_note {
            if req.username != current.username {
                let line = format!("{}\n", req.username);
                self.run_lpass(
                    &["edit", "--sync=no", "--non-interactive", "--color=never", "--username", id],
                    Some(&line),
                )
                .await?;
            }
            if req.password != current.password {
                let line = format!("{}\n", req.password);
                self.run_lpass(
                    &["edit", "--sync=no", "--non-interactive", "--color=never", "--password", id],
                    Some(&line),
                )
                .await?;
            }
            if req.url != current.url {
                let line = format!("{}\n", req.url);
                self.run_lpass(
                    &["edit", "--sync=no", "--non-interactive", "--color=never", "--url", id],
                    Some(&line),
                )
                .await?;
            }
        }

        if req.note != current.note {
            self.run_lpass(
                &["edit", "--sync=no", "--non-interactive", "--color=never", "--notes", id],
                Some(&req.note),
            )
            .await?;
        }

        let target_group = req.group.trim().trim_matches('/');
        if target_group != current.group.trim().trim_matches('/') {
            self.run_lpass(&["mv", "--color=never", id, target_group], None)
                .await?;
        }

        self.sync().await?;
        Ok(())
    }

    async fn delete_item(&self, id: &str) -> Result<(), VaultError> {
        self.run_lpass(&["rm", "--sync=now", "--color=never", id], None)
            .await?;
        Ok(())
    }
}

/// Helper invoked when `lpass` executes `$LPASS_ASKPASS <prompt>`.
/// Communicates with the parent process over the temporary Unix socket.
pub fn maybe_run_askpass_helper() -> Option<i32> {
    let sock_path = std::env::var(ASKPASS_SOCK_ENV).ok()?;
    let prompt = std::env::args().nth(1).unwrap_or_else(|| "Password".into());
    let mut stream = match std::os::unix::net::UnixStream::connect(&sock_path) {
        Ok(s) => s,
        Err(_) => return Some(1),
    };
    if writeln!(stream, "{prompt}").is_err() || stream.flush().is_err() {
        return Some(1);
    }
    let mut reader = BufReader::new(stream);
    let mut response = String::new();
    if reader.read_line(&mut response).is_err() {
        return Some(1);
    }
    let trimmed = response.trim_end_matches(&['\r', '\n'][..]);
    if trimmed.is_empty() {
        return Some(1);
    }
    println!("{trimmed}");
    Some(0)
}

struct TempAskpassDir {
    path: PathBuf,
}

impl TempAskpassDir {
    fn create() -> Result<Self, VaultError> {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("lpass-mac-{}-{nanos}", std::process::id()));
        std::fs::create_dir_all(&dir)
            .map_err(|e| VaultError::Io(format!("Création dossier temporaire : {e}")))?;
        std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700))
            .map_err(|e| VaultError::Io(format!("Permissions dossier temporaire : {e}")))?;
        Ok(Self { path: dir })
    }
}

impl Drop for TempAskpassDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.path);
    }
}

pub fn find_lpass_binary() -> Option<PathBuf> {
    if let Ok(explicit) = std::env::var("LPASS_BIN") {
        let p = PathBuf::from(explicit);
        if p.is_file() {
            return Some(p);
        }
    }
    let candidates = [
        "/opt/homebrew/bin/lpass",
        "/usr/local/bin/lpass",
        "/usr/bin/lpass",
    ];
    for c in candidates {
        let p = Path::new(c);
        if p.is_file() {
            return Some(p.to_path_buf());
        }
    }
    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let p = dir.join("lpass");
            if p.is_file() {
                return Some(p);
            }
        }
    }
    None
}

pub fn parse_status_output(stdout: &str) -> Option<String> {
    for line in stdout.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("Logged in as ") {
            let email = rest.trim_end_matches('.').trim();
            if !email.is_empty() {
                return Some(email.to_string());
            }
        }
    }
    None
}

#[derive(Debug, Deserialize)]
struct ExportRow {
    #[serde(default)]
    id: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    username: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    fav: String,
    #[serde(default)]
    grouping: String,
    #[serde(default)]
    group: String,
    #[serde(default)]
    fullname: String,
    #[serde(default)]
    last_touch: String,
    #[serde(default)]
    last_modified_gmt: String,
}

pub fn parse_export_csv(csv_text: &str) -> Result<Vec<VaultItemSummary>, VaultError> {
    let trimmed = csv_text.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }

    let mut rdr = csv::ReaderBuilder::new()
        .has_headers(true)
        .flexible(true)
        .from_reader(trimmed.as_bytes());

    let mut items = Vec::new();
    for result in rdr.deserialize::<ExportRow>() {
        let row = result.map_err(|e| VaultError::ParseError(format!("CSV invalide : {e}")))?;
        if row.id.is_empty() && row.name.is_empty() {
            continue;
        }
        let group = if !row.group.is_empty() {
            row.group
        } else {
            row.grouping
        };
        let is_secure_note = row.url == "http://sn";
        let favorite = row.fav == "1" || row.fav.eq_ignore_ascii_case("true");

        items.push(VaultItemSummary {
            id: row.id,
            name: row.name,
            fullname: row.fullname,
            group,
            username: row.username,
            url: row.url,
            favorite,
            is_secure_note,
            last_modified_gmt: row.last_modified_gmt,
            last_touch: row.last_touch,
        });
    }

    Ok(items)
}

#[derive(Debug, Deserialize)]
struct RawShowEntry {
    #[serde(default)]
    id: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    fullname: String,
    #[serde(default)]
    username: String,
    #[serde(default)]
    password: String,
    #[serde(default)]
    last_modified_gmt: String,
    #[serde(default)]
    last_touch: String,
    #[serde(default)]
    share: String,
    #[serde(default)]
    group: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    note: String,
}

pub fn parse_show_json(json_text: &str) -> Result<VaultItemDetail, VaultError> {
    let entries: Vec<RawShowEntry> = serde_json::from_str(json_text)
        .map_err(|e| VaultError::ParseError(format!("JSON lpass invalide : {e}")))?;

    let raw = entries
        .into_iter()
        .next()
        .ok_or_else(|| VaultError::NotFound("Aucune entrée retournée".into()))?;

    let is_secure_note = raw.url == "http://sn";
    let custom_fields = if is_secure_note {
        parse_note_fields(&raw.note)
    } else {
        Vec::new()
    };

    Ok(VaultItemDetail {
        id: raw.id,
        name: raw.name,
        fullname: raw.fullname,
        group: raw.group,
        share: raw.share,
        username: raw.username,
        password: raw.password,
        url: raw.url,
        note: raw.note,
        is_secure_note,
        last_modified_gmt: raw.last_modified_gmt,
        last_touch: raw.last_touch,
        custom_fields,
    })
}

fn parse_note_fields(note: &str) -> Vec<CustomField> {
    let mut fields = Vec::new();
    for line in note.lines() {
        if line.starts_with("Notes:") {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            let key = k.trim();
            let val = v.trim();
            if !key.is_empty() && !val.is_empty() && key != "NoteType" {
                fields.push(CustomField {
                    name: key.to_string(),
                    value: val.to_string(),
                });
            }
        }
    }
    fields
}

pub fn format_target_name(group: &str, name: &str) -> String {
    let clean_name = name.trim();
    let clean_group = group.trim().trim_matches('/');
    if clean_group.is_empty() {
        clean_name.to_string()
    } else {
        format!("{clean_group}/{clean_name}")
    }
}

pub fn build_add_template(req: &CreateItemRequest) -> String {
    if req.is_secure_note {
        format!(
            "NoteType: Generic\nNotes:    # Add notes below this line\n{}\n",
            req.note
        )
    } else {
        format!(
            "Username: {}\nPassword: {}\nURL: {}\nNotes:    # Add notes below this line\n{}\n",
            req.username.replace(['\r', '\n'], ""),
            req.password.replace(['\r', '\n'], ""),
            req.url.replace(['\r', '\n'], ""),
            req.note
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_logged_in_status() {
        assert_eq!(
            parse_status_output("Logged in as alice@example.com.\n"),
            Some("alice@example.com".to_string())
        );
        assert_eq!(parse_status_output("Not logged in.\n"), None);
    }

    #[test]
    fn parses_export_csv_with_quoted_fields() {
        let csv = "\
id,url,username,name,fav,grouping,group,fullname,last_touch,last_modified_gmt
12345,https://github.com,alice,GitHub,1,Dev,Dev,Dev/GitHub,1700000000,1700000100
67890,http://sn,,\"Note, secrète\",0,Perso,Perso,\"Perso/Note, secrète\",0,1700000200
";
        let items = parse_export_csv(csv).expect("csv should parse");
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].id, "12345");
        assert!(items[0].favorite);
        assert!(!items[0].is_secure_note);
        assert_eq!(items[1].name, "Note, secrète");
        assert!(items[1].is_secure_note);
        assert!(!items[1].favorite);
    }

    #[test]
    fn parses_show_json_entry_and_note_fields() {
        let json = r#"[
            {
                "id": "99",
                "name": "Carte",
                "fullname": "Banque/Carte",
                "username": "",
                "password": "",
                "last_modified_gmt": "1700000000",
                "last_touch": "0",
                "share": "",
                "group": "Banque",
                "url": "http://sn",
                "note": "NoteType:Payment Card\nNumber:4111\nNotes:Code PIN"
            }
        ]"#;
        let detail = parse_show_json(json).expect("json should parse");
        assert_eq!(detail.id, "99");
        assert!(detail.is_secure_note);
        assert_eq!(detail.custom_fields.len(), 1);
        assert_eq!(detail.custom_fields[0].name, "Number");
        assert_eq!(detail.custom_fields[0].value, "4111");
    }

    #[test]
    fn formats_target_name_and_template() {
        assert_eq!(format_target_name("Travail/", "Gmail"), "Travail/Gmail");
        assert_eq!(format_target_name("", "Gmail"), "Gmail");

        let tpl = build_add_template(&CreateItemRequest {
            name: "Test".into(),
            group: "Web".into(),
            username: "bob".into(),
            password: "secret".into(),
            url: "https://example.com".into(),
            note: "ligne 1\nligne 2".into(),
            is_secure_note: false,
        });
        assert!(tpl.contains("Username: bob\n"));
        assert!(tpl.contains("Password: secret\n"));
        assert!(tpl.contains("URL: https://example.com\n"));
        assert!(tpl.contains("ligne 1\nligne 2"));
    }
}
