export function isTauri(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

export function isTauriProtocol(): boolean {
  if (typeof window === "undefined") return false;
  const { protocol, hostname } = window.location;
  return (
    protocol === "tauri:" ||
    hostname === "tauri.localhost" ||
    hostname.endsWith(".tauri.localhost")
  );
}

export function getAuthRedirectUrl(path: string): string {
  const configuredOrigin = (
    process.env.NEXT_PUBLIC_AUTH_REDIRECT_ORIGIN || ""
  ).trim();
  const baseOrigin = (
    configuredOrigin ||
    (typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000")
  ).replace(/\/+$/, "");

  const hashIdx = path.indexOf("#");
  const hash = hashIdx >= 0 ? path.slice(hashIdx) : "";
  const withoutHash = hashIdx >= 0 ? path.slice(0, hashIdx) : path;

  const queryIdx = withoutHash.indexOf("?");
  const query = queryIdx >= 0 ? withoutHash.slice(queryIdx) : "";
  const rawPathname = queryIdx >= 0 ? withoutHash.slice(0, queryIdx) : withoutHash;

  const leadingPath = rawPathname.startsWith("/")
    ? rawPathname
    : `/${rawPathname}`;
  const normalizedPathname = leadingPath.endsWith("/")
    ? leadingPath
    : `${leadingPath}/`;

  return `${baseOrigin}${normalizedPathname}${query}${hash}`;
}

export const tauriCompatibleFetch: typeof fetch = async (input, init) => {
  if (isTauri()) {
    const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
    return tauriFetch(input, init);
  }
  return globalThis.fetch(input, init);
};
