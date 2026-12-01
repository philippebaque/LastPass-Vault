use arboard::Clipboard;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

pub const CLIPBOARD_DEFAULT_CLEAR_SECS: u64 = 180;

#[derive(Clone, Default)]
pub struct ClipboardManager {
    generation: Arc<AtomicU64>,
}

impl ClipboardManager {
    pub fn copy_with_auto_clear(
        &self,
        app: AppHandle,
        secret: String,
        clear_after_secs: u64,
    ) -> Result<(), String> {
        let mut clipboard =
            Clipboard::new().map_err(|e| format!("Impossible d'accéder au presse-papier : {e}"))?;
        clipboard
            .set_text(&secret)
            .map_err(|e| format!("Échec copie presse-papier : {e}"))?;

        let gen_id = self.generation.fetch_add(1, Ordering::SeqCst) + 1;
        if clear_after_secs > 0 {
            let generation = Arc::clone(&self.generation);
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_secs(clear_after_secs)).await;
                if generation.load(Ordering::SeqCst) != gen_id {
                    return;
                }
                if let Ok(mut cb) = Clipboard::new() {
                    if let Ok(current) = cb.get_text() {
                        if current == secret {
                            let _ = cb.set_text("");
                            let _ = app.emit("clipboard-cleared", ());
                        }
                    }
                }
            });
        }
        Ok(())
    }

    pub fn clear_now(&self) -> Result<(), String> {
        self.generation.fetch_add(1, Ordering::SeqCst);
        let mut clipboard =
            Clipboard::new().map_err(|e| format!("Impossible d'accéder au presse-papier : {e}"))?;
        clipboard
            .set_text("")
            .map_err(|e| format!("Échec effacement presse-papier : {e}"))?;
        Ok(())
    }
}
