import { useEffect, useState } from "react";
import { Cpu, Eye, EyeOff, KeyRound, Lock, ShieldCheck, Terminal } from "lucide-react";
import type { AuthStatus, LoginOutcome, ProviderInfo, ProviderKind } from "../types";
import { api, formatApiError } from "../api";

interface LoginViewProps {
  initialStatus: AuthStatus | null;
  onSuccess: (auth: AuthStatus) => void;
}

export function LoginView({ initialStatus, onSuccess }: LoginViewProps) {
  const [status, setStatus] = useState<AuthStatus | null>(initialStatus);
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [username, setUsername] = useState(initialStatus?.username ?? "");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpPrompt, setOtpPrompt] = useState<string | null>(null);
  const [trustDevice, setTrustDevice] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api
      .listProviders()
      .then((list) => setProviders(list))
      .catch(() => {});
  }, []);

  async function handleSelectProvider(kind: ProviderKind) {
    setError(null);
    setOtpPrompt(null);
    try {
      const nextStatus = await api.selectProvider(kind);
      setStatus(nextStatus);
      setProviders((prev) =>
        prev.map((p) => ({ ...p, active: p.kind === kind })),
      );
      if (nextStatus.loggedIn) {
        onSuccess(nextStatus);
      }
    } catch (err) {
      setError(formatApiError(err));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Veuillez saisir votre e-mail et votre mot de passe maître.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const outcome: LoginOutcome = await api.login({
        username: username.trim(),
        password,
        otp: otpPrompt ? otp.trim() : null,
        trustDevice,
      });

      if (outcome.status === "requiresOtp") {
        setOtpPrompt(outcome.prompt);
      } else {
        setPassword("");
        setOtp("");
        onSuccess(outcome.auth);
      }
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

  const activeKind = status?.providerKind ?? "lpassCli";

  return (
    <div className="login-shell">
      <div className="login-drag" data-tauri-drag-region />
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-badge">
            <Lock size={28} strokeWidth={2.2} />
          </div>
          <h1>LastPass Vault</h1>
          <p className="login-subtitle">
            Ouvrez votre coffre-fort personnel sur macOS
          </p>
        </div>

        {providers.length > 0 && (
          <div className="provider-switcher" role="tablist" aria-label="Moteur LastPass">
            {providers.map((p) => (
              <button
                key={p.kind}
                type="button"
                role="tab"
                aria-selected={p.kind === activeKind}
                disabled={!p.available || loading}
                className={`provider-tab ${p.kind === activeKind ? "active" : ""}`}
                onClick={() => void handleSelectProvider(p.kind)}
                title={!p.available ? "lpass CLI non détecté sur ce Mac" : p.name}
              >
                {p.kind === "lpassCli" ? <Terminal size={14} /> : <Cpu size={14} />}
                <span>{p.kind === "lpassCli" ? "lpass CLI" : "Autonome Rust"}</span>
                <em className="provider-badge">{p.badge}</em>
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="login-form">
          <label className="field-group">
            <span>Adresse e-mail</span>
            <input
              type="email"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="vous@exemple.com"
              autoFocus
              disabled={loading}
            />
          </label>

          <label className="field-group">
            <span>Mot de passe maître</span>
            <div className="input-with-action">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                disabled={loading}
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Afficher ou masquer"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>

          {otpPrompt && (
            <label className="field-group otp-box">
              <span className="otp-title">
                <KeyRound size={15} /> Validation en deux étapes
              </span>
              <small className="otp-hint">{otpPrompt}</small>
              <input
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Code à 6 chiffres"
                autoFocus
                disabled={loading}
              />
            </label>
          )}

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={trustDevice}
              onChange={(e) => setTrustDevice(e.target.checked)}
              disabled={loading}
            />
            <span>Faire confiance à ce Mac pendant 30 jours</span>
          </label>

          {error && <div className="error-banner">{error}</div>}

          <button type="submit" className="btn-primary btn-full" disabled={loading}>
            {loading
              ? otpPrompt
                ? "Vérification 2FA..."
                : "Déverrouillage du coffre..."
              : otpPrompt
                ? "Valider le code 2FA"
                : "Déverrouiller le coffre"}
          </button>
        </form>

        <div className="login-footer">
          <ShieldCheck size={14} />
          <span>
            Propulsé par {status?.providerName ?? "LastPass CLI"}
            {status?.cliVersion ? ` · ${status.cliVersion}` : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
