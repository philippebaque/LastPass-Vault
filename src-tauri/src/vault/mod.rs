pub mod lpass;
pub mod native;

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", content = "message")]
pub enum VaultError {
    #[error("lpass CLI introuvable. Installez lastpass-cli (brew install lastpass-cli).")]
    CliNotFound,
    #[error("Non connecté à LastPass.")]
    NotLoggedIn,
    #[error("Identifiants invalides : {0}")]
    InvalidCredentials(String),
    #[error("Authentification à deux facteurs requise : {0}")]
    TwoFactorRequired(String),
    #[error("Entrée introuvable : {0}")]
    NotFound(String),
    #[error("Erreur de commande LastPass : {0}")]
    CommandFailed(String),
    #[error("Erreur de lecture des données : {0}")]
    ParseError(String),
    #[error("Erreur système : {0}")]
    Io(String),
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ProviderKind {
    LpassCli,
    NativeRust,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderInfo {
    pub kind: ProviderKind,
    pub name: String,
    pub available: bool,
    pub active: bool,
    pub badge: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthStatus {
    pub logged_in: bool,
    pub username: Option<String>,
    pub provider_name: String,
    pub provider_kind: ProviderKind,
    pub cli_version: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
    pub otp: Option<String>,
    pub trust_device: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum LoginOutcome {
    LoggedIn { auth: AuthStatus },
    RequiresOtp { prompt: String },
    RequiresPushOrOtp { prompt: String },
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickUnlockStatus {
    pub available: bool,
    pub username: Option<String>,
}

#[derive(Debug, Clone, Copy, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SyncMode {
    #[default]
    Auto,
    Now,
    No,
}

impl SyncMode {
    pub fn as_lpass_arg(self) -> &'static str {
        match self {
            SyncMode::Auto => "--sync=auto",
            SyncMode::Now => "--sync=now",
            SyncMode::No => "--sync=no",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VaultItemSummary {
    pub id: String,
    pub name: String,
    pub fullname: String,
    pub group: String,
    pub username: String,
    pub url: String,
    pub favorite: bool,
    pub is_secure_note: bool,
    pub last_modified_gmt: String,
    pub last_touch: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CustomField {
    pub name: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VaultItemDetail {
    pub id: String,
    pub name: String,
    pub fullname: String,
    pub group: String,
    pub share: String,
    pub username: String,
    pub password: String,
    pub url: String,
    pub note: String,
    pub is_secure_note: bool,
    pub last_modified_gmt: String,
    pub last_touch: String,
    pub custom_fields: Vec<CustomField>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateItemRequest {
    pub name: String,
    pub group: String,
    pub username: String,
    pub password: String,
    pub url: String,
    pub note: String,
    pub is_secure_note: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateItemRequest {
    pub name: String,
    pub group: String,
    pub username: String,
    pub password: String,
    pub url: String,
    pub note: String,
}

/// Abstraction du backend LastPass.
/// Permet de démarrer avec `LpassCliProvider` et d'évoluer vers un client Rust autonome
/// sans modifier l'interface ni les commandes Tauri.
#[async_trait]
pub trait VaultProvider: Send + Sync {
    fn provider_name(&self) -> &'static str;
    async fn status(&self) -> Result<AuthStatus, VaultError>;
    async fn login(&self, req: LoginRequest) -> Result<LoginOutcome, VaultError>;
    async fn logout(&self) -> Result<(), VaultError>;
    async fn sync(&self) -> Result<(), VaultError>;
    async fn list_items(&self, sync_mode: SyncMode) -> Result<Vec<VaultItemSummary>, VaultError>;
    async fn get_item(&self, id: &str) -> Result<VaultItemDetail, VaultError>;
    async fn create_item(&self, req: CreateItemRequest) -> Result<(), VaultError>;
    async fn update_item(&self, id: &str, req: UpdateItemRequest) -> Result<(), VaultError>;
    async fn delete_item(&self, id: &str) -> Result<(), VaultError>;
}
