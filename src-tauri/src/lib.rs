mod clipboard;
mod history;
mod password_gen;
mod vault;

use clipboard::ClipboardManager;
use history::{HistoryStore, PasswordHistoryEntry};
use password_gen::{generate_password, GeneratedPassword, PasswordGenOptions};
use std::sync::{Arc, RwLock};
use tauri::{AppHandle, State};
use vault::lpass::{maybe_run_askpass_helper, LpassCliProvider};
use vault::native::NativeLastPassProvider;
use vault::{
    AuthStatus, CreateItemRequest, LoginOutcome, LoginRequest, ProviderInfo, ProviderKind,
    SyncMode, UpdateItemRequest, VaultError, VaultItemDetail, VaultItemSummary, VaultProvider,
};

struct ProviderManager {
    active: RwLock<ProviderKind>,
    lpass: Option<Arc<dyn VaultProvider>>,
    native: Arc<dyn VaultProvider>,
}

impl ProviderManager {
    fn new() -> Self {
        let lpass = LpassCliProvider::new()
            .ok()
            .map(|p| Arc::new(p) as Arc<dyn VaultProvider>);
        let native = Arc::new(NativeLastPassProvider::new()) as Arc<dyn VaultProvider>;
        let default_kind = if lpass.is_some() {
            ProviderKind::LpassCli
        } else {
            ProviderKind::NativeRust
        };
        Self {
            active: RwLock::new(default_kind),
            lpass,
            native,
        }
    }

    fn current(&self) -> Result<Arc<dyn VaultProvider>, VaultError> {
        let kind = *self
            .active
            .read()
            .map_err(|_| VaultError::Io("Verrou moteur corrompu".into()))?;
        match kind {
            ProviderKind::LpassCli => self.lpass.clone().ok_or(VaultError::CliNotFound),
            ProviderKind::NativeRust => Ok(Arc::clone(&self.native)),
        }
    }

    fn select(&self, kind: ProviderKind) -> Result<Arc<dyn VaultProvider>, VaultError> {
        if kind == ProviderKind::LpassCli && self.lpass.is_none() {
            return Err(VaultError::CliNotFound);
        }
        let mut guard = self
            .active
            .write()
            .map_err(|_| VaultError::Io("Verrou moteur corrompu".into()))?;
        *guard = kind;
        drop(guard);
        self.current()
    }

    fn list(&self) -> Vec<ProviderInfo> {
        let active_kind = self
            .active
            .read()
            .map(|g| *g)
            .unwrap_or(ProviderKind::LpassCli);
        vec![
            ProviderInfo {
                kind: ProviderKind::LpassCli,
                name: "LastPass CLI (lpass)".into(),
                available: self.lpass.is_some(),
                active: active_kind == ProviderKind::LpassCli,
                badge: "Stable".into(),
            },
            ProviderInfo {
                kind: ProviderKind::NativeRust,
                name: "Client autonome Rust".into(),
                available: true,
                active: active_kind == ProviderKind::NativeRust,
                badge: "Phase 2".into(),
            },
        ]
    }
}

struct AppState {
    providers: ProviderManager,
    clipboard: ClipboardManager,
    history: HistoryStore,
}

#[tauri::command]
fn list_providers(state: State<'_, AppState>) -> Vec<ProviderInfo> {
    state.providers.list()
}

#[tauri::command]
async fn select_provider(
    state: State<'_, AppState>,
    kind: ProviderKind,
) -> Result<AuthStatus, VaultError> {
    let provider = state.providers.select(kind)?;
    provider.status().await
}

#[tauri::command]
async fn auth_status(state: State<'_, AppState>) -> Result<AuthStatus, VaultError> {
    state.providers.current()?.status().await
}

#[tauri::command]
async fn login(state: State<'_, AppState>, req: LoginRequest) -> Result<LoginOutcome, VaultError> {
    state.providers.current()?.login(req).await
}

#[tauri::command]
async fn logout(state: State<'_, AppState>) -> Result<(), VaultError> {
    let _ = state.clipboard.clear_now();
    state.providers.current()?.logout().await
}

#[tauri::command]
async fn sync_vault(state: State<'_, AppState>) -> Result<(), VaultError> {
    state.providers.current()?.sync().await
}

#[tauri::command]
async fn list_items(
    state: State<'_, AppState>,
    sync_mode: Option<SyncMode>,
) -> Result<Vec<VaultItemSummary>, VaultError> {
    state
        .providers
        .current()?
        .list_items(sync_mode.unwrap_or(SyncMode::Auto))
        .await
}

#[tauri::command]
async fn get_item(state: State<'_, AppState>, id: String) -> Result<VaultItemDetail, VaultError> {
    state.providers.current()?.get_item(&id).await
}

#[tauri::command]
async fn create_item(
    state: State<'_, AppState>,
    req: CreateItemRequest,
) -> Result<(), VaultError> {
    state.providers.current()?.create_item(req).await
}

#[tauri::command]
async fn update_item(
    state: State<'_, AppState>,
    id: String,
    req: UpdateItemRequest,
) -> Result<(), VaultError> {
    state.providers.current()?.update_item(&id, req).await
}

#[tauri::command]
async fn delete_item(state: State<'_, AppState>, id: String) -> Result<(), VaultError> {
    state.providers.current()?.delete_item(&id).await
}

#[tauri::command]
fn generate_new_password(opts: PasswordGenOptions) -> Result<GeneratedPassword, String> {
    generate_password(&opts)
}

#[tauri::command]
fn copy_secret(
    app: AppHandle,
    state: State<'_, AppState>,
    secret: String,
    clear_after_secs: Option<u64>,
) -> Result<(), String> {
    state
        .clipboard
        .copy_with_auto_clear(app, secret, clear_after_secs.unwrap_or(180))
}

#[tauri::command]
fn clear_clipboard_now(state: State<'_, AppState>) -> Result<(), String> {
    state.clipboard.clear_now()
}

async fn require_account(state: &State<'_, AppState>) -> Result<String, String> {
    let provider = state
        .providers
        .current()
        .map_err(|e| e.to_string())?;
    let status = provider.status().await.map_err(|e| e.to_string())?;
    if !status.logged_in {
        return Err("Session non connectée.".into());
    }
    status
        .username
        .ok_or_else(|| "Nom d'utilisateur LastPass indisponible.".into())
}

#[tauri::command]
async fn get_generator_history(
    state: State<'_, AppState>,
) -> Result<Vec<PasswordHistoryEntry>, String> {
    let account = require_account(&state).await?;
    state.history.load(&account)
}

#[tauri::command]
async fn push_generator_history(
    state: State<'_, AppState>,
    entry: PasswordHistoryEntry,
) -> Result<Vec<PasswordHistoryEntry>, String> {
    let account = require_account(&state).await?;
    state.history.push(&account, entry)
}

#[tauri::command]
async fn clear_generator_history(state: State<'_, AppState>) -> Result<(), String> {
    let account = require_account(&state).await?;
    state.history.clear(&account)
}

pub fn run() {
    if let Some(exit_code) = maybe_run_askpass_helper() {
        std::process::exit(exit_code);
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            providers: ProviderManager::new(),
            clipboard: ClipboardManager::default(),
            history: HistoryStore::default(),
        })
        .invoke_handler(tauri::generate_handler![
            list_providers,
            select_provider,
            auth_status,
            login,
            logout,
            sync_vault,
            list_items,
            get_item,
            create_item,
            update_item,
            delete_item,
            generate_new_password,
            copy_secret,
            clear_clipboard_now,
            get_generator_history,
            push_generator_history,
            clear_generator_history,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
