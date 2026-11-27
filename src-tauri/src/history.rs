use keyring::{Entry, Error as KeyringError};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

const SERVICE_NAME: &str = "com.philoxera.lastpass-mac.generator-history";
const MAX_HISTORY: usize = 10;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PasswordHistoryEntry {
    pub id: String,
    pub password: String,
    pub strength_label: String,
    pub strength_score: u8,
    pub generated_at: String,
}

#[derive(Default)]
pub struct HistoryStore {
    lock: Mutex<()>,
}

impl HistoryStore {
    pub fn load(&self, account: &str) -> Result<Vec<PasswordHistoryEntry>, String> {
        let _guard = self.lock.lock().map_err(|_| "Verrou historique corrompu".to_string())?;
        Self::read_keychain(account)
    }

    pub fn push(
        &self,
        account: &str,
        entry: PasswordHistoryEntry,
    ) -> Result<Vec<PasswordHistoryEntry>, String> {
        let _guard = self.lock.lock().map_err(|_| "Verrou historique corrompu".to_string())?;
        let current = Self::read_keychain(account)?;
        let updated = merge_history_entry(current, entry, MAX_HISTORY);
        Self::write_keychain(account, &updated)?;
        Ok(updated)
    }

    pub fn clear(&self, account: &str) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|_| "Verrou historique corrompu".to_string())?;
        let kc_entry = Entry::new(SERVICE_NAME, account)
            .map_err(|e| format!("Erreur accès Trousseau macOS : {e}"))?;
        match kc_entry.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
            Err(e) => Err(format!("Impossible de vider l'historique du Trousseau : {e}")),
        }
    }

    fn read_keychain(account: &str) -> Result<Vec<PasswordHistoryEntry>, String> {
        let kc_entry = Entry::new(SERVICE_NAME, account)
            .map_err(|e| format!("Erreur accès Trousseau macOS : {e}"))?;
        match kc_entry.get_password() {
            Ok(raw) => {
                if raw.trim().is_empty() {
                    return Ok(Vec::new());
                }
                serde_json::from_str(&raw)
                    .map_err(|e| format!("Historique du Trousseau illisible : {e}"))
            }
            Err(KeyringError::NoEntry) => Ok(Vec::new()),
            Err(e) => Err(format!("Erreur lecture Trousseau macOS : {e}")),
        }
    }

    fn write_keychain(account: &str, items: &[PasswordHistoryEntry]) -> Result<(), String> {
        let kc_entry = Entry::new(SERVICE_NAME, account)
            .map_err(|e| format!("Erreur accès Trousseau macOS : {e}"))?;
        let json = serde_json::to_string(items)
            .map_err(|e| format!("Erreur sérialisation historique : {e}"))?;
        kc_entry
            .set_password(&json)
            .map_err(|e| format!("Impossible d'enregistrer dans le Trousseau macOS : {e}"))
    }
}

pub fn merge_history_entry(
    existing: Vec<PasswordHistoryEntry>,
    new_entry: PasswordHistoryEntry,
    limit: usize,
) -> Vec<PasswordHistoryEntry> {
    if existing.iter().any(|e| e.password == new_entry.password) {
        return existing;
    }
    let mut next = Vec::with_capacity(existing.len().min(limit) + 1);
    next.push(new_entry);
    for item in existing {
        if next.len() >= limit {
            break;
        }
        next.push(item);
    }
    next
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mk(id: &str, pw: &str) -> PasswordHistoryEntry {
        PasswordHistoryEntry {
            id: id.into(),
            password: pw.into(),
            strength_label: "Fort".into(),
            strength_score: 3,
            generated_at: "2026-11-27T10:00:00Z".into(),
        }
    }

    #[test]
    fn merges_up_to_limit_and_deduplicates() {
        let mut list = Vec::new();
        for i in 0..12 {
            list = merge_history_entry(list, mk(&i.to_string(), &format!("pw-{i}")), 10);
        }
        assert_eq!(list.len(), 10);
        assert_eq!(list[0].password, "pw-11");
        assert_eq!(list[9].password, "pw-2");

        // Duplicate password should keep existing list unchanged
        let same = merge_history_entry(list.clone(), mk("dup", "pw-11"), 10);
        assert_eq!(same, list);
    }
}
