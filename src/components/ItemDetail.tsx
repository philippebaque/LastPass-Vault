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
        <h3>Sélectionnez un élément</h3>
        <p>
          Cliquez sur un identifiant ou une note sécurisée pour afficher ses
          détails et copier vos secrets en un clic.
        </p>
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
      <div className="detail-header">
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
                <span className="badge badge-accent">Partagé : {detail.share}</span>
              )}
              <span className="badge">
                {isNote ? "Note sécurisée" : "Identifiant"}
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
            <span>Modifier</span>
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              className="btn-danger-ghost"
              onClick={() => setConfirmDelete(true)}
              title="Supprimer"
            >
              <Trash2 size={15} />
            </button>
          ) : (
            <button
              type="button"
              className="btn-danger"
              onClick={() => onDelete(summary)}
            >
              Confirmer ?
            </button>
          )}
        </div>
      </div>

      {loading && !detail ? (
        <div className="detail-loading">Déchiffrement de l'entrée...</div>
      ) : (
        <div className="detail-cards">
          {!isNote && (
            <>
              <div className="detail-field-card">
                <div className="field-meta">
                  <span className="field-label">Identifiant</span>
                  <div className="field-value mono">
                    {detail?.username || summary.username || (
                      <em className="muted">Non renseigné</em>
                    )}
                  </div>
                </div>
                {(detail?.username || summary.username) && (
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={() =>
                      onCopy(detail?.username || summary.username, "Identifiant")
                    }
                  >
                    <Copy size={14} /> Copier
                  </button>
                )}
              </div>

              <div className="detail-field-card">
                <div className="field-meta">
                  <span className="field-label">Mot de passe</span>
                  <div className="field-value mono">
                    {detail?.password ? (
                      showPassword ? (
                        detail.password
                      ) : (
                        "•".repeat(Math.min(detail.password.length, 18))
                      )
                    ) : (
                      <em className="muted">Vide</em>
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
                        title={showPassword ? "Masquer" : "Afficher"}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                      <button
                        type="button"
                        className="btn-chip btn-chip-primary"
                        onClick={() => onCopy(detail.password, "Mot de passe")}
                      >
                        <Copy size={14} /> Copier
                      </button>
                    </>
                  )}
                </div>
              </div>

              {displayUrl && displayUrl !== "http://" && (
                <div className="detail-field-card">
                  <div className="field-meta">
                    <span className="field-label">Site web</span>
                    <div className="field-value truncate">{displayUrl}</div>
                  </div>
                  <div className="field-btns">
                    <button
                      type="button"
                      className="btn-chip"
                      onClick={() => onCopy(displayUrl, "URL")}
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn-chip"
                      onClick={() => void handleOpenUrl()}
                    >
                      <ExternalLink size={14} /> Ouvrir
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {detail?.customFields && detail.customFields.length > 0 && (
            <div className="detail-section">
              <h4>Champs structurés</h4>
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
                    <Copy size={14} /> Copier
                  </button>
                </div>
              ))}
            </div>
          )}

          {detail?.note && (
            <div className="detail-field-card detail-note-card">
              <div className="field-meta">
                <div className="note-header-row">
                  <span className="field-label">Notes</span>
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={() => onCopy(detail.note, "Notes")}
                  >
                    <Copy size={14} /> Copier
                  </button>
                </div>
                <pre className="note-content">{detail.note}</pre>
              </div>
            </div>
          )}

          <div className="detail-timestamps">
            <span>ID : {summary.id}</span>
            <span>Modifié : {formatTimestamp(summary.lastModifiedGmt)}</span>
            <span>Utilisé : {formatTimestamp(summary.lastTouch)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function formatTimestamp(raw: string): string {
  if (!raw || raw === "0") return "Jamais";
  const num = Number(raw);
  if (Number.isFinite(num) && num > 100000) {
    return new Date(num * 1000).toLocaleString("fr-FR", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }
  return raw;
}
