import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import "../shared/theme.css";
import { api, ApiError, Me } from "../shared/api";
import { Badge, Icon, Providers, Skeleton, useI18n, useTheme, useToast } from "../shared/ui";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Events from "./pages/Events";
import EventDetail from "./pages/EventDetail";
import Items from "./pages/Items";
import Inventory from "./pages/Inventory";
import ItemDetail from "./pages/ItemDetail";
import Cases from "./pages/Cases";
import Cameras from "./pages/Cameras";
import Users from "./pages/Users";
import Audit from "./pages/Audit";
import Settings from "./pages/Settings";
import { CustomersAdmin, MarketProducts, OfficesAdmin, SurveysAdmin } from "./pages/MarketAdmin";
import ProjectPassport from "./pages/ProjectPassport";

type AuthState = { me: Me | null; loading: boolean; refresh: () => Promise<void>; logout: () => Promise<void> };
const AuthCtx = createContext<AuthState>({ me: null, loading: true, refresh: async () => {}, logout: async () => {} });
export const useAuth = () => useContext(AuthCtx);

function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      const data = await api.get<Me>("/api/auth/me");
      setMe(data);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);
  const logout = useCallback(async () => {
    try { await api.post("/api/auth/logout"); } catch { /* ignore */ }
    setMe(null);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return <AuthCtx.Provider value={{ me, loading, refresh, logout }}>{children}</AuthCtx.Provider>;
}

const NAV = [
  { to: "/dashboard", icon: "dashboard", key: "nav.dashboard", roles: ["owner", "manager", "cashier", "guard"] },
  { to: "/events", icon: "events", key: "nav.events", roles: ["owner", "manager", "cashier", "guard"] },
  { to: "/items", icon: "items", key: "nav.items", roles: ["owner", "manager", "cashier", "guard"] },
  { to: "/inventory", icon: "items", key: "nav.inventory", roles: ["owner", "manager", "cashier", "guard"] },
  { to: "/cases", icon: "cases", key: "nav.cases", roles: ["owner", "manager"] },
  { to: "/cameras", icon: "camera", key: "nav.cameras", roles: ["owner", "manager", "cashier", "guard"] },
  { to: "/users", icon: "users", key: "nav.users", roles: ["owner", "manager"] },
  { to: "/catalog-products", icon: "items", key: "nav.catalog", roles: ["owner", "manager"] },
  { to: "/offices", icon: "camera", key: "nav.offices", roles: ["owner", "manager"] },
  { to: "/customers", icon: "users", key: "nav.customers", roles: ["owner", "manager"] },
  { to: "/surveys", icon: "cases", key: "nav.surveys", roles: ["owner", "manager"] },
  { to: "/project-profile", icon: "lab", key: "nav.project", roles: ["owner"] },
  { to: "/audit", icon: "audit", key: "nav.audit", roles: ["owner", "manager"] },
  { to: "/settings", icon: "settings", key: "nav.settings", roles: ["owner", "manager", "cashier", "guard"] },
];

function Layout({ children }: { children: React.ReactNode }) {
  const { me, logout } = useAuth();
  const { t } = useI18n();
  const { theme, toggle } = useTheme();
  const [unacked, setUnacked] = useState(0);
  const nav = useNavigate();

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await api.get<{ unacked: number }>("/api/events?need_ack=true&limit=1");
        if (alive) setUnacked(r.unacked ?? 0);
      } catch { /* ignore */ }
    };
    void load();
    const id = window.setInterval(load, 20000);
    return () => { alive = false; window.clearInterval(id); };
  }, []);

  const role = me?.user.role ?? "guard";
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand-mark">
          <div className="brand-logo"><Icon name="shield" size={19} /></div>
          <div>
            <div className="brand-name">SmartEye</div>
            <div className="brand-sub">{t("lab.primary")} · KZ</div>
          </div>
        </div>
        <nav className="nav">
          {NAV.filter((n) => n.roles.includes(role)).map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => (isActive ? "active" : "")}>
              <Icon name={n.icon} />
              <span>{t(n.key)}</span>
              {n.to === "/events" && unacked > 0 && <span className="badge-count num">{unacked}</span>}
            </NavLink>
          ))}
          <a href="/lab/" target="_blank" rel="noreferrer"><Icon name="db" /><span>{t("nav.lab")}</span></a>
          <a href="/find/astana-1" target="_blank" rel="noreferrer"><Icon name="external" /><span>{t("nav.portal")}</span></a>
          <a href="/catalog" target="_blank" rel="noreferrer"><Icon name="external" /><span>Ашық каталог</span></a>
        </nav>
        <div className="spacer" />
        <div className="col" style={{ gap: 6 }}>
          <div className="row" style={{ padding: "6px 8px" }}>
            <div className="grow">
              <div className="small" style={{ fontWeight: 650 }}>{me?.user.full_name}</div>
              <div className="tiny faint">{t(`u.${me?.user.role ?? ""}`)} · {me?.user.email}</div>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" style={{ justifyContent: "flex-start" }} onClick={() => { void logout(); nav("/"); }}>
            <Icon name="logout" size={16} /> {t("c.logout")}
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="row grow" style={{ gap: 8, minWidth: 0 }}>
            <span className="small muted nowrap" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{me?.store?.name}</span>
            <Badge tone="muted">{me?.store?.tz}</Badge>
            {unacked > 0 && <Badge tone="danger" dot>{unacked} {t("ev.needAck")}</Badge>}
          </div>
          <div className="row" style={{ gap: 4 }}>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle} aria-label="theme">
              <Icon name={theme === "dark" ? "sun" : "moon"} size={16} />
            </button>
          </div>
        </header>
        <div className="content">{children}</div>
      </div>
    </div>
  );
}

function Gate() {
  const { me, loading, refresh } = useAuth();
  if (loading) {
    return (
      <div className="content" style={{ padding: 40 }}>
        <Skeleton h={28} w={220} /><div style={{ height: 12 }} />
        <Skeleton h={120} />
      </div>
    );
  }
  if (!me) return <Login onSuccess={refresh} />;
  if (me.user.role === "customer") return <CustomerRedirect />;
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/events" element={<Events />} />
        <Route path="/events/:id" element={<EventDetail />} />
        <Route path="/items" element={<Items />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/items/:id" element={<ItemDetail />} />
        <Route path="/cases" element={<Cases />} />
        <Route path="/cameras" element={<Cameras />} />
        <Route path="/users" element={<Users />} />
        <Route path="/catalog-products" element={<AdminOnly><MarketProducts /></AdminOnly>} />
        <Route path="/offices" element={<AdminOnly><OfficesAdmin /></AdminOnly>} />
        <Route path="/customers" element={<AdminOnly><CustomersAdmin /></AdminOnly>} />
        <Route path="/surveys" element={<AdminOnly><SurveysAdmin /></AdminOnly>} />
        <Route path="/project-profile" element={<OwnerOnly><ProjectPassport /></OwnerOnly>} />
        <Route path="/audit" element={<Audit />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Layout>
  );
}

function AdminOnly({ children }: { children: React.ReactNode }) {
  const { me } = useAuth();
  return me && ["owner", "manager"].includes(me.user.role) ? <>{children}</> : <Navigate to="/dashboard" replace />;
}

function OwnerOnly({ children }: { children: React.ReactNode }) {
  const { me } = useAuth();
  return me?.user.role === "owner" ? <>{children}</> : <Navigate to="/dashboard" replace />;
}

function CustomerRedirect() {
  useEffect(() => { window.location.replace("/account"); }, []);
  return <div className="center" style={{ minHeight: "100vh" }}>Клиент профилі ашылуда…</div>;
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Providers>
      <AuthProvider>
        <BrowserRouter basename="/app">
          <Gate />
        </BrowserRouter>
      </AuthProvider>
    </Providers>
  </React.StrictMode>
);
