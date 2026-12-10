import React, { FormEvent, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from "react-router-dom";
import "../shared/theme.css";
import { api, ApiError } from "../shared/api";
import { Providers } from "../shared/ui";
import "./store.css";

type Account = { id: number; full_name: string; email: string; role: string };
type Product = {
  id: number; slug: string; name: string; category: string; summary: string; description: string;
  price_kzt: number | null; image_url: string; features: string[]; target_audience: string;
  contact_method: string; active: boolean;
};
type Office = { id: number; name: string; address: string; latitude: number; longitude: number; phone: string; email: string };
type AppContextValue = { account: Account | null; ready: boolean; setAccount: (account: Account | null) => void };
const AccountContext = React.createContext<AppContextValue>({ account: null, ready: false, setAccount: () => {} });

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "email_taken") return "Бұл email бұрын тіркелген. Кіру бетін пайдаланыңыз.";
    if (error.code === "invalid_credentials") return "Email немесе құпиясөз қате.";
    if (error.code === "csrf_invalid") return "Қауіпсіздік токені жаңартылмады. Бетті жаңартып көріңіз.";
    return error.message || "Сұрауды орындау мүмкін болмады.";
  }
  return "Сервермен байланыс орнатылмады. Кейінірек қайталап көріңіз.";
}

function Header() {
  const { account, setAccount } = React.useContext(AccountContext);
  const navigate = useNavigate();
  async function logout() {
    try { await api.post("/api/auth/logout"); } catch { /* expired session */ }
    setAccount(null);
    navigate("/catalog");
  }
  return <header className="shop-header">
    <Link to="/catalog" className="shop-brand"><span className="shop-mark">◉</span><span>SmartEye<small>ҚАУІПСІЗ САУДА</small></span></Link>
    <nav aria-label="Негізгі навигация" className="shop-nav">
      <Link to="/catalog">Қызметтер</Link><Link to="/survey">Сауалнама</Link><Link to="/contacts">Байланыс</Link>
    </nav>
    <div className="shop-actions">
      {account ? <><Link className="shop-account" to="/account">{account.full_name}</Link>
        {account.role !== "customer" && <a className="shop-button shop-button-outline" href="/app/">Әкімші панелі</a>}
        <button className="shop-button shop-button-quiet" onClick={() => void logout()}>Шығу</button></>
        : <><Link className="shop-button shop-button-quiet" to="/login">Кіру</Link><Link className="shop-button shop-button-primary" to="/register">Тіркелу</Link></>}
    </div>
  </header>;
}

function Footer() {
  return <footer className="shop-footer"><Link to="/catalog">SmartEye</Link><span>Дүкен қауіпсіздігін түсінікті әрі жауапты басқару.</span>
    <div><Link to="/contacts">Байланыс</Link><Link to="/survey">Кері байланыс</Link><a href="/api/docs">API</a></div>
  </footer>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="public-site"><Header />{children}<Footer /></div>;
}

function ProductCard({ product }: { product: Product }) {
  return <article className="product-card">
    <Link to={`/products/${product.slug}`} className="product-image-wrap">
      <img src={product.image_url} alt={`${product.name} қызметінің иллюстрациясы`} loading="lazy" />
      <span className="product-category">{product.category}</span>
    </Link>
    <div className="product-card-body"><h2><Link to={`/products/${product.slug}`}>{product.name}</Link></h2>
      <p>{product.summary}</p><div className="product-card-bottom"><strong>{price(product.price_kzt)}</strong>
        <Link className="text-link" to={`/products/${product.slug}`}>Толығырақ <span aria-hidden="true">→</span></Link></div>
    </div>
  </article>;
}

function price(value: number | null) {
  return value === null ? "Жеке ұсыныс" : value === 0 ? "Пилот · тегін" : `${new Intl.NumberFormat("kk-KZ").format(value)} ₸ / ай`;
}

function CatalogPage() {
  const [items, setItems] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [categories, setCategories] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category) params.set("category", category);
    setLoading(true);
    api.get<{ items: Product[]; categories: string[] }>(`/api/marketplace/products?${params.toString()}`)
      .then((result) => { if (alive) { setItems(result.items); setCategories(result.categories); setError(""); } })
      .catch((reason) => { if (alive) setError(errorText(reason)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [query, category]);
  return <Shell><main>
    <section className="shop-hero"><div className="shop-hero-copy"><span className="eyebrow">SMART EYE · ДҮКЕН ҚАУІПСІЗДІГІ</span>
      <h1>Қауіпсіз саудаға арналған бақылау жүйесі</h1>
      <p>Камера оқиғаларын тексеру, команда жұмысын үйлестіру және тауар есебін бір кеңістікте жүргізу.</p>
      <div className="shop-hero-actions"><a href="#services" className="shop-button shop-button-primary">Қызметтерді қарау <span aria-hidden="true">↓</span></a>
        <Link to="/contacts" className="shop-button shop-button-outline">Кеңес алу</Link></div>
      <div className="shop-trust-row"><span>◈ Деректер рөлмен қорғалады</span><span>↗ Өзгерістер аудитте сақталады</span></div>
    </div><div className="hero-visual"><div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/><div className="hero-shield">◉</div>
      <div className="hero-chip chip-top"><span className="live-dot"/>Камералар белсенді<strong>4 / 4</strong></div>
      <div className="hero-chip chip-bottom"><span className="chip-icon">✓</span><span>Оқиға тексерілді<small>Оператор жауап берді</small></span></div>
    </div></section>
    <section className="shop-section" id="services"><div className="section-heading"><div><span className="eyebrow">ҚЫЗМЕТТЕР КАТАЛОГЫ</span><h2>Дүкеніңізге сай шешім</h2>
      <p>Пилоттан бастап бірнеше нүктені ортақ басқаруға дейін.</p></div><Link className="text-link" to="/contacts">Кеңес сұрау →</Link></div>
      <div className="catalog-tools"><label className="search-field"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Қызмет атауы немесе сипаттамасы" aria-label="Қызметтерді іздеу" /></label>
        <label className="filter-field"><span className="sr-only">Санат</span><select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">Барлық санат</option>{categories.map((value) => <option key={value}>{value}</option>)}</select></label></div>
      {error && <p className="form-message error" role="alert">{error}</p>}
      {loading ? <div className="empty-state">Каталог жүктеліп жатыр…</div> : items.length ? <div className="product-grid">{items.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : !error && <div className="empty-state">Іздеу бойынша қызмет табылмады. Сүзгіні өзгертіп көріңіз.</div>}
    </section>
    <section className="shop-cta"><div><span className="eyebrow">ЖОБАНЫ ТАЛҚЫЛАЙЫҚ</span><h2>Дүкеніңізге арналған ұсынысты бірге таңдаймыз</h2><p>Камера саны мен жұмыс тәртібін айтып, бастапқы кеңес алыңыз.</p></div><Link to="/survey" className="shop-button shop-button-light">Сауалнамаға өту →</Link></section>
  </main></Shell>;
}

function ProductPage() {
  const { slug = "" } = useParams();
  const [product, setProduct] = useState<Product | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { let alive = true; api.get<Product>(`/api/marketplace/products/${encodeURIComponent(slug)}`)
    .then((item) => { if (alive) setProduct(item); }).catch((reason) => { if (alive) setError(errorText(reason)); });
    return () => { alive = false; }; }, [slug]);
  if (error) return <Shell><main className="narrow-page"><div className="form-message error">{error}</div><Link className="shop-button shop-button-primary" to="/catalog">Каталогқа қайту</Link></main></Shell>;
  if (!product) return <Shell><main className="narrow-page"><div className="empty-state">Қызмет ақпараты жүктеліп жатыр…</div></main></Shell>;
  return <Shell><main className="detail-page"><nav className="breadcrumbs" aria-label="Навигация жолы"><Link to="/catalog">Каталог</Link><span>›</span><span>{product.name}</span></nav>
    <section className="product-detail"><div className="detail-image"><img src={product.image_url} alt={`${product.name} қызметінің иллюстрациясы`} /></div>
      <div className="detail-copy"><span className="eyebrow">{product.category}</span><h1>{product.name}</h1><p className="detail-summary">{product.summary}</p>
        <div className="detail-price">{price(product.price_kzt)}</div><Link to={`/survey?product=${product.id}`} className="shop-button shop-button-primary">Қызығушылық білдіру →</Link>
        <p className="small-muted">{product.contact_method}</p></div></section>
    <div className="detail-columns"><section className="detail-panel"><h2>Қызмет туралы</h2>{product.description.split(/\n\s*\n/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</section>
      <aside className="detail-panel"><h2>Мүмкіндіктері</h2><ul className="feature-list">{product.features.map((feature) => <li key={feature}><span>✓</span>{feature}</li>)}</ul>
        <div className="audience-box"><strong>Кімге арналған</strong><p>{product.target_audience}</p></div></aside></div>
    <div className="detail-back"><Link to="/catalog">← Барлық қызметтер</Link></div>
  </main></Shell>;
}

function AuthPage({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const { setAccount } = React.useContext(AccountContext);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSuccess(""); setBusy(true);
    const form = new FormData(event.currentTarget);
    const payload = { email: String(form.get("email") || ""), password: String(form.get("password") || "") };
    try {
      let account: Account;
      if (isRegister) {
        if (payload.password !== String(form.get("password_confirm") || "")) throw new Error("Құпиясөздер сәйкес келмейді.");
        const result = await api.post<{ user: Account }>("/api/marketplace/register", {
          ...payload, full_name: String(form.get("full_name") || ""),
        });
        account = result.user;
      } else {
        const result = await api.post<{ user: Account }>("/api/auth/login", payload);
        account = result.user;
      }
      setAccount(account); setSuccess(isRegister ? "Тіркелгі сәтті жасалды." : "Жүйеге сәтті кірдіңіз.");
      window.setTimeout(() => navigate(account.role === "customer" ? "/account" : "/app/"), 350);
    } catch (reason) { setError(errorText(reason)); }
    finally { setBusy(false); }
  }
  return <Shell><main className="auth-page"><div className="auth-card"><span className="eyebrow">SMARTEYE ТІРКЕЛГІСІ</span>
    <h1>{isRegister ? "Тіркелгі жасау" : "Жүйеге кіру"}</h1><p>{isRegister ? "Сауалнама жіберіп, SmartEye ұсыныстарын қараңыз." : "Клиент немесе қызметкер тіркелгісімен жалғастырыңыз."}</p>
    {error && <div className="form-message error" role="alert">{error}</div>}{success && <div className="form-message success" role="status">{success}</div>}
    <form className="shop-form" onSubmit={(event) => void submit(event)}>
      {isRegister && <label>Аты-жөні <span className="required-mark">*</span><input name="full_name" autoComplete="name" minLength={2} maxLength={120} required /></label>}
      <label>Email <span className="required-mark">*</span><input type="email" name="email" autoComplete="email" maxLength={160} required /></label>
      <label>Құпиясөз <span className="required-mark">*</span><input type="password" name="password" autoComplete={isRegister ? "new-password" : "current-password"} minLength={8} maxLength={128} required />
        {isRegister && <small>Кемінде 8 таңба.</small>}</label>
      {isRegister && <label>Құпиясөзді қайталаңыз <span className="required-mark">*</span><input type="password" name="password_confirm" autoComplete="new-password" minLength={8} required /></label>}
      <button className="shop-button shop-button-primary full-width" disabled={busy}>{busy ? "Өңделуде…" : isRegister ? "Тіркелу" : "Кіру"}</button>
    </form>
    <p className="auth-switch">{isRegister ? "Тіркелгіңіз бар ма?" : "Тіркелгіңіз жоқ па?"} <Link to={isRegister ? "/login" : "/register"}>{isRegister ? "Кіру" : "Тіркелу"}</Link></p>
  </div></main></Shell>;
}

function SurveyPage() {
  const { account } = React.useContext(AccountContext);
  const [searchParams] = useSearchParams();
  const [selectedProduct, setSelectedProduct] = useState(searchParams.get("product") ?? "");
  const [products, setProducts] = useState<Product[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => { void api.get<{items: Product[] }>("/api/marketplace/products").then((result) => setProducts(result.items)).catch((reason) => setError(errorText(reason))); }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      await api.post("/api/marketplace/survey", { product_id: Number(form.get("product_id")), rating: Number(form.get("rating")),
        intent: String(form.get("intent")), comment: String(form.get("comment") || "") });
      setDone(true);
    } catch (reason) { setError(errorText(reason)); }
    finally { setBusy(false); }
  }
  return <Shell><main className="form-page"><div className="form-intro"><span className="eyebrow">СІЗДІҢ ПІКІРІҢІЗ МАҢЫЗДЫ</span><h1>SmartEye сауалнамасы</h1>
    <p>Қай қызмет сізге пайдалы екенін айтып, әзірлеу бағытын жақсартуға көмектесіңіз.</p></div>
    {!account ? <div className="auth-required"><h2>Жауап жіберу үшін жүйеге кіріңіз</h2><p>Сауалнама тіркелген пайдаланушыға байланыстырылып сақталады.</p><div className="row wrap"><Link className="shop-button shop-button-primary" to="/login">Кіру</Link><Link className="shop-button shop-button-outline" to="/register">Тіркелу</Link></div></div>
      : done ? <div className="success-card"><span className="success-icon">✓</span><h2>Жауабыңыз сақталды</h2><p>Пікіріңіз SmartEye қызметін жақсартуға көмектеседі.</p><Link className="shop-button shop-button-primary" to="/catalog">Каталогқа қайту</Link></div>
      : <form className="shop-form survey-form" onSubmit={(event) => void submit(event)}>
        {error && <div className="form-message error" role="alert">{error}</div>}
        <label>Қызмет <span className="required-mark">*</span><select name="product_id" required value={selectedProduct} onChange={(event) => setSelectedProduct(event.target.value)}><option value="" disabled>Қызметті таңдаңыз</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label>
        <fieldset><legend>Бағаңыз <span className="required-mark">*</span></legend><div className="rating-options">{[1,2,3,4,5].map((rating) => <label key={rating}><input type="radio" name="rating" value={rating} required /><span>{rating}<small>{["Нашар", "Қанағаттанарлықсыз", "Орташа", "Жақсы", "Өте жақсы"][rating-1]}</small></span></label>)}</div></fieldset>
        <label>Қызметті пайдалану ниеті <span className="required-mark">*</span><select name="intent" required defaultValue=""><option value="" disabled>Таңдаңыз</option><option value="purchase">Қазір алуға дайынмын</option><option value="considering">Қарастырып жүрмін</option><option value="research">Ақпарат жинап жүрмін</option><option value="other">Басқа</option></select></label>
        <label>Өнімде не пайдалы болды? Қай жері түсініксіз болды?<textarea name="comment" rows={5} maxLength={2000} required placeholder="Пайдалы функцияны және жақсартуды қажет ететін жерді нақты жазыңыз." /></label>
        <p className="small-muted">Жауап сіздің тіркелгіңізбен сақталады. Құпиясөз сауалнамаға қосылмайды. Аты-жөн, телефон немесе жеке құпия деректер жазбаңыз.</p>
        <button className="shop-button shop-button-primary" disabled={busy || products.length === 0}>{busy ? "Жіберілуде…" : "Сауалнаманы жіберу"}</button>
      </form>}
  </main></Shell>;
}

function ContactsPage() {
  const [offices, setOffices] = useState<Office[]>([]);
  const [officesLoaded, setOfficesLoaded] = useState(false);
  const [github, setGithub] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    void api.get<{items: Office[] }>("/api/marketplace/offices")
      .then((officeData) => setOffices(officeData.items))
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setOfficesLoaded(true));
    void api.get<{github_url: string | null}>("/api/marketplace/config")
      .then((config) => setGithub(config.github_url))
      .catch((reason) => setError(errorText(reason)));
  }, []);
  const contactPhone = "+7 707 511 0430";
  const contactTelegram = "https://t.me/bekontixrs";
  const shareUrl = ["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? "https://github.com/Men701/SMART-EYE"
    : `${window.location.origin}/contacts`;
  const shareText = `SmartEye байланысы: ${contactPhone}, Telegram: @bekontixrs.`;
  const telegramShare = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
  const whatsappShare = `https://api.whatsapp.com/send?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
  return <Shell><main className="contacts-page"><div className="form-intro"><span className="eyebrow">БІЗБЕН БАЙЛАНЫСЫҢЫЗ</span><h1>Кеңес беру кеңселері</h1><p>Кеңес немесе жеке ұсыныс алу үшін жақын кеңсеге хабарласыңыз.</p></div>
    {error && <div className="form-message error">{error}</div>}
    <div className="office-grid">{offices.map((office) => {
      const delta = 0.012;
      const bbox = [office.longitude-delta, office.latitude-delta, office.longitude+delta, office.latitude+delta].join(",");
      const map = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&marker=${office.latitude},${office.longitude}`;
      const directions = `https://www.openstreetmap.org/?mlat=${office.latitude}&mlon=${office.longitude}#map=16/${office.latitude}/${office.longitude}`;
      return <article className="office-card" key={office.id}><div className="office-map"><iframe title={`${office.name} картасы`} src={map} loading="lazy" referrerPolicy="no-referrer" /></div>
        <div className="office-info"><span className="eyebrow">КЕҢЕС БЕРУ ОРНЫ</span><h2>{office.name}</h2><p>{office.address}</p>
          <a href={`tel:${contactPhone.replace(/[^+\d]/g, "")}`}>☎ {contactPhone}</a>
          {office.email?.trim() && <a href={`mailto:${office.email}`}>✉ {office.email}</a>}
          <a className="text-link" href={directions} target="_blank" rel="noreferrer">Картадан ашу ↗</a></div></article>;
    })}</div>
    {officesLoaded && offices.length === 0 && <div className="empty-state">Кеңсе ақпараты әзірге қолжетімсіз.</div>}
    <div className="github-card"><div><span className="eyebrow">БАСТАПҚЫ КОД</span><h2>SmartEye GitHub репозиторийі</h2><p>{github ? "Жобаның кодын және іске қосу нұсқаулығын қараңыз." : "GitHub-қа жариялаған соң репозиторий адресін конфигурацияға енгізіңіз."}</p></div>
      {github ? <a className="shop-button shop-button-dark" href={github} target="_blank" rel="noreferrer">GitHub-ты ашу ↗</a> : <span className="github-pending">Сілтеме кейін қосылады</span>}</div>
    <section className="detail-panel" style={{ marginTop: 24 }}><span className="eyebrow">РЕСМИ БАЙЛАНЫС ЖӘНЕ ӘЛЕУМЕТТІК ЖЕЛІЛЕР</span><h2>SmartEye-мен хабарласыңыз</h2>
      <p className="small-muted">Қоңырау шалыңыз, Telegram-ға жазыңыз немесе SmartEye сілтемесін бөлісіңіз.</p>
      <div className="row wrap" style={{ marginTop: 16 }}>
        <a className="shop-button shop-button-primary" href={`tel:${contactPhone.replace(/[^+\d]/g, "")}`}>☎ {contactPhone}</a>
        <a className="shop-button shop-button-outline" href={contactTelegram} target="_blank" rel="noreferrer">Telegram · @bekontixrs ↗</a>
        <a className="shop-button shop-button-primary" href={telegramShare} target="_blank" rel="noreferrer">Telegram арқылы бөлісу ↗</a>
        <a className="shop-button shop-button-outline" href={whatsappShare} target="_blank" rel="noreferrer">WhatsApp арқылы бөлісу ↗</a>
      </div>
    </section>
  </main></Shell>;
}

function AccountPage() {
  const { account, ready } = React.useContext(AccountContext);
  if (!ready) return <Shell><main className="narrow-page"><div className="empty-state">Профиль жүктеліп жатыр…</div></main></Shell>;
  if (!account) return <Navigate to="/login" replace />;
  return <Shell><main className="account-page"><span className="eyebrow">ЖЕКЕ ПРОФИЛЬ</span><h1>Қош келдіңіз, {account.full_name}</h1>
    <div className="account-card"><div><span>Аты-жөні</span><strong>{account.full_name}</strong></div><div><span>Email</span><strong>{account.email}</strong></div><div><span>Рөлі</span><strong>{account.role === "customer" ? "Пайдаланушы" : account.role}</strong></div></div>
    <div className="row wrap"><Link to="/survey" className="shop-button shop-button-primary">Сауалнамаға жауап беру</Link><Link to="/catalog" className="shop-button shop-button-outline">Қызметтер каталогы</Link></div>
  </main></Shell>;
}

function PublicApp() {
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { let alive = true; api.get<{user: Account}>("/api/auth/me")
    .then((result) => { if (alive) setAccount(result.user); }).catch(() => { if (alive) setAccount(null); }).finally(() => { if (alive) setReady(true); });
    return () => { alive = false; }; }, []);
  return <AccountContext.Provider value={{ account, ready, setAccount }}><BrowserRouter>
    <Routes><Route path="/" element={<Navigate to="/catalog" replace />} /><Route path="/catalog" element={<CatalogPage />} />
      <Route path="/products/:slug" element={<ProductPage />} /><Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} /><Route path="/survey" element={<SurveyPage />} />
      <Route path="/contacts" element={<ContactsPage />} /><Route path="/account" element={<AccountPage />} />
      <Route path="*" element={<Navigate to="/catalog" replace />} /></Routes>
  </BrowserRouter></AccountContext.Provider>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><Providers><PublicApp /></Providers></React.StrictMode>);
