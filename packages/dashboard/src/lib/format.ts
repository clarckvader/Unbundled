const DAY = 24 * 60 * 60;

export function truncateAddress(address: string, chars = 4): string {
  if (address.length <= chars * 2 + 3) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

/** Human amount → raw u64 for a mint with `decimals`. */
export function toRawAmount(human: string, decimals: number): bigint {
  const trimmed = human.trim();
  if (!trimmed) throw new Error("Amount is required");
  const [wholePart, fracPart = ""] = trimmed.split(".");
  if (!/^\d+$/.test(wholePart) || (fracPart.length > 0 && !/^\d+$/.test(fracPart))) {
    throw new Error("Invalid amount");
  }
  if (fracPart.length > decimals) {
    throw new Error(`At most ${decimals} decimal places`);
  }
  const padded = fracPart.padEnd(decimals, "0");
  return BigInt(wholePart) * 10n ** BigInt(decimals) + BigInt(padded || "0");
}

export function fromRawAmount(raw: bigint | number, decimals: number): string {
  const value = typeof raw === "bigint" ? raw : BigInt(raw);
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const frac = value % base;
  if (frac === 0n) return whole.toString();
  const fracStr = frac.toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${whole}.${fracStr}`;
}

export function formatDuration(seconds: bigint | number): string {
  const s = typeof seconds === "bigint" ? Number(seconds) : seconds;
  if (s === 0) return "Perpetual";
  if (s % (365 * DAY) === 0) {
    const years = s / (365 * DAY);
    return years === 1 ? "1 year" : `${years} years`;
  }
  if (s % (30 * DAY) === 0) {
    const months = s / (30 * DAY);
    return months === 1 ? "30 days" : `${months * 30} days`;
  }
  if (s % DAY === 0) {
    const days = s / DAY;
    return days === 1 ? "1 day" : `${days} days`;
  }
  if (s % 3600 === 0) {
    const hours = s / 3600;
    return hours === 1 ? "1 hour" : `${hours} hours`;
  }
  return `${s}s`;
}

export function formatUnix(ts: bigint | number): string {
  const ms = (typeof ts === "bigint" ? Number(ts) : ts) * 1000;
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Soft floor: receipt rent ~0.0018 SOL — warn under ~5 USDC-equivalent units. */
export function isLowPriceWarning(raw: bigint, decimals: number): boolean {
  const five = 5n * 10n ** BigInt(decimals);
  return raw > 0n && raw < five;
}

export const DURATION_PRESETS = [
  { label: "7 days", seconds: 7 * DAY },
  { label: "30 days", seconds: 30 * DAY },
  { label: "365 days", seconds: 365 * DAY },
] as const;
