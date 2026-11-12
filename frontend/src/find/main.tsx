import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import "../shared/theme.css";
import { api, ApiError, StoreInfo } from "../shared/api";
import { fmtDateTime, isoDaysAgo, todayLocalISO } from "../shared/format";
import { CatIcon, Icon, Providers, useI18n } from "../shared/ui";

type PublicStore = {
  store: StoreInfo;
  today: { category: string; label: string; count: number }[];
  today_total: number; stored_total: number;
  available_items: { category: string; category_label: string; found_date: string; held: boolean }[];
  categories: { key: string; label: string }[];
  notice: string;
};

const CAT_LABEL: Record<string, string> = {
  phone: "Телефон", bag: "Сөмке", wallet: "Әмиян", keys: "Кілт", umbrella: "Қолшатыр",
  glasses: "Көзілдірік", clothes: "Киім", other: "Басқа",
};

function formatPublicDate(value: string, lang: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  return new Intl.DateTimeFormat(lang === "ru" ? "ru-KZ" : "kk-KZ", {
    day: "numeric", month: "short",
  }).format(new Date(Number(year), Number(month) - 1, Number(day)));
}

function PortalShell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="portal">
      <header className="portal-head">
        <div className="row" style={{ maxWidth: 620, margin: "0 auto" }}>
          <div className="row grow" style={{ gap: 10 }}>
            <div className="brand-logo" style={{ width: 30, height: 30, borderRadius: 9 }}>
              <Icon name="shield" size={16} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>SmartEye</div>
              <div className="tiny faint">find.smarteye.kz</div>
            </div>
          </div>
        </div>
      </header>
      <main className="portal-wrap">{children}</main>
      <footer className="center tiny faint" style={{ padding: "0 18px 28px" }}>
        <div className="col center" style={{ gap: 4 }}>
          <span>SmartEye · {t("p.foot1")}</span>
          <span>{t("p.foot2")}</span>
        </div>
      </footer>
    </div>
  );
}

function StorePage() {
  const { storeSlug = "astana-1" } = useParams();
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [data, setData] = useState<PublicStore | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const saved = localStorage.getItem("se_case_token");

  useEffect(() => {
    void api.get<PublicStore>(`/api/public/stores/${storeSlug}`)
      .then(setData).catch(() => setErr("Дүкен табылмады"));
  }, [storeSlug]);

  if (err) return <div className="portal-card"><div className="notice danger">{err}</div></div>;
  if (!data) return <div className="portal-card"><div className="skel" style={{ height: 160 }} /></div>;

  return (
    <>
      <div className="portal-card">
        <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
          <div className="brand-logo" style={{ width: 44, height: 44, borderRadius: 13 }}><Icon name="items" size={21} /></div>
          <div className="grow">
            <h1 style={{ fontSize: 21 }}>{data.store.name}</h1>
            <div className="small muted">{data.store.address}</div>
            <div className="tiny faint" style={{ marginTop: 2 }}>
              {data.store.open_hour}:00 – {data.store.close_hour}:00 · {data.store.phone}
            </div>
          </div>
        </div>

        <div className="hr" style={{ margin: "18px 0" }} />

        <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
          <span className="small muted">{t("p.foundToday")}</span>
          <span className="badge brand">{data.stored_total} {t("p.stored")}</span>
        </div>
        {data.today.length === 0 ? (
          <p className="small muted" style={{ marginTop: 8 }}>{t("p.empty")}</p>
        ) : (
          <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
            {data.today.map((c) => (
              <span key={c.category} className="badge muted row" style={{ fontSize: 13, gap: 6 }}>
                <CatIcon category={c.category} size={15} /> {c.count} · {c.label}
              </span>
            ))}
          </div>
        )}

        <div className="notice info small" style={{ marginTop: 16 }}>
          <Icon name="shield" size={17} />
          <span>{data.notice}</span>
        </div>

        <button className="btn btn-primary btn-lg btn-block" style={{ marginTop: 18 }} onClick={() => nav(`/${storeSlug}/claim`)}>
          {t("p.start")} <Icon name="chevron" size={17} />
        </button>
        {saved && (
          <Link className="btn btn-ghost btn-block" style={{ marginTop: 8 }} to={`/t/${saved}`}>
            {t("p.status")} →
          </Link>
        )}
      </div>

      <div className="portal-card">
        <h2 style={{ fontSize: 17 }}>{t("p.available")}</h2>
        <p className="small muted" style={{ marginTop: 6 }}>{t("p.availableHint")}</p>
        {data.available_items.length === 0 ? (
          <p className="small muted" style={{ marginTop: 12 }}>{t("p.noPublished")}</p>
        ) : (
          <div className="col" style={{ gap: 8, marginTop: 12 }}>
            {data.available_items.map((item, index) => (
              <div className="row wrap" key={`${item.category}-${item.found_date}-${index}`}
                style={{ justifyContent: "space-between", gap: 8, padding: "10px 0", borderTop: "1px solid var(--border)" }}>
                <span className="row small" style={{ gap: 8 }}>
                  <CatIcon category={item.category} size={17} />
                  <span>{item.category_label}</span>
                  <span className="tiny faint">{t("p.foundDate")}: {formatPublicDate(item.found_date, lang)}</span>
                </span>
                <button className="btn btn-sm" onClick={() => nav(`/${storeSlug}/claim`)}>
                  {t("p.startClaim")}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="portal-card">
        <div className="row" style={{ gap: 12 }}>
          <Icon name="clock" size={18} />
          <div className="small">
            <strong>{t("p.how")}</strong>
            <ol className="small muted" style={{ margin: "8px 0 0", paddingLeft: 18, lineHeight: 1.7 }}>
              <li>{t("p.how1")}</li>
              <li>{t("p.how2")}</li>
              <li>{t("p.how3")}</li>
              <li>{t("p.how4")}</li>
            </ol>
          </div>
        </div>
      </div>
    </>
  );
}

type Form = {
  category: string; day: string; window_from: string; window_to: string;
  description: string; phone: string; channel: "whatsapp" | "sms"; consent: boolean;
};

const EMPTY: Form = {
  category: "", day: todayLocalISO(), window_from: "14:00", window_to: "16:00",
  description: "", phone: "", channel: "whatsapp", consent: true,
};

function Wizard() {
  const { storeSlug = "astana-1" } = useParams();
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [store, setStore] = useState<PublicStore | null>(null);
  const [step, setStep] = useState(0);
  const [f, setF] = useState<Form>(EMPTY);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api.get<PublicStore>(`/api/public/stores/${storeSlug}`).then(setStore).catch(() => {});
  }, [storeSlug]);

  const phoneOk = /^\+?7[\d\s()-]{9,}$/.test(f.phone.trim());
  const canNext = step === 0 ? !!f.category : step === 1 ? !!f.day : step === 3 ? phoneOk && f.consent : true;

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.post<{ code: string; code_raw: string; token: string; message: string }>("/api/public/cases", {
        store_slug: storeSlug, category: f.category, day: f.day,
        window_from: f.window_from, window_to: f.window_to, description: f.description,
        phone: f.phone, channel: f.channel, consent: f.consent,
      });
      localStorage.setItem("se_case_token", r.token);
      nav(`/t/${r.token}?new=1&code=${encodeURIComponent(r.code)}`);
    } catch (e) {
      const ae = e as ApiError;
      const code = typeof ae.detail === "string" ? ae.detail : ae.code;
      setErr(code === "rate_limited" ? t("p.errorRate") : code === "invalid_phone" ? t("p.errorPhone") : ae.message);
    } finally {
      setBusy(false);
    }
  };

  const categories = (store?.categories ?? []).filter((c) => c.key !== "documents");

  return (
    <>
      <div className="row" style={{ gap: 6 }}>
        <button className="btn btn-ghost btn-sm" onClick={() => (step === 0 ? nav(`/${storeSlug}`) : setStep(step - 1))}>
          <span style={{ display: "inline-flex", transform: "rotate(180deg)" }}><Icon name="chevron" size={16} /></span> {t("c.back")}
        </button>
        <span className="tiny faint grow" style={{ textAlign: "right" }}>{t("p.title")}</span>
      </div>

      <div className="portal-card">
        <div className="steps" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <div key={i} className={`s ${i < step ? "done" : i === step ? "now" : ""}`} />)}
        </div>
        <div className="tiny faint" style={{ marginBottom: 14 }}>{(step + 1)} / 4 · {store?.store.name}</div>

        {step === 0 && (
          <>
            <h1 style={{ fontSize: 22 }}>{t("p.q1")}</h1>
            <p className="small muted" style={{ marginTop: 6 }}>{t("p.catHint")}</p>
            <div className="cat-grid" style={{ marginTop: 16 }}>
              {categories.map((c) => (
                <button key={c.key} className={`cat ${f.category === c.key ? "sel" : ""}`}
                  onClick={() => { setF({ ...f, category: c.key }); }}>
                  <CatIcon category={c.key} size={26} />
                  {CAT_LABEL[c.key] ?? c.label}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h1 style={{ fontSize: 22 }}>{t("p.q2")}</h1>
            <p className="small muted" style={{ marginTop: 6 }}>Нақты уақытты білмесеңіз — шамамен таңдаңыз.</p>
            <div className="field" style={{ marginTop: 16 }}>
              <label className="label">{t("p.day")}</label>
              <div className="row wrap" style={{ gap: 6 }}>
                {[{ l: t("c.today"), v: todayLocalISO() }, { l: t("c.yesterday"), v: isoDaysAgo(1) }, { l: "2 күн бұрын", v: isoDaysAgo(2) }].map((o) => (
                  <button key={o.v} className={`btn btn-sm ${f.day === o.v ? "btn-primary" : ""}`} onClick={() => setF({ ...f, day: o.v })}>{o.l}</button>
                ))}
                <input className="input" type="date" style={{ width: 170, minHeight: 34 }} value={f.day}
                  max={todayLocalISO()} onChange={(e) => setF({ ...f, day: e.target.value })} />
              </div>
            </div>
            <div className="grid k2" style={{ gap: 12, marginTop: 14 }}>
              <div className="field">
                <label className="label">{t("p.from")}</label>
                <input className="input" type="time" value={f.window_from} onChange={(e) => setF({ ...f, window_from: e.target.value })} />
              </div>
              <div className="field">
                <label className="label">{t("p.to")}</label>
                <input className="input" type="time" value={f.window_to} onChange={(e) => setF({ ...f, window_to: e.target.value })} />
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 style={{ fontSize: 22 }}>{t("p.q3")}</h1>
            <p className="small muted" style={{ marginTop: 6 }}>{t("p.descHint")}</p>
            <div className="field" style={{ marginTop: 16 }}>
              <textarea className="textarea" style={{ minHeight: 140 }} value={f.description}
                onChange={(e) => setF({ ...f, description: e.target.value })}
                placeholder="Қара сөмке, ішінде ноутбук және кілт…" />
            </div>
            <div className="notice muted tiny" style={{ marginTop: 12 }}>
              <Icon name="shield" size={15} /><span>{t("p.noPhotoNeed")}</span>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1 style={{ fontSize: 22 }}>{t("p.q4")}</h1>
            <p className="small muted" style={{ marginTop: 6 }}>{t("p.phoneHint")}</p>
            <div className="field" style={{ marginTop: 16 }}>
              <label className="label" htmlFor="phone">{t("p.phone")} <span className="req">*</span></label>
              <input id="phone" className="input btn-lg" inputMode="tel" value={f.phone}
                onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+7 700 000 00 00"
                aria-invalid={f.phone.length > 3 && !phoneOk} />
              {f.phone.length > 3 && !phoneOk && <span className="err"><Icon name="alert" size={13} />{t("p.errorPhone")}</span>}
            </div>

            <div className="field" style={{ marginTop: 14 }}>
              <label className="label">{t("p.channel")}</label>
              <div className="row" style={{ gap: 8 }}>
                <button className={`btn grow ${f.channel === "whatsapp" ? "btn-primary" : ""}`} onClick={() => setF({ ...f, channel: "whatsapp" })}>
                  WhatsApp
                </button>
                <button className={`btn grow ${f.channel === "sms" ? "btn-primary" : ""}`} onClick={() => setF({ ...f, channel: "sms" })}>
                  SMS
                </button>
              </div>
              <span className="hint">WhatsApp — тегін, SMS-pumping қаупі жоқ. SMS — резервте.</span>
            </div>

            <label className="checkline" style={{ marginTop: 14 }}>
              <input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
              <span>{t("p.consent")}</span>
            </label>
          </>
        )}

        {err && <div className="notice danger" style={{ marginTop: 12 }}><Icon name="alert" size={16} /><span>{err}</span></div>}

        <div style={{ marginTop: 18 }}>
          {step < 3 ? (
            <button className="btn btn-primary btn-lg btn-block" disabled={!canNext} onClick={() => setStep(step + 1)}>
              {t("c.next")} <Icon name="chevron" size={17} />
            </button>
          ) : (
            <button className="btn btn-primary btn-lg btn-block" disabled={!phoneOk || !f.consent || busy} onClick={() => void submit()}>
              {busy ? t("c.loading") : t("p.submit")}
            </button>
          )}
        </div>
      </div>

      <div className="notice muted small"><Icon name="shield" size={16} /><span>{t("p.uniform")}</span></div>
    </>
  );
}

type StatusData = {
  code: string; status: string; created_at: string; verified: boolean;
  category_label: string; staff_note: string;
};

function StatusPage() {
  const { token = "" } = useParams();
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const q = new URLSearchParams(window.location.search);
  const [data, setData] = useState<StatusData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);

  const load = () => api.get<StatusData>(`/api/public/cases/${token}`).then(setData).catch(() => setErr("Өтінім табылмады"));

  useEffect(() => { void load(); }, [token]);

  const verify = async () => {
    try { await api.post(`/api/public/cases/${token}/verify`); await load(); setVerifyOpen(false); }
    catch { /* ignore */ }
  };

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1600); }
    catch { /* ignore */ }
  };

  const steps = ["submitted", "in_review", "approved", "handed_over"];
  const current = data ? Math.max(0, steps.indexOf(data.status)) : 0;

  if (err) return <div className="portal-card"><div className="notice danger">{err}</div><Link className="btn btn-block" style={{ marginTop: 12 }} to="/astana-1">{t("p.newClaim")}</Link></div>;
  if (!data) return <div className="portal-card"><div className="skel" style={{ height: 180 }} /></div>;

  const isNew = q.get("new") === "1";

  return (
    <>
      {isNew && (
        <div className="notice ok small">
          <Icon name="check" size={17} />
          <span>{t("p.claimNotice")}</span>
        </div>
      )}

      <div className="portal-card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="small muted">{t("p.code")}</span>
          <button className="btn btn-sm btn-ghost" onClick={() => void copy(data.code)}>
            <Icon name={copied ? "check" : "copy"} size={15} /> {copied ? t("c.copied") : t("c.copy")}
          </button>
        </div>
        <div className="ticket" style={{ marginTop: 10 }}>{data.code}</div>
        <p className="tiny faint center" style={{ marginTop: 8 }}>{t("p.codeHint")}</p>

        <div className="hr" style={{ margin: "18px 0" }} />

        <h2 style={{ fontSize: 17 }}>{t("p.status")}</h2>
        <div className="col" style={{ gap: 10, marginTop: 12 }}>
          <div className="steps">{steps.map((s, i) => <div key={s} className={`s ${i < current ? "done" : i === current ? "now" : ""}`} />)}</div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span style={{ fontWeight: 700, fontSize: 17 }}>{t(`p.status.${data.status}`)}</span>
            {data.verified ? <span className="badge ok"><Icon name="check" size={12} />{t("cs.verified")}</span>
              : <span className="badge warn">{t("cs.notVerified")}</span>}
          </div>
          <div className="tiny faint">{data.category_label} · {fmtDateTime(data.created_at, lang)}</div>
        </div>

        {data.status === "approved" && (
          <div className="notice ok" style={{ marginTop: 14 }}>
            <Icon name="check" size={17} />
            <span>{t("p.approvedNote")}</span>
          </div>
        )}
        {data.status === "needs_info" && data.staff_note && (
          <div className="notice warn" style={{ marginTop: 14 }}><Icon name="alert" size={17} /><span>{data.staff_note}</span></div>
        )}

        {!data.verified && (
          <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} onClick={() => setVerifyOpen(true)}>
            {data.status === "submitted" ? t("p.verifyTitle") : t("p.verifyTitle")}
          </button>
        )}
        <p className="tiny faint" style={{ marginTop: 12 }}>{t("p.statusHint")}</p>
      </div>

      {verifyOpen && (
        <div className="portal-card">
          <h2 style={{ fontSize: 17 }}>{t("p.verifyTitle")}</h2>
          <p className="small muted" style={{ marginTop: 6 }}>{t("p.verifyBody")}</p>
          <a className="btn btn-primary btn-block" style={{ marginTop: 14 }} target="_blank" rel="noreferrer"
            href={`https://wa.me/77000000000?text=${encodeURIComponent(data.code)}`}>
            {t("p.verifyOpen")}
          </a>
          <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => void verify()}>
            {t("p.verifyDemo")}
          </button>
        </div>
      )}

      <button className="btn btn-ghost" onClick={() => nav("/astana-1")}>{t("p.newClaim")}</button>
    </>
  );
}

function App() {
  return (
    <PortalShell>
      <Routes>
        <Route path="/" element={<StorePage />} />
        <Route path="/t/:token" element={<StatusPage />} />
        <Route path="/:storeSlug" element={<StorePage />} />
        <Route path="/:storeSlug/claim" element={<Wizard />} />
        <Route path="*" element={<StorePage />} />
      </Routes>
    </PortalShell>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Providers theme="light">
      <BrowserRouter basename="/find">
        <App />
      </BrowserRouter>
    </Providers>
  </React.StrictMode>
);
