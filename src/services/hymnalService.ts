import { convertFileSrc, invoke, isTauri } from "@tauri-apps/api/core";
import { PROJECTOR_FONT_OPTIONS } from "../constants/projector";

export type AudioTrackMode = "sung" | "instrumental";

export type HymnalMediaFolderType = AudioTrackMode | "slides";

export type LyricSlideKind =
  | "cover"
  | "stanza"
  | "chorus"
  | "bridge"
  | "ending";

export interface HymnalProjectorStyle {
  fontFamily: string;
  backgroundColor: string;
  textColor: string;
  backgroundImage: string | null;
  backgroundVideo: string | null;
  bgVideoLoop: boolean;
  bgVideoFade: boolean;
  bgBlur: number;
  bgBrightness: number;
  bgContrast: number;
  bgSaturate: number;
  bgOverlayOpacity: number;
}

export interface HymnalTheme {
  id: string;
  name: string;
  style: HymnalProjectorStyle;
}

export interface HymnalConfig {
  autoOpenProjectorOnPlay: boolean;
  closeProjectorOnHymnEnd: boolean;
  showFooterTitle: boolean;
  showHymnNumber: boolean;
  showCurrentStanza: boolean;
  showSlideStrip: boolean;
  useSlideImages: boolean;
  projectorStyle: HymnalProjectorStyle;
  activeThemeId: string | null;
  savedThemes: HymnalTheme[];
}

export const DEFAULT_HYMNAL_PROJECTOR_STYLE: HymnalProjectorStyle = {
  fontFamily: PROJECTOR_FONT_OPTIONS[0].cssFamily,
  backgroundColor: "#000000",
  textColor: "#ffffff",
  backgroundImage: null,
  backgroundVideo: null,
  bgVideoLoop: true,
  bgVideoFade: true,
  bgBlur: 0,
  bgBrightness: 100,
  bgContrast: 100,
  bgSaturate: 100,
  bgOverlayOpacity: 35,
};

export const DEFAULT_HYMNAL_CONFIG: HymnalConfig = {
  autoOpenProjectorOnPlay: false,
  closeProjectorOnHymnEnd: false,
  showFooterTitle: true,
  showHymnNumber: true,
  showCurrentStanza: true,
  showSlideStrip: true,
  useSlideImages: false,
  projectorStyle: DEFAULT_HYMNAL_PROJECTOR_STYLE,
  activeThemeId: null,
  savedThemes: [],
};

export interface ExportedHymnalConfigPayload {
  schemaVersion: 1;
  exportedAt: string;
  hymnalConfig: HymnalConfig;
  favorites: FavoriteHymnItem[];
  playlists: HymnPlaylist[];
}

export interface FavoriteHymnItem {
  hymnNumber: number;
  trackMode: AudioTrackMode;
  variantIndex?: number;
  stopAtSlideIndex?: number | null;
  addedAt: string;
}

export interface PlaylistHymnItem {
  id: string;
  hymnNumber: number;
  trackMode: AudioTrackMode;
  variantIndex?: number;
  stopAtSlideIndex?: number | null;
}

export interface HymnPlaylist {
  id: string;
  name: string;
  autoPlayNext: boolean;
  loop: boolean;
  items: PlaylistHymnItem[];
  createdAt: string;
}

export type HymnSyncStatus =
  | "ok"
  | "repaired_from_mp3_tag"
  | "incomplete_timestamps";

export interface AudioTrackMeta {
  file: string;
  durationMs: number | null;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  channels: number | null;
}

export interface HymnAudioVariant {
  label: string;
  sung: AudioTrackMeta | null;
  instrumental: AudioTrackMeta | null;
}

export interface HymnAudioBlock {
  sung: AudioTrackMeta | null;
  instrumental: AudioTrackMeta | null;
  variants?: HymnAudioVariant[];
}

export interface HymnAudioRef {
  file: string;
  durationMs: number | null;
}

export interface HymnLyricsSlide {
  index: number;
  kind: LyricSlideKind;
  label: string;
  lines: string[];
  text: string;
  file?: string;
  rawTimestamp: string | null;
  startMs: number | null;
  endMs: number | null;
  durationMs: number | null;
}

export interface HymnLyricsEntry {
  number: number;
  paddedNumber: string;
  title: string;
  bibleReference?: string | null;
  syncStatus?: HymnSyncStatus;
  audio?: {
    sung?: HymnAudioRef | null;
    instrumental?: HymnAudioRef | null;
  };
  slides: HymnLyricsSlide[];
}

export interface HymnalLyricsDataset {
  schemaVersion: string;
  generatedAt: string;
  hymns: HymnLyricsEntry[];
}

export interface SlideCue {
  index: number;
  kind: LyricSlideKind;
  label: string;
  lines: string[];
  text: string;
  file: string;
  rawTimestamp: string | null;
  startMs: number | null;
  endMs: number | null;
  durationMs: number | null;
}

export interface HymnEntry {
  number: number;
  paddedNumber: string;
  title: string;
  slug: string;
  bibleReference: string | null;
  hasLyrics: boolean;
  themeColor: string;
  slideCount: number;
  syncStatus: HymnSyncStatus;
  warnings: string[];
  audio: HymnAudioBlock;
  slides: SlideCue[];
}

export interface HymnalManifestSource {
  swfFile: string;
  swfVersion: number;
  stageFps: number;
  stageSize: { width: number; height: number };
  totalHymns: number;
}

export interface HymnalManifest {
  schemaVersion: string;
  generatedAt: string;
  source: HymnalManifestSource;
  hymns: HymnEntry[];
}

export interface HymnalAudioFoldersStatus {
  sung_dir: string | null;
  instrumental_dir: string | null;
  slides_dir: string | null;
  sung_valid: boolean;
  instrumental_valid: boolean;
  slides_valid: boolean;
  sung_mp3_count: number;
  instrumental_mp3_count: number;
  slides_folder_count: number;
}

export interface HymnSearchEntry {
  titleNorm: string;
  slugNorm: string;
}

interface RawManifestSlide {
  index?: number;
  file?: string;
  rawTimestamp?: string | null;
  startMs?: number | null;
  endMs?: number | null;
  durationMs?: number | null;
}

interface RawHymnEntry {
  number: number;
  paddedNumber: string;
  title: string;
  slug: string;
  themeColor: string;
  slideCount: number;
  syncStatus: HymnSyncStatus;
  warnings: string[];
  audio: HymnAudioBlock;
  slides: RawManifestSlide[];
}

interface RawHymnalManifest {
  schemaVersion: string;
  generatedAt: string;
  source: HymnalManifestSource;
  hymns: RawHymnEntry[];
}

const manifestModules = import.meta.glob<string>(
  "../data/hymnal_manifest.json",
  {
    query: "?url",
    import: "default",
  }
);

const lyricsModules = import.meta.glob<string>(
  "../data/hymnal_lyrics_sample.json",
  {
    query: "?url",
    import: "default",
  }
);

let cachedManifestPromise: Promise<HymnalManifest> | null = null;

export function extractAudioFileName(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, "/").trim();
  const withoutPrefix = normalized
    .replace(/^musica\/cantado\//i, "")
    .replace(/^musica\/instrumental\//i, "");
  const parts = withoutPrefix.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? withoutPrefix;
}

export function extractSlideRelativePath(
  rawFile: string,
  slug: string,
  slideIndex: number
): string {
  const cleanSlug =
    slug
      .replace(/\\/g, "/")
      .trim()
      .replace(/^\.\//, "")
      .replace(/^\/+/, "")
      .replace(/^letra\//i, "")
      .split("/")
      .filter((seg) => seg && seg !== "." && seg !== "..")
      .pop() ?? slug.trim();

  const normalized = rawFile
    .replace(/\\/g, "/")
    .trim()
    .replace(/^\.\//, "")
    .replace(/^\/+/, "")
    .replace(/^letra\//i, "");

  const parts = normalized
    .split("/")
    .filter((seg) => seg && seg !== "." && seg !== "..");

  if (parts.length >= 2) {
    return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
  }

  const fallbackFile = `${String(Math.max(1, slideIndex)).padStart(2, "0")}.jpg`;
  const fileName = parts[0] || fallbackFile;
  return cleanSlug ? `${cleanSlug}/${fileName}` : fileName;
}

function normalizeAudioMeta(
  meta: AudioTrackMeta | null | undefined,
  override?: HymnAudioRef | null
): AudioTrackMeta | null {
  const rawFile = override?.file ?? meta?.file;
  if (!rawFile) return null;
  return {
    file: extractAudioFileName(rawFile),
    durationMs: override?.durationMs ?? meta?.durationMs ?? null,
    bitrateKbps: meta?.bitrateKbps ?? null,
    sampleRateHz: meta?.sampleRateHz ?? null,
    channels: meta?.channels ?? null,
  };
}

export async function loadHymnalManifest(): Promise<HymnalManifest> {
  if (cachedManifestPromise) {
    return cachedManifestPromise;
  }

  cachedManifestPromise = (async () => {
    const manifestLoader = Object.values(manifestModules)[0];
    const manifestUrl = manifestLoader
      ? await manifestLoader()
      : `${import.meta.env.BASE_URL}data/hymnal_manifest.json`;

    const lyricsLoader = Object.values(lyricsModules)[0];
    const lyricsUrl = lyricsLoader
      ? await lyricsLoader()
      : `${import.meta.env.BASE_URL}data/hymnal_lyrics_sample.json`;

    const [manifestResponse, lyricsResponse] = await Promise.all([
      fetch(manifestUrl),
      fetch(lyricsUrl).catch(() => null),
    ]);

    if (!manifestResponse.ok) {
      throw new Error(
        "No se pudo cargar el manifiesto del himnario (hymnal_manifest.json)."
      );
    }

    const contentType = manifestResponse.headers.get("content-type") ?? "";
    if (contentType.includes("text/html")) {
      throw new Error(
        "No se encontró el manifiesto del himnario. Verifica los archivos de datos."
      );
    }

    const rawData = (await manifestResponse.json()) as RawHymnalManifest;
    if (!rawData || !Array.isArray(rawData.hymns)) {
      throw new Error("El manifiesto del himnario tiene un formato inválido.");
    }

    const lyricsByNumber = new Map<number, HymnLyricsEntry>();
    if (
      lyricsResponse &&
      lyricsResponse.ok &&
      !(lyricsResponse.headers.get("content-type") ?? "").includes("text/html")
    ) {
      try {
        const lyricsDataset =
          (await lyricsResponse.json()) as HymnalLyricsDataset;
        if (lyricsDataset && Array.isArray(lyricsDataset.hymns)) {
          for (const entry of lyricsDataset.hymns) {
            if (entry && typeof entry.number === "number") {
              lyricsByNumber.set(entry.number, entry);
            }
          }
        }
      } catch {
        // Fallback cleanly to manifest metadata if lyrics JSON is malformed
      }
    }

    const hymns: HymnEntry[] = rawData.hymns.map((rawHymn) => {
      const lyricsEntry = lyricsByNumber.get(rawHymn.number);
      const normalizedAudio: HymnAudioBlock = {
        sung: normalizeAudioMeta(rawHymn.audio.sung, lyricsEntry?.audio?.sung),
        instrumental: normalizeAudioMeta(
          rawHymn.audio.instrumental,
          lyricsEntry?.audio?.instrumental
        ),
        variants: rawHymn.audio.variants?.map((variant) => ({
          label: variant.label,
          sung: normalizeAudioMeta(variant.sung),
          instrumental: normalizeAudioMeta(variant.instrumental),
        })),
      };

      if (lyricsEntry && Array.isArray(lyricsEntry.slides) && lyricsEntry.slides.length > 0) {
        const slides: SlideCue[] = lyricsEntry.slides.map((slide, idx) => {
          const index = slide.index ?? idx + 1;
          const matchedManifestSlide =
            rawHymn.slides[idx] ??
            rawHymn.slides.find((entry) => entry.index === index);
          const rawSlideFile = slide.file ?? matchedManifestSlide?.file ?? "";

          return {
            index,
            kind: slide.kind,
            label: slide.label,
            lines: Array.isArray(slide.lines) ? slide.lines : [],
            text: slide.text ?? "",
            file: extractSlideRelativePath(rawSlideFile, rawHymn.slug, index),
            rawTimestamp: slide.rawTimestamp ?? null,
            startMs: slide.startMs ?? null,
            endMs: slide.endMs ?? null,
            durationMs: slide.durationMs ?? null,
          };
        });

        return {
          number: rawHymn.number,
          paddedNumber: lyricsEntry.paddedNumber || rawHymn.paddedNumber,
          title: lyricsEntry.title || rawHymn.title,
          slug: rawHymn.slug,
          bibleReference: lyricsEntry.bibleReference ?? null,
          hasLyrics: true,
          themeColor: rawHymn.themeColor,
          slideCount: slides.length,
          syncStatus: lyricsEntry.syncStatus ?? rawHymn.syncStatus,
          warnings: rawHymn.warnings,
          audio: normalizedAudio,
          slides,
        };
      }

      const slides: SlideCue[] = rawHymn.slides.map((slide, idx) => {
        const isCover = idx === 0;
        const index = slide.index ?? idx + 1;
        return {
          index,
          kind: isCover ? "cover" : "stanza",
          label: isCover ? "Portada" : `Diapositiva ${index}`,
          lines: isCover ? [rawHymn.title] : [],
          text: isCover ? rawHymn.title : "",
          file: extractSlideRelativePath(slide.file ?? "", rawHymn.slug, index),
          rawTimestamp: slide.rawTimestamp ?? null,
          startMs: slide.startMs ?? null,
          endMs: slide.endMs ?? null,
          durationMs: slide.durationMs ?? null,
        };
      });

      return {
        number: rawHymn.number,
        paddedNumber: rawHymn.paddedNumber,
        title: rawHymn.title,
        slug: rawHymn.slug,
        bibleReference: null,
        hasLyrics: false,
        themeColor: rawHymn.themeColor,
        slideCount: slides.length,
        syncStatus: rawHymn.syncStatus,
        warnings: rawHymn.warnings,
        audio: normalizedAudio,
        slides,
      };
    });

    return {
      schemaVersion: rawData.schemaVersion,
      generatedAt: rawData.generatedAt,
      source: rawData.source,
      hymns,
    };
  })().catch((err) => {
    cachedManifestPromise = null;
    throw err;
  });

  return cachedManifestPromise;
}

const DEFAULT_BROWSER_AUDIO_STATUS: HymnalAudioFoldersStatus = {
  sung_dir: null,
  instrumental_dir: null,
  slides_dir: null,
  sung_valid: false,
  instrumental_valid: false,
  slides_valid: false,
  sung_mp3_count: 0,
  instrumental_mp3_count: 0,
  slides_folder_count: 0,
};

export async function fetchHymnalAudioFolders(): Promise<HymnalAudioFoldersStatus> {
  if (!isTauri()) return DEFAULT_BROWSER_AUDIO_STATUS;
  return invoke<HymnalAudioFoldersStatus>("get_hymnal_audio_folders");
}

export async function setHymnalAudioFolder(
  trackType: HymnalMediaFolderType,
  path: string
): Promise<HymnalAudioFoldersStatus> {
  if (!isTauri()) return DEFAULT_BROWSER_AUDIO_STATUS;
  return invoke<HymnalAudioFoldersStatus>("set_hymnal_audio_folder", {
    trackType,
    path,
  });
}

export async function clearHymnalAudioFolder(
  trackType: HymnalMediaFolderType
): Promise<HymnalAudioFoldersStatus> {
  if (!isTauri()) return DEFAULT_BROWSER_AUDIO_STATUS;
  return invoke<HymnalAudioFoldersStatus>("clear_hymnal_audio_folder", {
    trackType,
  });
}

export function resolveHymnalAudioUrl(
  trackType: AudioTrackMode,
  relativeFileName: string,
  mediaRevision?: number | null
): string | null {
  const cleanFileName = extractAudioFileName(relativeFileName);
  if (!cleanFileName || !isTauri()) return null;
  const baseUrl = convertFileSrc(`${trackType}/${cleanFileName}`, "hymnal");
  if (mediaRevision === undefined || mediaRevision === null) {
    return baseUrl;
  }
  const separator = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${separator}rev=${mediaRevision}`;
}

export function resolveHymnalSlideImageUrl(
  relativeSlidePath: string,
  mediaRevision?: number | null
): string | null {
  if (!relativeSlidePath || !isTauri()) return null;
  const normalized = relativeSlidePath
    .replace(/\\/g, "/")
    .trim()
    .replace(/^\.\//, "")
    .replace(/^\/+/, "")
    .replace(/^letra\//i, "")
    .replace(/^slides\//i, "");

  if (!normalized || normalized.includes("\0") || normalized.includes(":")) {
    return null;
  }

  const segments = normalized.split("/");
  if (
    segments.length !== 2 ||
    segments.some((seg) => !seg || seg === "." || seg === "..")
  ) {
    return null;
  }

  const [folderName, fileName] = segments;
  if (!/\.(jpe?g)$/i.test(fileName) || fileName.startsWith(".")) {
    return null;
  }

  const baseUrl = convertFileSrc(`slides/${folderName}/${fileName}`, "hymnal");
  if (mediaRevision === undefined || mediaRevision === null) {
    return baseUrl;
  }
  const separator = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${separator}rev=${mediaRevision}`;
}

export function normalizeHymnalSearch(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[¡!¿?.,;:'"()\-_/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildHymnSearchIndex(
  hymns: HymnEntry[]
): Map<number, HymnSearchEntry> {
  const index = new Map<number, HymnSearchEntry>();
  for (const hymn of hymns) {
    index.set(hymn.number, {
      titleNorm: normalizeHymnalSearch(hymn.title),
      slugNorm: normalizeHymnalSearch(hymn.slug),
    });
  }
  return index;
}

export function filterHymns(
  hymns: HymnEntry[],
  query: string,
  searchIndex?: Map<number, HymnSearchEntry>
): HymnEntry[] {
  const trimmed = query.trim();
  if (!trimmed) return hymns;

  const numericCandidate = trimmed.replace(/^#/, "").trim();
  if (/^\d+$/.test(numericCandidate)) {
    const exactNum = Number(numericCandidate);
    const exact: HymnEntry[] = [];
    const prefix: HymnEntry[] = [];
    const partial: HymnEntry[] = [];

    for (const hymn of hymns) {
      const numStr = String(hymn.number);
      if (hymn.number === exactNum) {
        exact.push(hymn);
      } else if (
        numStr.startsWith(numericCandidate) ||
        hymn.paddedNumber.startsWith(numericCandidate)
      ) {
        prefix.push(hymn);
      } else if (
        numStr.includes(numericCandidate) ||
        hymn.paddedNumber.includes(numericCandidate)
      ) {
        partial.push(hymn);
      }
    }
    return [...exact, ...prefix, ...partial];
  }

  const normalized = normalizeHymnalSearch(trimmed);
  if (!normalized) return hymns;
  const tokens = normalized.split(" ").filter(Boolean);

  return hymns.filter((hymn) => {
    const indexed = searchIndex?.get(hymn.number);
    const titleNorm = indexed?.titleNorm ?? normalizeHymnalSearch(hymn.title);
    const slugNorm = indexed?.slugNorm ?? normalizeHymnalSearch(hymn.slug);
    const numStr = String(hymn.number);
    return tokens.every(
      (token) =>
        titleNorm.includes(token) ||
        slugNorm.includes(token) ||
        numStr.includes(token)
    );
  });
}

export function hasReliableSlideTimings(hymn: HymnEntry): boolean {
  if (hymn.syncStatus === "incomplete_timestamps") return false;
  const validCues = hymn.slides.filter((slide) => slide.startMs !== null);
  return validCues.length > 1;
}

export function findActiveSlideIndex(
  slides: SlideCue[],
  currentMs: number
): number {
  if (slides.length === 0) return 0;
  for (let i = slides.length - 1; i >= 0; i -= 1) {
    const startMs = slides[i].startMs;
    if (startMs !== null && currentMs >= startMs) {
      return i;
    }
  }
  return 0;
}

export function formatTimeMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) {
    return "--:--";
  }
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

const HYMNAL_FAVORITES_KEY = "hymnal_favorites_v1";
const HYMNAL_PLAYLISTS_KEY = "hymnal_playlists_v1";
const HYMNAL_CONFIG_STORAGE_KEY = "hymnal_config";

function isTrackMode(value: unknown): value is AudioTrackMode {
  return value === "sung" || value === "instrumental";
}

function finiteNumberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function normalizeHymnalProjectorStyle(
  raw: unknown
): HymnalProjectorStyle {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_HYMNAL_PROJECTOR_STYLE };
  }
  const source = raw as Partial<HymnalProjectorStyle>;
  return {
    fontFamily:
      typeof source.fontFamily === "string" && source.fontFamily.trim()
        ? source.fontFamily
        : DEFAULT_HYMNAL_PROJECTOR_STYLE.fontFamily,
    backgroundColor:
      typeof source.backgroundColor === "string" &&
      source.backgroundColor.trim()
        ? source.backgroundColor
        : DEFAULT_HYMNAL_PROJECTOR_STYLE.backgroundColor,
    textColor:
      typeof source.textColor === "string" && source.textColor.trim()
        ? source.textColor
        : DEFAULT_HYMNAL_PROJECTOR_STYLE.textColor,
    backgroundImage:
      typeof source.backgroundImage === "string" &&
      source.backgroundImage.trim()
        ? source.backgroundImage
        : null,
    backgroundVideo:
      typeof source.backgroundVideo === "string" &&
      source.backgroundVideo.trim()
        ? source.backgroundVideo.trim()
        : null,
    bgVideoLoop:
      typeof source.bgVideoLoop === "boolean"
        ? source.bgVideoLoop
        : DEFAULT_HYMNAL_PROJECTOR_STYLE.bgVideoLoop,
    bgVideoFade:
      typeof source.bgVideoFade === "boolean"
        ? source.bgVideoFade
        : DEFAULT_HYMNAL_PROJECTOR_STYLE.bgVideoFade,
    bgBlur: finiteNumberOr(source.bgBlur, DEFAULT_HYMNAL_PROJECTOR_STYLE.bgBlur),
    bgBrightness: finiteNumberOr(
      source.bgBrightness,
      DEFAULT_HYMNAL_PROJECTOR_STYLE.bgBrightness
    ),
    bgContrast: finiteNumberOr(
      source.bgContrast,
      DEFAULT_HYMNAL_PROJECTOR_STYLE.bgContrast
    ),
    bgSaturate: finiteNumberOr(
      source.bgSaturate,
      DEFAULT_HYMNAL_PROJECTOR_STYLE.bgSaturate
    ),
    bgOverlayOpacity: finiteNumberOr(
      source.bgOverlayOpacity,
      DEFAULT_HYMNAL_PROJECTOR_STYLE.bgOverlayOpacity
    ),
  };
}

export function normalizeHymnalConfig(raw: unknown): HymnalConfig {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_HYMNAL_CONFIG,
      projectorStyle: { ...DEFAULT_HYMNAL_PROJECTOR_STYLE },
      savedThemes: [],
    };
  }
  const source = raw as Partial<HymnalConfig> & {
    showSlideNumberAndStanza?: unknown;
  };
  const legacyShowNumberAndStanza =
    typeof source.showSlideNumberAndStanza === "boolean"
      ? source.showSlideNumberAndStanza
      : undefined;
  const savedThemes: HymnalTheme[] = Array.isArray(source.savedThemes)
    ? source.savedThemes
        .filter(
          (theme): theme is HymnalTheme =>
            Boolean(theme) &&
            typeof theme === "object" &&
            typeof theme.id === "string" &&
            theme.id.trim().length > 0 &&
            typeof theme.name === "string" &&
            theme.name.trim().length > 0
        )
        .map((theme) => ({
          id: theme.id,
          name: theme.name.trim(),
          style: normalizeHymnalProjectorStyle(theme.style),
        }))
    : [];

  const activeThemeId =
    typeof source.activeThemeId === "string" &&
    savedThemes.some((theme) => theme.id === source.activeThemeId)
      ? source.activeThemeId
      : null;

  return {
    autoOpenProjectorOnPlay: Boolean(source.autoOpenProjectorOnPlay),
    closeProjectorOnHymnEnd: Boolean(source.closeProjectorOnHymnEnd),
    showFooterTitle:
      typeof source.showFooterTitle === "boolean"
        ? source.showFooterTitle
        : DEFAULT_HYMNAL_CONFIG.showFooterTitle,
    showHymnNumber:
      typeof source.showHymnNumber === "boolean"
        ? source.showHymnNumber
        : legacyShowNumberAndStanza ?? DEFAULT_HYMNAL_CONFIG.showHymnNumber,
    showCurrentStanza:
      typeof source.showCurrentStanza === "boolean"
        ? source.showCurrentStanza
        : legacyShowNumberAndStanza ?? DEFAULT_HYMNAL_CONFIG.showCurrentStanza,
    showSlideStrip:
      typeof source.showSlideStrip === "boolean"
        ? source.showSlideStrip
        : DEFAULT_HYMNAL_CONFIG.showSlideStrip,
    useSlideImages:
      typeof source.useSlideImages === "boolean"
        ? source.useSlideImages
        : DEFAULT_HYMNAL_CONFIG.useSlideImages,
    projectorStyle: normalizeHymnalProjectorStyle(source.projectorStyle),
    activeThemeId,
    savedThemes,
  };
}

export async function loadStoredHymnalConfig(): Promise<HymnalConfig> {
  if (isTauri()) {
    const rawFile = await invoke<string | null>("load_hymnal_settings");
    if (rawFile) {
      try {
        return normalizeHymnalConfig(JSON.parse(rawFile));
      } catch {
        return normalizeHymnalConfig(null);
      }
    }

    try {
      const legacyRaw = localStorage.getItem(HYMNAL_CONFIG_STORAGE_KEY);
      if (legacyRaw) {
        const migrated = normalizeHymnalConfig(JSON.parse(legacyRaw));
        await saveStoredHymnalConfig(migrated);
        return migrated;
      }
    } catch {
      // Ignore malformed legacy localStorage data
    }

    return normalizeHymnalConfig(null);
  }

  try {
    const raw = localStorage.getItem(HYMNAL_CONFIG_STORAGE_KEY);
    if (raw) {
      return normalizeHymnalConfig(JSON.parse(raw));
    }
  } catch {
    // Ignore storage read errors
  }
  return normalizeHymnalConfig(null);
}

export async function saveStoredHymnalConfig(
  config: HymnalConfig
): Promise<void> {
  const serialized = JSON.stringify(normalizeHymnalConfig(config));
  if (isTauri()) {
    await invoke<void>("save_hymnal_settings", { content: serialized });
    return;
  }

  try {
    localStorage.setItem(HYMNAL_CONFIG_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota errors
  }
}

export async function readImageAsDataUrl(filePath: string): Promise<string> {
  if (!isTauri()) {
    throw new Error(
      "La lectura de imágenes locales solo está disponible en la aplicación de escritorio."
    );
  }
  return invoke<string>("read_image_as_data_url", { filePath });
}

export function createClientId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeStopAtSlideIndex(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1
    ? value
    : null;
}

export function normalizeHymnalFavorites(raw: unknown): FavoriteHymnItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is FavoriteHymnItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.hymnNumber === "number" &&
        isTrackMode(item.trackMode)
    )
    .map((item) => ({
      hymnNumber: item.hymnNumber,
      trackMode: item.trackMode,
      variantIndex:
        typeof item.variantIndex === "number" ? item.variantIndex : -1,
      stopAtSlideIndex: normalizeStopAtSlideIndex(item.stopAtSlideIndex),
      addedAt:
        typeof item.addedAt === "string"
          ? item.addedAt
          : new Date().toISOString(),
    }));
}

export function loadHymnalFavorites(): FavoriteHymnItem[] {
  try {
    const raw = localStorage.getItem(HYMNAL_FAVORITES_KEY);
    if (!raw) return [];
    return normalizeHymnalFavorites(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveHymnalFavorites(items: FavoriteHymnItem[]): void {
  try {
    localStorage.setItem(HYMNAL_FAVORITES_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function normalizeHymnalPlaylists(raw: unknown): HymnPlaylist[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (pl): pl is HymnPlaylist =>
        Boolean(pl) &&
        typeof pl === "object" &&
        typeof pl.id === "string" &&
        typeof pl.name === "string" &&
        Array.isArray(pl.items)
    )
    .map((pl) => ({
      id: pl.id,
      name: pl.name,
      autoPlayNext: Boolean(pl.autoPlayNext),
      loop: Boolean(pl.loop),
      createdAt:
        typeof pl.createdAt === "string"
          ? pl.createdAt
          : new Date().toISOString(),
      items: pl.items
        .filter(
          (item): item is PlaylistHymnItem =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof item.hymnNumber === "number" &&
            isTrackMode(item.trackMode)
        )
        .map((item) => ({
          id:
            typeof item.id === "string" ? item.id : createClientId("plitem"),
          hymnNumber: item.hymnNumber,
          trackMode: item.trackMode,
          variantIndex:
            typeof item.variantIndex === "number" ? item.variantIndex : -1,
          stopAtSlideIndex: normalizeStopAtSlideIndex(item.stopAtSlideIndex),
        })),
    }));
}

export function loadHymnalPlaylists(): HymnPlaylist[] {
  try {
    const raw = localStorage.getItem(HYMNAL_PLAYLISTS_KEY);
    if (!raw) return [];
    return normalizeHymnalPlaylists(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveHymnalPlaylists(playlists: HymnPlaylist[]): void {
  try {
    localStorage.setItem(HYMNAL_PLAYLISTS_KEY, JSON.stringify(playlists));
  } catch {
    // Ignore storage quota errors
  }
}
