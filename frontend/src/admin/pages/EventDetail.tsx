import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError, EventDetail as Ev } from "../../shared/api";
import { fmtDateTime, fmtRelative, fmtTime } from "../../shared/format";
import { Badge, Card, EventStatusBadge, Icon, Modal, Skeleton, useI18n, useToast } from "../../shared/ui";
import { useAuth } from "../main";

const REASONS: { key: string; kk: string }[] = [
  { key: "paid_other_register", kk: "Басқа кассада төленді" },
  { key: "staff_action", kk: "Қызметкердің әрекеті" },
  { key: "own_item", kk: "Өз заты" },
  { key: "camera_glitch", kk: "Камера немесе жарық ақауы" },
  { key: "other", kk: "Басқа" },
];

export default function EventDetail() {
  const { id } = useParams();
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [ev, setEv] = useState<Ev | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [modal, setModal] = useState<null | "false" | "resolve" | "unblur">(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState<{ url: string; left: number } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const timer = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await api.get<Ev>(`/api/events/${id}`);
      setEv(d);
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Оқиғаны жүктеу мүмкін болмады.");
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const act = async (fn: () => Promise<unknown>, okText: string) => {
    setBusy(true);
    try {
      await fn();
      toast.push({ text: okText, tone: "ok" });
      await load();
      setModal(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.code === "version_conflict") {
        toast.push({ text: t("ev.version"), tone: "warn" });
        await load();
      } else {
        toast.push({
          text: e instanceof ApiError ? e.message : "Әрекетті орындау мүмкін болмады.",
          tone: "danger",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const ack = () => ev && act(() => api.post(`/api/events/${ev.id}/ack`, { version: ev.version }), `${t("ev.ack")}: ✓`);
  const confirm = () => ev && act(() => api.post(`/api/events/${ev.id}/classify`, { verdict: "confirmed", version: ev.version }), t("ev.confirm"));
  const markFalse = () => ev && act(() => api.post(`/api/events/${ev.id}/classify`, { verdict: "false_alarm", reason, version: ev.version }), `${t("ev.false")} · ${REASONS.find((r) => r.key === reason)?.kk ?? ""}`);
  const resolve = () => ev && act(() => api.post(`/api/events/${ev.id}/resolve`, { note, version: ev.version }), t("ev.resolve"));
  const doUnblur = async () => {
    if (!ev) return;
    setBusy(true);
    try {
      const r = await api.post<{ url: string; expires_in: number }>(`/api/events/${ev.id}/unblur`, { reason });
      setReveal({ url: r.url, left: r.expires_in });
      setRevealed(true);
      setModal(null);
      toast.push({ text: `Бейне ${r.expires_in} секундқа анық көрсетіледі · аудит журналына жазылды`, tone: "warn" });
      await load();
    } catch (e) {
      toast.push({ text: e instanceof ApiError ? e.message : "Бейнені ашу мүмкін болмады.", tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!reveal) return;
    if (timer.current) window.clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      setReveal((r) => {
        if (!r) return r;
        if (r.left <= 1) {
          setRevealed(false);
          if (timer.current) window.clearInterval(timer.current);
          return null;
        }
        return { ...r, left: r.left - 1 };
      });
    }, 1000);
    return () => { if (timer.current) window.clearInterval(timer.current); };
  }, [reveal]);

  // Шорткаттар: input-та фокус болса — өшірулі (§1 №9)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || modal) return;
      if (!ev) return;
      if (e.key === "a" && ev.can.ack) void ack();
      if (e.key === "c" && ev.can.classify) void confirm();
      if (e.key === "f" && ev.can.classify) setModal("false");
      if (e.key === "u" && ev.can.unblur) setModal("unblur");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev, modal]);

  if (err) return <div className="notice danger"><Icon name="alert" size={16} />{err}</div>;
  if (!ev) return <div className="col" style={{ gap: 12 }}><Skeleton h={30} w={300} /><Skeleton h={340} /></div>;

  const confTone = ev.confidence === "high" ? "danger" : ev.confidence === "medium" ? "warn" : "muted";

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <button className="btn btn-ghost btn-sm" onClick={() => nav("/events")}><Icon name="chevron" size={15} className="" /> {t("c.back")}</button>
        <div className="grow">
          <h1>{ev.type_label}</h1>
          <div className="row wrap small muted" style={{ gap: 8 }}>
            <span>{ev.camera ?? "—"} · {ev.zone}</span>
            <i className="sep" />
            <span>{fmtDateTime(ev.occurred_at, lang)}</span>
            <i className="sep" />
            <span>seq #{ev.seq}</span>
          </div>
        </div>
        <EventStatusBadge status={ev.status} />
        {ev.demo && <Badge tone="brand">ДЕМО · адам тексеруі керек</Badge>}
        {ev.ack_at ? <Badge tone="ok">Ack: {ev.ack_by} · {fmtTime(ev.ack_at, lang)}</Badge> : <Badge tone="danger" dot>{t("ev.needAck")}</Badge>}
      </div>

      {(ev.escalated || ev.late) && (
        <div className={`notice ${ev.escalated ? "danger" : "warn"}`}>
          <Icon name={ev.escalated ? "alert" : "clock"} size={17} />
          <div>
            <strong>{ev.escalated ? t("ev.escalated") : t("ev.late")}</strong>
            <div className="tiny" style={{ opacity: .9, marginTop: 2 }}>
              {ev.escalated
                ? "Ack уақытында болмады — иеге жіберілді. Ack басқанда эскалация тоқтайды."
                : `Кешіккен оқиға: occurred_at мен received_at айырмасы ${Math.round(ev.clock_skew_ms / 1000)} сек. Эскалация шығарылмайды.`}
            </div>
          </div>
        </div>
      )}

      <div className="grid" style={{ gridTemplateColumns: "minmax(0, 1.5fr) minmax(300px, 1fr)", alignItems: "start" }}>
        <div className="col" style={{ gap: 16 }}>
          <Card title={ev.demo ? "Синтетикалық демо көрініс" : "Клип"} pad={false}
            right={ev.demo
              ? <Badge tone="muted">Нақты бейне жоқ</Badge>
              : revealed
                ? <Badge tone="danger">RAW · {reveal?.left}s</Badge>
                : <button className="btn btn-sm" onClick={() => setModal("unblur")} disabled={!ev.can.unblur}>
                    <Icon name="eye" size={15} /> {t("ev.unblur")}
                  </button>}>
            <div className="player">
              {revealed && reveal
                ? <img src={reveal.url} alt="raw frame" />
                : <img src={ev.thumb_url} alt={ev.demo ? "Синтетикалық демо көрініс, камера кадры емес" : "blurred frame"} />}
              {!revealed && (
                <div className="ph" style={{ placeItems: "end", padding: 12, justifyContent: "start" }}>
                  <Badge tone="muted"><Icon name="shield" size={13} /> {ev.demo ? "Нақты камера бейнесі жоқ" : "blur серверде"}</Badge>
                </div>
              )}
            </div>
            <div style={{ padding: "10px 14px 14px" }}>
              {ev.demo
                ? <div className="small muted">Анимациядан басқа бейне файл жазылған жоқ.</div>
                : <><div className="timeline">
                    {Array.from({ length: 20 }).map((_, i) => (
                      <div key={i} className={`tl-seg ${i === 12 ? "mark" : i < 13 ? "on" : ""}`} />
                    ))}
                  </div>
                  <div className="row tiny faint" style={{ marginTop: 6, justifyContent: "space-between" }}>
                    <span>{fmtTime(ev.occurred_at, lang)}</span>
                    <span>{ev.duration_sec} сек</span>
                    <span>маркер: оқиға сәті</span>
                  </div></>}
            </div>
          </Card>

          <Card title={t("ev.history")} pad={false}>
            <div className="col" style={{ gap: 0 }}>
              {ev.actions.length === 0 && <div className="tbl-empty small">{t("ev.noActions")}</div>}
              {ev.actions.map((a, i) => (
                <div key={i} className="row" style={{ padding: "10px 16px", borderBottom: "1px solid var(--border)", gap: 10 }}>
                  <Badge tone={a.action === "unblur" ? "danger" : a.action === "classify" || a.action === "demo_scenario" ? "brand" : "muted"}>{a.action === "demo_scenario" ? t("ev.action.demo_scenario") : a.action}</Badge>
                  {a.action === "demo_scenario" && <span className="small grow">{String(a.payload.summary ?? "Адам тексеруі қажет")}</span>}
                  <span className="small grow">{a.actor}</span>
                  <span className="tiny faint mono">{fmtTime(a.at, lang)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="col" style={{ gap: 16 }}>
          <Card title="Не көрдік">
            <div className="col" style={{ gap: 12 }}>
              {ev.demo
                ? <div className="notice warn"><div>Синтетикалық оқиға: нақты камера және касса/POS деректері тексерілген жоқ.</div></div>
                : <>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="small muted">{t("ev.confidence")}</span>
                <Badge tone={confTone}>{t(`ev.confidence.${ev.confidence}`)}</Badge>
              </div>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="small muted">{t("ev.pos")}</span>
                <Badge tone={ev.pos_match === "no_receipt" ? "danger" : "warn"}>
                  {ev.pos_match === "no_receipt" ? t("ev.noReceipt") : t("ev.receiptMismatch")}
                </Badge>
              </div>
                </>}
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="small muted">Камера</span>
                <span className="small">{ev.camera ?? "—"}</span>
              </div>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="small muted">Серверге келді</span>
                <span className="small">{fmtRelative(ev.received_at, lang)}</span>
              </div>
              {ev.false_alarm_reason_label && (
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span className="small muted">{t("c.reason")}</span>
                  <span className="small">{ev.false_alarm_reason_label}</span>
                </div>
              )}
              {ev.resolution_note && (
                <div className="notice muted small">{ev.resolution_note}</div>
              )}
            </div>
          </Card>

          <Card title={t("c.actions")}>
            <div className="col" style={{ gap: 8 }}>
              <button className="btn btn-block" disabled={!ev.can.ack || busy} onClick={() => void ack()}>
                <Icon name="check" size={16} /> {t("ev.ack")} <span className="tiny faint">A</span>
              </button>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn btn-primary grow" disabled={!ev.can.classify || busy} onClick={() => void confirm()}>
                  {t("ev.confirm")} <span className="tiny" style={{ opacity: .7 }}>C</span>
                </button>
                <button className="btn grow" disabled={!ev.can.classify || busy} onClick={() => { setReason(""); setModal("false"); }}>
                  {t("ev.false")} <span className="tiny faint">F</span>
                </button>
              </div>
              <button className="btn" disabled={!ev.can.resolve || busy} onClick={() => { setNote(""); setModal("resolve"); }}>
                {t("ev.resolve")}
              </button>
              <div className="hr" style={{ margin: "4px 0" }} />
              <button className="btn btn-ghost btn-sm" disabled={!ev.can.unblur} onClick={() => { setReason(""); setModal("unblur"); }}>
                <Icon name="eye" size={15} /> {t("ev.unblur")} <span className="tiny faint">U</span>
              </button>
              <Link className="btn btn-sm" to={`/inventory?eventId=${ev.id}`}>
                <Icon name="alert" size={15} /> Тауар шығынын тіркеу
              </Link>
              {!ev.can.classify && ev.status === "new" && (
                <p className="tiny faint">Кассир/күзетші классификация жасай алмайды — ML белгісі уланбауы үшін.</p>
              )}
            </div>
          </Card>

          <div className="notice muted tiny">
            <Icon name="shield" size={15} />
            <span>Түпнұсқа файл шифрланған. Unblur — себеп + 5 минуттық signed URL + audit жазбасы.</span>
          </div>
        </div>
      </div>

      {modal === "false" && (
        <Modal title={t("ev.false")} onClose={() => setModal(null)}
          footer={<>
            <button className="btn" onClick={() => setModal(null)}>{t("c.cancel")}</button>
            <button className="btn btn-primary" disabled={!reason || busy} onClick={() => void markFalse()}>{t("c.save")}</button>
          </>}>
          <p className="small muted">{t("ev.selectReason")}. Себеп модель оқытуға және автошешу ережесіне кетеді.</p>
          <div className="col" style={{ gap: 6 }}>
            {REASONS.map((r) => (
              <label key={r.key} className="checkline" style={{ padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 10, cursor: "pointer" }}>
                <input type="radio" name="reason" checked={reason === r.key} onChange={() => setReason(r.key)} />
                <span>{r.kk}</span>
              </label>
            ))}
          </div>
          <p className="tiny faint">Белгі тарихы (revision) сақталады — шешім жоғалмайды.</p>
        </Modal>
      )}

      {modal === "resolve" && (
        <Modal title={t("ev.resolve")} onClose={() => setModal(null)}
          footer={<>
            <button className="btn" onClick={() => setModal(null)}>{t("c.cancel")}</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => void resolve()}>{t("c.save")}</button>
          </>}>
          <div className="field">
            <label className="label" htmlFor="note">{t("c.note")} <span className="faint">({t("c.optional")})</span></label>
            <textarea id="note" className="textarea" value={note} onChange={(e) => setNote(e.target.value)}
              placeholder="POS-пен салыстырылды, чек табылды…" />
          </div>
        </Modal>
      )}

      {modal === "unblur" && (
        <Modal title={t("ev.unblur")} onClose={() => setModal(null)}
          footer={<>
            <button className="btn" onClick={() => setModal(null)}>{t("c.cancel")}</button>
            <button className="btn btn-danger" disabled={reason.trim().length < 3 || busy} onClick={() => void doUnblur()}>
              {t("ev.unblur")}
            </button>
          </>}>
          <div className="notice warn"><Icon name="alert" size={16} /><span>Әрекет аудит журналына жазылады. Сілтеме 5 минутқа жарамды.</span></div>
          <div className="field">
            <label className="label" htmlFor="ur">{t("ev.unblurReason")} <span className="req">*</span></label>
            <input id="ur" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Мысалы: полиция сұранысы №…" />
            {reason.length > 0 && reason.trim().length < 3 && <span className="err"><Icon name="alert" size={13} /> Кемінде 3 таңба</span>}
          </div>
        </Modal>
      )}

      <div className="tiny faint">
        Ашқан: {me?.user.full_name} · рөлі: {me?.user.role} · <Link to="/events" className="muted">лентаға қайту</Link>
      </div>
    </div>
  );
}
