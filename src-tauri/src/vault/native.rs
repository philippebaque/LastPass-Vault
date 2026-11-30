pub mod blob;
pub mod cache;
pub mod crypto;
pub mod http;
pub mod keychain;
pub mod write;

use super::{
    AuthStatus, CreateItemRequest, LoginOutcome, LoginRequest, ProviderKind, QuickUnlockStatus,
    SyncMode, UpdateItemRequest, VaultError, VaultItemDetail, VaultItemSummary, VaultProvider,
};
use async_trait::async_trait;
use blob::{parse_vault_blob, ParsedVault};
use cache::{
    cache_file_path, clear_last_account, default_app_data_dir, delete_encrypted_cache,
    load_encrypted_cache, load_last_account, load_or_create_device_uuid, save_encrypted_cache,
    save_last_account,
};
use crypto::{derive_login_hash, derive_master_key, normalize_email, MasterKey};
use http::{HttpLoginParams, HttpLoginResult, HttpSessionInfo, LastPassHttpClient, OutOfBandMode};
use keychain::{
    delete_unlock_bundle, has_unlock_bundle, load_unlock_bundle, prompt_quick_unlock,
    store_unlock_bundle, QuickUnlockBundle,
};
use rand::RngCore;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;
use zeroize::Zeroizing;

struct UnlockedSession {
    username: String,
    master_key: MasterKey,
    iterations: u32,
    accts_version: String,
    csrf_token: Option<String>,
    has_http_session: bool,
    url_encryption: bool,
    url_logging: bool,
    vault: ParsedVault,
}

#[derive(Clone)]
struct PendingPush {
    username: String,
    login_hash: Zeroizing<String>,
    iterations: u32,
    master_key: MasterKey,
    retry_id: String,
    trust_device: bool,
    cancelled: Arc<AtomicBool>,
}

/// Client LastPass 100 % autonome en Rust.
pub struct NativeLastPassProvider {
    http: LastPassHttpClient,
    session: RwLock<Option<UnlockedSession>>,
    pending_push: RwLock<Option<PendingPush>>,
    data_dir_override: Option<PathBuf>,
}

impl Default for NativeLastPassProvider {
    fn default() -> Self {
        Self::new()
    }
}

impl NativeLastPassProvider {
    pub fn new() -> Self {
        let http = LastPassHttpClient::new()
            .expect("Initialisation du client HTTP rustls impossible");
        Self {
            http,
            session: RwLock::new(None),
            pending_push: RwLock::new(None),
            data_dir_override: None,
        }
    }

    fn data_dir(&self) -> Result<PathBuf, VaultError> {
        if let Some(ref dir) = self.data_dir_override {
            cache::ensure_private_dir(dir)?;
            Ok(dir.clone())
        } else {
            default_app_data_dir()
        }
    }

    fn make_auth_status(&self, logged_in: bool, username: Option<String>) -> AuthStatus {
        AuthStatus {
            logged_in,
            username,
            provider_name: self.provider_name().to_string(),
            provider_kind: ProviderKind::NativeRust,
            cli_version: Some("Autonome · sans lpass".to_string()),
        }
    }

    async fn cancel_pending_push_internal(&self) {
        let mut guard = self.pending_push.write().await;
        if let Some(pending) = guard.take() {
            pending.cancelled.store(true, Ordering::SeqCst);
        }
    }

    async fn finalize_online_login(
        &self,
        info: HttpSessionInfo,
        username: String,
        master_key: MasterKey,
        iterations: u32,
        trust_device: bool,
        device_uuid: &str,
    ) -> Result<AuthStatus, VaultError> {
        let norm_email = normalize_email(&username);

        if trust_device && !info.token.is_empty() {
            let label = device_hostname_label();
            let _ = self
                .http
                .trust_device(&info.token, device_uuid, &label)
                .await;
        }

        let raw_blob = Zeroizing::new(self.http.fetch_vault_blob().await?);
        let vault = parse_vault_blob(&raw_blob, &master_key)?;
        let accts_version = if !info.accts_version.is_empty() {
            info.accts_version
        } else {
            vault.version.clone()
        };

        if let Ok(dir) = self.data_dir() {
            let mut cache_key = [0u8; 32];
            rand::rng().fill_bytes(&mut cache_key);
            if save_encrypted_cache(
                &dir,
                &cache_key,
                &norm_email,
                iterations,
                &accts_version,
                &raw_blob,
            )
            .is_ok()
            {
                let _ = save_last_account(&dir, &norm_email);
                let bundle = QuickUnlockBundle {
                    master_key: *master_key.as_bytes(),
                    cache_key,
                };
                let _ = store_unlock_bundle(&norm_email, &bundle);
            }
        }

        let auth = self.make_auth_status(true, Some(norm_email.clone()));
        let mut guard = self.session.write().await;
        *guard = Some(UnlockedSession {
            username: norm_email,
            master_key,
            iterations,
            accts_version,
            csrf_token: Some(info.token),
            has_http_session: true,
            url_encryption: info.url_encryption,
            url_logging: info.url_logging,
            vault,
        });

        Ok(auth)
    }

    /// Déclenche et interroge LastPass pour une approbation Push LastPass Authenticator.
    /// Retourne `Ok(None)` si le polling a été annulé (ex: saisie TOTP en parallèle).
    pub async fn poll_push_login(&self) -> Result<Option<AuthStatus>, VaultError> {
        let pending = {
            let guard = self.pending_push.read().await;
            guard.clone()
        }
        .ok_or(VaultError::NotLoggedIn)?;

        let dir = self.data_dir()?;
        let device_uuid = load_or_create_device_uuid(&dir)?;
        let mut retry_id = pending.retry_id.clone();
        let mut triggered = false;
        let deadline = tokio::time::Instant::now() + Duration::from_secs(75);

        while tokio::time::Instant::now() < deadline {
            if pending.cancelled.load(Ordering::SeqCst) {
                return Ok(None);
            }

            let outofband = if !triggered {
                OutOfBandMode::TriggerPush
            } else if !retry_id.is_empty() {
                OutOfBandMode::RetryPush {
                    retry_id: &retry_id,
                }
            } else {
                OutOfBandMode::TriggerPush
            };
            triggered = true;

            let res = self
                .http
                .login(HttpLoginParams {
                    username: &pending.username,
                    login_hash: &pending.login_hash,
                    iterations: pending.iterations,
                    otp: None,
                    device_uuid: Some(&device_uuid),
                    outofband,
                })
                .await;

            if pending.cancelled.load(Ordering::SeqCst) {
                return Ok(None);
            }

            match res {
                Ok(HttpLoginResult::Ok(info)) => {
                    self.cancel_pending_push_internal().await;
                    let auth = self
                        .finalize_online_login(
                            info,
                            pending.username,
                            pending.master_key,
                            pending.iterations,
                            pending.trust_device,
                            &device_uuid,
                        )
                        .await?;
                    return Ok(Some(auth));
                }
                Ok(HttpLoginResult::OutOfBandRequired {
                    retry_id: next_id, ..
                }) => {
                    if !next_id.is_empty() {
                        retry_id = next_id;
                    }
                    tokio::time::sleep(Duration::from_secs(4)).await;
                }
                Ok(HttpLoginResult::OtpRequired { prompt, .. }) => {
                    self.cancel_pending_push_internal().await;
                    return Err(VaultError::TwoFactorRequired(prompt));
                }
                Err(VaultError::CommandFailed(ref msg)) if msg.starts_with("RATE_LIMITED:") => {
                    let wait_secs = msg
                        .strip_prefix("RATE_LIMITED:")
                        .and_then(|s| s.parse::<u64>().ok())
                        .unwrap_or(8)
                        .clamp(4, 15);
                    tokio::time::sleep(Duration::from_secs(wait_secs)).await;
                }
                Err(e) => {
                    self.cancel_pending_push_internal().await;
                    return Err(e);
                }
            }
        }

        self.cancel_pending_push_internal().await;
        Err(VaultError::TwoFactorRequired(
            "Délai d'approbation Push expiré. Saisissez le code à 6 chiffres ou réessayez.".into(),
        ))
    }

    pub async fn cancel_push_login(&self) {
        self.cancel_pending_push_internal().await;
    }

    /// Indique si un déverrouillage rapide (cache chiffré + Trousseau macOS) est prêt.
    pub fn quick_unlock_status(&self) -> QuickUnlockStatus {
        let Ok(dir) = self.data_dir() else {
            return QuickUnlockStatus {
                available: false,
                username: None,
            };
        };
        let Some(account) = load_last_account(&dir) else {
            return QuickUnlockStatus {
                available: false,
                username: None,
            };
        };
        let has_cache = cache_file_path(&dir, &account).is_file();
        let has_kc = has_unlock_bundle(&account);
        QuickUnlockStatus {
            available: has_cache && has_kc,
            username: Some(account),
        }
    }

    /// Verrouille le coffre en effaçant uniquement la RAM (conserve le cache chiffré + Trousseau pour Touch ID).
    pub async fn lock_vault(&self) -> Result<(), VaultError> {
        self.cancel_pending_push_internal().await;
        let mut guard = self.session.write().await;
        *guard = None;
        Ok(())
    }

    /// Déverrouille instantanément depuis le cache chiffré local après vérification Touch ID / mot de passe macOS.
    pub async fn quick_unlock(&self) -> Result<AuthStatus, VaultError> {
        let dir = self.data_dir()?;
        let account = load_last_account(&dir).ok_or(VaultError::NotLoggedIn)?;
        if !cache_file_path(&dir, &account).is_file() || !has_unlock_bundle(&account) {
            return Err(VaultError::NotLoggedIn);
        }

        prompt_quick_unlock("Déverrouiller votre coffre LastPass").await?;

        let bundle = load_unlock_bundle(&account)?;
        let (meta, raw_blob) = load_encrypted_cache(&dir, &bundle.cache_key, &account)?;
        let master_key = bundle.as_master_key();
        let vault = parse_vault_blob(&raw_blob, &master_key)?;

        let auth = self.make_auth_status(true, Some(account.clone()));
        let mut guard = self.session.write().await;
        *guard = Some(UnlockedSession {
            username: account,
            master_key,
            iterations: meta.iterations,
            accts_version: meta.accts_version.clone(),
            csrf_token: None,
            has_http_session: false,
            url_encryption: false,
            url_logging: false,
            vault,
        });

        Ok(auth)
    }
}

#[async_trait]
impl VaultProvider for NativeLastPassProvider {
    fn provider_name(&self) -> &'static str {
        "Client autonome Rust"
    }

    async fn status(&self) -> Result<AuthStatus, VaultError> {
        let guard = self.session.read().await;
        if let Some(ref s) = *guard {
            Ok(self.make_auth_status(true, Some(s.username.clone())))
        } else {
            let last_user = self
                .data_dir()
                .ok()
                .and_then(|d| load_last_account(&d));
            Ok(self.make_auth_status(false, last_user))
        }
    }

    async fn login(&self, req: LoginRequest) -> Result<LoginOutcome, VaultError> {
        self.cancel_pending_push_internal().await;

        let dir = self.data_dir()?;
        let device_uuid = load_or_create_device_uuid(&dir)?;
        let username = normalize_email(&req.username);

        let iterations = self.http.fetch_iterations(&username).await?;
        let master_key = derive_master_key(&username, &req.password, iterations)?;
        let login_hash = Zeroizing::new(derive_login_hash(&master_key, &req.password, iterations)?);

        let otp_clean = req.otp.as_deref().map(str::trim).filter(|s| !s.is_empty());

        let result = self
            .http
            .login(HttpLoginParams {
                username: &username,
                login_hash: &login_hash,
                iterations,
                otp: otp_clean,
                device_uuid: Some(&device_uuid),
                outofband: OutOfBandMode::None,
            })
            .await
            .map_err(|e| match e {
                VaultError::CommandFailed(ref m) if m.starts_with("RATE_LIMITED:") => {
                    VaultError::CommandFailed(
                        "Trop de tentatives côté LastPass (HTTP 429). Patientez quelques secondes.".into(),
                    )
                }
                other => other,
            })?;

        match result {
            HttpLoginResult::Ok(info) => {
                let auth = self
                    .finalize_online_login(
                        info,
                        username,
                        master_key,
                        iterations,
                        req.trust_device,
                        &device_uuid,
                    )
                    .await?;
                Ok(LoginOutcome::LoggedIn { auth })
            }
            HttpLoginResult::OtpRequired { prompt, .. } => {
                Ok(LoginOutcome::RequiresOtp { prompt })
            }
            HttpLoginResult::OutOfBandRequired {
                retry_id, prompt, ..
            } => {
                let mut guard = self.pending_push.write().await;
                *guard = Some(PendingPush {
                    username,
                    login_hash,
                    iterations,
                    master_key,
                    retry_id,
                    trust_device: req.trust_device,
                    cancelled: Arc::new(AtomicBool::new(false)),
                });
                Ok(LoginOutcome::RequiresPushOrOtp { prompt })
            }
        }
    }

    async fn logout(&self) -> Result<(), VaultError> {
        self.cancel_pending_push_internal().await;
        let username = {
            let mut guard = self.session.write().await;
            let u = guard.as_ref().map(|s| s.username.clone());
            *guard = None;
            u
        };

        let _ = self.http.logout().await;

        if let Ok(dir) = self.data_dir() {
            let target = username.or_else(|| load_last_account(&dir));
            if let Some(ref account) = target {
                let _ = delete_encrypted_cache(&dir, account);
                let _ = delete_unlock_bundle(account);
            }
            let _ = clear_last_account(&dir);
        }

        Ok(())
    }

    async fn sync(&self) -> Result<(), VaultError> {
        let (username, master_key, iterations, has_http) = {
            let guard = self.session.read().await;
            let s = guard.as_ref().ok_or(VaultError::NotLoggedIn)?;
            (
                s.username.clone(),
                s.master_key.clone(),
                s.iterations,
                s.has_http_session,
            )
        };

        if !has_http {
            return Err(VaultError::CommandFailed(
                "Coffre ouvert depuis le cache local. Reconnectez-vous avec votre mot de passe maître pour synchroniser en ligne.".into(),
            ));
        }

        let raw_blob = Zeroizing::new(self.http.fetch_vault_blob().await?);
        let vault = parse_vault_blob(&raw_blob, &master_key)?;
        let accts_version = vault.version.clone();

        if let Ok(dir) = self.data_dir() {
            if let Ok(bundle) = load_unlock_bundle(&username) {
                let _ = save_encrypted_cache(
                    &dir,
                    &bundle.cache_key,
                    &username,
                    iterations,
                    &accts_version,
                    &raw_blob,
                );
            }
        }

        let mut guard = self.session.write().await;
        if let Some(ref mut s) = *guard {
            s.vault = vault;
            s.accts_version = accts_version;
        }
        Ok(())
    }

    async fn list_items(&self, sync_mode: SyncMode) -> Result<Vec<VaultItemSummary>, VaultError> {
        match sync_mode {
            SyncMode::Now => {
                self.sync().await?;
            }
            SyncMode::Auto => {
                let check = {
                    let guard = self.session.read().await;
                    let s = guard.as_ref().ok_or(VaultError::NotLoggedIn)?;
                    (s.has_http_session, s.accts_version.clone())
                };
                if check.0 && !check.1.is_empty() {
                    if let Ok(Some(remote_ver)) = self.http.check_revision(&check.1).await {
                        if remote_ver != check.1 {
                            let _ = self.sync().await;
                        }
                    }
                }
            }
            SyncMode::No => {}
        }

        let guard = self.session.read().await;
        let session = guard.as_ref().ok_or(VaultError::NotLoggedIn)?;
        Ok(session.vault.accounts.iter().map(|a| a.to_summary()).collect())
    }

    async fn get_item(&self, id: &str) -> Result<VaultItemDetail, VaultError> {
        let guard = self.session.read().await;
        let session = guard.as_ref().ok_or(VaultError::NotLoggedIn)?;
        session
            .vault
            .accounts
            .iter()
            .find(|a| a.id == id)
            .map(|a| a.to_detail())
            .ok_or_else(|| VaultError::NotFound(format!("Entrée {id} introuvable.")))
    }

    async fn create_item(&self, req: CreateItemRequest) -> Result<(), VaultError> {
        let form = {
            let guard = self.session.read().await;
            let s = guard.as_ref().ok_or(VaultError::NotLoggedIn)?;
            let token = require_online_token(s)?;
            let ctx = write::WriteContext {
                http: &self.http,
                token,
                master_key: &s.master_key,
                shares: &s.vault.shares,
                url_encryption: s.url_encryption,
                url_logging: s.url_logging,
            };
            write::build_create_form(&ctx, &req)?
        };
        write::post_show_website(&self.http, &form).await?;
        self.sync().await
    }

    async fn update_item(&self, id: &str, req: UpdateItemRequest) -> Result<(), VaultError> {
        let form = {
            let guard = self.session.read().await;
            let s = guard.as_ref().ok_or(VaultError::NotLoggedIn)?;
            let token = require_online_token(s)?;
            let current = s
                .vault
                .accounts
                .iter()
                .find(|a| a.id == id)
                .ok_or_else(|| VaultError::NotFound(format!("Entrée {id} introuvable.")))?;
            let ctx = write::WriteContext {
                http: &self.http,
                token,
                master_key: &s.master_key,
                shares: &s.vault.shares,
                url_encryption: s.url_encryption,
                url_logging: s.url_logging,
            };
            write::build_update_form(&ctx, current, &req)?
        };
        write::post_show_website(&self.http, &form).await?;
        self.sync().await
    }

    async fn delete_item(&self, id: &str) -> Result<(), VaultError> {
        let form = {
            let guard = self.session.read().await;
            let s = guard.as_ref().ok_or(VaultError::NotLoggedIn)?;
            let token = require_online_token(s)?;
            let current = s
                .vault
                .accounts
                .iter()
                .find(|a| a.id == id)
                .ok_or_else(|| VaultError::NotFound(format!("Entrée {id} introuvable.")))?;
            write::build_delete_form(token, current, s.url_logging)
        };
        write::post_show_website(&self.http, &form).await?;
        self.sync().await
    }
}

fn require_online_token(session: &UnlockedSession) -> Result<&str, VaultError> {
    if !session.has_http_session {
        return Err(VaultError::CommandFailed(
            "Session réseau requise pour modifier le coffre : reconnectez-vous avec votre mot de passe maître.".into(),
        ));
    }
    session
        .csrf_token
        .as_deref()
        .filter(|t| !t.is_empty())
        .ok_or_else(|| {
            VaultError::CommandFailed(
                "Jeton CSRF de session absent. Reconnectez-vous pour modifier le coffre.".into(),
            )
        })
}

fn device_hostname_label() -> String {
    #[cfg(target_os = "macos")]
    {
        if let Some(name) = std::process::Command::new("scutil")
            .args(["--get", "ComputerName"])
            .output()
            .ok()
            .filter(|o| o.status.success())
            .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
            .filter(|s| !s.is_empty())
        {
            return name;
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Ok(name) = std::env::var("COMPUTERNAME") {
            let trimmed = name.trim();
            if !trimmed.is_empty() {
                return trimmed.to_string();
            }
        }
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Ok(name) = std::fs::read_to_string("/etc/hostname") {
            let trimmed = name.trim();
            if !trimmed.is_empty() {
                return trimmed.to_string();
            }
        }
        if let Ok(name) = std::env::var("HOSTNAME") {
            let trimmed = name.trim();
            if !trimmed.is_empty() {
                return trimmed.to_string();
            }
        }
    }
    "Desktop".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn unauthenticated_write_operations_return_not_logged_in() {
        let provider = NativeLastPassProvider::new();

        let create_err = provider
            .create_item(CreateItemRequest {
                name: "Test".into(),
                group: "".into(),
                username: "u".into(),
                password: "p".into(),
                url: "https://example.com".into(),
                note: "".into(),
                is_secure_note: false,
            })
            .await
            .unwrap_err();
        assert!(matches!(create_err, VaultError::NotLoggedIn));

        let update_err = provider
            .update_item(
                "1",
                UpdateItemRequest {
                    name: "Test".into(),
                    group: "".into(),
                    username: "u".into(),
                    password: "p".into(),
                    url: "https://example.com".into(),
                    note: "".into(),
                },
            )
            .await
            .unwrap_err();
        assert!(matches!(update_err, VaultError::NotLoggedIn));

        let delete_err = provider.delete_item("1").await.unwrap_err();
        assert!(matches!(delete_err, VaultError::NotLoggedIn));
    }
}
