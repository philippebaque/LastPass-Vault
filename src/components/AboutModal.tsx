import { useEffect, useMemo, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { AlertTriangle, Calendar, Code2, Heart, Mail, Shield, X } from "lucide-react";
import { LANGUAGE_OPTIONS, useI18n } from "../i18n";

interface AboutModalProps {
  onClose: () => void;
}

export function AboutModal({ onClose }: AboutModalProps) {
  const { lang, t } = useI18n();
  const [version, setVersion] = useState(__APP_VERSION__);

  const formattedBuildDate = useMemo(() => {
    const locale = LANGUAGE_OPTIONS.find((o) => o.code === lang)?.locale ?? "en-US";
    const parsed = new Date(__BUILD_TIMESTAMP__);
    if (Number.isNaN(parsed.getTime())) {
      return __BUILD_TIMESTAMP__;
    }
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "long",
      timeStyle: "short",
    }).format(parsed);
  }, [lang]);

  useEffect(() => {
    void getVersion()
      .then((v) => {
        if (v) setVersion(v);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card about-modal" onClick={(e) => e.stopPropagation()}>
        <div className="about-close-row">
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={t.closeAria}
          >
            <X size={18} />
          </button>
        </div>

        <div className="about-hero">
          <div className="brand-badge">
            <Shield size={28} strokeWidth={2.2} />
          </div>
          <h2>LastPass Vault</h2>
          <div className="about-version">{t.aboutVersion(version)}</div>
        </div>

        <div className="about-meta-card">
          <div className="about-meta-row">
            <Code2 size={15} />
            <div>
              <strong>Philippe BAQUÉ</strong>
              <span>{t.aboutRole}</span>
            </div>
          </div>
          <div className="about-meta-row">
            <Mail size={15} />
            <a href="mailto:philippe@baque.fr" className="about-mail selectable">
              philippe@baque.fr
            </a>
          </div>
          <div className="about-meta-row">
            <Calendar size={15} />
            <span>{t.aboutBuiltOn(formattedBuildDate)}</span>
          </div>
        </div>

        <div className="about-story">
          <p>
            <Heart size={15} className="about-heart" fill="currentColor" />{" "}
            {t.aboutStory}
          </p>
          <p className="about-independence">{t.aboutIndependent}</p>
        </div>

        <div className="about-disclaimer">
          <div className="about-disclaimer-title">
            <AlertTriangle size={15} />
            <span>{t.aboutDisclaimerTitle}</span>
          </div>
          <p>{t.aboutDisclaimerP1}</p>
          <p>{t.aboutDisclaimerP2}</p>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-primary" onClick={onClose}>
            {t.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
