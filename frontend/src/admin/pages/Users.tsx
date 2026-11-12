import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../../shared/api";
import { fmtRelative } from "../../shared/format";
import { Badge, Card, Icon, Modal, Skeleton, useI18n, useToast } from "../../shared/ui";
import { useAuth } from "../main";

type U = {
  id: number; email: string; full_name: string; role: string; role_label: string; active: boolean;
  sessions: number; false_alarm_share: number | null; last_login_at: string | null;
};

export default function Users() {
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<U[] | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: "", full_name: "", password: "", role: "cashier" });
  const [busy, setBusy] = useState(false);
  const isOwner = me?.user.role === "owner";

  const load = useCallback(async () => {
    const r = await api.get<{ items: U[] }>("/api/users");
    setRows(r.items);
  }, []);

  useEffect(() => { void load().catch((e) => toast.push({ text: String(e), tone: "danger" })); }, [load, toast]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast.push({ text: ok, tone: "ok" }); await load(); }
    catch (e) { toast.push({ text: (e as ApiError).message, tone: "danger" }); }
  };

  const create = async () => {
    setBusy(true);
    try {
      await api.post("/api/users", form);
      toast.push({ text: "Қызметкер қосылды", tone: "ok" });
      setOpen(false);
      setForm({ email: "", full_name: "", password: "", role: "cashier" });
      await load();
    } catch (e) {
      toast.push({ text: (e as ApiError).message, tone: "danger" });
    } finally { setBusy(false); }
  };

  if (!rows) return <div className="col" style={{ gap: 12 }}><Skeleton h={28} w={220} /><Skeleton h={240} /></div>;

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <div className="grow">
          <h1>{t("u.title")}</h1>
          <div className="small muted">{t("u.sub")}</div>
        </div>
        {isOwner && <button className="btn btn-primary" onClick={() => setOpen(true)}><Icon name="plus" size={16} /> {t("u.add")}</button>}
      </div>

      <Card pad={false}>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("c.id")}</th><th>Аты</th><th>Электрондық пошта</th><th>{t("c.role")}</th>
                <th>{t("u.sessions")}</th><th>{t("u.falseShare")}</th><th>{t("c.status")}</th><th>{t("c.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td className="mono tiny faint">#{u.id}</td>
                  <td style={{ fontWeight: 600 }}>{u.full_name}</td>
                  <td className="small muted">{u.email}</td>
                  <td>
                    {isOwner ? (
                      <select className="select" style={{ minHeight: 32, padding: "4px 8px", width: 130 }} value={u.role}
                        onChange={(e) => void act(() => api.post(`/api/users/${u.id}/role`, { role: e.target.value }), "Рөл өзгертілді")}>
                        {["owner", "manager", "cashier", "guard"].map((r) => <option key={r} value={r}>{t(`u.${r}`)}</option>)}
                      </select>
                    ) : <Badge tone="muted">{u.role_label}</Badge>}
                  </td>
                  <td className="num">{u.sessions}</td>
                  <td>{u.false_alarm_share != null ? (
                    <Badge tone={u.false_alarm_share >= 0.6 ? "danger" : "muted"}>{Math.round(u.false_alarm_share * 100)}%</Badge>
                  ) : <span className="faint">—</span>}</td>
                  <td>{u.active ? <Badge tone="ok" dot>{t("c.active")}</Badge> : <Badge tone="muted">{t("c.disabled")}</Badge>}</td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn btn-sm btn-ghost" onClick={() => void act(() => api.post(`/api/users/${u.id}/revoke-sessions`), "Сессиялар жойылды")}>
                        {t("u.revoke")}
                      </button>
                      {isOwner && u.active && u.id !== me?.user.id && (
                        <button className="btn btn-sm btn-ghost" style={{ color: "var(--danger)" }}
                          onClick={() => void act(() => api.post(`/api/users/${u.id}/deactivate`), "Өшірілді")}>
                          {t("u.deactivate")}
                        </button>
                      )}
                    </div>
                    {u.last_login_at && <div className="tiny faint">{fmtRelative(u.last_login_at, lang)}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {open && (
        <Modal title={t("u.add")} onClose={() => setOpen(false)}
          footer={<>
            <button className="btn" onClick={() => setOpen(false)}>{t("c.cancel")}</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => void create()}>{t("c.save")}</button>
          </>}>
          <div className="field">
            <label className="label">Аты-жөні</label>
            <input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Айгүл Серікқызы" />
          </div>
          <div className="field">
            <label className="label">{t("c.email")}</label>
            <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@smarteye.kz" />
          </div>
          <div className="grid k2" style={{ gap: 12 }}>
            <div className="field">
              <label className="label">{t("c.password")}</label>
              <input className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Кемінде 8 таңба" />
            </div>
            <div className="field">
              <label className="label">{t("c.role")}</label>
              <select className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {["manager", "cashier", "guard"].map((r) => <option key={r} value={r}>{t(`u.${r}`)}</option>)}
              </select>
            </div>
          </div>
          <div className="notice muted tiny"><Icon name="shield" size={15} /><span>Ие/менеджер үшін TOTP қосылады, кассирге — SMS OTP немесе құрылғыға байланған PIN.</span></div>
        </Modal>
      )}
    </div>
  );
}
