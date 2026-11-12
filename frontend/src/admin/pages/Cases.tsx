import { useCallback, useEffect, useState } from "react";
import { api, ApiError, CaseItem } from "../../shared/api";
import { fmtDateTime } from "../../shared/format";
import { Badge, CaseStatusBadge, Card, Empty, Icon, ItemStatusBadge, Modal, Skeleton, useI18n, useToast } from "../../shared/ui";

type Match = { match_id: number; item_id: number; status: string; title: string; slot: string; category: string; item_status: string; secret_hint: string };
type Detail = CaseItem & { phone_masked: string; matches: Match[]; transitions: string[] };

export default function Cases() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [list, setList] = useState<CaseItem[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [handover, setHandover] = useState<null | { secret: boolean; proxy: boolean }>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const r = await api.get<{ items: CaseItem[] }>("/api/cases");
      setList(r.items);
      setLoadError(null);
      if (!sel && r.items.length) setSel(r.items[0].id);
    } catch (e) {
      const message = e instanceof ApiError ? e.message : t("cs.loadError");
      setLoadError(message);
      if (!silent) toast.push({ text: message, tone: "danger" });
    } finally {
      if (!silent) setRefreshing(false);
    }
  }, [sel, t, toast]);

  const loadDetail = useCallback(async (caseId: number) => {
    try {
      setDetail(await api.get<Detail>(`/api/cases/${caseId}`));
      setDetailError(null);
    } catch (e) {
      setDetail(null);
      setDetailError(e instanceof ApiError ? e.message : t("cs.detailLoadError"));
    }
  }, [t]);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(true), 15000);
    return () => window.clearInterval(interval);
  }, [load]);

  useEffect(() => {
    if (sel) void loadDetail(sel);
    else {
      setDetail(null);
      setDetailError(null);
    }
  }, [sel, loadDetail]);

  const decide = async (decision: string, itemId?: number) => {
    if (!detail) return;
    setBusy(true);
    try {
      await api.post(`/api/cases/${detail.id}/decision`, { decision, item_id: itemId, note });
      toast.push({ text: `${decision} ✓`, tone: "ok" });
      await load();
      setDetail(await api.get<Detail>(`/api/cases/${detail.id}`));
      setNote("");
    } catch (e) {
      const ae = e as ApiError;
      toast.push({ text: ae.status === 409 ? (ae.message || "Конфликт") : ae.message, tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const doHandover = async () => {
    if (!detail || !handover) return;
    setBusy(true);
    try {
      const r = await api.post<{ receipt_no: string }>(`/api/cases/${detail.id}/handover`,
        { secret_checked: handover.secret, proxy: handover.proxy, signature: `sig-${Date.now()}` });
      toast.push({ text: `Қолхат: ${r.receipt_no}`, tone: "ok" });
      setHandover(null);
      await load();
      setDetail(await api.get<Detail>(`/api/cases/${detail.id}`));
    } catch (e) {
      toast.push({ text: (e as ApiError).message, tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <div className="grow">
          <h1>{t("cs.title")}</h1>
          <div className="small muted">{t("cs.sub")}</div>
        </div>
        <button className="btn btn-sm" onClick={() => void load()} disabled={refreshing}>
          <Icon name="refresh" size={15} /> {refreshing ? t("c.loading") : t("cs.refresh")}
        </button>
        <Badge tone="muted">{list?.length ?? "—"}</Badge>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "minmax(280px, 380px) minmax(0,1fr)", alignItems: "start" }}>
        <Card pad={false} title={`${t("cs.title")}`}>
          {list !== null && loadError && (
            <div className="notice danger" role="alert" style={{ margin: 12 }}>{loadError}</div>
          )}
          {list === null && loadError ? (
            <div className="notice danger" role="alert" style={{ margin: 12 }}>
              <span>{loadError}</span>
              <button className="btn btn-sm" onClick={() => void load()} disabled={refreshing}>{t("cs.refresh")}</button>
            </div>
          ) : list === null ? (
            <div className="col" style={{ gap: 10, padding: 14 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={46} />)}</div>
          ) : list.length === 0 ? (
            <Empty title={t("cs.empty")} />
          ) : (
            list.map((c) => (
              <button key={c.id} onClick={() => setSel(c.id)}
                style={{
                  display: "block", width: "100%", textAlign: "left", padding: "12px 14px", border: 0,
                  borderBottom: "1px solid var(--border)", cursor: "pointer",
                  background: sel === c.id ? "var(--bg-soft)" : "transparent", color: "inherit",
                }}>
                <div className="row" style={{ gap: 8 }}>
                  <span className="mono small" style={{ fontWeight: 700 }}>{c.code}</span>
                  <span className="grow" />
                  <CaseStatusBadge status={c.status} />
                </div>
                <div className="tiny faint" style={{ marginTop: 4 }}>
                  {c.category_label} · {c.day} {c.window_from && `${c.window_from}–${c.window_to}`}
                </div>
              </button>
            ))
          )}
        </Card>

        {detailError ? (
          <div className="notice danger" role="alert">
            <span>{detailError}</span>
            {sel !== null && <button className="btn btn-sm" onClick={() => void loadDetail(sel)}>{t("cs.refresh")}</button>}
          </div>
        ) : detail ? (
          <div className="col" style={{ gap: 16 }}>
            <Card title={<span>Билет <span className="mono">{detail.code}</span></span>}
              right={<CaseStatusBadge status={detail.status} />}>
              <div className="grid k2" style={{ gap: 12 }}>
                <div>
                  <div className="tiny faint">{t("cs.phone")}</div>
                  <div className="small mono">{detail.phone_masked}</div>
                </div>
                <div>
                  <div className="tiny faint">Растау</div>
                  <div className="small">
                    {detail.verified ? <Badge tone="ok">{t("cs.verified")}</Badge> : <Badge tone="warn">{t("cs.notVerified")}</Badge>}
                  </div>
                </div>
                <div>
                  <div className="tiny faint">{t("it.category")}</div>
                  <div className="small">{detail.category_label}</div>
                </div>
                <div>
                  <div className="tiny faint">{t("c.time")}</div>
                  <div className="small">{detail.day} · {detail.window_from || "—"}–{detail.window_to || "—"}</div>
                </div>
              </div>
              {detail.description && (
                <div className="notice muted" style={{ marginTop: 12 }}>{detail.description}</div>
              )}
              <div className="tiny faint" style={{ marginTop: 10 }}>Жіберілді: {fmtDateTime(detail.created_at, lang)} · {detail.channel}</div>
            </Card>

            <Card title={`${t("cs.matches")} (${detail.matches.length})`} pad={false}>
              {detail.matches.length === 0 ? (
                <div className="tbl-empty small muted">Ықтимал зат табылмады. Санатты немесе күнді тексеріңіз.</div>
              ) : (
                <div className="table-wrap">
                  <table className="tbl">
                    <thead><tr><th>{t("c.id")}</th><th>{t("it.title_f")}</th><th>{t("cs.secretCol")}</th><th>{t("it.status")}</th><th>{t("cs.decision")}</th></tr></thead>
                    <tbody>
                      {detail.matches.map((m) => (
                        <tr key={m.match_id}>
                          <td className="mono tiny">LF-{String(m.item_id).padStart(4, "0")}</td>
                          <td className="small">{m.title}<div className="tiny faint mono">{m.slot}</div></td>
                          <td className="tiny faint" style={{ maxWidth: 180 }}>{m.secret_hint}</td>
                          <td className="small"><ItemStatusBadge status={m.item_status} /></td>
                          <td>
                            {m.status === "approved"
                              ? <Badge tone="brand">{t("it.st.reserved")}</Badge>
                              : (
                                <button className="btn btn-sm btn-primary" disabled={busy || !detail.transitions.includes("approved")}
                                  onClick={() => void decide("approved", m.item_id)}>
                                  {t("cs.approve")}
                                </button>
                              )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card title={t("cs.decision")}>
              <div className="col" style={{ gap: 10 }}>
                <textarea className="textarea" style={{ minHeight: 70 }} placeholder={t("c.note")}
                  value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="row wrap" style={{ gap: 8 }}>
                  {detail.transitions.filter((x) => x !== "approved").map((tr) => (
                    <button key={tr} className="btn btn-sm" disabled={busy} onClick={() => void decide(tr)}>{t(`cs.${tr}`)}</button>
                  ))}
                  {detail.status === "approved" && (
                    <button className="btn btn-sm btn-primary" onClick={() => setHandover({ secret: false, proxy: false })}>
                      {t("cs.handover")}
                    </button>
                  )}
                </div>
                <p className="tiny faint">
                  «Мақұлдау» — затты reserve етеді (DB деңгейінде бір ғана белсенді резерв). Соңғы шешім қызметкерде: веб затты бермейді.
                </p>
              </div>
            </Card>
          </div>
        ) : (
          <Card><div className="col" style={{ gap: 10 }}><Skeleton h={120} /><Skeleton h={80} /></div></Card>
        )}
      </div>

      {handover && detail && (
        <Modal title={t("cs.handover")} onClose={() => setHandover(null)}
          footer={<>
            <button className="btn" onClick={() => setHandover(null)}>{t("c.cancel")}</button>
            <button className="btn btn-primary" disabled={!handover.secret || busy} onClick={() => void doHandover()}>{t("c.save")}</button>
          </>}>
          <div className="notice warn"><Icon name="alert" size={16} /><span>Құжат қызметкермен көзбен тексеріледі, көшірмесі сақталмайды (артық PII жоқ).</span></div>
          <label className="checkline">
            <input type="checkbox" checked={handover.secret} onChange={(e) => setHandover({ ...handover, secret: e.target.checked })} />
            <span>{t("cs.secretChecked")} <span className="req">*</span></span>
          </label>
          <label className="checkline">
            <input type="checkbox" checked={handover.proxy} onChange={(e) => setHandover({ ...handover, proxy: e.target.checked })} />
            <span>{t("cs.proxy")}</span>
          </label>
        </Modal>
      )}
    </div>
  );
}
