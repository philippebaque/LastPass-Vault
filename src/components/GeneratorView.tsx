import { useCallback, useEffect, useState } from "react";
import { Check, Clock, Copy, Eye, EyeOff, RefreshCw, Shield, Trash2 } from "lucide-react";
import type {
  GeneratedPassword,
  PasswordGenOptions,
  PasswordHistoryEntry,
} from "../types";
import { api, formatApiError } from "../api";
import { useI18n } from "../i18n";

interface GeneratorViewProps {
  history: PasswordHistoryEntry[];
  onRecordHistory: (gen: GeneratedPassword) => void;
  onClearHistory: () => void;
  onCopy: (secret: string, label: string) => void;
}

export function GeneratorView({
  history,
  onRecordHistory,
  onClearHistory,
  onCopy,
}: GeneratorViewProps) {
  const { t, locale } = useI18n();
  const [opts, setOpts] = useState<PasswordGenOptions>({
    length: 20,
    uppercase: true,
    lowercase: true,
    digits: true,
    symbols: true,
    avoidAmbiguous: true,
  });
  const [result, setResult] = useState<GeneratedPassword | null>(null);
  const [copied, setCopied] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedHistoryId, setCopiedHistoryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const regenerate = useCallback(
    async (nextOpts: PasswordGenOptions, recordImmediately: boolean) => {
      try {
        setError(null);
        const gen = await api.generatePassword(nextOpts);
        setResult(gen);
        setCopied(false);
        if (recordImmediately) {
          onRecordHistory(gen);
        }
      } catch (err) {
        setError(formatApiError(err, t.unexpectedError));
      }
    },
    [onRecordHistory, t.unexpectedError],
  );

  useEffect(() => {
    void regenerate(opts, false);
  }, [opts, regenerate]);

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => {
      onRecordHistory(result);
    }, 550);
    return () => clearTimeout(timer);
  }, [result, onRecordHistory]);

  function handleCopy() {
    if (!result) return;
    onRecordHistory(result);
    onCopy(result.password, t.genCopiedPasswordLabel);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleCopyHistory(entry: PasswordHistoryEntry) {
    onCopy(entry.password, t.genCopiedHistoryLabel);
    setCopiedHistoryId(entry.id);
    setTimeout(() => {
      setCopiedHistoryId((cur) => (cur === entry.id ? null : cur));
    }, 1800);
  }

  function toggleReveal(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function updateOpt<K extends keyof PasswordGenOptions>(
    key: K,
    value: PasswordGenOptions[K],
  ) {
    setOpts((prev) => ({ ...prev, [key]: value }));
  }

  function strengthText(score: number | undefined, fallback?: string): string {
    if (score === undefined || score < 0 || score > 4) {
      return fallback ?? "—";
    }
    return t.strengthLabels[score] ?? fallback ?? "—";
  }

  const strengthColor =
    (result?.strengthScore ?? 0) >= 4
      ? "var(--success)"
      : (result?.strengthScore ?? 0) === 3
        ? "#2ea043"
        : (result?.strengthScore ?? 0) === 2
          ? "var(--warning)"
          : "var(--accent)";

  return (
    <div className="generator-page">
      <div className="panel-drag-strip" data-tauri-drag-region />
      <div className="generator-scroll">
        <div className="generator-header" data-tauri-drag-region>
          <div>
            <h2>{t.genTitle}</h2>
            <p>{t.genSubtitle}</p>
          </div>
        </div>

      <div className="generator-card">
        <div className="generated-display">
          <div className="generated-tokens" aria-live="polite">
            {(result?.password ?? "").split("").map((ch, idx) => {
              const cls = /\d/.test(ch)
                ? "tok-digit"
                : /[A-Za-z]/.test(ch)
                  ? "tok-letter"
                  : "tok-symbol";
              return (
                <span key={idx} className={cls}>
                  {ch}
                </span>
              );
            })}
          </div>
          <div className="generated-actions">
            <button
              type="button"
              className="icon-btn-circle"
              onClick={() => void regenerate(opts, true)}
              title={t.regenerateTitle}
            >
              <RefreshCw size={18} />
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={handleCopy}
              disabled={!result}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              <span>{copied ? t.copiedBtn : t.copyBtn}</span>
            </button>
          </div>
        </div>

        <div className="strength-meter">
          <div className="strength-track">
            <div
              className="strength-fill"
              style={{
                width: `${((result?.strengthScore ?? 0) / 4) * 100}%`,
                backgroundColor: strengthColor,
              }}
            />
          </div>
          <div className="strength-meta">
            <span style={{ color: strengthColor }}>
              <Shield size={14} /> {strengthText(result?.strengthScore, result?.strengthLabel)}
            </span>
            <span>{result ? t.entropyBits(result.entropyBits) : ""}</span>
          </div>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <div className="generator-controls">
          <div className="slider-row">
            <div className="slider-label">
              <span>{t.lengthLabel}</span>
              <strong>{t.charsCount(opts.length)}</strong>
            </div>
            <input
              type="range"
              min={8}
              max={64}
              value={opts.length}
              onChange={(e) => updateOpt("length", Number(e.target.value))}
            />
          </div>

          <div className="toggle-grid">
            <label className="switch-card">
              <span>{t.uppercaseOpt}</span>
              <input
                type="checkbox"
                checked={opts.uppercase}
                onChange={(e) => updateOpt("uppercase", e.target.checked)}
              />
            </label>
            <label className="switch-card">
              <span>{t.lowercaseOpt}</span>
              <input
                type="checkbox"
                checked={opts.lowercase}
                onChange={(e) => updateOpt("lowercase", e.target.checked)}
              />
            </label>
            <label className="switch-card">
              <span>{t.digitsOpt}</span>
              <input
                type="checkbox"
                checked={opts.digits}
                onChange={(e) => updateOpt("digits", e.target.checked)}
              />
            </label>
            <label className="switch-card">
              <span>{t.symbolsOpt}</span>
              <input
                type="checkbox"
                checked={opts.symbols}
                onChange={(e) => updateOpt("symbols", e.target.checked)}
              />
            </label>
            <label className="switch-card switch-wide">
              <span>{t.avoidAmbiguousOpt}</span>
              <input
                type="checkbox"
                checked={opts.avoidAmbiguous}
                onChange={(e) => updateOpt("avoidAmbiguous", e.target.checked)}
              />
            </label>
          </div>
        </div>
      </div>

      <section className="history-card">
        <div className="history-header">
          <div>
            <h3>
              <Clock size={15} /> {t.recentHistoryTitle(history.length)}
            </h3>
            <p>{t.historySubtitle}</p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              className="btn-chip"
              onClick={onClearHistory}
            >
              <Trash2 size={13} /> {t.clearBtn}
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="history-empty">{t.historyEmpty}</div>
        ) : (
          <div className="history-list">
            {history.map((entry) => {
              const revealed = Boolean(revealedIds[entry.id]);
              const isCopied = copiedHistoryId === entry.id;
              return (
                <div key={entry.id} className="history-row">
                  <div className="history-row-main">
                    <div className="history-password mono">
                      {revealed
                        ? entry.password
                        : "•".repeat(Math.min(entry.password.length, 20))}
                    </div>
                    <div className="history-meta">
                      <span>{formatGeneratedAt(entry.generatedAt, locale)}</span>
                      <span>·</span>
                      <span>
                        {entry.password.length} {t.charsShort} (
                        {strengthText(entry.strengthScore, entry.strengthLabel)})
                      </span>
                    </div>
                  </div>
                  <div className="history-row-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => toggleReveal(entry.id)}
                      title={revealed ? t.hideLabel : t.showLabel}
                    >
                      {revealed ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <button
                      type="button"
                      className="btn-chip"
                      onClick={() => handleCopyHistory(entry)}
                    >
                      {isCopied ? <Check size={13} /> : <Copy size={13} />}
                      <span>{isCopied ? t.copiedBtn : t.copyBtn}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>
    </div>
  );
}

function formatGeneratedAt(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(locale, {
    dateStyle: "short",
    timeStyle: "medium",
  });
}
