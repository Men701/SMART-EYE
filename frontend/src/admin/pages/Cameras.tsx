import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../../shared/api";
import { fmtRelative } from "../../shared/format";
import { Badge, Card, Icon, Skeleton, useI18n, useToast } from "../../shared/ui";
import { useAuth } from "../main";

type Health = {
  cameras: { id: number; name: string; zone: string; state: "online" | "offline" | "scheduled_off"; last_heartbeat_at: string | null }[];
  online: number; offline: number; is_open_hours: boolean;
  verdict: "watching" | "partially_blind" | "system_blind" | "store_closed";
  demo_mode: boolean;
};

export default function Cameras() {
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const toast = useToast();
  const [h, setH] = useState<Health | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const canManage = me?.user.role === "owner" || me?.user.role === "manager";

  const load = useCallback(async () => {
    const r = await api.get<{ health: Health }>("/api/cameras");
    setH(r.health);
    setLoadError(null);
  }, []);

  useEffect(() => {
    const showError = (e: unknown) => setLoadError(e instanceof ApiError ? e.message : t("cam.loadError"));
    void load().catch(showError);
    const id = window.setInterval(() => void load().catch(showError), 15000);
    return () => window.clearInterval(id);
  }, [load, t]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await load();
      toast.push({ text: t("cam.refreshDone"), tone: "ok" });
    } catch (e) {
      const message = e instanceof ApiError ? e.message : t("cam.loadError");
      setLoadError(message);
      toast.push({ text: message, tone: "danger" });
    } finally {
      setRefreshing(false);
    }
  };

  const kill = async (id: number) => {
    try {
      const r = await api.post<{ health: Health }>(`/api/cameras/${id}/simulate-offline`);
      setH(r.health);
      toast.push({ text: "Камера желіден ажыратылды — бақылау тақтасы жүйені тыныш деп көрсетпейді", tone: "warn" });
    } catch (e) {
      const message = e instanceof ApiError ? e.message : t("cam.loadError");
      setLoadError(message);
      toast.push({ text: message, tone: "danger" });
    }
  };

  if (!h && loadError) return (
    <div className="notice danger" role="alert">
      <span>{loadError}</span>
      <button className="btn btn-sm" onClick={() => void refresh()} disabled={refreshing}>{t("cam.refresh")}</button>
    </div>
  );
  if (!h) return <div className="col" style={{ gap: 12 }}><Skeleton h={28} w={220} /><Skeleton h={240} /></div>;
  const tone = h.verdict === "watching" ? "ok" : h.verdict === "system_blind" ? "danger" : h.verdict === "partially_blind" ? "warn" : "muted";

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <div className="grow">
          <h1>{t("cam.title")}</h1>
          <div className="small muted">{t("cam.sub")}</div>
        </div>
        <button className="btn btn-sm" onClick={() => void refresh()} disabled={refreshing}>
          <Icon name="refresh" size={15} /> {refreshing ? t("c.loading") : t("cam.refresh")}
        </button>
      </div>

      {loadError && <div className="notice danger" role="alert">{loadError}</div>}
      {h.demo_mode && <div className="notice warn" role="status">{t("cam.demoNote")}</div>}
      <div className={`notice ${tone}`}>
        <Icon name={tone === "ok" ? "check" : "alert"} size={17} />
        <div>
          <strong>{t(`cam.verdict.${h.verdict}`)}</strong>
          <div className="tiny" style={{ opacity: .9, marginTop: 2 }}>
            {h.online} {t("cam.online").toLowerCase()} · {h.offline} {t("cam.offline").toLowerCase()} ·{" "}
            {h.is_open_hours ? "жұмыс уақыты" : "дүкен жабық"}
          </div>
        </div>
      </div>
      <div className="small muted">{t("cam.note")}</div>

      <Card pad={false} title={t("dash.cameras")}>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>ID</th><th>{t("cam.title")}</th><th>Аймақ</th><th>{t("c.status")}</th><th>Соңғы байланыс</th><th>{t("c.actions")}</th></tr></thead>
            <tbody>
              {h.cameras.map((c) => (
                <tr key={c.id}>
                  <td className="mono tiny faint">CAM-{c.id}</td>
                  <td style={{ fontWeight: 600 }}>{c.name}</td>
                  <td className="small muted">{c.zone}</td>
                  <td>
                    <Badge tone={c.state === "online" ? "ok" : c.state === "offline" ? "danger" : "muted"} dot>
                      {c.state === "online" ? t("cam.online") : c.state === "offline" ? t("cam.offline") : t("cam.scheduled")}
                    </Badge>
                  </td>
                  <td className="small">{c.last_heartbeat_at ? fmtRelative(c.last_heartbeat_at, lang) : "—"}</td>
                  <td>
                    {canManage && (
                      <button className="btn btn-sm btn-ghost" onClick={() => void kill(c.id)}>{t("cam.simulate")}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
