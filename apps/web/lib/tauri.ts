export function isTauri(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

export async function readTendiesFromPath(path: string): Promise<ArrayBuffer> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<ArrayBuffer>("read_tendies_file", { path });
}

export async function openTendiesFileDialog(): Promise<string | null> {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [
      {
        name: "Core Animation Wallpaper",
        extensions: ["tendies", "zip", "ca"],
      },
    ],
  });
  return typeof selected === "string" ? selected : null;
}
