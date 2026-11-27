# LastPass Vault (macOS)

A fast, standalone **macOS native LastPass client** built with **Rust & Tauri v2** — featuring a **100% pure-Rust LastPass protocol engine** with zero external CLI (`lpass`) or OpenSSL dependencies, macOS **Touch ID & Keychain** quick unlock, and **Universal (`arm64` + `x86_64`)** support.

[![Download Latest Release](https://img.shields.io/github/v/release/philippebaque/LastPass-Vault?label=Download%20macOS%20Universal%20.dmg&color=d32d27)](https://github.com/philippebaque/LastPass-Vault/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

> **Download**: Get [`LastPass Vault_0.1.0_universal.dmg`](https://github.com/philippebaque/LastPass-Vault/releases/latest) (compatible with both **Apple Silicon** M1–M4 and **Intel** Macs).

*(Version française ci-dessous)*

---

## Features

- **100% Standalone Rust Engine (`NativeLastPassProvider`)**:
  - Direct HTTPS communication with `lastpass.com` via `reqwest` + `rustls` (no `lastpass-cli` / `lpass` binary required).
  - Pure-Rust cryptography: `PBKDF2-HMAC-SHA256`, `AES-256-CBC/ECB`, `AES-256-GCM`, `RSA-OAEP-SHA1` (shared folders), and automatic memory wiping via `zeroize`.
  - Binary vault blob parser supporting logins, folders, shared folders (`SHAR`), secure notes, custom fields (`ACFL`/`ACFN`), and full read/write synchronization (`create`, `edit`, `delete`, `sync`).
  - Optional side-by-side `LpassCliProvider` tab if `lpass` is installed locally.
- **2FA & Trusted Device**:
  - Supports **LastPass Authenticator Push notifications** and **6-digit TOTP codes** side-by-side in parallel.
  - 30-day trusted device (`trust_device`) persistence.
- **macOS Touch ID & Encrypted Local Cache**:
  - Local vault cache encrypted with `AES-256-GCM` (`0600`) and key stored in the macOS Keychain (`LocalAuthentication` Touch ID with macOS password fallback).
  - Separate **Lock** (wipes RAM, keeps Touch ID ready) and **Full Logout** (revokes session, deletes local cache and Keychain entry).
- **Modern macOS UI**:
  - Light & dark themes, folder sidebar, favorites, secure notes, custom fields, site favicons (with `androidapp://` icon mapping), built-in cryptographic password generator with Keychain history, and clipboard auto-clear (3 min).

---

## First Launch on macOS (Gatekeeper Notice)

This open-source release is currently **not notarized** with a paid Apple Developer ID certificate. If macOS displays *"LastPass Vault cannot be opened because the developer cannot be verified"* or *"is damaged"*:

1. Drag **LastPass Vault.app** into `/Applications`.
2. Either **Right-click → Open** in Finder, or remove the quarantine attribute in Terminal:
   ```bash
   xattr -cr "/Applications/LastPass Vault.app"
   ```

---

## Security & Privacy

- **Zero telemetry**: The application only connects to `https://lastpass.com` (and optional website favicon hosts when favicons are enabled in the sidebar).
- **Pure-Rust TLS (`rustls`)**: No Homebrew or system OpenSSL dynamic libraries.
- **Memory hygiene**: Master keys, share keys, and sensitive buffers implement `Zeroize` / `ZeroizeOnDrop`.
- **Independent project**: Not affiliated with, endorsed by, or maintained by LastPass. Provided *"as is"* without warranty — always keep a backup of your vault.

---

## Build from Source

Prerequisites: **Node.js**, **Rust** (`rustup`), and Xcode Command Line Tools.

```bash
# Run Rust unit tests
cd src-tauri && cargo test --offline

# Development mode
npm install && npm run tauri dev

# Build Universal macOS .app + .dmg (Apple Silicon + Intel)
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npx tauri build --target universal-apple-darwin --bundles dmg,app
```

---

## Version française

Application macOS native et autonome pour **LastPass**, écrite en **Rust + Tauri v2** (sans dépendance à `lpass` CLI ni à OpenSSL) :

- **Téléchargement Universal (Apple Silicon + Intel)** : [Dernière release `.dmg`](https://github.com/philippebaque/LastPass-Vault/releases/latest).
- **Moteur Rust autonome** : dérivation `PBKDF2-HMAC-SHA256`, déchiffrement `AES-256-CBC/ECB/GCM` et `RSA-OAEP-SHA1` (dossiers partagés), effacement mémoire `zeroize`, client HTTP `reqwest`/`rustls`.
- **2FA & Touch ID** : notification Push LastPass Authenticator et code TOTP 6 chiffres en parallèle, confiance appareil 30 jours, cache local chiffré + déverrouillage biométrique Touch ID (avec séparation **Verrouiller** / **Déconnexion complète**).
- **Premier lancement (Gatekeeper)** : si macOS bloque l'ouverture d'une application non notarisée, faites *Clic droit → Ouvrir* ou exécutez `xattr -cr "/Applications/LastPass Vault.app"` après copie dans `/Applications`.
