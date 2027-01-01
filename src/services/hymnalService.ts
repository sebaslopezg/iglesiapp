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

export type HymnTextAlign = "left" | "center" | "right" | "justify";

export interface HymnalProjectorStyle {
  fontFamily: string;
  backgroundColor: string;
  textColor: string;
  textAlign: HymnTextAlign;
  alignCover: boolean;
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

export interface HymnInfoVisibility {
  cover: boolean;
  stanzas: boolean;
}

export interface HymnalConfig {
  autoOpenProjectorOnPlay: boolean;
  closeProjectorOnHymnEnd: boolean;
  showFooterTitle: boolean;
  footerFontSize: number;
  showHymnNumber: HymnInfoVisibility;
  showCurrentStanza: HymnInfoVisibility;
  showSlideStrip: boolean;
  useSlideImages: boolean;
  slideFadeTransition: boolean;
  projectorStyle: HymnalProjectorStyle;
  activeThemeId: string | null;
  savedThemes: HymnalTheme[];
}

export const DEFAULT_HYMNAL_PROJECTOR_STYLE: HymnalProjectorStyle = {
  fontFamily: PROJECTOR_FONT_OPTIONS[0].cssFamily,
  backgroundColor: "#000000",
  textColor: "#ffffff",
  textAlign: "center",
  alignCover: false,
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
  footerFontSize: 100,
  showHymnNumber: { cover: true, stanzas: true },
  showCurrentStanza: { cover: true, stanzas: true },
  showSlideStrip: true,
  useSlideImages: false,
  slideFadeTransition: false,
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
  stopAtMs?: number | null;
  stopFadeEnabled?: boolean;
  stopFadeDurationMs?: number | null;
  addedAt: string;
}

export interface PlaylistHymnItem {
  id: string;
  hymnNumber: number;
  trackMode: AudioTrackMode;
  variantIndex?: number;
  stopAtSlideIndex?: number | null;
  stopAtMs?: number | null;
  stopFadeEnabled?: boolean;
  stopFadeDurationMs?: number | null;
}

export interface HymnPlaylist {
  id: string;
  name: string;
  autoPlayNext: boolean;
  loop: boolean;
  shuffle: boolean;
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

export interface HymnSlideSearchEntry {
  slideArrayIndex: number;
  slideIndex: number;
  label: string;
  lines: string[];
  lineNorms: string[];
  slideNorm: string;
  tokens: string[];
}

export interface HymnSearchEntry {
  titleNorm: string;
  titleTokens: string[];
  slugNorm: string;
  allLyricsNorm: string;
  slides: HymnSlideSearchEntry[];
}

export type HymnMatchSource = "number" | "title" | "lyrics";

export interface HymnSearchMatch {
  hymn: HymnEntry;
  matchedBy: HymnMatchSource;
  score: number;
  snippetLabel: string | null;
  snippetText: string | null;
  matchedTokens: string[];
}

export interface TextHighlightSegment {
  text: string;
  highlighted: boolean;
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

const SPANISH_STOPWORDS = new Set([
  "a",
  "al",
  "con",
  "de",
  "del",
  "e",
  "el",
  "en",
  "es",
  "la",
  "las",
  "le",
  "lo",
  "los",
  "mi",
  "no",
  "nos",
  "o",
  "os",
  "por",
  "que",
  "se",
  "si",
  "su",
  "tu",
  "u",
  "un",
  "una",
  "y",
]);

export function normalizeHymnalSearch(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchSearchTokenQuality(
  candidateToken: string,
  queryToken: string
): 0 | 1 | 2 | 3 {
  if (candidateToken === queryToken) return 3;
  if (queryToken.length >= 2 && candidateToken.startsWith(queryToken)) return 2;
  if (queryToken.length >= 3 && candidateToken.includes(queryToken)) return 1;
  return 0;
}

interface TokenSpanResult {
  span: number;
  exactCount: number;
  inOrder: boolean;
}

function computeTokenSpan(
  tokens: string[],
  queryTokens: string[]
): TokenSpanResult | null {
  if (tokens.length === 0 || queryTokens.length === 0) return null;

  const uniqueTokens: string[] = [];
  const requiredCounts: number[] = [];
  const tokenToId = new Map<string, number>();

  for (const qt of queryTokens) {
    const existingId = tokenToId.get(qt);
    if (existingId !== undefined) {
      requiredCounts[existingId] += 1;
    } else {
      tokenToId.set(qt, uniqueTokens.length);
      uniqueTokens.push(qt);
      requiredCounts.push(1);
    }
  }

  const hits: { pos: number; uid: number; quality: 1 | 2 | 3 }[] = [];
  for (let pos = 0; pos < tokens.length; pos += 1) {
    const tok = tokens[pos];
    let bestUid = -1;
    let bestQuality: 0 | 1 | 2 | 3 = 0;
    for (let uid = 0; uid < uniqueTokens.length; uid += 1) {
      const q = matchSearchTokenQuality(tok, uniqueTokens[uid]);
      if (q > bestQuality) {
        bestQuality = q;
        bestUid = uid;
      }
    }
    if (bestUid !== -1 && bestQuality !== 0) {
      hits.push({ pos, uid: bestUid, quality: bestQuality });
    }
  }

  if (hits.length < queryTokens.length) return null;

  const windowCounts = new Array<number>(uniqueTokens.length).fill(0);
  let satisfied = 0;
  let left = 0;
  let bestSpan = Infinity;
  let bestLeft = 0;
  let bestRight = 0;

  for (let right = 0; right < hits.length; right += 1) {
    const rh = hits[right];
    windowCounts[rh.uid] += 1;
    if (windowCounts[rh.uid] === requiredCounts[rh.uid]) {
      satisfied += 1;
    }

    while (satisfied === uniqueTokens.length) {
      const span = hits[right].pos - hits[left].pos;
      if (span < bestSpan) {
        bestSpan = span;
        bestLeft = left;
        bestRight = right;
      }
      const lh = hits[left];
      if (windowCounts[lh.uid] === requiredCounts[lh.uid]) {
        satisfied -= 1;
      }
      windowCounts[lh.uid] -= 1;
      left += 1;
    }
  }

  if (!Number.isFinite(bestSpan)) return null;

  let exactCount = 0;
  const bestPosByUid = new Map<number, number>();
  for (let i = bestLeft; i <= bestRight; i += 1) {
    const hit = hits[i];
    if (hit.quality === 3) exactCount += 1;
    if (!bestPosByUid.has(hit.uid)) {
      bestPosByUid.set(hit.uid, hit.pos);
    }
  }

  let inOrder = true;
  let prevPos = -1;
  for (let uid = 0; uid < uniqueTokens.length; uid += 1) {
    const pos = bestPosByUid.get(uid);
    if (pos === undefined || pos < prevPos) {
      inOrder = false;
      break;
    }
    prevPos = pos;
  }

  return { span: bestSpan, exactCount, inOrder };
}

function buildLyricSnippet(
  slide: HymnSlideSearchEntry,
  queryTokens: string[]
): string {
  const lines = slide.lines;
  if (lines.length === 0) return "";
  if (lines.length === 1) return cropSnippetAroundMatch(lines[0], queryTokens);

  const lineMatches = slide.lineNorms.map((lineNorm, idx) => {
    const lineTokens = lineNorm ? lineNorm.split(" ").filter(Boolean) : [];
    const matchedUids = new Set<number>();
    let exactHits = 0;
    let sigHits = 0;
    for (let qi = 0; qi < queryTokens.length; qi += 1) {
      const qt = queryTokens[qi];
      let bestQ: 0 | 1 | 2 | 3 = 0;
      for (const lt of lineTokens) {
        const q = matchSearchTokenQuality(lt, qt);
        if (q > bestQ) bestQ = q;
      }
      if (bestQ > 0) {
        matchedUids.add(qi);
        if (bestQ === 3) exactHits += 1;
        if (!SPANISH_STOPWORDS.has(qt)) sigHits += 1;
      }
    }
    return { idx, matchedCount: matchedUids.size, sigHits, exactHits };
  });

  const sortedByScore = [...lineMatches].sort(
    (a, b) =>
      b.matchedCount - a.matchedCount ||
      b.sigHits - a.sigHits ||
      b.exactHits - a.exactHits ||
      a.idx - b.idx
  );

  const bestLine = sortedByScore[0];
  if (!bestLine || bestLine.matchedCount === 0) {
    return cropSnippetAroundMatch(lines.slice(0, 2).join(" / "), queryTokens);
  }

  if (bestLine.matchedCount >= queryTokens.length) {
    return cropSnippetAroundMatch(lines[bestLine.idx], queryTokens);
  }

  const secondLine = sortedByScore.find(
    (candidate) => candidate.idx !== bestLine.idx && candidate.matchedCount > 0
  );
  if (secondLine) {
    const pairIndices =
      bestLine.idx < secondLine.idx
        ? [bestLine.idx, secondLine.idx]
        : [secondLine.idx, bestLine.idx];
    const joined = `${lines[pairIndices[0]]} / ${lines[pairIndices[1]]}`;
    return cropSnippetAroundMatch(joined, queryTokens);
  }

  return cropSnippetAroundMatch(lines[bestLine.idx], queryTokens);
}

function cropSnippetAroundMatch(
  text: string,
  queryTokens: string[],
  maxLength = 115
): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;

  const segments = splitNormalizedHighlights(clean, queryTokens);
  let firstHighlightOffset = 0;
  let runningLen = 0;
  for (const seg of segments) {
    if (seg.highlighted) {
      firstHighlightOffset = runningLen;
      break;
    }
    runningLen += seg.text.length;
  }

  const startRaw = Math.max(0, firstHighlightOffset - 28);
  let start = startRaw;
  if (start > 0) {
    const nextSpace = clean.indexOf(" ", start);
    if (nextSpace !== -1 && nextSpace - start < 14) {
      start = nextSpace + 1;
    }
  }

  let end = Math.min(clean.length, start + maxLength);
  if (end < clean.length) {
    const prevSpace = clean.lastIndexOf(" ", end);
    if (prevSpace > start + 40) {
      end = prevSpace;
    }
  }

  const prefix = start > 0 ? "…" : "";
  const suffix = end < clean.length ? "…" : "";
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

export function splitNormalizedHighlights(
  text: string,
  queryTokens: string[]
): TextHighlightSegment[] {
  if (!text || queryTokens.length === 0) {
    return text ? [{ text, highlighted: false }] : [];
  }

  interface NormCharEntry {
    ch: string;
    origStart: number;
    origEnd: number;
  }

  const normMap: NormCharEntry[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const cp = text.codePointAt(cursor)!;
    const raw = String.fromCodePoint(cp);
    const step = raw.length;
    const stripped = raw.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    if (!stripped) {
      if (normMap.length > 0) {
        normMap[normMap.length - 1].origEnd = cursor + step;
      }
    } else {
      for (const ch of stripped.toLowerCase()) {
        const mapped = /[\p{L}\p{N}]/u.test(ch) ? ch : " ";
        normMap.push({ ch: mapped, origStart: cursor, origEnd: cursor + step });
      }
    }
    cursor += step;
  }

  if (normMap.length === 0) return [{ text, highlighted: false }];
  const normText = normMap.map((entry) => entry.ch).join("");

  const uniqueTokens = Array.from(
    new Set(queryTokens.map((t) => normalizeHymnalSearch(t)).filter(Boolean))
  ).sort((a, b) => b.length - a.length);

  const intervals: [number, number][] = [];

  for (const token of uniqueTokens) {
    let from = 0;
    const wholeWordRanges: [number, number][] = [];
    const prefixRanges: [number, number][] = [];
    const substrRanges: [number, number][] = [];

    while (from <= normText.length - token.length) {
      const idx = normText.indexOf(token, from);
      if (idx === -1) break;
      const end = idx + token.length;
      const atStart = idx === 0 || normText[idx - 1] === " ";
      const atEnd = end === normText.length || normText[end] === " ";

      if (atStart && atEnd) {
        wholeWordRanges.push([idx, end]);
      } else if (atStart) {
        prefixRanges.push([idx, end]);
      } else {
        substrRanges.push([idx, end]);
      }
      from = idx + 1;
    }

    const chosen =
      wholeWordRanges.length > 0
        ? [...wholeWordRanges, ...(token.length >= 2 ? prefixRanges : [])]
        : prefixRanges.length > 0
          ? token.length >= 2
            ? prefixRanges
            : []
          : token.length >= 3
            ? substrRanges
            : [];

    for (const [normStart, normEnd] of chosen) {
      const origStart = normMap[normStart].origStart;
      const origEnd = normMap[normEnd - 1].origEnd;
      if (origEnd > origStart) {
        intervals.push([origStart, origEnd]);
      }
    }
  }

  if (intervals.length === 0) {
    return [{ text, highlighted: false }];
  }

  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: [number, number][] = [];
  for (const [start, end] of intervals) {
    const last = merged[merged.length - 1];
    if (!last || start > last[1]) {
      merged.push([start, end]);
    } else if (end > last[1]) {
      last[1] = end;
    }
  }

  const segments: TextHighlightSegment[] = [];
  let pos = 0;
  for (const [start, end] of merged) {
    if (start > pos) {
      segments.push({ text: text.slice(pos, start), highlighted: false });
    }
    segments.push({ text: text.slice(start, end), highlighted: true });
    pos = end;
  }
  if (pos < text.length) {
    segments.push({ text: text.slice(pos), highlighted: false });
  }
  return segments;
}

export function buildHymnSearchIndex(
  hymns: HymnEntry[]
): Map<number, HymnSearchEntry> {
  const index = new Map<number, HymnSearchEntry>();
  for (const hymn of hymns) {
    const titleNorm = normalizeHymnalSearch(hymn.title);
    const titleTokens = titleNorm ? titleNorm.split(" ").filter(Boolean) : [];
    const slugNorm = normalizeHymnalSearch(hymn.slug);

    const candidateSlides = hymn.hasLyrics
      ? hymn.slides.filter((slide) => slide.kind !== "cover")
      : [];
    const slidesSource =
      candidateSlides.length > 0
        ? candidateSlides
        : hymn.hasLyrics
          ? hymn.slides
          : [];

    const slides: HymnSlideSearchEntry[] = [];
    for (let i = 0; i < hymn.slides.length; i += 1) {
      const slide = hymn.slides[i];
      if (slidesSource !== hymn.slides && slide.kind === "cover") continue;
      if (slidesSource.length === 0) continue;

      const rawLines =
        slide.lines.length > 0
          ? slide.lines
          : slide.text
            ? slide.text.split(/\r?\n/)
            : [];
      const lines = rawLines.map((line) => line.trim()).filter(Boolean);
      const lineNorms = lines.map(normalizeHymnalSearch);
      const slideNorm = lineNorms
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (!slideNorm) continue;

      slides.push({
        slideArrayIndex: i,
        slideIndex: slide.index,
        label: slide.label,
        lines,
        lineNorms,
        slideNorm,
        tokens: slideNorm.split(" ").filter(Boolean),
      });
    }

    index.set(hymn.number, {
      titleNorm,
      titleTokens,
      slugNorm,
      allLyricsNorm: slides.map((slide) => slide.slideNorm).join(" "),
      slides,
    });
  }
  return index;
}

export function filterHymnsByNumber(
  hymns: HymnEntry[],
  numberQuery: string
): HymnEntry[] {
  const numericCandidate = numberQuery.replace(/^#/, "").replace(/\D/g, "").trim();
  if (!numericCandidate) return hymns;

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

export function searchHymnsWithMatches(
  hymns: HymnEntry[],
  query: string,
  searchIndex?: Map<number, HymnSearchEntry>
): HymnSearchMatch[] {
  const normalizedQuery = normalizeHymnalSearch(query);
  if (!normalizedQuery) {
    return hymns.map((hymn) => ({
      hymn,
      matchedBy: "number",
      score: 0,
      snippetLabel: null,
      snippetText: null,
      matchedTokens: [],
    }));
  }

  const queryTokens = normalizedQuery.split(" ").filter(Boolean);
  if (queryTokens.length === 0) {
    return hymns.map((hymn) => ({
      hymn,
      matchedBy: "number",
      score: 0,
      snippetLabel: null,
      snippetText: null,
      matchedTokens: [],
    }));
  }

  const effectiveIndex = searchIndex ?? buildHymnSearchIndex(hymns);
  const uniqueQueryTokens = Array.from(new Set(queryTokens));
  const significantTokens = uniqueQueryTokens.filter(
    (tok) => !SPANISH_STOPWORDS.has(tok)
  );

  const fullMatches: HymnSearchMatch[] = [];
  const partialMatches: HymnSearchMatch[] = [];

  for (const hymn of hymns) {
    const entry = effectiveIndex.get(hymn.number);
    if (!entry) continue;

    // 1. Evaluate title match
    let titleScore = 0;
    if (entry.titleNorm === normalizedQuery) {
      titleScore = 1_000_000;
    } else if (
      ` ${entry.titleNorm} `.includes(` ${normalizedQuery} `)
    ) {
      titleScore =
        850_000 +
        (entry.titleNorm.startsWith(normalizedQuery) ? 20_000 : 0) -
        entry.titleNorm.length;
    } else if (entry.titleNorm.includes(normalizedQuery)) {
      titleScore =
        800_000 -
        entry.titleNorm.indexOf(normalizedQuery) * 10 -
        entry.titleNorm.length;
    } else {
      const titleSpan = computeTokenSpan(entry.titleTokens, queryTokens);
      if (titleSpan) {
        titleScore =
          700_000 +
          titleSpan.exactCount * 5_000 +
          (titleSpan.inOrder ? 2_000 : 0) -
          titleSpan.span * 200 -
          entry.titleNorm.length;
      }
    }

    if (titleScore > 0) {
      fullMatches.push({
        hymn,
        matchedBy: "title",
        score: titleScore,
        snippetLabel: null,
        snippetText: null,
        matchedTokens: uniqueQueryTokens,
      });
      continue;
    }

    // Quick hymn-level filter before scanning individual slides
    const combinedText = `${entry.titleNorm} ${entry.allLyricsNorm}`;
    let hymnHasEveryToken = true;
    let hymnHasAnySignificant = false;
    for (const qt of uniqueQueryTokens) {
      const present = combinedText.includes(qt);
      if (!present) {
        hymnHasEveryToken = false;
      } else if (!SPANISH_STOPWORDS.has(qt) || significantTokens.length === 0) {
        hymnHasAnySignificant = true;
      }
    }

    if (!hymnHasAnySignificant && !hymnHasEveryToken) continue;

    // 2. Evaluate single-slide matches (exact phrase & same-slide proximity)
    let bestSlideScore = 0;
    let bestSlide: HymnSlideSearchEntry | null = null;

    if (hymnHasEveryToken) {
      for (const slide of entry.slides) {
        let slideScore = 0;
        const hasWholeWordPhrase = ` ${slide.slideNorm} `.includes(
          ` ${normalizedQuery} `
        );

        if (hasWholeWordPhrase) {
          const sameLine = slide.lineNorms.some((ln) =>
            ` ${ln} `.includes(` ${normalizedQuery} `)
          );
          slideScore =
            (sameLine ? 620_000 : 590_000) - slide.slideArrayIndex * 10;
        } else if (slide.slideNorm.includes(normalizedQuery)) {
          const sameLine = slide.lineNorms.some((ln) =>
            ln.includes(normalizedQuery)
          );
          slideScore =
            (sameLine ? 560_000 : 540_000) - slide.slideArrayIndex * 10;
        } else if (queryTokens.length >= 2) {
          const spanResult = computeTokenSpan(slide.tokens, queryTokens);
          if (spanResult) {
            const sameLine = slide.lineNorms.some((ln) => {
              const lineTokens = ln ? ln.split(" ").filter(Boolean) : [];
              return computeTokenSpan(lineTokens, queryTokens) !== null;
            });
            slideScore =
              400_000 +
              (sameLine ? 40_000 : 0) +
              spanResult.exactCount * 4_000 +
              (spanResult.inOrder ? 5_000 : 0) -
              Math.min(spanResult.span, 100) * 1_000 -
              slide.slideArrayIndex * 10;
          }
        }

        if (slideScore > bestSlideScore) {
          bestSlideScore = slideScore;
          bestSlide = slide;
        }
      }
    }

    if (bestSlide && bestSlideScore > 0) {
      fullMatches.push({
        hymn,
        matchedBy: "lyrics",
        score: bestSlideScore,
        snippetLabel: bestSlide.label,
        snippetText: buildLyricSnippet(bestSlide, uniqueQueryTokens),
        matchedTokens: uniqueQueryTokens,
      });
      continue;
    }

    // 3. Cross-slide / partial matches across the hymn
    const matchedInHymn = new Set<string>();
    let bestExactCount = 0;
    for (const qt of uniqueQueryTokens) {
      let bestQ: 0 | 1 | 2 | 3 = 0;
      for (const tt of entry.titleTokens) {
        const q = matchSearchTokenQuality(tt, qt);
        if (q > bestQ) bestQ = q;
      }
      for (const slide of entry.slides) {
        for (const st of slide.tokens) {
          const q = matchSearchTokenQuality(st, qt);
          if (q > bestQ) bestQ = q;
        }
      }
      if (bestQ > 0) {
        matchedInHymn.add(qt);
        if (bestQ === 3) bestExactCount += 1;
      }
    }

    if (matchedInHymn.size === 0) continue;

    let partialBestSlide: HymnSlideSearchEntry | null = null;
    let partialBestSlideScore = -1;
    let partialBestMatchedTokens: string[] = [];

    for (const slide of entry.slides) {
      const slideMatched: string[] = [];
      let slideSigCount = 0;
      let slideExactCount = 0;
      for (const qt of uniqueQueryTokens) {
        let bestQ: 0 | 1 | 2 | 3 = 0;
        for (const st of slide.tokens) {
          const q = matchSearchTokenQuality(st, qt);
          if (q > bestQ) bestQ = q;
        }
        if (bestQ > 0) {
          slideMatched.push(qt);
          if (bestQ === 3) slideExactCount += 1;
          if (!SPANISH_STOPWORDS.has(qt)) slideSigCount += 1;
        }
      }
      if (slideMatched.length === 0) continue;
      const candidateScore =
        slideSigCount * 1_000 +
        slideMatched.length * 100 +
        slideExactCount * 20 -
        slide.slideArrayIndex;
      if (candidateScore > partialBestSlideScore) {
        partialBestSlideScore = candidateScore;
        partialBestSlide = slide;
        partialBestMatchedTokens = slideMatched;
      }
    }

    const matchedTokenList = Array.from(matchedInHymn);
    const matchedSigCount = matchedTokenList.filter(
      (tok) => !SPANISH_STOPWORDS.has(tok)
    ).length;

    if (matchedInHymn.size === uniqueQueryTokens.length) {
      fullMatches.push({
        hymn,
        matchedBy: partialBestSlide ? "lyrics" : "title",
        score:
          200_000 +
          partialBestMatchedTokens.length * 10_000 +
          bestExactCount * 1_000 -
          hymn.slideCount * 5,
        snippetLabel: partialBestSlide?.label ?? null,
        snippetText: partialBestSlide
          ? buildLyricSnippet(partialBestSlide, partialBestMatchedTokens)
          : null,
        matchedTokens: matchedTokenList,
      });
    } else if (
      queryTokens.length >= 2 &&
      matchedSigCount >= 1 &&
      (significantTokens.length <= 1 ||
        matchedSigCount >= Math.ceil(significantTokens.length / 2))
    ) {
      partialMatches.push({
        hymn,
        matchedBy: partialBestSlide ? "lyrics" : "title",
        score:
          50_000 +
          matchedSigCount * 15_000 +
          matchedInHymn.size * 5_000 +
          partialBestMatchedTokens.length * 3_000 +
          bestExactCount * 500,
        snippetLabel: partialBestSlide?.label ?? null,
        snippetText: partialBestSlide
          ? buildLyricSnippet(partialBestSlide, partialBestMatchedTokens)
          : null,
        matchedTokens: matchedTokenList,
      });
    }
  }

  const results = fullMatches.length > 0 ? fullMatches : partialMatches;
  results.sort((a, b) => b.score - a.score || a.hymn.number - b.hymn.number);
  return results;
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
    return filterHymnsByNumber(hymns, numericCandidate);
  }

  return searchHymnsWithMatches(hymns, trimmed, searchIndex).map(
    (match) => match.hymn
  );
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

export function formatHymnDurationMs(
  ms: number | null | undefined
): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) {
    return "—";
  }
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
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

function normalizeHymnTextAlign(value: unknown): HymnTextAlign {
  return value === "left" ||
    value === "center" ||
    value === "right" ||
    value === "justify"
    ? value
    : DEFAULT_HYMNAL_PROJECTOR_STYLE.textAlign;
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
    textAlign: normalizeHymnTextAlign(source.textAlign),
    alignCover:
      typeof source.alignCover === "boolean"
        ? source.alignCover
        : DEFAULT_HYMNAL_PROJECTOR_STYLE.alignCover,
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

function normalizeHymnInfoVisibility(
  raw: unknown,
  legacyValue: unknown
): HymnInfoVisibility {
  const fallback =
    typeof legacyValue === "boolean"
      ? legacyValue
      : DEFAULT_HYMNAL_CONFIG.showHymnNumber.cover;

  if (typeof raw === "boolean") {
    return { cover: raw, stanzas: raw };
  }
  if (raw && typeof raw === "object") {
    const source = raw as Partial<HymnInfoVisibility>;
    return {
      cover: typeof source.cover === "boolean" ? source.cover : fallback,
      stanzas: typeof source.stanzas === "boolean" ? source.stanzas : fallback,
    };
  }
  return { cover: fallback, stanzas: fallback };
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
    footerFontSize:
      typeof source.footerFontSize === "number" &&
      Number.isFinite(source.footerFontSize)
        ? Math.min(200, Math.max(60, Math.round(source.footerFontSize)))
        : DEFAULT_HYMNAL_CONFIG.footerFontSize,
    showHymnNumber: normalizeHymnInfoVisibility(
      source.showHymnNumber,
      legacyShowNumberAndStanza
    ),
    showCurrentStanza: normalizeHymnInfoVisibility(
      source.showCurrentStanza,
      legacyShowNumberAndStanza
    ),
    showSlideStrip:
      typeof source.showSlideStrip === "boolean"
        ? source.showSlideStrip
        : DEFAULT_HYMNAL_CONFIG.showSlideStrip,
    useSlideImages:
      typeof source.useSlideImages === "boolean"
        ? source.useSlideImages
        : DEFAULT_HYMNAL_CONFIG.useSlideImages,
    slideFadeTransition:
      typeof source.slideFadeTransition === "boolean"
        ? source.slideFadeTransition
        : DEFAULT_HYMNAL_CONFIG.slideFadeTransition,
    projectorStyle: normalizeHymnalProjectorStyle(source.projectorStyle),
    activeThemeId,
    savedThemes,
  };
}

export function applyHymnalTheme(
  config: HymnalConfig,
  themeId: string
): HymnalConfig {
  const theme = config.savedThemes.find((item) => item.id === themeId);
  if (!theme) return config;

  return {
    ...config,
    activeThemeId: theme.id,
    projectorStyle: normalizeHymnalProjectorStyle(theme.style),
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

function normalizeStopAtMs(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : null;
}

function normalizeStopFadeDurationMs(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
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
      stopAtMs: normalizeStopAtMs((item as { stopAtMs?: unknown }).stopAtMs),
      stopFadeEnabled: Boolean((item as { stopFadeEnabled?: unknown }).stopFadeEnabled),
      stopFadeDurationMs: normalizeStopFadeDurationMs(
        (item as { stopFadeDurationMs?: unknown }).stopFadeDurationMs
      ),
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
      shuffle: Boolean(pl.shuffle),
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
          stopAtMs: normalizeStopAtMs((item as { stopAtMs?: unknown }).stopAtMs),
          stopFadeEnabled: Boolean((item as { stopFadeEnabled?: unknown }).stopFadeEnabled),
          stopFadeDurationMs: normalizeStopFadeDurationMs(
            (item as { stopFadeDurationMs?: unknown }).stopFadeDurationMs
          ),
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
