use crate::clipboard::CLIPBOARD_DEFAULT_CLEAR_SECS;
use crate::history::PasswordHistoryEntry;
use crate::password_gen::{generate_password, PasswordGenOptions};
use crate::vault::SyncMode;
use crate::AppState;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::menu::{Menu, MenuBuilder, MenuItem, PredefinedMenuItem, Submenu, SubmenuBuilder};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, Runtime, Wry};

const TRAY_ID: &str = "main-tray";
const FAV_PREFIX: &str = "fav:";
const MAX_TRAY_FAVORITES: usize = 10;

pub struct TrayHandles {
    favorites_submenu: Submenu<Wry>,
    new_item_item: MenuItem<Wry>,
    lock_item: MenuItem<Wry>,
    sync_item: MenuItem<Wry>,
    refresh_lock: Mutex<()>,
}

pub fn show_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn show_quick_search_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("quick-search") {
        let _ = window.center();
        let _ = window.show();
        let _ = window.set_focus();
        let _ = window.emit("quick-search-opened", ());
    } else {
        show_main_window(app);
    }
}

pub fn hide_quick_search_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("quick-search") {
        let _ = window.hide();
    }
}

pub fn setup_tray(app: &AppHandle<Wry>) -> tauri::Result<()> {
    let open_vault = MenuItem::with_id(
        app,
        "open_vault",
        "Ouvrir le coffre-fort",
        true,
        None::<&str>,
    )?;
    let new_item = MenuItem::with_id(
        app,
        "new_item",
        "Créer un nouvel élément…",
        false,
        None::<&str>,
    )?;
    let quick_search = MenuItem::with_id(
        app,
        "quick_search",
        "Chercher un mot de passe…",
        true,
        None::<&str>,
    )?;
    let generate_copy = MenuItem::with_id(
        app,
        "generate_copy",
        "Générer et copier un mot de passe",
        true,
        None::<&str>,
    )?;
    let open_generator = MenuItem::with_id(
        app,
        "open_generator",
        "Ouvrir le générateur…",
        true,
        None::<&str>,
    )?;

    let fav_placeholder = MenuItem::with_id(
        app,
        "fav_empty",
        "Coffre verrouillé",
        false,
        None::<&str>,
    )?;
    let favorites_submenu = SubmenuBuilder::with_id(app, "favorites_menu", "Favoris")
        .item(&fav_placeholder)
        .build()?;

    let sync_vault = MenuItem::with_id(
        app,
        "sync_vault",
        "Synchroniser le coffre-fort",
        false,
        None::<&str>,
    )?;
    let clear_clipboard = MenuItem::with_id(
        app,
        "clear_clipboard",
        "Vider le presse-papier",
        true,
        None::<&str>,
    )?;
    let lock_vault = MenuItem::with_id(
        app,
        "lock_vault",
        "Verrouiller le coffre-fort",
        false,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(
        app,
        "quit",
        "Quitter LastPass Vault",
        true,
        None::<&str>,
    )?;

    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let sep4 = PredefinedMenuItem::separator(app)?;

    let menu: Menu<Wry> = MenuBuilder::new(app)
        .item(&open_vault)
        .item(&new_item)
        .item(&quick_search)
        .item(&sep1)
        .item(&generate_copy)
        .item(&open_generator)
        .item(&sep2)
        .item(&favorites_submenu)
        .item(&sep3)
        .item(&sync_vault)
        .item(&clear_clipboard)
        .item(&lock_vault)
        .item(&sep4)
        .item(&quit)
        .build()?;

    app.manage(TrayHandles {
        favorites_submenu,
        new_item_item: new_item,
        lock_item: lock_vault,
        sync_item: sync_vault,
        refresh_lock: Mutex::new(()),
    });

    let icon = tauri::include_image!("icons/tray-icon.png");

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .tooltip("LastPass Vault")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| {
            handle_menu_event(app, event.id().as_ref());
        });

    #[cfg(target_os = "macos")]
    {
        builder = builder.icon_as_template(true);
    }

    builder.build(app)?;

    schedule_tray_refresh(app);
    Ok(())
}

fn handle_menu_event(app: &AppHandle<Wry>, id: &str) {
    match id {
        "open_vault" => {
            show_main_window(app);
        }
        "new_item" => {
            show_main_window(app);
            let _ = app.emit("tray-navigate", "new-item");
        }
        "quick_search" => {
            show_quick_search_window(app);
        }
        "open_generator" => {
            show_main_window(app);
            let _ = app.emit("tray-navigate", "generator");
        }
        "generate_copy" => {
            let app_handle = app.clone();
            tauri::async_runtime::spawn(async move {
                generate_and_copy_from_tray(&app_handle).await;
            });
        }
        "sync_vault" => {
            let app_handle = app.clone();
            tauri::async_runtime::spawn(async move {
                let state = app_handle.state::<AppState>();
                if let Ok(provider) = state.providers.current() {
                    if provider.sync().await.is_ok() {
                        let _ = app_handle.emit("tray-vault-synced", ());
                        refresh_tray_state(&app_handle).await;
                    }
                }
            });
        }
        "clear_clipboard" => {
            let state = app.state::<AppState>();
            if state.clipboard.clear_now().is_ok() {
                let _ = app.emit("clipboard-cleared", ());
            }
        }
        "lock_vault" => {
            let app_handle = app.clone();
            tauri::async_runtime::spawn(async move {
                let state = app_handle.state::<AppState>();
                let _ = state.clipboard.clear_now();
                let _ = state.providers.native.lock_vault().await;
                let _ = app_handle.emit("tray-vault-locked", ());
                hide_quick_search_window(&app_handle);
                refresh_tray_state(&app_handle).await;
            });
        }
        "quit" => {
            app.exit(0);
        }
        other if other.starts_with(FAV_PREFIX) => {
            let item_id = other[FAV_PREFIX.len()..].to_string();
            let app_handle = app.clone();
            tauri::async_runtime::spawn(async move {
                copy_favorite_password(&app_handle, &item_id).await;
            });
        }
        _ => {}
    }
}

async fn generate_and_copy_from_tray(app: &AppHandle<Wry>) {
    let opts = PasswordGenOptions {
        length: 20,
        uppercase: true,
        lowercase: true,
        digits: true,
        symbols: true,
        avoid_ambiguous: true,
    };
    let Ok(gen) = generate_password(&opts) else {
        return;
    };

    let state = app.state::<AppState>();
    if state
        .clipboard
        .copy_with_auto_clear(
            app.clone(),
            gen.password.clone(),
            CLIPBOARD_DEFAULT_CLEAR_SECS,
        )
        .is_err()
    {
        return;
    }

    if let Ok(provider) = state.providers.current() {
        if let Ok(status) = provider.status().await {
            if status.logged_in {
                if let Some(account) = status.username {
                    let entry = PasswordHistoryEntry {
                        id: format!("tray-{}", unix_millis()),
                        password: gen.password.clone(),
                        strength_label: gen.strength_label.clone(),
                        strength_score: gen.strength_score,
                        generated_at: current_iso8601(),
                    };
                    let _ = state.history.push(&account, entry);
                }
            }
        }
    }

    let _ = app.emit("tray-password-generated", ());
}

async fn copy_favorite_password(app: &AppHandle<Wry>, item_id: &str) {
    let state = app.state::<AppState>();
    let Ok(provider) = state.providers.current() else {
        return;
    };
    let Ok(detail) = provider.get_item(item_id).await else {
        return;
    };
    if detail.password.is_empty() {
        return;
    }
    if state
        .clipboard
        .copy_with_auto_clear(
            app.clone(),
            detail.password,
            CLIPBOARD_DEFAULT_CLEAR_SECS,
        )
        .is_ok()
    {
        let _ = app.emit("tray-favorite-copied", detail.name);
    }
}

pub fn schedule_tray_refresh(app: &AppHandle<Wry>) {
    let app_handle = app.clone();
    tauri::async_runtime::spawn(async move {
        refresh_tray_state(&app_handle).await;
    });
}

pub async fn refresh_tray_state(app: &AppHandle<Wry>) {
    let Some(handles) = app.try_state::<TrayHandles>() else {
        return;
    };
    let state = app.state::<AppState>();

    let mut logged_in = false;
    let mut favorites: Vec<(String, String)> = Vec::new();

    if let Ok(provider) = state.providers.current() {
        if let Ok(status) = provider.status().await {
            logged_in = status.logged_in;
            if logged_in {
                if let Ok(items) = provider.list_items(SyncMode::No).await {
                    let mut favs: Vec<_> = items
                        .into_iter()
                        .filter(|item| item.favorite && !item.is_secure_note)
                        .collect();
                    favs.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
                    favorites = favs
                        .into_iter()
                        .take(MAX_TRAY_FAVORITES)
                        .map(|item| {
                            let label = if item.username.is_empty() {
                                item.name
                            } else {
                                format!("{} ({})", item.name, item.username)
                            };
                            (item.id, label)
                        })
                        .collect();
                }
            }
        }
    }

    let _guard = match handles.refresh_lock.lock() {
        Ok(g) => g,
        Err(_) => return,
    };

    let _ = handles.new_item_item.set_enabled(logged_in);
    let _ = handles.lock_item.set_enabled(logged_in);
    let _ = handles.sync_item.set_enabled(logged_in);

    if let Ok(existing) = handles.favorites_submenu.items() {
        for item in existing {
            let _ = handles.favorites_submenu.remove(&item);
        }
    }

    if !logged_in {
        if let Ok(placeholder) = MenuItem::with_id(
            app,
            "fav_empty",
            "Coffre verrouillé",
            false,
            None::<&str>,
        ) {
            let _ = handles.favorites_submenu.append(&placeholder);
        }
        return;
    }

    if favorites.is_empty() {
        if let Ok(placeholder) = MenuItem::with_id(
            app,
            "fav_none",
            "Aucun favori",
            false,
            None::<&str>,
        ) {
            let _ = handles.favorites_submenu.append(&placeholder);
        }
        return;
    }

    for (id, label) in favorites {
        let menu_id = format!("{FAV_PREFIX}{id}");
        if let Ok(entry) = MenuItem::with_id(app, menu_id, label, true, None::<&str>) {
            let _ = handles.favorites_submenu.append(&entry);
        }
    }
}

fn unix_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

fn current_iso8601() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;

    // Howard Hinnant's civil-from-days algorithm
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    let year = y + if m <= 2 { 1 } else { 0 };

    format!("{year:04}-{m:02}-{d:02}T{hour:02}:{minute:02}:{second:02}Z")
}
