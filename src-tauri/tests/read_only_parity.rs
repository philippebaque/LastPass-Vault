#![cfg(unix)]

use lastpass_mac_lib::vault::lpass::LpassCliProvider;
use lastpass_mac_lib::vault::native::NativeLastPassProvider;
use lastpass_mac_lib::vault::{LoginOutcome, LoginRequest, SyncMode, VaultProvider};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};
use std::process::Command;

fn sha256_hex(s: &str) -> String {
    let mut h = Sha256::new();
    h.update(s.as_bytes());
    hex::encode(h.finalize())
}

#[derive(Debug, Deserialize)]
struct FullExportRow {
    #[serde(default)]
    id: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    username: String,
    #[serde(default)]
    password: String,
    #[serde(default)]
    extra: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    fav: String,
    #[serde(default)]
    grouping: String,
    #[serde(default)]
    group: String,
}

fn fetch_lpass_full_export() -> BTreeMap<String, FullExportRow> {
    let output = Command::new("/opt/homebrew/bin/lpass")
        .args([
            "export",
            "--sync=no",
            "--color=never",
            "--fields=id,url,username,password,extra,name,fav,grouping,group",
        ])
        .output()
        .expect("lpass export failed");
    assert!(
        output.status.success(),
        "lpass export failed: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let csv_text = String::from_utf8_lossy(&output.stdout);
    let mut rdr = csv::ReaderBuilder::new()
        .has_headers(true)
        .flexible(true)
        .from_reader(csv_text.as_bytes());

    let mut map = BTreeMap::new();
    for res in rdr.deserialize::<FullExportRow>() {
        let row = res.expect("csv row");
        if !row.id.is_empty() {
            map.insert(row.id.clone(), row);
        }
    }
    map
}

/// Test d'intégration manuel en lecture seule face à `lpass`.
/// Exécution :
///   LPASS_EMAIL="vous@exemple.com" LPASS_PASSWORD="..." \
///   cargo test --test read_only_parity -- --ignored --nocapture
#[tokio::test]
#[ignore]
async fn compare_native_read_only_against_lpass_cli() {
    let email = std::env::var("LPASS_EMAIL").expect("LPASS_EMAIL requis");
    let password = std::env::var("LPASS_PASSWORD").expect("LPASS_PASSWORD requis");
    let otp = std::env::var("LPASS_OTP").ok();

    let lpass = LpassCliProvider::new().expect("lpass CLI doit être installé et connecté");
    let lpass_status = lpass.status().await.expect("lpass status");
    assert!(
        lpass_status.logged_in,
        "Connectez d'abord lpass CLI (`lpass login`) avant le test de parité."
    );

    let native = NativeLastPassProvider::new();
    let outcome = native
        .login(LoginRequest {
            username: email.clone(),
            password: password.clone(),
            otp: otp.clone(),
            trust_device: false,
        })
        .await
        .expect("native login");

    match outcome {
        LoginOutcome::LoggedIn { .. } => {}
        LoginOutcome::RequiresPushOrOtp { prompt } => {
            println!("2FA Push déclenchée : {prompt}");
            println!("Approuvez la notification sur votre téléphone OU tapez le code à 6 chiffres + Entrée :");

            let (otp_tx, mut otp_rx) = tokio::sync::oneshot::channel::<String>();
            std::thread::spawn(move || {
                let mut line = String::new();
                if std::io::stdin().read_line(&mut line).is_ok() {
                    let trimmed = line.trim().to_string();
                    if !trimmed.is_empty() {
                        let _ = otp_tx.send(trimmed);
                    }
                }
            });

            tokio::select! {
                push_res = native.poll_push_login() => {
                    let auth = push_res
                        .expect("poll push")
                        .expect("push non annulé");
                    assert!(auth.logged_in);
                }
                Ok(typed_otp) = &mut otp_rx => {
                    native.cancel_push_login().await;
                    let retry = native
                        .login(LoginRequest {
                            username: email.clone(),
                            password: password.clone(),
                            otp: Some(typed_otp),
                            trust_device: false,
                        })
                        .await
                        .expect("native otp login");
                    assert!(matches!(retry, LoginOutcome::LoggedIn { .. }));
                }
            }
        }
        LoginOutcome::RequiresOtp { prompt } => {
            println!("2FA OTP requise ({prompt}). Saisissez le code à 6 chiffres + Entrée :");
            let mut line = String::new();
            std::io::stdin().read_line(&mut line).expect("lecture OTP");
            let retry = native
                .login(LoginRequest {
                    username: email,
                    password,
                    otp: Some(line.trim().to_string()),
                    trust_device: false,
                })
                .await
                .expect("native otp login");
            assert!(matches!(retry, LoginOutcome::LoggedIn { .. }));
        }
    }

    let lpass_map = fetch_lpass_full_export();
    let native_items = native
        .list_items(SyncMode::No)
        .await
        .expect("native list_items");

    let lpass_ids: BTreeSet<String> = lpass_map.keys().cloned().collect();
    let native_ids: BTreeSet<String> = native_items.iter().map(|i| i.id.clone()).collect();

    let missing_in_native: Vec<_> = lpass_ids.difference(&native_ids).collect();
    let extra_in_native: Vec<_> = native_ids.difference(&lpass_ids).collect();

    println!(
        "Nombre d'entrées -> lpass: {}, native: {}",
        lpass_ids.len(),
        native_ids.len()
    );
    println!("IDs manquants côté native ({}) : {:?}", missing_in_native.len(), missing_in_native);
    println!("IDs en trop côté native ({}) : {:?}", extra_in_native.len(), extra_in_native);
    for extra_id in &extra_in_native {
        if let Some(it) = native_items.iter().find(|i| &i.id == *extra_id) {
            println!("  extra native -> id={} name='{}' url='{}' group='{}'", it.id, it.name, it.url, it.group);
        }
    }

    let mut name_diffs = Vec::new();
    let mut group_diffs = Vec::new();
    let mut user_diffs = Vec::new();
    let mut url_diffs = Vec::new();
    let mut fav_diffs = Vec::new();
    let mut sn_diffs = Vec::new();
    let mut pw_diffs = Vec::new();
    let mut note_diffs = Vec::new();

    for summary in &native_items {
        let Some(lr) = lpass_map.get(&summary.id) else {
            continue;
        };
        let nd = native.get_item(&summary.id).await.expect("native get_item");
        let l_group = if !lr.group.is_empty() { &lr.group } else { &lr.grouping };
        let l_fav = lr.fav == "1" || lr.fav.eq_ignore_ascii_case("true");
        let l_sn = lr.url == "http://sn";

        if lr.name != nd.name {
            name_diffs.push(format!("id={} lpass='{}' native='{}'", nd.id, lr.name, nd.name));
        }
        if l_group != &nd.group {
            group_diffs.push(format!("id={} lpass='{}' native='{}'", nd.id, l_group, nd.group));
        }
        if lr.username != nd.username {
            user_diffs.push(format!("id={} lpass_len={} native_len={}", nd.id, lr.username.len(), nd.username.len()));
        }
        if lr.url != nd.url {
            url_diffs.push(format!("id={} lpass='{}' native='{}'", nd.id, lr.url, nd.url));
        }
        if l_fav != summary.favorite {
            fav_diffs.push(format!("id={} lpass={} native={}", nd.id, l_fav, summary.favorite));
        }
        if l_sn != nd.is_secure_note {
            sn_diffs.push(format!("id={} lpass={} native={}", nd.id, l_sn, nd.is_secure_note));
        }
        if sha256_hex(&lr.password) != sha256_hex(&nd.password) {
            pw_diffs.push(format!(
                "id={} name='{}' share='{}' lpass_len={} native_len={}",
                nd.id, nd.name, nd.share, lr.password.len(), nd.password.len()
            ));
        }
        let l_note_norm = lr.extra.replace("\r\n", "\n");
        let n_note_norm = nd.note.replace("\r\n", "\n");
        if sha256_hex(&l_note_norm) != sha256_hex(&n_note_norm) {
            note_diffs.push(format!(
                "id={} name='{}' share='{}' lpass_len={} native_len={}",
                nd.id, nd.name, nd.share, l_note_norm.len(), n_note_norm.len()
            ));
        }
    }

    let show_sample = |label: &str, v: &[String]| {
        println!("{label}: {} -> {:?}", v.len(), &v[..v.len().min(5)]);
    };
    show_sample("name_diffs", &name_diffs);
    show_sample("group_diffs", &group_diffs);
    show_sample("user_diffs", &user_diffs);
    show_sample("url_diffs", &url_diffs);
    show_sample("fav_diffs", &fav_diffs);
    show_sample("sn_diffs", &sn_diffs);
    show_sample("pw_diffs", &pw_diffs);
    show_sample("note_diffs", &note_diffs);

    assert!(missing_in_native.is_empty(), "IDs manquants côté native");
    assert!(extra_in_native.is_empty(), "IDs en trop côté native");
    assert!(pw_diffs.is_empty(), "Écarts sur les mots de passe");
}
