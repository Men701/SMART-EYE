import { FormEvent, useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../../shared/api";
import { Badge, Card, Skeleton, useToast } from "../../shared/ui";
import "./project-passport.css";

type Competitor = { id?: number; name: string; features: string; price: string; access: string; strengths: string; weaknesses: string; source_url: string; checked_at?: string };
type Profile = {
  project_name: string; slogan: string; problem_solution: string; target_audience: string;
  market_trend: string; market_sources: string; market_year: number; sizing_source: string;
  sizing_method: string; customers: number; annual_value_kzt: number; sam_share_pct: number;
  som_share_pct: number; interview_count: number; interview_summary: string;
  mvp_decision: "build" | "pivot" | "stop"; mvp_reasoning: string; next_metric: string; updated_at: string | null;
};
type ProjectData = { profile: Profile; competitors: Competitor[]; sizing: { complete: boolean; tam_kzt: number | null; sam_kzt: number | null; som_kzt: number | null; formula: string }; validation: { interviews_complete: boolean; missing: string[]; market_numbers_are_customer_supplied: boolean } };

const errorText = (error: unknown) => error instanceof ApiError ? error.message : "Жоба мәліметтерін жүктеу мүмкін болмады.";
const money = (amount: number | null) => amount === null ? "Енгізіңіз" : `${new Intl.NumberFormat("kk-KZ", { maximumFractionDigits: 0 }).format(Math.round(amount))} ₸`;
const compactMoney = (amount: number | null) => {
  if (amount === null) return "—";
  const value = Math.round(amount);
  if (value >= 1_000_000_000) return `${new Intl.NumberFormat("kk-KZ", { maximumFractionDigits: 1 }).format(value / 1_000_000_000)} млрд ₸`;
  if (value >= 1_000_000) return `${new Intl.NumberFormat("kk-KZ", { maximumFractionDigits: 1 }).format(value / 1_000_000)} млн ₸`;
  return money(value);
};

type PassportStep = "project" | "market" | "alternatives" | "mvp";
const PASSPORT_STEPS: { id: PassportStep; title: string; detail: string }[] = [
  { id: "project", title: "Жоба", detail: "Мәселе мен клиент" },
  { id: "market", title: "Нарық", detail: "Дерек пен есеп" },
  { id: "alternatives", title: "Балама", detail: "Үш бәсекелес" },
  { id: "mvp", title: "MVP", detail: "Сұхбат пен шешім" },
];

function TextField({ label, value, onChange, rows = 1, required = true, hint }: { label: string; value: string | number; onChange: (value: string) => void; rows?: number; required?: boolean; hint?: string }) {
  return <label className="field"><span className="label">{label}{required ? " *" : ""}</span>{rows > 1
    ? <textarea className="input" rows={rows} required={required} value={value} onChange={(event) => onChange(event.target.value)} />
    : <input className="input" required={required} value={value} onChange={(event) => onChange(event.target.value)} />}{hint && <span className="hint">{hint}</span>}</label>;
}

export default function ProjectPassport() {
  const toast = useToast();
  const [data, setData] = useState<ProjectData | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [activeStep, setActiveStep] = useState<PassportStep>("project");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.get<ProjectData>("/api/admin/project");
      setData(result); setProfile(result.profile); setCompetitors(result.competitors); setError("");
    } catch (reason) { setError(errorText(reason)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const change = (key: keyof Profile, value: string | number) => setProfile((current) => current ? ({ ...current, [key]: value }) : current);
  const changeCompetitor = (index: number, key: keyof Competitor, value: string) => setCompetitors((current) => current.map((item, i) => i === index ? { ...item, [key]: value } : item));

  const competitorDraft = competitors.map(({ id: _id, checked_at: _date, ...item }) => item);
  const savedCompetitorDraft = (data?.competitors ?? []).map(({ id: _id, checked_at: _date, ...item }) => item);
  const hasChanges = !!data && !!profile && (JSON.stringify(profile) !== JSON.stringify(data.profile)
    || JSON.stringify(competitorDraft) !== JSON.stringify(savedCompetitorDraft));
  const index = PASSPORT_STEPS.findIndex((item) => item.id === activeStep);
  const sizingReady = !!profile && profile.customers > 0 && profile.annual_value_kzt > 0
    && profile.sam_share_pct > 0 && profile.som_share_pct > 0;
  const tam = sizingReady ? profile!.customers * profile!.annual_value_kzt : null;
  const sam = tam === null ? null : tam * profile!.sam_share_pct / 100;
  const som = sam === null ? null : sam * profile!.som_share_pct / 100;
  const interviewProgress = Math.min(100, Math.max(0, ((profile?.interview_count ?? 0) / 5) * 100));

  async function save(event: FormEvent) {
    event.preventDefault(); if (!profile) return;
    setSaving(true); setError("");
    try {
      const saved = await api.put<ProjectData>("/api/admin/project", { ...profile, competitors: competitorDraft });
      setData(saved); setProfile(saved.profile); setCompetitors(saved.competitors);
      toast.push({ text: "Жоба паспорты primary серверінде сақталды.", tone: "ok" });
    } catch (reason) { setError(errorText(reason)); }
    finally { setSaving(false); }
  }

  if (loading && !profile) return <div className="col" style={{ gap: 12 }}><Skeleton h={32} w={300} /><Skeleton h={180} /><Skeleton h={240} /></div>;
  if (!profile) return <div className="col" style={{ gap: 16 }}><h1>Жоба паспорты · MVP қорытындысы</h1><Card><div className="col"><p>{error || "Жоба паспорты жүктелмеді."}</p><button className="btn btn-primary" onClick={() => void load()}>Қайта жүктеу</button></div></Card></div>;

  const activeMeta = PASSPORT_STEPS[index];
  const gotoStep = (step: PassportStep) => setActiveStep(step);

  return <div className="passport-page">
    <header className="passport-hero">
      <div className="passport-hero-copy">
        <span className="passport-eyebrow">SMARTEYE <i /> ЖОБА ПАСПОРТЫ</span>
        <h1>{profile.project_name}: бір беттегі жоспар</h1>
        <p>{profile.slogan}</p>
      </div>
      <div className="passport-hero-status">
        <Badge tone={profile.interview_count >= 5 && sizingReady ? "ok" : "warn"} dot>
          {profile.interview_count >= 5 && sizingReady ? "Сұхбат кезеңі аяқталды" : "Зерттеу жалғасуда"}
        </Badge>
        <span>Жаңарту primary базаға жазылады</span>
      </div>
    </header>

    {error && <div className="passport-error" role="alert">{error}</div>}

    <section className="passport-overview" aria-label="Нарықтың қысқаша есебі">
      <div className="passport-metrics">
        {[
          { key: "TAM", full: tam, caption: "Жалпы нарық", formula: "Ұйым саны × жылдық баға" },
          { key: "SAM", full: sam, caption: "Қолжетімді бөлік", formula: `TAM × ${profile.sam_share_pct}%` },
          { key: "SOM", full: som, caption: "Алғашқы мақсат", formula: `SAM × ${profile.som_share_pct}%` },
        ].map((metric) => <article className="passport-metric" key={metric.key}>
          <div className="passport-metric-top"><span>{metric.key}</span><span className="passport-metric-mark" /></div>
          <strong>{compactMoney(metric.full)}</strong>
          <span className="passport-metric-caption">{metric.caption}</span>
          <span className="passport-metric-foot">{metric.full === null ? metric.formula : `${money(metric.full)} / жыл`}</span>
        </article>)}
        <article className="passport-metric passport-interview-metric">
          <div className="passport-metric-top"><span>КЛИЕНТ СҰХБАТЫ</span><span>{profile.interview_count}/5</span></div>
          <strong>{profile.interview_count}<small> / 5</small></strong>
          <div className="passport-progress" role="progressbar" aria-label="Сұхбат барысы" aria-valuemin={0} aria-valuemax={5} aria-valuenow={Math.min(5, profile.interview_count)}>
            <span style={{ width: `${interviewProgress}%` }} />
          </div>
          <span className="passport-metric-foot">{profile.interview_count >= 5 ? "Мақсат орындалды" : "Кемінде 5 сұхбат керек"}</span>
        </article>
      </div>
      <p className="passport-calculation-hint">Есеп сандары болжам ретінде көрсетіледі. Расталған нарық дерегі енгізілгенде мәндер автоматты жаңарады.</p>
    </section>

    {data?.validation.missing.length ? <aside className="passport-alert" role="status">
      <span className="passport-alert-icon" aria-hidden="true">!</span>
      <div><strong>Келесі қадам</strong><p>{data.validation.missing.map((item) => item.replace(/\.$/, "")).join(" · ")}</p></div>
    </aside> : null}

    <nav className="passport-stepper" aria-label="Жоба паспорты бөлімдері">
      {PASSPORT_STEPS.map((step, stepIndex) => <button type="button" key={step.id}
        className={`passport-step ${activeStep === step.id ? "active" : ""} ${stepIndex < index ? "done" : ""}`}
        aria-current={activeStep === step.id ? "step" : undefined} onClick={() => gotoStep(step.id)}>
        <span className="passport-step-number">{stepIndex < index ? "✓" : `0${stepIndex + 1}`}</span>
        <span className="passport-step-copy"><strong>{step.title}</strong><small>{step.detail}</small></span>
      </button>)}
    </nav>

    <form className="passport-form" onSubmit={(event) => void save(event)}>
      <section className="card passport-panel" aria-labelledby="passport-panel-title">
        <header className="passport-panel-head">
          <span className="passport-panel-index">БӨЛІМ 0{index + 1} / 04</span>
          <div><h2 id="passport-panel-title">{activeMeta.title}</h2><p>{activeMeta.detail}</p></div>
        </header>
        <div className="passport-panel-body">
          {activeStep === "project" && <div className="col passport-fields">
            <div className="grid k2"><TextField label="Жоба атауы" value={profile.project_name} onChange={(v) => change("project_name", v)} />
              <TextField label="Қысқа ұран" value={profile.slogan} onChange={(v) => change("slogan", v)} /></div>
            <TextField label="Қандай мәселені шешеді?" rows={3} value={profile.problem_solution} onChange={(v) => change("problem_solution", v)} hint="Мәселені және SmartEye оны қалай жеңілдететінін қысқа жазыңыз." />
            <TextField label="Кімге арналған?" rows={2} value={profile.target_audience} onChange={(v) => change("target_audience", v)} hint="Негізгі клиентті, оның рөлін немесе дүкен түрін атаңыз." />
            <div className="passport-tip"><strong>Қысқаша таныстыру</strong><span>{profile.slogan}</span></div>
          </div>}

          {activeStep === "market" && <div className="col passport-fields">
            <div className="passport-section-intro"><strong>Нарық туралы не білеміз?</strong><span>Дереккөзді, жылын және есепке алынған жорамалдарды бірге көрсетіңіз.</span></div>
            <div className="grid k2"><TextField label="Нарық тренді" rows={3} value={profile.market_trend} onChange={(v) => change("market_trend", v)} hint="Сұранысты растайтын қысқа дәлел." />
              <TextField label="Дереккөздер" rows={3} value={profile.market_sources} onChange={(v) => change("market_sources", v)} hint="Сілтеме, жарияланған жыл және дерек шектеуі." /></div>
            <div className="grid k2"><label className="field"><span className="label">Дерек жылы *</span><input className="input" type="number" min="2000" max="2100" required value={profile.market_year} onChange={(e) => change("market_year", Number(e.target.value))} /></label>
              <TextField label="Бастапқы санат / кесте" rows={2} value={profile.sizing_source} onChange={(v) => change("sizing_source", v)} hint="Мысалы, статистикадағы кесте атауы." /></div>
            <TextField label="Есептеу тәсілі" rows={2} value={profile.sizing_method} onChange={(v) => change("sizing_method", v)} />
            <div className="passport-divider" />
            <div className="passport-section-intro"><strong>TAM · SAM · SOM</strong><span>Өрістерді өзгерткенде жоғарыдағы нәтиже бірден қайта есептеледі.</span></div>
            <div className="grid k2"><label className="field"><span className="label">Сектордағы ұйым саны · жоғарғы шек *</span><input className="input" type="number" min="0" step="1" required value={profile.customers} onChange={(e) => change("customers", Number(e.target.value))} /><span className="hint">Бұл нақты дүкен саны емес; кең салалық жорамал.</span></label>
              <label className="field"><span className="label">Жылдық баға гипотезасы · ₸ *</span><input className="input" type="number" min="0" step="100" required value={profile.annual_value_kzt} onChange={(e) => change("annual_value_kzt", Number(e.target.value))} /></label>
              <label className="field"><span className="label">SAM қамтуы · % *</span><input className="input" type="number" min="0" max="100" step="0.1" required value={profile.sam_share_pct} onChange={(e) => change("sam_share_pct", Number(e.target.value))} /></label>
              <label className="field"><span className="label">SOM бастапқы үлесі · % *</span><input className="input" type="number" min="0" max="100" step="0.1" required value={profile.som_share_pct} onChange={(e) => change("som_share_pct", Number(e.target.value))} /></label></div>
          </div>}

          {activeStep === "alternatives" && <div className="col passport-fields">
            <div className="passport-section-intro"><strong>Клиент бүгін қандай балама қолданады?</strong><span>Үш нұсқаны баға, қолжетімділік және мүмкіндігі бойынша салыстырыңыз.</span></div>
            {competitors.length ? competitors.map((item, competitorIndex) => <details className="passport-competitor" key={`${competitorIndex}-${item.name}`} open={competitorIndex === 0}>
              <summary><span className="passport-competitor-number">0{competitorIndex + 1}</span><span className="passport-competitor-summary"><strong>{item.name || `Балама ${competitorIndex + 1}`}</strong><small>{[item.price, item.access].filter(Boolean).join(" · ") || "Баға мен қолжетімділікті толтырыңыз"}</small></span><span className="passport-competitor-toggle">Салыстыру <b>＋</b></span></summary>
              <div className="passport-competitor-body">
                <div className="grid k2"><TextField label="Атауы" value={item.name} onChange={(v) => changeCompetitor(competitorIndex, "name", v)} /><TextField label="Ресми сайт" value={item.source_url} onChange={(v) => changeCompetitor(competitorIndex, "source_url", v)} /></div>
                <TextField label="Не ұсынады?" rows={2} value={item.features} onChange={(v) => changeCompetitor(competitorIndex, "features", v)} />
                <div className="grid k2"><TextField label="Бағасы" value={item.price} onChange={(v) => changeCompetitor(competitorIndex, "price", v)} /><TextField label="Қолжетімділігі" value={item.access} onChange={(v) => changeCompetitor(competitorIndex, "access", v)} /></div>
                <div className="grid k2"><TextField label="Күшті жағы" rows={2} value={item.strengths} onChange={(v) => changeCompetitor(competitorIndex, "strengths", v)} /><TextField label="Әлсіз жағы / SmartEye артықшылығы" rows={2} value={item.weaknesses} onChange={(v) => changeCompetitor(competitorIndex, "weaknesses", v)} /></div>
                <a className="passport-source-link" href={item.source_url} target="_blank" rel="noreferrer">Дереккөзді ашу ↗</a>
              </div>
            </details>) : <div className="passport-empty">Балама әлі қосылмаған.</div>}
          </div>}

          {activeStep === "mvp" && <div className="col passport-fields">
            <div className="grid k2"><label className="field"><span className="label">Өткізілген сұхбат саны *</span><input className="input" type="number" min="0" step="1" required value={profile.interview_count} onChange={(e) => change("interview_count", Number(e.target.value))} /><span className="hint">Мақсат: кемінде 5 нақты пайдаланушы.</span></label>
              <label className="field"><span className="label">Қазіргі шешім *</span><select className="select" required value={profile.mvp_decision} onChange={(e) => change("mvp_decision", e.target.value)}><option value="build">Build · пилотты жалғастыру</option><option value="pivot">Pivot · бағытты өзгерту</option><option value="stop">Stop · жобаны тоқтату</option></select></label></div>
            <TextField label="Сұхбаттан не білдік?" rows={2} value={profile.interview_summary} onChange={(v) => change("interview_summary", v)} hint="Сұхбат жоқ болса, оны ашық көрсетіңіз. Нәтижені ойдан қоспаңыз." />
            <TextField label="Бұл шешімді немен негіздейміз?" rows={3} value={profile.mvp_reasoning} onChange={(v) => change("mvp_reasoning", v)} />
            <TextField label="Келесі тексеріс және өлшемі" rows={2} value={profile.next_metric} onChange={(v) => change("next_metric", v)} hint="Мысалы: 5 сұхбат, 1 пилот дүкен, 2 апта." />
            <div className="passport-decision-card"><span>Келесі қадам</span><strong>{profile.next_metric || "Өлшем мен мерзімді енгізіңіз"}</strong><small>Кемінде 5 сұхбаттан кейін MVP шешімін қайта қараңыз.</small></div>
          </div>}
        </div>
      </section>

      <div className="passport-step-actions">
        <button type="button" className="btn" disabled={index === 0} onClick={() => setActiveStep(PASSPORT_STEPS[index - 1].id)}>← Артқа</button>
        <span>{index + 1} / {PASSPORT_STEPS.length} бөлім</span>
        <button type="button" className="btn" disabled={index === PASSPORT_STEPS.length - 1} onClick={() => setActiveStep(PASSPORT_STEPS[index + 1].id)}>Келесі бөлім →</button>
      </div>

      <div className="passport-savebar">
        <div className="passport-save-state" aria-live="polite"><span className={hasChanges ? "unsaved" : "saved"} />
          <div><strong>{saving ? "Сақталып жатыр…" : hasChanges ? "Сақталмаған өзгеріс бар" : "Барлығы сақталған"}</strong>
            <small>Соңғы сақтау: {profile.updated_at ? new Date(profile.updated_at).toLocaleString("kk-KZ") : "әлі сақталмаған"}</small></div>
        </div>
        <button className="btn btn-primary" type="submit" disabled={saving || !hasChanges}>{saving ? "Сақталуда…" : "Өзгерістерді сақтау"}</button>
      </div>
    </form>

    <details className="passport-method">
      <summary>Нарық есебі мен дерек шектеуін түсіндіру</summary>
      <div><p>{data?.sizing.formula}</p><p>Қазір сұхбат саны {profile.interview_count}/5. TAM/SAM/SOM алдын ала сценарий ретінде есептеледі: ресми кең секторлық санға тексерілмеген жылдық баға, SAM қамтуы және SOM үлесі қолданылған. Бұл нақты клиенттер саны немесе расталған сұраныс емес; кемінде 5 сұхбат пен дүкендердің камерамен қамтылуы туралы дерек арқылы жорамалдарды жаңартыңыз.</p><p>Тек owner әкімшісі өзгерте алады. Сақтау primary базаға жазылады, ал standby-ға WAL арқылы тарайды. Әр өзгеріс аудит журналына тіркеледі.</p></div>
    </details>
  </div>;
}
