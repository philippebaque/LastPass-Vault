import { useEffect, useState } from "react";
import {
  BookOpen,
  Command,
  HelpCircle,
  Info,
  KeyRound,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import { HOST_OS, LanguageSelector, useI18n } from "../i18n";
import { getHelpDoc } from "../helpDocs";

type HelpTab = "overview" | "actions" | "tray";

interface HelpModalProps {
  onClose: () => void;
  initialTab?: HelpTab;
}

export function HelpModal({ onClose, initialTab = "overview" }: HelpModalProps) {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<HelpTab>(initialTab);
  const doc = getHelpDoc(lang, HOST_OS);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card help-modal"
        role="dialog"
        aria-modal="true"
        aria-label={doc.modalTitle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="help-header">
          <div className="help-title-group">
            <div className="help-badge">
              <HelpCircle size={20} />
            </div>
            <div>
              <h2>{doc.modalTitle}</h2>
              <p className="help-subtitle">{doc.modalSubtitle}</p>
            </div>
          </div>

          <div className="help-header-controls">
            <LanguageSelector compact />
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label={t.closeAria}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="help-tabs" role="tablist" aria-label={doc.modalTitle}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "overview"}
            className={`help-tab ${tab === "overview" ? "active" : ""}`}
            onClick={() => setTab("overview")}
          >
            <ShieldCheck size={14} />
            <span>{doc.tabOverview}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "actions"}
            className={`help-tab ${tab === "actions" ? "active" : ""}`}
            onClick={() => setTab("actions")}
          >
            <BookOpen size={14} />
            <span>{doc.tabActions}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "tray"}
            className={`help-tab ${tab === "tray" ? "active" : ""}`}
            onClick={() => setTab("tray")}
          >
            <Menu size={14} />
            <span>{doc.tabTray}</span>
          </button>
        </div>

        <div className="help-body">
          {tab === "overview" && (
            <div className="help-section">
              <p className="help-intro">{doc.overviewIntro}</p>

              <div className="help-grid">
                {doc.features.map((feat) => (
                  <div key={feat.title} className="help-card">
                    <h3>{feat.title}</h3>
                    <p>{feat.description}</p>
                  </div>
                ))}
              </div>

              <div className="help-shortcuts-box">
                <div className="help-section-heading">
                  <Command size={14} />
                  <span>{doc.shortcutsTitle}</span>
                </div>
                <div className="help-shortcuts-list">
                  {doc.shortcuts.map((sc) => (
                    <div key={sc.keys + sc.label} className="help-shortcut-row">
                      <kbd className="help-kbd">{sc.keys}</kbd>
                      <span>{sc.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "actions" && (
            <div className="help-section">
              <p className="help-intro">{doc.actionsIntro}</p>
              <div className="help-actions-list">
                {doc.actions.map((act) => (
                  <div key={act.title} className="help-action-card">
                    <div className="help-action-top">
                      <h3>{act.title}</h3>
                      {act.shortcut && <kbd className="help-kbd">{act.shortcut}</kbd>}
                    </div>
                    <p className="help-action-summary">{act.summary}</p>
                    <p className="help-action-note">{act.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "tray" && (
            <div className="help-section">
              <p className="help-intro">{doc.trayIntro}</p>

              <div className="help-callout">
                <div className="help-section-heading">
                  <Info size={14} />
                  <span>{doc.trayCloseBehaviorTitle}</span>
                </div>
                <p>{doc.trayCloseBehavior}</p>
              </div>

              <div className="help-section-heading help-mt">
                <KeyRound size={14} />
                <span>{doc.trayEntriesTitle}</span>
              </div>

              <div className="help-menu-list">
                {doc.trayEntries.map((entry) => (
                  <div key={entry.label} className="help-menu-row">
                    <strong className="help-menu-label">{entry.label}</strong>
                    <span className="help-menu-desc">{entry.description}</span>
                  </div>
                ))}
              </div>

              <div className="help-callout help-callout-accent">
                <div className="help-section-heading">
                  <Info size={14} />
                  <span>{doc.trayQuickSearchTitle}</span>
                </div>
                <p>{doc.trayQuickSearchDesc}</p>
                <small className="help-os-note">{doc.trayCrossPlatformNote}</small>
              </div>
            </div>
          )}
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
