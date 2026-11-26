import { useState } from "react";
import { api, ApiError } from "../../shared/api";
import { Icon, useI18n, useTheme } from "../../shared/ui";

const DEMO = [
  { role: "owner", email: "owner@smarteye.kz", password: "Owner123!" },
  { role: "manager", email: "manager@smarteye.kz", password: "Manager123!" },
  { role: "cashier", email: "cashier@smarteye.kz", password: "Cashier123!" },
  { role: "guard", email: "guard@smarteye.kz", password: "Guard123!" },
];
const DEMO_AUTH_ENABLED = import.meta.env.VITE_DEMO_AUTH === "true";

export default function Login({ onSuccess }: { onSuccess: () => void }) {
  const { t } = useI18n();
  const { theme, toggle } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [needTotp, setNeedTotp] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api.post("/api/auth/login", { email, password, totp: totp || undefined });
      onSuccess();
    } catch (e) {
      const ae = e as ApiError;
      const code = typeof ae.detail === "string" ? ae.detail : "";
      if (code === "totp_required") { setNeedTotp(true); setErr(t("login.totpRequired")); }
      else setErr(t("login.failed"));
    } finally {
      setBusy(false);
    }
  };

  const demoLogin = async (role: string) => {
    setBusy(true);
    setErr(null);
    try {
      await api.post(`/api/auth/demo-login?role=${role}`);
      onSuccess();
    } catch {
      setErr(t("login.failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="center" style={{ minHeight: "100vh", padding: 20, background: "var(--bg)" }}>
      <div className="card" style={{ width: "min(430px, 100%)", padding: 26 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="brand-mark" style={{ padding: 0 }}>
            <div className="brand-logo"><Icon name="shield" size={19} /></div>
            <div>
              <div className="brand-name">SmartEye</div>
              <div className="brand-sub">app.smarteye.kz</div>
            </div>
          </div>
          <div className="row" style={{ gap: 2 }}>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle} aria-label="theme">
              <Icon name={theme === "dark" ? "sun" : "moon"} size={16} />
            </button>
          </div>
        </div>

        <h1 style={{ marginTop: 22 }}>{t("login.title")}</h1>
        <p className="muted small" style={{ marginTop: 6 }}>{t("login.sub")}</p>

        <form className="col" style={{ marginTop: 20, gap: 14 }} onSubmit={submit}>
          <div className="field">
            <label className="label" htmlFor="email">{t("c.email")}</label>
            <input id="email" className="input" type="email" autoComplete="username" value={email}
              onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="pw">{t("c.password")}</label>
            <input id="pw" className="input" type="password" autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {needTotp && (
            <div className="field">
              <label className="label" htmlFor="totp">{t("login.totp")}</label>
              <input id="totp" className="input mono" inputMode="numeric" value={totp}
                onChange={(e) => setTotp(e.target.value)} placeholder="000000" />
            </div>
          )}
          {err && <div className="notice danger"><Icon name="alert" size={16} /><span>{err}</span></div>}
          <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? t("c.loading") : t("c.login")}
          </button>
        </form>

        <>
          <div className="hr" style={{ margin: "20px 0 14px" }} />
          <div className="tiny faint" id="demo-login-note" style={{ marginBottom: 8 }}>
            {DEMO_AUTH_ENABLED ? t("login.demo") : "Төрт демо-рөл тек жергілікті Lab 12 режимінде кіреді; Quick Tunnel режимінде қауіпсіздік үшін өшірілген."}
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            {DEMO.map((d) => (
              <button key={d.role} className="btn btn-sm" disabled={busy || !DEMO_AUTH_ENABLED} aria-describedby="demo-login-note" onClick={() => DEMO_AUTH_ENABLED && void demoLogin(d.role)}>
                {t(`u.${d.role}`)}
              </button>
            ))}
          </div>
          {DEMO_AUTH_ENABLED && <p className="tiny faint" style={{ marginTop: 14 }}>Демо аккаунттар тек жергілікті тест үшін.</p>}
        </>
      </div>
    </div>
  );
}
