# LastPass Vault (macOS)

Application macOS en **Rust + Tauri v2** inspirée de l'interface LastPass Android.

## Architecture actuelle

- **Backend Rust** (`src-tauri/src/`) :
  - `vault/mod.rs` : définit le trait asynchrone `VaultProvider` qui isole l'interface et les commandes Tauri du moteur LastPass.
  - `vault/lpass.rs` : implémentation actuelle (`LpassCliProvider`) s'appuyant sur `lpass` CLI avec helper `LPASS_ASKPASS` sur socket Unix temporaire (`0600`) pour le mot de passe maître et le 2FA.
  - `password_gen.rs` : générateur de mots de passe cryptographique local (`rand`) avec calcul d'entropie.
  - `clipboard.rs` : copie presse-papier (`arboard`) avec effacement automatique après 3 min via `tauri::async_runtime::spawn`.
- **Frontend React / TypeScript** (`src/`) :
  - Connexion + validation 2FA (`LoginView.tsx`)
  - Barre latérale catégories / dossiers dynamiques / thème clair-sombre / activation des favicons (`App.tsx`)
  - Actions rapides par entrée : copie identifiant, copie mot de passe, menu contextuel (`⋮` / clic droit)
  - Fiche détaillée (`ItemDetail.tsx`), éditeur (`ItemModal.tsx`), générateur (`GeneratorView.tsx`), avatars/favicons avec support `androidapp://` (`SiteAvatar.tsx`).

## Feuille de route — Phase 2 : Client 100 % autonome en Rust

Pour supprimer la dépendance à `lpass`, il suffira d'ajouter un module `src-tauri/src/vault/native.rs` implémentant `VaultProvider` sans modifier le frontend ni `lib.rs` (hormis le choix du provider) :

1. **Authentification & 2FA HTTP** : récupération du nombre d'itérations PBKDF2, dérivation SHA-256 / PBKDF2-HMAC-SHA256, gestion des sessions et challenges 2FA (TOTP, push, etc.).
2. **Déchiffrement du coffre (lecture seule d'abord)** : téléchargement du blob binaire, parsing des chunks (`ACCT`, `PRIK`, `SHAR`, etc.), déchiffrement AES-256 et RSA (dossiers partagés), cache chiffré local + Touch ID / Keychain macOS.
3. **Écriture & synchronisation** : création, modification, suppression et gestion des conflits de révision.
4. **Icônes locales macOS** : résolution optionnelle des icônes `.icns` des applications dans `/Applications`.

## Commandes utiles

```bash
# Tests unitaires Rust
cd src-tauri && cargo test --offline

# Mode développement
npm run tauri dev

# Build bundle macOS .app
npx tauri build --bundles app
```
