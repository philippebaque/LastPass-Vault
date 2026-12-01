import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ArrowUpCircle, ExternalLink, X } from "lucide-react";
import { api } from "../api";
import { useI18n } from "../i18n";
import type { UpdateInfo } from "../types";

interface UpdateModalProps {
  info: UpdateInfo;
  onClose: () => void;
}

export function UpdateModal({ info, onClose }: UpdateModalProps) {
  const { t } = useI18n();
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !opening) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, opening]);

  async function handleConfirm() {
    setOpening(true);
    try {
      try {
        await openUrl(info.releaseUrl);
      } catch {
        window.open(info.releaseUrl, "_blank");
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
      await api.quitApp();
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={() => !opening && onClose()}>
      <div
        className="modal-card update-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t.updateAvailableTitle(info.latestVersion)}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="about-close-row">
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={opening}
            aria-label={t.closeAria}
          >
            <X size={18} />
          </button>
        </div>

        <div className="update-modal-hero">
          <div className="help-badge">
            <ArrowUpCircle size={22} />
          </div>
          <div>
            <h2>{t.updateAvailableTitle(info.latestVersion)}</h2>
            <p className="help-subtitle">
              {t.updateCurrentVersion(info.currentVersion)}
            </p>
          </div>
        </div>

        <div className="update-modal-link-box">
          <span className="update-modal-link-label">
            {t.updateModalGithubLabel}
          </span>
          <a
            href={info.releaseUrl}
            className="update-modal-url selectable"
            onClick={(e) => {
              e.preventDefault();
              void openUrl(info.releaseUrl).catch(() =>
                window.open(info.releaseUrl, "_blank"),
              );
            }}
          >
            <ExternalLink size={13} />
            <span>{info.releaseUrl}</span>
          </a>
        </div>

        <p className="update-modal-hint">{t.updateModalOpenAndQuitHint}</p>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={opening}
          >
            {t.cancelBtn}
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void handleConfirm()}
            disabled={opening}
          >
            {t.okBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
