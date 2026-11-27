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
  VaultItemDetail,
  VaultItemSummary,
} from "./types";
import { LoginView } from "./components/LoginView";
import { ItemDetail } from "./components/ItemDetail";
import { ItemModal } from "./components/ItemModal";
import { GeneratorView } from "./components/GeneratorView";
import { SiteAvatar } from "./components/SiteAvatar";
import { AboutModal } from "./components/AboutModal";

const CLIPBOARD_CLEAR_SECS = 180;

function formatCountdown(totalSecs: number): string {
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  if (mins > 0) {
    return `${mins} min ${String(secs).padStart(2, "0")} s`;
  }
  return `${secs} s`;
}

export default function App() {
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
    const unlistenPromise = listen("clipboard-cleared", () => {
      setClipboardCountdown(0);
      setToast("Presse-papier effacé automatiquement");
    });
    return () => {
      void unlistenPromise.then((u) => u());
    };
  }, []);

  useEffect(() => {
    if (clipboardCountdown <= 0) return;
    const timer = setInterval(() => {
      setClipboardCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [clipboardCountdown]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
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

  const loadItems = useCallback(async (mode: "auto" | "now" | "no" = "auto") => {
    setLoadingList(true);
    setErrorBanner(null);
    try {
      const list = await api.listItems(mode);
      setItems(list);
    } catch (err) {
      setErrorBanner(formatApiError(err));
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const entries = await api.getGeneratorHistory();
      setPasswordHistory(entries);
    } catch (err) {
      setErrorBanner(formatApiError(err));
    }
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const st = await api.authStatus();
        setAuth(st);
        if (st.loggedIn) {
          await Promise.all([loadItems("auto"), loadHistory()]);
        }
      } catch (err) {
        setErrorBanner(formatApiError(err));
      } finally {
        setBooting(false);
      }
    }
    void init();
  }, [loadItems, loadHistory]);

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

  const selectItem = useCallback(async (id: string) => {
    setSelectedId(id);
    setSelectedDetail(null);
    setLoadingDetail(true);
    try {
      const detail = await api.getItem(id);
      setSelectedDetail(detail);
    } catch (err) {
      setErrorBanner(formatApiError(err));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  async function handleCopy(secret: string, label: string) {
    try {
      await api.copySecret(secret, CLIPBOARD_CLEAR_SECS);
      setClipboardCountdown(CLIPBOARD_CLEAR_SECS);
      setToast(`${label} copié`);
    } catch (err) {
      setErrorBanner(formatApiError(err));
    }
  }

  async function handleQuickCopyUsername(
    e: React.MouseEvent,
    item: VaultItemSummary,
  ) {
    e.stopPropagation();
    setOpenMenuItemId(null);
    if (!item.username) {
      setToast("Aucun identifiant pour cette entrée");
      return;
    }
    await handleCopy(item.username, "Identifiant");
  }

  async function handleQuickCopyPassword(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    setOpenMenuItemId(null);
    try {
      const detail = await api.getItem(id);
      if (!detail.password) {
        setToast("Aucun mot de passe pour cette entrée");
        return;
      }
      await handleCopy(detail.password, "Mot de passe");
    } catch (err) {
      setErrorBanner(formatApiError(err));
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
      setToast("Coffre synchronisé");
    } catch (err) {
      setErrorBanner(formatApiError(err));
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

  const recordGeneratedPassword = useCallback((gen: GeneratedPassword) => {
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
      .catch((err) => setErrorBanner(formatApiError(err)));
  }, []);

  const handleClearHistory = useCallback(() => {
    recordedPasswordsRef.current.clear();
    setPasswordHistory([]);
    void api
      .clearGeneratorHistory()
      .catch((err) => setErrorBanner(formatApiError(err)));
  }, []);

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
      setErrorBanner(formatApiError(err));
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
      setErrorBanner(formatApiError(err));
    }
  }

  async function handleDelete(item: VaultItemSummary) {
    try {
      await api.deleteItem(item.id);
      setSelectedId(null);
      setSelectedDetail(null);
      await loadItems("no");
      setToast(`« ${item.name} » supprimé`);
    } catch (err) {
      setErrorBanner(formatApiError(err));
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
      a[0].localeCompare(b[0], "fr"),
    );
  }, [items]);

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
      return a.name.localeCompare(b.name, "fr", { sensitivity: "base" });
    });
  }, [items, category, search, sortMode]);

  const selectedSummary = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId],
  );

  if (booting) {
    return (
      <div className="boot-screen">
        <div className="brand-badge">
          <Lock size={26} />
        </div>
        <p>Chargement de votre coffre LastPass...</p>
      </div>
    );
  }

  if (!auth?.loggedIn) {
    return (
      <LoginView
        initialStatus={auth}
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
      {/* Sidebar inspirée du tiroir LastPass Android */}
      <aside className="sidebar">
        <div className="sidebar-drag" data-tauri-drag-region>
          <div className="sidebar-brand">
            <button
              type="button"
              className="brand-dot brand-dot-btn"
              onClick={() => setAboutOpen(true)}
              title="À propos de LastPass Vault"
              aria-label="À propos de LastPass Vault"
            >
              <Shield size={16} />
            </button>
            <div>
              <strong>LastPass</strong>
              <span className="user-email truncate" title={auth.username ?? ""}>
                {auth.username}
              </span>
            </div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Coffre</div>
          <button
            className={`nav-item ${category.kind === "all" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "all" })}
          >
            <Layers size={16} />
            <span>Tous les éléments</span>
            <span className="nav-count">{items.length}</span>
          </button>

          <button
            className={`nav-item ${category.kind === "favorites" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "favorites" })}
          >
            <Star size={16} />
            <span>Favoris</span>
            <span className="nav-count">
              {items.filter((i) => i.favorite).length}
            </span>
          </button>

          <button
            className={`nav-item ${category.kind === "passwords" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "passwords" })}
          >
            <KeyRound size={16} />
            <span>Mots de passe</span>
            <span className="nav-count">
              {items.filter((i) => !i.isSecureNote).length}
            </span>
          </button>

          <button
            className={`nav-item ${category.kind === "notes" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "notes" })}
          >
            <FileText size={16} />
            <span>Notes sécurisées</span>
            <span className="nav-count">
              {items.filter((i) => i.isSecureNote).length}
            </span>
          </button>

          <button
            className={`nav-item ${category.kind === "recent" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "recent" })}
          >
            <Clock size={16} />
            <span>Récents</span>
          </button>

          <div className="nav-section-label">Outils</div>
          <button
            className={`nav-item ${category.kind === "generator" ? "active" : ""}`}
            onClick={() => setCategory({ kind: "generator" })}
          >
            <Sparkles size={16} />
            <span>Générateur</span>
          </button>

          {folders.length > 0 && (
            <>
              <div className="nav-section-label">Dossiers ({folders.length})</div>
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
            title="Synchroniser avec LastPass"
          >
            <RefreshCw size={15} className={syncing ? "spin" : ""} />
            <span>{syncing ? "Synchro..." : "Synchroniser"}</span>
          </button>

          <div className="footer-icon-row">
            <button
              type="button"
              className={`icon-btn ${showFavicons ? "icon-active" : ""}`}
              onClick={() => setShowFavicons((v) => !v)}
              title={
                showFavicons
                  ? "Icônes des sites activées (cliquer pour désactiver)"
                  : "Icônes des sites désactivées (cliquer pour activer)"
              }
            >
              <Globe size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              title={theme === "dark" ? "Mode clair" : "Mode sombre"}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {auth.providerKind === "nativeRust" && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => void handleLock()}
                title="Verrouiller (Touch ID conservé)"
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
                  ? "Déconnexion complète (efface le cache local et Touch ID)"
                  : "Verrouiller / Déconnexion"
              }
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <main className="main-area">
        {clipboardCountdown > 0 && (
          <div className="clipboard-bar">
            <span>
              Presse-papier actif — effacement automatique dans{" "}
              <strong>{formatCountdown(clipboardCountdown)}</strong>
            </span>
            <button
              type="button"
              className="btn-chip"
              onClick={() => {
                void api.clearClipboardNow();
                setClipboardCountdown(0);
              }}
            >
              Effacer maintenant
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
            {/* Middle list column */}
            <section className="list-column">
              <div className="list-toolbar" data-tauri-drag-region>
                <div className="search-box">
                  <Search size={15} />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Rechercher (⌘F)..."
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
                  aria-label="Trier par"
                >
                  <option value="name">Nom (A-Z)</option>
                  <option value="recent">Récents</option>
                  <option value="modified">Modifiés</option>
                </select>
              </div>

              <div className="items-scroll">
                {loadingList ? (
                  <div className="list-empty">Chargement du coffre...</div>
                ) : filteredItems.length === 0 ? (
                  <div className="list-empty">
                    <p>Aucun élément trouvé.</p>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setModalMode("create")}
                    >
                      <Plus size={15} /> Ajouter un élément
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
                              ? item.group || "Note sécurisée"
                              : item.username || item.url || item.group || "—"}
                          </div>
                        </div>

                        <div className="quick-actions">
                          {!item.isSecureNote && item.username && (
                            <button
                              type="button"
                              className="quick-copy-btn"
                              title={`Copier l'identifiant (${item.username})`}
                              onClick={(e) => void handleQuickCopyUsername(e, item)}
                            >
                              <User size={14} />
                            </button>
                          )}
                          {!item.isSecureNote && (
                            <button
                              type="button"
                              className="quick-copy-btn"
                              title="Copier le mot de passe"
                              onClick={(e) => void handleQuickCopyPassword(e, item.id)}
                            >
                              <KeyRound size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="quick-copy-btn"
                            title="Plus d'actions"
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
                                <span>Copier l'identifiant</span>
                              </button>
                            )}
                            {!item.isSecureNote && (
                              <button
                                type="button"
                                onClick={(e) => void handleQuickCopyPassword(e, item.id)}
                              >
                                <KeyRound size={14} />
                                <span>Copier le mot de passe</span>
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
                                  <span>Ouvrir le site</span>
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
                              <span>Modifier</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Floating Action Button style Android */}
              <button
                type="button"
                className="fab-add"
                onClick={() => setModalMode("create")}
                title="Nouvel élément (⌘N)"
              >
                <Plus size={22} />
              </button>
            </section>

            {/* Right detail column */}
            <section className="detail-column">
              <ItemDetail
                summary={selectedSummary}
                detail={selectedDetail}
                loading={loadingDetail}
                showFavicons={showFavicons}
                onCopy={handleCopy}
                onEdit={() => setModalMode("edit")}
                onDelete={(item) => void handleDelete(item)}
              />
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
            setToast(
              modalMode === "create"
                ? "Élément ajouté et synchronisé"
                : "Modifications enregistrées",
            );
          }}
        />
      )}

      {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
}
