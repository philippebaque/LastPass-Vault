import { useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import {
  ArrowUpCircle,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Fingerprint,
  HelpCircle,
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
  UpdateInfo,
} from "../types";
import { api, formatApiError } from "../api";
import { LanguageSelector, useI18n } from "../i18n";
import { AboutModal } from "./AboutModal";
import { HelpModal } from "./HelpModal";
import { UpdateModal } from "./UpdateModal";

interface LoginViewProps {
  initialStatus: AuthStatus | null;
  updateInfo: UpdateInfo | null;
  updateChecked: boolean;
  onSuccess: (auth: AuthStatus) => void;
}

export function LoginView({
  initialStatus,
  updateInfo,
  updateChecked,
  onSuccess,
}: LoginViewProps) {
  const { t } = useI18n();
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
  const [aboutOpen, setAboutOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [appVersion, setAppVersion] = useState(__APP_VERSION__);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pushCancelledRef = useRef(false);

  const activeKind = status?.providerKind ?? "nativeRust";

  useEffect(() => {
    void getVersion()
      .then((v) => {
        if (v) setAppVersion(v);
      })
      .catch(() => {});
  }, []);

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
      setError(formatApiError(err, t.unexpectedError));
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
      setError(formatApiError(err, t.unexpectedError));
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
      setError(formatApiError(err, t.unexpectedError));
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
        setError(formatApiError(err, t.unexpectedError));
      });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError(t.loginMissingFields);
      return;
    }
    if (otpPrompt && !otp.trim() && pushPending) {
      setError(t.loginNeedPushOrOtp);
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
      setError(formatApiError(err, t.unexpectedError));
    } finally {
      setLoading(false);
    }
  }

  const activeProviderDisplay =
    activeKind === "nativeRust" ? t.providerNativeFull : t.providerCliFull;
  const activeVersionDisplay =
    activeKind === "nativeRust" ? t.nativeVersionTag : status?.cliVersion;

  return (
    <div className="login-shell">
      <div className="login-drag" data-tauri-drag-region />
      <div className="login-card">
        <div className="login-lang-row">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setHelpOpen(true)}
            title={t.helpTitle}
            aria-label={t.helpTitle}
          >
            <HelpCircle size={17} />
          </button>
          <LanguageSelector />
        </div>

        <div className="login-brand">
          <button
            type="button"
            className="brand-badge brand-badge-btn"
            onClick={() => setAboutOpen(true)}
            title={t.aboutTitle}
            aria-label={t.aboutTitle}
          >
            <Lock size={28} strokeWidth={2.2} />
          </button>
          <h1>LastPass Vault</h1>
          <p className="login-subtitle">{t.loginSubtitle}</p>
        </div>

        {providers.length > 0 && (
          <div
            className="provider-switcher"
            role="tablist"
            aria-label={t.providerEngineAria}
          >
            {providers.map((p) => (
              <button
                key={p.kind}
                type="button"
                role="tab"
                aria-selected={p.kind === activeKind}
                disabled={!p.available || loading}
                className={`provider-tab ${p.kind === activeKind ? "active" : ""}`}
                onClick={() => void handleSelectProvider(p.kind)}
                title={
                  !p.available
                    ? t.providerLpassNotDetected
                    : p.kind === "nativeRust"
                      ? t.providerNativeFull
                      : t.providerCliFull
                }
              >
                {p.kind === "lpassCli" ? <Terminal size={14} /> : <Cpu size={14} />}
                <span>
                  {p.kind === "lpassCli"
                    ? t.providerCliLabel
                    : t.providerNativeLabel}
                </span>
                <em className="provider-badge">
                  {p.kind === "lpassCli"
                    ? t.providerCliBadge
                    : t.providerNativeBadge}
                </em>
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
              <span>{t.touchIdUnlock(quickUnlock.username)}</span>
            </button>
            <button
              type="button"
              className="touch-id-forget"
              disabled={loading}
              onClick={() => void handleForgetQuickUnlock()}
            >
              {t.touchIdForget}
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="login-form">
          <label className="field-group">
            <span>{t.emailLabel}</span>
            <input
              type="email"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t.emailPlaceholder}
              autoFocus
              disabled={loading}
            />
          </label>

          <label className="field-group">
            <span>{t.masterPasswordLabel}</span>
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
                aria-label={t.showHideAria}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>

          {otpPrompt && (
            <label className="field-group otp-box">
              <span className="otp-title">
                <KeyRound size={15} /> {t.twoFactorTitle}
              </span>
              {pushPending && (
                <div className="push-status-row">
                  <Loader2 size={14} className="spin" />
                  <span>{t.pushWaiting}</span>
                </div>
              )}
              <small className="otp-hint">{otpPrompt}</small>
              <input
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder={t.otpPlaceholder}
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
            <span>{t.trustDeviceLabel}</span>
          </label>

          {error && <div className="error-banner">{error}</div>}

          <button type="submit" className="btn-primary btn-full" disabled={loading}>
            {loading
              ? otpPrompt
                ? t.verifying2fa
                : t.unlockingVault
              : otpPrompt
                ? t.validate2faBtn
                : t.unlockVaultBtn}
          </button>
        </form>

        <div className="login-footer">
          <ShieldCheck size={14} />
          <span>
            {t.poweredBy} {activeProviderDisplay}
            {activeVersionDisplay ? ` · ${activeVersionDisplay}` : ""}
          </span>
        </div>

        <div className="login-version-row">
          <span>v{appVersion}</span>
          {updateChecked && (
            <>
              <span aria-hidden="true">·</span>
              {updateInfo?.hasUpdate ? (
                <button
                  type="button"
                  className="login-update-btn"
                  onClick={() => setUpdateModalOpen(true)}
                >
                  <ArrowUpCircle size={13} />
                  <span>{t.updateAvailableBadge}</span>
                </button>
              ) : (
                <span className="login-uptodate">
                  <CheckCircle2 size={13} />
                  <span>{t.upToDateLabel}</span>
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
      {updateModalOpen && updateInfo?.hasUpdate && (
        <UpdateModal
          info={updateInfo}
          onClose={() => setUpdateModalOpen(false)}
        />
      )}
    </div>
  );
}
