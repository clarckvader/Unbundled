const MAX_ENDPOINT_URL_LEN = 200;

export function normalizeResourcePath(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("Enter a path, e.g. /weather");
  }
  if (trimmed.includes("://") || trimmed.includes("?") || trimmed.includes("#")) {
    throw new Error("Path only — no domain, query, or hash. Example: /weather");
  }
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (path.length > 80) {
    throw new Error("Path is too long");
  }
  return path;
}

export function joinOriginAndPath(origin: string, path: string): string {
  const url = `${origin.replace(/\/$/, "")}${normalizeResourcePath(path)}`;
  if (url.length > MAX_ENDPOINT_URL_LEN) {
    throw new Error(`Full endpoint URL must be at most ${MAX_ENDPOINT_URL_LEN} characters`);
  }
  return url;
}

/** Prefer pathname when the stored value is a full URL. */
export function pathFromEndpointUrl(endpointUrl: string, origin: string | null): string {
  const trimmed = endpointUrl.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    if (origin) {
      const originUrl = new URL(origin);
      if (url.origin === originUrl.origin) return url.pathname || "/";
    }
    return url.pathname || "/";
  } catch {
    return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  }
}
