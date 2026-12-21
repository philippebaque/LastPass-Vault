import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Folder,
  Globe,
  Star,
  Trash2,
} from "lucide-react";
import type { VaultItemDetail, VaultItemSummary } from "../types";
import { SiteAvatar } from "./SiteAvatar";
import { useI18n } from "../i18n";

interface ItemDetailProps {
  summary: VaultItemSummary | null;
  detail: VaultItemDetail | null;
  loading: boolean;
  showFavicons: boolean;
  onCopy: (secret: string, label: string) => void;
  onEdit: () => void;
  onDelete: (item: VaultItemSummary) => void;
}

export function ItemDetail({
  summary,
  detail,
  loading,
  showFavicons,
  onCopy,
  onEdit,
  onDelete,
}: ItemDetailProps) {
  const { t, locale } = useI18n();
  const [showPassword, setShowPassword] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setShowPassword(false);
    setConfirmDelete(false);
  }, [summary?.id]);

  if (!summary) {
    return (
      <div className="detail-empty">
        <div className="detail-empty-icon">
          <Globe size={34} strokeWidth={1.5} />
        </div>
        <h3>{t.selectItemTitle}</h3>
        <p>{t.selectItemBody}</p>
      </div>
    );
  }

  const displayName = detail?.name || summary.name;
  const displayGroup = detail?.group || summary.group;
  const displayUrl = detail?.url || summary.url;
  const isNote = detail?.isSecureNote ?? summary.isSecureNote;

  async function handleOpenUrl() {
    if (!displayUrl || displayUrl === "http://sn") return;
    const normalized =
      displayUrl.startsWith("http://") || displayUrl.startsWith("https://")
        ? displayUrl
        : `https://${displayUrl}`;
    try {
      await openUrl(normalized);
    } catch {
      window.open(normalized, "_blank");
    }
  }

  return (
    <div className="detail-panel">
      <div className="detail-header" data-tauri-drag-region>
        <div className="detail-title-row">
          <SiteAvatar
            name={displayName}
            url={displayUrl}
            isSecureNote={isNote}
            size="lg"
            showFavicon={showFavicons}
          />
          <div className="detail-title-meta">
            <div className="detail-name-wrap">
              <h2>{displayName}</h2>
              {summary.favorite && (
                <Star size={16} className="star-filled" fill="currentColor" />
              )}
            </div>
            <div className="detail-badges">
              {displayGroup && (
                <span className="badge">
                  <Folder size={12} /> {displayGroup}
                </span>
              )}
              {detail?.share && (
                <span className="badge badge-accent">{t.sharedBadge(detail.share)}</span>
              )}
              <span className="badge">
                {isNote ? t.secureNoteBadge : t.loginBadge}
              </span>
            </div>
          </div>
        </div>

        <div className="detail-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={onEdit}
            disabled={loading || !detail}
          >
            <Edit3 size={15} />
            <span>{t.editLabel}</span>
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              className="btn-danger-ghost"
              onClick={() => setConfirmDelete(true)}
              title={t.deleteTitle}
            >
              <Trash2 size={15} />
            </button>
          ) : (
            <button
              type="button"
              className="btn-danger"
              onClick={() => onDelete(summary)}
            >
              {t.confirmDeleteBtn}
            </button>
          )}
        </div>
      </div>

      {loading && !detail ? (
        <div className="detail-loading">{t.decryptingItem}</div>
      ) : (
        <div className="detail-cards">
          {!isNote && (
            <>
              <div className="detail-field-card">
                <div className="field-meta">
                  <span className="field-label">{t.usernameField}</span>
                  <div className="field-value mono">
                    {detail?.username || summary.username || (
                      <em className="muted">{t.notProvided}</em>
                    )}
                  </div>
                </div>
                {(detail?.username || summary.username) && (
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={() =>
                      onCopy(detail?.username || summary.username, t.usernameField)
                    }
                  >
                    <Copy size={14} /> {t.copyBtn}
                  </button>
                )}
              </div>

              <div className="detail-field-card">
                <div className="field-meta">
                  <span className="field-label">{t.passwordField}</span>
                  <div className="field-value mono">
                    {detail?.password ? (
                      showPassword ? (
                        detail.password
                      ) : (
                        "•".repeat(Math.min(detail.password.length, 18))
                      )
                    ) : (
                      <em className="muted">{t.emptyValue}</em>
                    )}
                  </div>
                </div>
                <div className="field-btns">
                  {detail?.password && (
                    <>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => setShowPassword((v) => !v)}
                        title={showPassword ? t.hideLabel : t.showLabel}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                      <button
                        type="button"
                        className="btn-chip btn-chip-primary"
                        onClick={() => onCopy(detail.password, t.passwordField)}
                      >
                        <Copy size={14} /> {t.copyBtn}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {displayUrl && displayUrl !== "http://" && (
                <div className="detail-field-card">
                  <div className="field-meta">
                    <span className="field-label">{t.websiteField}</span>
                    <div className="field-value truncate">{displayUrl}</div>
                  </div>
                  <div className="field-btns">
                    <button
                      type="button"
                      className="btn-chip"
                      onClick={() => onCopy(displayUrl, t.urlLabel)}
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn-chip"
                      onClick={() => void handleOpenUrl()}
                    >
                      <ExternalLink size={14} /> {t.openBtn}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {detail?.customFields && detail.customFields.length > 0 && (
            <div className="detail-section">
              <h4>{t.structuredFieldsTitle}</h4>
              {detail.customFields.map((field, i) => (
                <div className="detail-field-card" key={`${field.name}-${i}`}>
                  <div className="field-meta">
                    <span className="field-label">{field.name}</span>
                    <div className="field-value mono">{field.value}</div>
                  </div>
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={() => onCopy(field.value, field.name)}
                  >
                    <Copy size={14} /> {t.copyBtn}
                  </button>
                </div>
              ))}
            </div>
          )}

          {detail?.note && (
            <div className="detail-field-card detail-note-card">
              <div className="field-meta">
                <div className="note-header-row">
                  <span className="field-label">{t.notesField}</span>
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={() => onCopy(detail.note, t.notesField)}
                  >
                    <Copy size={14} /> {t.copyBtn}
                  </button>
                </div>
                <pre className="note-content">{detail.note}</pre>
              </div>
            </div>
          )}

          <div className="detail-timestamps">
            <span>
              {t.idPrefix} : {summary.id}
            </span>
            <span>
              {t.modifiedPrefix} :{" "}
              {formatTimestamp(summary.lastModifiedGmt, locale, t.neverUsed)}
            </span>
            <span>
              {t.usedPrefix} :{" "}
              {formatTimestamp(summary.lastTouch, locale, t.neverUsed)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function formatTimestamp(raw: string, locale: string, neverLabel: string): string {
  if (!raw || raw === "0") return neverLabel;
  const num = Number(raw);
  if (Number.isFinite(num) && num > 100000) {
    return new Date(num * 1000).toLocaleString(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }
  return raw;
}
