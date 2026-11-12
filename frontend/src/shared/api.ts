const API_ERROR_MESSAGES: Record<string, string> = {
  csrf_invalid: "Қауіпсіздік токені жарамсыз. Бетті жаңартып қайталап көріңіз.",
  invalid_email: "Email мекенжайын дұрыс енгізіңіз.",
  full_name_required: "Аты-жөнін толық енгізіңіз.",
  product_slug_taken: "Бұл каталог сілтемесі бұрын қолданылған.",
  office_not_found: "Кеңсе табылмады.",
  survey_not_found: "Сауалнама жауабы табылмады.",
  demo_media_unavailable: "Демо сценарийде ашылатын камера жазбасы жоқ.",
  demo_mode_disabled: "Бұл ортада демо оқиғасын жазу өшірілген.",
  auth_required: "Жүйеге кіру қажет.",
  session_expired: "Жүйеге кіру уақыты аяқталды. Қайта кіріңіз.",
  user_disabled: "Бұл пайдаланушының есептік жазбасы өшірілген.",
  forbidden_role: "Бұл әрекетті орындауға рұқсатыңыз жоқ.",
  invalid_credentials: "Электрондық пошта немесе құпия сөз қате.",
  totp_required: "Бір реттік растау кодын енгізіңіз.",
  too_many_attempts: "Әрекет саны шектен асты. Кейінірек қайталап көріңіз.",
  not_found: "Сұралған дерек табылмады.",
  event_not_found: "Оқиға табылмады.",
  item_not_found: "Зат табылмады.",
  case_not_found: "Өтінім табылмады.",
  camera_not_found: "Камера табылмады.",
  title_required: "Заттың атауын енгізіңіз.",
  unknown_category: "Зат санаты белгісіз.",
  category_not_supported: "Бұл санатқа қолдау көрсетілмейді.",
  invalid_phone: "Телефон нөмірін тексеріңіз.",
  invalid_day: "Күнді тексеріңіз.",
  invalid_time: "Уақытты тексеріңіз.",
  rate_limited: "Сұрау саны шектен асты. Кейінірек қайталап көріңіз.",
  version_conflict: "Деректер басқа пайдаланушымен өзгертілді. Бетті жаңартып, қайталап көріңіз.",
  invalid_transition: "Бұл мәртебеге ауысуға болмайды.",
  false_alarm_reason_required: "Жалған дабылдың себебін таңдаңыз.",
  item_unavailable: "Зат бос емес немесе беріліп қойған.",
  already_reserved: "Зат басқа өтінімге бекітілген.",
  secret_attributes_must_be_checked: "Затты бермес бұрын жасырын белгілерін тексеріңіз.",
  no_approved_item: "Беруге мақұлданған зат жоқ.",
  product_not_found: "Тауар табылмады.",
  product_sku_taken: "Бұл тауар коды бұрын тіркелген.",
  product_barcode_taken: "Бұл штрихкод басқа тауарға тіркелген.",
  stock_below_zero: "Қалдықты нөлден төмен түсіруге болмайды.",
  loss_incident_not_found: "Шығын оқиғасы табылмады.",
  invalid_loss_transition: "Оқиғаны бұл мәртебеге ауыстыруға болмайды.",
  loss_resolution_note_required: "Шешімнің негіздемесін енгізіңіз.",
  stock_adjustment_required: "Қалдық өзгерісі нөлден бөлек болуы керек.",
  email_taken: "Бұл электрондық пошта тіркелген.",
  weak_password: "Құпия сөз тым әлсіз.",
  cannot_deactivate_self: "Өз есептік жазбаңызды өшіре алмайсыз.",
  last_owner: "Соңғы иені өшіруге немесе рөлін өзгертуге болмайды.",
  internal_error: "Серверде қате шықты. Кейінірек қайталап көріңіз.",
  network_error: "Сервермен байланыс орнату мүмкін болмады. Интернет байланысын тексеріп, қайталап көріңіз.",
};

const API_STATUS_MESSAGES: Record<number, string> = {
  400: "Сұрауды тексеріңіз.",
  401: "Жүйеге кіру қажет немесе сессия мерзімі аяқталған.",
  403: "Бұл әрекетті орындауға рұқсатыңыз жоқ.",
  404: "Сұралған дерек табылмады.",
  409: "Әрекетті орындау мүмкін болмады. Деректерді жаңартып, қайталап көріңіз.",
  422: "Енгізілген деректерді тексеріңіз.",
  429: "Сұрау саны шектен асты. Кейінірек қайталап көріңіз.",
  500: "Серверде қате шықты. Кейінірек қайталап көріңіз.",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function errorCode(detail: unknown): string | undefined {
  if (typeof detail === "string") return detail;
  const code = isRecord(detail) ? detail.code : undefined;
  return typeof code === "string" ? code : undefined;
}

function errorMessage(status: number, detail: unknown): string {
  const code = errorCode(detail);
  if (code && API_ERROR_MESSAGES[code]) return API_ERROR_MESSAGES[code];
  const message = isRecord(detail) ? detail.message : undefined;
  if (typeof message === "string" && /[ӘәҒғҚқҢңӨөҰұҮүҺһІі]/.test(message)) return message;
  return API_STATUS_MESSAGES[status] ?? "Сұрауды орындау мүмкін болмады.";
}

export class ApiError extends Error {
  status: number;
  detail: unknown;
  constructor(status: number, detail: unknown) {
    super(errorMessage(status, detail));
    this.name = "Қате";
    this.status = status;
    this.detail = detail;
  }
  get code(): string | undefined {
    return errorCode(this.detail);
  }
}

type Opts = { method?: string; body?: unknown; signal?: AbortSignal };

async function request<T>(path: string, opts: Opts = {}): Promise<T> {
  let res: Response;
  try {
    const method = (opts.method ?? "GET").toUpperCase();
    const csrf = document.cookie.split(";").map((part) => part.trim())
      .find((part) => part.startsWith("se_csrf="))?.slice("se_csrf=".length);
    const headers = new Headers();
    if (opts.body) headers.set("Content-Type", "application/json");
    if (csrf && !["GET", "HEAD", "OPTIONS"].includes(method)) headers.set("X-CSRF-Token", decodeURIComponent(csrf));
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError(0, "network_error");
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const detail = isRecord(data) && "detail" in data ? data.detail : data ?? "error";
    throw new ApiError(res.status, detail);
  }
  return data as T;
}

function safeJson(text: string): unknown {
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

export const api = {
  get: <T>(p: string, signal?: AbortSignal) => request<T>(p, { signal }),
  post: <T>(p: string, body?: unknown) => request<T>(p, { method: "POST", body: body ?? {} }),
  put: <T>(p: string, body: unknown) => request<T>(p, { method: "PUT", body }),
  del: <T>(p: string) => request<T>(p, { method: "DELETE" }),
};

export type Me = {
  user: { id: number; email: string; full_name: string; role: string; store_id: number; totp_enabled: boolean; last_login_at: string | null };
  store: StoreInfo;
};

export type StoreInfo = {
  id: number; slug: string; name: string; address: string; tz: string; phone: string;
  brand_color: string; open_hour: number; close_hour: number; retention_days: number;
  retention_policy_verified: boolean;
};

export type EventItem = {
  id: number; seq: number; type: string; type_label: string; demo: boolean; camera: string | null; zone: string;
  confidence: "high" | "medium" | "low"; pos_match: string; occurred_at: string; received_at: string;
  late: boolean; clock_skew_ms: number; status: "new" | "confirmed" | "false_alarm" | "resolved";
  ack_at: string | null; ack_by: string | null; false_alarm_reason: string | null;
  false_alarm_reason_label: string; resolved_at: string | null; resolved_by: string | null;
  resolution_note: string | null; version: number; duration_sec: number; escalated: boolean;
  thumb_url: string; action_url: string;
};

export type EventDetail = EventItem & {
  actions: { action: string; at: string; actor: string; payload: Record<string, unknown> }[];
  label_revisions: { label: string; reason: string; at: string }[];
  can: { ack: boolean; classify: boolean; resolve: boolean; unblur: boolean };
};

export type Item = {
  id: number; title: string; category: string; category_label: string; slot: string;
  status: string; found_at: string; hold_until: string | null; risk_tier: string; notes: string;
  public_visible: boolean; version: number; secret_hint: string; has_photo: boolean;
  thumb_url: string | null; allowed_transitions: string[]; hold_days_left?: number | null;
};

export type InventoryProduct = {
  id: number;
  sku: string | null;
  barcode: string | null;
  name: string;
  category: string;
  unit_price_minor: number;
  stock_quantity: number;
  low_stock_threshold: number;
  low_stock: boolean;
  active: boolean;
  is_demo: boolean;
  updated_at: string;
};

export type BarcodeLookup = {
  product: InventoryProduct;
  inventory_status: "in_stock" | "out_of_stock";
  active_incidents: number;
  latest_incident: { id: number; status: LossIncidentStatus; detected_at: string } | null;
};

export type LossIncidentStatus =
  | "reported"
  | "investigating"
  | "confirmed"
  | "returned"
  | "false_alarm"
  | "closed";

export type LossIncident = {
  id: number;
  product_id: number | null;
  product_name: string | null;
  sku: string | null;
  source_event_id: number | null;
  event_type: string | null;
  event_confidence: "high" | "medium" | "low" | null;
  quantity: number;
  unit_price_minor: number;
  estimated_loss_minor: number;
  reason_code: string;
  reason_label: string;
  location: string;
  details: string;
  resolution_note: string;
  status: LossIncidentStatus;
  occurred_at: string;
  detected_at: string;
  confirmed_at: string | null;
  investigating_at: string | null;
  response_seconds: number | null;
  returned_at: string | null;
  closed_at: string | null;
  reported_by: string;
  version: number;
  is_demo: boolean;
};

export type InventorySummary = {
  product_count: number;
  stock_units: number;
  low_stock_count: number;
  active_reports: number;
  confirmed_count: number;
  returned_count: number;
  estimated_loss_minor: number;
};

export type CaseItem = {
  id: number; code: string; status: string; category: string; category_label: string;
  day: string; window_from: string; window_to: string; description: string; channel: string;
  verified: boolean; created_at: string; decided_at: string | null; staff_note: string;
};

export type Dashboard = {
  store: StoreInfo;
  local_now: string; tz: string;
  counts: Record<string, number>;
  roi: { confirmed_minor: number; estimated_minor: number; currency: string; disclaimer: string };
  cameras: {
    cameras: { id: number; name: string; zone: string; state: string; last_heartbeat_at: string | null }[];
    online: number; offline: number; is_open_hours: boolean;
    verdict: "watching" | "partially_blind" | "system_blind" | "store_closed";
    checked_at: string;
  };
  quiet_state: { key: string; tone: "ok" | "warn" | "danger" | "muted"; text: string };
  last_events: EventItem[];
  warnings: { key: string; text: string }[];
  owner_anomalies: { key: string; text: string; share: number; total: number }[];
};

export type LabStatus = {
  mode: string;
  write_node: { ok: boolean; role?: string; engine?: string; addr?: string; port?: number; db?: string; recovery?: boolean; error?: string; url: string };
  read_node: { ok: boolean; role?: string; engine?: string; addr?: string; port?: number; db?: string; recovery?: boolean; error?: string; url: string };
  same_node: boolean; lag_seconds: number | null; read_only_enforced: boolean | null; checked_at: string;
};
