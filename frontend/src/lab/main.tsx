import React, { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../shared/theme.css";
import { api, ApiError, LabStatus } from "../shared/api";
import { fmtDateTime } from "../shared/format";
import { Icon, Providers, useI18n } from "../shared/ui";
import { ClusterMonitor } from "./ClusterMonitor";

const DEMO_AUTH_ENABLED = import.meta.env.VITE_DEMO_AUTH === "true";

const CATEGORIES: { key: string; label: string }[] = [
  { key: "phone", label: "Телефон" }, { key: "bag", label: "Сөмке" }, { key: "wallet", label: "Әмиян" },
  { key: "keys", label: "Кілт" }, { key: "umbrella", label: "Қолшатыр" }, { key: "glasses", label: "Көзілдірік" },
  { key: "clothes", label: "Киім" }, { key: "documents", label: "Құжат/карта" }, { key: "other", label: "Басқа" },
];
const STATUS_LABEL: Record<string, string> = {
  detected: "Анықталды", verified: "Тексерілді", stored: "Сақтауда", reserved: "Резервте",
  returned: "Берілді", disposed: "Жойылды", transferred: "Өткізілді",
};

const ROLE_LABEL: Record<string, string> = {
  owner: "Иесі",
  manager: "Менеджер",
  cashier: "Кассир",
  guard: "Күзетші",
};

type LabItem = {
  id: number; created_at: string; title: string; category: string; category_label: string;
  slot: string; contact: string; status: string; public_visible: boolean;
};

function NodeCard({ title, name, node, dot, hint, lag }: {
  title: string; name: string; node: LabStatus["write_node"]; dot: string; hint: string; lag?: number | null;
}) {
  const addr = node.addr && node.addr !== "local-file" ? `${node.addr}:${node.port}` : "localhost:5432";
  const role = node.role === "primary"
    ? "негізгі"
    : node.role?.startsWith("standby")
      ? "қосалқы (тек оқу)"
      : "—";
  return (
    <div className="lab-node">
      <span className="lab-dot" style={{ background: node.ok ? dot : "#F87171" }} />
      <div className="grow">
        <div style={{ fontWeight: 700, fontSize: 14 }}>{title}</div>
        <div className="tiny" style={{ color: "#475569" }}>
          {node.ok ? `${name} · ${addr} · ${role ?? "—"}` : "Серверге қосылу мүмкін болмады"}
        </div>
        <div className="tiny" style={{ color: "#475569" }}>{hint}</div>
      </div>
      {lag != null && (
        <span className="badge" style={{ background: "#EEF2FF", color: "#3730A3" }}>
          {lag.toFixed(1)} сек кідіріс
        </span>
      )}
    </div>
  );
}

function LabPage() {
  const { lang } = useI18n();
  const [status, setStatus] = useState<LabStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [items, setItems] = useState<LabItem[] | null>(null);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [me, setMe] = useState<{ full_name: string; role: string } | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: "", category: "phone", slot: "", contact: "" });

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await api.get<LabStatus>("/api/lab/status"));
      setStatusError(null);
    } catch (e) {
      setStatusError(e instanceof ApiError ? e.message : "Сервер күйін жүктеу мүмкін болмады.");
    }
  }, []);

  const loadItems = useCallback(async () => {
    try {
      const r = await api.get<{ items: LabItem[]; count: number }>("/api/lab/items");
      setItems(r.items);
      setItemsError(null);
      setNeedLogin(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setNeedLogin(true);
        setItems([]);
        setItemsError(null);
      } else {
        setItemsError(e instanceof ApiError ? e.message : "Заттар тізімін жүктеу мүмкін болмады.");
      }
    }
  }, []);

  const loadMe = useCallback(async () => {
    try { setMe((await api.get<{ user: { full_name: string; role: string } }>("/api/auth/me")).user); }
    catch { setMe(null); }
  }, []);

  useEffect(() => {
    void loadStatus(); void loadItems(); void loadMe();
    const id = window.setInterval(() => { void loadStatus(); }, 5000);
    return () => window.clearInterval(id);
  }, [loadStatus, loadItems, loadMe]);

  const demoLogin = async () => {
    setBusy(true);
    try {
      await api.post("/api/auth/demo-login?role=owner");
      await loadMe(); await loadItems();
      setMsg({ tone: "ok", text: "Кірдіңіз. Енді жазу мен оқуға рұқсат бар." });
    } catch (e) {
      setMsg({ tone: "danger", text: e instanceof ApiError ? e.message : "Демо нұсқасына кіру мүмкін болмады." });
    } finally { setBusy(false); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) {
      setMsg({ tone: "danger", text: "Заттың атауын енгізіңіз." });
      return;
    }
    setBusy(true);
    try {
      await api.post("/api/lab/items", form);
      setMsg({ tone: "ok", text: "Жазба негізгі серверге тіркелді (INSERT). Тізім қосалқы серверден қайта оқылды." });
      setForm({ title: "", category: form.category, slot: "", contact: "" });
      await loadItems(); await loadStatus();
    } catch (e) {
      setMsg({ tone: "danger", text: e instanceof ApiError ? e.message : "Затты тіркеу мүмкін болмады." });
    } finally { setBusy(false); }
  };

  const remove = async (id: number) => {
    if (!window.confirm(`${id} нөмірлі жазбаны негізгі серверден жоясыз ба?`)) return;
    setBusy(true);
    try {
      await api.del(`/api/lab/items/${id}`);
      setMsg({ tone: "ok", text: "Жазба негізгі серверден жойылды." });
      await loadItems(); await loadStatus();
    } catch (e) {
      setMsg({ tone: "danger", text: e instanceof ApiError ? e.message : "Затты жою мүмкін болмады." });
    } finally { setBusy(false); }
  };

  const mode = status?.mode ?? "";
  const streaming = mode === "streaming_replication";

  return (
    <div className="lab">
      <div className="lab-wrap">
        {/* header */}
        <div className="lab-head">
          <div className="grow" style={{ minWidth: 280 }}>
            <div className="row wrap" style={{ gap: 10 }}>
              <span className="lab-title">SmartEye платформасы</span>
              <span className="lab-chip">ЗЕРТХАНА 10 · ДЕРЕКТЕРДІ КӨШІРУ</span>
            </div>
            <p className="lab-sub" style={{ marginTop: 6 }}>
              Клиенттер ұмытып кеткен заттарды тіркеу және табу жүйесі
            </p>
            <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
              <span className="mono-pill" style={{ background: "rgba(255,255,255,.06)", borderColor: "rgba(255,255,255,.14)", color: "#C7D2FE" }}>
                {streaming ? "Деректерді ағынмен көшіру" : "Бір тораптық демо"}
              </span>
              <span className="mono-pill" style={{ background: "rgba(255,255,255,.06)", borderColor: "rgba(255,255,255,.14)", color: "#C7D2FE" }}>
                Кідіріс: {status?.lag_seconds != null ? `${status.lag_seconds.toFixed(2)} сек` : "—"}
              </span>
              <a className="mono-pill" href="/app/" style={{ background: "rgba(45,212,191,.14)", borderColor: "rgba(45,212,191,.35)", color: "#5EEAD4" }}>
                → Толық платформа
              </a>
            </div>
          </div>
          <div style={{ textAlign: "right", color: "#CBD5E1", fontSize: 13, lineHeight: 1.7 }}>
            <div>Топ: <strong style={{ color: "#F8FAFC" }}>ЖИТ-43</strong></div>
            <div>Жоба: <strong style={{ color: "#F8FAFC" }}>SmartEye дүкен мониторингі</strong></div>
            <div className="tiny" style={{ color: "#A9B4C6" }}>FastAPI · PostgreSQL 16 · Docker</div>
          </div>
        </div>

        {/* nodes */}
        <div className="row wrap" style={{ gap: 14 }}>
          <NodeCard title="Негізгі серверге жазу (INSERT/UPDATE/DELETE)" name="postgres_primary"
            node={status?.write_node ?? { ok: false, url: "" }} dot="#22C55E"
            hint="Порт 5432 · барлық өзгеріс осы серверге жазылады" />
          <NodeCard title="Қосалқы серверден оқу (SELECT)" name="postgres_standby"
            node={status?.read_node ?? { ok: false, url: "" }} dot="#3B82F6"
            hint="Жедел қосалқы сервер · тек оқу · порт 5433" lag={status?.lag_seconds} />
        </div>

        <ClusterMonitor />

        {mode === "single_node_demo" && (
          <div className="notice info" style={{ background: "#EAF2FF", color: "#1D4ED8" }}>
            <Icon name="db" size={16} />
            <span>Демо режимі: бір SQLite торабы. Docker-де <code className="mono">docker compose up</code> пәрмені PostgreSQL-дің негізгі және қосалқы екі торабын іске қосады — сонда бұл панель деректердің көшірілуін көрсетеді.</span>
          </div>
        )}
        {statusError && <div className="notice danger"><Icon name="alert" size={16} /><span>{statusError}</span></div>}
        {msg && (
          <div className={`notice ${msg.tone}`}>
            <Icon name={msg.tone === "ok" ? "check" : "alert"} size={16} />
            <span>{msg.text}</span>
          </div>
        )}

        {/* form */}
        <div className="lab-card" style={{ padding: 20 }}>
          <h2 style={{ fontSize: 17 }}>Табылған затты тіркеу (негізгі серверге жазу)</h2>
          {needLogin ? (
            <div className="col" style={{ gap: 12, marginTop: 14, alignItems: "flex-start" }}>
              <div className="notice warn" style={{ width: "100%" }}>
                <Icon name="shield" size={16} />
                <span>{DEMO_AUTH_ENABLED ? "Тізімді көру және өзгерту үшін жүйеге кіріңіз. Демо нұсқасында бір батырмамен кіруге болады." : "Тізімді көру және өзгерту үшін әкімші аккаунтымен жүйеге кіріңіз."}</span>
              </div>
              <div className="row wrap" style={{ gap: 8 }}>
                {DEMO_AUTH_ENABLED && <button className="btn btn-primary" disabled={busy} onClick={() => void demoLogin()}>
                  <Icon name="shield" size={16} /> Демо иесі ретінде кіру
                </button>}
                <a className="btn" href="/app/">Кіру бетіне өту</a>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} style={{ marginTop: 14 }}>
              <div className="grid k2" style={{ gap: 14 }}>
                <div className="field">
                  <label className="label" htmlFor="t">Заттың атауы <span className="req">*</span></label>
                  <input id="t" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Мысалы: Samsung Galaxy A52" />
                </div>
                <div className="field">
                  <label className="label" htmlFor="c">Санаты <span className="req">*</span></label>
                  <select id="c" className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="s">Табылған орны (камера бақылайтын аймақ) <span className="req">*</span></label>
                  <input id="s" className="input" value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}
                    placeholder="Мысалы: Касса #2 немесе Нан сөресі" />
                </div>
                <div className="field">
                  <label className="label" htmlFor="p">Байланыс дерегі (телефон немесе электрондық пошта) <span className="req">*</span></label>
                  <input id="p" className="input" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })}
                    placeholder="Мысалы: +7 777 000 11 22" />
                  <span className="hint">Толық нөмір сақталмайды — тек жасырылған нұсқасы мен HMAC хеші сақталады.</span>
                </div>
              </div>
              <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
                <button className="btn btn-primary btn-lg" disabled={busy} style={{ background: "#4F46E5", borderColor: "#4F46E5" }}>
                  {busy ? "Тіркелуде…" : "+ Тіркеу (негізгі серверге INSERT)"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* table */}
        <div className="lab-card" style={{ overflow: "hidden" }}>
          <div className="row" style={{ padding: "14px 18px", borderBottom: "1px solid #E5E9F0" }}>
            <strong style={{ fontSize: 15 }} className="grow">Тіркелген заттар тізімі (қосалқы серверден оқылды)</strong>
            <span className="badge muted" style={{ background: "#F1F5F9", color: "#475569" }}>Жалпы: {items?.length ?? 0} зат</span>
          </div>
          {itemsError && <div className="notice danger" style={{ margin: 14 }}><Icon name="alert" size={16} /><span>{itemsError}</span></div>}
          {items === null ? (
            <div style={{ padding: 20 }} className="col"><div className="skel" style={{ height: 40 }} /></div>
          ) : items.length === 0 ? (
            <div className="tbl-empty" style={{ color: "#64748B" }}>
              {needLogin ? (DEMO_AUTH_ENABLED ? "Жүйеге кіру қажет — жоғарыдағы «Демо иесі ретінде кіру» батырмасын басыңыз." : "Жүйеге кіру үшін әкімші аккаунтын пайдаланыңыз.") : "Әзірге тіркелген зат жоқ."}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>НӨМІРІ</th><th>УАҚЫТЫ</th><th>ЗАТ АТАУЫ</th><th>САНАТЫ</th>
                    <th>ОРНЫ</th><th>БАЙЛАНЫС</th><th>МӘРТЕБЕСІ</th><th>ӘРЕКЕТТЕР (НЕГІЗГІ)</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.id}>
                      <td className="mono tiny" style={{ color: "#64748B" }}>{i.id}</td>
                      <td className="small nowrap">{fmtDateTime(i.created_at, lang)}</td>
                      <td style={{ fontWeight: 600 }}>{i.title}</td>
                      <td className="small">{CATEGORIES.find((category) => category.key === i.category)?.label ?? "Басқа"}</td>
                      <td className="small"><span className="badge" style={{ background: "#F1F5F9", color: "#334155" }}>{i.slot || "—"}</span></td>
                      <td className="small mono">{i.contact || "—"}</td>
                      <td>
                        <span className="badge" style={{
                          background: i.status === "stored" ? "#DCFCE7" : i.status === "reserved" ? "#E0E7FF" : "#F1F5F9",
                          color: i.status === "stored" ? "#15803D" : i.status === "reserved" ? "#4338CA" : "#475569",
                        }}>{STATUS_LABEL[i.status] ?? "Белгісіз"}</span>
                      </td>
                      <td>
                        <button className="btn btn-sm" disabled={busy || needLogin}
                          style={{ background: "#10B981", borderColor: "#10B981", color: "#fff" }}
                          onClick={() => void remove(i.id)}>
                          Жою
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* sql trace */}
        <div className="lab-card" style={{ padding: 18 }}>
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
            <strong style={{ fontSize: 14 }}>Бұл бет деректерді қай серверге жібереді?</strong>
            <span className="tiny" style={{ color: "#475569" }}>
              {me ? `Жүйеге кірген: ${me.full_name} (${ROLE_LABEL[me.role] ?? "Қызметкер"})` : "Қонақ режимі"}
            </span>
          </div>
          <div className="grid k2" style={{ gap: 12 }}>
            <pre className="mono tiny" style={{ margin: 0, background: "#0B1220", color: "#A7F3D0", padding: 14, borderRadius: 10, overflowX: "auto" }}>
{`-- НЕГІЗГІ (5432, оқу және жазу)
INSERT INTO found_items (title, category, slot, ...)
VALUES ($1, $2, $3, ...);
DELETE FROM found_items WHERE id = $1;`}
            </pre>
            <pre className="mono tiny" style={{ margin: 0, background: "#0B1220", color: "#BFDBFE", padding: 14, borderRadius: 10, overflowX: "auto" }}>
{`-- ҚОСАЛҚЫ (5433, жедел күту / тек оқу)
SELECT * FROM found_items
 WHERE store_id = $1 ORDER BY id DESC;
-- INSERT әрекеті: 25006 қатесі, тек оқуға арналған транзакция`}
            </pre>
          </div>
          <p className="tiny" style={{ color: "#64748B", marginTop: 10 }}>
            Серверлік бөлік жазу және оқу үшін екі бөлек қосылым пайдаланады: <code className="mono">WRITE_DB_URL</code> және <code className="mono">READ_DB_URL</code>.
            Оқу қосалқы серверден орындалады, сондықтан тізімнің тақырыбында бұл көрсетілген.
            {status?.read_only_enforced != null && ` Тек оқуға рұқсат: ${status.read_only_enforced ? "қосулы" : "расталмады"}.`}
          </p>
        </div>

        <div className="row wrap" style={{ gap: 10, paddingBottom: 24 }}>
          <a className="btn" href="/app/"><Icon name="dashboard" size={16} /> Әкімші панелі</a>
          <a className="btn" href="/find/astana-1"><Icon name="external" size={16} /> Клиент порталы</a>
          <a className="btn" href="/"><Icon name="external" size={16} /> Басты бет</a>
          <span className="grow" />
          <span className="tiny" style={{ color: "#475569" }}>Соңғы тексеру: {status ? fmtDateTime(status.checked_at, lang) : "—"}</span>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Providers theme="light">
      <LabPage />
    </Providers>
  </React.StrictMode>
);
