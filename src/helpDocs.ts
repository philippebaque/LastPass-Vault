import type { AppLang, HostOs } from "./i18n";

export interface HelpFeatureItem {
  title: string;
  description: string;
}

export interface HelpActionItem {
  title: string;
  shortcut?: string;
  summary: string;
  note: string;
}

export interface HelpMenuEntry {
  label: string;
  description: string;
}

export interface HelpDoc {
  modalTitle: string;
  modalSubtitle: string;
  tabOverview: string;
  tabActions: string;
  tabTray: string;
  overviewIntro: string;
  features: HelpFeatureItem[];
  shortcutsTitle: string;
  shortcuts: { keys: string; label: string }[];
  actionsIntro: string;
  actions: HelpActionItem[];
  trayIntro: string;
  trayCloseBehaviorTitle: string;
  trayCloseBehavior: string;
  trayEntriesTitle: string;
  trayEntries: HelpMenuEntry[];
  trayQuickSearchTitle: string;
  trayQuickSearchDesc: string;
  trayCrossPlatformNote: string;
}

function getDocsForLang(lang: AppLang, os: HostOs): HelpDoc {
  const modKey = os === "macos" ? "⌘" : "Ctrl+";
  const escKey = lang === "fr" ? "Échap" : "Esc";

  const docs: Record<AppLang, HelpDoc> = {
    fr: {
      modalTitle: "Guide d'utilisation — LastPass Vault",
      modalSubtitle: "Caractéristiques principales, actions essentielles et menu d'accès rapide",
      tabOverview: "Caractéristiques",
      tabActions: "Actions de base",
      tabTray: "Menu barre supérieure",
      overviewIntro:
        "LastPass Vault est une interface native légère (Tauri + Rust) pour consulter, gérer et générer vos identifiants LastPass au quotidien.",
      features: [
        {
          title: "Moteur autonome Rust (et CLI optionnelle)",
          description:
            "Communie directement avec LastPass via un moteur Rust autonome chiffré, sans dépendance externe. LastPass CLI (lpass) reste sélectionnable sur la page d'accueil s'il est installé.",
        },
        {
          title: "Sécurité locale & déverrouillage rapide",
          description:
            os === "macos"
              ? "Le cache local est chiffré (AES-GCM) et la clé de session peut être protégée dans le Trousseau macOS pour déverrouiller avec Touch ID."
              : os === "windows"
                ? "Le cache local est chiffré (AES-GCM) et la clé de session peut être protégée par le Gestionnaire d'identification Windows (Windows Hello)."
                : "Le cache local est chiffré (AES-GCM) et la clé de session peut être protégée dans le trousseau système (Secret Service).",
        },
        {
          title: "Presse-papier temporisé (180 s)",
          description:
            "Tout secret copié est automatiquement effacé du presse-papier après 3 minutes si son contenu n'a pas changé, avec compte à rebours et bouton « Effacer maintenant ».",
        },
        {
          title: "Générateur & historique chiffré",
          description:
            "Générez des mots de passe de 4 à 128 caractères avec calcul d'entropie et conservez jusqu'à 10 mots de passe récents chiffrés dans le trousseau système.",
        },
        {
          title: "Accès rapide depuis la barre de menus",
          description:
            os === "macos"
              ? "Une icône cadenas reste accessible en haut de l'écran pour chercher un mot de passe, générer/copier, accéder aux favoris ou verrouiller le coffre même fenêtre fermée."
              : "Une icône cadenas reste accessible dans la zone de notification (system tray) pour chercher, générer/copier, ouvrir les favoris ou verrouiller le coffre.",
        },
        {
          title: "Multilingue & thèmes clair/sombre",
          description:
            "Interface disponible en 5 langues (FR, EN, DE, ES, IT), avec thème clair/sombre et affichage optionnel des favicons.",
        },
      ],
      shortcutsTitle: "Raccourcis clavier principaux",
      shortcuts: [
        { keys: `${modKey}F`, label: "Placer le curseur dans la recherche du coffre" },
        { keys: `${modKey}N`, label: "Créer une nouvelle entrée (si connecté)" },
        { keys: "↑ / ↓", label: "Naviguer dans la Recherche rapide" },
        { keys: "↵", label: "Copier le mot de passe sélectionné (Recherche rapide)" },
        { keys: escKey, label: "Fermer une fenêtre modale ou la Recherche rapide" },
      ],
      actionsIntro:
        "Chaque action courante est pensée pour limiter l'exposition de vos secrets tout en restant immédiate.",
      actions: [
        {
          title: "1. Se connecter et déverrouiller",
          summary:
            "Saisissez votre e-mail et votre mot de passe maître, puis validez l'éventuelle double authentification (code OTP ou notification push).",
          note:
            os === "macos"
              ? "Cochez « Faire confiance à cet appareil » pour activer le déverrouillage rapide via Touch ID lors des prochaines ouvertures."
              : "Cochez « Faire confiance à cet appareil » pour activer le déverrouillage rapide lors des prochaines ouvertures.",
        },
        {
          title: "2. Rechercher, filtrer et trier",
          shortcut: `${modKey}F`,
          summary:
            "Filtrez par catégorie dans la barre latérale (Tous, Favoris, Mots de passe, Notes, Récents, Dossiers) ou tapez un nom, identifiant, URL ou dossier dans la barre de recherche.",
          note:
            "Le menu déroulant à droite de la recherche permet de trier par nom, dernière utilisation ou dernière modification.",
        },
        {
          title: "3. Consulter et copier un secret",
          summary:
            "Sélectionnez une entrée pour afficher ses détails : cliquez sur l'icône œil pour révéler le mot de passe, ou sur l'icône copie pour l'envoyer dans le presse-papier.",
          note:
            "Un menu contextuel (⋮) dans la liste permet aussi de copier l'identifiant, le mot de passe ou d'ouvrir le site web en un clic.",
        },
        {
          title: "4. Ajouter, modifier ou supprimer une entrée",
          shortcut: `${modKey}N`,
          summary:
            "Cliquez sur le bouton « + » (en bas de la liste) pour créer un identifiant ou une note sécurisée ; utilisez « Modifier » ou « Supprimer » dans la fiche détaillée.",
          note:
            "La fenêtre d'édition intègre un bouton de génération instantanée de mot de passe fort.",
        },
        {
          title: "5. Utiliser le générateur de mots de passe",
          summary:
            "Ouvrez l'onglet « Générateur » pour ajuster la longueur (4–128 caractères), les types de caractères et l'exclusion des caractères ambigus (0, O, l, 1, I).",
          note:
            "L'entropie (en bits) et le niveau de robustesse sont recalculés en temps réel ; les 10 derniers mots de passe générés sont conservés dans l'historique.",
        },
        {
          title: "6. Synchroniser, verrouiller ou se déconnecter",
          summary:
            "Utilisez « Synchroniser » en bas de la barre latérale pour récupérer les changements distants. Le cadenas verrouille la session tout en gardant le déverrouillage rapide.",
          note:
            "Le bouton de déconnexion complète vide le presse-papier, supprime le cache local chiffré et oublie la clé de déverrouillage rapide.",
        },
      ],
      trayIntro:
        os === "macos"
          ? "L'icône cadenas située dans la barre de menus en haut à droite de l'écran offre un pilotage instantané sans ouvrir la fenêtre complète."
          : "L'icône cadenas située dans la zone de notification (system tray) offre un pilotage instantané sans ouvrir la fenêtre complète.",
      trayCloseBehaviorTitle: "Comportement à la fermeture de la fenêtre",
      trayCloseBehavior:
        os === "macos"
          ? "Cliquer sur le bouton rouge (×) masque la fenêtre tout en gardant l'application active dans la barre de menus. Cliquez sur l'icône du Dock ou choisissez « Ouvrir le coffre-fort » pour la réafficher. Utilisez « Quitter LastPass Vault » dans le menu pour fermer complètement l'application."
          : "Fermer la fenêtre principale la masque tout en gardant l'application active dans la barre système. Choisissez « Ouvrir le coffre-fort » pour la réafficher, ou « Quitter LastPass Vault » pour fermer complètement l'application.",
      trayEntriesTitle: "Détail des entrées du menu rapide",
      trayEntries: [
        {
          label: "Ouvrir le coffre-fort",
          description: "Affiche et place au premier plan la fenêtre principale du coffre.",
        },
        {
          label: "Chercher un mot de passe…",
          description:
            "Ouvre la fenêtre flottante « Recherche rapide » pour trouver une entrée par son nom, identifiant, URL ou dossier.",
        },
        {
          label: "Générer et copier un mot de passe",
          description:
            "Crée immédiatement un mot de passe robuste de 20 caractères, le copie dans le presse-papier (effacement auto 180 s) et l'ajoute à votre historique si connecté.",
        },
        {
          label: "Ouvrir le générateur…",
          description: "Affiche la fenêtre principale directement sur l'onglet Générateur.",
        },
        {
          label: "Favoris ▸",
          description:
            "Sous-menu dynamique listant jusqu'à 10 entrées favorites : un clic copie directement le mot de passe correspondant.",
        },
        {
          label: "Synchroniser le coffre-fort",
          description: "Actualise le coffre en arrière-plan et met à jour la liste des favoris.",
        },
        {
          label: "Vider le presse-papier",
          description: "Efface immédiatement tout mot de passe encore présent dans le presse-papier.",
        },
        {
          label: "Verrouiller le coffre-fort",
          description: "Vide le presse-papier et verrouille l'accès au coffre sans déconnexion complète.",
        },
        {
          label: "Quitter LastPass Vault",
          description: "Ferme définitivement l'application et retire l'icône de la barre.",
        },
      ],
      trayQuickSearchTitle: "Astuce : utiliser la Recherche rapide",
      trayQuickSearchDesc:
        "Tapez quelques lettres du nom du site, utilisez ↑ / ↓ pour choisir la ligne, puis appuyez sur Entrée (↵) pour copier le mot de passe et masquer automatiquement la fenêtre (ou Échap pour annuler). Si le coffre est verrouillé, un bouton permet de déverrouiller directement.",
      trayCrossPlatformNote:
        "Disponible sur macOS (barre de menus supérieure), Windows (zone de notification en bas à droite) et Linux (AppIndicator / System Tray).",
    },

    en: {
      modalTitle: "User Guide — LastPass Vault",
      modalSubtitle: "Key features, essential actions, and quick-access menu bar",
      tabOverview: "Features",
      tabActions: "Basic Actions",
      tabTray: "Menu Bar / Tray",
      overviewIntro:
        "LastPass Vault is a fast native desktop client (Tauri + Rust) to browse, manage, and generate your LastPass credentials securely.",
      features: [
        {
          title: "Standalone Rust Engine (with optional CLI)",
          description:
            "Talks directly to LastPass using an encrypted standalone Rust engine with no external dependency. LastPass CLI (lpass) can still be selected on the login screen if installed.",
        },
        {
          title: "Local Encryption & Quick Unlock",
          description:
            os === "macos"
              ? "The local cache is AES-GCM encrypted and your session key can be stored in the macOS Keychain for Touch ID quick unlock."
              : os === "windows"
                ? "The local cache is AES-GCM encrypted and your session key can be protected by Windows Credential Manager (Windows Hello)."
                : "The local cache is AES-GCM encrypted and your session key can be protected in your system keyring (Secret Service).",
        },
        {
          title: "Auto-Clearing Clipboard (180s)",
          description:
            "Every copied secret is automatically wiped from the clipboard after 3 minutes if unchanged, with a live countdown bar and a 'Clear now' button.",
        },
        {
          title: "Password Generator & Encrypted History",
          description:
            "Generate 4–128 character passwords with real-time entropy estimation and keep up to 10 recent passwords encrypted in the system keyring.",
        },
        {
          title: "Menu Bar / System Tray Quick Access",
          description:
            os === "macos"
              ? "A padlock icon stays in the top-right macOS menu bar so you can search passwords, generate & copy, open favorites, or lock the vault even when the main window is closed."
              : "A padlock icon stays in your system tray so you can search passwords, generate & copy, open favorites, or lock the vault even when the main window is hidden.",
        },
        {
          title: "Multilingual & Light/Dark Themes",
          description:
            "Available in 5 languages (EN, FR, DE, ES, IT) with automatic or manual light/dark themes and optional site favicons.",
        },
      ],
      shortcutsTitle: "Essential Keyboard Shortcuts",
      shortcuts: [
        { keys: `${modKey}F`, label: "Focus the vault search bar" },
        { keys: `${modKey}N`, label: "Create a new vault item (when signed in)" },
        { keys: "↑ / ↓", label: "Move selection in Quick Search" },
        { keys: "↵", label: "Copy password of selected item (Quick Search)" },
        { keys: escKey, label: "Close modal or hide Quick Search" },
      ],
      actionsIntro:
        "Core workflows are designed to keep your credentials protected while minimizing clicks.",
      actions: [
        {
          title: "1. Sign In & Unlock",
          summary:
            "Enter your email and master password, then complete two-factor authentication (OTP code or push approval) if prompted.",
          note:
            "Check 'Trust this device' to enable fast local unlocking on future launches.",
        },
        {
          title: "2. Search, Filter & Sort",
          shortcut: `${modKey}F`,
          summary:
            "Filter by sidebar category (All, Favorites, Passwords, Notes, Recent, Folders) or search by name, username, URL, or folder.",
          note:
            "Use the sort dropdown next to search to order by name, last used, or last modified.",
        },
        {
          title: "3. View & Copy Secrets Safely",
          summary:
            "Select any item to view its details: toggle visibility with the eye icon or click copy to send credentials to the clipboard.",
          note:
            "The three-dot menu (⋮) on list rows lets you copy username, copy password, or open the website directly.",
        },
        {
          title: "4. Add, Edit & Delete Items",
          shortcut: `${modKey}N`,
          summary:
            "Click the '+' button at the bottom of the list to create a login or secure note; use 'Edit' or 'Delete' in the detail pane.",
          note:
            "The item editor includes a built-in one-click strong password generator.",
        },
        {
          title: "5. Generate Passwords",
          summary:
            "Open the 'Generator' tab to configure length (4–128 characters), character classes, and ambiguous character exclusion (0, O, l, 1, I).",
          note:
            "Entropy (bits) and strength update live; the last 10 generated passwords are stored in history.",
        },
        {
          title: "6. Sync, Lock or Sign Out",
          summary:
            "Click 'Sync' in the sidebar footer to fetch remote changes. The lock icon locks the vault while preserving quick unlock.",
          note:
            "Full sign out clears the clipboard, removes the encrypted local cache, and erases the quick-unlock key.",
        },
      ],
      trayIntro:
        os === "macos"
          ? "The padlock icon in the top macOS menu bar provides instant actions without opening the full window."
          : "The padlock icon in the system tray provides instant actions without opening the full window.",
      trayCloseBehaviorTitle: "Window Close Behavior",
      trayCloseBehavior:
        os === "macos"
          ? "Closing the main window hides it while keeping the app running in the menu bar. Click the Dock icon or choose 'Open vault' to bring it back. Use 'Quit LastPass Vault' to exit completely."
          : "Closing the main window hides it while keeping the app running in the system tray. Choose 'Open vault' to show it again, or 'Quit LastPass Vault' to exit completely.",
      trayEntriesTitle: "Quick Menu Actions",
      trayEntries: [
        {
          label: "Ouvrir le coffre-fort (Open vault)",
          description: "Shows and focuses the main LastPass Vault window.",
        },
        {
          label: "Chercher un mot de passe… (Search password…)",
          description:
            "Opens the floating Quick Search window to filter entries by name, username, URL, or folder.",
        },
        {
          label: "Générer et copier un mot de passe (Generate & copy)",
          description:
            "Immediately generates a 20-character strong password, copies it (180s auto-clear), and records it in history when signed in.",
        },
        {
          label: "Ouvrir le générateur… (Open generator…)",
          description: "Opens the main window directly on the Password Generator tab.",
        },
        {
          label: "Favoris ▸ (Favorites)",
          description:
            "Dynamic submenu listing up to 10 favorite entries — click one to copy its password immediately.",
        },
        {
          label: "Synchroniser le coffre-fort (Sync vault)",
          description: "Refreshes your vault from LastPass in the background and updates favorites.",
        },
        {
          label: "Vider le presse-papier (Clear clipboard)",
          description: "Immediately erases any copied secret from the clipboard.",
        },
        {
          label: "Verrouiller le coffre-fort (Lock vault)",
          description: "Clears the clipboard and locks the vault while keeping quick unlock available.",
        },
        {
          label: "Quitter LastPass Vault (Quit)",
          description: "Fully exits the application and removes the menu bar icon.",
        },
      ],
      trayQuickSearchTitle: "Tip: Using Quick Search",
      trayQuickSearchDesc:
        "Start typing an entry name, use ↑ / ↓ to select, and press Enter (↵) to copy the password and hide Quick Search (or Esc to dismiss). If the vault is locked, you can unlock directly with Touch ID or open the main window.",
      trayCrossPlatformNote:
        "Available on macOS (top menu bar), Windows (bottom-right notification area), and Linux (AppIndicator / System Tray).",
    },

    de: {
      modalTitle: "Benutzerhandbuch — LastPass Vault",
      modalSubtitle: "Hauptfunktionen, Grundaktionen und Schnellzugriffsmenü",
      tabOverview: "Funktionen",
      tabActions: "Grundaktionen",
      tabTray: "Menüleiste / Tray",
      overviewIntro:
        "LastPass Vault ist ein schneller, nativer Desktop-Client (Tauri + Rust) zur sicheren Verwaltung und Generierung Ihrer LastPass-Zugangsdaten.",
      features: [
        {
          title: "Eigenständige Rust-Engine (optional mit CLI)",
          description:
            "Kommuniziert direkt über eine verschlüsselte Rust-Engine ohne externe Abhängigkeiten. LastPass CLI (lpass) kann bei Bedarf auf der Startseite gewählt werden.",
        },
        {
          title: "Lokale Verschlüsselung & Schnellentsperrung",
          description:
            os === "macos"
              ? "Der lokale Cache ist mit AES-GCM verschlüsselt und der Sitzungsschlüssel kann für Touch ID im macOS-Schlüsselbund gespeichert werden."
              : os === "windows"
                ? "Der lokale Cache ist mit AES-GCM verschlüsselt und der Schlüssel kann über die Windows-Anmeldeinformationsverwaltung (Windows Hello) geschützt werden."
                : "Der lokale Cache ist mit AES-GCM verschlüsselt und der Schlüssel kann im System-Schlüsselbund (Secret Service) geschützt werden.",
        },
        {
          title: "Zwischenablage mit Auto-Löschung (180 s)",
          description:
            "Kopierte Geheimnisse werden nach 3 Minuten automatisch gelöscht, sofern unverändert — inklusive Countdown und Taste „Jetzt leeren“.",
        },
        {
          title: "Passwortgenerator & verschlüsselter Verlauf",
          description:
            "Erzeugt Passwörter mit 4–128 Zeichen samt Entropie-Berechnung und speichert bis zu 10 Einträge verschlüsselt im System-Schlüsselbund.",
        },
        {
          title: "Schnellzugriff über Menüleiste / System Tray",
          description:
            os === "macos"
              ? "Ein Schloss-Symbol bleibt oben rechts in der macOS-Menüleiste sichtbar — für Suche, Passwort-Generierung, Favoriten und Sperren auch bei geschlossenem Fenster."
              : "Ein Schloss-Symbol bleibt im System Tray verfügbar — für Suche, Passwort-Generierung, Favoriten und Sperren auch bei ausgeblendetem Fenster.",
        },
        {
          title: "Mehrsprachig & Hell/Dunkel-Design",
          description:
            "Verfügbar in 5 Sprachen (DE, FR, EN, ES, IT) mit hellem/dunklem Design und optionalen Website-Favicons.",
        },
      ],
      shortcutsTitle: "Wichtige Tastenkürzel",
      shortcuts: [
        { keys: `${modKey}F`, label: "Suchfeld im Tresor fokussieren" },
        { keys: `${modKey}N`, label: "Neuen Eintrag erstellen (wenn angemeldet)" },
        { keys: "↑ / ↓", label: "In der Schnellsuche navigieren" },
        { keys: "↵", label: "Passwort des gewählten Eintrags kopieren (Schnellsuche)" },
        { keys: escKey, label: "Dialog oder Schnellsuche schließen" },
      ],
      actionsIntro:
        "Alle Grundaktionen sind auf schnelle Bedienung bei minimaler Offenlegung sensibler Daten ausgelegt.",
      actions: [
        {
          title: "1. Anmelden & Entsperren",
          summary:
            "E-Mail und Master-Passwort eingeben und ggf. die Zwei-Faktor-Authentifizierung (OTP-Code oder Push-Freigabe) bestätigen.",
          note:
            "Aktivieren Sie „Diesem Gerät vertrauen“, um künftig die Schnellentsperrung zu nutzen.",
        },
        {
          title: "2. Suchen, Filtern & Sortieren",
          shortcut: `${modKey}F`,
          summary:
            "In der Seitenleiste nach Kategorie (Alle, Favoriten, Passwörter, Notizen, Zuletzt, Ordner) filtern oder nach Name, Benutzername, URL oder Ordner suchen.",
          note:
            "Über die Sortierauswahl lassen sich Einträge nach Name, letzter Nutzung oder Änderung ordnen.",
        },
        {
          title: "3. Geheimnisse sicher anzeigen & kopieren",
          summary:
            "Eintrag auswählen: Mit dem Augensymbol das Passwort einblenden oder per Kopiersymbol sicher in die Zwischenablage kopieren.",
          note:
            "Über das Drei-Punkte-Menü (⋮) in der Liste lassen sich Benutzername, Passwort oder Website direkt aufrufen.",
        },
        {
          title: "4. Einträge hinzufügen, bearbeiten & löschen",
          shortcut: `${modKey}N`,
          summary:
            "Mit „+“ unten in der Liste einen neuen Eintrag oder eine sichere Notiz anlegen; „Bearbeiten“ und „Löschen“ befinden sich in der Detailansicht.",
          note:
            "Der Editor enthält einen integrierten Generator für starke Passwörter.",
        },
        {
          title: "5. Passwortgenerator nutzen",
          summary:
            "Im Tab „Generator“ Länge (4–128 Zeichen), Zeichensätze und den Ausschluss verwechselbarer Zeichen (0, O, l, 1, I) festlegen.",
          note:
            "Entropie (Bit) und Sicherheitsstufe werden live berechnet; die letzten 10 Passwörter bleiben im Verlauf.",
        },
        {
          title: "6. Synchronisieren, Sperren & Abmelden",
          summary:
            "„Synchronisieren“ lädt Änderungen vom Server. Das Schloss-Symbol sperrt den Tresor und behält die Schnellentsperrung bei.",
          note:
            "Vollständiges Abmelden leert die Zwischenablage, löscht den lokalen Cache und entfernt den Schnellentsperrungs-Schlüssel.",
        },
      ],
      trayIntro:
        os === "macos"
          ? "Das Schloss-Symbol in der oberen macOS-Menüleiste ermöglicht direkten Zugriff ohne das Hauptfenster zu öffnen."
          : "Das Schloss-Symbol im System Tray ermöglicht direkten Zugriff ohne das Hauptfenster zu öffnen.",
      trayCloseBehaviorTitle: "Verhalten beim Schließen des Fensters",
      trayCloseBehavior:
        os === "macos"
          ? "Beim Schließen des Hauptfensters wird es nur ausgeblendet; das Symbol bleibt oben in der Menüleiste aktiv. Ein Klick auf das Dock-Symbol oder „Tresor öffnen“ zeigt es wieder an. „Beenden“ schließt die App vollständig."
          : "Beim Schließen des Hauptfensters wird es ausgeblendet; das Symbol bleibt im System Tray aktiv. „Tresor öffnen“ zeigt es wieder an, „Beenden“ schließt die App vollständig.",
      trayEntriesTitle: "Einträge im Schnellmenü",
      trayEntries: [
        {
          label: "Ouvrir le coffre-fort (Tresor öffnen)",
          description: "Zeigt das Hauptfenster an und bringt es in den Vordergrund.",
        },
        {
          label: "Chercher un mot de passe… (Passwort suchen…)",
          description:
            "Öffnet das schwebende Schnellsuche-Fenster zum Filtern nach Name, Benutzername, URL oder Ordner.",
        },
        {
          label: "Générer et copier un mot de passe (Generieren & kopieren)",
          description:
            "Erstellt sofort ein starkes 20-Zeichen-Passwort, kopiert es (180 s Auto-Löschung) und speichert es im Verlauf.",
        },
        {
          label: "Ouvrir le générateur… (Generator öffnen…)",
          description: "Öffnet das Hauptfenster direkt im Generator-Tab.",
        },
        {
          label: "Favoris ▸ (Favoriten)",
          description:
            "Dynamisches Untermenü mit bis zu 10 Favoriten — ein Klick kopiert direkt das Passwort.",
        },
        {
          label: "Synchroniser le coffre-fort (Synchronisieren)",
          description: "Aktualisiert den Tresor im Hintergrund und erneuert die Favoritenliste.",
        },
        {
          label: "Vider le presse-papier (Zwischenablage leeren)",
          description: "Löscht jedes kopierte Geheimnis sofort aus der Zwischenablage.",
        },
        {
          label: "Verrouiller le coffre-fort (Tresor sperren)",
          description: "Leert die Zwischenablage und sperrt den Tresor bei erhaltener Schnellentsperrung.",
        },
        {
          label: "Quitter LastPass Vault (Beenden)",
          description: "Beendet die Anwendung vollständig.",
        },
      ],
      trayQuickSearchTitle: "Tipp: Schnellsuche verwenden",
      trayQuickSearchDesc:
        "Namen eintippen, mit ↑ / ↓ auswählen und mit Enter (↵) das Passwort kopieren (Esc schließt das Fenster). Bei gesperrtem Tresor lässt sich Touch ID direkt aus der Schnellsuche auslösen.",
      trayCrossPlatformNote:
        "Verfügbar unter macOS (obere Menüleiste), Windows (Infobereich unten rechts) und Linux (AppIndicator / System Tray).",
    },

    es: {
      modalTitle: "Guía de uso — LastPass Vault",
      modalSubtitle: "Características principales, acciones básicas y menú de acceso rápido",
      tabOverview: "Características",
      tabActions: "Acciones básicas",
      tabTray: "Menú superior / Tray",
      overviewIntro:
        "LastPass Vault es un cliente nativo rápido (Tauri + Rust) para consultar, gestionar y generar tus credenciales de LastPass con seguridad.",
      features: [
        {
          title: "Motor autónomo Rust (y CLI opcional)",
          description:
            "Se comunica directamente con LastPass mediante un motor Rust cifrado sin dependencias externas. LastPass CLI (lpass) sigue disponible en el inicio si está instalado.",
        },
        {
          title: "Cifrado local y desbloqueo rápido",
          description:
            os === "macos"
              ? "La caché local está cifrada (AES-GCM) y la clave de sesión puede guardarse en el Llavero de macOS para desbloquear con Touch ID."
              : os === "windows"
                ? "La caché local está cifrada (AES-GCM) y la clave puede protegerse en el Administrador de credenciales de Windows (Windows Hello)."
                : "La caché local está cifrada (AES-GCM) y la clave puede protegerse en el llavero del sistema (Secret Service).",
        },
        {
          title: "Portapapeles con borrado automático (180 s)",
          description:
            "Cada secreto copiado se borra automáticamente tras 3 minutos si no cambia, con cuenta atrás y botón «Borrar ahora».",
        },
        {
          title: "Generador e historial cifrado",
          description:
            "Genera contraseñas de 4 a 128 caracteres con cálculo de entropía y conserva hasta 10 contraseñas recientes cifradas en el llavero del sistema.",
        },
        {
          title: "Acceso rápido desde la barra de menú",
          description:
            os === "macos"
              ? "Un icono de candado permanece en la barra superior de macOS para buscar, generar/copiar, abrir favoritos o bloquear la bóveda incluso con la ventana cerrada."
              : "Un icono de candado permanece en la bandeja del sistema para buscar, generar/copiar, abrir favoritos o bloquear la bóveda.",
        },
        {
          title: "Multilingüe y tema claro/oscuro",
          description:
            "Disponible en 5 idiomas (ES, FR, EN, DE, IT) con tema claro/oscuro y favicons opcionales.",
        },
      ],
      shortcutsTitle: "Atajos de teclado esenciales",
      shortcuts: [
        { keys: `${modKey}F`, label: "Enfocar el buscador de la bóveda" },
        { keys: `${modKey}N`, label: "Crear un nuevo elemento (sesión iniciada)" },
        { keys: "↑ / ↓", label: "Moverse por la Búsqueda rápida" },
        { keys: "↵", label: "Copiar contraseña del elemento (Búsqueda rápida)" },
        { keys: escKey, label: "Cerrar ventana modal o Búsqueda rápida" },
      ],
      actionsIntro:
        "Las operaciones cotidianas están diseñadas para ser rápidas minimizando la exposición de tus secretos.",
      actions: [
        {
          title: "1. Iniciar sesión y desbloquear",
          summary:
            "Introduce tu correo y contraseña maestra, y completa la verificación en dos pasos (código OTP o push) si se solicita.",
          note:
            "Marca «Confiar en este dispositivo» para activar el desbloqueo rápido en los siguientes inicios.",
        },
        {
          title: "2. Buscar, filtrar y ordenar",
          shortcut: `${modKey}F`,
          summary:
            "Filtra por categoría en la barra lateral (Todos, Favoritos, Contraseñas, Notas, Recientes, Carpetas) o busca por nombre, usuario, URL o carpeta.",
          note:
            "El selector junto al buscador ordena por nombre, último uso o última modificación.",
        },
        {
          title: "3. Consultar y copiar secretos",
          summary:
            "Selecciona un elemento para ver su ficha: usa el icono de ojo para mostrar la contraseña o el icono de copia para enviarla al portapapeles.",
          note:
            "El menú de tres puntos (⋮) de la lista permite copiar usuario, copiar contraseña o abrir la web en un clic.",
        },
        {
          title: "4. Añadir, editar y eliminar",
          shortcut: `${modKey}N`,
          summary:
            "Pulsa «+» abajo de la lista para crear una entrada o nota segura; usa «Editar» o «Eliminar» en el panel de detalle.",
          note:
            "El editor incluye generación instantánea de contraseñas seguras.",
        },
        {
          title: "5. Usar el generador de contraseñas",
          summary:
            "En la pestaña «Generador» ajusta longitud (4–128 caracteres), conjuntos de caracteres y exclusión de ambiguos (0, O, l, 1, I).",
          note:
            "La entropía (bits) y la fortaleza se actualizan en tiempo real; las 10 últimas contraseñas quedan en el historial.",
        },
        {
          title: "6. Sincronizar, bloquear o cerrar sesión",
          summary:
            "«Sincronizar» descarga cambios remotos. El candado bloquea la bóveda manteniendo el desbloqueo rápido.",
          note:
            "Cerrar sesión por completo limpia el portapapeles, borra la caché local cifrada y olvida la clave rápida.",
        },
      ],
      trayIntro:
        os === "macos"
          ? "El icono de candado en la barra de menú superior de macOS ofrece acciones inmediatas sin abrir la ventana principal."
          : "El icono de candado en la bandeja del sistema ofrece acciones inmediatas sin abrir la ventana principal.",
      trayCloseBehaviorTitle: "Comportamiento al cerrar la ventana",
      trayCloseBehavior:
        os === "macos"
          ? "Al cerrar la ventana principal, esta se oculta manteniendo la app activa en la barra de menú. Haz clic en el Dock o elige «Abrir bóveda» para mostrarla de nuevo. Usa «Salir de LastPass Vault» para cerrarla por completo."
          : "Al cerrar la ventana principal se oculta manteniendo el icono en la bandeja del sistema. Usa «Abrir bóveda» para mostrarla o «Salir» para cerrar la aplicación.",
      trayEntriesTitle: "Opciones del menú rápido",
      trayEntries: [
        {
          label: "Ouvrir le coffre-fort (Abrir bóveda)",
          description: "Muestra y enfoca la ventana principal.",
        },
        {
          label: "Chercher un mot de passe… (Buscar contraseña…)",
          description:
            "Abre la ventana flotante de Búsqueda rápida para filtrar por nombre, usuario, URL o carpeta.",
        },
        {
          label: "Générer et copier un mot de passe (Generar y copiar)",
          description:
            "Genera al instante una contraseña de 20 caracteres, la copia (borrado automático 180 s) y la guarda en el historial.",
        },
        {
          label: "Ouvrir le générateur… (Abrir generador…)",
          description: "Abre la ventana principal directamente en el Generador.",
        },
        {
          label: "Favoris ▸ (Favoritos)",
          description:
            "Submenú dinámico con hasta 10 favoritos: un clic copia su contraseña directamente.",
        },
        {
          label: "Synchroniser le coffre-fort (Sincronizar)",
          description: "Actualiza la bóveda en segundo plano y refresca los favoritos.",
        },
        {
          label: "Vider le presse-papier (Vaciar portapapeles)",
          description: "Borra de inmediato cualquier secreto copiado.",
        },
        {
          label: "Verrouiller le coffre-fort (Bloquear bóveda)",
          description: "Limpia el portapapeles y bloquea la bóveda conservando el desbloqueo rápido.",
        },
        {
          label: "Quitter LastPass Vault (Salir)",
          description: "Cierra la aplicación por completo.",
        },
      ],
      trayQuickSearchTitle: "Consejo: usar la Búsqueda rápida",
      trayQuickSearchDesc:
        "Escribe parte del nombre, navega con ↑ / ↓ y pulsa Enter (↵) para copiar la contraseña y ocultar la ventana (o Esc para cerrar). Si está bloqueada, puedes desbloquear directamente con Touch ID.",
      trayCrossPlatformNote:
        "Disponible en macOS (barra de menú superior), Windows (área de notificación inferior derecha) y Linux (AppIndicator / System Tray).",
    },

    it: {
      modalTitle: "Guida all'uso — LastPass Vault",
      modalSubtitle: "Caratteristiche principali, azioni di base e menu ad accesso rapido",
      tabOverview: "Caratteristiche",
      tabActions: "Azioni di base",
      tabTray: "Menu barra / Tray",
      overviewIntro:
        "LastPass Vault è un client desktop nativo veloce (Tauri + Rust) per consultare, gestire e generare le tue credenziali LastPass in sicurezza.",
      features: [
        {
          title: "Motore autonomo Rust (con CLI opzionale)",
          description:
            "Comunica direttamente con LastPass tramite un motore Rust crittografato senza dipendenze esterne. LastPass CLI (lpass) resta selezionabile all'accesso se installata.",
        },
        {
          title: "Crittografia locale & sblocco rapido",
          description:
            os === "macos"
              ? "La cache locale è cifrata (AES-GCM) e la chiave di sessione può essere salvata nel Portachiavi macOS per sbloccare con Touch ID."
              : os === "windows"
                ? "La cache locale è cifrata (AES-GCM) e la chiave può essere protetta in Gestione credenziali di Windows (Windows Hello)."
                : "La cache locale è cifrata (AES-GCM) e la chiave può essere protetta nel portachiavi di sistema (Secret Service).",
        },
        {
          title: "Appunti con cancellazione automatica (180 s)",
          description:
            "Ogni segreto copiato viene cancellato automaticamente dopo 3 minuti se invariato, con conto alla rovescia e pulsante «Cancella ora».",
        },
        {
          title: "Generatore e cronologia cifrata",
          description:
            "Genera password da 4 a 128 caratteri con stima dell'entropia e conserva fino a 10 password recenti cifrate nel portachiavi di sistema.",
        },
        {
          title: "Accesso rapido dalla barra dei menu",
          description:
            os === "macos"
              ? "Un'icona lucchetto resta nella barra dei menu di macOS per cercare password, generare/copiare, aprire i preferiti o bloccare la cassaforte anche a finestra chiusa."
              : "Un'icona lucchetto resta nell'area di notifica (system tray) per cercare, generare/copiare, aprire i preferiti o bloccare la cassaforte.",
        },
        {
          title: "Multilingua & tema chiaro/scuro",
          description:
            "Disponibile in 5 lingue (IT, FR, EN, DE, ES) con tema chiaro/scuro e favicon opzionali.",
        },
      ],
      shortcutsTitle: "Scorciatoie da tastiera principali",
      shortcuts: [
        { keys: `${modKey}F`, label: "Attiva la ricerca nella cassaforte" },
        { keys: `${modKey}N`, label: "Crea una nuova voce (se connesso)" },
        { keys: "↑ / ↓", label: "Scorri i risultati nella Ricerca rapida" },
        { keys: "↵", label: "Copia la password selezionata (Ricerca rapida)" },
        { keys: escKey, label: "Chiudi finestra modale o Ricerca rapida" },
      ],
      actionsIntro:
        "Le operazioni principali sono pensate per essere immediate riducendo al minimo l'esposizione dei segreti.",
      actions: [
        {
          title: "1. Accesso e sblocco",
          summary:
            "Inserisci email e master password, poi completa l'eventuale autenticazione a due fattori (codice OTP o notifica push).",
          note:
            "Seleziona «Considera attendibile questo dispositivo» per abilitare lo sblocco rapido ai prossimi avvii.",
        },
        {
          title: "2. Cercare, filtrare e ordinare",
          shortcut: `${modKey}F`,
          summary:
            "Filtra per categoria nella barra laterale (Tutti, Preferiti, Password, Note, Recenti, Cartelle) o cerca per nome, utente, URL o cartella.",
          note:
            "Il menu accanto alla ricerca consente di ordinare per nome, ultimo utilizzo o ultima modifica.",
        },
        {
          title: "3. Consultare e copiare i segreti",
          summary:
            "Seleziona una voce per vederne i dettagli: usa l'icona occhio per mostrare la password o l'icona copia per inviarla negli appunti.",
          note:
            "Il menu a tre punti (⋮) nella lista consente di copiare utente, password o aprire il sito web in un clic.",
        },
        {
          title: "4. Aggiungere, modificare ed eliminare",
          shortcut: `${modKey}N`,
          summary:
            "Premi «+» in fondo alla lista per creare una credenziale o nota sicura; usa «Modifica» o «Elimina» nella scheda dettagli.",
          note:
            "L'editor integra un pulsante per generare subito una password sicura.",
        },
        {
          title: "5. Usare il generatore di password",
          summary:
            "Nella scheda «Generatore» regola lunghezza (4–128 caratteri), tipi di caratteri ed esclusione di caratteri ambigui (0, O, l, 1, I).",
          note:
            "Entropia (bit) e livello di sicurezza si aggiornano in tempo reale; le ultime 10 password restano nella cronologia.",
        },
        {
          title: "6. Sincronizzare, bloccare o disconnettersi",
          summary:
            "«Sincronizza» recupera le modifiche remote. Il lucchetto blocca la cassaforte mantenendo lo sblocco rapido.",
          note:
            "La disconnessione completa svuota gli appunti, elimina la cache locale cifrata e dimentica la chiave rapida.",
        },
      ],
      trayIntro:
        os === "macos"
          ? "L'icona lucchetto nella barra dei menu superiore di macOS offre azioni immediate senza aprire la finestra principale."
          : "L'icona lucchetto nella barra di sistema offre azioni immediate senza aprire la finestra principale.",
      trayCloseBehaviorTitle: "Comportamento alla chiusura della finestra",
      trayCloseBehavior:
        os === "macos"
          ? "Chiudendo la finestra principale, l'app viene nascosta ma resta attiva nella barra dei menu. Clicca sul Dock o scegli «Apri cassaforte» per riaprirla. Usa «Esci da LastPass Vault» per chiuderla del tutto."
          : "Chiudendo la finestra principale viene nascosta mantenendo l'icona nella barra di sistema. Usa «Apri cassaforte» per mostrarla o «Esci» per chiudere l'applicazione.",
      trayEntriesTitle: "Voci del menu rapido",
      trayEntries: [
        {
          label: "Ouvrir le coffre-fort (Apri cassaforte)",
          description: "Mostra e porta in primo piano la finestra principale.",
        },
        {
          label: "Chercher un mot de passe… (Cerca password…)",
          description:
            "Apre la finestra mobile Ricerca rapida per filtrare per nome, utente, URL o cartella.",
        },
        {
          label: "Générer et copier un mot de passe (Genera e copia)",
          description:
            "Genera subito una password sicura da 20 caratteri, la copia (cancellazione auto 180 s) e la salva nella cronologia.",
        },
        {
          label: "Ouvrir le générateur… (Apri generatore…)",
          description: "Apre la finestra principale direttamente sulla scheda Generatore.",
        },
        {
          label: "Favoris ▸ (Preferiti)",
          description:
            "Sottomenu dinamico con fino a 10 preferiti: un clic copia subito la password.",
        },
        {
          label: "Synchroniser le coffre-fort (Sincronizza)",
          description: "Aggiorna la cassaforte in background e aggiorna i preferiti.",
        },
        {
          label: "Vider le presse-papier (Svuota appunti)",
          description: "Cancella immediatamente qualsiasi segreto copiato negli appunti.",
        },
        {
          label: "Verrouiller le coffre-fort (Blocca cassaforte)",
          description: "Svuota gli appunti e blocca la cassaforte mantenendo lo sblocco rapido.",
        },
        {
          label: "Quitter LastPass Vault (Esci)",
          description: "Chiude completamente l'applicazione.",
        },
      ],
      trayQuickSearchTitle: "Suggerimento: usare la Ricerca rapida",
      trayQuickSearchDesc:
        "Digita parte del nome, spostati con ↑ / ↓ e premi Invio (↵) per copiare la password e nascondere la finestra (oppure Esc per chiudere). Se bloccata, puoi sbloccare direttamente con Touch ID.",
      trayCrossPlatformNote:
        "Disponibile su macOS (barra dei menu superiore), Windows (area di notifica in basso a destra) e Linux (AppIndicator / System Tray).",
    },
  };

  return docs[lang];
}

export function getHelpDoc(lang: AppLang, os: HostOs): HelpDoc {
  return getDocsForLang(lang, os);
}
