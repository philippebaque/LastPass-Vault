import { useEffect, useRef, useState } from "react";
import {
  Cpu,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type {
  AuthStatus,
  LoginOutcome,
  ProviderInfo,
  ProviderKind,
  QuickUnlockStatus,
} from "../types";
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
  const [pushPending, setPushPending] = useState(false);
  const [quickUnlock, setQuickUnlock] = useState<QuickUnlockStatus>({
    available: false,
    username: null,
  });
  const [trustDevice, setTrustDevice] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pushCancelledRef = useRef(false);

  const activeKind = status?.providerKind ?? "nativeRust";

  useEffect(() => {
    void api
      .listProviders()
      .then((list) => setProviders(list))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeKind !== "nativeRust") {
      setQuickUnlock({ available: false, username: null });
      return;
    }
    void api
      .quickUnlockStatus()
      .then((qu) => {
        setQuickUnlock(qu);
        if (qu.username && !username) {
          setUsername(qu.username);
        }
      })
      .catch(() => setQuickUnlock({ available: false, username: null }));
  }, [activeKind]);

  useEffect(() => {
    return () => {
      pushCancelledRef.current = true;
      void api.cancelPushLogin().catch(() => {});
    };
  }, []);

  async function handleSelectProvider(kind: ProviderKind) {
    setError(null);
    setOtpPrompt(null);
    setPushPending(false);
    pushCancelledRef.current = true;
    void api.cancelPushLogin().catch(() => {});
    try {
      const nextStatus = await api.selectProvider(kind);
      setStatus(nextStatus);
      setProviders((prev) =>
        prev.map((p) => ({ ...p, active: p.kind === kind })),
      );
      if (nextStatus.username) {
        setUsername(nextStatus.username);
      }
      if (nextStatus.loggedIn) {
        onSuccess(nextStatus);
      }
    } catch (err) {
      setError(formatApiError(err));
    }
  }

  async function handleQuickUnlock() {
    setLoading(true);
    setError(null);
    try {
      const nextAuth = await api.quickUnlock();
      setPassword("");
      setOtp("");
      onSuccess(nextAuth);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleForgetQuickUnlock() {
    setError(null);
    try {
      await api.logout();
      setQuickUnlock({ available: false, username: null });
    } catch (err) {
      setError(formatApiError(err));
    }
  }

  function startPushPolling() {
    pushCancelledRef.current = false;
    setPushPending(true);
    void api
      .pollPushLogin()
      .then((authResult) => {
        if (pushCancelledRef.current) return;
        setPushPending(false);
        if (authResult) {
          setPassword("");
          setOtp("");
          setOtpPrompt(null);
          onSuccess(authResult);
        }
      })
      .catch((err) => {
        if (pushCancelledRef.current) return;
        setPushPending(false);
        setError(formatApiError(err));
      });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Veuillez saisir votre e-mail et votre mot de passe maître.");
      return;
    }
    if (otpPrompt && !otp.trim() && pushPending) {
      setError("Approuvez la notification Push sur votre appareil ou saisissez un code à 6 chiffres.");
      return;
    }

    pushCancelledRef.current = true;
    if (pushPending) {
      setPushPending(false);
      void api.cancelPushLogin().catch(() => {});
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
        setPushPending(false);
      } else if (outcome.status === "requiresPushOrOtp") {
        setOtpPrompt(outcome.prompt);
        startPushPolling();
      } else {
        setPassword("");
        setOtp("");
        setOtpPrompt(null);
        setPushPending(false);
        onSuccess(outcome.auth);
      }
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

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

        {activeKind === "nativeRust" && quickUnlock.available && (
          <div className="touch-id-box">
            <button
              type="button"
              className="btn-touchid"
              disabled={loading}
              onClick={() => void handleQuickUnlock()}
            >
              <Fingerprint size={18} />
              <span>
                Déverrouiller avec Touch ID
                {quickUnlock.username ? ` (${quickUnlock.username})` : ""}
              </span>
            </button>
            <button
              type="button"
              className="touch-id-forget"
              disabled={loading}
              onClick={() => void handleForgetQuickUnlock()}
            >
              Oublier ce Mac / Changer de compte
            </button>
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
              {pushPending && (
                <div className="push-status-row">
                  <Loader2 size={14} className="spin" />
                  <span>En attente d'approbation Push…</span>
                </div>
              )}
              <small className="otp-hint">{otpPrompt}</small>
              <input
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Code à 6 chiffres (utilisable immédiatement)"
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
