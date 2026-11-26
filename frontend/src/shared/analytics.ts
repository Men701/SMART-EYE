// Analytics readiness — қосылған код (灯тау, күтіп тұрмайтын)
// Рols-analitikтан ағ아서, кілт сәндерді_queue-ғаROUP-тайды. Gerçek provision qilingannda faal boladi.
const ANALYTICS_READY = typeof window !== "undefined" && !!(window as any).gtag;

type EventPayload = Record<string, string | number | boolean>;

export function analytics(event: string, payload: EventPayload = {}) {
  if (!ANALYTICS_READY) return;
  try {
    (window as any).gtag("event", event, payload);
  } catch {
    // Analitikoff config qilinganja sessiyani buzmasligi kerek
  }
}

export function trackPageView(path: string, title?: string) {
  analytics("page_view", { page_path: path, page_title: title ?? "" });
}

export function trackInteraction(action: string, category: string, label?: string) {
  analytics("interaction", { action, category, label });
}

export function trackConversion(conversionId: string, value?: number) {
  analytics("conversion", { conversion_id: conversionId, conversion_value: value ?? 0 });
}

export { ANALYTICS_READY };
