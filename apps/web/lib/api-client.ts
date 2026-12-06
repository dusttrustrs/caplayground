export const REMOTE_API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || ""
).replace(/\/+$/, "");

export function hasRemoteApi(): boolean {
  return REMOTE_API_BASE_URL.length > 0;
}

export function remoteApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${REMOTE_API_BASE_URL}${normalizedPath}`;
}

export const DESKTOP_DRIVE_UNAVAILABLE_MSG =
  "Google Drive cloud sync is not available in standalone desktop mode (configure NEXT_PUBLIC_API_BASE_URL to enable it). Please use local project import/export instead.";

export async function clearLocalDriveSession(): Promise<void> {
  if (!hasRemoteApi()) return;
  try {
    await fetch(remoteApiUrl("/api/auth/signout"), {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Ignore errors when clearing remote Drive cookies on signout
  }
}
