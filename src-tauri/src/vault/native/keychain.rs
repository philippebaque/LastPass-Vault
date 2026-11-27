use zeroize::{Zeroize, ZeroizeOnDrop};

use super::crypto::{normalize_email, MasterKey};
use crate::vault::VaultError;

const KEYCHAIN_SERVICE: &str = "com.philoxera.lastpass-mac.native-unlock";

#[derive(Clone, Zeroize, ZeroizeOnDrop)]
pub struct QuickUnlockBundle {
    pub master_key: [u8; 32],
    pub cache_key: [u8; 32],
}

impl QuickUnlockBundle {
    pub fn as_master_key(&self) -> MasterKey {
        MasterKey::from_bytes(self.master_key)
    }
}

#[cfg(target_os = "macos")]
pub fn store_unlock_bundle(email: &str, bundle: &QuickUnlockBundle) -> Result<(), VaultError> {
    let account = normalize_email(email);
    let mut secret = Vec::with_capacity(64);
    secret.extend_from_slice(&bundle.master_key);
    secret.extend_from_slice(&bundle.cache_key);

    let res = security_framework::passwords::set_generic_password(
        KEYCHAIN_SERVICE,
        &account,
        &secret,
    );
    secret.zeroize();
    res.map_err(|e| {
        VaultError::Io(format!(
            "Impossible d'enregistrer les clés de déverrouillage dans le Trousseau macOS : {e}"
        ))
    })
}

#[cfg(not(target_os = "macos"))]
pub fn store_unlock_bundle(_email: &str, _bundle: &QuickUnlockBundle) -> Result<(), VaultError> {
    Ok(())
}

#[cfg(target_os = "macos")]
pub fn has_unlock_bundle(email: &str) -> bool {
    let account = normalize_email(email);
    security_framework::passwords::get_generic_password(KEYCHAIN_SERVICE, &account).is_ok()
}

#[cfg(not(target_os = "macos"))]
pub fn has_unlock_bundle(_email: &str) -> bool {
    false
}

#[cfg(target_os = "macos")]
pub fn load_unlock_bundle(email: &str) -> Result<QuickUnlockBundle, VaultError> {
    let account = normalize_email(email);
    let mut raw = security_framework::passwords::get_generic_password(KEYCHAIN_SERVICE, &account)
        .map_err(|_| {
            VaultError::NotFound("Aucune clé de déverrouillage rapide dans le Trousseau.".into())
        })?;

    if raw.len() != 64 {
        raw.zeroize();
        return Err(VaultError::ParseError(
            "Entrée de déverrouillage Trousseau invalide.".into(),
        ));
    }

    let mut master_key = [0u8; 32];
    let mut cache_key = [0u8; 32];
    master_key.copy_from_slice(&raw[..32]);
    cache_key.copy_from_slice(&raw[32..64]);
    raw.zeroize();

    Ok(QuickUnlockBundle {
        master_key,
        cache_key,
    })
}

#[cfg(not(target_os = "macos"))]
pub fn load_unlock_bundle(_email: &str) -> Result<QuickUnlockBundle, VaultError> {
    Err(VaultError::CommandFailed(
        "Trousseau macOS indisponible sur cette plateforme.".into(),
    ))
}

#[cfg(target_os = "macos")]
pub fn delete_unlock_bundle(email: &str) -> Result<(), VaultError> {
    let account = normalize_email(email);
    match security_framework::passwords::delete_generic_password(KEYCHAIN_SERVICE, &account) {
        Ok(()) => Ok(()),
        Err(e) if e.code() == -25300 => Ok(()), // errSecItemNotFound
        Err(e) => Err(VaultError::Io(format!(
            "Suppression Trousseau macOS échouée : {e}"
        ))),
    }
}

#[cfg(not(target_os = "macos"))]
pub fn delete_unlock_bundle(_email: &str) -> Result<(), VaultError> {
    Ok(())
}

#[cfg(target_os = "macos")]
#[link(name = "LocalAuthentication", kind = "framework")]
extern "C" {}

/// Vérifie si Touch ID ou l'authentification macOS est disponible, et sollicite l'utilisateur.
#[cfg(target_os = "macos")]
pub async fn prompt_touch_id(reason: &str) -> Result<(), VaultError> {
    let reason_owned = reason.to_string();
    tokio::task::spawn_blocking(move || prompt_touch_id_blocking(&reason_owned))
        .await
        .map_err(|_| VaultError::CommandFailed("Tâche Touch ID interrompue.".into()))?
}

#[cfg(target_os = "macos")]
fn prompt_touch_id_blocking(reason: &str) -> Result<(), VaultError> {
    use block2::RcBlock;
    use objc2::msg_send;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyClass, AnyObject, Bool};
    use objc2_foundation::NSString;
    use std::sync::mpsc;
    use std::sync::{Arc, Mutex};

    const LA_POLICY_DEVICE_OWNER_AUTH: isize = 2; // Touch ID avec repli mot de passe macOS

    let cls = AnyClass::get(c"LAContext").ok_or_else(|| {
        VaultError::CommandFailed("Framework LocalAuthentication indisponible.".into())
    })?;

    let ctx: Retained<AnyObject> = unsafe { msg_send![cls, new] };
    let mut err_ptr: *mut AnyObject = std::ptr::null_mut();
    let can_eval: Bool = unsafe {
        msg_send![&ctx, canEvaluatePolicy: LA_POLICY_DEVICE_OWNER_AUTH, error: &mut err_ptr]
    };
    if !can_eval.as_bool() {
        return Err(VaultError::CommandFailed(
            "Touch ID / authentification macOS indisponible sur ce Mac.".into(),
        ));
    }

    let (tx, rx) = mpsc::channel::<Result<(), String>>();
    let tx_slot = Arc::new(Mutex::new(Some(tx)));
    let tx_clone = Arc::clone(&tx_slot);

    let reply_block = RcBlock::new(move |success: Bool, error: *mut AnyObject| {
        let outcome = if success.as_bool() {
            Ok(())
        } else if !error.is_null() {
            let desc: Retained<NSString> = unsafe { msg_send![error, localizedDescription] };
            Err(desc.to_string())
        } else {
            Err("Authentification Touch ID annulée.".to_string())
        };
        if let Ok(mut guard) = tx_clone.lock() {
            if let Some(sender) = guard.take() {
                let _ = sender.send(outcome);
            }
        }
    });

    let reason_ns = NSString::from_str(reason);
    let block_ptr = RcBlock::as_ptr(&reply_block);
    unsafe {
        let _: () = msg_send![
            &ctx,
            evaluatePolicy: LA_POLICY_DEVICE_OWNER_AUTH,
            localizedReason: &*reason_ns,
            reply: block_ptr
        ];
    }

    let res = rx
        .recv()
        .map_err(|_| VaultError::CommandFailed("Dialogue Touch ID interrompu.".into()))?;
    res.map_err(VaultError::TwoFactorRequired)
}

#[cfg(not(target_os = "macos"))]
pub async fn prompt_touch_id(_reason: &str) -> Result<(), VaultError> {
    Err(VaultError::CommandFailed(
        "Touch ID disponible uniquement sur macOS.".into(),
    ))
}
