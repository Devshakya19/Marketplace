import { formatCurrency, getCurrencyDecimalFactor } from "@repalis/currency";

const DECIMAL_RE = /^-?\d+(?:\.\d+)?$/;

export function isDecimalString(value: unknown): value is string {
  return typeof value === "string" && DECIMAL_RE.test(value.trim());
}

function toMinorUnits(value: string, factor: number): number {
  const trimmed = value.trim();
  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [wholePart = "0", fracPart = ""] = unsigned.split(".");
  const decimals = factor === 1 ? 0 : 2;
  const padded = (fracPart + "00").slice(0, decimals);
  const combined = Number(wholePart || "0") * factor + Number(padded || "0");
  return negative ? -combined : combined;
}

export function compareMoney(a: string, b: string): number {
  const left = toMinorUnits(a, 1_000_000);
  const right = toMinorUnits(b, 1_000_000);
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export function isZeroMoney(value: string | null | undefined): boolean {
  if (!value || !isDecimalString(value)) return true;
  return toMinorUnits(value, 1_000_000) === 0;
}

export function sumMoney(
  values: ReadonlyArray<string | null | undefined>,
  _currency?: string,
): string {
  let total = 0;
  for (const val of values) {
    if (val && isDecimalString(val)) {
      total += toMinorUnits(val, 100);
    }
  }
  const negative = total < 0;
  const abs = Math.abs(total);
  const whole = Math.floor(abs / 100);
  const frac = (abs % 100).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

export function multiplyMoney(amount: string, quantity: number): string {
  if (!isDecimalString(amount)) return "0.00";
  const trimmed = amount.trim();
  const dotIdx = trimmed.indexOf(".");
  const decimals = dotIdx === -1 ? 2 : Math.max(2, trimmed.length - dotIdx - 1);
  const factor = 10 ** decimals;
  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [wholePart = "0", fracPart = ""] = unsigned.split(".");
  const scaled = Number(wholePart || "0") * factor + Number((fracPart + "0".repeat(decimals)).slice(0, decimals));
  const result = Math.round((negative ? -scaled : scaled) * Math.trunc(quantity));
  const resNeg = result < 0;
  const abs = Math.abs(result);
  const whole = Math.floor(abs / factor);
  const frac = (abs % factor).toString().padStart(decimals, "0");
  return `${resNeg ? "-" : ""}${whole}.${frac}`;
}

export function formatMoney(
  amount: string | number | null | undefined,
  currency = "USD",
  locale?: string,
  _options?: { unitPrice?: boolean },
): string {
  if (amount === null || amount === undefined || amount === "") return "";
  const numeric = typeof amount === "number" ? amount : Number.parseFloat(amount);
  if (!Number.isFinite(numeric)) return "";
  const factor = getCurrencyDecimalFactor(currency);
  const minor = Math.round(numeric * factor);
  try {
    return formatCurrency("accounting", locale)(minor, currency.toLowerCase());
  } catch {
    return `${currency.toUpperCase()} ${numeric.toFixed(factor === 1 ? 0 : 2)}`;
  }
}
