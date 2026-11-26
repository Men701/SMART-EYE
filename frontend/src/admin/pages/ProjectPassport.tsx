import { FormEvent, useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../../shared/api";
import { Badge, Card, Skeleton, Stat, useToast } from "../../shared/ui";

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
const money = (amount: number | null) => amount === null ? "Дерек керек" : `${new Intl.NumberFormat("kk-KZ", { maximumFractionDigits: 0 }).format(amount)} ₸`;

function TextField({ label, value, onChange, rows = 1, required = true }: { label: string; value: string | number; onChange: (value: string) => void; rows?: number; required?: boolean }) {
  return <label className="field"><span className="label">{label}{required ? " *" : ""}</span>{rows > 1
    ? <textarea className="input" rows={rows} required={required} value={value} onChange={(event) => onChange(event.target.value)} />
    : <input className="input" required={required} value={value} onChange={(event) => onChange(event.target.value)} />}</label>;
}

export default function ProjectPassport() {
  const toast = useToast();
  const [data, setData] = useState<ProjectData | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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

  async function save(event: FormEvent) {
    event.preventDefault(); if (!profile) return;
    setSaving(true); setError("");
    try {
      const saved = await api.put<ProjectData>("/api/admin/project", { ...profile, competitors: competitors.map(({ id: _id, checked_at: _date, ...item }) => item) });
      setData(saved); setProfile(saved.profile); setCompetitors(saved.competitors);
      toast.push({ text: "Жоба паспорты primary серверінде сақталды.", tone: "ok" });
    } catch (reason) { setError(errorText(reason)); }
    finally { setSaving(false); }
  }

  if (loading && !profile) return <div className="col" style={{ gap: 12 }}><Skeleton h={32} w={300} /><Skeleton h={180} /><Skeleton h={240} /></div>;
  if (!profile) return <div className="col" style={{ gap: 16 }}><h1>Жоба паспорты · MVP қорытындысы</h1><Card><div className="col"><p>{error || "Жоба паспорты жүктелмеді."}</p><button className="btn btn-primary" onClick={() => void load()}>Қайта жүктеу</button></div></Card></div>;

  return <div className="col" style={{ gap: 16 }}>
    <div className="row wrap"><div className="grow"><h1>Жоба паспорты · нарық · MVP</h1><p className="small muted">Тек owner әкімшісі өзгертеді. Барлық жаңарту primary базасына жазылып, standby-ға WAL арқылы тарайды.</p></div>
      <Badge tone={data?.validation.interviews_complete && data.sizing.complete ? "ok" : "warn"}>{data?.validation.interviews_complete && data.sizing.complete ? "Зерттеу дерегі толық" : "Тексеру дерегі толық емес"}</Badge></div>
    {error && <div className="card small" role="alert" style={{ padding: 12, color: "var(--danger)" }}>{error}</div>}
    {data?.validation.missing.map((item) => <div key={item} className="card small" role="status" style={{ padding: 12, color: "var(--warn)" }}>Зерттеу қажет: {item}</div>)}

    <form className="col" onSubmit={(event) => void save(event)}>
      <Card title="Жоба және мәселе"><div className="col">
        <div className="grid k2"><TextField label="Жоба атауы" value={profile.project_name} onChange={(v) => change("project_name", v)} /><TextField label="Қысқа ұран / құндылық ұсынысы" value={profile.slogan} onChange={(v) => change("slogan", v)} /></div>
        <TextField label="Клиент мәселесі және MVP шешімі" rows={5} value={profile.problem_solution} onChange={(v) => change("problem_solution", v)} />
        <TextField label="Мақсатты сегмент · рөл және гипотеза" rows={3} value={profile.target_audience} onChange={(v) => change("target_audience", v)} />
      </div></Card>

      <Card title="Нарық тренді және дереккөздер"><div className="col">
        <TextField label="Тренд және сұраныс туралы дәлел" rows={4} value={profile.market_trend} onChange={(v) => change("market_trend", v)} />
        <TextField label="Дереккөз сілтемелері, жарияланған жыл және шектеуі" rows={4} value={profile.market_sources} onChange={(v) => change("market_sources", v)} />
        <div className="grid k2"><label className="field"><span className="label">Дерек жылы *</span><input className="input" type="number" min="2000" max="2100" required value={profile.market_year} onChange={(e) => change("market_year", Number(e.target.value))} /></label>
          <TextField label="TAM/SAM/SOM бастапқы дереккөзінің нақты жиынтығы" rows={2} value={profile.sizing_source} onChange={(v) => change("sizing_source", v)} /></div>
        <TextField label="Нарық көлемін есептеу әдісі" rows={3} value={profile.sizing_method} onChange={(v) => change("sizing_method", v)} />
      </div></Card>

      <Card title="Үш балама және салыстыру"><div className="col">
        <p className="small muted">Баға мен қолжетімділік ресми ашық дерекке сай жазылады. Қазақстандағы сату/қызметті тексермей тұрып қолжетімді деп белгілемеңіз.</p>
        {competitors.map((item, index) => <section className="card card-pad col" key={`${index}-${item.name}`} aria-label={`${index + 1}-бәсекелес`}>
          <h3>{index + 1}. Балама</h3>
          <div className="grid k2"><TextField label="Атауы" value={item.name} onChange={(v) => changeCompetitor(index, "name", v)} /><TextField label="Ресми сілтеме (HTTPS)" value={item.source_url} onChange={(v) => changeCompetitor(index, "source_url", v)} /></div>
          <TextField label="Функциялары" rows={2} value={item.features} onChange={(v) => changeCompetitor(index, "features", v)} />
          <div className="grid k2"><TextField label="Баға / лицензия" value={item.price} onChange={(v) => changeCompetitor(index, "price", v)} /><TextField label="Сатып алу / қолжетімділік" value={item.access} onChange={(v) => changeCompetitor(index, "access", v)} /></div>
          <div className="grid k2"><TextField label="Күшті жағы" rows={2} value={item.strengths} onChange={(v) => changeCompetitor(index, "strengths", v)} /><TextField label="Әлсіз жағы / SmartEye айырмасы" rows={2} value={item.weaknesses} onChange={(v) => changeCompetitor(index, "weaknesses", v)} /></div>
          <a className="small" href={item.source_url} target="_blank" rel="noreferrer">Дереккөзді ашу ↗</a>
        </section>)}
      </div></Card>

      <Card title="TAM · SAM · SOM · теңге / жыл"><div className="col">
        <p className="small muted">{data?.sizing.formula}</p>
        <div className="grid k3"><Stat label="TAM" value={money(data?.sizing.tam_kzt ?? null)} sub="Жалпы теориялық нарық" /><Stat label="SAM" value={money(data?.sizing.sam_kzt ?? null)} sub="Қызмет көрсете алатын бөлігі" /><Stat label="SOM" value={money(data?.sizing.som_kzt ?? null)} sub="Бастапқы қолжетімді үлесі" /></div>
        <div className="grid k2"><label className="field"><span className="label">Мақсатты ұйым саны · тек расталған дерек *</span><input className="input" type="number" min="0" step="1" required value={profile.customers} onChange={(e) => change("customers", Number(e.target.value))} /></label>
          <label className="field"><span className="label">Жылдық баға гипотезасы · ₸ *</span><input className="input" type="number" min="0" step="100" required value={profile.annual_value_kzt} onChange={(e) => change("annual_value_kzt", Number(e.target.value))} /></label>
          <label className="field"><span className="label">SAM қамту үлесі · % *</span><input className="input" type="number" min="0" max="100" step="0.1" required value={profile.sam_share_pct} onChange={(e) => change("sam_share_pct", Number(e.target.value))} /></label>
          <label className="field"><span className="label">SOM үлесі · % *</span><input className="input" type="number" min="0" max="100" step="0.1" required value={profile.som_share_pct} onChange={(e) => change("som_share_pct", Number(e.target.value))} /></label></div>
        <p className="tiny faint">0 мәндері зерттеу аяқталмағанын білдіреді, нақты нарық көлемі ретінде көрсетілмейді. Әдіс пен дереккөзді жоғарыда бірге сақтаңыз.</p>
      </div></Card>

      <Card title="Пайдаланушымен тексеру және MVP шешімі"><div className="col">
        <div className="grid k2"><label className="field"><span className="label">Өткізілген сұхбат саны · мақсат кемінде 5 *</span><input className="input" type="number" min="0" step="1" required value={profile.interview_count} onChange={(e) => change("interview_count", Number(e.target.value))} /></label>
          <label className="field"><span className="label">Шешім *</span><select className="select" required value={profile.mvp_decision} onChange={(e) => change("mvp_decision", e.target.value)}><option value="build">Build · бақыланатын MVP пилоты</option><option value="pivot">Pivot · сегмент/шешімді өөрчлөх</option><option value="stop">Stop · жобаны тоқтату</option></select></label></div>
        <TextField label="Сұхбат қорытындысы · сан/пікірді ойдан қоспаңыз" rows={3} value={profile.interview_summary} onChange={(v) => change("interview_summary", v)} />
        <TextField label="Build / Pivot / Stop шешімінің өлшенетін негіздемесі" rows={4} value={profile.mvp_reasoning} onChange={(v) => change("mvp_reasoning", v)} />
        <TextField label="Келесі итерацияның метрикасы және мерзімі" rows={3} value={profile.next_metric} onChange={(v) => change("next_metric", v)} />
      </div></Card>

      <div className="row wrap"><span className="small muted grow">Сақталған соңғы өзгеріс: {profile.updated_at ? new Date(profile.updated_at).toLocaleString("kk-KZ") : "әлі жоқ"}</span>
        <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Сақталып жатыр…" : "Жоба паспортын сақтау"}</button></div>
    </form>
    <Card title="Қорғау және есепке арналған ескерту"><p className="small muted">Қазір сұхбат саны 0/5. TAM/SAM/SOM алдын ала сценарий ретінде есептеледі: ресми кең секторлық санға тексерілмеген жылдық баға, SAM қамтуы және SOM үлесі қолданылған. Бұл нақты клиенттер саны немесе расталған сұраныс емес; кемінде 5 сұхбат пен дүкендердің камерамен қамтылуы туралы дерек арқылы жорамалдарды жаңартыңыз. Соңғы сақтаған әкімшінің әрекеті аудит журналына тіркеледі.</p></Card>
  </div>;
}
