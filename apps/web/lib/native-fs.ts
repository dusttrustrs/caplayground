import { isTauri } from "@/lib/tauri";

export interface SaveFileFilter {
  name: string;
  extensions: string[];
}

export interface SaveFileResult {
  saved: boolean;
  cancelled: boolean;
  path?: string;
}

export interface SaveBinaryFileOptions {
  defaultPath: string;
  data: Uint8Array;
  title?: string;
  filters?: SaveFileFilter[];
  mimeType?: string;
}

export interface SaveTextFileOptions {
  defaultPath: string;
  text: string;
  title?: string;
  filters?: SaveFileFilter[];
}

export interface SaveBlobUrlFileOptions {
  url: string;
  defaultPath: string;
  title?: string;
  filters?: SaveFileFilter[];
  mimeType?: string;
}

function triggerBrowserBlobDownload(
  blob: Blob,
  filename: string
): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function saveBinaryFile({
  defaultPath,
  data,
  title,
  filters,
  mimeType = "application/octet-stream",
}: SaveBinaryFileOptions): Promise<SaveFileResult> {
  if (isTauri()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { writeFile } = await import("@tauri-apps/plugin-fs");

    const selectedPath = await save({
      title,
      defaultPath,
      filters,
    });

    if (!selectedPath) {
      return { saved: false, cancelled: true };
    }

    await writeFile(selectedPath, data);
    return { saved: true, cancelled: false, path: selectedPath };
  }

  const fallbackName = defaultPath.split(/[\\/]/).pop() || "download";
  const blob = new Blob([data.slice()], { type: mimeType });
  triggerBrowserBlobDownload(blob, fallbackName);
  return { saved: true, cancelled: false };
}

export async function saveTextFile({
  defaultPath,
  text,
  title,
  filters,
}: SaveTextFileOptions): Promise<SaveFileResult> {
  const data = new TextEncoder().encode(text);
  return saveBinaryFile({
    defaultPath,
    data,
    title,
    filters,
    mimeType: "text/plain;charset=utf-8",
  });
}

export async function saveBlobUrlFile({
  url,
  defaultPath,
  title,
  filters,
  mimeType,
}: SaveBlobUrlFileOptions): Promise<SaveFileResult> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to read file data (${res.status})`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  return saveBinaryFile({
    defaultPath,
    data: bytes,
    title,
    filters,
    mimeType: mimeType || res.headers.get("content-type") || "application/octet-stream",
  });
}
