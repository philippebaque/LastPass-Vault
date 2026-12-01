import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ArrowUpCircle, Check, Copy, ExternalLink, X } from "lucide-react";
import { api } from "../api";
import { HOST_OS, useI18n } from "../i18n";
import type { UpdateInfo } from "../types";

const BREW_UPGRADE_CMD =
  "brew upgrade --cask --no-quarantine philippebaque/tap/lastpass-vault";

interface UpdateBannerProps {
  info: UpdateInfo;
  onDismiss: (version: string) => void;
}

export function UpdateBanner({ info, onDismiss }: UpdateBannerProps) {
  const { t } = useI18n();
  const [brewCopied, setBrewCopied] = useState(false);

  async function handleOpenRelease() {
    try {
      await openUrl(info.releaseUrl);
    } catch {
      window.open(info.releaseUrl, "_blank");
    }
  }

  async function handleCopyBrew() {
    try {
      await api.copySecret(BREW_UPGRADE_CMD, 0);
      setBrewCopied(true);
      setTimeout(() => setBrewCopied(false), 2000);
    } catch {
      // ignore clipboard errors for non-secret brew command
    }
  }

  return (
    <aside className="update-banner" role="status" aria-live="polite">
      <div className="update-banner-head">
        <div className="update-banner-icon">
          <ArrowUpCircle size={18} />
        </div>
        <div className="update-banner-text">
          <strong>{t.updateAvailableTitle(info.latestVersion)}</strong>
          <span>{t.updateCurrentVersion(info.currentVersion)}</span>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onDismiss(info.latestVersion)}
          title={t.updateIgnoreBtn}
          aria-label={t.updateIgnoreBtn}
        >
          <X size={15} />
        </button>
      </div>

      <div className="update-banner-actions">
        <button
          type="button"
          className="btn-primary update-btn-sm"
          onClick={() => void handleOpenRelease()}
        >
          <ExternalLink size={13} />
          <span>{t.updateDownloadBtn}</span>
        </button>
        {HOST_OS === "macos" && (
          <button
            type="button"
            className="btn-secondary update-btn-sm"
            onClick={() => void handleCopyBrew()}
            title={BREW_UPGRADE_CMD}
          >
            {brewCopied ? <Check size={13} /> : <Copy size={13} />}
            <span>{brewCopied ? t.updateBrewCopied : t.updateCopyBrewBtn}</span>
          </button>
        )}
      </div>
    </aside>
  );
}
