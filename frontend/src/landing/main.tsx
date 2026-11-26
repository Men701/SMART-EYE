import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import AiSimulator from "./AiSimulator";
import "../shared/theme.css";
import { Icon, Providers, useI18n } from "../shared/ui";

const DEMO_EVENTS = [
  { title: "Төлем расталмаған", location: "Касса 2 · демо", badge: "ТЕКСЕРУ", color: "#F87171" },
  { title: "Сөре аймағын тексеру", location: "Сөре 3 · демо", badge: "ЖАҢА", color: "#F87171" },
  { title: "Шығыс аймағын тексеру", location: "Кіреберіс · демо", badge: "ҚАРАЛДЫ", color: "#22C55E" },
  { title: "Қолмен тексеру аяқталды", location: "Оператор · демо", badge: "ЖАБЫЛДЫ", color: "#2DD4BF" },
] as const;

type DemoEvent = (typeof DEMO_EVENTS)[number] & { id: number };

function Hero() {
  const { t } = useI18n();
  return (
    <section className="lp-hero">
      <div className="lp-wrap">
        <div className="lp-hero-grid">
        <div className="lp-hero-copy">
          <span className="lp-kicker"><span className="badge brand" style={{ background: "rgba(45,212,191,.14)" }}>MVP</span> {t("l.kicker")}</span>
          <h1 className="lp-h1" style={{ marginTop: 18 }}>{t("l.h1")}</h1>
          <p className="lp-lead">{t("l.lead")}</p>
          <div className="lp-cta">
            <a className="btn btn-lg btn-ghost" href="/catalog" style={{ color: "#AAB8C3" }}>Қызметтер каталогы</a>
            <a className="btn btn-lg btn-ghost" href="#ai-demo" style={{ color: "#AAB8C3" }}>ИИ демо сценарийі</a>
            <a className="btn btn-primary btn-lg" href="/find/astana-1">{t("l.cta1")} <Icon name="chevron" size={17} /></a>
            <a className="btn btn-lg" href="/app/" style={{ background: "transparent", borderColor: "#33404F", color: "#E6EAF0" }}>
              {t("l.cta2")}
            </a>
          </div>
          <a className="lp-lab-link" href="/lab/">LAB 10 · репликация</a>
        </div>

        <StoreScene />
        </div>

        <div
        className="lp-shot"
        onPointerMove={(event: React.PointerEvent<HTMLDivElement>) => {
          if (event.pointerType !== "mouse") return;
          const bounds = event.currentTarget.getBoundingClientRect();
          event.currentTarget.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
          event.currentTarget.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
        }}
        onPointerLeave={(event: React.PointerEvent<HTMLDivElement>) => {
          event.currentTarget.style.removeProperty("--spot-x");
          event.currentTarget.style.removeProperty("--spot-y");
        }}
        >
        <div className="lp-shot-bar">
          <span className="lp-dot" /><span className="lp-dot" /><span className="lp-dot" />
          <span className="tiny" style={{ marginLeft: 8, color: "#7C8798" }}>app.smarteye.kz/dashboard</span>
          <span className="lp-demo-label">ДЕМО · ҮЛГІ ДЕРЕК</span>
        </div>
        <Shot />
        </div>
        <p className="lp-demo-note">Көрсетілім мысал деректермен жасалған. Нақты камера ағыны, касса немесе POS талдауы қосылғанын білдірмейді.</p>
      </div>
    </section>
  );
}

function StoreScene() {
  return (
    <figure className="lp-scene">
      <figcaption className="lp-scene-head">
        <span>ДҮКЕНДЕГІ ОҚИҒА ЖОЛЫ</span>
        <span className="lp-scene-tag"><span /> ИЛЛЮСТРАЦИЯ</span>
      </figcaption>
      <svg className="lp-scene-svg" viewBox="0 0 520 300" role="img" aria-labelledby="lp-scene-title lp-scene-description">
        <title id="lp-scene-title">Дүкендегі оқиғаны тексеру көрінісі</title>
        <desc id="lp-scene-description">Бет-бейнесі көрсетілмеген сұлба, сөре аймағы және оператор тексеретін демо ескертуі.</desc>
        <defs>
        <linearGradient id="lp-scene-bg" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#111B24" />
          <stop offset="1" stopColor="#0B1118" />
        </linearGradient>
        <linearGradient id="lp-scene-track" x1="0" x2="1">
          <stop offset="0" stopColor="#2DD4BF" stopOpacity=".14" />
          <stop offset=".55" stopColor="#2DD4BF" stopOpacity=".8" />
          <stop offset="1" stopColor="#2DD4BF" stopOpacity=".14" />
        </linearGradient>
        </defs>
        <rect x="1" y="1" width="518" height="298" rx="14" fill="url(#lp-scene-bg)" stroke="#24323D" />
        <path d="M22 236H498M22 180H498M22 124H498" stroke="#1B2832" strokeDasharray="3 8" />
        <rect x="28" y="34" width="158" height="27" rx="7" fill="#15242B" stroke="#24534F" />
        <text x="40" y="52" fill="#8DE8D8" fontSize="11" fontWeight="600">СӨРЕ АЙМАҒЫ</text>
        <rect x="28" y="72" width="158" height="26" rx="5" fill="#151D25" stroke="#27343E" />
        <path d="M42 84h20m10 0h24m10 0h22m10 0h22M42 91h28m10 0h20m10 0h24m10 0h18" stroke="#36434C" strokeWidth="3" strokeLinecap="round" />
        <rect x="304" y="207" width="105" height="48" rx="9" fill="#141E27" stroke="#2B3944" />
        <rect x="315" y="218" width="25" height="19" rx="4" fill="#20343A" stroke="#2DD4BF" strokeOpacity=".45" />
        <text x="348" y="230" fill="#B5C2CC" fontSize="11">КАССА</text>
        <text x="348" y="244" fill="#687887" fontSize="9">қолмен тексеру</text>
        <path d="M456 223v38m-9-29 9-9 9 9" fill="none" stroke="#60717F" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="434" y="278" fill="#748390" fontSize="9">ШЫҒУ</text>
        <path d="M80 213C94 158 130 145 179 158S256 191 284 205s90 26 150 9" fill="none" stroke="url(#lp-scene-track)" strokeWidth="2" strokeDasharray="5 7" />
        <circle cx="117" cy="169" r="31" fill="#2DD4BF" fillOpacity=".06" className="lp-scene-zone" />
        <g className="lp-scene-person" transform="translate(80 213)">
        <circle cy="-24" r="8" fill="#AEBCC8" />
        <path d="M0-14c-8 0-12 5-12 12v18h24V-2c0-7-4-12-12-12Z" fill="#8194A2" />
        <path d="m-8 15-6 22m22-22 6 22" stroke="#8194A2" strokeWidth="7" strokeLinecap="round" />
        <rect x="-20" y="-39" width="40" height="81" rx="6" fill="none" stroke="#2DD4BF" strokeWidth="1.5" strokeDasharray="5 4" className="lp-scene-box" />
        <path d="M-19-30h8m-8 0v8m38-8h-8m8 0v8m-38 62h8m-8 0v-8m38 8h-8m8 0v-8" fill="none" stroke="#7BF1DF" strokeWidth="1.5" />
        </g>
        <path d="M25 121h470" stroke="#26353F" />
        <g className="lp-scene-alert">
        <rect x="278" y="32" width="212" height="58" rx="11" fill="#25191C" stroke="#7E3D43" />
        <circle cx="296" cy="51" r="4" fill="#F87171" />
        <text x="308" y="55" fill="#FFC0C0" fontSize="11" fontWeight="700">ТЕКСЕРУ ҚАЖЕТ</text>
        <text x="294" y="74" fill="#A7B3BE" fontSize="10">Оқиға операторға жіберілді</text>
        </g>
        <g className="lp-scene-review">
        <rect x="278" y="32" width="212" height="58" rx="11" fill="#13241F" stroke="#28624F" />
        <circle cx="296" cy="51" r="4" fill="#34D399" />
        <text x="308" y="55" fill="#A9F3CF" fontSize="11" fontWeight="700">ҚОЛМЕН ТЕКСЕРІЛДІ</text>
        <text x="294" y="74" fill="#A7B3BE" fontSize="10">Демо сценарий · оператор</text>
        </g>
        <rect x="25" y="114" width="470" height="2" rx="1" fill="#2DD4BF" opacity=".42" className="lp-scene-scan" />
      </svg>
      <p className="lp-scene-note">Бет-бейнесіз демо көрінісі · шешімді оператор қабылдайды</p>
    </figure>
  );
}

function Shot() {
  const [events, setEvents] = useState<DemoEvent[]>(() => [
    { ...DEMO_EVENTS[3], id: 0 },
    { ...DEMO_EVENTS[0], id: 1 },
    { ...DEMO_EVENTS[1], id: 2 },
  ]);
  const [pendingCount, setPendingCount] = useState(4);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionPreference.matches) return;

    const preview = document.querySelector<HTMLElement>(".lp-shot");
    if (!preview) return;

    let isVisible = false;
    let timer: number | undefined;
    let nextEventId = 4;
    const syncPlayback = () => {
      if (!isVisible || document.hidden || motionPreference.matches) {
        if (timer !== undefined) window.clearInterval(timer);
        timer = undefined;
        return;
      }
      if (timer !== undefined) return;

      timer = window.setInterval(() => {
        const event = DEMO_EVENTS[nextEventId % DEMO_EVENTS.length];
        setEvents((current) => [{ ...event, id: nextEventId }, ...current.slice(0, 2)]);
        setPendingCount((current) => current === 3 ? 4 : 3);
        nextEventId += 1;
      }, 4800);
    };
    const observer = "IntersectionObserver" in window
      ? new IntersectionObserver(([entry]) => {
        isVisible = entry.isIntersecting;
        syncPlayback();
      }, { threshold: 0.2 })
      : undefined;
    const handleVisibility = () => syncPlayback();
    const handleMotionPreference = () => syncPlayback();

    observer?.observe(preview);
    if (!observer) {
      isVisible = true;
      syncPlayback();
    }
    document.addEventListener("visibilitychange", handleVisibility);
    motionPreference.addEventListener("change", handleMotionPreference);

    return () => {
      if (timer !== undefined) window.clearInterval(timer);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      motionPreference.removeEventListener("change", handleMotionPreference);
    };
  }, []);

  return (
    <div className="lp-shot-layout">
      <div className="lp-preview-sidebar">
        <div className="row" style={{ gap: 8, marginBottom: 16 }}>
        <div style={{ width: 26, height: 26, borderRadius: 8, background: "linear-gradient(145deg,#2DD4BF,#0EA5A0)" }} />
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700 }}>SmartEye</div>
          <div style={{ fontSize: 9.5, color: "#64748B", letterSpacing: ".08em" }}>БАСҚАРУ ОРТАЛЫҒЫ</div>
        </div>
        </div>
        {["Бақылау тақтасы", "Оқиғалар", "Табылған заттар", "Клиент өтінімдері", "Камералар"].map((x, i) => (
          <div key={x} style={{
            display: "flex", alignItems: "center", gap: 8, padding: "7px 8px", borderRadius: 8, fontSize: 11.5,
            color: i === 1 ? "#2DD4BF" : "#98A2B3", background: i === 1 ? "#10312F" : "transparent", marginBottom: 2,
          }}>
            <span style={{ width: 5, height: 5, borderRadius: 9, background: "currentColor", opacity: .7 }} />{x}
            {i === 1 && <span style={{ marginLeft: "auto", background: "#2E1113", color: "#F87171", fontSize: 9, padding: "1px 5px", borderRadius: 9 }}>3</span>}
          </div>
        ))}
      </div>
      <div className="lp-preview-main">
        <div className="lp-stat-grid">
          {[
            { l: "КҮТІП ТҰРҒАН", v: pendingCount, c: "#F87171" },
            { l: "БҮГІНГІ ОҚИҒА", v: "8", c: "#E6EAF0" },
            { l: "САҚТАУДАҒЫ ЗАТ", v: "7", c: "#E6EAF0" },
            { l: "АШЫҚ ӨТІНІМ", v: "2", c: "#E6EAF0" },
          ].map((s) => (
            <div key={s.l} className="lp-preview-stat">
              <div className="lp-preview-stat-label">{s.l}</div>
              <div className="lp-preview-stat-value" style={{ color: s.c }}>
                {s.l === "КҮТІП ТҰРҒАН" ? <span key={pendingCount} className="lp-count-change">{s.v}</span> : s.v}
              </div>
            </div>
          ))}
        </div>
        <div className="lp-event-list">
          {events.map((event, index) => (
            <div key={event.id} className={`lp-event-row${index === 0 && event.id >= 3 ? " lp-event-row-new" : ""}`}>
              <div className="lp-event-thumb" aria-hidden="true" />
              <div style={{ flex: 1 }}>
                <div className="lp-event-title">{event.title}</div>
                <div className="lp-event-meta">{event.location}</div>
              </div>
              <span className={index === 0 && event.id >= 3 ? "lp-live-badge" : undefined} style={{ fontSize: 9, fontWeight: 700, color: event.color, border: `1px solid ${event.color}55`, background: `${event.color}18`, padding: "2px 7px", borderRadius: 9 }}>{event.badge}</span>
            </div>
          ))}
        </div>
        <div className="lp-audit-line">
          <span className="lp-audit-dot" />
          🔒 Түпнұсқа қорғалған · бұлыңғырлау серверде · әрекеттер аудит журналында
        </div>
      </div>
    </div>
  );
}

function Features() {
  const { t } = useI18n();
  const items = [
    { i: "shield", h: t("l.f1"), d: t("l.f1d"), tone: "#0F766E", bg: "#CCFBF1" },
    { i: "eye", h: t("l.f2"), d: t("l.f2d"), tone: "#1D4ED8", bg: "#DBEAFE" },
    { i: "clock", h: t("l.f3"), d: t("l.f3d"), tone: "#B45309", bg: "#FEF3C7" },
    { i: "wifi", h: t("l.f4"), d: t("l.f4d"), tone: "#B91C1C", bg: "#FEE2E2" },
  ];
  return (
    <div className="lp-grid">
      {items.map((f) => (
        <div key={f.h} className="lp-card" data-reveal>
          <div style={{ width: 38, height: 38, borderRadius: 11, background: f.bg, color: f.tone, display: "grid", placeItems: "center" }}>
            <Icon name={f.i} size={19} />
          </div>
          <h3 style={{ marginTop: 12 }}>{f.h}</h3>
          <p style={{ marginTop: 6, fontSize: 13.5, color: "#475569", lineHeight: 1.55 }}>{f.d}</p>
        </div>
      ))}
    </div>
  );
}

function Calculator() {
  const { t } = useI18n();
  const [cameras, setCameras] = useState(6);
  const [shrink, setShrink] = useState(1.2);
  const monthly = Math.round(cameras * shrink * 1000 * 1000 / 10); // өрескел бағалау, ₸
  return (
    <div className="lp-card" style={{ padding: 22 }}>
      <h3>{t("l.calc")}</h3>
      <div className="grid k2" style={{ gap: 14, marginTop: 14 }}>
        <div>
          <label className="tiny faint" style={{ fontWeight: 700 }}>Камера саны: {cameras}</label>
          <input type="range" min={2} max={24} value={cameras} onChange={(e) => setCameras(+e.target.value)} style={{ width: "100%", accentColor: "#0F766E" }} />
        </div>
        <div>
          <label className="tiny faint" style={{ fontWeight: 700 }}>Айлық жоғалту (млн ₸): {shrink}</label>
          <input type="range" min={0.2} max={5} step={0.1} value={shrink} onChange={(e) => setShrink(+e.target.value)} style={{ width: "100%", accentColor: "#0F766E" }} />
        </div>
      </div>
      <div style={{ marginTop: 14 }}>
        <div className="tiny faint">Болжамды айлық үнем</div>
        <div className="lp-price" style={{ color: "#0F766E" }}>{new Intl.NumberFormat("ru-KZ").format(monthly)} ₸</div>
        <p className="tiny faint" style={{ marginTop: 6 }}>{t("l.calc.note")}</p>
      </div>
    </div>
  );
}

function Landing() {
  const { t } = useI18n();

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".lp");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const updateDocumentVisibility = () => root.classList.toggle("lp-document-hidden", document.hidden);
    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    const revealVisible = () => {
      const threshold = window.innerHeight * 0.92;
      targets.forEach((target) => {
        if (target.getBoundingClientRect().top < threshold) target.classList.add("is-visible");
      });
    };
    updateDocumentVisibility();
    revealVisible();
    root.classList.add("lp-motion-ready");
    window.addEventListener("scroll", revealVisible, { passive: true });
    window.addEventListener("resize", revealVisible);
    document.addEventListener("visibilitychange", updateDocumentVisibility);

    return () => {
      window.removeEventListener("scroll", revealVisible);
      window.removeEventListener("resize", revealVisible);
      document.removeEventListener("visibilitychange", updateDocumentVisibility);
      root.classList.remove("lp-motion-ready");
      root.classList.remove("lp-document-hidden");
    };
  }, []);

  return (
    <div className="lp">
      <nav className="lp-nav">
        <div className="row" style={{ gap: 9 }}>
          <div style={{ width: 28, height: 28, borderRadius: 9, background: "linear-gradient(145deg,#2DD4BF,#0EA5A0)" }} />
          <span style={{ fontWeight: 700, letterSpacing: "-.02em" }}>SmartEye</span>
        </div>
        <div className="row grow" style={{ gap: 18, justifyContent: "center" }}>
          <a href="#product" className="small" style={{ color: "#98A2B3" }}>{t("l.nav.product")}</a>
          <a href="#security" className="small" style={{ color: "#98A2B3" }}>{t("l.nav.security")}</a>
          <a href="#pricing" className="small" style={{ color: "#98A2B3" }}>{t("l.nav.pricing")}</a>
          <a href="/catalog" className="small" style={{ color: "#98A2B3" }}>Қызметтер</a>
          <a href="/contacts" className="small" style={{ color: "#98A2B3" }}>Байланыс</a>
          <a href="/lab/" className="small" style={{ color: "#98A2B3" }}>LAB 10</a>
        </div>
        <a className="btn btn-sm" href="/app/" style={{ background: "#151A22", borderColor: "#33404F", color: "#E6EAF0" }}>{t("l.nav.login")}</a>
      </nav>

      <Hero />
      <AiSimulator />

      <div className="lp-light" id="product">
        <div className="lp-wrap">
          <h2 className="lp-h2" data-reveal>{t("l.secTitle").replace("қосымша емес", "әдепкі")}</h2>
          <p data-reveal style={{ marginTop: 10, color: "#475569", maxWidth: 660, fontSize: 15 }}>{t("l.secLead")}</p>
          <div style={{ height: 26 }} />
          <Features />
          <div style={{ height: 18 }} />
          <div data-reveal><Calculator /></div>
        </div>
      </div>

      <section className="lp-section" id="security">
        <div className="lp-wrap">
          <h2 className="lp-h2" data-reveal>{t("l.portTitle")}</h2>
          <p className="lp-lead" data-reveal>{t("l.portLead")}</p>
          <div className="grid k3" style={{ gap: 14, marginTop: 24 }}>
            {[
              { n: "1", h: "Санат", d: "Бір экран — бір сұрақ. Үлкен батырмалар." },
              { n: "2", h: "Уақыт", d: "«Бүгін / кеше / шамамен 14:00–16:00»." },
              { n: "3", h: "Растау", d: "WhatsApp — тегін, SMS-pumping қаупі жоқ." },
            ].map((s) => (
              <div key={s.n} className="lp-card" data-reveal style={{ background: "#151A22", borderColor: "#232B37", color: "#E6EAF0" }}>
                <div className="badge brand" style={{ background: "rgba(45,212,191,.14)" }}>{s.n}</div>
                <h3 style={{ marginTop: 10 }}>{s.h}</h3>
                <p style={{ marginTop: 6, fontSize: 13.5, color: "#98A2B3" }}>{s.d}</p>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 22 }}>
            <a className="btn btn-primary btn-lg" href="/find/astana-1">{t("l.cta1")} <Icon name="chevron" size={17} /></a>
          </div>
        </div>
      </section>

      <div className="lp-light" id="pricing">
        <div className="lp-wrap">
          <h2 className="lp-h2" data-reveal>{t("l.priceTitle")}</h2>
          <p data-reveal style={{ marginTop: 10, color: "#475569" }}>{t("l.priceLead")}</p>
          <div className="lp-grid" style={{ marginTop: 24 }}>
            {[
              { n: "Пилот", p: "0 ₸", d: "1 дүкен, 4 камера, 30 күн. Деректер толық өшіріледі." },
              { n: "Store", p: "39 000 ₸/ай", d: "8 камераға дейін, шексіз зат, клиент порталы." },
              { n: "Chain", p: "Келісім бойынша", d: "Көп дүкен, whitelabel, POS интеграциясы." },
            ].map((p) => (
              <div key={p.n} className="lp-card" data-reveal>
                <div className="tiny faint" style={{ fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase" }}>{p.n}</div>
                <div className="lp-price" style={{ marginTop: 6 }}>{p.p}</div>
                <p style={{ marginTop: 8, fontSize: 13.5, color: "#475569" }}>{p.d}</p>
              </div>
            ))}
          </div>
          <p className="tiny faint" style={{ marginTop: 16 }}>
            Баға — демо-стенд үшін иллюстрация. Нақты шарт пилоттан кейін.
          </p>
        </div>
      </div>

      <footer className="lp-foot">
        <div className="lp-wrap row wrap" style={{ gap: 12 }}>
          <span className="grow">{t("l.foot")}</span>
          <a href="/app/" style={{ color: "#98A2B3" }}>app.smarteye.kz</a>
          <a href="/find/astana-1" style={{ color: "#98A2B3" }}>find.smarteye.kz</a>
          <a href="/catalog" style={{ color: "#98A2B3" }}>Қызметтер</a>
          <a href="/contacts" style={{ color: "#98A2B3" }}>Байланыс</a>
          <a href="/lab/" style={{ color: "#98A2B3" }}>LAB 10</a>
          <a href="/api/docs" style={{ color: "#98A2B3" }}>OpenAPI</a>
        </div>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Providers>
      <Landing />
    </Providers>
  </React.StrictMode>
);
