import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { detectLang, Lang, translate } from "./i18n";

// ---------------- theme ----------------
type Theme = "light" | "dark";
const ThemeCtx = createContext<{ theme: Theme; toggle: () => void }>({ theme: "dark", toggle: () => {} });

export function useTheme() { return useContext(ThemeCtx); }

function ThemeProvider({ children, forced }: { children: React.ReactNode; forced?: Theme }) {
  const [theme, setTheme] = useState<Theme>(() => {
    if (forced) return forced;
    const saved = localStorage.getItem("se_theme") as Theme | null;
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (!forced) localStorage.setItem("se_theme", theme);
  }, [theme, forced]);
  const value = useMemo(() => ({ theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) }), [theme]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

// ---------------- i18n ----------------
type I18n = { lang: Lang; t: (k: string, vars?: Record<string, string | number>) => string };
const I18nCtx = createContext<I18n>({ lang: "kk", t: (k) => k });
export function useI18n() { return useContext(I18nCtx); }
export function useT() { return useContext(I18nCtx).t; }

function I18nProvider({ children }: { children: React.ReactNode }) {
  const lang = detectLang();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const value = useMemo<I18n>(() => ({
    lang,
    t: (k, vars) => translate(lang, k, vars),
  }), [lang]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

// ---------------- toasts ----------------
type Toast = { id: number; text: string; tone?: "ok" | "danger" | "warn" | "info"; action?: { label: string; onClick: () => void } };
const ToastCtx = createContext<{ push: (t: Omit<Toast, "id">) => void }>({ push: () => {} });
export function useToast() { return useContext(ToastCtx); }

function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { ...t, id }]);
    window.setTimeout(() => setItems((prev) => prev.filter((i) => i.id !== id)), t.action ? 7000 : 4200);
  }, []);
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.tone ?? "ok"}`}>
            <span className="grow small">{t.text}</span>
            {t.action && (
              <button className="btn btn-sm btn-ghost" onClick={() => { t.action!.onClick(); setItems((p) => p.filter((i) => i.id !== t.id)); }}>
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function Providers({ children, theme }: { children: React.ReactNode; theme?: Theme }) {
  return (
    <ThemeProvider forced={theme}>
      <I18nProvider>
        <ToastProvider>{children}</ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

// ---------------- icons ----------------
const PATHS: Record<string, string> = {
  dashboard: "M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z",
  events: "M12 8v4l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
  items: "M4 7h16l-1.5 12.5a2 2 0 0 1-2 1.5H7.5a2 2 0 0 1-2-1.5L4 7Zm4 0V5a4 4 0 0 1 8 0v2",
  cases: "M8 4h8a2 2 0 0 1 2 2v14l-6-3-6 3V6a2 2 0 0 1 2-2Z",
  camera: "M3 8.5A2.5 2.5 0 0 1 5.5 6h9A2.5 2.5 0 0 1 17 8.5v7A2.5 2.5 0 0 1 14.5 18h-9A2.5 2.5 0 0 1 3 15.5v-7Zm14 2 4-2.5v8L17 13.5",
  users: "M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20M9.5 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM21 20v-1.5a4 4 0 0 0-3-3.9M16.5 3.6a3.5 3.5 0 0 1 0 6.8",
  audit: "M9 5h10M9 12h10M9 19h10M5 5h.01M5 12h.01M5 19h.01",
  lab: "M6 3h12M9 3v6l-4.5 8A2 2 0 0 0 6.3 20h11.4a2 2 0 0 0 1.8-3L15 9V3M7.5 14h9",
  settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8-3.5a8 8 0 0 0-.1-1.2l2-1.5-2-3.5-2.3 1a8 8 0 0 0-2-1.2L15.2 3H8.8l-.4 2.6a8 8 0 0 0-2 1.2l-2.3-1-2 3.5 2 1.5A8 8 0 0 0 4 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.5 2.3-1a8 8 0 0 0 2 1.2l.4 2.6h6.4l.4-2.6a8 8 0 0 0 2-1.2l2.3 1 2-3.5-2-1.5c.1-.4.1-.8.1-1.2Z",
  logout: "M15 17l5-5-5-5M20 12H9M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6",
  moon: "M21 13a8.5 8.5 0 1 1-9.9-8.4 6.5 6.5 0 0 0 9.9 8.4Z",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 2v2m0 16v2M4.2 4.2l1.4 1.4m12.8 12.8 1.4 1.4M2 12h2m16 0h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.5-4.5",
  plus: "M12 5v14M5 12h14",
  check: "M20 6 9 17l-5-5",
  x: "M18 6 6 18M6 6l12 12",
  alert: "M12 9v4m0 4h.01M10.3 3.9 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
  clock: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
  shield: "M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10Z",
  chevron: "m9 6 6 6-6 6",
  copy: "M9 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Zm6-2V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2",
  external: "M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  play: "m8 5 11 7-11 7V5Z",
  filter: "M3 5h18l-7 8v6l-4-2v-4L3 5Z",
  refresh: "M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4",
  qr: "M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 3h3v3h-3v-3Zm3-3h3v3h-3v-3Z",
  wifi: "M2 8.8a16 16 0 0 1 20 0M5.5 12.3a11 11 0 0 1 13 0M9 15.8a6 6 0 0 1 6 0M12 19.5h.01",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  db: "M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3Zm8 6c0 1.7-3.6 3-8 3s-8-1.3-8-3m16 6c0 1.7-3.6 3-8 3s-8-1.3-8-3M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6",
  arrowUp: "M12 19V5m0 0-6 6m6-6 6 6",
  trash: "M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12",
};

export function Icon({ name, size = 18, className = "" }: { name: keyof typeof PATHS | string; size?: number; className?: string }) {
  const d = PATHS[name] ?? PATHS.dashboard;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

// ---------------- components ----------------

const CAT_PATH: Record<string, string> = {
  phone: "M7 3.5h10a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Zm3.5 15h3",
  bag: "M6 8h12l-1 12.5h-10L6 8Zm3 0V6a3 3 0 0 1 6 0v2",
  wallet: "M4 8.5h12.5A3.5 3.5 0 0 1 20 12v5.5A3.5 3.5 0 0 1 16.5 21H6a2 2 0 0 1-2-2V8.5Zm0 0V6.5A2 2 0 0 1 6 4.5h9M16 14.5h.01",
  keys: "M15 8.5a3.5 3.5 0 1 0-3.2 3.49L4 19.8V22h2.5v-2H9v-2.5h2.3l1.5-1.5",
  umbrella: "M3 12a9 9 0 0 1 18 0H3Zm9 0v7.5a2.5 2.5 0 0 0 5 0",
  glasses: "M3.5 15a3 3 0 1 0 6 0 3 3 0 0 0-6 0Zm11 0a3 3 0 1 0 6 0 3 3 0 0 0-6 0ZM9.5 15h5M12 8h.01",
  clothes: "M8.5 3.5 12 5.5l3.5-2 4 4-3 2V21H7.5V9.5l-3-2 4-4Z",
  documents: "M6 3h8l4 4v14H6V3Zm8 0v4h4M9 12h6M9 16h6",
  other: "M4 7h16l-1.5 12.5h-13L4 7Zm4 0V5a4 4 0 0 1 8 0v2",
};

export function CatIcon({ category, size = 20 }: { category: string; size?: number }) {
  const d = CAT_PATH[category] ?? CAT_PATH.other;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function Badge({ tone = "muted", children, dot = false }: { tone?: string; children: React.ReactNode; dot?: boolean }) {
  return <span className={`badge ${tone}`}>{dot && <i className="dot" />}{children}</span>;
}

const EVENT_TONE: Record<string, { tone: string; key: string }> = {
  new: { tone: "danger", key: "ev.st.new" },
  confirmed: { tone: "ok", key: "ev.st.confirmed" },
  false_alarm: { tone: "muted", key: "ev.st.false_alarm" },
  resolved: { tone: "info", key: "ev.st.resolved" },
};

export function EventStatusBadge({ status }: { status: string }) {
  const t = useT();
  const map = EVENT_TONE[status] ?? { tone: "muted", key: status };
  return <Badge tone={map.tone} dot>{t(map.key)}</Badge>;
}

const ITEM_TONE: Record<string, string> = {
  detected: "warn", verified: "info", stored: "ok", reserved: "brand",
  returned: "muted", disposed: "muted", transferred: "muted",
};
export function ItemStatusBadge({ status }: { status: string }) {
  const t = useT();
  return <Badge tone={ITEM_TONE[status] ?? "muted"}>{t(`it.st.${status}`)}</Badge>;
}

export function CaseStatusBadge({ status }: { status: string }) {
  const t = useT();
  const tone: Record<string, string> = {
    submitted: "info", in_review: "warn", needs_info: "warn", approved: "ok",
    rejected: "danger", withdrawn: "muted", expired: "muted", handed_over: "brand",
  };
  return <Badge tone={tone[status] ?? "muted"}>{t(`cs.${status}`)}</Badge>;
}

export function Card({ title, right, children, pad = true, className = "" }: {
  title?: React.ReactNode; right?: React.ReactNode; children?: React.ReactNode; pad?: boolean; className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <header className="card-head">
          <div className="card-title grow">{title}</div>
          {right}
        </header>
      )}
      <div className={pad ? "card-body" : ""}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, accent, tone }: {
  label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: boolean;
  tone?: "ok" | "warn" | "danger";
}) {
  const color = tone ? `var(--${tone})` : undefined;
  return (
    <div className={`stat ${accent ? "accent" : ""}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value num" style={color ? { color } : undefined}>{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Modal({ title, children, onClose, footer }: {
  title: string; children: React.ReactNode; onClose: () => void; footer?: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 className="card-title grow">{title}</h2>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="close"><Icon name="x" /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="tbl-empty">
      <div style={{ fontSize: 15, fontWeight: 600, color: "var(--text)" }}>{title}</div>
      {hint && <div className="small muted" style={{ marginTop: 6, maxWidth: 460, marginInline: "auto" }}>{hint}</div>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}

export function Skeleton({ h = 16, w = "100%", style }: { h?: number; w?: number | string; style?: React.CSSProperties }) {
  return <div className="skel" style={{ height: h, width: w, ...style }} />;
}

export function Segmented<T extends string>({ options, value, onChange, ariaLabel }: {
  options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; ariaLabel?: string;
}) {
  return (
    <div className="row" role="tablist" aria-label={ariaLabel}
      style={{ background: "var(--bg-soft)", padding: 3, borderRadius: 10, gap: 2 }}>
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value}
          className="btn btn-sm"
          style={{
            border: "1px solid transparent",
            background: value === o.value ? "var(--card)" : "transparent",
            boxShadow: value === o.value ? "var(--shadow)" : "none",
            color: value === o.value ? "var(--text)" : "var(--muted)",
          }}
          onClick={() => onChange(o.value)}>
          {o.label}{typeof o.count === "number" && <span className="faint num"> {o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
