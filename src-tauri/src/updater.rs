use serde::{Deserialize, Serialize};
use std::time::Duration;

const GITHUB_LATEST_RELEASE_URL: &str =
    "https://api.github.com/repos/philippebaque/LastPass-Vault/releases/latest";
const FALLBACK_RELEASES_URL: &str =
    "https://github.com/philippebaque/LastPass-Vault/releases/latest";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub release_name: String,
    pub release_url: String,
    pub has_update: bool,
}

#[derive(Debug, Deserialize)]
struct GithubLatestRelease {
    tag_name: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    html_url: Option<String>,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
}

pub fn normalize_version(raw: &str) -> &str {
    raw.trim().trim_start_matches(['v', 'V'])
}

fn parse_semver(raw: &str) -> Option<(u64, u64, u64, bool)> {
    let cleaned = normalize_version(raw);
    if cleaned.is_empty() {
        return None;
    }
    let (core, has_prerelease) = match cleaned.split_once(['-', '+']) {
        Some((c, rest)) => (c, !rest.is_empty() && cleaned.contains('-')),
        None => (cleaned, false),
    };
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch, has_prerelease))
}

pub fn is_newer_version(latest: &str, current: &str) -> bool {
    let Some((l_maj, l_min, l_pat, l_pre)) = parse_semver(latest) else {
        return false;
    };
    let Some((c_maj, c_min, c_pat, c_pre)) = parse_semver(current) else {
        return false;
    };
    match (l_maj, l_min, l_pat).cmp(&(c_maj, c_min, c_pat)) {
        std::cmp::Ordering::Greater => true,
        std::cmp::Ordering::Less => false,
        std::cmp::Ordering::Equal => c_pre && !l_pre,
    }
}

fn parse_release_payload(body: &str, current_version: &str) -> Result<Option<UpdateInfo>, String> {
    let release: GithubLatestRelease =
        serde_json::from_str(body).map_err(|e| format!("Réponse GitHub invalide : {e}"))?;
    if release.draft || release.prerelease {
        return Ok(None);
    }

    let latest_clean = normalize_version(&release.tag_name).to_string();
    let current_clean = normalize_version(current_version).to_string();
    let has_update = is_newer_version(&latest_clean, &current_clean);

    Ok(Some(UpdateInfo {
        current_version: current_clean,
        latest_version: latest_clean.clone(),
        release_name: release
            .name
            .filter(|n| !n.trim().is_empty())
            .unwrap_or_else(|| format!("v{latest_clean}")),
        release_url: release
            .html_url
            .filter(|u| u.starts_with("https://"))
            .unwrap_or_else(|| FALLBACK_RELEASES_URL.to_string()),
        has_update,
    }))
}

pub async fn fetch_latest_update() -> Result<Option<UpdateInfo>, String> {
    let current_version = env!("CARGO_PKG_VERSION");
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(4))
        .user_agent(concat!("LastPass-Vault/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| format!("Client HTTP indisponible : {e}"))?;

    let resp = client
        .get(GITHUB_LATEST_RELEASE_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Vérification mise à jour impossible : {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Statut GitHub inattendu : {}", resp.status()));
    }

    let body = resp
        .text()
        .await
        .map_err(|e| format!("Lecture réponse GitHub impossible : {e}"))?;

    parse_release_payload(&body, current_version)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_versions_accurately() {
        assert!(is_newer_version("v2.2.3", "2.2.2"));
        assert!(is_newer_version("2.10.0", "2.2.2"));
        assert!(is_newer_version("3.0.0", "2.9.9"));
        assert!(is_newer_version("2.3.0", "2.3.0-beta.1"));
        assert!(!is_newer_version("2.2.2", "2.2.2"));
        assert!(!is_newer_version("v2.2.1", "2.2.2"));
        assert!(!is_newer_version("2.2.2-rc.1", "2.2.2"));
        assert!(!is_newer_version("invalid", "2.2.2"));
    }

    #[test]
    fn parses_github_latest_release_json() {
        let json = r#"{
          "tag_name": "v2.3.0",
          "name": "LastPass Vault v2.3.0",
          "html_url": "https://github.com/philippebaque/LastPass-Vault/releases/tag/v2.3.0",
          "draft": false,
          "prerelease": false
        }"#;
        let info = parse_release_payload(json, "2.2.2")
            .expect("valid json")
            .expect("non-draft release");
        assert!(info.has_update);
        assert_eq!(info.current_version, "2.2.2");
        assert_eq!(info.latest_version, "2.3.0");
        assert_eq!(
            info.release_url,
            "https://github.com/philippebaque/LastPass-Vault/releases/tag/v2.3.0"
        );
    }

    #[test]
    fn ignores_prereleases() {
        let json = r#"{
          "tag_name": "v2.3.0-rc.1",
          "draft": false,
          "prerelease": true
        }"#;
        let info = parse_release_payload(json, "2.2.2").expect("valid json");
        assert!(info.is_none());
    }
}
