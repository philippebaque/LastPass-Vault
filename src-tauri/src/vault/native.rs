use super::{
    AuthStatus, CreateItemRequest, LoginOutcome, LoginRequest, ProviderKind, SyncMode,
    UpdateItemRequest, VaultError, VaultItemDetail, VaultItemSummary, VaultProvider,
};
use async_trait::async_trait;

const NOT_IMPLEMENTED_MSG: &str =
    "Le moteur autonome Rust (Phase 2) est prêt à être implémenté. Basculez sur « Via lpass CLI (Stable) » pour utiliser votre coffre dès maintenant.";

/// Futur client LastPass 100 % autonome en Rust (Phase 2).
/// Implémentera :
/// 1. Authentification HTTP + PBKDF2/SHA-256 + 2FA
/// 2. Téléchargement & déchiffrement du blob binaire (AES-256 / RSA)
/// 3. Cache chiffré local + Keychain macOS
/// 4. Création, édition et suppression synchronisées
#[derive(Default)]
pub struct NativeLastPassProvider;

impl NativeLastPassProvider {
    pub fn new() -> Self {
        Self
    }
}

#[async_trait]
impl VaultProvider for NativeLastPassProvider {
    fn provider_name(&self) -> &'static str {
        "Client autonome Rust (Phase 2)"
    }

    async fn status(&self) -> Result<AuthStatus, VaultError> {
        Ok(AuthStatus {
            logged_in: false,
            username: None,
            provider_name: self.provider_name().to_string(),
            provider_kind: ProviderKind::NativeRust,
            cli_version: Some("Bêta · sans lpass".to_string()),
        })
    }

    async fn login(&self, _req: LoginRequest) -> Result<LoginOutcome, VaultError> {
        Err(VaultError::CommandFailed(NOT_IMPLEMENTED_MSG.into()))
    }

    async fn logout(&self) -> Result<(), VaultError> {
        Ok(())
    }

    async fn sync(&self) -> Result<(), VaultError> {
        Err(VaultError::CommandFailed(NOT_IMPLEMENTED_MSG.into()))
    }

    async fn list_items(&self, _sync_mode: SyncMode) -> Result<Vec<VaultItemSummary>, VaultError> {
        Err(VaultError::CommandFailed(NOT_IMPLEMENTED_MSG.into()))
    }

    async fn get_item(&self, _id: &str) -> Result<VaultItemDetail, VaultError> {
        Err(VaultError::CommandFailed(NOT_IMPLEMENTED_MSG.into()))
    }

    async fn create_item(&self, _req: CreateItemRequest) -> Result<(), VaultError> {
        Err(VaultError::CommandFailed(NOT_IMPLEMENTED_MSG.into()))
    }

    async fn update_item(&self, _id: &str, _req: UpdateItemRequest) -> Result<(), VaultError> {
        Err(VaultError::CommandFailed(NOT_IMPLEMENTED_MSG.into()))
    }

    async fn delete_item(&self, _id: &str) -> Result<(), VaultError> {
        Err(VaultError::CommandFailed(NOT_IMPLEMENTED_MSG.into()))
    }
}
