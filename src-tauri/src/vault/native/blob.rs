use rsa::RsaPrivateKey;
use zeroize::Zeroize;

use super::crypto::{
    decrypt_aes256_b64, decrypt_blob_bytes, decrypt_blob_string, decrypt_prik,
    decrypt_share_key_rsa, MasterKey, ShareKey,
};
use crate::vault::{CustomField, VaultError, VaultItemDetail, VaultItemSummary};

#[derive(Debug, Clone)]
pub struct ParsedShare {
    pub id: String,
    pub name: String,
    pub key: ShareKey,
    pub readonly: bool,
    pub key_source: &'static str,
}

#[derive(Clone)]
pub struct ParsedAccount {
    pub id: String,
    pub name: String,
    pub fullname: String,
    pub group: String,
    pub share: String,
    pub share_id: Option<String>,
    pub username: String,
    pub password: String,
    pub url: String,
    pub note: String,
    pub favorite: bool,
    pub is_secure_note: bool,
    pub pwprotect: bool,
    pub last_modified_gmt: String,
    pub last_touch: String,
    pub custom_fields: Vec<CustomField>,
}

impl Drop for ParsedAccount {
    fn drop(&mut self) {
        self.username.zeroize();
        self.password.zeroize();
        self.note.zeroize();
        for f in &mut self.custom_fields {
            f.value.zeroize();
        }
    }
}

impl ParsedAccount {
    pub fn to_summary(&self) -> VaultItemSummary {
        VaultItemSummary {
            id: self.id.clone(),
            name: self.name.clone(),
            fullname: self.fullname.clone(),
            group: self.group.clone(),
            username: self.username.clone(),
            url: self.url.clone(),
            favorite: self.favorite,
            is_secure_note: self.is_secure_note,
            last_modified_gmt: self.last_modified_gmt.clone(),
            last_touch: self.last_touch.clone(),
        }
    }

    pub fn to_detail(&self) -> VaultItemDetail {
        VaultItemDetail {
            id: self.id.clone(),
            name: self.name.clone(),
            fullname: self.fullname.clone(),
            group: self.group.clone(),
            share: self.share.clone(),
            username: self.username.clone(),
            password: self.password.clone(),
            url: self.url.clone(),
            note: self.note.clone(),
            is_secure_note: self.is_secure_note,
            last_modified_gmt: self.last_modified_gmt.clone(),
            last_touch: self.last_touch.clone(),
            custom_fields: self.custom_fields.clone(),
        }
    }
}

pub struct ParsedVault {
    pub version: String,
    pub accounts: Vec<ParsedAccount>,
    pub shares: Vec<ParsedShare>,
}

/// Décode et déchiffre un blob binaire LastPass complet (`LPAV`, `PRIK`, `SHAR`, `ACCT`, `ACFL`/`ACFN`).
pub fn parse_vault_blob(blob: &[u8], master_key: &MasterKey) -> Result<ParsedVault, VaultError> {
    let mut cursor = 0usize;
    let mut version = String::new();
    let mut private_key: Option<RsaPrivateKey> = None;
    let mut active_share: Option<ParsedShare> = None;
    let mut accounts: Vec<ParsedAccount> = Vec::new();
    let mut shares: Vec<ParsedShare> = Vec::new();

    while cursor < blob.len() {
        if cursor + 8 > blob.len() {
            return Err(VaultError::ParseError(
                "En-tête de chunk tronqué dans le blob LastPass.".into(),
            ));
        }

        let tag = &blob[cursor..cursor + 4];
        let size = u32::from_be_bytes(
            blob[cursor + 4..cursor + 8]
                .try_into()
                .map_err(|_| VaultError::ParseError("Taille chunk invalide.".into()))?,
        ) as usize;
        cursor += 8;

        if cursor.saturating_add(size) > blob.len() {
            return Err(VaultError::ParseError(format!(
                "Chunk {:?} dépasse la taille du blob ({} octets).",
                String::from_utf8_lossy(tag),
                size
            )));
        }

        let payload = &blob[cursor..cursor + size];
        cursor += size;

        match tag {
            b"LPAV" => {
                version = String::from_utf8_lossy(payload).to_string();
            }
            b"PRIK" => {
                let prik_hex = std::str::from_utf8(payload)
                    .map_err(|_| VaultError::ParseError("Chunk PRIK non ASCII.".into()))?;
                if !prik_hex.trim().is_empty() {
                    private_key = Some(decrypt_prik(master_key, prik_hex)?);
                }
            }
            b"SHAR" => {
                let items = read_chunk_items(payload)?;
                let share_id = utf8_item(items.first().copied().unwrap_or(&[]));
                if share_id.is_empty() {
                    active_share = None;
                    continue;
                }

                let share = parse_share_chunk(&items, master_key, private_key.as_ref())
                    .map_err(|e| with_context(e, &format!("SHAR id={share_id}")))?;
                shares.push(share.clone());
                active_share = Some(share);
            }
            b"ACCT" => {
                let items = read_chunk_items(payload)?;
                let key = active_share
                    .as_ref()
                    .map(|s| s.key.as_bytes())
                    .unwrap_or(master_key.as_bytes());
                if let Some(acct) = parse_account_chunk(&items, key, active_share.as_ref())? {
                    accounts.push(acct);
                }
            }
            b"ACFL" | b"ACFN" => {
                if let Some(last) = accounts.last_mut() {
                    let items = read_chunk_items(payload)?;
                    let key = active_share
                        .as_ref()
                        .map(|s| s.key.as_bytes())
                        .unwrap_or(master_key.as_bytes());
                    if let Some(field) = parse_custom_field_chunk(&items, key)
                        .map_err(|e| with_context(e, &format!("ACFL acct_id={}", last.id)))?
                    {
                        last.custom_fields.push(field);
                    }
                }
            }
            b"ENDM" => break,
            _ => {
                // Chunk inconnu ignoré proprement
            }
        }
    }

    Ok(ParsedVault {
        version,
        accounts,
        shares,
    })
}

fn read_chunk_items(payload: &[u8]) -> Result<Vec<&[u8]>, VaultError> {
    let mut items = Vec::new();
    let mut pos = 0usize;
    while pos < payload.len() {
        if pos + 4 > payload.len() {
            return Err(VaultError::ParseError(
                "Longueur d'élément tronquée dans un chunk.".into(),
            ));
        }
        let len = u32::from_be_bytes(
            payload[pos..pos + 4]
                .try_into()
                .map_err(|_| VaultError::ParseError("Longueur item invalide.".into()))?,
        ) as usize;
        pos += 4;
        if pos.saturating_add(len) > payload.len() {
            return Err(VaultError::ParseError(
                "Élément de chunk dépasse la taille du chunk.".into(),
            ));
        }
        items.push(&payload[pos..pos + len]);
        pos += len;
    }
    Ok(items)
}

fn utf8_item(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).to_string()
}

fn decode_url_field(key: &[u8; 32], bytes: &[u8]) -> String {
    if bytes.is_empty() {
        return String::new();
    }
    if bytes[0] == b'!' && bytes.len() >= 33 && (bytes.len() - 1) % 16 == 0 {
        if let Ok(decrypted) = decrypt_blob_string(key, bytes) {
            return decrypted;
        }
    }
    if bytes.len() % 2 == 0 && bytes.iter().all(|b| b.is_ascii_hexdigit()) {
        if let Ok(decoded) = hex::decode(bytes) {
            if let Ok(s) = String::from_utf8(decoded) {
                return s;
            }
        }
    }
    if bytes.len() % 16 == 0 {
        if let Ok(decrypted) = decrypt_blob_string(key, bytes) {
            return decrypted;
        }
    }
    String::from_utf8_lossy(bytes).to_string()
}

fn with_context(err: VaultError, ctx: &str) -> VaultError {
    match err {
        VaultError::ParseError(msg) => VaultError::ParseError(format!("[{ctx}] {msg}")),
        other => other,
    }
}

fn decrypt_field(
    key: &[u8; 32],
    data: &[u8],
    ctx: &str,
) -> Result<String, VaultError> {
    decrypt_blob_string(key, data).map_err(|e| {
        let mode = if data.is_empty() {
            "empty"
        } else if data[0] == b'!' {
            "cbc"
        } else {
            "ecb"
        };
        with_context(e, &format!("{ctx} len={} mode={mode}", data.len()))
    })
}

fn parse_share_chunk(
    items: &[&[u8]],
    master_key: &MasterKey,
    private_key: Option<&RsaPrivateKey>,
) -> Result<ParsedShare, VaultError> {
    let id = utf8_item(items.first().copied().unwrap_or(&[]));
    let rsa_enc_key = utf8_item(items.get(1).copied().unwrap_or(&[]));
    let enc_name_raw = items.get(2).copied().unwrap_or(&[]);
    let readonly = utf8_item(items.get(3).copied().unwrap_or(&[])) == "1";
    let aes_enc_key = items.get(5).copied().unwrap_or(&[]);

    let (share_key, key_source) = if !rsa_enc_key.trim().is_empty() {
        (decrypt_share_via_prik(private_key, &rsa_enc_key)?, "rsa")
    } else if !aes_enc_key.is_empty() {
        let key_bytes = decrypt_blob_bytes(master_key.as_bytes(), aes_enc_key)?;
        if key_bytes.len() == 32 {
            let mut arr = [0u8; 32];
            arr.copy_from_slice(&key_bytes);
            (ShareKey::from_bytes(arr), "aes_raw32")
        } else if key_bytes.len() == 64 && key_bytes.iter().all(|b| b.is_ascii_hexdigit()) {
            let decoded = hex::decode(&key_bytes).map_err(|_| {
                VaultError::ParseError("ShareKey AES hex invalide.".into())
            })?;
            let mut arr = [0u8; 32];
            arr.copy_from_slice(&decoded);
            (ShareKey::from_bytes(arr), "aes_hex64")
        } else {
            return Err(VaultError::ParseError(format!(
                "ShareKey AES longueur inattendue ({}).",
                key_bytes.len()
            )));
        }
    } else {
        return Err(VaultError::ParseError(
            "Chunk SHAR sans clé RSA ni clé AES.".into(),
        ));
    };

    let name = if !enc_name_raw.is_empty() {
        if let Ok(enc_name_str) = std::str::from_utf8(enc_name_raw) {
            decrypt_aes256_b64(share_key.as_bytes(), enc_name_str)
                .or_else(|_| decrypt_field(share_key.as_bytes(), enc_name_raw, "SHAR.name"))?
        } else {
            decrypt_field(share_key.as_bytes(), enc_name_raw, "SHAR.name")?
        }
    } else {
        String::new()
    };

    Ok(ParsedShare {
        id,
        name,
        key: share_key,
        readonly,
        key_source,
    })
}

fn decrypt_share_via_prik(
    private_key: Option<&RsaPrivateKey>,
    rsa_enc_key: &str,
) -> Result<ShareKey, VaultError> {
    let priv_key = private_key.ok_or_else(|| {
        VaultError::ParseError("Dossier partagé rencontré sans clé privée RSA (PRIK).".into())
    })?;
    decrypt_share_key_rsa(priv_key, rsa_enc_key)
}

fn parse_account_chunk(
    items: &[&[u8]],
    key: &[u8; 32],
    active_share: Option<&ParsedShare>,
) -> Result<Option<ParsedAccount>, VaultError> {
    let deleted = utf8_item(items.get(26).copied().unwrap_or(&[])) == "1";
    if deleted {
        return Ok(None);
    }

    let id = utf8_item(items.first().copied().unwrap_or(&[]));
    if id.is_empty() {
        return Ok(None);
    }

    let url = decode_url_field(key, items.get(3).copied().unwrap_or(&[]));
    if url == "http://group" {
        return Ok(None);
    }

    let share_ctx = active_share
        .map(|s| format!("{}({})", s.id, s.key_source))
        .unwrap_or_else(|| "none".into());
    let name = decrypt_field(
        key,
        items.get(1).copied().unwrap_or(&[]),
        &format!("ACCT id={id} share={share_ctx} field=name"),
    )?;
    let raw_group = decrypt_field(
        key,
        items.get(2).copied().unwrap_or(&[]),
        &format!("ACCT id={id} share={share_ctx} field=group"),
    )?;
    let note = decrypt_field(
        key,
        items.get(4).copied().unwrap_or(&[]),
        &format!("ACCT id={id} share={share_ctx} field=note"),
    )?;
    let favorite = utf8_item(items.get(5).copied().unwrap_or(&[])) == "1";
    let username = decrypt_field(
        key,
        items.get(7).copied().unwrap_or(&[]),
        &format!("ACCT id={id} share={share_ctx} field=username"),
    )?;
    let password = decrypt_field(
        key,
        items.get(8).copied().unwrap_or(&[]),
        &format!("ACCT id={id} share={share_ctx} field=password"),
    )?;
    let pwprotect = utf8_item(items.get(9).copied().unwrap_or(&[])) == "1";
    let sn_flag = utf8_item(items.get(11).copied().unwrap_or(&[])) == "1";
    let last_touch = utf8_item(items.get(12).copied().unwrap_or(&[]));
    let last_modified_gmt = utf8_item(items.get(32).copied().unwrap_or(&[]));

    let is_secure_note = sn_flag || url == "http://sn";
    let share_name = active_share.map(|s| s.name.clone()).unwrap_or_default();
    let share_id = active_share.map(|s| s.id.clone());

    let clean_sub = raw_group.trim().trim_matches(['/', '\\']).to_string();
    let group = if !clean_sub.is_empty() {
        clean_sub.clone()
    } else {
        share_name.clone()
    };

    let fullname = match (share_name.is_empty(), clean_sub.is_empty()) {
        (true, true) => name.clone(),
        (true, false) => format!("{clean_sub}/{name}"),
        (false, true) => format!("{share_name}/{name}"),
        (false, false) => format!("{share_name}/{clean_sub}/{name}"),
    };

    let custom_fields = if is_secure_note {
        parse_note_fields(&note)
    } else {
        Vec::new()
    };

    Ok(Some(ParsedAccount {
        id,
        name,
        fullname,
        group,
        share: share_name,
        share_id,
        username,
        password,
        url,
        note,
        favorite,
        is_secure_note,
        pwprotect,
        last_modified_gmt,
        last_touch,
        custom_fields,
    }))
}

fn parse_custom_field_chunk(
    items: &[&[u8]],
    key: &[u8; 32],
) -> Result<Option<CustomField>, VaultError> {
    let field_name = utf8_item(items.first().copied().unwrap_or(&[]));
    if field_name.is_empty() {
        return Ok(None);
    }
    let field_type = utf8_item(items.get(1).copied().unwrap_or(&[]));
    let raw_val = items.get(2).copied().unwrap_or(&[]);

    let value = if raw_val.is_empty() {
        String::new()
    } else if field_type == "checkbox" || field_type == "radio" || field_type == "select-one" {
        utf8_item(raw_val)
    } else {
        decrypt_blob_string(key, raw_val).unwrap_or_else(|_| utf8_item(raw_val))
    };

    Ok(Some(CustomField {
        name: field_name,
        value,
    }))
}

pub fn parse_note_fields(note: &str) -> Vec<CustomField> {
    let mut fields = Vec::new();
    for line in note.lines() {
        if line.starts_with("Notes:") {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            let key = k.trim();
            let val = v.trim();
            if !key.is_empty() && !val.is_empty() && key != "NoteType" {
                fields.push(CustomField {
                    name: key.to_string(),
                    value: val.to_string(),
                });
            }
        }
    }
    fields
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::vault::native::crypto::{
        derive_master_key, encrypt_aes256_cbc_b64, encrypt_blob_bytes_cbc,
    };
    use aes::Aes256;
    use cbc::cipher::block_padding::Pkcs7;
    use cbc::cipher::{BlockEncryptMut, KeyIvInit};
    use rsa::pkcs8::EncodePrivateKey;
    use rsa::{Oaep, RsaPrivateKey, RsaPublicKey};

    fn push_chunk(buf: &mut Vec<u8>, tag: &[u8; 4], payload: &[u8]) {
        buf.extend_from_slice(tag);
        buf.extend_from_slice(&(payload.len() as u32).to_be_bytes());
        buf.extend_from_slice(payload);
    }

    fn push_item(buf: &mut Vec<u8>, data: &[u8]) {
        buf.extend_from_slice(&(data.len() as u32).to_be_bytes());
        buf.extend_from_slice(data);
    }

    fn build_acct_payload(
        key: &[u8; 32],
        id: &str,
        name: &str,
        group: &str,
        url: &str,
        note: &str,
        fav: bool,
        username: &str,
        password: &str,
        sn: bool,
        deleted: bool,
    ) -> Vec<u8> {
        let mut p = Vec::new();
        for idx in 0..=32 {
            match idx {
                0 => push_item(&mut p, id.as_bytes()),
                1 => push_item(&mut p, &encrypt_blob_bytes_cbc(key, name.as_bytes()).unwrap()),
                2 => push_item(&mut p, &encrypt_blob_bytes_cbc(key, group.as_bytes()).unwrap()),
                3 => push_item(&mut p, hex::encode(url.as_bytes()).as_bytes()),
                4 => push_item(&mut p, &encrypt_blob_bytes_cbc(key, note.as_bytes()).unwrap()),
                5 => push_item(&mut p, if fav { b"1" } else { b"0" }),
                7 => push_item(&mut p, &encrypt_blob_bytes_cbc(key, username.as_bytes()).unwrap()),
                8 => push_item(&mut p, &encrypt_blob_bytes_cbc(key, password.as_bytes()).unwrap()),
                11 => push_item(&mut p, if sn { b"1" } else { b"0" }),
                12 => push_item(&mut p, b"1700000100"),
                26 => push_item(&mut p, if deleted { b"1" } else { b"0" }),
                32 => push_item(&mut p, b"1700000200"),
                _ => push_item(&mut p, b""),
            }
        }
        p
    }

    #[test]
    fn parses_synthetic_blob_with_logins_notes_fields_and_shared_folders() {
        let master_key = derive_master_key("alice@example.com", "master-pw", 10).unwrap();
        let mut rng = rsa::rand_core::OsRng;
        let priv_key = RsaPrivateKey::new(&mut rng, 2048).unwrap();
        let pub_key = RsaPublicKey::from(&priv_key);

        let der = priv_key.to_pkcs8_der().unwrap();
        let prik_plain = format!("LastPassPrivateKey<{}>LastPassPrivateKey", hex::encode(der.as_bytes()));
        let prik_enc = cbc::Encryptor::<Aes256>::new_from_slices(
            master_key.as_bytes(),
            &master_key.as_bytes()[..16],
        )
        .unwrap()
        .encrypt_padded_vec_mut::<Pkcs7>(prik_plain.as_bytes());

        let mut blob = Vec::new();
        push_chunk(&mut blob, b"LPAV", b"42");
        push_chunk(&mut blob, b"PRIK", hex::encode(prik_enc).as_bytes());

        // 1. Identifiant personnel + champ personnalisé ACFL
        let acct1 = build_acct_payload(
            master_key.as_bytes(),
            "101",
            "GitHub",
            "Dev",
            "https://github.com",
            "Clé SSH",
            true,
            "alice",
            "ghp_secret",
            false,
            false,
        );
        push_chunk(&mut blob, b"ACCT", &acct1);

        let mut acfl = Vec::new();
        push_item(&mut acfl, b"Organisation");
        push_item(&mut acfl, b"text");
        push_item(
            &mut acfl,
            &encrypt_blob_bytes_cbc(master_key.as_bytes(), b"Acme").unwrap(),
        );
        push_chunk(&mut blob, b"ACFL", &acfl);

        // 2. Chunk inconnu ignoré sans erreur
        push_chunk(&mut blob, b"ZZZZ", b"ignored payload");

        // 3. Note sécurisée
        let acct2 = build_acct_payload(
            master_key.as_bytes(),
            "102",
            "Carte Visa",
            "Banque",
            "http://sn",
            "NoteType:Payment Card\nNumber:41112222\nNotes:PIN 0000",
            false,
            "",
            "",
            true,
            false,
        );
        push_chunk(&mut blob, b"ACCT", &acct2);

        // 4. Dossier partagé SHAR + entrée chiffrée avec ShareKey RSA-OAEP
        let share_secret = [0x5Au8; 32];
        let rsa_ct = pub_key
            .encrypt(
                &mut rng,
                Oaep::new::<sha1::Sha1>(),
                hex::encode(share_secret).as_bytes(),
            )
            .unwrap();
        let share_name_enc = encrypt_aes256_cbc_b64(&share_secret, "Shared-Equipe").unwrap();

        let mut shar = Vec::new();
        push_item(&mut shar, b"9001");
        push_item(&mut shar, hex::encode(rsa_ct).as_bytes());
        push_item(&mut shar, share_name_enc.as_bytes());
        push_item(&mut shar, b"0");
        push_chunk(&mut blob, b"SHAR", &shar);

        let acct3 = build_acct_payload(
            &share_secret,
            "103",
            "AWS Prod",
            "Cloud",
            "https://console.aws.amazon.com",
            "Compte équipe",
            false,
            "ops@acme.io",
            "aws-root-pw",
            false,
            false,
        );
        push_chunk(&mut blob, b"ACCT", &acct3);

        // 5. Entrée supprimée (doit être ignorée)
        let acct4 = build_acct_payload(
            &share_secret,
            "104",
            "Obsolète",
            "",
            "https://old.example.com",
            "",
            false,
            "old",
            "oldpw",
            false,
            true,
        );
        push_chunk(&mut blob, b"ACCT", &acct4);
        push_chunk(&mut blob, b"ENDM", b"");

        let parsed = parse_vault_blob(&blob, &master_key).expect("parse synthetic blob");
        assert_eq!(parsed.version, "42");
        assert_eq!(parsed.shares.len(), 1);
        assert_eq!(parsed.shares[0].name, "Shared-Equipe");
        assert_eq!(parsed.accounts.len(), 3);

        // Vérification item 1
        assert_eq!(parsed.accounts[0].id, "101");
        assert_eq!(parsed.accounts[0].name, "GitHub");
        assert_eq!(parsed.accounts[0].group, "Dev");
        assert_eq!(parsed.accounts[0].fullname, "Dev/GitHub");
        assert_eq!(parsed.accounts[0].password, "ghp_secret");
        assert!(parsed.accounts[0].favorite);
        assert_eq!(parsed.accounts[0].custom_fields.len(), 1);
        assert_eq!(parsed.accounts[0].custom_fields[0].name, "Organisation");
        assert_eq!(parsed.accounts[0].custom_fields[0].value, "Acme");

        // Vérification note sécurisée
        assert!(parsed.accounts[1].is_secure_note);
        assert_eq!(parsed.accounts[1].custom_fields.len(), 1);
        assert_eq!(parsed.accounts[1].custom_fields[0].name, "Number");
        assert_eq!(parsed.accounts[1].custom_fields[0].value, "41112222");

        // Vérification dossier partagé
        assert_eq!(parsed.accounts[2].id, "103");
        assert_eq!(parsed.accounts[2].share, "Shared-Equipe");
        assert_eq!(parsed.accounts[2].group, "Cloud");
        assert_eq!(parsed.accounts[2].fullname, "Shared-Equipe/Cloud/AWS Prod");
        assert_eq!(parsed.accounts[2].password, "aws-root-pw");
    }
}
