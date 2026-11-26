// Form validation utility — қосылған код (олындыны форманы бұзмай, тек қосымша тексеру)
// Qолдану: validate({ email, password }, rules) -> { errors, isValid }
type Rule<T> = (value: T, all: Record<string, unknown>) => string | null;
type Rules<T> = Partial<Record<keyof T, Rule<any>[]>>;

export function validate<T extends Record<string, unknown>>(
  values: T,
  rules: Rules<T>,
): { errors: Partial<Record<keyof T, string>>; isValid: boolean } {
  const errors: Partial<Record<keyof T, string>> = {};
  for (const [key, fieldRules] of Object.entries(rules)) {
    if (!fieldRules) continue;
    for (const rule of fieldRules) {
      const message = rule(values[key as keyof T], values);
      if (message) {
        errors[key as keyof T] = message;
        break;
      }
    }
  }
  return { errors, isValid: Object.keys(errors).length === 0 };
}

export const rules = {
  required: (message = "Міндетті өріс") => (value: unknown) =>
    value === null || value === undefined || value === "" ? message : null,
  email: (message = "Электрондық пошта дұрыс емес") => (value: unknown) =>
    typeof value === "string" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? message : null,
  minLength: (n: number, message?: string) => (value: unknown) =>
    typeof value === "string" && value.length < n
      ? (message || `Кемінде ${n} таңба керек`)
      : null,
  min: (n: number, message?: string) => (value: unknown) =>
    typeof value === "number" && value < n ? (message || `Міндетті түрде ${n}ден асатын болуы керек`) : null,
  match: (other: unknown, message = "Сәйкес келмейді") => (value: unknown, all: Record<string, unknown>) =>
    value !== all[other as string] ? message : null,
  phoneKZ: (message = "Телефон нөмірін дұрыс енгізіңіз (+7 7xx xxx xx xx)") => (value: unknown) =>
    typeof value === "string" && value && !/^\+?7\s?\d{3}\s?\d{3}\s?\d{2}\s?\d{2}$/.test(value) ? message : null,
} as const;

// CSS-і: .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
//   overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }  (theme.css-ге қосылady)
