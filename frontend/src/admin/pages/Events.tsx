import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, EventItem } from "../../shared/api";
import { fmtRelative, fmtTime } from "../../shared/format";
import { Badge, EventStatusBadge, Empty, Icon, Segmented, Skeleton, useI18n, useToast } from "../../shared/ui";
import { useAuth } from "../main";

type Filter = "all" | "need_ack" | "new" | "confirmed" | "false_alarm" | "resolved";

export default function Events() {
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [items, setItems] = useState<EventItem[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState<number | null>(null);
  const [pending, setPending] = useState(0);
  const [sseFrom, setSseFrom] = useState<number | null>(null);
  const [sel, setSel] = useState(0);
  const maxSeq = useRef(0);
  const canManage = me?.user.role === "owner" || me?.user.role === "manager";

  const load = useCallback(async (reset = true) => {
    setLoading(true);
    const params = new URLSearchParams({ limit: "25" });
    if (!reset && cursor) params.set("before_seq", String(cursor));
    if (filter === "need_ack") params.set("need_ack", "true");
    else if (filter !== "all") params.set("status", filter);
    try {
      const r = await api.get<{ items: EventItem[]; next_cursor: number | null }>(`/api/events?${params}`);
      setItems((prev) => (reset ? r.items : [...prev, ...r.items]));
      setCursor(r.next_cursor);
      if (r.items.length) maxSeq.current = Math.max(maxSeq.current, ...r.items.map((i) => i.seq));
      setPending(0);
      setSseFrom((prev) => prev ?? maxSeq.current);
    } catch (e) {
      toast.push({ text: String(e), tone: "danger" });
    } finally {
      setLoading(false);
    }
  }, [cursor, filter, toast]);

  useEffect(() => { void load(true); /* eslint-disable-next-line */ }, [filter]);

  // SSE: бір бағытты ағын, polling — резервте. Курсордан бастайды (ескі оқиғалар қайталанбайды)
  useEffect(() => {
    if (sseFrom === null) return;
    let es: EventSource | null = null;
    try {
      es = new EventSource(`/api/events/stream?last_seq=${sseFrom}`);
      es.addEventListener("event", () => setPending((p) => p + 1));
      es.onerror = () => { es?.close(); es = null; };
    } catch { /* polling резервте */ }
    const poll = window.setInterval(async () => {
      if (es) return;
      try {
        const r = await api.get<{ items: EventItem[] }>("/api/events?limit=1");
        if (r.items[0] && r.items[0].seq > maxSeq.current) setPending((p) => Math.max(p, 1));
      } catch { /* ignore */ }
    }, 15000);
    return () => { es?.close(); window.clearInterval(poll); };
  }, [sseFrom]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "j") { setSel((s) => Math.min(s + 1, items.length - 1)); e.preventDefault(); }
      if (e.key === "k") { setSel((s) => Math.max(s - 1, 0)); e.preventDefault(); }
      if (e.key === "Enter" && items[sel]) nav(`/events/${items[sel].id}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, sel, nav]);

  const simulate = async () => {
    try {
      await api.post("/api/events/simulate");
      toast.push({ text: t("ev.simulated"), tone: "ok" });
      setPending((p) => p + 1);
    } catch (e) {
      toast.push({ text: String(e), tone: "danger" });
    }
  };

  const quickAck = async (ev: EventItem) => {
    try {
      await api.post(`/api/events/${ev.id}/ack`, {});
      setItems((prev) => prev.map((i) => (i.id === ev.id ? { ...i, ack_at: new Date().toISOString(), ack_by: me?.user.full_name ?? "" } : i)));
      toast.push({ text: `${t("ev.ack")}: ${ev.type_label}`, tone: "ok" });
    } catch (e) {
      toast.push({ text: String(e), tone: "danger" });
    }
  };

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <div className="grow">
          <h1>{t("ev.title")}</h1>
          <div className="small muted">{t("ev.hint")}</div>
        </div>
        {canManage && (
          <button className="btn btn-sm" onClick={simulate}><Icon name="plus" size={15} /> {t("ev.simulate")}</button>
        )}
      </div>

      <div className="row wrap">
        <Segmented<Filter>
          ariaLabel={t("c.filters")}
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t("c.all") },
            { value: "need_ack", label: t("ev.needAck") },
            { value: "new", label: t("ev.new") },
            { value: "confirmed", label: t("ev.confirm") },
            { value: "false_alarm", label: t("c.no") },
            { value: "resolved", label: t("ev.resolve") },
          ]}
        />
      </div>

      {pending > 0 && (
        <button className="btn btn-primary" style={{ alignSelf: "center" }} onClick={() => void load(true)}>
          <Icon name="arrowUp" size={16} /> {t("ev.newBanner", { n: pending })}
        </button>
      )}

      <section className="card" style={{ overflow: "hidden" }}>
        {loading && items.length === 0 ? (
          <div className="col" style={{ gap: 10, padding: 16 }}>
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} h={56} />)}
          </div>
        ) : items.length === 0 ? (
          <Empty title={t("ev.empty")} action={canManage ? <button className="btn btn-sm" onClick={simulate}>{t("ev.simulate")}</button> : undefined} />
        ) : (
          <div>
            {items.map((e, idx) => (
              <div
                key={e.id}
                className={`event-row ${e.status === "new" ? "is-new" : ""} ${e.escalated ? "is-esc" : ""}`}
                style={idx === sel ? { background: "var(--bg-soft)", outline: "1px solid var(--border-strong)", outlineOffset: -1 } : undefined}
                onMouseEnter={() => setSel(idx)}
              >
                <Link to={`/events/${e.id}`}>
                  <img className="thumb" src={e.thumb_url} alt="" loading="lazy" />
                </Link>
                <Link to={`/events/${e.id}`} style={{ minWidth: 0 }}>
                  <div className="ev-title">
                    {e.type_label}
                    {e.demo && <Badge tone="brand">ДЕМО</Badge>}
                    {e.late && <Badge tone="warn">{t("ev.late")}</Badge>}
                    {e.escalated && <Badge tone="danger">{t("ev.escalated")}</Badge>}
                  </div>
                  <div className="ev-meta">
                    <span>{e.camera ?? "—"}</span><i className="sep" />
                    <span>{e.zone}</span><i className="sep" />
                    <span title={fmtTime(e.occurred_at, lang)}>{fmtRelative(e.occurred_at, lang)}</span><i className="sep" />
                    {e.demo
                      ? <span>{t("ev.pos")}: {t("ev.posNotChecked")}</span>
                      : <><span>{t("ev.confidence")}: {t(`ev.confidence.${e.confidence}`)}</span><i className="sep" />
                        <span>{t("ev.pos")}: {e.pos_match === "no_receipt" ? t("ev.noReceipt") : t("ev.receiptMismatch")}</span></>}
                    {e.ack_by && <><i className="sep" /><span>{t("ev.ackBy")}: {e.ack_by}</span></>}
                  </div>
                </Link>
                <div className="row" style={{ gap: 6 }}>
                  <EventStatusBadge status={e.status} />
                  {!e.ack_at && (
                    <button className="btn btn-sm btn-primary" onClick={() => void quickAck(e)}>✓ {t("ev.ack")}</button>
                  )}
                  <Link className="btn btn-sm btn-ghost btn-icon" to={`/events/${e.id}`} aria-label={t("c.open")}>
                    <Icon name="chevron" size={16} />
                  </Link>
                </div>
              </div>
            ))}
            {cursor && (
              <div className="center" style={{ padding: 14 }}>
                <button className="btn btn-sm" onClick={() => void load(false)} disabled={loading}>{t("c.show")} +25</button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
