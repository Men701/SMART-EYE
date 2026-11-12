import type { Lang } from "./i18n";

/** Базада UTC, көрсету — дүкеннің жергілікті белдеуінде (§1 №13). */
export const STORE_TZ = "Asia/Almaty";

const localeOf = (_lang: Lang) => "kk-KZ";

export function shopDateTimeInput(iso?: string | null, tz = STORE_TZ): string {
  const date = iso ? new Date(iso) : new Date();
  const parts: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)) parts[part.type] = part.value;
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function shopDateTimeToIso(value: string, tz = STORE_TZ): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const target = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  let timestamp = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts: Record<string, string> = {};
    for (const part of new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(timestamp))) parts[part.type] = part.value;
    const represented = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    const adjustment = target - represented;
    timestamp += adjustment;
    if (adjustment === 0) break;
  }
  return new Date(timestamp).toISOString();
}

/** Intl деректеріне тәуелді емес, детерминді форматтар (kk/ru). */
const pad = (n: number) => String(n).padStart(2, "0");

function partsInTz(iso: string, tz: string) {
  const d = new Date(iso);
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(d)) out[p.type] = p.value;
  return out;
}

export function fmtDateTime(iso: string | null | undefined, _lang: Lang, tz = STORE_TZ): string {
  if (!iso) return "—";
  const p = partsInTz(iso, tz);
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`;
}

export function fmtTime(iso: string | null | undefined, _lang: Lang, tz = STORE_TZ): string {
  if (!iso) return "—";
  const p = partsInTz(iso, tz);
  return `${p.hour}:${p.minute}:${p.second}`;
}

export function fmtShort(iso: string | null | undefined, _lang: Lang, tz = STORE_TZ): string {
  if (!iso) return "—";
  const p = partsInTz(iso, tz);
  return `${p.day}.${p.month} ${p.hour}:${p.minute}`;
}

export function fmtRelative(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return "—";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  const ago = "бұрын";
  const secs = Math.abs(diff);
  if (secs < 45) return "жаңа ғана";
  if (secs < 3600) return `${Math.round(secs / 60)} мин ${ago}`;
  if (secs < 86400) {
    const n = Math.round(secs / 3600);
    return `${n} сағ ${ago}`;
  }
  const n = Math.round(secs / 86400);
  return `${n} күн ${ago}`;
}

/** minor units → "1 348 000 ₸" (U+00A0 бөлінбейтін бос орын) */
export function fmtMoneyMinor(minor: number, lang: Lang, currency = "KZT"): string {
  const v = Math.round((minor || 0) / 100);
  const nf = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 0 });
  const body = nf.format(v).replace(/[\u202F\u00A0,]/g, "\u00A0");
  return `${body}\u00A0${currency === "KZT" ? "₸" : currency}`;
}

export function todayLocalISO(tz = STORE_TZ): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  return parts;
}

export function isoDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86400000);
  return d.toISOString().slice(0, 10);
}

export function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
}

export const CATEGORY_EMOJI: Record<string, string> = {
  phone: "📱", bag: "🎒", wallet: "👛", keys: "🔑", umbrella: "☂️",
  glasses: "🕶️", clothes: "🧥", documents: "🪪", other: "📦",
};
