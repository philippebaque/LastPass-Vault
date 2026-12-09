# LastPass Vault (macOS, Windows & Linux)

A fast, standalone **cross-platform native LastPass client** built with **Rust & Tauri v2** — featuring a **100% pure-Rust LastPass protocol engine** with zero external CLI (`lpass`) or OpenSSL dependencies, native OS credential storage (**Touch ID & Keychain** on macOS, **Windows Hello & Credential Manager** on Windows, **Secret Service** on Linux), and **Universal (`arm64` + `x86_64`) macOS**, **Windows (`.exe`/`.msi`)**, and **Linux (`.AppImage`/`.deb`)** builds.

[![Download Latest Release](https://img.shields.io/github/v/release/philippebaque/LastPass-Vault?label=Download%20Latest%20Release&color=d32d27)](https://github.com/philippebaque/LastPass-Vault/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

> **Download**:
> - **macOS (Apple Silicon & Intel)**: [`LastPass Vault.dmg`](https://github.com/philippebaque/LastPass-Vault/releases/latest) or via **Homebrew**:
>   ```bash
>   brew install --cask philippebaque/tap/lastpass-vault
>   ```
> - **Windows**: [`LastPass.Vault.Setup.exe` / `LastPass.Vault.msi`](https://github.com/philippebaque/LastPass-Vault/releases/latest)
> - **Linux**: [`LastPass.Vault_amd64.AppImage` / `LastPass.Vault_amd64.deb`](https://github.com/philippebaque/LastPass-Vault/releases/latest)

[English](#features) · [Français](#version-française) · [Deutsch](#deutsche-version) · [Español](#versión-en-español) · [Italiano](#versione-italiana)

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
- **Modern macOS UI (5 Languages)**:
  - Built-in language selector (**FR**, **EN-US**, **DE**, **ES**, **IT**) with system language detection.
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

- **Zero telemetry**: The application only connects to `https://lastpass.com` for authentication and vault sync, `https://api.github.com/repos/philippebaque/LastPass-Vault/releases/latest` at startup for a read-only update check (no user or vault data is ever sent), and optional favicon providers (`icons.duckduckgo.com` / `www.google.com/s2/favicons`) when favicons are enabled in the sidebar.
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
- **Interface en 5 langues** : Français (FR), English (US), Deutsch (DE), Español (ES), Italiano (IT), thèmes clair/sombre, générateur de mots de passe avec historique dans le Trousseau macOS, effacement automatique du presse-papier (3 min).
- **Premier lancement (Gatekeeper)** : si macOS bloque l'ouverture d'une application non notarisée, faites *Clic droit → Ouvrir* ou exécutez `xattr -cr "/Applications/LastPass Vault.app"` après copie dans `/Applications`.

---

## Deutsche Version

Schneller, eigenständiger **nativer LastPass-Client für macOS** in **Rust + Tauri v2** — ohne Abhängigkeit von `lpass` CLI oder OpenSSL :

- **Universal-Download (Apple Silicon + Intel)** : [Neuestes `.dmg`-Release](https://github.com/philippebaque/LastPass-Vault/releases/latest).
- **Autonome Rust-Engine** : `PBKDF2-HMAC-SHA256`, `AES-256-CBC/ECB/GCM` und `RSA-OAEP-SHA1` (geteilte Ordner), sicheres Speicherlöschen (`zeroize`), direkter HTTPS-Client mit `reqwest`/`rustls`, vollständige Lese-/Schreib-Synchronisation (`create`, `edit`, `delete`, `sync`).
- **2FA & Touch ID** : LastPass Authenticator Push-Mitteilungen und 6-stellige TOTP-Codes parallel, 30-Tage-Gerätevertrauen, lokal verschlüsselter Cache (`AES-256-GCM`) + Touch ID / Schlüsselbund-Entsperrung (getrenntes **Sperren** und **Vollständiges Abmelden**).
- **Oberfläche in 5 Sprachen** : Français (FR), English (US), Deutsch (DE), Español (ES), Italiano (IT), Hell-/Dunkelmodus, integrierter Passwort-Generator mit Schlüsselbund-Verlauf und automatischer Zwischenablage-Löschung (3 Min.).
- **Erster Start (Gatekeeper)** : Da diese Open-Source-Version nicht bei Apple notarisiert ist, verwenden Sie nach dem Kopieren in `/Applications` entweder *Rechtsklick → Öffnen* oder `xattr -cr "/Applications/LastPass Vault.app"`.

---

## Versión en español

Cliente nativo e independiente de **LastPass para macOS** desarrollado en **Rust + Tauri v2** (sin dependencia de `lpass` CLI ni de OpenSSL) :

- **Descarga Universal (Apple Silicon + Intel)** : [Última versión `.dmg`](https://github.com/philippebaque/LastPass-Vault/releases/latest).
- **Motor Rust autónomo** : derivación `PBKDF2-HMAC-SHA256`, cifrado `AES-256-CBC/ECB/GCM` y `RSA-OAEP-SHA1` (carpetas compartidas), limpieza de memoria (`zeroize`), cliente HTTP `reqwest`/`rustls` y sincronización completa de lectura/escritura.
- **2FA y Touch ID** : notificaciones Push de LastPass Authenticator y códigos TOTP de 6 dígitos en paralelo, dispositivo de confianza por 30 días, caché local cifrada (`AES-256-GCM`) + desbloqueo biométrico con Touch ID y Llavero de macOS (**Bloquear** o **Cerrar sesión por completo**).
- **Interfaz en 5 idiomas** : Français (FR), English (US), Deutsch (DE), Español (ES), Italiano (IT), tema claro/oscuro, generador de contraseñas con historial en el Llavero y borrado automático del portapapeles (3 min).
- **Primer inicio (Gatekeeper)** : si macOS bloquea la aplicación por no estar notarizada con Apple, usa *Clic derecho → Abrir* o ejecuta `xattr -cr "/Applications/LastPass Vault.app"` tras copiarla en `/Applications`.

---

## Versione italiana

Client nativo e autonomo di **LastPass per macOS** sviluppato in **Rust + Tauri v2** (senza dipendenza da `lpass` CLI né da OpenSSL) :

- **Download Universal (Apple Silicon + Intel)** : [Ultima release `.dmg`](https://github.com/philippebaque/LastPass-Vault/releases/latest).
- **Motore Rust autonomo** : derivazione `PBKDF2-HMAC-SHA256`, crittografia `AES-256-CBC/ECB/GCM` e `RSA-OAEP-SHA1` (cartelle condivise), azzeramento memoria (`zeroize`), client HTTP `reqwest`/`rustls` e sincronizzazione completa in lettura/scrittura.
- **2FA e Touch ID** : notifiche Push di LastPass Authenticator e codici TOTP a 6 cifre in parallelo, dispositivo attendibile per 30 giorni, cache locale cifrata (`AES-256-GCM`) + sblocco rapido con Touch ID e Portachiavi macOS (**Blocca** o **Disconnessione completa**).
- **Interfaccia in 5 lingue** : Français (FR), English (US), Deutsch (DE), Español (ES), Italiano (IT), tema chiaro/scuro, generatore di password con cronologia nel Portachiavi e svuotamento automatico degli appunti (3 min).
- **Primo avvio (Gatekeeper)** : poiché l'app non è notarizzata con certificato Apple, dopo averla copiata in `/Applications` usa *Clic destro → Apri* oppure esegui `xattr -cr "/Applications/LastPass Vault.app"`.
