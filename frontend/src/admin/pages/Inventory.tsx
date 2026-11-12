import { FormEvent, Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  api,
  ApiError,
  BarcodeLookup,
  InventoryProduct,
  InventorySummary,
  LossIncident,
  LossIncidentStatus,
} from "../../shared/api";
import { fmtDateTime, fmtMoneyMinor, shopDateTimeInput, shopDateTimeToIso } from "../../shared/format";
import { Badge, Card, Empty, Icon, Modal, Segmented, Skeleton, Stat, useI18n, useToast } from "../../shared/ui";
import { useAuth } from "../main";

type ViewFilter = "all" | LossIncidentStatus;
type ModalState = "product" | "incident" | "adjust" | "transition" | null;
type ProductHistory = { action: string; quantity_delta: number; reason: string; incident_id: number | null; created_at: string };
type IncidentHistory = { action: string; note: string; actor: string; created_at: string };

const REASONS = [
  "exit_without_payment",
  "shelf_concealment",
  "payment_mismatch",
  "inventory_discrepancy",
  "other",
] as const;

const ACTION_LABELS: Record<string, string> = {
  opening_balance: "Бастапқы қалдық",
  manual_adjustment: "Қолмен түзету",
  confirmed_loss: "Расталған шығын",
  returned_goods: "Қайтарылған тауар",
};

const STATUS_TONES: Record<LossIncidentStatus, string> = {
  reported: "danger",
  investigating: "warn",
  confirmed: "danger",
  returned: "ok",
  false_alarm: "muted",
  closed: "muted",
};

const emptyProductForm = {
  sku: "",
  barcode: "",
  name: "",
  category: "",
  unit_price_kzt: "",
  stock_quantity: "0",
  low_stock_threshold: "3",
};

export default function Inventory() {
  const { t, lang } = useI18n();
  const { me } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState<InventoryProduct[] | null>(null);
  const [incidents, setIncidents] = useState<LossIncident[] | null>(null);
  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ViewFilter>("all");
  const [query, setQuery] = useState("");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [barcodeResult, setBarcodeResult] = useState<BarcodeLookup | null>(null);
  const [barcodeMessage, setBarcodeMessage] = useState<string | null>(null);
  const [barcodeBusy, setBarcodeBusy] = useState(false);
  const [modal, setModal] = useState<ModalState>(null);
  const [busy, setBusy] = useState(false);
  const [incidentNote, setIncidentNote] = useState("");
  const [selectedIncident, setSelectedIncident] = useState<LossIncident | null>(null);
  const [transitionTo, setTransitionTo] = useState<LossIncidentStatus | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<InventoryProduct | null>(null);
  const [productHistoryId, setProductHistoryId] = useState<number | null>(null);
  const [productHistory, setProductHistory] = useState<ProductHistory[]>([]);
  const [incidentHistoryId, setIncidentHistoryId] = useState<number | null>(null);
  const [incidentHistory, setIncidentHistory] = useState<IncidentHistory[]>([]);
  const [productForm, setProductForm] = useState(emptyProductForm);
  const [adjustment, setAdjustment] = useState({ delta: "1", reason: "" });
  const [incidentForm, setIncidentForm] = useState(() => ({
    product_id: "",
    source_event_id: searchParams.get("eventId") ?? "",
    quantity: "1",
    reason_code: "exit_without_payment" as string,
    occurred_at: shopDateTimeInput(),
    location: "",
    details: "",
  }));
  const canManage = me?.user.role === "owner" || me?.user.role === "manager";

  const load = useCallback(async () => {
    try {
      const [productResult, incidentResult, summaryResult] = await Promise.all([
        api.get<{ items: InventoryProduct[] }>("/api/inventory/products"),
        api.get<{ items: LossIncident[] }>("/api/inventory/incidents"),
        api.get<InventorySummary>("/api/inventory/summary"),
      ]);
      setProducts(productResult.items);
      setIncidents(incidentResult.items);
      setSummary(summaryResult);
      setLoadError(null);
    } catch (e) {
      const message = e instanceof ApiError ? e.message : "Тауарлар мен оқиғаларды жүктеу мүмкін болмады.";
      setLoadError(message);
      toast.push({ text: message, tone: "danger" });
    }
  }, [toast]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const eventId = searchParams.get("eventId");
    if (!eventId || !/^\d+$/.test(eventId)) return;
    setIncidentForm((form) => ({ ...form, source_event_id: eventId }));
    setModal("incident");
  }, [searchParams]);

  const filteredProducts = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return (products ?? []).filter((product) => (
      !term || product.name.toLocaleLowerCase().includes(term) || (product.sku ?? "").toLocaleLowerCase().includes(term)
        || (product.barcode ?? "").includes(query.trim())
    ));
  }, [products, query]);

  const filteredIncidents = useMemo(() => (
    (incidents ?? []).filter((incident) => filter === "all" || incident.status === filter)
  ), [filter, incidents]);

  const closeModal = () => {
    if (busy) return;
    setModal(null);
    setSelectedIncident(null);
    setSelectedProduct(null);
    setTransitionTo(null);
    setIncidentNote("");
  };

  const submitProduct = async (event: FormEvent) => {
    event.preventDefault();
    if (!canManage) return;
    setBusy(true);
    try {
      const payload = {
        sku: productForm.sku.trim() || null,
        barcode: productForm.barcode.trim() || null,
        name: productForm.name.trim(),
        category: productForm.category.trim(),
        unit_price_kzt: Number(productForm.unit_price_kzt || 0),
        low_stock_threshold: Number(productForm.low_stock_threshold),
      };
      if (selectedProduct) {
        await api.put(`/api/inventory/products/${selectedProduct.id}`, payload);
      } else {
        await api.post("/api/inventory/products", {
          ...payload,
          stock_quantity: Number(productForm.stock_quantity),
        });
      }
      toast.push({ text: selectedProduct ? "Тауар мәліметі жаңартылды." : "Тауар қойма тізіліміне қосылды.", tone: "ok" });
      setProductForm(emptyProductForm);
      setSelectedProduct(null);
      setModal(null);
      await load();
    } catch (e) {
      toast.push({ text: e instanceof ApiError ? e.message : "Тауарды қосу мүмкін болмады.", tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const lookupBarcode = async (event: FormEvent) => {
    event.preventDefault();
    const barcode = barcodeInput.trim();
    if (!/^\d{4,14}$/.test(barcode)) {
      setBarcodeResult(null);
      setBarcodeMessage("Штрихкодты 4–14 цифрмен енгізіңіз немесе сканерлеңіз.");
      return;
    }
    setBarcodeBusy(true);
    setBarcodeResult(null);
    setBarcodeMessage(null);
    try {
      const result = await api.get<BarcodeLookup>(
        `/api/inventory/products/barcode/${encodeURIComponent(barcode)}`,
      );
      setBarcodeResult(result);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setBarcodeMessage(t("inv.barcodeMissing"));
      } else {
        setBarcodeMessage(e instanceof ApiError ? e.message : "Штрихкодты тексеру мүмкін болмады.");
      }
    } finally {
      setBarcodeBusy(false);
    }
  };

  const reportBarcodeIncident = (lookup: BarcodeLookup) => {
    setIncidentForm((form) => ({
      ...form,
      product_id: String(lookup.product.id),
      details: `Штрихкод ${lookup.product.barcode} бойынша күдікті жағдай тексерілсін.`,
    }));
    setModal("incident");
  };

  const submitAdjustment = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedProduct || !canManage) return;
    const delta = Number(adjustment.delta);
    if (!Number.isInteger(delta) || delta === 0) {
      toast.push({ text: "Қалдық өзгерісін нөлден бөлек бүтін санмен енгізіңіз.", tone: "warn" });
      return;
    }
    setBusy(true);
    try {
      await api.post(`/api/inventory/products/${selectedProduct.id}/adjust`, {
        delta,
        reason: adjustment.reason.trim(),
      });
      toast.push({ text: "Қойма қалдығы өзгертілді; әрекет тарихқа жазылды.", tone: "ok" });
      setModal(null);
      setSelectedProduct(null);
      setAdjustment({ delta: "1", reason: "" });
      await load();
    } catch (e) {
      toast.push({ text: e instanceof ApiError ? e.message : "Қойма қалдығын өзгерту мүмкін болмады.", tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const submitIncident = async (event: FormEvent) => {
    event.preventDefault();
    const occurredAt = shopDateTimeToIso(incidentForm.occurred_at);
    if (!occurredAt) {
      toast.push({ text: "Оқиғаның болған уақытын тексеріңіз.", tone: "warn" });
      return;
    }
    setBusy(true);
    try {
      await api.post("/api/inventory/incidents", {
        product_id: incidentForm.product_id ? Number(incidentForm.product_id) : null,
        source_event_id: incidentForm.source_event_id ? Number(incidentForm.source_event_id) : null,
        quantity: Number(incidentForm.quantity),
        reason_code: incidentForm.reason_code,
        occurred_at: occurredAt,
        location: incidentForm.location.trim(),
        details: incidentForm.details.trim(),
      });
      toast.push({ text: "Оқиға тексеруге тіркелді. Тауар әлі шығын деп есептелген жоқ.", tone: "ok" });
      setModal(null);
      setIncidentForm({
        product_id: "",
        source_event_id: "",
        quantity: "1",
        reason_code: "exit_without_payment",
        occurred_at: shopDateTimeInput(),
        location: "",
        details: "",
      });
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("eventId");
        return next;
      }, { replace: true });
      await load();
    } catch (e) {
      toast.push({ text: e instanceof ApiError ? e.message : "Оқиғаны тіркеу мүмкін болмады.", tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const startInvestigation = async (incident: LossIncident) => {
    setBusy(true);
    try {
      await api.post(`/api/inventory/incidents/${incident.id}/transition`, {
        to: "investigating",
        note: "Жедел тексеру басталды.",
        version: incident.version,
      });
      toast.push({ text: `#${incident.id}: жедел тексеру басталды.`, tone: "ok" });
      await load();
    } catch (e) {
      toast.push({ text: e instanceof ApiError ? e.message : "Тексеруді бастау мүмкін болмады.", tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const openTransition = (incident: LossIncident, to: LossIncidentStatus) => {
    setSelectedIncident(incident);
    setTransitionTo(to);
    setIncidentNote("");
    setModal("transition");
  };

  const submitTransition = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedIncident || !transitionTo) return;
    if (incidentNote.trim().length < 4) {
      toast.push({ text: "Тексеру нәтижесін кемінде 4 таңбамен түсіндіріңіз.", tone: "warn" });
      return;
    }
    setBusy(true);
    try {
      await api.post(`/api/inventory/incidents/${selectedIncident.id}/transition`, {
        to: transitionTo,
        note: incidentNote.trim(),
        version: selectedIncident.version,
      });
      toast.push({ text: `#${selectedIncident.id}: ${t(`inv.status.${transitionTo}`)}.`, tone: "ok" });
      setModal(null);
      setSelectedIncident(null);
      setTransitionTo(null);
      setIncidentNote("");
      await load();
    } catch (e) {
      toast.push({ text: e instanceof ApiError ? e.message : "Оқиға мәртебесін өзгерту мүмкін болмады.", tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const toggleProductHistory = async (product: InventoryProduct) => {
    if (productHistoryId === product.id) {
      setProductHistoryId(null);
      return;
    }
    try {
      const result = await api.get<{ items: ProductHistory[] }>(`/api/inventory/products/${product.id}/history`);
      setProductHistory(result.items);
      setProductHistoryId(product.id);
    } catch (e) {
      toast.push({ text: e instanceof ApiError ? e.message : "Қалдық тарихын жүктеу мүмкін болмады.", tone: "danger" });
    }
  };

  const toggleIncidentHistory = async (incident: LossIncident) => {
    if (incidentHistoryId === incident.id) {
      setIncidentHistoryId(null);
      return;
    }
    try {
      const result = await api.get<{ items: IncidentHistory[] }>(`/api/inventory/incidents/${incident.id}/history`);
      setIncidentHistory(result.items);
      setIncidentHistoryId(incident.id);
    } catch (e) {
      toast.push({ text: e instanceof ApiError ? e.message : "Оқиға тарихын жүктеу мүмкін болмады.", tone: "danger" });
    }
  };

  const openNewProduct = (barcode = "") => {
    setSelectedProduct(null);
    setProductForm({ ...emptyProductForm, barcode });
    setModal("product");
  };

  const openEditProduct = (product: InventoryProduct) => {
    setSelectedProduct(product);
    setProductForm({
      sku: product.sku ?? "",
      barcode: product.barcode ?? "",
      name: product.name,
      category: product.category,
      unit_price_kzt: String(Math.round(product.unit_price_minor / 100)),
      stock_quantity: String(product.stock_quantity),
      low_stock_threshold: String(product.low_stock_threshold),
    });
    setModal("product");
  };

  const statusOptions: { value: ViewFilter; label: string }[] = [
    { value: "all", label: t("c.all") },
    { value: "reported", label: t("inv.status.reported") },
    { value: "investigating", label: t("inv.status.investigating") },
    { value: "confirmed", label: t("inv.status.confirmed") },
    { value: "returned", label: t("inv.status.returned") },
    { value: "false_alarm", label: t("inv.status.false_alarm") },
    { value: "closed", label: t("inv.status.closed") },
  ];

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row wrap">
        <div className="grow">
          <h1>{t("inv.title")}</h1>
          <div className="small muted">{t("inv.subtitle")}</div>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          {canManage && (
            <button className="btn" onClick={() => openNewProduct()}>
              <Icon name="plus" size={15} /> {t("inv.addProduct")}
            </button>
          )}
          <button className="btn btn-primary" onClick={() => setModal("incident")}>
            <Icon name="alert" size={15} /> {t("inv.reportIncident")}
          </button>
        </div>
      </div>

      <div className="notice info">
        <Icon name="shield" size={16} />
        <span>{t("inv.auditNote")}</span>
      </div>
      <div className="notice muted tiny">
        <Icon name="db" size={15} />
        <span>{t("inv.demoNotice")}</span>
      </div>
      <div className="notice info tiny">
        <Icon name="shield" size={15} />
        <span>{t("inv.barcodeCaution")}</span>
      </div>

      {loadError && <div className="notice danger"><Icon name="alert" size={16} />{loadError}</div>}

      <div className="grid k4">
        {summary ? (
          <>
            <Stat label={t("inv.productCount")} value={summary.product_count} />
            <Stat label={t("inv.stockUnits")} value={summary.stock_units} />
            <Stat label={t("inv.lowStock")} value={summary.low_stock_count} tone={summary.low_stock_count ? "warn" : undefined} />
            <Stat label={t("inv.openCases")} value={summary.active_reports} tone={summary.active_reports ? "danger" : undefined} />
            <Stat label={t("inv.confirmedLoss")} value={fmtMoneyMinor(summary.estimated_loss_minor, lang)} sub={`${summary.confirmed_count} расталды · ${summary.returned_count} қайтарылды`} />
          </>
        ) : (
          [0, 1, 2, 3].map((key) => <Skeleton key={key} h={92} />)
        )}
      </div>

      <Card title={t("inv.barcodeLookup")}>
        <form className="row wrap" style={{ gap: 8 }} onSubmit={(event) => void lookupBarcode(event)}>
          <input
            className="input grow"
            inputMode="numeric"
            pattern="[0-9]{4,14}"
            maxLength={14}
            autoFocus
            autoComplete="off"
            value={barcodeInput}
            onChange={(event) => {
              setBarcodeInput(event.target.value.replace(/\D/g, "").slice(0, 14));
              setBarcodeResult(null);
              setBarcodeMessage(null);
            }}
            placeholder={t("inv.barcodePlaceholder")}
            aria-label={t("inv.barcode")}
          />
          <button className="btn btn-primary" disabled={barcodeBusy}>
            {barcodeBusy ? t("c.loading") : t("inv.barcodeLookup")}
          </button>
        </form>
        <div className="tiny muted" style={{ marginTop: 8 }}>{t("inv.barcodeScannerHelp")}</div>
        {barcodeMessage && (
          <div className={`notice ${barcodeMessage === t("inv.barcodeMissing") ? "warn" : "danger"} small`} style={{ marginTop: 12 }}>
            {barcodeMessage}
            {barcodeMessage === t("inv.barcodeMissing") && canManage && (
              <> <button className="btn btn-sm" onClick={() => openNewProduct(barcodeInput.trim())}>{t("inv.addProduct")}</button></>
            )}
          </div>
        )}
        {barcodeResult && (
          <div className="card" style={{ padding: 12, marginTop: 12 }}>
            <div className="row wrap" style={{ gap: 8 }}>
              <strong>{barcodeResult.product.name}</strong>
              <Badge tone={barcodeResult.inventory_status === "in_stock" ? "ok" : "danger"}>
                {barcodeResult.inventory_status === "in_stock" ? t("inv.stockExpectedPositive") : t("inv.stockExpectedZero")}
              </Badge>
              {barcodeResult.active_incidents > 0 && (
                <Badge tone="warn">{t("inv.activeProductIncidents")}: {barcodeResult.active_incidents}</Badge>
              )}
            </div>
            <div className="small muted" style={{ marginTop: 6 }}>
              {t("inv.barcode")}: <span className="mono">{barcodeResult.product.barcode}</span>
              {" · "}{t("inv.stockExpected")}: <strong>{barcodeResult.product.stock_quantity} дана</strong>
              {" · "}{fmtMoneyMinor(barcodeResult.product.unit_price_minor, lang)}
            </div>
            {barcodeResult.latest_incident && (
              <div className="tiny muted" style={{ marginTop: 5 }}>
                {t("inv.latestProductIncident")}: #{barcodeResult.latest_incident.id} ·{" "}
                {t(`inv.status.${barcodeResult.latest_incident.status}`)} ·{" "}
                {fmtDateTime(barcodeResult.latest_incident.detected_at, lang)}
              </div>
            )}
            <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
              <button className="btn btn-sm" onClick={() => setQuery(barcodeResult.product.barcode ?? "")}>
                Тауарлар тізімінен көрсету
              </button>
              <button className="btn btn-sm btn-primary" onClick={() => reportBarcodeIncident(barcodeResult)}>
                {t("inv.reportScannedProduct")}
              </button>
            </div>
          </div>
        )}
      </Card>

      <Card
        title={t("inv.products")}
        right={products && <Badge tone="muted">{products.length}</Badge>}
        pad={false}
      >
        <div style={{ padding: 14 }}>
          <input
            className="input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`${t("c.search")}: атауы, коды немесе штрихкод`}
            aria-label={t("c.search")}
          />
        </div>
        {products === null ? (
          <div className="col" style={{ gap: 10, padding: 16 }}><Skeleton h={48} /><Skeleton h={48} /></div>
        ) : filteredProducts.length === 0 ? (
          <Empty
            title={t("inv.emptyProducts")}
            action={canManage ? <button className="btn btn-sm btn-primary" onClick={() => openNewProduct()}>{t("inv.addProduct")}</button> : undefined}
          />
        ) : (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t("inv.sku")}</th><th>{t("inv.barcode")}</th><th>{t("inv.productName")}</th><th>{t("inv.category")}</th>
                  <th>{t("inv.unitPrice")}</th><th>{t("inv.stock")}</th><th>{t("c.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product) => (
                  <Fragment key={product.id}>
                    <tr>
                      <td className="mono small">{product.sku || "—"}</td>
                      <td className="mono small">{product.barcode || "—"}</td>
                      <td>
                        <strong>{product.name}</strong>
                        {product.is_demo && <div className="tiny faint">Демо тауар</div>}
                      </td>
                      <td className="small">{product.category || "—"}</td>
                      <td className="small nowrap">{fmtMoneyMinor(product.unit_price_minor, lang)}</td>
                      <td>
                        <Badge tone={product.stock_quantity === 0 ? "danger" : product.low_stock ? "warn" : "ok"}>
                          {product.stock_quantity} дана
                        </Badge>
                        <div className="tiny faint">{t("inv.lowThreshold")}: {product.low_stock_threshold}</div>
                      </td>
                      <td>
                        <div className="row wrap" style={{ gap: 4 }}>
                          {canManage && (
                            <>
                              <button className="btn btn-sm" onClick={() => openEditProduct(product)}>Өңдеу</button>
                              <button className="btn btn-sm" onClick={() => { setSelectedProduct(product); setModal("adjust"); }}>
                                {t("inv.adjust")}
                              </button>
                            </>
                          )}
                          <button className="btn btn-sm btn-ghost" onClick={() => void toggleProductHistory(product)}>
                            {productHistoryId === product.id ? "Жасыру" : t("inv.history")}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {productHistoryId === product.id && (
                      <tr>
                        <td colSpan={7}>
                          <div className="col" style={{ gap: 6, padding: "4px 0" }}>
                            {productHistory.length === 0 ? <span className="tiny muted">Қалдық өзгерісі тіркелмеген.</span> : productHistory.map((entry, index) => (
                              <div key={`${entry.created_at}-${index}`} className="row wrap small">
                                <span className="mono">{entry.quantity_delta > 0 ? "+" : ""}{entry.quantity_delta}</span>
                                <span>{ACTION_LABELS[entry.action] ?? entry.action}</span>
                                <span className="muted">{entry.reason}</span>
                                <span className="grow" />
                                <span className="tiny faint">{fmtDateTime(entry.created_at, lang)}</span>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title={t("inv.incidents")}
        right={<Badge tone={summary?.active_reports ? "danger" : "muted"}>{summary?.active_reports ?? 0} ашық</Badge>}
        pad={false}
      >
        <div style={{ padding: 12, overflowX: "auto" }}>
          <Segmented<ViewFilter>
            ariaLabel={t("c.filters")}
            value={filter}
            onChange={setFilter}
            options={statusOptions}
          />
        </div>
        {incidents === null ? (
          <div className="col" style={{ gap: 10, padding: 16 }}><Skeleton h={72} /><Skeleton h={72} /></div>
        ) : filteredIncidents.length === 0 ? (
          <Empty title={t("inv.emptyIncidents")} hint={t("inv.auditNote")} />
        ) : (
          <div className="col" style={{ gap: 10, padding: 14 }}>
            {filteredIncidents.map((incident) => (
              <article key={incident.id} className="card" style={{ padding: 14 }}>
                <div className="row wrap" style={{ gap: 8 }}>
                  <strong className="mono">#{incident.id}</strong>
                  <Badge tone={STATUS_TONES[incident.status]} dot>{t(`inv.status.${incident.status}`)}</Badge>
                  {incident.is_demo && <Badge tone="muted">Демо</Badge>}
                  <span className="grow" />
                  <span className="tiny muted">{t("inv.detected")}: {fmtDateTime(incident.detected_at, lang)}</span>
                </div>
                <div className="grid k2" style={{ gap: 8, marginTop: 10 }}>
                  <div>
                    <div className="small" style={{ fontWeight: 650 }}>{incident.product_name ?? "Тауар белгісіз"}</div>
                    <div className="tiny muted">
                      {incident.sku && <>{incident.sku} · </>}
                      {incident.quantity} дана · {fmtMoneyMinor(incident.estimated_loss_minor, lang)}
                    </div>
                  </div>
                  <div className="small">
                    <strong>{t("inv.reason")}:</strong> {t(`inv.reason.${incident.reason_code}`)}
                    {incident.location && <div className="tiny muted">{t("inv.location")}: {incident.location}</div>}
                  </div>
                  <div className="small">
                    <strong>{t("inv.occurred")}:</strong> {fmtDateTime(incident.occurred_at, lang)}
                  </div>
                  {incident.response_seconds != null && (
                    <div className="small">
                      <strong>{t("inv.responseTime")}:</strong>{" "}
                      {Math.floor(incident.response_seconds / 60)} мин {incident.response_seconds % 60} сек
                    </div>
                  )}
                  <div className="small">
                    <strong>{t("inv.reporter")}:</strong> {incident.reported_by}
                  </div>
                  <div className="small" style={{ gridColumn: "1 / -1" }}>{incident.details}</div>
                  {incident.resolution_note && (
                    <div className="notice muted small" style={{ gridColumn: "1 / -1", padding: 9 }}>
                      <strong>{t("inv.resolution")}:</strong> {incident.resolution_note}
                    </div>
                  )}
                  {incident.returned_at && (
                    <div className="small" style={{ gridColumn: "1 / -1" }}>
                      <strong>{t("inv.returnedAt")}:</strong> {fmtDateTime(incident.returned_at, lang)}
                    </div>
                  )}
                  {incident.source_event_id && (
                    <div className="small" style={{ gridColumn: "1 / -1" }}>
                      <strong>{t("inv.linkedEvent")}:</strong>{" "}
                      <Link to={`/events/${incident.source_event_id}`}>#{incident.source_event_id} · оқиғаны ашу</Link>
                      {incident.event_confidence && <span className="muted"> · сигнал сенімділігі: {t(`ev.confidence.${incident.event_confidence}`)}</span>}
                    </div>
                  )}
                </div>
                <div className="row wrap" style={{ gap: 6, marginTop: 12 }}>
                  {(incident.status === "reported") && (
                    <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => void startInvestigation(incident)}>
                      {t("inv.startReview")}
                    </button>
                  )}
                  {canManage && (incident.status === "reported" || incident.status === "investigating") && (
                    <>
                      <button className="btn btn-sm" disabled={busy} onClick={() => openTransition(incident, "confirmed")}>{t("inv.confirmLoss")}</button>
                      <button className="btn btn-sm" disabled={busy} onClick={() => openTransition(incident, "false_alarm")}>{t("inv.falseAlarm")}</button>
                    </>
                  )}
                  {canManage && incident.status === "confirmed" && (
                    <button className="btn btn-sm" disabled={busy} onClick={() => openTransition(incident, "returned")}>{t("inv.markReturned")}</button>
                  )}
                  {canManage && ["confirmed", "returned", "false_alarm"].includes(incident.status) && (
                    <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => openTransition(incident, "closed")}>{t("inv.close")}</button>
                  )}
                  <button className="btn btn-sm btn-ghost" onClick={() => void toggleIncidentHistory(incident)}>
                    {incidentHistoryId === incident.id ? t("inv.hideHistory") : t("inv.incidentHistory")}
                  </button>
                </div>
                {incidentHistoryId === incident.id && (
                  <div className="col" style={{ gap: 6, marginTop: 10, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                    {incidentHistory.map((entry, index) => (
                      <div key={`${entry.created_at}-${index}`} className="row wrap tiny">
                        <Badge tone={STATUS_TONES[(entry.action in STATUS_TONES ? entry.action : "reported") as LossIncidentStatus]}>
                          {entry.action in STATUS_TONES ? t(`inv.status.${entry.action}`) : entry.action}
                        </Badge>
                        <span>{entry.note}</span>
                        <span className="grow" />
                        <span className="faint">{entry.actor} · {fmtDateTime(entry.created_at, lang)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </Card>

      {modal === "product" && canManage && (
        <Modal title={selectedProduct ? t("inv.editProduct") : t("inv.addProduct")} onClose={closeModal}>
          <form className="col" style={{ gap: 12 }} onSubmit={(event) => void submitProduct(event)}>
            <div className="grid k2">
              <div className="field">
                <label className="label" htmlFor="sku">{t("inv.sku")}</label>
                <input id="sku" className="input" maxLength={48} value={productForm.sku} onChange={(event) => setProductForm({ ...productForm, sku: event.target.value })} />
              </div>
              <div className="field">
                <label className="label" htmlFor="barcode">{t("inv.barcode")}</label>
                <input id="barcode" className="input" inputMode="numeric" pattern="[0-9]{4,14}" maxLength={14} value={productForm.barcode} onChange={(event) => setProductForm({ ...productForm, barcode: event.target.value.replace(/\D/g, "").slice(0, 14) })} placeholder="EAN / UPC" />
              </div>
              <div className="field">
                <label className="label" htmlFor="product-name">{t("inv.productName")} *</label>
                <input id="product-name" className="input" minLength={2} maxLength={160} required autoFocus value={productForm.name} onChange={(event) => setProductForm({ ...productForm, name: event.target.value })} />
              </div>
              <div className="field">
                <label className="label" htmlFor="product-category">{t("inv.category")}</label>
                <input id="product-category" className="input" maxLength={80} value={productForm.category} onChange={(event) => setProductForm({ ...productForm, category: event.target.value })} />
              </div>
              <div className="field">
                <label className="label" htmlFor="product-price">{t("inv.unitPrice")}</label>
                <input id="product-price" className="input" type="number" min="0" step="1" value={productForm.unit_price_kzt} onChange={(event) => setProductForm({ ...productForm, unit_price_kzt: event.target.value })} />
              </div>
              {!selectedProduct && <div className="field">
                <label className="label" htmlFor="product-stock">{t("inv.stock")}</label>
                <input id="product-stock" className="input" type="number" min="0" max="1000000" step="1" required value={productForm.stock_quantity} onChange={(event) => setProductForm({ ...productForm, stock_quantity: event.target.value })} />
              </div>}
              <div className="field">
                <label className="label" htmlFor="product-threshold">{t("inv.lowThreshold")}</label>
                <input id="product-threshold" className="input" type="number" min="0" max="1000000" step="1" required value={productForm.low_stock_threshold} onChange={(event) => setProductForm({ ...productForm, low_stock_threshold: event.target.value })} />
              </div>
            </div>
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn" onClick={closeModal}>{t("c.cancel")}</button>
              <button className="btn btn-primary" disabled={busy}>{t("c.save")}</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "adjust" && selectedProduct && canManage && (
        <Modal title={`${t("inv.adjust")}: ${selectedProduct.name}`} onClose={closeModal}>
          <form className="col" style={{ gap: 12 }} onSubmit={(event) => void submitAdjustment(event)}>
            <div className="notice muted small">
              Қазіргі қалдық: <strong>{selectedProduct.stock_quantity}</strong> дана.
              Қосуға оң сан, азайтуға теріс сан енгізіңіз.
            </div>
            <div className="field">
              <label className="label" htmlFor="delta">{t("inv.adjustment")}</label>
              <input id="delta" className="input" type="number" step="1" required value={adjustment.delta} onChange={(event) => setAdjustment({ ...adjustment, delta: event.target.value })} />
            </div>
            <div className="field">
              <label className="label" htmlFor="adjust-reason">{t("inv.adjustmentReason")}</label>
              <input id="adjust-reason" className="input" minLength={3} maxLength={240} required value={adjustment.reason} onChange={(event) => setAdjustment({ ...adjustment, reason: event.target.value })} placeholder="Мысалы: түгендеу нәтижесі" />
            </div>
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn" onClick={closeModal}>{t("c.cancel")}</button>
              <button className="btn btn-primary" disabled={busy}>{t("c.save")}</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "incident" && (
        <Modal title={t("inv.reportIncident")} onClose={closeModal}>
          <form className="col" style={{ gap: 12 }} onSubmit={(event) => void submitIncident(event)}>
            <div className="notice warn small">{t("inv.auditNote")}</div>
            <div className="grid k2">
              <div className="field">
                <label className="label" htmlFor="incident-product">{t("inv.productName")}</label>
                <select id="incident-product" className="select" value={incidentForm.product_id} onChange={(event) => setIncidentForm({ ...incidentForm, product_id: event.target.value })}>
                  <option value="">Тауар белгісіз / қоймада жоқ</option>
                  {(products ?? []).map((product) => <option key={product.id} value={product.id}>{product.name} · {product.stock_quantity} дана</option>)}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="incident-reason">{t("inv.reason")}</label>
                <select id="incident-reason" className="select" value={incidentForm.reason_code} onChange={(event) => setIncidentForm({ ...incidentForm, reason_code: event.target.value })}>
                  {REASONS.map((reason) => <option key={reason} value={reason}>{t(`inv.reason.${reason}`)}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="incident-quantity">{t("inv.quantity")}</label>
                <input id="incident-quantity" className="input" type="number" min="1" max="100000" required value={incidentForm.quantity} onChange={(event) => setIncidentForm({ ...incidentForm, quantity: event.target.value })} />
              </div>
              <div className="field">
                <label className="label" htmlFor="incident-time">{t("inv.occurred")}</label>
                <input id="incident-time" className="input" type="datetime-local" required value={incidentForm.occurred_at} onChange={(event) => setIncidentForm({ ...incidentForm, occurred_at: event.target.value })} />
              </div>
              <div className="field">
                <label className="label" htmlFor="incident-location">{t("inv.location")}</label>
                <input id="incident-location" className="input" maxLength={120} value={incidentForm.location} onChange={(event) => setIncidentForm({ ...incidentForm, location: event.target.value })} placeholder="Мысалы: 3-сөре, шығаберіс" />
              </div>
              <div className="field">
                <label className="label" htmlFor="incident-event">{t("inv.linkedEvent")} ID</label>
                <input id="incident-event" className="input" type="number" min="1" value={incidentForm.source_event_id} onChange={(event) => setIncidentForm({ ...incidentForm, source_event_id: event.target.value })} />
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="incident-details">{t("inv.details")} *</label>
              <textarea id="incident-details" className="textarea" minLength={8} maxLength={2000} required value={incidentForm.details} onChange={(event) => setIncidentForm({ ...incidentForm, details: event.target.value })} placeholder="Тек байқалған әрекетті жазыңыз. Адамның ниеті туралы жорамал қоспаңыз." />
            </div>
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn" onClick={closeModal}>{t("c.cancel")}</button>
              <button className="btn btn-primary" disabled={busy}>{t("inv.reportIncident")}</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "transition" && selectedIncident && transitionTo && (
        <Modal title={t(`inv.status.${transitionTo}`)} onClose={closeModal}>
          <form className="col" style={{ gap: 12 }} onSubmit={(event) => void submitTransition(event)}>
            <div className="notice warn small">
              {selectedIncident.product_name ?? "Тауар белгісіз"} · {selectedIncident.quantity} дана.
              {transitionTo === "confirmed" && " Расталғанда қойма қалдығы автоматты азаяды."}
              {transitionTo === "returned" && " Қайтарылғанда қойма қалдығы қайта көбейеді."}
            </div>
            <div className="field">
              <label className="label" htmlFor="resolution-note">{t("inv.resolution")} *</label>
              <textarea id="resolution-note" className="textarea" minLength={4} maxLength={2000} required autoFocus value={incidentNote} onChange={(event) => setIncidentNote(event.target.value)} placeholder="Камера, касса чегі, түгендеу немесе қайтару дәлелі туралы жазыңыз." />
            </div>
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn" onClick={closeModal}>{t("c.cancel")}</button>
              <button className="btn btn-primary" disabled={busy}>{t("c.save")}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
