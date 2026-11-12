import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError, Item } from "../../shared/api";
import { fmtDateTime } from "../../shared/format";
import { Badge, Card, CatIcon, Icon, ItemStatusBadge, Skeleton, useI18n, useToast } from "../../shared/ui";
import { useAuth } from "../main";

type Match = { case_id: number; status: string; score: number };

export default function ItemDetail() {
  const { id } = useParams();
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [item, setItem] = useState<(Item & { matches: Match[]; handover: boolean }) | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canManage = me?.user.role === "owner" || me?.user.role === "manager";

  const load = useCallback(async () => {
    try {
      setItem(await api.get(`/api/items/${id}`));
    } catch (e) {
      setErr(String(e));
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const transition = async (to: string) => {
    try {
      await api.post(`/api/items/${id}/transition`, { to, version: item?.version });
      toast.push({ text: `→ ${to}`, tone: "ok" });
      await load();
    } catch (e) {
      toast.push({
        text: e instanceof ApiError ? e.message : "Заттың күйін өзгерту мүмкін болмады.",
        tone: "danger",
      });
    }
  };

  const togglePublicVisibility = async () => {
    if (!item) return;
    try {
      const updated = await api.post<Item>(`/api/items/${id}/visibility`, {
        public_visible: !item.public_visible,
      });
      setItem((current) => current ? { ...current, ...updated } : current);
      toast.push({ text: updated.public_visible ? t("it.publish") : t("it.unpublish"), tone: "ok" });
    } catch (e) {
      toast.push({
        text: e instanceof ApiError ? e.message : "Жариялау күйін өзгерту мүмкін болмады.",
        tone: "danger",
      });
    }
  };

  const remove = async () => {
    if (!window.confirm("Бұл жазба негізгі серверден жойылады. Жалғастырасыз ба?")) return;
    try {
      await api.del(`/api/items/${id}`);
      toast.push({ text: t("lab.wrote"), tone: "ok" });
      nav("/items");
    } catch (e) {
      toast.push({
        text: e instanceof ApiError
          ? e.status === 409 ? t("it.deleteBlocked") : e.message
          : "Затты жою мүмкін болмады.",
        tone: "danger",
      });
    }
  };

  if (err) return <div className="notice danger"><Icon name="alert" size={16} />{err}</div>;
  if (!item) return <div className="col" style={{ gap: 12 }}><Skeleton h={28} w={280} /><Skeleton h={300} /></div>;

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <button className="btn btn-ghost btn-sm" onClick={() => nav("/items")}><Icon name="chevron" size={15} /> {t("c.back")}</button>
        <div className="grow">
          <h1>{item.title}</h1>
          <div className="row wrap small muted" style={{ gap: 8 }}>
            <span className="row" style={{ gap: 5 }}><CatIcon category={item.category} size={15} />{item.category_label}</span><i className="sep" />
            <span className="mono">LF-{String(item.id).padStart(4, "0")}</span><i className="sep" />
            <span>{item.slot || "—"}</span>
          </div>
        </div>
        <ItemStatusBadge status={item.status} />
      </div>

      <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(280px, 360px)", alignItems: "start" }}>
        <div className="col" style={{ gap: 16 }}>
          <Card title={t("it.secret")} right={<Badge tone="warn"><Icon name="shield" size={12} /> staff</Badge>}>
            <p className="small" style={{ lineHeight: 1.6 }}>{item.secret_hint || "—"}</p>
            <p className="tiny faint" style={{ marginTop: 8 }}>
              Бұл ақпарат клиентке көрсетілмейді. Затты қайтару кезінде қызметкер осы белгілерді тірі сұрайды.
            </p>
          </Card>

          <Card title={t("it.matches")} pad={false}>
            {item.matches.length === 0 ? (
              <div className="tbl-empty small muted">Байланысты өтінім жоқ</div>
            ) : (
              <div className="col" style={{ gap: 0 }}>
                {item.matches.map((m) => (
                  <div key={m.case_id} className="row" style={{ padding: "10px 16px", borderBottom: "1px solid var(--border)" }}>
                    <span className="small grow">Case #{m.case_id}</span>
                    <Badge tone={m.status === "approved" ? "ok" : m.status === "proposed" ? "info" : "muted"}>{m.status}</Badge>
                    <Link className="btn btn-sm btn-ghost" to="/cases">{t("c.open")}</Link>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="card card-pad">
            <div className="row wrap" style={{ gap: 18 }}>
              <div>
                <div className="tiny faint">{t("it.found")}</div>
                <div className="small">{fmtDateTime(item.found_at, lang)}</div>
              </div>
              <div>
                <div className="tiny faint">{t("it.hold")}</div>
                <div className="small">{fmtDateTime(item.hold_until, lang)}</div>
              </div>
              <div>
                <div className="tiny faint">{t("it.public")}</div>
                <div className="small">{item.public_visible ? t("c.yes") : t("c.no")}</div>
              </div>
              <div>
                <div className="tiny faint">version</div>
                <div className="small mono">{item.version}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="col" style={{ gap: 16 }}>
          <Card title={t("c.actions")}>
            <div className="col" style={{ gap: 8 }}>
              {item.allowed_transitions.length === 0 && <p className="small muted">Басқа ауысу жоқ.</p>}
              {item.allowed_transitions.map((to) => (
                <button key={to} className="btn btn-block" disabled={!canManage}
                  onClick={() => void transition(to)}>{t("it.transition")}: {to}</button>
              ))}
              <button className="btn btn-block"
                disabled={!canManage || (!item.public_visible &&
                  (item.status !== "stored" || item.risk_tier !== "normal" || item.category === "documents"))}
                onClick={() => void togglePublicVisibility()}>
                {item.public_visible ? t("it.unpublish") : t("it.publish")}
              </button>
              <p className="tiny muted">{t("it.publicHint")}</p>
              <div className="hr" style={{ margin: "4px 0" }} />
              <a className="btn btn-ghost btn-sm" href={`/api/items/${item.id}/label.svg`} target="_blank" rel="noreferrer">
                <Icon name="qr" size={15} /> {t("it.label")}
              </a>
              <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} disabled={!canManage} onClick={() => void remove()}>
                <Icon name="trash" size={15} /> {t("it.delete")} (негізгі сервер)
              </button>
            </div>
          </Card>
          <div className="notice muted tiny">
            <Icon name="alert" size={15} />
            <span>Ашық іс (approved match) бар болса жоюға болмайды — дерекқор да, API да блоктайды.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
