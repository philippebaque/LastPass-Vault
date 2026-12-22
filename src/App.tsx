import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  Folder,
  Globe,
  HelpCircle,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Moon,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Star,
  Sun,
  User,
  X,
} from "lucide-react";
import { api, formatApiError } from "./api";
import type {
  AuthStatus,
  CategoryFilter,
  GeneratedPassword,
  PasswordHistoryEntry,
  SortMode,
  UpdateInfo,
  VaultItemDetail,
  VaultItemSummary,
} from "./types";
import { LoginView } from "./components/LoginView";
import { ItemDetail } from "./components/ItemDetail";
import { ItemModal } from "./components/ItemModal";
import { GeneratorView } from "./components/GeneratorView";
import { SiteAvatar } from "./components/SiteAvatar";
import { AboutModal } from "./components/AboutModal";
import { HelpModal } from "./components/HelpModal";
import { UpdateBanner } from "./components/UpdateBanner";
import { LanguageSelector, useI18n } from "./i18n";

const CLIPBOARD_CLEAR_SECS = 180;

function formatCountdown(totalSecs: number, minShort: string, secShort: string): string {
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  if (mins > 0) {
    return `${mins} ${minShort} ${String(secs).padStart(2, "0")} ${secShort}`;
  }
  return `${secs} ${secShort}`;
}

export default function App() {
  const { lang, t } = useI18n();
  const [auth, setAuth] = useState<AuthStatus | null>(null);
  const [booting, setBooting] = useState(true);
  const [items, setItems] = useState<VaultItemSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [category, setCategory] = useState<CategoryFilter>({ kind: "all" });
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("name");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<VaultItemDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateChecked, setUpdateChecked] = useState(false);
  const [ignoredUpdateVersion, setIgnoredUpdateVersion] = useState<string | null>(() => {
    try {
      return localStorage.getItem("lastpass_ignored_update");
    } catch {
      return null;
    }
  });
  const [openMenuItemId, setOpenMenuItemId] = useState<string | null>(null);
  const [passwordHistory, setPasswordHistory] = useState<PasswordHistoryEntry[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [clipboardCountdown, setClipboardCountdown] = useState<number>(0);

  const [theme, setTheme] = useState<"light" | "dark">(() =>
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  );
  const [showFavicons, setShowFavicons] = useState<boolean>(() => {
    const saved = localStorage.getItem("lastpass_show_favicons");
    return saved === null ? true : saved === "true";
  });

  useEffect(() => {
    localStorage.setItem("lastpass_show_favicons", String(showFavicons));
  }, [showFavicons]);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    void api
      .checkForUpdate()
      .then((info) => {
        if (info?.hasUpdate) {
          setUpdateInfo(info);
        }
      })
      .catch(() => {})
      .finally(() => setUpdateChecked(true));
  }, []);

  function handleDismissUpdate(version: string) {
    setIgnoredUpdateVersion(version);
    try {
      localStorage.setItem("lastpass_ignored_update", version);
    } catch {
      // ignore storage failure
    }
  }

  useEffect(() => {
    const unlistenPromise = listen("clipboard-cleared", () => {
      setClipboardCountdown(0);
      setToast(t.clipboardCleared);
    });
    return () => {
      void unlistenPromise.then((u) => u());
    };
  }, [t.clipboardCleared]);

  useEffect(() => {
    if (clipboardCountdown <= 0) return;
    const timer = setInterval(() => {
      setClipboardCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [clipboardCountdown]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!openMenuItemId) return;
    function closeMenu() {
      setOpenMenuItemId(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenMenuItemId(null);
    }
    window.addEventListener("click", closeMenu);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenuItemId]);

  const loadItems = useCallback(
    async (mode: "auto" | "now" | "no" = "auto") => {
      setLoadingList(true);
      setErrorBanner(null);
      try {
        const list = await api.listItems(mode);
        setItems(list);
      } catch (err) {
        setErrorBanner(formatApiError(err, t.unexpectedError));
      } finally {
        setLoadingList(false);
      }
    },
    [t.unexpectedError],
  );

  const loadHistory = useCallback(async () => {
    try {
      const entries = await api.getGeneratorHistory();
      setPasswordHistory(entries);
    } catch (err) {
      setErrorBanner(formatApiError(err, t.unexpectedError));
    }
  }, [t.unexpectedError]);

  useEffect(() => {
    async function init() {
      try {
        const st = await api.authStatus();
        setAuth(st);
        if (st.loggedIn) {
          await Promise.all([loadItems("auto"), loadHistory()]);
        }
      } catch (err) {
        setErrorBanner(formatApiError(err, t.unexpectedError));
      } finally {
        setBooting(false);
      }
    }
    void init();
  }, [loadItems, loadHistory, t.unexpectedError]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") {
        if (auth?.loggedIn) {
          e.preventDefault();
          setModalMode("create");
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [auth?.loggedIn]);

  const selectItem = useCallback(
    async (id: string) => {
      setSelectedId(id);
      setSelectedDetail(null);
      setLoadingDetail(true);
      try {
        const detail = await api.getItem(id);
        setSelectedDetail(detail);
      } catch (err) {
        setErrorBanner(formatApiError(err, t.unexpectedError));
      } finally {
        setLoadingDetail(false);
      }
    },
    [t.unexpectedError],
  );

  useEffect(() => {
    const unlistenNav = listen<string>("tray-navigate", (event) => {
      if (event.payload === "generator") {
        setCategory({ kind: "generator" });
      } else if (event.payload === "new-item") {
        setModalMode("create");
      }
    });
    const unlistenOpenItem = listen<string>("tray-open-item", (event) => {
      setCategory({ kind: "all" });
      setSearch("");
      if (event.payload) {
        void selectItem(event.payload);
      }
    });
    const unlistenPwdGen = listen("tray-password-generated", () => {
      setClipboardCountdown(CLIPBOARD_CLEAR_SECS);
      setToast(t.trayPasswordGenerated);
      void loadHistory();
    });
    const unlistenFavCopied = listen<string>("tray-favorite-copied", (event) => {
      setClipboardCountdown(CLIPBOARD_CLEAR_SECS);
      setToast(t.trayFavoriteCopied(event.payload));
    });
    const unlistenSynced = listen("tray-vault-synced", () => {
      void loadItems("no");
      setToast(t.vaultSyncedToast);
    });
    const unlistenLocked = listen("tray-vault-locked", () => {
      setAuth((prev) => (prev ? { ...prev, loggedIn: false } : null));
      setItems([]);
      setSelectedId(null);
      setSelectedDetail(null);
      setPasswordHistory([]);
      setClipboardCountdown(0);
    });
    return () => {
      void unlistenNav.then((u) => u());
      void unlistenOpenItem.then((u) => u());
      void unlistenPwdGen.then((u) => u());
      void unlistenFavCopied.then((u) => u());
      void unlistenSynced.then((u) => u());
      void unlistenLocked.then((u) => u());
    };
  }, [loadHistory, loadItems, selectItem, t]);

  async function handleCopy(secret: string, label: string) {
    try {
      await api.copySecret(secret, CLIPBOARD_CLEAR_SECS);
      setClipboardCountdown(CLIPBOARD_CLEAR_SECS);
      setToast(t.copiedToast(label));
    } catch (err) {
      setErrorBanner(formatApiError(err, t.unexpectedError));
    }
  }

  async function handleQuickCopyUsername(
    e: React.MouseEvent,
    item: VaultItemSummary,
  ) {
    e.stopPropagation();
    setOpenMenuItemId(null);
    if (!item.username) {
      setToast(t.noUsernameToast);
      return;
    }
    await handleCopy(item.username, t.usernameField);
  }

  async function handleQuickCopyPassword(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    setOpenMenuItemId(null);
    try {
      const detail = await api.getItem(id);
      if (!detail.password) {
        setToast(t.noPasswordToast);
        return;
      }
      await handleCopy(detail.password, t.passwordField);
    } catch (err) {
      setErrorBanner(formatApiError(err, t.unexpectedError));
    }
  }

  async function handleQuickOpenUrl(
    e: React.MouseEvent,
    rawUrl: string,
  ) {
    e.stopPropagation();
    setOpenMenuItemId(null);
    if (!rawUrl || rawUrl === "http://sn") return;
    const normalized =
      rawUrl.startsWith("http://") || rawUrl.startsWith("https://")
        ? rawUrl
        : `https://${rawUrl}`;
    try {
      await openUrl(normalized);
    } catch {
      window.open(normalized, "_blank");
    }
  }

  async function handleSync() {
    setSyncing(true);
    setErrorBanner(null);
    try {
      await api.syncVault();
      await loadItems("no");
      if (selectedId) {
        await selectItem(selectedId);
      }
      setToast(t.vaultSyncedToast);
    } catch (err) {
      setErrorBanner(formatApiError(err, t.unexpectedError));
    } finally {
      setSyncing(false);
    }
  }

  const recordedPasswordsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    recordedPasswordsRef.current = new Set(
      passwordHistory.map((entry) => entry.password),
    );
  }, [passwordHistory]);

  const recordGeneratedPassword = useCallback(
    (gen: GeneratedPassword) => {
      if (recordedPasswordsRef.current.has(gen.password)) {
        return;
      }
      recordedPasswordsRef.current.add(gen.password);
      const next: PasswordHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        password: gen.password,
        strengthLabel: gen.strengthLabel,
        strengthScore: gen.strengthScore,
        generatedAt: new Date().toISOString(),
      };
      setPasswordHistory((prev) => [next, ...prev].slice(0, 10));
      void api
        .pushGeneratorHistory(next)
        .then((persisted) => setPasswordHistory(persisted))
        .catch((err) => setErrorBanner(formatApiError(err, t.unexpectedError)));
    },
    [t.unexpectedError],
  );

  const handleClearHistory = useCallback(() => {
    recordedPasswordsRef.current.clear();
    setPasswordHistory([]);
    void api
      .clearGeneratorHistory()
      .catch((err) => setErrorBanner(formatApiError(err, t.unexpectedError)));
  }, [t.unexpectedError]);

  async function handleLock() {
    try {
      await api.lockVault();
      setAuth((prev) =>
        prev ? { ...prev, loggedIn: false } : null,
      );
      setItems([]);
      setSelectedId(null);
      setSelectedDetail(null);
      setPasswordHistory([]);
      setClipboardCountdown(0);
    } catch (err) {
      setErrorBanner(formatApiError(err, t.unexpectedError));
    }
  }

  async function handleLogout() {
    try {
      await api.logout();
      setAuth((prev) =>
        prev ? { ...prev, loggedIn: false } : null,
      );
      setItems([]);
      setSelectedId(null);
      setSelectedDetail(null);
      setPasswordHistory([]);
      setClipboardCountdown(0);
    } catch (err) {
      setErrorBanner(formatApiError(err, t.unexpectedError));
    }
  }

  async function handleDelete(item: VaultItemSummary) {
    try {
      await api.deleteItem(item.id);
      setSelectedId(null);
      setSelectedDetail(null);
      await loadItems("no");
      setToast(t.deletedToast(item.name));
    } catch (err) {
      setErrorBanner(formatApiError(err, t.unexpectedError));
    }
  }

  const folders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (item.group) {
        counts.set(item.group, (counts.get(item.group) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) =>
      a[0].localeCompare(b[0], lang),
    );
  }, [items, lang]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (category.kind === "favorites" && !item.favorite) return false;
      if (category.kind === "passwords" && item.isSecureNote) return false;
      if (category.kind === "notes" && !item.isSecureNote) return false;
      if (category.kind === "recent" && (!item.lastTouch || item.lastTouch === "0")) {
        return false;
      }
      if (category.kind === "folder" && item.group !== category.group) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.username.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortMode === "recent") {
        return Number(b.lastTouch || 0) - Number(a.lastTouch || 0);
      }
      if (sortMode === "modified") {
        return Number(b.lastModifiedGmt || 0) - Number(a.lastModifiedGmt || 0);
      }
      return a.name.localeCompare(b.name, lang, { sensitivity: "base" });
    });
  }, [items, category, search, sortMode, lang]);

  const selectedSummary = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId],
  );

  const visibleUpdateInfo =
    updateInfo &&
    updateInfo.hasUpdate &&
    ignoredUpdateVersion !== updateInfo.latestVersion
      ? updateInfo
      : null;

  if (booting) {
    return (
      <div className="boot-screen">
        <div className="brand-badge">
          <Lock size={26} />
        </div>
        <p>{t.bootLoading}</p>
      </div>
    );
  }

  if (!auth?.loggedIn) {
    return (
      <LoginView
        initialStatus={auth}
        updateInfo={updateInfo}
        updateChecked={updateChecked}
        onSuccess={async (nextAuth) => {
          setAuth(nextAuth);
          await Promise.all([loadItems("auto"), loadHistory()]);
        }}
      />
    );
  }

  const folderNames = folders.map(([name]) => name);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-drag" data-tauri-drag-region>
          <div className="sidebar-brand" data-tauri-drag-region>
            <button
              type="button"
              className="brand-dot brand-dot-btn"
              onClick={() => setAboutOpen(true)}
              title={t.aboutTitle}
              aria-label={t.aboutTitle}
            >
              <Shield size={16} />
            </button>
            <div data-tauri-drag-region>
              <strong data-tauri-drag-region>LastPass</strong>
              <span
                className="user-email truncate"
                title={auth.username ?? ""}
                data-tauri-drag-region
              >
                {auth.username}
              </span>
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">{t.navVault}</div>
          <button
            className={`nav-item ${category.kind === "all" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "all" })}
          >
            <Layers size={16} />
            <span>{t.navAllItems}</span>
            <span className="nav-count">{items.length}</span>
          </button>

          <button
            className={`nav-item ${category.kind === "favorites" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "favorites" })}
          >
            <Star size={16} />
            <span>{t.navFavorites}</span>
            <span className="nav-count">
              {items.filter((i) => i.favorite).length}
            </span>
          </button>

          <button
            className={`nav-item ${category.kind === "passwords" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "passwords" })}
          >
            <KeyRound size={16} />
            <span>{t.navPasswords}</span>
            <span className="nav-count">
              {items.filter((i) => !i.isSecureNote).length}
            </span>
          </button>

          <button
            className={`nav-item ${category.kind === "notes" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "notes" })}
          >
            <FileText size={16} />
            <span>{t.navNotes}</span>
            <span className="nav-count">
              {items.filter((i) => i.isSecureNote).length}
            </span>
          </button>

          <button
            className={`nav-item ${category.kind === "recent" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "recent" })}
          >
            <Clock size={16} />
            <span>{t.navRecent}</span>
          </button>

          <div className="nav-section-label">{t.navTools}</div>
          <button
            className={`nav-item ${category.kind === "generator" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "generator" })}
          >
            <Sparkles size={16} />
            <span>{t.navGenerator}</span>
          </button>

          {folders.length > 0 && (
            <>
              <div className="nav-section-label">{t.navFolders(folders.length)}</div>
              <div className="folder-list">
                {folders.map(([folderName, count]) => (
                  <button
                    key={folderName}
                    className={`nav-item ${
                      category.kind === "folder" && category.group === folderName
                        ? "active"
                        : ""
                    }`}
                    onClick={() => setCategory({ kind: "folder", group: folderName })}
                  >
                    <Folder size={15} />
                    <span className="truncate">{folderName}</span>
                    <span className="nav-count">{count}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="footer-btn"
            onClick={() => void handleSync()}
            disabled={syncing}
            title={t.syncTooltip}
          >
            <RefreshCw size={15} className={syncing ? "spin" : ""} />
            <span>{syncing ? t.syncingLabel : t.syncLabel}</span>
          </button>

          <div className="footer-icon-row">
            <LanguageSelector compact />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setHelpOpen(true)}
              title={t.helpTitle}
              aria-label={t.helpTitle}
            >
              <HelpCircle size={16} />
            </button>
            <button
              type="button"
              className={`icon-btn ${showFavicons ? "icon-active" : ""}`}
              onClick={() => setShowFavicons((v) => !v)}
              title={showFavicons ? t.faviconsOnTitle : t.faviconsOffTitle}
            >
              <Globe size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setTheme((th) => (th === "dark" ? "light" : "dark"))}
              title={theme === "dark" ? t.lightModeTitle : t.darkModeTitle}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {auth.providerKind === "nativeRust" && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => void handleLock()}
                title={t.lockTooltip}
              >
                <Lock size={16} />
              </button>
            )}
            <button
              type="button"
              className="icon-btn danger"
              onClick={() => void handleLogout()}
              title={
                auth.providerKind === "nativeRust"
                  ? t.fullLogoutTooltip
                  : t.cliLogoutTooltip
              }
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        {clipboardCountdown > 0 && (
          <div className="clipboard-bar">
            <span>
              {t.clipboardActivePrefix}{" "}
              <strong>
                {formatCountdown(clipboardCountdown, t.minShort, t.secShort)}
              </strong>
            </span>
            <button
              type="button"
              className="btn-chip"
              onClick={() => {
                void api.clearClipboardNow();
                setClipboardCountdown(0);
              }}
            >
              {t.clearNow}
            </button>
          </div>
        )}

        {errorBanner && (
          <div className="top-error-banner">
            <span>{errorBanner}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setErrorBanner(null)}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {category.kind === "generator" ? (
          <GeneratorView
            history={passwordHistory}
            onRecordHistory={recordGeneratedPassword}
            onClearHistory={handleClearHistory}
            onCopy={handleCopy}
          />
        ) : (
          <div className="split-pane">
            <section className="list-column">
              <div className="list-toolbar" data-tauri-drag-region>
                <div className="search-box">
                  <Search size={15} />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.searchPlaceholder}
                  />
                  {search && (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setSearch("")}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <select
                  className="sort-select"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label={t.sortAria}
                >
                  <option value="name">{t.sortName}</option>
                  <option value="recent">{t.sortRecent}</option>
                  <option value="modified">{t.sortModified}</option>
                </select>
              </div>

              <div className="items-scroll">
                {loadingList ? (
                  <div className="list-empty">{t.loadingVault}</div>
                ) : filteredItems.length === 0 ? (
                  <div className="list-empty">
                    <p>{t.noItemsFound}</p>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setModalMode("create")}
                    >
                      <Plus size={15} /> {t.addItemBtn}
                    </button>
                  </div>
                ) : (
                  filteredItems.map((item) => {
                    const isSelected = item.id === selectedId;
                    return (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        className={`vault-card ${isSelected ? "selected" : ""}`}
                        onClick={() => {
                          setOpenMenuItemId(null);
                          void selectItem(item.id);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setOpenMenuItemId(item.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void selectItem(item.id);
                        }}
                      >
                        <SiteAvatar
                          name={item.name}
                          url={item.url}
                          isSecureNote={item.isSecureNote}
                          size="sm"
                          showFavicon={showFavicons}
                        />

                        <div className="vault-card-body">
                          <div className="vault-card-top">
                            <span className="vault-card-title truncate">
                              {item.name}
                            </span>
                            {item.favorite && (
                              <Star
                                size={13}
                                className="star-filled"
                                fill="currentColor"
                              />
                            )}
                          </div>
                          <div className="vault-card-sub truncate">
                            {item.isSecureNote
                              ? item.group || t.secureNoteFallback
                              : item.username || item.url || item.group || "—"}
                          </div>
                        </div>

                        <div className="quick-actions">
                          {!item.isSecureNote && item.username && (
                            <button
                              type="button"
                              className="quick-copy-btn"
                              title={t.copyUsernameTitle(item.username)}
                              onClick={(e) => void handleQuickCopyUsername(e, item)}
                            >
                              <User size={14} />
                            </button>
                          )}
                          {!item.isSecureNote && (
                            <button
                              type="button"
                              className="quick-copy-btn"
                              title={t.copyPasswordLabel}
                              onClick={(e) => void handleQuickCopyPassword(e, item.id)}
                            >
                              <KeyRound size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="quick-copy-btn"
                            title={t.moreActionsTitle}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuItemId(
                                openMenuItemId === item.id ? null : item.id,
                              );
                            }}
                          >
                            <MoreVertical size={14} />
                          </button>
                        </div>

                        {openMenuItemId === item.id && (
                          <div
                            className="card-action-menu"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {!item.isSecureNote && item.username && (
                              <button
                                type="button"
                                onClick={(e) => void handleQuickCopyUsername(e, item)}
                              >
                                <User size={14} />
                                <span>{t.copyUsernameLabel}</span>
                              </button>
                            )}
                            {!item.isSecureNote && (
                              <button
                                type="button"
                                onClick={(e) => void handleQuickCopyPassword(e, item.id)}
                              >
                                <KeyRound size={14} />
                                <span>{t.copyPasswordLabel}</span>
                              </button>
                            )}
                            {!item.isSecureNote &&
                              item.url &&
                              item.url !== "http://" && (
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    void handleQuickOpenUrl(e, item.url)
                                  }
                                >
                                  <ExternalLink size={14} />
                                  <span>{t.openSiteLabel}</span>
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                setOpenMenuItemId(null);
                                await selectItem(item.id);
                                setModalMode("edit");
                              }}
                            >
                              <Edit3 size={14} />
                              <span>{t.editLabel}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                className="fab-add"
                onClick={() => setModalMode("create")}
                title={t.newItemTitle}
              >
                <Plus size={22} />
              </button>
            </section>

            <section className="detail-column">
              <div className="panel-drag-strip" data-tauri-drag-region />
              <div className="detail-scroll">
                <ItemDetail
                  summary={selectedSummary}
                  detail={selectedDetail}
                  loading={loadingDetail}
                  showFavicons={showFavicons}
                  onCopy={handleCopy}
                  onEdit={() => setModalMode("edit")}
                  onDelete={(item) => void handleDelete(item)}
                />
              </div>
            </section>
          </div>
        )}
      </main>

      {modalMode && (
        <ItemModal
          mode={modalMode}
          initialItem={modalMode === "edit" ? selectedDetail : null}
          existingGroups={folderNames}
          defaultGroup={
            category.kind === "folder" ? category.group : ""
          }
          onClose={() => setModalMode(null)}
          onSaved={async () => {
            await loadItems("no");
            if (modalMode === "edit" && selectedId) {
              await selectItem(selectedId);
            }
            setToast(modalMode === "create" ? t.addedToast : t.updatedToast);
          }}
        />
      )}

      {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}

      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}

      {visibleUpdateInfo && (
        <UpdateBanner
          info={visibleUpdateInfo}
          onDismiss={handleDismissUpdate}
        />
      )}

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
}
