import { useEffect, useState } from "react";
import { api, ApiError } from "../../shared/api";
import { fmtDateTime } from "../../shared/format";
import { Badge, Card, Icon, Skeleton, useI18n, useToast } from "../../shared/ui";

type Row = { id: number; at: string; actor: string; action: string; entity: string; entity_id: string; hash: string; prev_hash: string };
type Verify = { checked: number; broken: number[]; ok: boolean; head: string };

export default function Audit() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [verify, setVerify] = useState<Verify | null>(null);

  useEffect(() => {
    void api.get<{ items: Row[] }>("/api/audit?limit=200").then((r) => setRows(r.items))
      .catch((e) => { toast.push({ text: String(e), tone: "danger" }); setRows([]); });
  }, [toast]);

  const runVerify = async () => {
    try {
      const v = await api.get<Verify>("/api/audit/verify");
      setVerify(v);
      toast.push({ text: v.ok ? t("a.chainOk") : t("a.chainBroken"), tone: v.ok ? "ok" : "danger" });
    } catch (e) {
      toast.push({ text: (e as ApiError).message, tone: "danger" });
    }
  };

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <div className="grow">
          <h1>{t("a.title")}</h1>
          <div className="small muted">{t("a.sub")}</div>
        </div>
        <button className="btn btn-sm" onClick={() => void runVerify()}><Icon name="shield" size={15} /> {t("a.verify")}</button>
      </div>

      {verify && (
        <div className={`notice ${verify.ok ? "ok" : "danger"}`}>
          <Icon name={verify.ok ? "check" : "alert"} size={17} />
          <div>
            <strong>{verify.ok ? t("a.chainOk") : t("a.chainBroken")}</strong> · тексерілді: {verify.checked}
            {!verify.ok && <span> · бұзылған ID: {verify.broken.join(", ")}</span>}
            <div className="tiny mono" style={{ marginTop: 4, opacity: .8, wordBreak: "break-all" }}>head: {verify.head}</div>
            <div className="tiny" style={{ marginTop: 4, opacity: .85 }}>{t("a.anchor")}</div>
          </div>
        </div>
      )}

      <Card pad={false}>
        {rows === null ? (
          <div className="col" style={{ gap: 10, padding: 16 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={36} />)}</div>
        ) : (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>{t("c.time")}</th><th>Кім</th><th>Әрекет</th><th>Объект</th><th>hash</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="small nowrap">{fmtDateTime(r.at, lang)}</td>
                    <td className="small">{r.actor}</td>
                    <td><Badge tone={r.action.includes("unblur") ? "danger" : r.action.startsWith("user") ? "warn" : "muted"}>{r.action}</Badge></td>
                    <td className="small mono">{r.entity}#{r.entity_id}</td>
                    <td className="tiny mono faint">{r.hash}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
