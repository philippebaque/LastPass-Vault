mod clipboard;
mod password_gen;
mod vault;

use clipboard::ClipboardManager;
use password_gen::{generate_password, GeneratedPassword, PasswordGenOptions};
use std::sync::Arc;
use tauri::{AppHandle, State};
use vault::lpass::{maybe_run_askpass_helper, LpassCliProvider};
use vault::{
    AuthStatus, CreateItemRequest, LoginOutcome, LoginRequest, SyncMode, UpdateItemRequest,
    VaultError, VaultItemDetail, VaultItemSummary, VaultProvider,
};

struct AppState {
    provider: Arc<dyn VaultProvider>,
    clipboard: ClipboardManager,
}

#[tauri::command]
async fn auth_status(state: State<'_, AppState>) -> Result<AuthStatus, VaultError> {
    state.provider.status().await
}

#[tauri::command]
async fn login(state: State<'_, AppState>, req: LoginRequest) -> Result<LoginOutcome, VaultError> {
    state.provider.login(req).await
}

#[tauri::command]
async fn logout(state: State<'_, AppState>) -> Result<(), VaultError> {
    let _ = state.clipboard.clear_now();
    state.provider.logout().await
}

#[tauri::command]
async fn sync_vault(state: State<'_, AppState>) -> Result<(), VaultError> {
    state.provider.sync().await
}

#[tauri::command]
async fn list_items(
    state: State<'_, AppState>,
    sync_mode: Option<SyncMode>,
) -> Result<Vec<VaultItemSummary>, VaultError> {
    state
        .provider
        .list_items(sync_mode.unwrap_or(SyncMode::Auto))
        .await
}

#[tauri::command]
async fn get_item(state: State<'_, AppState>, id: String) -> Result<VaultItemDetail, VaultError> {
    state.provider.get_item(&id).await
}

#[tauri::command]
async fn create_item(
    state: State<'_, AppState>,
    req: CreateItemRequest,
) -> Result<(), VaultError> {
    state.provider.create_item(req).await
}

#[tauri::command]
async fn update_item(
    state: State<'_, AppState>,
    id: String,
    req: UpdateItemRequest,
) -> Result<(), VaultError> {
    state.provider.update_item(&id, req).await
}

#[tauri::command]
async fn delete_item(state: State<'_, AppState>, id: String) -> Result<(), VaultError> {
    state.provider.delete_item(&id).await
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

pub fn run() {
    if let Some(exit_code) = maybe_run_askpass_helper() {
        std::process::exit(exit_code);
    }

    let provider: Arc<dyn VaultProvider> = Arc::new(
        LpassCliProvider::new().unwrap_or_else(|e| {
            eprintln!("Erreur initialisation lpass: {e}");
            std::process::exit(1);
        }),
    );

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            provider,
            clipboard: ClipboardManager::default(),
        })
        .invoke_handler(tauri::generate_handler![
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
