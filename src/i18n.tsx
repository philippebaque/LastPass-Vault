import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type AppLang = "fr" | "en" | "de" | "es" | "it";
export type HostOs = "macos" | "windows" | "linux";

export const HOST_OS: HostOs = (() => {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (ua.includes("Windows")) return "windows";
  if (ua.includes("Mac")) return "macos";
  return "linux";
})();

export const LANGUAGE_OPTIONS: { code: AppLang; label: string; short: string; locale: string }[] = [
  { code: "fr", label: "Français (FR)", short: "FR", locale: "fr-FR" },
  { code: "en", label: "English (US)", short: "EN", locale: "en-US" },
  { code: "de", label: "Deutsch (DE)", short: "DE", locale: "de-DE" },
  { code: "es", label: "Español (ES)", short: "ES", locale: "es-ES" },
  { code: "it", label: "Italiano (IT)", short: "IT", locale: "it-IT" },
];

const STORAGE_KEY = "lastpass_lang";

function detectInitialLang(): AppLang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as AppLang | null;
    if (saved && LANGUAGE_OPTIONS.some((o) => o.code === saved)) {
      return saved;
    }
    const nav = (navigator.language || "en").toLowerCase();
    if (nav.startsWith("fr")) return "fr";
    if (nav.startsWith("de")) return "de";
    if (nav.startsWith("es")) return "es";
    if (nav.startsWith("it")) return "it";
    if (nav.startsWith("en")) return "en";
  } catch {
    // fallback below
  }
  return "fr";
}

export interface Translations {
  langAria: string;
  unexpectedError: string;
  bootLoading: string;
  clipboardCleared: string;
  clipboardActivePrefix: string;
  clearNow: string;
  minShort: string;
  secShort: string;

  // Providers & Login
  loginSubtitle: string;
  providerEngineAria: string;
  providerLpassNotDetected: string;
  providerNativeLabel: string;
  providerNativeBadge: string;
  providerNativeFull: string;
  providerCliLabel: string;
  providerCliBadge: string;
  providerCliFull: string;
  nativeVersionTag: string;
  touchIdUnlock: (email: string | null) => string;
  touchIdForget: string;
  emailLabel: string;
  emailPlaceholder: string;
  masterPasswordLabel: string;
  showHideAria: string;
  twoFactorTitle: string;
  pushWaiting: string;
  otpPlaceholder: string;
  trustDeviceLabel: string;
  loginMissingFields: string;
  loginNeedPushOrOtp: string;
  verifying2fa: string;
  unlockingVault: string;
  validate2faBtn: string;
  unlockVaultBtn: string;
  poweredBy: string;

  // Sidebar & Categories
  aboutTitle: string;
  navVault: string;
  navAllItems: string;
  navFavorites: string;
  navPasswords: string;
  navNotes: string;
  navRecent: string;
  navTools: string;
  navGenerator: string;
  navFolders: (count: number) => string;
  syncTooltip: string;
  syncingLabel: string;
  syncLabel: string;
  vaultSyncedToast: string;
  faviconsOnTitle: string;
  faviconsOffTitle: string;
  lightModeTitle: string;
  darkModeTitle: string;
  lockTooltip: string;
  fullLogoutTooltip: string;
  cliLogoutTooltip: string;

  // List & Cards
  searchPlaceholder: string;
  sortAria: string;
  sortName: string;
  sortRecent: string;
  sortModified: string;
  loadingVault: string;
  noItemsFound: string;
  addItemBtn: string;
  newItemTitle: string;
  secureNoteFallback: string;
  noUsernameToast: string;
  noPasswordToast: string;
  copiedToast: (label: string) => string;
  deletedToast: (name: string) => string;
  addedToast: string;
  updatedToast: string;
  copyUsernameLabel: string;
  copyPasswordLabel: string;
  copyUsernameTitle: (username: string) => string;
  moreActionsTitle: string;
  openSiteLabel: string;
  editLabel: string;

  // Detail panel
  selectItemTitle: string;
  selectItemBody: string;
  sharedBadge: (share: string) => string;
  secureNoteBadge: string;
  loginBadge: string;
  deleteTitle: string;
  confirmDeleteBtn: string;
  decryptingItem: string;
  usernameField: string;
  passwordField: string;
  websiteField: string;
  notesField: string;
  structuredFieldsTitle: string;
  notProvided: string;
  emptyValue: string;
  showLabel: string;
  hideLabel: string;
  copyBtn: string;
  openBtn: string;
  urlLabel: string;
  idPrefix: string;
  modifiedPrefix: string;
  usedPrefix: string;
  neverUsed: string;

  // Item modal
  createModalTitle: string;
  editModalTitle: (name: string) => string;
  closeAria: string;
  typeLogin: string;
  typeSecureNote: string;
  nameRequiredLabel: string;
  namePlaceholderNote: string;
  namePlaceholderLogin: string;
  nameRequiredError: string;
  folderLabel: string;
  folderPlaceholder: string;
  siteUrlLabel: string;
  siteUrlPlaceholder: string;
  accountLabel: string;
  accountPlaceholder: string;
  passwordInputPlaceholder: string;
  generateStrongTitle: string;
  notesPlaceholder: string;
  cancelBtn: string;
  savingSyncingBtn: string;
  createSubmitBtn: string;
  saveSubmitBtn: string;

  // Generator
  genTitle: string;
  genSubtitle: string;
  genCopiedPasswordLabel: string;
  genCopiedHistoryLabel: string;
  regenerateTitle: string;
  copiedBtn: string;
  entropyBits: (bits: number) => string;
  lengthLabel: string;
  charsCount: (n: number) => string;
  charsShort: string;
  uppercaseOpt: string;
  lowercaseOpt: string;
  digitsOpt: string;
  symbolsOpt: string;
  avoidAmbiguousOpt: string;
  recentHistoryTitle: (count: number) => string;
  historySubtitle: string;
  clearBtn: string;
  historyEmpty: string;
  strengthLabels: [string, string, string, string, string];

  // About modal
  aboutVersion: (v: string) => string;
  aboutRole: string;
  aboutBuiltOn: (dateTime: string) => string;
  aboutStory: string;
  aboutIndependent: string;
  aboutDisclaimerTitle: string;
  aboutDisclaimerP1: string;
  aboutDisclaimerP2: string;
  closeBtn: string;

  // Tray & Quick Search
  trayPasswordGenerated: string;
  trayFavoriteCopied: (name: string) => string;
  quickSearchPlaceholder: string;
  quickSearchLocked: string;
  quickSearchTouchId: (email: string | null) => string;
  quickSearchOpenVault: string;
  quickSearchCopyPassword: string;
  quickSearchCopyUser: string;
  quickSearchOpenItem: string;
  quickSearchEmpty: string;
  quickSearchHint: string;

  // Help
  helpTitle: string;

  // Update notification
  updateAvailableTitle: (version: string) => string;
  updateCurrentVersion: (version: string) => string;
  updateDownloadBtn: string;
  updateCopyBrewBtn: string;
  updateBrewCopied: string;
  updateIgnoreBtn: string;
  upToDateLabel: string;
  updateAvailableBadge: string;
  updateModalGithubLabel: string;
  updateModalOpenAndQuitHint: string;
  okBtn: string;
}

const fr: Translations = {
  langAria: "Langue de l'application",
  unexpectedError: "Une erreur inattendue s'est produite.",
  bootLoading: "Chargement de votre coffre LastPass...",
  clipboardCleared: "Presse-papier effacé automatiquement",
  clipboardActivePrefix: "Presse-papier actif — effacement automatique dans",
  clearNow: "Effacer maintenant",
  minShort: "min",
  secShort: "s",

  loginSubtitle: "Ouvrez votre coffre-fort personnel sur macOS",
  providerEngineAria: "Moteur LastPass",
  providerLpassNotDetected: "lpass CLI non détecté sur ce Mac",
  providerNativeLabel: "Autonome Rust",
  providerNativeBadge: "Autonome",
  providerNativeFull: "Client autonome Rust",
  providerCliLabel: "lpass CLI",
  providerCliBadge: "CLI",
  providerCliFull: "LastPass CLI (lpass)",
  nativeVersionTag: "Autonome · sans lpass",
  touchIdUnlock: (email) =>
    email ? `Déverrouiller avec Touch ID (${email})` : "Déverrouiller avec Touch ID",
  touchIdForget: "Oublier ce Mac / Changer de compte",
  emailLabel: "Adresse e-mail",
  emailPlaceholder: "vous@exemple.com",
  masterPasswordLabel: "Mot de passe maître",
  showHideAria: "Afficher ou masquer",
  twoFactorTitle: "Validation en deux étapes",
  pushWaiting: "En attente d'approbation Push…",
  otpPlaceholder: "Code à 6 chiffres (utilisable immédiatement)",
  trustDeviceLabel: "Faire confiance à ce Mac pendant 30 jours",
  loginMissingFields: "Veuillez saisir votre e-mail et votre mot de passe maître.",
  loginNeedPushOrOtp:
    "Approuvez la notification Push sur votre appareil ou saisissez un code à 6 chiffres.",
  verifying2fa: "Vérification 2FA...",
  unlockingVault: "Déverrouillage du coffre...",
  validate2faBtn: "Valider le code 2FA",
  unlockVaultBtn: "Déverrouiller le coffre",
  poweredBy: "Propulsé par",

  aboutTitle: "À propos de LastPass Vault",
  navVault: "Coffre",
  navAllItems: "Tous les éléments",
  navFavorites: "Favoris",
  navPasswords: "Mots de passe",
  navNotes: "Notes sécurisées",
  navRecent: "Récents",
  navTools: "Outils",
  navGenerator: "Générateur",
  navFolders: (count) => `Dossiers (${count})`,
  syncTooltip: "Synchroniser avec LastPass",
  syncingLabel: "Synchro...",
  syncLabel: "Synchroniser",
  vaultSyncedToast: "Coffre synchronisé",
  faviconsOnTitle: "Icônes des sites activées (cliquer pour désactiver)",
  faviconsOffTitle: "Icônes des sites désactivées (cliquer pour activer)",
  lightModeTitle: "Mode clair",
  darkModeTitle: "Mode sombre",
  lockTooltip: "Verrouiller (Touch ID conservé)",
  fullLogoutTooltip: "Déconnexion complète (efface le cache local et Touch ID)",
  cliLogoutTooltip: "Verrouiller / Déconnexion",

  searchPlaceholder: "Rechercher (⌘F)...",
  sortAria: "Trier par",
  sortName: "Nom (A-Z)",
  sortRecent: "Récents",
  sortModified: "Modifiés",
  loadingVault: "Chargement du coffre...",
  noItemsFound: "Aucun élément trouvé.",
  addItemBtn: "Ajouter un élément",
  newItemTitle: "Nouvel élément (⌘N)",
  secureNoteFallback: "Note sécurisée",
  noUsernameToast: "Aucun identifiant pour cette entrée",
  noPasswordToast: "Aucun mot de passe pour cette entrée",
  copiedToast: (label) => `${label} copié`,
  deletedToast: (name) => `« ${name} » supprimé`,
  addedToast: "Élément ajouté et synchronisé",
  updatedToast: "Modifications enregistrées",
  copyUsernameLabel: "Copier l'identifiant",
  copyPasswordLabel: "Copier le mot de passe",
  copyUsernameTitle: (username) => `Copier l'identifiant (${username})`,
  moreActionsTitle: "Plus d'actions",
  openSiteLabel: "Ouvrir le site",
  editLabel: "Modifier",

  selectItemTitle: "Sélectionnez un élément",
  selectItemBody:
    "Cliquez sur un identifiant ou une note sécurisée pour afficher ses détails et copier vos secrets en un clic.",
  sharedBadge: (share) => `Partagé : ${share}`,
  secureNoteBadge: "Note sécurisée",
  loginBadge: "Identifiant",
  deleteTitle: "Supprimer",
  confirmDeleteBtn: "Confirmer ?",
  decryptingItem: "Déchiffrement de l'entrée...",
  usernameField: "Identifiant",
  passwordField: "Mot de passe",
  websiteField: "Site web",
  notesField: "Notes",
  structuredFieldsTitle: "Champs structurés",
  notProvided: "Non renseigné",
  emptyValue: "Vide",
  showLabel: "Afficher",
  hideLabel: "Masquer",
  copyBtn: "Copier",
  openBtn: "Ouvrir",
  urlLabel: "URL",
  idPrefix: "ID",
  modifiedPrefix: "Modifié",
  usedPrefix: "Utilisé",
  neverUsed: "Jamais",

  createModalTitle: "Nouvel élément dans le coffre",
  editModalTitle: (name) => `Modifier « ${name} »`,
  closeAria: "Fermer",
  typeLogin: "Mot de passe",
  typeSecureNote: "Note sécurisée",
  nameRequiredLabel: "Nom *",
  namePlaceholderNote: "Ex : Carte bancaire",
  namePlaceholderLogin: "Ex : GitHub",
  nameRequiredError: "Le nom de l'élément est obligatoire.",
  folderLabel: "Dossier",
  folderPlaceholder: "Ex : Travail, Perso, Finance",
  siteUrlLabel: "URL du site",
  siteUrlPlaceholder: "https://exemple.com",
  accountLabel: "Identifiant / E-mail",
  accountPlaceholder: "alice@exemple.com",
  passwordInputPlaceholder: "Saisir ou générer un mot de passe",
  generateStrongTitle: "Générer un mot de passe fort",
  notesPlaceholder: "Notes privées, codes de secours...",
  cancelBtn: "Annuler",
  savingSyncingBtn: "Enregistrement & synchro...",
  createSubmitBtn: "Créer dans LastPass",
  saveSubmitBtn: "Enregistrer",

  genTitle: "Générateur de mot de passe",
  genSubtitle: "Créez des mots de passe uniques et robustes localement.",
  genCopiedPasswordLabel: "Mot de passe généré",
  genCopiedHistoryLabel: "Mot de passe de l'historique",
  regenerateTitle: "Régénérer",
  copiedBtn: "Copié",
  entropyBits: (bits) => `${bits} bits d'entropie`,
  lengthLabel: "Longueur",
  charsCount: (n) => `${n} caractères`,
  charsShort: "car.",
  uppercaseOpt: "Majuscules (A-Z)",
  lowercaseOpt: "Minuscules (a-z)",
  digitsOpt: "Chiffres (0-9)",
  symbolsOpt: "Symboles (!@#$)",
  avoidAmbiguousOpt: "Éviter les caractères ambigus (0, O, l, 1, I)",
  recentHistoryTitle: (count) => `Historique récent (${count}/10)`,
  historySubtitle: "Conservé de façon chiffrée dans le Trousseau macOS pour ce compte.",
  clearBtn: "Effacer",
  historyEmpty: "Aucun mot de passe enregistré pour le moment.",
  strengthLabels: ["Vide", "Faible", "Moyen", "Fort", "Très fort"],

  aboutVersion: (v) => `Version ${v}`,
  aboutRole: "Architecte de développement",
  aboutBuiltOn: (dt) => `Compilée le ${dt}`,
  aboutStory:
    "Créée avec amour ❤️ par un développeur indépendant (architecte de développement), avec l'aide de l'IA de Google, pour pallier le manque d'ergonomie de l'application macOS proposée par LastPass.",
  aboutIndependent:
    "Projet indépendant : son auteur n'est ni membre, ni affilié, ni mandaté par la société LastPass.",
  aboutDisclaimerTitle: "Avertissement & non-responsabilité",
  aboutDisclaimerP1:
    "Cette application est fournie « en l'état », sans aucune garantie expresse ou implicite quant à son fonctionnement, sa sécurité ou l'intégrité des données. Avant toute utilisation sur un coffre réel, vérifiez son comportement, évaluez les conséquences possibles et conservez une sauvegarde à jour de vos identifiants — sinon, ne l'utilisez pas.",
  aboutDisclaimerP2:
    "L'utilisation se fait sous l'entière et exclusive responsabilité de l'usager. Le développeur décline toute responsabilité en cas de dysfonctionnement, mauvais usage, perte, altération ou divulgation de données, ou de tout préjudice direct ou indirect lié à cette application.",
  closeBtn: "Fermer",
  trayPasswordGenerated: "Mot de passe généré et copié dans le presse-papier",
  trayFavoriteCopied: (name) => `Mot de passe de « ${name} » copié`,
  quickSearchPlaceholder: "Rechercher un mot de passe par nom, identifiant ou URL…",
  quickSearchLocked: "Le coffre-fort est verrouillé",
  quickSearchTouchId: (email) =>
    email ? `Déverrouiller avec Touch ID (${email})` : "Déverrouiller avec Touch ID",
  quickSearchOpenVault: "Ouvrir le coffre-fort",
  quickSearchCopyPassword: "Copier le mot de passe",
  quickSearchCopyUser: "Copier l'identifiant",
  quickSearchOpenItem: "Ouvrir dans le coffre",
  quickSearchEmpty: "Aucun élément correspondant",
  quickSearchHint: "↑↓ naviguer · ↵ copier le mot de passe · Échap fermer",
  helpTitle: "Aide & documentation",
  updateAvailableTitle: (v) => `Nouvelle version v${v} disponible`,
  updateCurrentVersion: (v) => `Version installée : v${v}`,
  updateDownloadBtn: "Télécharger",
  updateCopyBrewBtn: "Copier brew",
  updateBrewCopied: "Commande brew copiée",
  updateIgnoreBtn: "Ignorer",
  upToDateLabel: "À jour",
  updateAvailableBadge: "Mise à jour disponible",
  updateModalGithubLabel: "Lien GitHub de la dernière release :",
  updateModalOpenAndQuitHint:
    "En cliquant sur OK, votre navigateur s'ouvrira sur cette page et LastPass Vault se fermera.",
  okBtn: "OK",
};

const en: Translations = {
  langAria: "Application language",
  unexpectedError: "An unexpected error occurred.",
  bootLoading: "Loading your LastPass vault...",
  clipboardCleared: "Clipboard cleared automatically",
  clipboardActivePrefix: "Clipboard active — auto-clear in",
  clearNow: "Clear now",
  minShort: "min",
  secShort: "s",

  loginSubtitle: "Unlock your personal vault on macOS",
  providerEngineAria: "LastPass engine",
  providerLpassNotDetected: "lpass CLI not detected on this Mac",
  providerNativeLabel: "Standalone Rust",
  providerNativeBadge: "Standalone",
  providerNativeFull: "Standalone Rust Client",
  providerCliLabel: "lpass CLI",
  providerCliBadge: "CLI",
  providerCliFull: "LastPass CLI (lpass)",
  nativeVersionTag: "Standalone · no lpass",
  touchIdUnlock: (email) =>
    email ? `Unlock with Touch ID (${email})` : "Unlock with Touch ID",
  touchIdForget: "Forget this Mac / Switch account",
  emailLabel: "Email address",
  emailPlaceholder: "you@example.com",
  masterPasswordLabel: "Master password",
  showHideAria: "Show or hide",
  twoFactorTitle: "Two-factor verification",
  pushWaiting: "Waiting for Push approval…",
  otpPlaceholder: "6-digit code (usable immediately)",
  trustDeviceLabel: "Trust this Mac for 30 days",
  loginMissingFields: "Please enter your email and master password.",
  loginNeedPushOrOtp: "Approve the Push notification on your phone or enter a 6-digit code.",
  verifying2fa: "Verifying 2FA...",
  unlockingVault: "Unlocking vault...",
  validate2faBtn: "Verify 2FA code",
  unlockVaultBtn: "Unlock vault",
  poweredBy: "Powered by",

  aboutTitle: "About LastPass Vault",
  navVault: "Vault",
  navAllItems: "All items",
  navFavorites: "Favorites",
  navPasswords: "Passwords",
  navNotes: "Secure notes",
  navRecent: "Recent",
  navTools: "Tools",
  navGenerator: "Generator",
  navFolders: (count) => `Folders (${count})`,
  syncTooltip: "Sync with LastPass",
  syncingLabel: "Syncing...",
  syncLabel: "Sync",
  vaultSyncedToast: "Vault synced",
  faviconsOnTitle: "Site icons enabled (click to disable)",
  faviconsOffTitle: "Site icons disabled (click to enable)",
  lightModeTitle: "Light mode",
  darkModeTitle: "Dark mode",
  lockTooltip: "Lock (keep Touch ID)",
  fullLogoutTooltip: "Full sign out (clears local cache and Touch ID)",
  cliLogoutTooltip: "Lock / Sign out",

  searchPlaceholder: "Search (⌘F)...",
  sortAria: "Sort by",
  sortName: "Name (A-Z)",
  sortRecent: "Recent",
  sortModified: "Modified",
  loadingVault: "Loading vault...",
  noItemsFound: "No items found.",
  addItemBtn: "Add item",
  newItemTitle: "New item (⌘N)",
  secureNoteFallback: "Secure note",
  noUsernameToast: "No username for this item",
  noPasswordToast: "No password for this item",
  copiedToast: (label) => `${label} copied`,
  deletedToast: (name) => `"${name}" deleted`,
  addedToast: "Item added and synced",
  updatedToast: "Changes saved",
  copyUsernameLabel: "Copy username",
  copyPasswordLabel: "Copy password",
  copyUsernameTitle: (username) => `Copy username (${username})`,
  moreActionsTitle: "More actions",
  openSiteLabel: "Open website",
  editLabel: "Edit",

  selectItemTitle: "Select an item",
  selectItemBody:
    "Click a login or secure note to view its details and copy your secrets in one click.",
  sharedBadge: (share) => `Shared: ${share}`,
  secureNoteBadge: "Secure note",
  loginBadge: "Login",
  deleteTitle: "Delete",
  confirmDeleteBtn: "Confirm?",
  decryptingItem: "Decrypting item...",
  usernameField: "Username",
  passwordField: "Password",
  websiteField: "Website",
  notesField: "Notes",
  structuredFieldsTitle: "Structured fields",
  notProvided: "Not provided",
  emptyValue: "Empty",
  showLabel: "Show",
  hideLabel: "Hide",
  copyBtn: "Copy",
  openBtn: "Open",
  urlLabel: "URL",
  idPrefix: "ID",
  modifiedPrefix: "Modified",
  usedPrefix: "Last used",
  neverUsed: "Never",

  createModalTitle: "New vault item",
  editModalTitle: (name) => `Edit "${name}"`,
  closeAria: "Close",
  typeLogin: "Password",
  typeSecureNote: "Secure note",
  nameRequiredLabel: "Name *",
  namePlaceholderNote: "e.g., Credit card",
  namePlaceholderLogin: "e.g., GitHub",
  nameRequiredError: "Item name is required.",
  folderLabel: "Folder",
  folderPlaceholder: "e.g., Work, Personal, Finance",
  siteUrlLabel: "Website URL",
  siteUrlPlaceholder: "https://example.com",
  accountLabel: "Username / Email",
  accountPlaceholder: "alice@example.com",
  passwordInputPlaceholder: "Enter or generate a password",
  generateStrongTitle: "Generate a strong password",
  notesPlaceholder: "Private notes, recovery codes...",
  cancelBtn: "Cancel",
  savingSyncingBtn: "Saving & syncing...",
  createSubmitBtn: "Create in LastPass",
  saveSubmitBtn: "Save",

  genTitle: "Password Generator",
  genSubtitle: "Create unique, strong passwords locally.",
  genCopiedPasswordLabel: "Generated password",
  genCopiedHistoryLabel: "History password",
  regenerateTitle: "Regenerate",
  copiedBtn: "Copied",
  entropyBits: (bits) => `${bits} bits of entropy`,
  lengthLabel: "Length",
  charsCount: (n) => `${n} characters`,
  charsShort: "chars",
  uppercaseOpt: "Uppercase (A-Z)",
  lowercaseOpt: "Lowercase (a-z)",
  digitsOpt: "Digits (0-9)",
  symbolsOpt: "Symbols (!@#$)",
  avoidAmbiguousOpt: "Avoid ambiguous characters (0, O, l, 1, I)",
  recentHistoryTitle: (count) => `Recent history (${count}/10)`,
  historySubtitle: "Stored encrypted in your macOS Keychain for this account.",
  clearBtn: "Clear",
  historyEmpty: "No passwords saved yet.",
  strengthLabels: ["Empty", "Weak", "Medium", "Strong", "Very strong"],

  aboutVersion: (v) => `Version ${v}`,
  aboutRole: "Development Architect",
  aboutBuiltOn: (dt) => `Built on ${dt}`,
  aboutStory:
    "Built with love ❤️ by an independent developer (Development Architect), with help from Google AI, to overcome the usability shortcomings of LastPass's official macOS app.",
  aboutIndependent:
    "Independent project: the author is not a member of, affiliated with, or endorsed by LastPass.",
  aboutDisclaimerTitle: "Disclaimer & No Liability",
  aboutDisclaimerP1:
    'This application is provided "as is", without any express or implied warranty regarding its operation, security, or data integrity. Before using it on a real vault, verify its behavior, evaluate possible consequences, and keep an up-to-date backup of your credentials — otherwise, do not use it.',
  aboutDisclaimerP2:
    "Use is at the user's sole and exclusive risk. The developer disclaims all liability for any malfunction, misuse, data loss, alteration or disclosure, or any direct or indirect damages related to this application.",
  closeBtn: "Close",
  trayPasswordGenerated: "Password generated and copied to clipboard",
  trayFavoriteCopied: (name) => `Copied password for "${name}"`,
  quickSearchPlaceholder: "Search a password by name, username, or URL…",
  quickSearchLocked: "The vault is locked",
  quickSearchTouchId: (email) =>
    email ? `Unlock with Touch ID (${email})` : "Unlock with Touch ID",
  quickSearchOpenVault: "Open vault",
  quickSearchCopyPassword: "Copy password",
  quickSearchCopyUser: "Copy username",
  quickSearchOpenItem: "Open in vault",
  quickSearchEmpty: "No matching items",
  quickSearchHint: "↑↓ navigate · ↵ copy password · Esc close",
  helpTitle: "Help & documentation",
  updateAvailableTitle: (v) => `New version v${v} available`,
  updateCurrentVersion: (v) => `Installed version: v${v}`,
  updateDownloadBtn: "Download",
  updateCopyBrewBtn: "Copy brew",
  updateBrewCopied: "Brew command copied",
  updateIgnoreBtn: "Dismiss",
  upToDateLabel: "Up to date",
  updateAvailableBadge: "Update available",
  updateModalGithubLabel: "Latest GitHub release link:",
  updateModalOpenAndQuitHint:
    "Clicking OK opens this link in your browser and closes LastPass Vault.",
  okBtn: "OK",
};

const de: Translations = {
  langAria: "Anwendungssprache",
  unexpectedError: "Ein unerwarteter Fehler ist aufgetreten.",
  bootLoading: "LastPass-Tresor wird geladen...",
  clipboardCleared: "Zwischenablage automatisch geleert",
  clipboardActivePrefix: "Zwischenablage aktiv — automatisches Löschen in",
  clearNow: "Jetzt leeren",
  minShort: "Min",
  secShort: "Sek",

  loginSubtitle: "Öffnen Sie Ihren persönlichen Tresor unter macOS",
  providerEngineAria: "LastPass-Engine",
  providerLpassNotDetected: "lpass CLI auf diesem Mac nicht gefunden",
  providerNativeLabel: "Autonom Rust",
  providerNativeBadge: "Autonom",
  providerNativeFull: "Autonomer Rust-Client",
  providerCliLabel: "lpass CLI",
  providerCliBadge: "CLI",
  providerCliFull: "LastPass CLI (lpass)",
  nativeVersionTag: "Autonom · ohne lpass",
  touchIdUnlock: (email) =>
    email ? `Mit Touch ID entsperren (${email})` : "Mit Touch ID entsperren",
  touchIdForget: "Diesen Mac vergessen / Konto wechseln",
  emailLabel: "E-Mail-Adresse",
  emailPlaceholder: "sie@beispiel.de",
  masterPasswordLabel: "Master-Passwort",
  showHideAria: "Anzeigen oder verbergen",
  twoFactorTitle: "Zwei-Faktor-Bestätigung",
  pushWaiting: "Warte auf Push-Bestätigung…",
  otpPlaceholder: "6-stelliger Code (sofort nutzbar)",
  trustDeviceLabel: "Diesem Mac 30 Tage lang vertrauen",
  loginMissingFields: "Bitte geben Sie E-Mail-Adresse und Master-Passwort ein.",
  loginNeedPushOrOtp:
    "Bestätigen Sie die Push-Mitteilung auf Ihrem Gerät oder geben Sie einen 6-stelligen Code ein.",
  verifying2fa: "2FA wird geprüft...",
  unlockingVault: "Tresor wird entsperrt...",
  validate2faBtn: "2FA-Code bestätigen",
  unlockVaultBtn: "Tresor entsperren",
  poweredBy: "Betrieben mit",

  aboutTitle: "Über LastPass Vault",
  navVault: "Tresor",
  navAllItems: "Alle Einträge",
  navFavorites: "Favoriten",
  navPasswords: "Passwörter",
  navNotes: "Sichere Notizen",
  navRecent: "Zuletzt genutzt",
  navTools: "Werkzeuge",
  navGenerator: "Generator",
  navFolders: (count) => `Ordner (${count})`,
  syncTooltip: "Mit LastPass synchronisieren",
  syncingLabel: "Synchro...",
  syncLabel: "Synchronisieren",
  vaultSyncedToast: "Tresor synchronisiert",
  faviconsOnTitle: "Website-Symbole aktiv (zum Deaktivieren klicken)",
  faviconsOffTitle: "Website-Symbole deaktiviert (zum Aktivieren klicken)",
  lightModeTitle: "Heller Modus",
  darkModeTitle: "Dunkler Modus",
  lockTooltip: "Sperren (Touch ID behalten)",
  fullLogoutTooltip: "Vollständig abmelden (löscht lokalen Cache & Touch ID)",
  cliLogoutTooltip: "Sperren / Abmelden",

  searchPlaceholder: "Suchen (⌘F)...",
  sortAria: "Sortieren nach",
  sortName: "Name (A-Z)",
  sortRecent: "Zuletzt",
  sortModified: "Geändert",
  loadingVault: "Tresor wird geladen...",
  noItemsFound: "Keine Einträge gefunden.",
  addItemBtn: "Eintrag hinzufügen",
  newItemTitle: "Neuer Eintrag (⌘N)",
  secureNoteFallback: "Sichere Notiz",
  noUsernameToast: "Kein Benutzername für diesen Eintrag",
  noPasswordToast: "Kein Passwort für diesen Eintrag",
  copiedToast: (label) => `${label} kopiert`,
  deletedToast: (name) => `„${name}“ gelöscht`,
  addedToast: "Eintrag hinzugefügt und synchronisiert",
  updatedToast: "Änderungen gespeichert",
  copyUsernameLabel: "Benutzername kopieren",
  copyPasswordLabel: "Passwort kopieren",
  copyUsernameTitle: (username) => `Benutzername kopieren (${username})`,
  moreActionsTitle: "Weitere Aktionen",
  openSiteLabel: "Website öffnen",
  editLabel: "Bearbeiten",

  selectItemTitle: "Eintrag auswählen",
  selectItemBody:
    "Klicken Sie auf ein Login oder eine sichere Notiz, um Details anzuzeigen und Geheimnisse mit einem Klick zu kopieren.",
  sharedBadge: (share) => `Geteilt: ${share}`,
  secureNoteBadge: "Sichere Notiz",
  loginBadge: "Anmeldedaten",
  deleteTitle: "Löschen",
  confirmDeleteBtn: "Bestätigen?",
  decryptingItem: "Eintrag wird entschlüsselt...",
  usernameField: "Benutzername",
  passwordField: "Passwort",
  websiteField: "Website",
  notesField: "Notizen",
  structuredFieldsTitle: "Strukturierte Felder",
  notProvided: "Nicht angegeben",
  emptyValue: "Leer",
  showLabel: "Anzeigen",
  hideLabel: "Verbergen",
  copyBtn: "Kopieren",
  openBtn: "Öffnen",
  urlLabel: "URL",
  idPrefix: "ID",
  modifiedPrefix: "Geändert",
  usedPrefix: "Verwendet",
  neverUsed: "Nie",

  createModalTitle: "Neuer Eintrag im Tresor",
  editModalTitle: (name) => `„${name}“ bearbeiten`,
  closeAria: "Schließen",
  typeLogin: "Passwort",
  typeSecureNote: "Sichere Notiz",
  nameRequiredLabel: "Name *",
  namePlaceholderNote: "z. B. Kreditkarte",
  namePlaceholderLogin: "z. B. GitHub",
  nameRequiredError: "Der Name des Eintrags ist erforderlich.",
  folderLabel: "Ordner",
  folderPlaceholder: "z. B. Arbeit, Privat, Finanzen",
  siteUrlLabel: "Website-URL",
  siteUrlPlaceholder: "https://beispiel.de",
  accountLabel: "Benutzername / E-Mail",
  accountPlaceholder: "alice@beispiel.de",
  passwordInputPlaceholder: "Passwort eingeben oder generieren",
  generateStrongTitle: "Starkes Passwort generieren",
  notesPlaceholder: "Private Notizen, Wiederherstellungscodes...",
  cancelBtn: "Abbrechen",
  savingSyncingBtn: "Speichern & synchronisieren...",
  createSubmitBtn: "In LastPass erstellen",
  saveSubmitBtn: "Speichern",

  genTitle: "Passwort-Generator",
  genSubtitle: "Erstellen Sie lokal eindeutige und starke Passwörter.",
  genCopiedPasswordLabel: "Generiertes Passwort",
  genCopiedHistoryLabel: "Passwort aus dem Verlauf",
  regenerateTitle: "Neu generieren",
  copiedBtn: "Kopiert",
  entropyBits: (bits) => `${bits} Bit Entropie`,
  lengthLabel: "Länge",
  charsCount: (n) => `${n} Zeichen`,
  charsShort: "Zeichen",
  uppercaseOpt: "Großbuchstaben (A-Z)",
  lowercaseOpt: "Kleinbuchstaben (a-z)",
  digitsOpt: "Ziffern (0-9)",
  symbolsOpt: "Symbole (!@#$)",
  avoidAmbiguousOpt: "Verwechselbare Zeichen vermeiden (0, O, l, 1, I)",
  recentHistoryTitle: (count) => `Letzter Verlauf (${count}/10)`,
  historySubtitle: "Für dieses Konto verschlüsselt im macOS-Schlüsselbund gespeichert.",
  clearBtn: "Leeren",
  historyEmpty: "Noch keine Passwörter gespeichert.",
  strengthLabels: ["Leer", "Schwach", "Mittel", "Stark", "Sehr stark"],

  aboutVersion: (v) => `Version ${v}`,
  aboutRole: "Entwicklungsarchitekt",
  aboutBuiltOn: (dt) => `Kompiliert am ${dt}`,
  aboutStory:
    "Mit Liebe ❤️ von einem unabhängigen Entwickler (Entwicklungsarchitekt) mit Unterstützung der Google-KI erstellt, um die Bedienbarkeit der offiziellen macOS-App von LastPass zu verbessern.",
  aboutIndependent:
    "Unabhängiges Projekt: Der Autor ist weder Mitglied noch Partner noch Beauftragter von LastPass.",
  aboutDisclaimerTitle: "Haftungsausschluss",
  aboutDisclaimerP1:
    "Diese Anwendung wird „wie besehen“ ohne ausdrückliche oder stillschweigende Gewährleistung hinsichtlich Funktion, Sicherheit oder Datenintegrität bereitgestellt. Prüfen Sie das Verhalten vor der Nutzung mit einem echten Tresor und bewahren Sie stets ein aktuelles Backup Ihrer Zugangsdaten auf.",
  aboutDisclaimerP2:
    "Die Nutzung erfolgt auf alleinige Verantwortung des Nutzers. Der Entwickler übernimmt keine Haftung für Fehlfunktionen, Fehlbedienung, Datenverlust, Veränderung oder Offenlegung von Daten sowie für direkte oder indirekte Schäden.",
  closeBtn: "Schließen",
  trayPasswordGenerated: "Passwort generiert und in die Zwischenablage kopiert",
  trayFavoriteCopied: (name) => `Passwort für „${name}“ kopiert`,
  quickSearchPlaceholder: "Passwort nach Name, Benutzername oder URL suchen…",
  quickSearchLocked: "Der Tresor ist gesperrt",
  quickSearchTouchId: (email) =>
    email ? `Mit Touch ID entsperren (${email})` : "Mit Touch ID entsperren",
  quickSearchOpenVault: "Tresor öffnen",
  quickSearchCopyPassword: "Passwort kopieren",
  quickSearchCopyUser: "Benutzername kopieren",
  quickSearchOpenItem: "Im Tresor öffnen",
  quickSearchEmpty: "Keine passenden Einträge",
  quickSearchHint: "↑↓ navigieren · ↵ Passwort kopieren · Esc schließen",
  helpTitle: "Hilfe & Dokumentation",
  updateAvailableTitle: (v) => `Neue Version v${v} verfügbar`,
  updateCurrentVersion: (v) => `Installierte Version: v${v}`,
  updateDownloadBtn: "Herunterladen",
  updateCopyBrewBtn: "Brew kopieren",
  updateBrewCopied: "Brew-Befehl kopiert",
  updateIgnoreBtn: "Ignorieren",
  upToDateLabel: "Aktuell",
  updateAvailableBadge: "Update verfügbar",
  updateModalGithubLabel: "Link zum neuesten GitHub-Release:",
  updateModalOpenAndQuitHint:
    "Mit Klick auf OK wird dieser Link im Browser geöffnet und LastPass Vault beendet.",
  okBtn: "OK",
};

const es: Translations = {
  langAria: "Idioma de la aplicación",
  unexpectedError: "Se ha producido un error inesperado.",
  bootLoading: "Cargando tu bóveda de LastPass...",
  clipboardCleared: "Portapapeles borrado automáticamente",
  clipboardActivePrefix: "Portapapeles activo — borrado automático en",
  clearNow: "Borrar ahora",
  minShort: "min",
  secShort: "s",

  loginSubtitle: "Abre tu bóveda personal en macOS",
  providerEngineAria: "Motor LastPass",
  providerLpassNotDetected: "lpass CLI no detectado en este Mac",
  providerNativeLabel: "Autónomo Rust",
  providerNativeBadge: "Autónomo",
  providerNativeFull: "Cliente autónomo Rust",
  providerCliLabel: "lpass CLI",
  providerCliBadge: "CLI",
  providerCliFull: "LastPass CLI (lpass)",
  nativeVersionTag: "Autónomo · sin lpass",
  touchIdUnlock: (email) =>
    email ? `Desbloquear con Touch ID (${email})` : "Desbloquear con Touch ID",
  touchIdForget: "Olvidar este Mac / Cambiar de cuenta",
  emailLabel: "Correo electrónico",
  emailPlaceholder: "tu@ejemplo.com",
  masterPasswordLabel: "Contraseña maestra",
  showHideAria: "Mostrar u ocultar",
  twoFactorTitle: "Verificación en dos pasos",
  pushWaiting: "Esperando aprobación Push…",
  otpPlaceholder: "Código de 6 dígitos (usable de inmediato)",
  trustDeviceLabel: "Confiar en este Mac durante 30 días",
  loginMissingFields: "Introduce tu correo electrónico y tu contraseña maestra.",
  loginNeedPushOrOtp:
    "Aprueba la notificación Push en tu teléfono o introduce un código de 6 dígitos.",
  verifying2fa: "Verificando 2FA...",
  unlockingVault: "Desbloqueando bóveda...",
  validate2faBtn: "Validar código 2FA",
  unlockVaultBtn: "Desbloquear bóveda",
  poweredBy: "Impulsado por",

  aboutTitle: "Acerca de LastPass Vault",
  navVault: "Bóveda",
  navAllItems: "Todos los elementos",
  navFavorites: "Favoritos",
  navPasswords: "Contraseñas",
  navNotes: "Notas seguras",
  navRecent: "Recientes",
  navTools: "Herramientas",
  navGenerator: "Generador",
  navFolders: (count) => `Carpetas (${count})`,
  syncTooltip: "Sincronizar con LastPass",
  syncingLabel: "Sincronizando...",
  syncLabel: "Sincronizar",
  vaultSyncedToast: "Bóveda sincronizada",
  faviconsOnTitle: "Iconos de sitios activados (clic para desactivar)",
  faviconsOffTitle: "Iconos de sitios desactivados (clic para activar)",
  lightModeTitle: "Modo claro",
  darkModeTitle: "Modo oscuro",
  lockTooltip: "Bloquear (mantener Touch ID)",
  fullLogoutTooltip: "Cerrar sesión por completo (borra caché local y Touch ID)",
  cliLogoutTooltip: "Bloquear / Cerrar sesión",

  searchPlaceholder: "Buscar (⌘F)...",
  sortAria: "Ordenar por",
  sortName: "Nombre (A-Z)",
  sortRecent: "Recientes",
  sortModified: "Modificados",
  loadingVault: "Cargando bóveda...",
  noItemsFound: "No se encontraron elementos.",
  addItemBtn: "Añadir elemento",
  newItemTitle: "Nuevo elemento (⌘N)",
  secureNoteFallback: "Nota segura",
  noUsernameToast: "Sin usuario para este elemento",
  noPasswordToast: "Sin contraseña para este elemento",
  copiedToast: (label) => `${label} copiado`,
  deletedToast: (name) => `«${name}» eliminado`,
  addedToast: "Elemento añadido y sincronizado",
  updatedToast: "Cambios guardados",
  copyUsernameLabel: "Copiar usuario",
  copyPasswordLabel: "Copiar contraseña",
  copyUsernameTitle: (username) => `Copiar usuario (${username})`,
  moreActionsTitle: "Más acciones",
  openSiteLabel: "Abrir sitio",
  editLabel: "Editar",

  selectItemTitle: "Selecciona un elemento",
  selectItemBody:
    "Haz clic en un acceso o nota segura para ver sus detalles y copiar tus secretos en un clic.",
  sharedBadge: (share) => `Compartido: ${share}`,
  secureNoteBadge: "Nota segura",
  loginBadge: "Acceso",
  deleteTitle: "Eliminar",
  confirmDeleteBtn: "¿Confirmar?",
  decryptingItem: "Descifrando elemento...",
  usernameField: "Usuario",
  passwordField: "Contraseña",
  websiteField: "Sitio web",
  notesField: "Notas",
  structuredFieldsTitle: "Campos estructurados",
  notProvided: "No especificado",
  emptyValue: "Vacío",
  showLabel: "Mostrar",
  hideLabel: "Ocultar",
  copyBtn: "Copiar",
  openBtn: "Abrir",
  urlLabel: "URL",
  idPrefix: "ID",
  modifiedPrefix: "Modificado",
  usedPrefix: "Usado",
  neverUsed: "Nunca",

  createModalTitle: "Nuevo elemento en la bóveda",
  editModalTitle: (name) => `Editar «${name}»`,
  closeAria: "Cerrar",
  typeLogin: "Contraseña",
  typeSecureNote: "Nota segura",
  nameRequiredLabel: "Nombre *",
  namePlaceholderNote: "Ej.: Tarjeta bancaria",
  namePlaceholderLogin: "Ej.: GitHub",
  nameRequiredError: "El nombre del elemento es obligatorio.",
  folderLabel: "Carpeta",
  folderPlaceholder: "Ej.: Trabajo, Personal, Finanzas",
  siteUrlLabel: "URL del sitio",
  siteUrlPlaceholder: "https://ejemplo.com",
  accountLabel: "Usuario / Correo",
  accountPlaceholder: "alice@ejemplo.com",
  passwordInputPlaceholder: "Introducir o generar contraseña",
  generateStrongTitle: "Generar una contraseña segura",
  notesPlaceholder: "Notas privadas, códigos de recuperación...",
  cancelBtn: "Cancelar",
  savingSyncingBtn: "Guardando y sincronizando...",
  createSubmitBtn: "Crear en LastPass",
  saveSubmitBtn: "Guardar",

  genTitle: "Generador de contraseñas",
  genSubtitle: "Crea contraseñas únicas y seguras localmente.",
  genCopiedPasswordLabel: "Contraseña generada",
  genCopiedHistoryLabel: "Contraseña del historial",
  regenerateTitle: "Regenerar",
  copiedBtn: "Copiado",
  entropyBits: (bits) => `${bits} bits de entropía`,
  lengthLabel: "Longitud",
  charsCount: (n) => `${n} caracteres`,
  charsShort: "car.",
  uppercaseOpt: "Mayúsculas (A-Z)",
  lowercaseOpt: "Minúsculas (a-z)",
  digitsOpt: "Números (0-9)",
  symbolsOpt: "Símbolos (!@#$)",
  avoidAmbiguousOpt: "Evitar caracteres ambiguos (0, O, l, 1, I)",
  recentHistoryTitle: (count) => `Historial reciente (${count}/10)`,
  historySubtitle: "Guardado de forma cifrada en el Llavero de macOS para esta cuenta.",
  clearBtn: "Borrar",
  historyEmpty: "Todavía no hay contraseñas guardadas.",
  strengthLabels: ["Vacío", "Débil", "Media", "Fuerte", "Muy fuerte"],

  aboutVersion: (v) => `Versión ${v}`,
  aboutRole: "Arquitecto de desarrollo",
  aboutBuiltOn: (dt) => `Compilada el ${dt}`,
  aboutStory:
    "Creada con cariño ❤️ por un desarrollador independiente (arquitecto de desarrollo), con la ayuda de la IA de Google, para suplir la falta de ergonomía de la aplicación macOS oficial de LastPass.",
  aboutIndependent:
    "Proyecto independiente: su autor no es miembro, afiliado ni representante de LastPass.",
  aboutDisclaimerTitle: "Aviso y exención de responsabilidad",
  aboutDisclaimerP1:
    "Esta aplicación se proporciona «tal cual», sin garantía expresa ni implícita sobre su funcionamiento, seguridad o integridad de datos. Antes de usarla con una bóveda real, verifica su comportamiento y conserva siempre una copia de seguridad actualizada de tus credenciales.",
  aboutDisclaimerP2:
    "El uso se realiza bajo la exclusiva responsabilidad del usuario. El desarrollador declina toda responsabilidad por fallos, mal uso, pérdida, alteración o divulgación de datos, o cualquier daño directo o indirecto.",
  closeBtn: "Cerrar",
  trayPasswordGenerated: "Contraseña generada y copiada al portapapeles",
  trayFavoriteCopied: (name) => `Contraseña de «${name}» copiada`,
  quickSearchPlaceholder: "Buscar contraseña por nombre, usuario o URL…",
  quickSearchLocked: "La bóveda está bloqueada",
  quickSearchTouchId: (email) =>
    email ? `Desbloquear con Touch ID (${email})` : "Desbloquear con Touch ID",
  quickSearchOpenVault: "Abrir bóveda",
  quickSearchCopyPassword: "Copiar contraseña",
  quickSearchCopyUser: "Copiar usuario",
  quickSearchOpenItem: "Abrir en la bóveda",
  quickSearchEmpty: "No hay elementos coincidentes",
  quickSearchHint: "↑↓ navegar · ↵ copiar contraseña · Esc cerrar",
  helpTitle: "Ayuda y documentación",
  updateAvailableTitle: (v) => `Nueva versión v${v} disponible`,
  updateCurrentVersion: (v) => `Versión instalada: v${v}`,
  updateDownloadBtn: "Descargar",
  updateCopyBrewBtn: "Copiar brew",
  updateBrewCopied: "Comando brew copiado",
  updateIgnoreBtn: "Ignorar",
  upToDateLabel: "Actualizada",
  updateAvailableBadge: "Actualización disponible",
  updateModalGithubLabel: "Enlace GitHub de la última versión:",
  updateModalOpenAndQuitHint:
    "Al pulsar OK se abrirá este enlace en tu navegador y se cerrará LastPass Vault.",
  okBtn: "OK",
};

const it: Translations = {
  langAria: "Lingua dell'applicazione",
  unexpectedError: "Si è verificato un errore imprevisto.",
  bootLoading: "Caricamento della cassaforte LastPass...",
  clipboardCleared: "Appunti svuotati automaticamente",
  clipboardActivePrefix: "Appunti attivi — cancellazione automatica tra",
  clearNow: "Cancella ora",
  minShort: "min",
  secShort: "s",

  loginSubtitle: "Apri la tua cassaforte personale su macOS",
  providerEngineAria: "Motore LastPass",
  providerLpassNotDetected: "lpass CLI non rilevato su questo Mac",
  providerNativeLabel: "Autonomo Rust",
  providerNativeBadge: "Autonomo",
  providerNativeFull: "Client autonomo Rust",
  providerCliLabel: "lpass CLI",
  providerCliBadge: "CLI",
  providerCliFull: "LastPass CLI (lpass)",
  nativeVersionTag: "Autonomo · senza lpass",
  touchIdUnlock: (email) =>
    email ? `Sblocca con Touch ID (${email})` : "Sblocca con Touch ID",
  touchIdForget: "Dimentica questo Mac / Cambia account",
  emailLabel: "Indirizzo e-mail",
  emailPlaceholder: "tu@esempio.it",
  masterPasswordLabel: "Password principale",
  showHideAria: "Mostra o nascondi",
  twoFactorTitle: "Verifica in due passaggi",
  pushWaiting: "In attesa di approvazione Push…",
  otpPlaceholder: "Codice a 6 cifre (utilizzabile subito)",
  trustDeviceLabel: "Considera attendibile questo Mac per 30 giorni",
  loginMissingFields: "Inserisci la tua e-mail e la password principale.",
  loginNeedPushOrOtp:
    "Approva la notifica Push sul telefono o inserisci un codice a 6 cifre.",
  verifying2fa: "Verifica 2FA...",
  unlockingVault: "Sblocco cassaforte...",
  validate2faBtn: "Verifica codice 2FA",
  unlockVaultBtn: "Sblocca cassaforte",
  poweredBy: "Basato su",

  aboutTitle: "Informazioni su LastPass Vault",
  navVault: "Cassaforte",
  navAllItems: "Tutti gli elementi",
  navFavorites: "Preferiti",
  navPasswords: "Password",
  navNotes: "Note sicure",
  navRecent: "Recenti",
  navTools: "Strumenti",
  navGenerator: "Generatore",
  navFolders: (count) => `Cartelle (${count})`,
  syncTooltip: "Sincronizza con LastPass",
  syncingLabel: "Sincro...",
  syncLabel: "Sincronizza",
  vaultSyncedToast: "Cassaforte sincronizzata",
  faviconsOnTitle: "Icone dei siti attive (clicca per disattivare)",
  faviconsOffTitle: "Icone dei siti disattivate (clicca per attivare)",
  lightModeTitle: "Modalità chiara",
  darkModeTitle: "Modalità scura",
  lockTooltip: "Blocca (mantieni Touch ID)",
  fullLogoutTooltip: "Disconnessione completa (cancella cache locale e Touch ID)",
  cliLogoutTooltip: "Blocca / Disconnetti",

  searchPlaceholder: "Cerca (⌘F)...",
  sortAria: "Ordina per",
  sortName: "Nome (A-Z)",
  sortRecent: "Recenti",
  sortModified: "Modificati",
  loadingVault: "Caricamento cassaforte...",
  noItemsFound: "Nessun elemento trovato.",
  addItemBtn: "Aggiungi elemento",
  newItemTitle: "Nuovo elemento (⌘N)",
  secureNoteFallback: "Nota sicura",
  noUsernameToast: "Nessun nome utente per questo elemento",
  noPasswordToast: "Nessuna password per questo elemento",
  copiedToast: (label) => `${label} copiato`,
  deletedToast: (name) => `«${name}» eliminato`,
  addedToast: "Elemento aggiunto e sincronizzato",
  updatedToast: "Modifiche salvate",
  copyUsernameLabel: "Copia nome utente",
  copyPasswordLabel: "Copia password",
  copyUsernameTitle: (username) => `Copia nome utente (${username})`,
  moreActionsTitle: "Altre azioni",
  openSiteLabel: "Apri sito",
  editLabel: "Modifica",

  selectItemTitle: "Seleziona un elemento",
  selectItemBody:
    "Fai clic su un accesso o una nota sicura per vederne i dettagli e copiare i segreti con un clic.",
  sharedBadge: (share) => `Condiviso: ${share}`,
  secureNoteBadge: "Nota sicura",
  loginBadge: "Accesso",
  deleteTitle: "Elimina",
  confirmDeleteBtn: "Confermi?",
  decryptingItem: "Decrittazione elemento...",
  usernameField: "Nome utente",
  passwordField: "Password",
  websiteField: "Sito web",
  notesField: "Note",
  structuredFieldsTitle: "Campi strutturati",
  notProvided: "Non indicato",
  emptyValue: "Vuoto",
  showLabel: "Mostra",
  hideLabel: "Nascondi",
  copyBtn: "Copia",
  openBtn: "Apri",
  urlLabel: "URL",
  idPrefix: "ID",
  modifiedPrefix: "Modificato",
  usedPrefix: "Usato",
  neverUsed: "Mai",

  createModalTitle: "Nuovo elemento nella cassaforte",
  editModalTitle: (name) => `Modifica «${name}»`,
  closeAria: "Chiudi",
  typeLogin: "Password",
  typeSecureNote: "Nota sicura",
  nameRequiredLabel: "Nome *",
  namePlaceholderNote: "Es.: Carta di credito",
  namePlaceholderLogin: "Es.: GitHub",
  nameRequiredError: "Il nome dell'elemento è obbligatorio.",
  folderLabel: "Cartella",
  folderPlaceholder: "Es.: Lavoro, Personale, Finanza",
  siteUrlLabel: "URL del sito",
  siteUrlPlaceholder: "https://esempio.it",
  accountLabel: "Nome utente / E-mail",
  accountPlaceholder: "alice@esempio.it",
  passwordInputPlaceholder: "Inserisci o genera una password",
  generateStrongTitle: "Genera una password sicura",
  notesPlaceholder: "Note private, codici di recupero...",
  cancelBtn: "Annulla",
  savingSyncingBtn: "Salvataggio e sincronizzazione...",
  createSubmitBtn: "Crea in LastPass",
  saveSubmitBtn: "Salva",

  genTitle: "Generatore di password",
  genSubtitle: "Crea localmente password uniche e sicure.",
  genCopiedPasswordLabel: "Password generata",
  genCopiedHistoryLabel: "Password dalla cronologia",
  regenerateTitle: "Rigenera",
  copiedBtn: "Copiato",
  entropyBits: (bits) => `${bits} bit di entropia`,
  lengthLabel: "Lunghezza",
  charsCount: (n) => `${n} caratteri`,
  charsShort: "car.",
  uppercaseOpt: "Maiuscole (A-Z)",
  lowercaseOpt: "Minuscole (a-z)",
  digitsOpt: "Numeri (0-9)",
  symbolsOpt: "Simboli (!@#$)",
  avoidAmbiguousOpt: "Evita caratteri ambigui (0, O, l, 1, I)",
  recentHistoryTitle: (count) => `Cronologia recente (${count}/10)`,
  historySubtitle: "Salvata in modo crittografato nel Portachiavi macOS per questo account.",
  clearBtn: "Cancella",
  historyEmpty: "Nessuna password salvata al momento.",
  strengthLabels: ["Vuoto", "Debole", "Media", "Forte", "Molto forte"],

  aboutVersion: (v) => `Versione ${v}`,
  aboutRole: "Architetto dello sviluppo",
  aboutBuiltOn: (dt) => `Compilata il ${dt}`,
  aboutStory:
    "Creata con amore ❤️ da uno sviluppatore indipendente (architetto dello sviluppo), con l'aiuto dell'IA di Google, per colmare le carenze ergonomiche dell'app macOS ufficiale di LastPass.",
  aboutIndependent:
    "Progetto indipendente: l'autore non è membro, affiliato né incaricato da LastPass.",
  aboutDisclaimerTitle: "Avvertenza ed esclusione di responsabilità",
  aboutDisclaimerP1:
    "Questa applicazione è fornita «così com'è», senza alcuna garanzia espressa o implicita su funzionamento, sicurezza o integrità dei dati. Prima di usarla su una cassaforte reale, verificane il comportamento e conserva sempre un backup aggiornato delle credenziali.",
  aboutDisclaimerP2:
    "L'utilizzo avviene sotto l'esclusiva responsabilità dell'utente. Lo sviluppatore declina ogni responsabilità per malfunzionamenti, uso improprio, perdita, alterazione o divulgazione di dati o qualsiasi danno diretto o indiretto.",
  closeBtn: "Chiudi",
  trayPasswordGenerated: "Password generata e copiata negli appunti",
  trayFavoriteCopied: (name) => `Password di «${name}» copiata`,
  quickSearchPlaceholder: "Cerca una password per nome, utente o URL…",
  quickSearchLocked: "La cassaforte è bloccata",
  quickSearchTouchId: (email) =>
    email ? `Sblocca con Touch ID (${email})` : "Sblocca con Touch ID",
  quickSearchOpenVault: "Apri cassaforte",
  quickSearchCopyPassword: "Copia password",
  quickSearchCopyUser: "Copia nome utente",
  quickSearchOpenItem: "Apri nella cassaforte",
  quickSearchEmpty: "Nessun elemento corrispondente",
  quickSearchHint: "↑↓ naviga · ↵ copia password · Esc chiudi",
  helpTitle: "Aiuto e documentazione",
  updateAvailableTitle: (v) => `Nuova versione v${v} disponibile`,
  updateCurrentVersion: (v) => `Versione installata: v${v}`,
  updateDownloadBtn: "Scarica",
  updateCopyBrewBtn: "Copia brew",
  updateBrewCopied: "Comando brew copiato",
  updateIgnoreBtn: "Ignora",
  upToDateLabel: "Aggiornata",
  updateAvailableBadge: "Aggiornamento disponibile",
  updateModalGithubLabel: "Link GitHub dell'ultima release:",
  updateModalOpenAndQuitHint:
    "Cliccando su OK si aprirà questo link nel browser e LastPass Vault verrà chiuso.",
  okBtn: "OK",
};

const DICTIONARIES: Record<AppLang, Translations> = { fr, en, de, es, it };

function adaptTranslationsForOs(base: Translations, lang: AppLang, os: HostOs): Translations {
  if (os === "macos") return base;

  const isWin = os === "windows";
  const osName = isWin ? "Windows" : "Linux";
  const unlockName: Record<AppLang, string> = isWin
    ? { fr: "Windows Hello", en: "Windows Hello", de: "Windows Hello", es: "Windows Hello", it: "Windows Hello" }
    : {
        fr: "le trousseau système",
        en: "System Keyring",
        de: "System-Schlüsselbund",
        es: "el llavero del sistema",
        it: "il portachiavi di sistema",
      };
  const keyringName: Record<AppLang, string> = isWin
    ? {
        fr: "le Gestionnaire d'identification Windows",
        en: "Windows Credential Manager",
        de: "der Windows-Anmeldeinformationsverwaltung",
        es: "el Administrador de credenciales de Windows",
        it: "Gestione credenziali di Windows",
      }
    : {
        fr: "le trousseau système (Secret Service)",
        en: "your system keyring (Secret Service)",
        de: "dem System-Schlüsselbund (Secret Service)",
        es: "el llavero del sistema (Secret Service)",
        it: "il portachiavi di sistema (Secret Service)",
      };

  const patches: Record<AppLang, Partial<Translations>> = {
    fr: {
      loginSubtitle: `Ouvrez votre coffre-fort personnel sur ${osName}`,
      providerLpassNotDetected: `lpass CLI non détecté sur cet appareil ${osName}`,
      touchIdUnlock: (email) =>
        email
          ? `Déverrouiller avec ${unlockName.fr} (${email})`
          : `Déverrouiller avec ${unlockName.fr}`,
      touchIdForget: `Oublier cet appareil / Changer de compte`,
      lockTooltip: `Verrouiller (déverrouillage rapide conservé)`,
      fullLogoutTooltip: `Déconnexion complète (efface le cache local et le trousseau)`,
      searchPlaceholder: "Rechercher (Ctrl+F)...",
      historySubtitle: `Conservé de façon chiffrée dans ${keyringName.fr} pour ce compte.`,
    },
    en: {
      loginSubtitle: `Unlock your personal vault on ${osName}`,
      providerLpassNotDetected: `lpass CLI not detected on this ${osName} device`,
      touchIdUnlock: (email) =>
        email
          ? `Unlock with ${unlockName.en} (${email})`
          : `Unlock with ${unlockName.en}`,
      touchIdForget: `Forget this device / Switch account`,
      lockTooltip: `Lock (keep quick unlock)`,
      fullLogoutTooltip: `Full sign out (clears local cache and saved key)`,
      searchPlaceholder: "Search (Ctrl+F)...",
      historySubtitle: `Stored encrypted in ${keyringName.en} for this account.`,
    },
    de: {
      loginSubtitle: `Öffnen Sie Ihren persönlichen Tresor unter ${osName}`,
      providerLpassNotDetected: `lpass CLI unter ${osName} nicht gefunden`,
      touchIdUnlock: (email) =>
        email
          ? `Mit ${unlockName.de} entsperren (${email})`
          : `Mit ${unlockName.de} entsperren`,
      touchIdForget: `Dieses Gerät vergessen / Konto wechseln`,
      lockTooltip: `Sperren (Schnellentsperrung behalten)`,
      fullLogoutTooltip: `Vollständig abmelden (löscht lokalen Cache & Schlüssel)`,
      searchPlaceholder: "Suchen (Ctrl+F)...",
      historySubtitle: `Für dieses Konto verschlüsselt in ${keyringName.de} gespeichert.`,
    },
    es: {
      loginSubtitle: `Abre tu bóveda personal en ${osName}`,
      providerLpassNotDetected: `lpass CLI no detectado en este equipo ${osName}`,
      touchIdUnlock: (email) =>
        email
          ? `Desbloquear con ${unlockName.es} (${email})`
          : `Desbloquear con ${unlockName.es}`,
      touchIdForget: `Olvidar este equipo / Cambiar de cuenta`,
      lockTooltip: `Bloquear (mantener desbloqueo rápido)`,
      fullLogoutTooltip: `Cerrar sesión por completo (borra caché local y clave)`,
      searchPlaceholder: "Buscar (Ctrl+F)...",
      historySubtitle: `Guardado de forma cifrada en ${keyringName.es} para esta cuenta.`,
    },
    it: {
      loginSubtitle: `Apri la tua cassaforte personale su ${osName}`,
      providerLpassNotDetected: `lpass CLI non rilevato su questo dispositivo ${osName}`,
      touchIdUnlock: (email) =>
        email
          ? `Sblocca con ${unlockName.it} (${email})`
          : `Sblocca con ${unlockName.it}`,
      touchIdForget: `Dimentica questo dispositivo / Cambia account`,
      lockTooltip: `Blocca (mantieni sblocco rapido)`,
      fullLogoutTooltip: `Disconnessione completa (cancella cache locale e chiave)`,
      searchPlaceholder: "Cerca (Ctrl+F)...",
      historySubtitle: `Salvata in modo crittografato in ${keyringName.it} per questo account.`,
    },
  };

  return { ...base, ...patches[lang] };
}

interface I18nContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  locale: string;
  t: Translations;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<AppLang>(detectInitialLang);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage failure
    }
    document.documentElement.lang = lang;
    document.documentElement.dataset.os = HOST_OS;
  }, [lang]);

  const value = useMemo<I18nContextValue>(() => {
    const opt = LANGUAGE_OPTIONS.find((o) => o.code === lang) ?? LANGUAGE_OPTIONS[0];
    return {
      lang,
      setLang,
      locale: opt.locale,
      t: adaptTranslationsForOs(DICTIONARIES[lang], lang, HOST_OS),
    };
  }, [lang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside I18nProvider");
  }
  return ctx;
}

export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <select
      className={compact ? "lang-select lang-select-compact" : "lang-select"}
      value={lang}
      onChange={(e) => setLang(e.target.value as AppLang)}
      aria-label={t.langAria}
      title={t.langAria}
    >
      {LANGUAGE_OPTIONS.map((opt) => (
        <option key={opt.code} value={opt.code}>
          {compact ? opt.short : opt.label}
        </option>
      ))}
    </select>
  );
}
