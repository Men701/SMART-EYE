import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, Dashboard as Dash } from "../../shared/api";
import type { InventorySummary } from "../../shared/api";
import { fmtMoneyMinor, fmtRelative, fmtTime } from "../../shared/format";
import { Badge, Card, Empty, EventStatusBadge, Icon, Skeleton, Stat, useI18n } from "../../shared/ui";
import { useAuth } from "../main";

export default function Dashboard() {
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const [data, setData] = useState<Dash | null>(null);
  const [inventory, setInventory] = useState<InventorySummary | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const d = await api.get<Dash>("/api/dashboard");
        if (alive) { setData(d); setErr(null); }
      } catch (e) {
        if (alive) setErr(String(e));
      }
      try {
        const summary = await api.get<InventorySummary>("/api/inventory/summary");
        if (alive) setInventory(summary);
      } catch (e) {
        if (alive) setErr(String(e));
      }
    };
    void load();
    const id = window.setInterval(load, 20000);
    return () => { alive = false; window.clearInterval(id); };
  }, []);

  if (err) return <div className="notice danger"><Icon name="alert" size={16} />{err}</div>;
  if (!data) {
    return (
      <div className="col" style={{ gap: 14 }}>
        <Skeleton h={30} w={260} />
        <div className="grid k4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={104} />)}</div>
        <Skeleton h={240} />
      </div>
    );
  }

  const c = data.counts;
  const tone = data.quiet_state.tone;
  const isOwner = me?.user.role === "owner";

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <div className="grow">
          <h1>{t("dash.title")}</h1>
          <div className="small muted">{t("dash.sub")}</div>
        </div>
        <Badge tone="muted"><Icon name="clock" size={13} /> {fmtTime(data.local_now, lang, "UTC")} · {data.tz}</Badge>
      </div>

      <div className={`notice ${tone}`} role="status">
        <Icon name={tone === "ok" ? "check" : tone === "danger" ? "alert" : "wifi"} size={17} />
        <div>
          <strong>{data.quiet_state.text}</strong>
          <div className="tiny" style={{ opacity: .85, marginTop: 2 }}>
            {data.cameras.online}/{data.cameras.online + data.cameras.offline} {t("cam.online").toLowerCase()} ·{" "}
            {t(`cam.verdict.${data.cameras.verdict}`)}
          </div>
        </div>
      </div>

      <div className="grid k4">
        <Stat label={t("dash.unacked")} value={c.unacked} accent tone={c.unacked ? "danger" : undefined}
          sub={c.escalated ? `${c.escalated} ${t("ev.escalated").toLowerCase()}` : t("dash.today") + ": " + c.today} />
        <Stat label={t("dash.today")} value={c.today} sub={`${t("dash.confirmed")}: ${c.confirmed} · ${t("dash.false")}: ${c.false_alarm}`} />
        <Stat label={t("dash.items")} value={c.items_stored} sub={`${c.items_reserved} ${t("it.st.reserved").toLowerCase()}`} />
        <Stat label={t("dash.cases")} value={c.open_cases} sub={`${t("it.holdWarn")}: ${c.hold_warning}`} />
      </div>

      <div className="grid k2">
        <Card title={t("dash.roi.confirmed")} right={<Badge tone="ok">{t("dash.confirmed")}</Badge>}>
          <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-.03em" }} className="num">
            {fmtMoneyMinor(data.roi.confirmed_minor, lang, data.roi.currency)}
          </div>
          <p className="tiny faint" style={{ marginTop: 6 }}>{data.roi.disclaimer}</p>
        </Card>
        <Card title={t("dash.roi.estimated")} right={<Badge tone="warn">{t("dash.roi.assumption")}</Badge>}>
          <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: "-.03em", color: "var(--warn)" }} className="num">
            {fmtMoneyMinor(data.roi.estimated_minor, lang, data.roi.currency)}
          </div>
          <p className="tiny faint" style={{ marginTop: 6 }}>{t("l.calc.note")}</p>
        </Card>
      </div>

      <div className="grid k2" style={{ alignItems: "start" }}>
        <Card title={t("dash.recent")} pad={false} right={<Link className="btn btn-sm btn-ghost" to="/events">{t("c.show")} <Icon name="chevron" size={14} /></Link>}>
          <div>
            {data.last_events.length === 0 && <Empty title={t("ev.empty")} />}
            {data.last_events.map((e) => (
              <Link key={e.id} to={`/events/${e.id}`} className={`event-row ${e.status === "new" ? "is-new" : ""}`} style={{ gridTemplateColumns: "70px 1fr auto" }}>
                <img className="thumb" style={{ width: 70, height: 44 }} src={e.thumb_url} alt="" loading="lazy" />
                <div style={{ minWidth: 0 }}>
                  <div className="ev-title" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.type_label}</div>
                  <div className="ev-meta">
                    <span>{e.camera ?? "—"}</span><i className="sep" />
                    <span>{fmtRelative(e.occurred_at, lang)}</span>
                    {e.late && <Badge tone="warn">{t("ev.late")}</Badge>}
                    {e.escalated && <Badge tone="danger">{t("ev.escalated")}</Badge>}
                  </div>
                </div>
                <EventStatusBadge status={e.status} />
              </Link>
            ))}
          </div>
        </Card>

        <div className="col" style={{ gap: 16 }}>
          <Card title={t("dash.cameras")} right={<Badge tone={tone === "ok" ? "ok" : tone === "danger" ? "danger" : "warn"} dot>{t(`cam.verdict.${data.cameras.verdict}`)}</Badge>}>
            <div className="col" style={{ gap: 8 }}>
              {data.cameras.cameras.map((cam) => (
                <div key={cam.id} className="row" style={{ gap: 10 }}>
                  <span className={`dot`} style={{ width: 8, height: 8, background: cam.state === "online" ? "var(--ok)" : cam.state === "offline" ? "var(--danger)" : "var(--muted)", borderRadius: 99 }} />
                  <span className="small grow">{cam.name}</span>
                  <span className="tiny faint">{cam.zone}</span>
                  <Badge tone={cam.state === "online" ? "ok" : cam.state === "offline" ? "danger" : "muted"}>
                    {cam.state === "online" ? t("cam.online") : cam.state === "offline" ? t("cam.offline") : t("cam.scheduled")}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card title={t("dash.warnings")}>
            {data.warnings.length === 0 && data.owner_anomalies.length === 0 ? (
              <div className="row small muted"><Icon name="check" size={16} /> {t("dash.noWarnings")}</div>
            ) : (
              <div className="col" style={{ gap: 8 }}>
                {data.warnings.map((w) => (
                  <div key={w.key} className="notice warn"><Icon name="alert" size={16} /><span>{w.text}</span></div>
                ))}
                {isOwner && data.owner_anomalies.map((a) => (
                  <div key={a.key} className="notice danger"><Icon name="shield" size={16} /><span>{a.text}</span></div>
                ))}
              </div>
            )}
          </Card>
          <Card
            title={t("inv.title")}
            right={<Link className="btn btn-sm btn-ghost" to="/inventory">{t("c.open")} <Icon name="chevron" size={14} /></Link>}
          >
            {inventory ? (
              <div className="grid k2">
                <div><div className="tiny muted">{t("inv.openCases")}</div><strong>{inventory.active_reports}</strong></div>
                <div><div className="tiny muted">{t("inv.lowStock")}</div><strong>{inventory.low_stock_count}</strong></div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <div className="tiny muted">{t("inv.confirmedLoss")}</div>
                  <strong>{fmtMoneyMinor(inventory.estimated_loss_minor, lang)}</strong>
                </div>
              </div>
            ) : <Skeleton h={64} />}
          </Card>
        </div>
      </div>
    </div>
  );
}
