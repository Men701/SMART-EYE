import { FormEvent, useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../../shared/api";
import { Badge, Empty, Modal, Skeleton, useToast } from "../../shared/ui";

type CatalogProduct = {
  id: number; slug: string; name: string; category: string; summary: string; description: string;
  price_kzt: number | null; image_url: string; features: string[]; target_audience: string; contact_method: string; active: boolean;
};
type Office = { id: number; name: string; address: string; latitude: number; longitude: number; phone: string; email: string; is_active: boolean };
type Customer = { id: number; full_name: string; email: string; created_at: string | null; active: boolean };
type Survey = { id: number; product_id: number; product_name: string; user_name: string; user_email: string; rating: number; intent: string; comment: string; created_at: string | null };
type ProductDraft = Omit<CatalogProduct, "id"> & { features_text: string };

const blankProduct = (): ProductDraft => ({ slug: "", name: "", category: "SmartEye қызметі", summary: "", description: "", price_kzt: null, image_url: "/catalog/pilot.svg", features: [], features_text: "", target_audience: "", contact_method: "", active: true });
const blankOffice = (): Omit<Office, "id"> => ({ name: "", address: "", latitude: 51.0905, longitude: 71.418, phone: "", email: "", is_active: true });
const errorMessage = (error: unknown) => error instanceof ApiError ? error.message : "Сервермен байланыс орнатылмады.";

function Heading({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="row wrap"><div className="grow"><h1>{title}</h1><div className="small muted">{subtitle}</div></div>{action}</div>;
}

export function MarketProducts() {
  const toast = useToast();
  const [items, setItems] = useState<CatalogProduct[] | null>(null);
  const [editing, setEditing] = useState<CatalogProduct | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProductDraft>(blankProduct());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setItems((await api.get<{items: CatalogProduct[]}>("/api/marketplace/admin/products")).items); }
    catch (reason) { setError(errorMessage(reason)); setItems([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  function open(product?: CatalogProduct) {
    setModalOpen(true);
    setEditing(product ?? null);
    setForm(product ? { ...product, features: [...product.features], features_text: product.features.join("\n") } : blankProduct());
    setError("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const { features_text, ...values } = form;
    const payload = { ...values, price_kzt: form.price_kzt === null || Number.isNaN(Number(form.price_kzt)) ? null : Number(form.price_kzt),
      features: features_text.split(/\n|,/).map((part) => part.trim()).filter(Boolean) };
    try {
      if (editing) await api.put(`/api/marketplace/admin/products/${editing.id}`, payload);
      else await api.post("/api/marketplace/admin/products", payload);
      toast.push({ text: "Қызмет primary серверінде сақталды.", tone: "ok" });
      setModalOpen(false); setEditing(null); await load();
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  async function visibility(product: CatalogProduct) {
    try { await api.put(`/api/marketplace/admin/products/${product.id}/visibility`, { active: !product.active }); await load();
      toast.push({ text: product.active ? "Қызмет каталогтан жасырылды." : "Қызмет каталогта жарияланды.", tone: "ok" }); }
    catch (reason) { toast.push({ text: errorMessage(reason), tone: "danger" }); }
  }
  const update = (field: string, value: unknown) => setForm((current) => ({ ...current, [field]: value }));
  return <div className="col" style={{ gap: 16 }}>
    <Heading title="Қызметтер каталогы" subtitle="Клиенттер көретін үш SmartEye ұсынысын жасаңыз, өңдеңіз, жариялаңыз немесе жасырыңыз."
      action={<button className="btn btn-primary" onClick={() => open()}>＋ Қызмет қосу</button>} />
    {error && !editing && <div className="card small" style={{ padding: 12, color: "var(--danger)" }}>{error}</div>}
    <section className="card" style={{ overflow: "hidden" }}>
      {items === null ? <div style={{ padding: 16 }}><Skeleton h={44}/></div> : items.length === 0 ? <Empty title="Каталогта қызмет әзірше жоқ." action={<button className="btn btn-primary" onClick={() => open()}>Алғашқы қызметті қосу</button>} /> :
        <div className="table-wrap"><table className="tbl"><thead><tr><th>Қызмет</th><th>Slug</th><th>Бағасы</th><th>Күйі</th><th>Әрекеттер</th></tr></thead><tbody>
          {items.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><div className="tiny faint">{item.summary}</div></td><td className="mono tiny">{item.slug}</td>
            <td>{item.price_kzt === null ? "Жеке ұсыныс" : `${item.price_kzt.toLocaleString("kk-KZ")} ₸/ай`}</td><td><Badge tone={item.active ? "ok" : "muted"}>{item.active ? "Жарияланған" : "Жасырылған"}</Badge></td>
            <td><div className="row wrap"><button className="btn btn-sm" onClick={() => open(item)}>Өңдеу</button><button className="btn btn-sm btn-ghost" onClick={() => void visibility(item)}>{item.active ? "Жасыру" : "Жариялау"}</button></div></td></tr>)}
        </tbody></table></div>}
    </section>
    {modalOpen ? <Modal title={editing ? "Қызметті өңдеу" : "Жаңа қызмет"} onClose={() => setModalOpen(false)}
      footer={<><button className="btn" onClick={() => setModalOpen(false)}>Болдырмау</button><button className="btn btn-primary" disabled={busy} form="catalog-product-form">{busy ? "Сақталуда…" : "Сақтау"}</button></>}>
      {error && <div className="small" style={{ color: "var(--danger)" }}>{error}</div>}
      <form id="catalog-product-form" className="col" onSubmit={(event) => void submit(event)}>
        <Field label="Қызмет атауы" value={form.name} onChange={(v) => update("name", v)} required maxLength={160}/>
        <div className="grid k2"><Field label="Slug (латын әрпімен)" value={form.slug} onChange={(v) => update("slug", v)} required pattern="[a-z0-9]+(?:-[a-z0-9]+)*"/>
          <Field label="Санаты" value={form.category} onChange={(v) => update("category", v)} required/></div>
        <Field label="Қысқаша сипаттама" value={form.summary} onChange={(v) => update("summary", v)} required maxLength={300}/>
        <label className="field"><span className="label">Толық сипаттама · кемінде екі абзац</span><textarea className="input" rows={6} required minLength={160} value={form.description} onChange={(e) => update("description", e.target.value)} placeholder="Бірінші абзац&#10;&#10;Екінші абзац"/></label>
        <div className="grid k2"><Field label="Айлық баға · ₸ (бос болса жеке ұсыныс)" type="number" value={form.price_kzt ?? ""} onChange={(v) => update("price_kzt", v === "" ? null : Number(v))} min="0"/>
          <Field label="Сурет URL немесе жергілікті жол" value={form.image_url} onChange={(v) => update("image_url", v)} required/></div>
        <label className="field"><span className="label">Мүмкіндіктер · әр жолға біреуінен</span><textarea className="input" rows={4} required value={form.features_text} onChange={(e) => update("features_text", e.target.value)} /></label>
        <Field label="Мақсатты аудитория" value={form.target_audience} onChange={(v) => update("target_audience", v)} required/>
        <Field label="Кеңес алу тәсілі" value={form.contact_method} onChange={(v) => update("contact_method", v)} required/>
      </form>
    </Modal> : null}
  </div>;
}

function Field({ label, value, onChange, ...props }: { label: string; value: unknown; onChange: (value: string) => void; [key: string]: unknown }) {
  return <label className="field"><span className="label">{label}</span><input className="input" value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} {...props as React.InputHTMLAttributes<HTMLInputElement>} /></label>;
}

export function OfficesAdmin() {
  const toast = useToast();
  const [items, setItems] = useState<Office[] | null>(null);
  const [editing, setEditing] = useState<Office | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(blankOffice());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setItems((await api.get<{items: Office[]}>("/api/marketplace/admin/offices")).items); }
    catch (reason) { setItems([]); setError(errorMessage(reason)); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  function open(office?: Office) { setModalOpen(true); setEditing(office ?? null); setForm(office ? { ...office } : blankOffice()); setError(""); }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const payload = { ...form, latitude: Number(form.latitude), longitude: Number(form.longitude) };
      if (editing) await api.put(`/api/marketplace/admin/offices/${editing.id}`, payload);
      else await api.post("/api/marketplace/admin/offices", payload);
      setModalOpen(false); setEditing(null); await load(); toast.push({ text: "Кеңсе primary серверінде сақталды.", tone: "ok" });
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  async function remove(office: Office) {
    if (!window.confirm(`«${office.name}» кеңсесін өшіресіз бе?`)) return;
    try { await api.del(`/api/marketplace/admin/offices/${office.id}`); await load(); toast.push({ text: "Кеңсе өшірілді.", tone: "ok" }); }
    catch (reason) { toast.push({ text: errorMessage(reason), tone: "danger" }); }
  }
  const update = (field: string, value: unknown) => setForm((current) => ({ ...current, [field]: value }));
  return <div className="col" style={{ gap: 16 }}><Heading title="Кеңселер" subtitle="Кеңсе мекенжайын, карта координаттарын және байланыс деректерін басқарыңыз."
    action={<button className="btn btn-primary" onClick={() => open()}>＋ Кеңсе қосу</button>} />
    {error && !editing && <div className="card small" style={{ padding: 12, color: "var(--danger)" }}>{error}</div>}
    <section className="card" style={{ overflow: "hidden" }}>{items === null ? <div style={{ padding: 16 }}><Skeleton h={44}/></div> : items.length === 0 ? <Empty title="Кеңсе жоқ." action={<button className="btn btn-primary" onClick={() => open()}>Кеңсе қосу</button>} /> :
      <div className="table-wrap"><table className="tbl"><thead><tr><th>Атауы</th><th>Мекенжай</th><th>Координаттар</th><th>Телефон және email</th><th>Әрекеттер</th></tr></thead><tbody>
        {items.map((office) => <tr key={office.id}><td><strong>{office.name}</strong><div className="tiny">{office.is_active ? "Белсенді" : "Жасырылған"}</div></td><td>{office.address}</td>
          <td className="mono tiny">{office.latitude.toFixed(4)}, {office.longitude.toFixed(4)}</td><td>{office.phone}<div className="tiny">{office.email}</div></td>
          <td><div className="row"><button className="btn btn-sm" onClick={() => open(office)}>Өңдеу</button><button className="btn btn-sm btn-ghost" style={{ color: "var(--danger)" }} onClick={() => void remove(office)}>Өшіру</button></div></td></tr>)}
      </tbody></table></div>}</section>
    {modalOpen ? <Modal title={editing ? "Кеңсені өңдеу" : "Жаңа кеңсе"} onClose={() => setModalOpen(false)} footer={<><button className="btn" onClick={() => setModalOpen(false)}>Болдырмау</button><button className="btn btn-primary" form="office-form" disabled={busy}>Сақтау</button></>}>
      {error && <div className="small" style={{ color: "var(--danger)" }}>{error}</div>}
      <form id="office-form" className="col" onSubmit={(event) => void submit(event)}><Field label="Кеңсе атауы" value={form.name} onChange={(v) => update("name", v)} required/>
        <Field label="Мекенжай" value={form.address} onChange={(v) => update("address", v)} required/>
        <div className="grid k2"><Field label="Ендік" type="number" step="0.000001" min="-90" max="90" value={form.latitude} onChange={(v) => update("latitude", v)} required/>
          <Field label="Бойлық" type="number" step="0.000001" min="-180" max="180" value={form.longitude} onChange={(v) => update("longitude", v)} required/></div>
        <div className="grid k2"><Field label="Телефон" type="tel" value={form.phone} onChange={(v) => update("phone", v)}/><Field label="Email" type="email" value={form.email} onChange={(v) => update("email", v)}/></div>
        <label className="row small"><input type="checkbox" checked={form.is_active} onChange={(event) => update("is_active", event.target.checked)}/> Кеңсені ашық байланыстар бетінде көрсету</label>
      </form></Modal> : null}
  </div>;
}

export function CustomersAdmin() {
  const [items, setItems] = useState<Customer[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => { void api.get<{items: Customer[]}>("/api/marketplace/admin/users").then((data) => setItems(data.items)).catch((reason) => { setError(errorMessage(reason)); setItems([]); }); }, []);
  const filtered = items?.filter((user) => `${user.full_name} ${user.email}`.toLowerCase().includes(search.toLowerCase())) ?? [];
  return <div className="col" style={{ gap: 16 }}><Heading title="Тіркелген клиенттер" subtitle="Клиент тіркелгілерін қараңыз. Құпиясөз және password hash ешқашан көрсетілмейді."/>
    <input className="input" style={{ maxWidth: 420 }} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Аты немесе email бойынша іздеу" aria-label="Клиенттерді іздеу"/>
    {error && <div className="card small" style={{ padding: 12, color: "var(--danger)" }}>{error}</div>}
    <section className="card" style={{ overflow: "hidden" }}>{items === null ? <div style={{ padding: 16 }}><Skeleton h={44}/></div> : filtered.length === 0 ? <Empty title="Клиент табылмады."/> :
      <div className="table-wrap"><table className="tbl"><thead><tr><th>Аты-жөні</th><th>Email</th><th>Тіркелген күні</th><th>Күйі</th></tr></thead><tbody>{filtered.map((user) => <tr key={user.id}><td>{user.full_name}</td><td><a href={`mailto:${user.email}`}>{user.email}</a></td>
        <td>{user.created_at ? new Date(user.created_at).toLocaleString("kk-KZ") : "—"}</td><td><Badge tone={user.active ? "ok" : "muted"}>{user.active ? "Белсенді" : "Өшірілген"}</Badge></td></tr>)}</tbody></table></div>}</section>
  </div>;
}

export function SurveysAdmin() {
  const [items, setItems] = useState<Survey[] | null>(null);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [productId, setProductId] = useState("");
  const [rating, setRating] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  useEffect(() => { void api.get<{items: CatalogProduct[]}>("/api/marketplace/admin/products").then((data) => setProducts(data.items)).catch(() => setProducts([])); }, []);
  const load = useCallback(async () => {
    setLoading(true); const params = new URLSearchParams(); if (productId) params.set("product_id", productId); if (rating) params.set("rating", rating);
    try { setItems((await api.get<{items: Survey[]}>(`/api/marketplace/admin/surveys?${params}`)).items); setError(""); }
    catch (reason) { setItems([]); setError(errorMessage(reason)); }
    finally { setLoading(false); }
  }, [productId, rating]);
  useEffect(() => { void load(); }, [load]);
  async function remove(answer: Survey) {
    if (!window.confirm(`«${answer.product_name}» бойынша #${answer.id} сауалнама жауабын өшіресіз бе?`)) return;
    try { await api.del(`/api/marketplace/admin/surveys/${answer.id}`); await load(); toast.push({ text: "Сауалнама жауабы өшірілді.", tone: "ok" }); }
    catch (reason) { toast.push({ text: errorMessage(reason), tone: "danger" }); }
  }
  return <div className="col" style={{ gap: 16 }}><Heading title="Сауалнама жауаптары" subtitle="Өнім мен баға бойынша сүзгілеңіз. Әр жауап пайдаланушы және қызметпен байланысқан."/>
    <div className="row wrap"><label className="field" style={{ minWidth: 220 }}><span className="label">Қызмет</span><select className="select" value={productId} onChange={(event) => setProductId(event.target.value)}><option value="">Барлық қызмет</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
      <label className="field" style={{ minWidth: 150 }}><span className="label">Баға</span><select className="select" value={rating} onChange={(event) => setRating(event.target.value)}><option value="">Барлық баға</option>{[5,4,3,2,1].map((value) => <option key={value} value={value}>{value} / 5</option>)}</select></label></div>
    {error && <div className="card small" style={{ padding: 12, color: "var(--danger)" }}>{error}</div>}
    <section className="card" style={{ overflow: "hidden" }}>{loading && !items ? <div style={{ padding: 16 }}><Skeleton h={44}/></div> : !items?.length ? <Empty title="Осы сүзгі бойынша жауап жоқ."/> :
      <div className="table-wrap"><table className="tbl"><thead><tr><th>Күні</th><th>Пайдаланушы</th><th>Қызмет</th><th>Баға</th><th>Ниеті</th><th>Пікір</th><th>Әрекет</th></tr></thead><tbody>{items.map((answer) => <tr key={answer.id}>
        <td className="tiny nowrap">{answer.created_at ? new Date(answer.created_at).toLocaleString("kk-KZ") : "—"}</td><td>{answer.user_name}<div className="tiny faint">{answer.user_email}</div></td><td>{answer.product_name}</td><td><Badge tone={answer.rating >= 4 ? "ok" : answer.rating === 3 ? "warn" : "danger"}>{answer.rating} / 5</Badge></td>
        <td>{({purchase: "Сатып алуға дайын", considering: "Қарастырып жүр", research: "Ақпарат жинауда", other: "Басқа"} as Record<string,string>)[answer.intent] ?? answer.intent}</td><td style={{ minWidth: 200, whiteSpace: "normal" }}>{answer.comment || "Пікір қалдырмаған"}</td>
        <td><button className="btn btn-sm btn-ghost" style={{ color: "var(--danger)" }} onClick={() => void remove(answer)}>Өшіру</button></td></tr>)}</tbody></table></div>}</section>
  </div>;
}
