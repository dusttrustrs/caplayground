import type {
  AnyLayer,
  CAProjectBundle,
  CAStateOverrides,
  CAStateTransitions,
  GyroParallaxDictionary,
} from "@/lib/ca/types";
import {
  parseCAML,
  parseStateOverrides,
  parseStates,
  parseStateTransitions,
  parseWallpaperParallaxGroups,
} from "@/lib/ca/caml";
import { clearTintedSpriteCache } from "@/components/viewer/ViewerContext";

const DEFAULT_SCENE = "main.caml";

export type DualCABundle = {
  project: { width: number; height: number; geometryFlipped: 0 | 1 };
  floating: Omit<CAProjectBundle, "project">;
  background: Omit<CAProjectBundle, "project">;
};

export type TendiesBundle = {
  project: { width: number; height: number; geometryFlipped: 0 | 1 };
  floating?: Omit<CAProjectBundle, "project">;
  background?: Omit<CAProjectBundle, "project">;
  wallpaper?: Omit<CAProjectBundle, "project">;
};

export type ParsedCADoc = {
  layers: AnyLayer[];
  backgroundColor?: string;
  states: string[];
  stateOverrides: CAStateOverrides;
  stateTransitions: CAStateTransitions;
  parallaxGroups: GyroParallaxDictionary[];
  assetUrls: Map<string, string>;
};

export type ParsedTendiesScene = {
  fileName: string;
  width: number;
  height: number;
  geometryFlipped: 0 | 1;
  backgroundColor: string;
  background?: ParsedCADoc;
  floating?: ParsedCADoc;
  wallpaper?: ParsedCADoc;
  mergedAssetUrls: Map<string, string>;
  availableStates: string[];
  isGyro: boolean;
  dispose: () => void;
};

function parseIndexXml(xml: string): string | null {
  try {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const el = doc.getElementsByTagName("rootDocument")[0];
    if (el && el.textContent) return el.textContent.trim();

    const keys = Array.from(doc.getElementsByTagName("key"));
    for (const k of keys) {
      if ((k.textContent || "").trim() === "rootDocument") {
        const vEl = k.nextElementSibling as Element | null;
        let s: Element | null = vEl;
        while (s && s.tagName.toLowerCase() !== "string") {
          s = s.nextElementSibling as Element | null;
        }
        const txt =
          s && s.textContent
            ? s.textContent.trim()
            : vEl && vEl.textContent
              ? vEl.textContent.trim()
              : "";
        if (txt) return txt;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function dataURLToBlob(dataURL: string): Promise<Blob> {
  try {
    const res = await fetch(dataURL);
    return await res.blob();
  } catch {
    try {
      const [meta, data] = dataURL.split(",");
      const isBase64 = /;base64/i.test(meta);
      const mimeMatch = meta.match(/^data:([^;]+)(;base64)?/i);
      const mime = mimeMatch ? mimeMatch[1] : "application/octet-stream";
      if (isBase64) {
        const byteString = atob(data);
        const ia = new Uint8Array(byteString.length);
        for (let i = 0; i < byteString.length; i++) {
          ia[i] = byteString.charCodeAt(i);
        }
        return new Blob([ia], { type: mime });
      }
      return new Blob([decodeURIComponent(data)], { type: mime });
    } catch {
      return new Blob([]);
    }
  }
}

function mimeToExt(mime?: string): string {
  if (!mime) return "bin";
  const m = mime.toLowerCase();
  if (m.includes("png")) return "png";
  if (m.includes("jpeg") || m.includes("jpg")) return "jpg";
  if (m.includes("webp")) return "webp";
  if (m.includes("gif")) return "gif";
  if (m.includes("svg")) return "svg";
  return "bin";
}

async function extractInlineAssetsToFiles(
  xml: string
): Promise<{ xml: string; assets: Record<string, { path: string; data: Blob }> }> {
  try {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const outAssets: Record<string, { path: string; data: Blob }> = {};
    let counter = 0;

    const ensureUniqueName = (base: string): string => {
      let name = base;
      while (outAssets[name]) {
        const i = ++counter;
        const idx = base.lastIndexOf(".");
        if (idx > 0) name = `${base.slice(0, idx)}_${i}${base.slice(idx)}`;
        else name = `${base}_${i}`;
      }
      return name;
    };

    const replaceSrc = async (el: Element, attrName: string) => {
      const src = el.getAttribute(attrName) || "";
      if (!/^data:/i.test(src)) return;
      try {
        const blob = await dataURLToBlob(src);
        const meta = src.slice(0, src.indexOf(","));
        const mimeMatch = meta.match(/^data:([^;]+)(;base64)?/i);
        const ext = mimeToExt(mimeMatch ? mimeMatch[1] : undefined);
        const uid =
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const filename = ensureUniqueName(`inline_${uid}.${ext}`);
        el.setAttribute(attrName, `assets/${filename}`);
        outAssets[filename] = { path: `assets/${filename}`, data: blob };
      } catch {
        // ignore invalid inline asset
      }
    };

    const cgImages = Array.from(doc.getElementsByTagName("CGImage")) as Element[];
    for (const img of cgImages) {
      await replaceSrc(img, "src");
    }

    const contents = Array.from(doc.getElementsByTagName("contents")) as Element[];
    for (const c of contents) {
      const t = (c.getAttribute("type") || "").toLowerCase();
      if (t === "cgimage" && c.hasAttribute("src")) {
        await replaceSrc(c, "src");
      }
    }

    const newXml = new XMLSerializer().serializeToString(doc);
    return { xml: newXml, assets: outAssets };
  } catch {
    return { xml, assets: {} };
  }
}

export async function unpackDualCAZip(file: Blob): Promise<DualCABundle> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(file);

  const paths = Object.keys(zip.files).map((p) => p.replace(/\\/g, "/"));
  const findDir = (needle: "Floating.ca" | "Background.ca") => {
    const nl = needle.toLowerCase();
    const candidate = paths.find((p) => p.toLowerCase().split("/").includes(nl));
    if (!candidate) return null;
    const parts = candidate.split("/");
    const idx = parts.map((s) => s.toLowerCase()).lastIndexOf(nl);
    if (idx < 0) return null;
    return parts.slice(0, idx + 1).join("/") + "/";
  };

  const floatingDir = findDir("Floating.ca");
  const backgroundDir = findDir("Background.ca");
  if (!floatingDir || !backgroundDir) {
    throw new Error(
      "UNSUPPORTED_ZIP_STRUCTURE: Expected Background.ca and Floating.ca"
    );
  }

  const readDoc = async (baseDir: string) => {
    const norm = (p: string) => p.replace(/\\/g, "/");
    const byLower = new Map(paths.map((p) => [p.toLowerCase(), p] as const));
    const get = (rel: string) => {
      const full = norm(`${baseDir}${rel}`);
      const hit = byLower.get(full.toLowerCase());
      return zip.file(hit || full);
    };

    let indexXml = await get("index.xml")?.async("string");
    if (!indexXml) indexXml = await get("Index.xml")?.async("string");
    const rootDoc = indexXml ? parseIndexXml(indexXml) : null;
    const sceneName = (rootDoc || DEFAULT_SCENE).trim();

    let camlEntry = get(sceneName);
    if (!camlEntry) {
      const base = sceneName.split("/").pop() || sceneName;
      const candidate = paths.find(
        (p) =>
          p.toLowerCase().startsWith(baseDir.toLowerCase()) &&
          (p.split("/").pop() || "") === base
      );
      if (candidate) camlEntry = zip.file(candidate);
    }
    if (!camlEntry) throw new Error(`Missing CAML in ${baseDir}`);

    const camlStrOriginal = await camlEntry.async("string");
    const { xml: camlStr, assets: inlineAssets } =
      await extractInlineAssetsToFiles(camlStrOriginal);
    const root = parseCAML(camlStr);
    if (!root) throw new Error(`Failed to parse CAML in ${baseDir}`);
    const states = parseStates(camlStr);
    const stateOverrides = parseStateOverrides(camlStr);
    const stateTransitions = parseStateTransitions(camlStr);
    const wallpaperParallaxGroups = parseWallpaperParallaxGroups(camlStr);

    const assets: CAProjectBundle["assets"] = {};
    for (const p of paths) {
      if (!p.toLowerCase().startsWith(baseDir.toLowerCase())) continue;
      const entry = zip.files[p];
      if (!entry || entry.dir) continue;
      if (!/(^|\/)assets\//i.test(p)) continue;
      const fileObj = zip.file(p);
      if (!fileObj) continue;
      const data = await fileObj.async("blob");
      const afterAssets = p.split(/assets\//i)[1] || "";
      const filename = (afterAssets.split("/").pop() || "").trim();
      if (!filename) continue;
      if (data && data.size > 0 && !assets[filename]) {
        assets[filename] = { path: `assets/${filename}`, data };
      }
    }

    for (const [name, info] of Object.entries(inlineAssets || {})) {
      if (!assets[name]) {
        assets[name] = { path: info.path, data: info.data };
      }
    }

    return {
      root,
      states,
      stateOverrides,
      stateTransitions,
      wallpaperParallaxGroups,
      assets,
    } as Omit<CAProjectBundle, "project">;
  };

  const floating = await readDoc(floatingDir);
  const background = await readDoc(backgroundDir);

  const width = Math.max(
    0,
    floating.root?.size?.w || background.root?.size?.w || 390
  );
  const height = Math.max(
    0,
    floating.root?.size?.h || background.root?.size?.h || 844
  );
  const geom = ((floating.root?.geometryFlipped ??
    background.root?.geometryFlipped) ??
    0) as 0 | 1;

  return {
    project: { width, height, geometryFlipped: geom },
    floating,
    background,
  };
}

export async function unpackCA(file: Blob): Promise<CAProjectBundle> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(file);

  let indexXml = await zip.file("index.xml")?.async("string");
  if (!indexXml) indexXml = await zip.file("Index.xml")?.async("string");
  if (!indexXml) indexXml = await zip.file("index.plist")?.async("string");

  if (!indexXml) {
    const files = Object.keys(zip.files);
    const indexFile = files.find(
      (f) => f.endsWith("index.xml") || f.endsWith("Index.xml")
    );
    if (indexFile) indexXml = await zip.file(indexFile)?.async("string");
  }

  const rootDoc = indexXml ? parseIndexXml(indexXml) : null;
  const sceneName = (rootDoc || DEFAULT_SCENE).trim();

  let camlFile = zip.file(sceneName);
  if (!camlFile) {
    const files = Object.keys(zip.files);
    const basename = sceneName.split("/")?.pop() || sceneName;
    const candidate = files.find(
      (f) => (f.split("/")?.pop() || f) === basename
    );
    if (candidate) camlFile = zip.file(candidate);
  }
  if (!camlFile) {
    const anyCaml = Object.keys(zip.files).find((f) => {
      const lf = f.toLowerCase();
      return lf.endsWith(".caml") || lf.endsWith(".xml");
    });
    if (anyCaml) camlFile = zip.file(anyCaml);
  }

  const camlStrOriginal = camlFile ? await camlFile.async("string") : null;
  if (!camlStrOriginal) throw new Error("CAML scene not found in package");

  const { xml: camlStr, assets: inlineAssets } =
    await extractInlineAssetsToFiles(camlStrOriginal);

  const root = parseCAML(camlStr);
  if (!root) throw new Error("Failed to parse CAML");
  const states = parseStates(camlStr);
  const stateOverrides = parseStateOverrides(camlStr);
  const stateTransitions = parseStateTransitions(camlStr);
  const wallpaperParallaxGroups = parseWallpaperParallaxGroups(camlStr);

  const assets: CAProjectBundle["assets"] = {};
  for (const p of Object.keys(zip.files)) {
    const entry = zip.files[p];
    if (!entry || entry.dir) continue;
    if (!/(^|\/)assets\//i.test(p)) continue;
    const fileObj = zip.file(p);
    if (!fileObj) continue;
    const data = await fileObj.async("blob");
    const afterAssets = p.split(/assets\//i)[1] || "";
    const filename = (afterAssets.split("/").pop() || "").trim();
    if (!filename) continue;
    if (data && data.size > 0 && !assets[filename]) {
      assets[filename] = { path: `assets/${filename}`, data };
    }
  }

  for (const [name, info] of Object.entries(inlineAssets || {})) {
    if (!assets[name]) {
      assets[name] = { path: info.path, data: info.data };
    }
  }

  const project = {
    id: crypto.randomUUID(),
    name: "Imported Project",
    width: Math.max(0, root.size.w),
    height: Math.max(0, root.size.h),
    geometryFlipped: (root.geometryFlipped ?? 0) as 0 | 1,
  };

  return {
    project,
    root,
    assets,
    states,
    stateOverrides,
    stateTransitions,
    wallpaperParallaxGroups,
  };
}

export async function unpackTendies(file: Blob): Promise<TendiesBundle> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(file);

  const paths = Object.keys(zip.files).map((p) => p.replace(/\\/g, "/"));

  const hasMercuryPoster = paths.some((path) =>
    path.toLowerCase().includes("com.apple.mercuryposter")
  );
  if (hasMercuryPoster) {
    throw new Error(
      "MERCURY_POSTER_NOT_SUPPORTED: Mercury Poster wallpapers cannot be previewed because their assets live in iOS system files."
    );
  }

  let floatingPath: string | null = null;
  let backgroundPath: string | null = null;
  let wallpaperPath: string | null = null;

  try {
    const plistPath = paths.find((p) =>
      p.toLowerCase().endsWith("wallpaper.plist")
    );
    if (plistPath) {
      const plistEntry = zip.file(plistPath);
      const xml = plistEntry ? await plistEntry.async("string") : null;
      if (xml) {
        const doc = new DOMParser().parseFromString(xml, "application/xml");
        const stringEls = Array.from(
          doc.getElementsByTagName("string")
        ) as Element[];
        const caNames: string[] = [];
        for (const el of stringEls) {
          const text = (el.textContent || "").trim();
          if (!text.toLowerCase().endsWith(".ca")) continue;
          if (!caNames.includes(text)) caNames.push(text);
        }

        const resolveCaDir = (caRef: string): string | null => {
          const normRef = caRef.replace(/\\/g, "/");
          const lowerRef = normRef.toLowerCase();

          const direct = paths.find((p) =>
            p.toLowerCase().startsWith(lowerRef + "/")
          );
          if (direct) {
            const parts = direct.split("/");
            const idx = parts.findIndex((seg) =>
              seg.toLowerCase().endsWith(".ca")
            );
            if (idx >= 0) return parts.slice(0, idx + 1).join("/") + "/";
          }

          const base = normRef.split("/").pop() || normRef;
          const candidate = paths.find((p) =>
            p
              .toLowerCase()
              .split("/")
              .some((seg) => seg === base.toLowerCase())
          );
          if (!candidate) return null;
          const parts = candidate.split("/");
          const idx = parts.findIndex((seg) =>
            seg.toLowerCase().endsWith(".ca")
          );
          if (idx < 0) return null;
          return parts.slice(0, idx + 1).join("/") + "/";
        };

        const resolvedDirs: string[] = [];
        for (const caRef of caNames) {
          const dir = resolveCaDir(caRef);
          if (dir && !resolvedDirs.includes(dir)) resolvedDirs.push(dir);
        }

        if (resolvedDirs.length === 1) {
          wallpaperPath = resolvedDirs[0];
        } else if (resolvedDirs.length >= 2) {
          const pickBy = (keyword: string): string | null =>
            resolvedDirs.find((d) => d.toLowerCase().includes(keyword)) || null;

          floatingPath = pickBy("floating");
          backgroundPath = pickBy("background");
          wallpaperPath = pickBy("wallpaper.ca");

          const remaining = resolvedDirs.filter(
            (d) =>
              d !== floatingPath && d !== backgroundPath && d !== wallpaperPath
          );
          const pickOr = (
            current: string | null,
            fallbackIndex: number
          ): string | null => {
            if (current) return current;
            return resolvedDirs[fallbackIndex] || remaining[0] || null;
          };

          backgroundPath = pickOr(backgroundPath, 0);
          floatingPath = pickOr(floatingPath, 1);
          if (!wallpaperPath && resolvedDirs.length > 2) {
            wallpaperPath = resolvedDirs[2];
          }
        }
      }
    }
  } catch {
    // ignore plist parse errors and fall back to directory scan
  }

  const findCAPath = (
    pattern: "floating" | "background" | "wallpaper.ca"
  ): string | null => {
    if (pattern === "wallpaper.ca") {
      const candidate = paths.find((p) =>
        p
          .toLowerCase()
          .split("/")
          .some((seg) => seg === "wallpaper.ca")
      );
      if (!candidate) return null;
      const parts = candidate.split("/");
      const idx = parts.map((s) => s.toLowerCase()).lastIndexOf("wallpaper.ca");
      if (idx < 0) return null;
      return parts.slice(0, idx + 1).join("/") + "/";
    }
    const candidate = paths.find((p) =>
      p
        .toLowerCase()
        .split("/")
        .some((seg) => seg.includes(pattern) && seg.endsWith(".ca"))
    );
    if (!candidate) return null;
    const parts = candidate.split("/");
    const idx = parts.findIndex(
      (seg) =>
        seg.toLowerCase().includes(pattern) && seg.toLowerCase().endsWith(".ca")
    );
    if (idx < 0) return null;
    return parts.slice(0, idx + 1).join("/") + "/";
  };

  if (!floatingPath) floatingPath = findCAPath("floating");
  if (!backgroundPath) backgroundPath = findCAPath("background");
  if (!wallpaperPath) wallpaperPath = findCAPath("wallpaper.ca");

  if (!floatingPath && !backgroundPath && !wallpaperPath) {
    throw new Error(
      "TENDIES_MISSING_CA_FILES: No floating.ca, background.ca, or wallpaper.ca found"
    );
  }

  const readCADir = async (
    baseDir: string
  ): Promise<Omit<CAProjectBundle, "project">> => {
    const norm = (p: string) => p.replace(/\\/g, "/");
    const byLower = new Map(paths.map((p) => [p.toLowerCase(), p] as const));
    const get = (rel: string) => {
      const full = norm(`${baseDir}${rel}`);
      const hit = byLower.get(full.toLowerCase());
      return zip.file(hit || full);
    };

    let indexXml = await get("index.xml")?.async("string");
    if (!indexXml) indexXml = await get("Index.xml")?.async("string");
    const rootDoc = indexXml ? parseIndexXml(indexXml) : null;
    const sceneName = (rootDoc || DEFAULT_SCENE).trim();

    let camlEntry = get(sceneName);
    if (!camlEntry) {
      const base = sceneName.split("/").pop() || sceneName;
      const candidate = paths.find(
        (p) =>
          p.toLowerCase().startsWith(baseDir.toLowerCase()) &&
          (p.split("/").pop() || "") === base
      );
      if (candidate) camlEntry = zip.file(candidate);
    }
    if (!camlEntry) throw new Error(`Missing CAML in ${baseDir}`);

    const camlStrOriginal = await camlEntry.async("string");
    const { xml: camlStr, assets: inlineAssets } =
      await extractInlineAssetsToFiles(camlStrOriginal);
    const root = parseCAML(camlStr);
    if (!root) throw new Error(`Failed to parse CAML in ${baseDir}`);
    const states = parseStates(camlStr);
    const stateOverrides = parseStateOverrides(camlStr);
    const stateTransitions = parseStateTransitions(camlStr);
    const wallpaperParallaxGroups = parseWallpaperParallaxGroups(camlStr);

    const assets: CAProjectBundle["assets"] = {};
    for (const p of paths) {
      if (!p.toLowerCase().startsWith(baseDir.toLowerCase())) continue;
      const entry = zip.files[p];
      if (!entry || entry.dir) continue;
      if (!/(^|\/)assets\//i.test(p)) continue;
      const fileObj = zip.file(p);
      if (!fileObj) continue;
      const data = await fileObj.async("blob");
      const afterAssets = p.split(/assets\//i)[1] || "";
      const filename = (afterAssets.split("/").pop() || "").trim();
      if (!filename) continue;
      if (data && data.size > 0 && !assets[filename]) {
        assets[filename] = { path: `assets/${filename}`, data };
      }
    }

    for (const [name, info] of Object.entries(inlineAssets || {})) {
      if (!assets[name]) {
        assets[name] = { path: info.path, data: info.data };
      }
    }

    return {
      root,
      states,
      stateOverrides,
      stateTransitions,
      wallpaperParallaxGroups,
      assets,
    };
  };

  const floating = floatingPath ? await readCADir(floatingPath) : undefined;
  const background = backgroundPath ? await readCADir(backgroundPath) : undefined;
  const wallpaper = wallpaperPath ? await readCADir(wallpaperPath) : undefined;

  const anyRoot = (floating?.root ||
    background?.root ||
    wallpaper?.root) as AnyLayer | undefined;
  const width = Math.max(0, anyRoot?.size?.w || 390);
  const height = Math.max(0, anyRoot?.size?.h || 844);
  const geom = ((anyRoot?.geometryFlipped) ?? 0) as 0 | 1;

  return {
    project: { width, height, geometryFlipped: geom },
    floating,
    background,
    wallpaper,
  };
}

function registerAssetUrl(
  target: Map<string, string>,
  filename: string,
  url: string
) {
  target.set(filename, url);
  target.set(filename.toLowerCase(), url);
  try {
    const decoded = decodeURIComponent(filename);
    target.set(decoded, url);
    target.set(decoded.toLowerCase(), url);
  } catch {
    // ignore
  }
}

function buildParsedCADoc(
  doc: Omit<CAProjectBundle, "project">,
  createdUrls: string[],
  mergedAssetUrls: Map<string, string>
): ParsedCADoc {
  const rootLayer = doc.root as AnyLayer;
  const layers =
    rootLayer?.name === "Root Layer" && Array.isArray(rootLayer.children)
      ? rootLayer.children
      : Array.isArray(rootLayer?.children) && rootLayer.type === "basic"
        ? rootLayer.children
        : [rootLayer];

  const assetUrls = new Map<string, string>();
  for (const [filename, asset] of Object.entries(doc.assets || {})) {
    const blob =
      asset.data instanceof Blob
        ? asset.data
        : typeof asset.data === "string"
          ? new Blob([asset.data])
          : new Blob([asset.data]);
    const url = URL.createObjectURL(blob);
    createdUrls.push(url);
    registerAssetUrl(assetUrls, filename, url);
    registerAssetUrl(mergedAssetUrls, filename, url);
  }

  return {
    layers,
    backgroundColor: rootLayer?.backgroundColor,
    states: doc.states ?? [],
    stateOverrides: doc.stateOverrides ?? {},
    stateTransitions: doc.stateTransitions ?? [],
    parallaxGroups: doc.wallpaperParallaxGroups ?? [],
    assetUrls,
  };
}

export async function parseTendiesFile(
  input: ArrayBuffer | Uint8Array | Blob,
  fileName: string
): Promise<ParsedTendiesScene> {
  const blob =
    input instanceof Blob
      ? input
      : input instanceof Uint8Array
        ? new Blob([input.slice().buffer])
        : new Blob([input]);

  let bundle: TendiesBundle;
  try {
    bundle = await unpackTendies(blob);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("MERCURY_POSTER_NOT_SUPPORTED")) {
      throw err;
    }
    if (!msg.includes("TENDIES_MISSING_CA_FILES")) {
      throw err;
    }
    try {
      const dual = await unpackDualCAZip(blob);
      bundle = {
        project: dual.project,
        floating: dual.floating,
        background: dual.background,
      };
    } catch {
      const single = await unpackCA(blob);
      bundle = {
        project: {
          width: single.project.width,
          height: single.project.height,
          geometryFlipped: single.project.geometryFlipped ?? 0,
        },
        floating: {
          root: single.root,
          assets: single.assets,
          states: single.states,
          stateOverrides: single.stateOverrides,
          stateTransitions: single.stateTransitions,
          wallpaperParallaxGroups: single.wallpaperParallaxGroups,
        },
      };
    }
  }

  const createdUrls: string[] = [];
  const mergedAssetUrls = new Map<string, string>();

  const background = bundle.background
    ? buildParsedCADoc(bundle.background, createdUrls, mergedAssetUrls)
    : undefined;
  const floating = bundle.floating
    ? buildParsedCADoc(bundle.floating, createdUrls, mergedAssetUrls)
    : undefined;
  const wallpaper = bundle.wallpaper
    ? buildParsedCADoc(bundle.wallpaper, createdUrls, mergedAssetUrls)
    : undefined;

  const stateSet = new Set<string>();
  for (const s of [
    ...(background?.states ?? []),
    ...(floating?.states ?? []),
    ...(wallpaper?.states ?? []),
  ]) {
    const clean = (s || "").trim();
    if (clean && !/^base(\s*state)?$/i.test(clean)) {
      stateSet.add(clean);
    }
  }
  const availableStates =
    stateSet.size > 0 ? ["Base State", ...Array.from(stateSet)] : ["Base State"];

  const backgroundColor =
    background?.backgroundColor ?? wallpaper?.backgroundColor ?? "#000000";

  const isGyro = Boolean(
    wallpaper && (wallpaper.parallaxGroups?.length ?? 0) > 0
  );

  return {
    fileName,
    width: bundle.project.width || 390,
    height: bundle.project.height || 844,
    geometryFlipped: bundle.project.geometryFlipped ?? 0,
    backgroundColor,
    background,
    floating,
    wallpaper,
    mergedAssetUrls,
    availableStates,
    isGyro,
    dispose: () => {
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
      clearTintedSpriteCache();
    },
  };
}
