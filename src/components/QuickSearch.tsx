import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Check,
  ExternalLink,
  Fingerprint,
  KeyRound,
  Lock,
  Search,
  User,
  X,
} from "lucide-react";
import { api, formatApiError } from "../api";
import { useI18n } from "../i18n";
import type { QuickUnlockStatus, VaultItemSummary } from "../types";
import { SiteAvatar } from "./SiteAvatar";

const CLIPBOARD_CLEAR_SECS = 180;

export function QuickSearch() {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<VaultItemSummary[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [quickUnlock, setQuickUnlock] = useState<QuickUnlockStatus>({
    available: false,
    username: null,
  });
  const [unlocking, setUnlocking] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const showFavicons = useMemo(() => {
    const saved = localStorage.getItem("lastpass_show_favicons");
    return saved === null ? true : saved === "true";
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.setAttribute(
        "data-theme",
        media.matches ? "dark" : "light",
      );
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  const refreshState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const st = await api.authStatus();
      setLoggedIn(st.loggedIn);
      if (st.loggedIn) {
        const list = await api.listItems("no");
        setItems(list);
      } else {
        setItems([]);
        const qu = await api.quickUnlockStatus();
        setQuickUnlock(qu);
      }
    } catch (err) {
      setError(formatApiError(err, t.unexpectedError));
    } finally {
      setLoading(false);
    }
  }, [t.unexpectedError]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  useEffect(() => {
    const unlistenOpened = listen("quick-search-opened", () => {
      setQuery("");
      setActiveIndex(0);
      setFeedback(null);
      setError(null);
      void refreshState();
      setTimeout(() => inputRef.current?.focus(), 20);
    });
    const unlistenSynced = listen("tray-vault-synced", () => {
      void refreshState();
    });
    const unlistenLocked = listen("tray-vault-locked", () => {
      setLoggedIn(false);
      setItems([]);
      void refreshState();
    });
    return () => {
      void unlistenOpened.then((u) => u());
      void unlistenSynced.then((u) => u());
      void unlistenLocked.then((u) => u());
    };
  }, [refreshState]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...items].sort((a, b) =>
      a.name.localeCompare(b.name, lang, { sensitivity: "base" }),
    );
    if (!q) {
      return sorted.slice(0, 40);
    }
    const matched = sorted.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.username.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q),
    );
    matched.sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.name.localeCompare(b.name, lang, { sensitivity: "base" });
    });
    return matched.slice(0, 40);
  }, [items, query, lang]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.children[activeIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const showToastThenClose = useCallback((msg: string, closeAfterMs = 650) => {
    setFeedback(msg);
    setTimeout(() => {
      setFeedback(null);
      void api.hideQuickSearch();
    }, closeAfterMs);
  }, []);

  const handleCopyPassword = useCallback(
    async (item: VaultItemSummary) => {
      try {
        setError(null);
        const detail = await api.getItem(item.id);
        if (!detail.password) {
          setError(t.noPasswordToast);
          return;
        }
        await api.copySecret(detail.password, CLIPBOARD_CLEAR_SECS);
        showToastThenClose(t.copiedToast(t.passwordField));
      } catch (err) {
        setError(formatApiError(err, t.unexpectedError));
      }
    },
    [showToastThenClose, t],
  );

  const handleCopyUsername = useCallback(
    async (item: VaultItemSummary) => {
      if (!item.username) {
        setError(t.noUsernameToast);
        return;
      }
      try {
        setError(null);
        await api.copySecret(item.username, CLIPBOARD_CLEAR_SECS);
        showToastThenClose(t.copiedToast(t.usernameField));
      } catch (err) {
        setError(formatApiError(err, t.unexpectedError));
      }
    },
    [showToastThenClose, t],
  );

  const handleTouchIdUnlock = useCallback(async () => {
    setUnlocking(true);
    setError(null);
    try {
      const st = await api.quickUnlock();
      if (st.loggedIn) {
        setLoggedIn(true);
        const list = await api.listItems("auto");
        setItems(list);
        setTimeout(() => inputRef.current?.focus(), 20);
      }
    } catch (err) {
      setError(formatApiError(err, t.unexpectedError));
    } finally {
      setUnlocking(false);
    }
  }, [t.unexpectedError]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        void api.hideQuickSearch();
        return;
      }
      if (!loggedIn || filtered.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const item = filtered[activeIndex];
        if (item) {
          void handleCopyPassword(item);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, filtered, handleCopyPassword, loggedIn]);

  return (
    <div className="quick-search-shell">
      <div className="quick-search-header" data-tauri-drag-region>
        <Search size={18} className="quick-search-icon" />
        <input
          ref={inputRef}
          type="text"
          className="quick-search-input"
          placeholder={t.quickSearchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={!loggedIn}
          autoFocus
        />
        {query && (
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label={t.clearBtn}
          >
            <X size={14} />
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          onClick={() => void api.hideQuickSearch()}
          aria-label={t.closeBtn}
        >
          <X size={16} />
        </button>
      </div>

      {error && (
        <div className="quick-search-banner quick-search-error">{error}</div>
      )}
      {feedback && (
        <div className="quick-search-banner quick-search-success">
          <Check size={14} />
          <span>{feedback}</span>
        </div>
      )}

      <div className="quick-search-body">
        {!loggedIn ? (
          <div className="quick-search-locked">
            <div className="brand-badge">
              <Lock size={22} />
            </div>
            <p>{t.quickSearchLocked}</p>
            <div className="quick-search-locked-actions">
              {quickUnlock.available && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={unlocking}
                  onClick={() => void handleTouchIdUnlock()}
                >
                  <Fingerprint size={16} />
                  <span>{t.quickSearchTouchId(quickUnlock.username)}</span>
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void api.openItemInMain()}
              >
                <ExternalLink size={15} />
                <span>{t.quickSearchOpenVault}</span>
              </button>
            </div>
          </div>
        ) : loading && items.length === 0 ? (
          <div className="quick-search-empty">{t.loadingVault}</div>
        ) : filtered.length === 0 ? (
          <div className="quick-search-empty">{t.quickSearchEmpty}</div>
        ) : (
          <div ref={listRef} className="quick-search-list">
            {filtered.map((item, idx) => (
              <div
                key={item.id}
                className={`quick-search-row ${idx === activeIndex ? "active" : ""}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => void handleCopyPassword(item)}
              >
                <SiteAvatar
                  name={item.name}
                  url={item.url}
                  isSecureNote={item.isSecureNote}
                  size="sm"
                  showFavicon={showFavicons}
                />
                <div className="quick-search-meta">
                  <div className="quick-search-name truncate">{item.name}</div>
                  <div className="quick-search-sub truncate">
                    {item.username || item.url || item.group || "—"}
                  </div>
                </div>
                <div
                  className="quick-search-actions"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!item.isSecureNote && (
                    <button
                      type="button"
                      className="icon-btn"
                      title={t.quickSearchCopyPassword}
                      onClick={() => void handleCopyPassword(item)}
                    >
                      <KeyRound size={15} />
                    </button>
                  )}
                  {item.username && (
                    <button
                      type="button"
                      className="icon-btn"
                      title={t.quickSearchCopyUser}
                      onClick={() => void handleCopyUsername(item)}
                    >
                      <User size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.quickSearchOpenItem}
                    onClick={() => void api.openItemInMain(item.id)}
                  >
                    <ExternalLink size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="quick-search-footer">
        <span>{t.quickSearchHint}</span>
      </div>
    </div>
  );
}
