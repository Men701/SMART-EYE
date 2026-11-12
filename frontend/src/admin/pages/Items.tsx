import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError, Item } from "../../shared/api";
import { fmtShort } from "../../shared/format";
import { Badge, Card, CatIcon, Empty, Icon, ItemStatusBadge, Modal, Skeleton, useI18n, useToast } from "../../shared/ui";

const CATEGORIES = ["phone", "bag", "wallet", "keys", "umbrella", "glasses", "clothes", "documents", "other"];
const CAT_LABEL: Record<string, string> = {
  phone: "Телефон", bag: "Сөмке", wallet: "Әмиян", keys: "Кілт", umbrella: "Қолшатыр",
  glasses: "Көзілдірік", clothes: "Киім", documents: "Құжат/карта", other: "Басқа",
};

export default function Items() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [items, setItems] = useState<Item[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({ title: "", category: "phone", slot: "", contact: "", secret: "" });
  const [formErr, setFormErr] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (q) params.set("q", q);
    try {
      const r = await api.get<{ items: Item[] }>(`/api/items?${params}`);
      setItems(r.items);
    } catch (e) {
      toast.push({ text: String(e), tone: "danger" });
      setItems([]);
    }
  }, [q, status, toast]);

  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (form.title.trim().length < 2) errs.title = t("c.required");
    if (!form.slot.trim()) errs.slot = "Сақтау орнын көрсетіңіз — затты кейін табу үшін";
    setFormErr(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const secret: Record<string, string> = {};
      if (form.secret.trim()) secret["сипат"] = form.secret.trim();
      await api.post("/api/items", {
        title: form.title, category: form.category, slot: form.slot,
        secret_attrs: secret, notes: "",
        risk_tier: form.category === "documents" ? "forbidden" : "normal",
      });
      toast.push({ text: t("it.saved"), tone: "ok" });
      setOpen(false);
      setForm({ title: "", category: "phone", slot: "", contact: "", secret: "" });
      await load();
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
          <h1>{t("it.title")}</h1>
          <div className="small muted">{t("it.sub")}</div>
        </div>
        <button className="btn btn-primary" onClick={() => setOpen(true)}><Icon name="plus" size={16} /> {t("it.add")}</button>
      </div>

      <div className="row wrap" style={{ gap: 8 }}>
        <div className="grow" style={{ position: "relative", minWidth: 220 }}>
          <input className="input" style={{ paddingLeft: 36 }} placeholder={`${t("c.search")}: «сөмке», «B-04»…`}
            value={q} onChange={(e) => setQ(e.target.value)} />
          <span style={{ position: "absolute", left: 12, top: 14, color: "var(--faint)" }}><Icon name="search" size={17} /></span>
        </div>
        <select className="select" style={{ width: 190 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t("it.status")}>
          <option value="">{t("c.all")}</option>
          {["detected", "verified", "stored", "reserved", "returned", "disposed", "transferred"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <section className="card" style={{ overflow: "hidden" }}>
        {items === null ? (
          <div className="col" style={{ gap: 10, padding: 16 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={44} />)}</div>
        ) : items.length === 0 ? (
          <Empty title={t("it.empty")} action={<button className="btn btn-sm btn-primary" onClick={() => setOpen(true)}>{t("it.add")}</button>} />
        ) : (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: 68 }}>{t("c.id")}</th><th>{t("it.title_f")}</th>
                  <th style={{ width: 108 }}>{t("it.category")}</th>
                  <th style={{ width: 72 }}>{t("it.slotShort")}</th>
                  <th style={{ width: 108 }}>{t("it.status")}</th>
                  <th style={{ width: 100 }}>{t("it.found")}</th>
                  <th style={{ width: 82 }}>{t("it.holdShort")}</th>
                  <th style={{ width: 96 }}>{t("c.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className="mono tiny faint nowrap">LF-{String(i.id).padStart(4, "0")}</td>
                    <td>
                      <Link to={`/items/${i.id}`} style={{ fontWeight: 600 }}>{i.title}</Link>
                      {i.secret_hint && (
                        <div className="tiny faint row" style={{ gap: 4, maxWidth: 300, overflow: "hidden", whiteSpace: "nowrap" }}>
                          <Icon name="shield" size={11} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", maxWidth: 260 }}>{i.secret_hint}</span>
                        </div>
                      )}
                    </td>
                    <td><span className="row" style={{ gap: 6 }}><CatIcon category={i.category} size={16} />{i.category_label}</span></td>
                    <td className="mono small">{i.slot || "—"}</td>
                    <td><ItemStatusBadge status={i.status} /></td>
                    <td className="small nowrap">{fmtShort(i.found_at, lang)}</td>
                    <td className="small nowrap">
                      {i.hold_days_left != null ? (
                        <Badge tone={i.hold_days_left <= 5 ? "warn" : "muted"}>{i.hold_days_left} күн</Badge>
                      ) : "—"}
                    </td>
                    <td>
                      <div className="row" style={{ gap: 4 }}>
                        <Link className="btn btn-sm btn-ghost nowrap" to={`/items/${i.id}`}>{t("c.open")}</Link>
                        <a className="btn btn-sm btn-ghost btn-icon" href={`/api/items/${i.id}/label.svg`} target="_blank" rel="noreferrer" title={t("it.label")} aria-label={t("it.label")}>
                          <Icon name="qr" size={15} />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {open && (
        <Modal title={t("it.add")} onClose={() => setOpen(false)}
          footer={<>
            <button className="btn" onClick={() => setOpen(false)}>{t("c.cancel")}</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => void submit()}>{t("c.save")}</button>
          </>}>
          <div className="field">
            <label className="label" htmlFor="it-title">{t("it.title_f")} <span className="req">*</span></label>
            <input id="it-title" className="input" autoFocus value={form.title} aria-invalid={!!formErr.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Samsung Galaxy A52 (қара қапта)" />
            {formErr.title && <span className="err"><Icon name="alert" size={13} />{formErr.title}</span>}
          </div>
          <div className="grid k2" style={{ gap: 12 }}>
            <div className="field">
              <label className="label" htmlFor="it-cat">{t("it.category")} <span className="req">*</span></label>
              <select id="it-cat" className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="it-slot">{t("it.slot")} <span className="req">*</span></label>
              <input id="it-slot" className="input mono" value={form.slot} aria-invalid={!!formErr.slot}
                onChange={(e) => setForm({ ...form, slot: e.target.value })} placeholder="A-03" />
              {formErr.slot && <span className="err"><Icon name="alert" size={13} />{formErr.slot}</span>}
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="it-secret">🔒 {t("it.secret")}</label>
            <textarea id="it-secret" className="textarea" value={form.secret}
              onChange={(e) => setForm({ ...form, secret: e.target.value })} placeholder={t("it.secret.hint")} />
            <span className="hint">Бұл өріс клиентке ешқашан көрінбейді — қайтару кезінде тірі сұралады.</span>
          </div>
          <div className="field">
            <label className="label" htmlFor="it-contact">{t("it.contact")}</label>
            <input id="it-contact" className="input" value={form.contact}
              onChange={(e) => setForm({ ...form, contact: e.target.value })} placeholder="+7 700 000 00 00" />
            <span className="hint">Тек маска сақталады (+7 700 *** 00) — толық нөмір базада ашық жатпайды.</span>
          </div>
          {form.category === "documents" && (
            <div className="notice warn"><Icon name="alert" size={16} /><span>{t("it.hidden")}. Бөлек протокол қажет.</span></div>
          )}
        </Modal>
      )}
    </div>
  );
}
