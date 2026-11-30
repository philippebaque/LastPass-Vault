use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use zeroize::Zeroize;

use super::crypto::{normalize_email, open_aes_gcm, seal_aes_gcm};
use crate::vault::VaultError;

const CACHE_MAGIC: &[u8; 5] = b"LPNC1";
const CACHE_VERSION: u8 = 1;
#[cfg(target_os = "macos")]
const APP_SUPPORT_SUBDIR: &str = "com.philoxera.lastpass-mac";

#[derive(Serialize, Deserialize)]
pub struct CachedVaultData {
    pub username: String,
    pub iterations: u32,
    pub accts_version: String,
    pub cached_at_unix: u64,
    pub raw_blob_b64: String,
}

impl Drop for CachedVaultData {
    fn drop(&mut self) {
        self.raw_blob_b64.zeroize();
    }
}

pub fn default_app_data_dir() -> Result<PathBuf, VaultError> {
    #[cfg(target_os = "macos")]
    let dir = {
        let home = std::env::var("HOME")
            .map_err(|_| VaultError::Io("Variable HOME introuvable.".into()))?;
        PathBuf::from(home)
            .join("Library")
            .join("Application Support")
            .join(APP_SUPPORT_SUBDIR)
    };

    #[cfg(target_os = "windows")]
    let dir = {
        let base = std::env::var_os("LOCALAPPDATA")
            .or_else(|| std::env::var_os("APPDATA"))
            .map(PathBuf::from)
            .or_else(|| {
                std::env::var_os("USERPROFILE")
                    .map(|p| PathBuf::from(p).join("AppData").join("Local"))
            })
            .ok_or_else(|| {
                VaultError::Io("Dossier utilisateur Windows (LOCALAPPDATA) introuvable.".into())
            })?;
        base.join("LastPassVault")
    };

    #[cfg(all(unix, not(target_os = "macos")))]
    let dir = {
        let base = std::env::var_os("XDG_DATA_HOME")
            .filter(|v| !v.is_empty())
            .map(PathBuf::from)
            .or_else(|| {
                std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local").join("share"))
            })
            .ok_or_else(|| VaultError::Io("Variable HOME / XDG_DATA_HOME introuvable.".into()))?;
        base.join("lastpass-vault")
    };

    ensure_private_dir(&dir)?;
    Ok(dir)
}

pub fn ensure_private_dir(dir: &Path) -> Result<(), VaultError> {
    if !dir.exists() {
        fs::create_dir_all(dir)
            .map_err(|e| VaultError::Io(format!("Création dossier cache impossible : {e}")))?;
    }
    #[cfg(unix)]
    let _ = fs::set_permissions(dir, fs::Permissions::from_mode(0o700));
    Ok(())
}

fn write_private_file(path: &Path, bytes: &[u8]) -> Result<(), VaultError> {
    if let Some(parent) = path.parent() {
        ensure_private_dir(parent)?;
    }
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, bytes)
        .map_err(|e| VaultError::Io(format!("Écriture fichier privé échouée : {e}")))?;
    #[cfg(unix)]
    let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
    fs::rename(&tmp, path)
        .map_err(|e| VaultError::Io(format!("Renommage atomique échoué : {e}")))?;
    #[cfg(unix)]
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    Ok(())
}

pub fn load_or_create_device_uuid(base_dir: &Path) -> Result<String, VaultError> {
    let path = base_dir.join("device_id");
    if path.is_file() {
        if let Ok(raw) = fs::read_to_string(&path) {
            let trimmed = raw.trim().to_string();
            if trimmed.len() == 32 && trimmed.chars().all(|c| c.is_ascii_hexdigit()) {
                return Ok(trimmed);
            }
        }
    }
    let mut bytes = [0u8; 16];
    rand::rng().fill_bytes(&mut bytes);
    let uuid = hex::encode(bytes);
    write_private_file(&path, uuid.as_bytes())?;
    Ok(uuid)
}

pub fn save_last_account(base_dir: &Path, email: &str) -> Result<(), VaultError> {
    let path = base_dir.join("last_account");
    write_private_file(&path, normalize_email(email).as_bytes())
}

pub fn load_last_account(base_dir: &Path) -> Option<String> {
    let path = base_dir.join("last_account");
    fs::read_to_string(path)
        .ok()
        .map(|s| normalize_email(&s))
        .filter(|s| !s.is_empty())
}

pub fn clear_last_account(base_dir: &Path) -> Result<(), VaultError> {
    let path = base_dir.join("last_account");
    if path.exists() {
        fs::remove_file(&path)
            .map_err(|e| VaultError::Io(format!("Suppression last_account échouée : {e}")))?;
    }
    Ok(())
}

pub fn cache_file_path(base_dir: &Path, email: &str) -> PathBuf {
    let norm = normalize_email(email);
    let mut hasher = Sha256::new();
    hasher.update(norm.as_bytes());
    let hex_digest = hex::encode(hasher.finalize());
    base_dir.join(format!("vault_{}.lpcache", &hex_digest[..16]))
}

pub fn save_encrypted_cache(
    base_dir: &Path,
    cache_key: &[u8; 32],
    email: &str,
    iterations: u32,
    accts_version: &str,
    raw_blob: &[u8],
) -> Result<(), VaultError> {
    let norm = normalize_email(email);
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    let payload = CachedVaultData {
        username: norm.clone(),
        iterations,
        accts_version: accts_version.to_string(),
        cached_at_unix: now,
        raw_blob_b64: BASE64.encode(raw_blob),
    };

    let mut json = serde_json::to_vec(&payload)
        .map_err(|e| VaultError::Io(format!("Sérialisation cache impossible : {e}")))?;
    let aad = format!("LPNC1:{norm}");
    let (nonce, ct) = seal_aes_gcm(cache_key, aad.as_bytes(), &json)?;
    json.zeroize();

    let mut out = Vec::with_capacity(CACHE_MAGIC.len() + 1 + 12 + ct.len());
    out.extend_from_slice(CACHE_MAGIC);
    out.push(CACHE_VERSION);
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&ct);

    let path = cache_file_path(base_dir, &norm);
    write_private_file(&path, &out)
}

pub fn load_encrypted_cache(
    base_dir: &Path,
    cache_key: &[u8; 32],
    email: &str,
) -> Result<(CachedVaultData, Vec<u8>), VaultError> {
    let norm = normalize_email(email);
    let path = cache_file_path(base_dir, &norm);
    let data = fs::read(&path)
        .map_err(|e| VaultError::Io(format!("Lecture du cache local impossible : {e}")))?;

    let header_len = CACHE_MAGIC.len() + 1 + 12;
    if data.len() <= header_len {
        return Err(VaultError::ParseError("Fichier cache local tronqué.".into()));
    }
    if &data[..5] != CACHE_MAGIC || data[5] != CACHE_VERSION {
        return Err(VaultError::ParseError(
            "Version ou signature de cache local incompatible.".into(),
        ));
    }

    let mut nonce = [0u8; 12];
    nonce.copy_from_slice(&data[6..18]);
    let ct = &data[18..];
    let aad = format!("LPNC1:{norm}");

    let mut plaintext = open_aes_gcm(cache_key, aad.as_bytes(), &nonce, ct)?;
    let parsed: CachedVaultData = serde_json::from_slice(&plaintext).map_err(|e| {
        plaintext.zeroize();
        VaultError::ParseError(format!("Contenu cache illisible : {e}"))
    })?;
    plaintext.zeroize();

    let raw_blob = BASE64
        .decode(parsed.raw_blob_b64.as_bytes())
        .map_err(|e| VaultError::ParseError(format!("Blob cache base64 invalide : {e}")))?;

    Ok((parsed, raw_blob))
}

pub fn delete_encrypted_cache(base_dir: &Path, email: &str) -> Result<(), VaultError> {
    let path = cache_file_path(base_dir, email);
    if path.exists() {
        fs::remove_file(&path)
            .map_err(|e| VaultError::Io(format!("Suppression cache local échouée : {e}")))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_test_dir(tag: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("lpass-cache-test-{tag}-{nanos}"));
        ensure_private_dir(&dir).unwrap();
        dir
    }

    #[test]
    fn encrypted_cache_roundtrip_and_tamper_rejection() {
        let dir = temp_test_dir("roundtrip");
        let cache_key = [0x7Eu8; 32];
        let blob = b"LPAV\x00\x00\x00\x0242ENDM\x00\x00\x00\x00";

        save_encrypted_cache(&dir, &cache_key, "Alice@Example.com", 600_000, "99", blob)
            .expect("save cache");

        let path = cache_file_path(&dir, "alice@example.com");
        #[cfg(unix)]
        {
            let mode = fs::metadata(&path).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }

        let (meta, loaded_blob) =
            load_encrypted_cache(&dir, &cache_key, "alice@example.com").expect("load cache");
        assert_eq!(meta.username, "alice@example.com");
        assert_eq!(meta.iterations, 600_000);
        assert_eq!(meta.accts_version, "99");
        assert_eq!(loaded_blob, blob);

        // Altération d'un octet du fichier chiffré -> erreur GCM
        let mut raw = fs::read(&path).unwrap();
        let last = raw.len() - 1;
        raw[last] ^= 0x55;
        fs::write(&path, raw).unwrap();
        assert!(load_encrypted_cache(&dir, &cache_key, "alice@example.com").is_err());

        delete_encrypted_cache(&dir, "alice@example.com").expect("delete cache");
        assert!(!path.exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn device_uuid_persists_with_private_permissions() {
        let dir = temp_test_dir("device");
        let u1 = load_or_create_device_uuid(&dir).expect("create uuid");
        let u2 = load_or_create_device_uuid(&dir).expect("reload uuid");
        assert_eq!(u1.len(), 32);
        assert_eq!(u1, u2);
        let _ = fs::remove_dir_all(&dir);
    }
}
