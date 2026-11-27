import { useCallback, useEffect, useState } from "react";
import { Check, Clock, Copy, Eye, EyeOff, RefreshCw, Shield, Trash2 } from "lucide-react";
import type {
  GeneratedPassword,
  PasswordGenOptions,
  PasswordHistoryEntry,
} from "../types";
import { api, formatApiError } from "../api";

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
        setError(formatApiError(err));
      }
    },
    [onRecordHistory],
  );

  useEffect(() => {
    void regenerate(opts, false);
  }, [opts, regenerate]);

  // Enregistre le mot de passe en mémoire une fois les options stabilisées
  // (évite de remplir l'historique pendant un glissement de curseur).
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
    onCopy(result.password, "Mot de passe généré");
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleCopyHistory(entry: PasswordHistoryEntry) {
    onCopy(entry.password, "Mot de passe de l'historique");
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
      <div className="generator-header">
        <div>
          <h2>Générateur de mot de passe</h2>
          <p>Créez des mots de passe uniques et robustes localement.</p>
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
              title="Régénérer"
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
              <span>{copied ? "Copié" : "Copier"}</span>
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
              <Shield size={14} /> {result?.strengthLabel ?? "—"}
            </span>
            <span>{result ? `${result.entropyBits} bits d'entropie` : ""}</span>
          </div>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <div className="generator-controls">
          <div className="slider-row">
            <div className="slider-label">
              <span>Longueur</span>
              <strong>{opts.length} caractères</strong>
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
              <span>Majuscules (A-Z)</span>
              <input
                type="checkbox"
                checked={opts.uppercase}
                onChange={(e) => updateOpt("uppercase", e.target.checked)}
              />
            </label>
            <label className="switch-card">
              <span>Minuscules (a-z)</span>
              <input
                type="checkbox"
                checked={opts.lowercase}
                onChange={(e) => updateOpt("lowercase", e.target.checked)}
              />
            </label>
            <label className="switch-card">
              <span>Chiffres (0-9)</span>
              <input
                type="checkbox"
                checked={opts.digits}
                onChange={(e) => updateOpt("digits", e.target.checked)}
              />
            </label>
            <label className="switch-card">
              <span>Symboles (!@#$)</span>
              <input
                type="checkbox"
                checked={opts.symbols}
                onChange={(e) => updateOpt("symbols", e.target.checked)}
              />
            </label>
            <label className="switch-card switch-wide">
              <span>Éviter les caractères ambigus (0, O, l, 1, I)</span>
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
              <Clock size={15} /> Historique récent ({history.length}/10)
            </h3>
            <p>
              Conservé de façon chiffrée dans le Trousseau macOS pour ce compte.
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              className="btn-chip"
              onClick={onClearHistory}
            >
              <Trash2 size={13} /> Effacer
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="history-empty">
            Aucun mot de passe enregistré pour le moment.
          </div>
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
                      <span>{formatGeneratedAt(entry.generatedAt)}</span>
                      <span>·</span>
                      <span>
                        {entry.password.length} car. ({entry.strengthLabel})
                      </span>
                    </div>
                  </div>
                  <div className="history-row-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => toggleReveal(entry.id)}
                      title={revealed ? "Masquer" : "Afficher"}
                    >
                      {revealed ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <button
                      type="button"
                      className="btn-chip"
                      onClick={() => handleCopyHistory(entry)}
                    >
                      {isCopied ? <Check size={13} /> : <Copy size={13} />}
                      <span>{isCopied ? "Copié" : "Copier"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function formatGeneratedAt(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    dateStyle: "short",
    timeStyle: "medium",
  });
}
