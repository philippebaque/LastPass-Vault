use aes::Aes256;
use aes_gcm::aead::{Aead, KeyInit as GcmKeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use cbc::cipher::block_padding::Pkcs7;
use cbc::cipher::{BlockDecryptMut, BlockEncryptMut, KeyIvInit};
use pbkdf2::pbkdf2_hmac;
use rand::RngCore;
use rsa::pkcs8::DecodePrivateKey;
use rsa::{Oaep, RsaPrivateKey};
use sha2::{Digest, Sha256};
use std::fmt;
use zeroize::{Zeroize, ZeroizeOnDrop};

use crate::vault::VaultError;

#[derive(Clone, Zeroize, ZeroizeOnDrop)]
pub struct MasterKey([u8; 32]);

impl MasterKey {
    pub fn from_bytes(bytes: [u8; 32]) -> Self {
        Self(bytes)
    }

    pub fn as_bytes(&self) -> &[u8; 32] {
        &self.0
    }
}

impl fmt::Debug for MasterKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("MasterKey([REDACTED])")
    }
}

#[derive(Clone, Zeroize, ZeroizeOnDrop)]
pub struct ShareKey([u8; 32]);

impl ShareKey {
    pub fn from_bytes(bytes: [u8; 32]) -> Self {
        Self(bytes)
    }

    pub fn as_bytes(&self) -> &[u8; 32] {
        &self.0
    }
}

impl fmt::Debug for ShareKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("ShareKey([REDACTED])")
    }
}

pub fn normalize_email(email: &str) -> String {
    email.trim().to_lowercase()
}

pub fn derive_master_key(
    email: &str,
    password: &str,
    iterations: u32,
) -> Result<MasterKey, VaultError> {
    if iterations == 0 {
        return Err(VaultError::ParseError(
            "Nombre d'itérations PBKDF2 invalide (0).".into(),
        ));
    }

    let normalized_email = normalize_email(email);
    let mut key = [0u8; 32];

    if iterations == 1 {
        let mut hasher = Sha256::new();
        hasher.update(normalized_email.as_bytes());
        hasher.update(password.as_bytes());
        let digest = hasher.finalize();
        key.copy_from_slice(&digest);
    } else {
        pbkdf2_hmac::<Sha256>(
            password.as_bytes(),
            normalized_email.as_bytes(),
            iterations,
            &mut key,
        );
    }

    Ok(MasterKey(key))
}

pub fn derive_login_hash(
    master_key: &MasterKey,
    password: &str,
    iterations: u32,
) -> Result<String, VaultError> {
    if iterations == 0 {
        return Err(VaultError::ParseError(
            "Nombre d'itérations PBKDF2 invalide (0).".into(),
        ));
    }

    if iterations == 1 {
        let mut key_hex = hex::encode(master_key.as_bytes());
        let mut hasher = Sha256::new();
        hasher.update(key_hex.as_bytes());
        hasher.update(password.as_bytes());
        let digest = hasher.finalize();
        key_hex.zeroize();
        Ok(hex::encode(digest))
    } else {
        let mut out = [0u8; 32];
        pbkdf2_hmac::<Sha256>(master_key.as_bytes(), password.as_bytes(), 1, &mut out);
        let hex_hash = hex::encode(out);
        out.zeroize();
        Ok(hex_hash)
    }
}

/// Déchiffre un champ binaire du blob LastPass (AES-256-CBC avec préfixe '!' + IV 16 octets, ou AES-256-ECB).
pub fn decrypt_blob_bytes(key: &[u8; 32], data: &[u8]) -> Result<Vec<u8>, VaultError> {
    if data.is_empty() {
        return Ok(Vec::new());
    }

    if data[0] == b'!' && data.len() >= 33 && (data.len() - 1) % 16 == 0 {
        let iv = &data[1..17];
        let ct = &data[17..];
        let decryptor = cbc::Decryptor::<Aes256>::new_from_slices(key, iv)
            .map_err(|e| VaultError::ParseError(format!("Initialisation AES-CBC impossible : {e}")))?;
        decryptor
            .decrypt_padded_vec_mut::<Pkcs7>(ct)
            .map_err(|_| VaultError::ParseError("Échec du déchiffrement AES-256-CBC.".into()))
    } else if data.len() % 16 == 0 {
        let decryptor = ecb::Decryptor::<Aes256>::new_from_slice(key)
            .map_err(|e| VaultError::ParseError(format!("Initialisation AES-ECB impossible : {e}")))?;
        decryptor
            .decrypt_padded_vec_mut::<Pkcs7>(data)
            .map_err(|_| VaultError::ParseError("Échec du déchiffrement AES-256-ECB.".into()))
    } else {
        Err(VaultError::ParseError(format!(
            "Longueur de bloc chiffré invalide ({} octets).",
            data.len()
        )))
    }
}

pub fn decrypt_blob_string(key: &[u8; 32], data: &[u8]) -> Result<String, VaultError> {
    if data.is_empty() {
        return Ok(String::new());
    }
    let mut pt = decrypt_blob_bytes(key, data)?;
    let res = match std::str::from_utf8(&pt) {
        Ok(s) => s.to_string(),
        Err(_) => pt.iter().map(|&b| char::from(b)).collect(),
    };
    pt.zeroize();
    Ok(res)
}

pub fn encrypt_blob_bytes_cbc(key: &[u8; 32], plaintext: &[u8]) -> Result<Vec<u8>, VaultError> {
    let mut iv = [0u8; 16];
    rand::rng().fill_bytes(&mut iv);
    encrypt_blob_bytes_cbc_with_iv(key, &iv, plaintext)
}

pub fn encrypt_blob_bytes_cbc_with_iv(
    key: &[u8; 32],
    iv: &[u8; 16],
    plaintext: &[u8],
) -> Result<Vec<u8>, VaultError> {
    let encryptor = cbc::Encryptor::<Aes256>::new_from_slices(key, iv)
        .map_err(|e| VaultError::ParseError(format!("Initialisation AES-CBC impossible : {e}")))?;
    let ct = encryptor.encrypt_padded_vec_mut::<Pkcs7>(plaintext);
    let mut out = Vec::with_capacity(1 + 16 + ct.len());
    out.push(b'!');
    out.extend_from_slice(iv);
    out.extend_from_slice(&ct);
    Ok(out)
}

/// Déchiffre les champs texte LastPass encodés en `!base64(iv)|base64(ct)` ou en base64 brut (CBC/ECB).
pub fn decrypt_aes256_b64(key: &[u8; 32], encoded: &str) -> Result<String, VaultError> {
    let trimmed = encoded.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }

    if let Some(rest) = trimmed.strip_prefix('!') {
        if let Some((iv_b64, ct_b64)) = rest.split_once('|') {
            let iv = BASE64
                .decode(iv_b64)
                .map_err(|e| VaultError::ParseError(format!("IV base64 invalide : {e}")))?;
            let ct = BASE64
                .decode(ct_b64)
                .map_err(|e| VaultError::ParseError(format!("Ciphertext base64 invalide : {e}")))?;
            let decryptor = cbc::Decryptor::<Aes256>::new_from_slices(key, &iv)
                .map_err(|e| VaultError::ParseError(format!("AES-CBC invalide : {e}")))?;
            let mut pt = decryptor
                .decrypt_padded_vec_mut::<Pkcs7>(&ct)
                .map_err(|_| VaultError::ParseError("Échec déchiffrement AES-CBC base64.".into()))?;
            let res = String::from_utf8(pt.clone())
                .map_err(|_| VaultError::ParseError("Champ base64 déchiffré non UTF-8.".into()));
            pt.zeroize();
            return res;
        }
    }

    let raw = BASE64
        .decode(trimmed)
        .map_err(|e| VaultError::ParseError(format!("Base64 invalide : {e}")))?;
    decrypt_blob_string(key, &raw)
}

/// Chiffre une chaîne au format API LastPass `!base64(iv)|base64(ct)`.
/// Conforme à `_encrypt_and_base64` de `lastpass-cli` : une chaîne vide reste vide.
pub fn encrypt_aes256_cbc_b64(key: &[u8; 32], plaintext: &str) -> Result<String, VaultError> {
    if plaintext.is_empty() {
        return Ok(String::new());
    }
    let mut iv = [0u8; 16];
    rand::rng().fill_bytes(&mut iv);
    let encryptor = cbc::Encryptor::<Aes256>::new_from_slices(key, &iv)
        .map_err(|e| VaultError::ParseError(format!("Initialisation AES-CBC impossible : {e}")))?;
    let ct = encryptor.encrypt_padded_vec_mut::<Pkcs7>(plaintext.as_bytes());
    Ok(format!("!{}|{}", BASE64.encode(iv), BASE64.encode(ct)))
}

const PRIK_PREFIX: &str = "LastPassPrivateKey<";
const PRIK_SUFFIX: &str = ">LastPassPrivateKey";

/// Déchiffre le chunk `PRIK` (ou `privatekeyenc`) contenant la clé privée RSA PKCS#8 DER encapsulée.
pub fn decrypt_prik(master_key: &MasterKey, prik_hex: &str) -> Result<RsaPrivateKey, VaultError> {
    let trimmed = prik_hex.trim();
    if trimmed.is_empty() {
        return Err(VaultError::ParseError("Clé privée RSA (PRIK) vide.".into()));
    }

    let mut plaintext = if trimmed.starts_with('!') && trimmed.contains('|') {
        decrypt_aes256_b64(master_key.as_bytes(), trimmed)?.into_bytes()
    } else {
        let raw = hex::decode(trimmed)
            .map_err(|e| VaultError::ParseError(format!("PRIK hex invalide : {e}")))?;

        if raw.first() == Some(&b'!') && raw.len() >= 33 && (raw.len() - 1) % 16 == 0 {
            decrypt_blob_bytes(master_key.as_bytes(), &raw)?
        } else {
            // LastPass chiffre historiquement PRIK en AES-256-CBC avec IV = key[0..16] (ou ECB si itérations == 1)
            let cbc_attempt = cbc::Decryptor::<Aes256>::new_from_slices(
                master_key.as_bytes(),
                &master_key.as_bytes()[..16],
            )
            .ok()
            .and_then(|dec| dec.decrypt_padded_vec_mut::<Pkcs7>(&raw).ok())
            .filter(|pt| pt.starts_with(PRIK_PREFIX.as_bytes()));

            if let Some(pt) = cbc_attempt {
                pt
            } else {
                let ecb_attempt = ecb::Decryptor::<Aes256>::new_from_slice(master_key.as_bytes())
                    .ok()
                    .and_then(|dec| dec.decrypt_padded_vec_mut::<Pkcs7>(&raw).ok())
                    .filter(|pt| pt.starts_with(PRIK_PREFIX.as_bytes()));

                ecb_attempt.ok_or_else(|| {
                    VaultError::ParseError(
                        "Impossible de déchiffrer la clé privée RSA (PRIK).".into(),
                    )
                })?
            }
        }
    };

    let parse_res = std::str::from_utf8(&plaintext)
        .map_err(|_| VaultError::ParseError("Contenu PRIK déchiffré non UTF-8.".into()))
        .and_then(|text| {
            let inner_hex = text
                .strip_prefix(PRIK_PREFIX)
                .and_then(|s| s.strip_suffix(PRIK_SUFFIX))
                .ok_or_else(|| {
                    VaultError::ParseError("Format LastPassPrivateKey inattendu.".into())
                })?;
            hex::decode(inner_hex)
                .map_err(|e| VaultError::ParseError(format!("DER PKCS#8 hex invalide : {e}")))
        });
    plaintext.zeroize();
    let mut der_bytes = parse_res?;

    let key_res = RsaPrivateKey::from_pkcs8_der(&der_bytes)
        .map_err(|e| VaultError::ParseError(format!("Parsing clé RSA PKCS#8 échoué : {e}")));
    der_bytes.zeroize();
    key_res
}

/// Déchiffre la clé AES-256 d'un dossier partagé (`SHAR`) via RSA-OAEP-SHA1.
pub fn decrypt_share_key_rsa(
    private_key: &RsaPrivateKey,
    rsa_encrypted_hex: &str,
) -> Result<ShareKey, VaultError> {
    let ct = hex::decode(rsa_encrypted_hex.trim())
        .map_err(|e| VaultError::ParseError(format!("Clé SHAR hex invalide : {e}")))?;

    let padding = Oaep::new::<sha1::Sha1>();
    let mut decrypted = private_key
        .decrypt(padding, &ct)
        .map_err(|e| VaultError::ParseError(format!("Déchiffrement RSA-OAEP SHAR échoué : {e}")))?;

    let mut raw_key = [0u8; 32];
    if decrypted.len() == 64 && decrypted.iter().all(|b| b.is_ascii_hexdigit()) {
        let mut decoded = hex::decode(&decrypted)
            .map_err(|e| VaultError::ParseError(format!("ShareKey hex invalide : {e}")))?;
        decrypted.zeroize();
        if decoded.len() != 32 {
            decoded.zeroize();
            return Err(VaultError::ParseError("ShareKey RSA != 32 octets.".into()));
        }
        raw_key.copy_from_slice(&decoded);
        decoded.zeroize();
    } else if decrypted.len() == 32 {
        raw_key.copy_from_slice(&decrypted);
        decrypted.zeroize();
    } else {
        let len = decrypted.len();
        decrypted.zeroize();
        return Err(VaultError::ParseError(format!(
            "Longueur ShareKey RSA inattendue ({len} octets)."
        )));
    }

    Ok(ShareKey::from_bytes(raw_key))
}

/// Chiffrement authentifié AES-256-GCM pour le cache local sur disque.
pub fn seal_aes_gcm(
    key: &[u8; 32],
    aad: &[u8],
    plaintext: &[u8],
) -> Result<([u8; 12], Vec<u8>), VaultError> {
    let cipher = Aes256Gcm::new_from_slice(key)
        .map_err(|e| VaultError::Io(format!("Initialisation AES-GCM impossible : {e}")))?;
    let mut nonce_bytes = [0u8; 12];
    rand::rng().fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ct = cipher
        .encrypt(
            nonce,
            Payload {
                msg: plaintext,
                aad,
            },
        )
        .map_err(|e| VaultError::Io(format!("Échec chiffrement cache AES-GCM : {e}")))?;
    Ok((nonce_bytes, ct))
}

/// Déchiffrement authentifié AES-256-GCM pour le cache local sur disque.
pub fn open_aes_gcm(
    key: &[u8; 32],
    aad: &[u8],
    nonce_bytes: &[u8; 12],
    ciphertext: &[u8],
) -> Result<Vec<u8>, VaultError> {
    let cipher = Aes256Gcm::new_from_slice(key)
        .map_err(|e| VaultError::Io(format!("Initialisation AES-GCM impossible : {e}")))?;
    let nonce = Nonce::from_slice(nonce_bytes);
    cipher
        .decrypt(
            nonce,
            Payload {
                msg: ciphertext,
                aad,
            },
        )
        .map_err(|_| {
            VaultError::ParseError(
                "Cache local corrompu ou clé de déchiffrement invalide.".into(),
            )
        })
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use rsa::pkcs8::EncodePrivateKey;
    use rsa::RsaPublicKey;

    #[test]
    fn kdf_pbkdf2_and_login_hash_are_deterministic() {
        let key_a = derive_master_key("Alice@Example.COM ", "correct horse battery", 1000)
            .expect("kdf should succeed");
        let key_b = derive_master_key("alice@example.com", "correct horse battery", 1000)
            .expect("kdf should succeed");
        assert_eq!(key_a.as_bytes(), key_b.as_bytes());

        let hash_a =
            derive_login_hash(&key_a, "correct horse battery", 1000).expect("hash should succeed");
        let hash_b =
            derive_login_hash(&key_b, "correct horse battery", 1000).expect("hash should succeed");
        assert_eq!(hash_a, hash_b);
        assert_eq!(hash_a.len(), 64);

        // Itérations == 1 (mode legacy SHA-256)
        let legacy_key = derive_master_key("alice@example.com", "secret", 1).expect("legacy kdf");
        let legacy_hash =
            derive_login_hash(&legacy_key, "secret", 1).expect("legacy login hash");
        assert_eq!(legacy_hash.len(), 64);
        assert_ne!(legacy_key.as_bytes(), key_a.as_bytes());
    }

    #[test]
    fn aes_cbc_and_ecb_roundtrip() {
        let key = [0x42u8; 32];
        let secret = "MotDePasseTrèsSecret!@#";

        // Blob CBC (! + IV + CT)
        let cbc_blob = encrypt_blob_bytes_cbc(&key, secret.as_bytes()).expect("cbc encrypt");
        assert_eq!(cbc_blob[0], b'!');
        assert_eq!(
            decrypt_blob_string(&key, &cbc_blob).expect("cbc decrypt"),
            secret
        );

        // Blob ECB
        let encryptor = ecb::Encryptor::<Aes256>::new_from_slice(&key).expect("ecb init");
        let ecb_blob = encryptor.encrypt_padded_vec_mut::<Pkcs7>(secret.as_bytes());
        assert_eq!(
            decrypt_blob_string(&key, &ecb_blob).expect("ecb decrypt"),
            secret
        );

        // Chaîne vide
        assert_eq!(decrypt_blob_string(&key, &[]).expect("empty"), "");

        // Mauvaise clé doit échouer
        let wrong_key = [0x99u8; 32];
        assert!(decrypt_blob_string(&wrong_key, &cbc_blob).is_err());

        // Format API !b64(iv)|b64(ct)
        let b64 = encrypt_aes256_cbc_b64(&key, secret).expect("b64 encrypt");
        assert!(b64.starts_with('!'));
        assert!(b64.contains('|'));
        assert_eq!(decrypt_aes256_b64(&key, &b64).expect("b64 decrypt"), secret);
    }

    #[test]
    fn rsa_prik_and_share_key_roundtrip() {
        let mut rng = rsa::rand_core::OsRng;
        let priv_key = RsaPrivateKey::new(&mut rng, 2048).expect("rsa keygen");
        let pub_key = RsaPublicKey::from(&priv_key);

        let der = priv_key.to_pkcs8_der().expect("pkcs8 der");
        let formatted_prik = format!("{PRIK_PREFIX}{}{PRIK_SUFFIX}", hex::encode(der.as_bytes()));

        let master_key = derive_master_key("alice@example.com", "pw", 10).expect("master key");
        let prik_encryptor = cbc::Encryptor::<Aes256>::new_from_slices(
            master_key.as_bytes(),
            &master_key.as_bytes()[..16],
        )
        .expect("prik enc");
        let prik_ct = prik_encryptor.encrypt_padded_vec_mut::<Pkcs7>(formatted_prik.as_bytes());
        let prik_hex = hex::encode(prik_ct);

        let recovered_priv = decrypt_prik(&master_key, &prik_hex).expect("decrypt prik");

        let share_secret = [0xABu8; 32];
        let share_hex_ascii = hex::encode(share_secret);
        let rsa_ct = pub_key
            .encrypt(&mut rng, Oaep::new::<sha1::Sha1>(), share_hex_ascii.as_bytes())
            .expect("rsa oaep encrypt");

        let recovered_share =
            decrypt_share_key_rsa(&recovered_priv, &hex::encode(rsa_ct)).expect("decrypt share");
        assert_eq!(recovered_share.as_bytes(), &share_secret);
    }

    #[test]
    fn aes_gcm_cache_seal_open_and_tamper_detection() {
        let key = [0x11u8; 32];
        let aad = b"LPNC1:alice@example.com";
        let data = b"secret cached blob bytes";

        let (nonce, mut ct) = seal_aes_gcm(&key, aad, data).expect("seal");
        let opened = open_aes_gcm(&key, aad, &nonce, &ct).expect("open");
        assert_eq!(opened, data);

        // Altération d'un octet -> rejet
        ct[0] ^= 0xFF;
        assert!(open_aes_gcm(&key, aad, &nonce, &ct).is_err());
    }
}
