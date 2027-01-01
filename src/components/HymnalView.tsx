import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  GripVertical,
  Hash,
  Image as ImageIcon,
  ListMusic,
  ListPlus,
  ListVideo,
  Loader2,
  MonitorUp,
  Music,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Shuffle,
  Square,
  Star,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  AudioTrackMeta,
  AudioTrackMode,
  buildHymnSearchIndex,
  createClientId,
  FavoriteHymnItem,
  fetchHymnalAudioFolders,
  filterHymns,
  filterHymnsByNumber,
  findActiveSlideIndex,
  formatHymnDurationMs,
  formatTimeMs,
  hasReliableSlideTimings,
  HymnalAudioFoldersStatus,
  HymnalConfig,
  HymnalManifest,
  HymnEntry,
  HymnPlaylist,
  HymnSearchMatch,
  loadHymnalFavorites,
  loadHymnalManifest,
  loadHymnalPlaylists,
  normalizeHymnalSearch,
  PlaylistHymnItem,
  resolveHymnalAudioUrl,
  resolveHymnalSlideImageUrl,
  saveHymnalFavorites,
  saveHymnalPlaylists,
  searchHymnsWithMatches,
  splitNormalizedHighlights,
} from "../services/hymnalService";
import {
  closeProjectorWindow,
  hymnalStyleToProjectorStyle,
  ProjectedHymnSlide,
} from "../services/projectorService";
import type {
  RemoteHymnalCommand,
  RemoteHymnState,
} from "../services/remoteService";
import { isEditableTarget } from "../utils/shortcuts";
import { CustomSelect } from "./CustomSelect";
import {
  AddToPlaylistModal,
  FavoriteModal,
  ScheduledStopModal,
  ScheduledStopTarget,
} from "./HymnalActionModal";

type SidebarTab = "all" | "favorites" | "playlists";

interface ActivePlaylistContext {
  playlistId: string;
  itemIndex: number;
}

interface HymnalViewProps {
  isActive: boolean;
  projectorEnabled: boolean;
  projectedHymnSlide: ProjectedHymnSlide | null;
  isHymnLive: boolean;
  shortcutsDisabled: boolean;
  hymnalConfig: HymnalConfig;
  stopSignal: number;
  audioFoldersRefreshKey?: number;
  dataRefreshKey?: number;
  onOpenHymnalSettings?: () => void;
  onSelectHymnalTheme?: (themeId: string) => void;
  onProjectHymnSlide: (
    slide: ProjectedHymnSlide,
    options?: { openIfClosed?: boolean; preserveBlank?: boolean }
  ) => void;
  onToggleProjectorEnabled?: () => void;
  onToggleUseSlideImages?: (useSlideImages: boolean) => void;
  onPlaybackStateChange?: (playing: boolean) => void;
  onModalOpenChange?: (open: boolean) => void;
  remoteCommand?: (RemoteHymnalCommand & { requestId: number }) | null;
  onActiveHymnStateChange?: (state: RemoteHymnState | null) => void;
}

const VOLUME_STORAGE_KEY = "hymnal_audio_volume";
const MUTED_STORAGE_KEY = "hymnal_audio_muted";
const TRACK_MODE_STORAGE_KEY = "hymnal_audio_track_mode";
const SIDEBAR_OPEN_STORAGE_KEY = "hymnal_sidebar_open";

function buildProjectedSlidePayload(
  hymn: HymnEntry,
  slideIndex: number,
  hymnalConfig: HymnalConfig,
  useSlideImage: boolean,
  mediaRevision: number
): ProjectedHymnSlide | null {
  const slide = hymn.slides[slideIndex];
  if (!slide) return null;
  const isCover = slide.kind === "cover";
  return {
    hymn_number: hymn.number,
    padded_number: hymn.paddedNumber,
    title: hymn.title,
    bible_reference: hymn.bibleReference,
    slide_index: slide.index,
    slide_count: hymn.slideCount,
    kind: slide.kind,
    label: slide.label,
    lines: slide.lines,
    text: slide.text,
    image_file: slide.file,
    use_slide_image: useSlideImage,
    media_revision: mediaRevision,
    style: hymnalStyleToProjectorStyle(hymnalConfig.projectorStyle, isCover),
    show_footer_title: hymnalConfig.showFooterTitle,
    footer_font_size: hymnalConfig.footerFontSize,
    show_hymn_number: isCover
      ? hymnalConfig.showHymnNumber.cover
      : hymnalConfig.showHymnNumber.stanzas,
    show_current_stanza: isCover
      ? hymnalConfig.showCurrentStanza.cover
      : hymnalConfig.showCurrentStanza.stanzas,
    slide_fade_transition: hymnalConfig.slideFadeTransition,
  };
}

function trackModeLabel(mode: AudioTrackMode): string {
  return mode === "sung" ? "Cantado" : "Instrumental";
}

function renderHighlightedSegments(text: string, tokens: string[]) {
  return splitNormalizedHighlights(text, tokens).map((seg, idx) =>
    seg.highlighted ? (
      <mark
        key={idx}
        className="rounded bg-amber-200/85 px-0.5 font-semibold text-slate-950 dark:bg-amber-400/30 dark:text-amber-100"
      >
        {seg.text}
      </mark>
    ) : (
      <span key={idx}>{seg.text}</span>
    )
  );
}

export function HymnalView({
  isActive,
  projectorEnabled,
  projectedHymnSlide,
  isHymnLive,
  shortcutsDisabled,
  hymnalConfig,
  stopSignal,
  audioFoldersRefreshKey,
  dataRefreshKey,
  onOpenHymnalSettings,
  onSelectHymnalTheme,
  onProjectHymnSlide,
  onToggleProjectorEnabled,
  onToggleUseSlideImages,
  onPlaybackStateChange,
  onModalOpenChange,
  remoteCommand,
  onActiveHymnStateChange,
}: HymnalViewProps) {
  const lastRemoteRequestIdRef = useRef<number | null>(null);
  const [manifest, setManifest] = useState<HymnalManifest | null>(null);
  const [loadingManifest, setLoadingManifest] = useState(true);
  const [manifestError, setManifestError] = useState<string | null>(null);

  const [audioFolders, setAudioFolders] =
    useState<HymnalAudioFoldersStatus | null>(null);
  const [failedSlideImageUrls, setFailedSlideImageUrls] = useState<
    Record<string, true>
  >({});
  const mediaRevision = (audioFoldersRefreshKey ?? 0) + 1;

  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("all");
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    return localStorage.getItem(SIDEBAR_OPEN_STORAGE_KEY) !== "false";
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [numberQuery, setNumberQuery] = useState("");
  const [favoritesQuery, setFavoritesQuery] = useState("");
  const [selectedHymnNumber, setSelectedHymnNumber] = useState<number>(1);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  const [favorites, setFavorites] = useState<FavoriteHymnItem[]>(() =>
    loadHymnalFavorites()
  );
  const [playlists, setPlaylists] = useState<HymnPlaylist[]>(() =>
    loadHymnalPlaylists()
  );
  const [openedPlaylistId, setOpenedPlaylistId] = useState<string | null>(null);
  const [activePlaylistContext, setActivePlaylistContext] =
    useState<ActivePlaylistContext | null>(null);

  const [playlistSidebarMode, setPlaylistSidebarMode] = useState<
    "create" | "search"
  >("create");
  const [playlistSearchQuery, setPlaylistSearchQuery] = useState("");
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [renamingPlaylistId, setRenamingPlaylistId] = useState<string | null>(
    null
  );
  const [renameDraft, setRenameDraft] = useState("");
  const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);

  const [favoriteModalHymn, setFavoriteModalHymn] =
    useState<HymnEntry | null>(null);
  const [playlistModalHymn, setPlaylistModalHymn] =
    useState<HymnEntry | null>(null);
  const [stopAtMs, setStopAtMs] = useState<number | null>(null);
  const [stopFadeEnabled, setStopFadeEnabled] = useState<boolean>(true);
  const [stopFadeDurationMs, setStopFadeDurationMs] = useState<number>(2000);
  const [isStopModalOpen, setIsStopModalOpen] = useState(false);

  const cancelStopFade = useCallback(() => {
    if (stopFadeRafRef.current !== null) {
      window.cancelAnimationFrame(stopFadeRafRef.current);
      stopFadeRafRef.current = null;
    }
    isStopFadeActiveRef.current = false;
    const audio = audioRef.current;
    if (audio) {
      audio.volume = volumeRef.current;
      audio.muted = isMutedRef.current;
    }
  }, []);

  const [trackMode, setTrackMode] = useState<AudioTrackMode>(() => {
    return localStorage.getItem(TRACK_MODE_STORAGE_KEY) === "instrumental"
      ? "instrumental"
      : "sung";
  });
  const [selectedVariantIndex, setSelectedVariantIndex] = useState(-1);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [audioDurationMs, setAudioDurationMs] = useState<number | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  const [volume, setVolume] = useState<number>(() => {
    const raw = Number(localStorage.getItem(VOLUME_STORAGE_KEY));
    return Number.isFinite(raw) && raw >= 0 && raw <= 1 ? raw : 0.9;
  });
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    return localStorage.getItem(MUTED_STORAGE_KEY) === "true";
  });
  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);

  const [previewBaseImageUrl, setPreviewBaseImageUrl] = useState<string | null>(
    null
  );
  const [previewIncomingImageUrl, setPreviewIncomingImageUrl] = useState<
    string | null
  >(null);
  const [previewIncomingVisible, setPreviewIncomingVisible] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeSlideIndexRef = useRef(0);
  const pendingSeekMsRef = useRef<number | null>(null);
  const resumePlaybackOnLoadRef = useRef(false);
  const scheduledStopTriggeredRef = useRef(false);
  const stopFadeRafRef = useRef<number | null>(null);
  const isStopFadeActiveRef = useRef(false);
  const lastStopSignalRef = useRef(stopSignal);
  const thumbRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const playedPlaylistItemIdsRef = useRef<Set<string>>(new Set());
  const previewFadeTimerRef = useRef<number | null>(null);
  const previewFadeRafRef = useRef<number | null>(null);
  const activeSlideImageUrlRef = useRef<string | null>(null);

  useEffect(() => {
    onPlaybackStateChange?.(isPlaying);
  }, [isPlaying, onPlaybackStateChange]);

  useEffect(() => {
    onModalOpenChange?.(
      Boolean(favoriteModalHymn || playlistModalHymn || isStopModalOpen)
    );
  }, [
    favoriteModalHymn,
    playlistModalHymn,
    isStopModalOpen,
    onModalOpenChange,
  ]);

  useEffect(() => {
    saveHymnalFavorites(favorites);
  }, [favorites]);

  useEffect(() => {
    saveHymnalPlaylists(playlists);
  }, [playlists]);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadHymnalManifest().catch((err: unknown) => {
        if (active) setManifestError(String(err));
        return null;
      }),
      fetchHymnalAudioFolders().catch(() => null),
    ]).then(([loadedManifest, loadedFolders]) => {
      if (!active) return;
      if (loadedManifest) {
        setManifest(loadedManifest);
        if (loadedManifest.hymns.length > 0) {
          setSelectedHymnNumber((prev) =>
            loadedManifest.hymns.some((h) => h.number === prev)
              ? prev
              : loadedManifest.hymns[0].number
          );
        }
      }
      if (loadedFolders) {
        setAudioFolders(loadedFolders);
      }
      setLoadingManifest(false);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!audioFoldersRefreshKey) return;
    let active = true;
    fetchHymnalAudioFolders()
      .then((loadedFolders) => {
        if (!active) return;
        setAudioFolders(loadedFolders);
        setFailedSlideImageUrls({});
        setAudioError(null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [audioFoldersRefreshKey]);

  useEffect(() => {
    if (!dataRefreshKey) return;
    setFavorites(loadHymnalFavorites());
    const nextPlaylists = loadHymnalPlaylists();
    setPlaylists(nextPlaylists);
    setOpenedPlaylistId((prev) =>
      prev && nextPlaylists.some((pl) => pl.id === prev) ? prev : null
    );
    setActivePlaylistContext((prev) =>
      prev && nextPlaylists.some((pl) => pl.id === prev.playlistId) ? prev : null
    );
  }, [dataRefreshKey]);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_OPEN_STORAGE_KEY, String(isSidebarOpen));
  }, [isSidebarOpen]);

  useEffect(() => {
    localStorage.setItem(TRACK_MODE_STORAGE_KEY, trackMode);
  }, [trackMode]);

  useEffect(() => {
    localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
  }, [volume]);

  useEffect(() => {
    localStorage.setItem(MUTED_STORAGE_KEY, String(isMuted));
  }, [isMuted]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    return () => {
      if (stopFadeRafRef.current !== null) {
        window.cancelAnimationFrame(stopFadeRafRef.current);
        stopFadeRafRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isStopFadeActiveRef.current) return;
    audio.volume = volume;
    audio.muted = isMuted;
  }, [volume, isMuted]);

  const hymns = manifest?.hymns ?? [];
  const hymnsByNumber = useMemo(() => {
    const map = new Map<number, HymnEntry>();
    for (const hymn of hymns) {
      map.set(hymn.number, hymn);
    }
    return map;
  }, [hymns]);

  const favoritesByNumber = useMemo(() => {
    const map = new Map<number, FavoriteHymnItem>();
    for (const fav of favorites) {
      map.set(fav.hymnNumber, fav);
    }
    return map;
  }, [favorites]);

  const searchIndex = useMemo(() => buildHymnSearchIndex(hymns), [hymns]);

  const searchResults = useMemo<HymnSearchMatch[]>(() => {
    const byNumber = numberQuery.trim()
      ? filterHymnsByNumber(hymns, numberQuery)
      : hymns;

    if (searchQuery.trim()) {
      return searchHymnsWithMatches(byNumber, searchQuery, searchIndex);
    }

    return byNumber.map((hymn) => ({
      hymn,
      matchedBy: "number",
      score: 0,
      snippetLabel: null,
      snippetText: null,
      matchedTokens: [],
    }));
  }, [hymns, numberQuery, searchQuery, searchIndex]);

  const filteredFavorites = useMemo(() => {
    const resolved = favorites
      .map((fav) => ({
        favorite: fav,
        hymn: hymnsByNumber.get(fav.hymnNumber),
      }))
      .filter(
        (entry): entry is { favorite: FavoriteHymnItem; hymn: HymnEntry } =>
          Boolean(entry.hymn)
      );

    if (!favoritesQuery.trim()) return resolved;
    const matchingNumbers = new Set(
      filterHymns(
        resolved.map((entry) => entry.hymn),
        favoritesQuery,
        searchIndex
      ).map((h) => h.number)
    );
    return resolved.filter((entry) => matchingNumbers.has(entry.hymn.number));
  }, [favorites, hymnsByNumber, favoritesQuery, searchIndex]);

  const openedPlaylist = useMemo(
    () => playlists.find((pl) => pl.id === openedPlaylistId) ?? null,
    [playlists, openedPlaylistId]
  );

  const filteredPlaylists = useMemo(() => {
    const normalized = normalizeHymnalSearch(playlistSearchQuery);
    if (!normalized) return playlists;
    const tokens = normalized.split(" ").filter(Boolean);
    return playlists.filter((pl) => {
      const nameNorm = normalizeHymnalSearch(pl.name);
      return tokens.every((token) => nameNorm.includes(token));
    });
  }, [playlists, playlistSearchQuery]);

  const displayedPlaylists =
    playlistSidebarMode === "search" ? filteredPlaylists : playlists;

  const activePlaylist = useMemo(
    () =>
      activePlaylistContext
        ? playlists.find((pl) => pl.id === activePlaylistContext.playlistId) ??
          null
        : null,
    [playlists, activePlaylistContext]
  );

  const selectedHymn = useMemo(
    () =>
      hymnsByNumber.get(selectedHymnNumber) ?? hymns[0] ?? null,
    [hymns, hymnsByNumber, selectedHymnNumber]
  );

  const selectedHymnFavorite = selectedHymn
    ? favoritesByNumber.get(selectedHymn.number) ?? null
    : null;

  const activeSlide = selectedHymn?.slides[activeSlideIndex] ?? null;
  const coverTextAlign = hymnalConfig.projectorStyle.alignCover
    ? hymnalConfig.projectorStyle.textAlign
    : "center";

  const activeAudioSelection = useMemo<{
    mode: AudioTrackMode;
    meta: AudioTrackMeta;
  } | null>(() => {
    if (!selectedHymn) return null;
    const variants = selectedHymn.audio.variants ?? [];
    const source =
      selectedVariantIndex >= 0 && selectedVariantIndex < variants.length
        ? variants[selectedVariantIndex]
        : selectedHymn.audio;

    if (trackMode === "sung") {
      if (source.sung) return { mode: "sung", meta: source.sung };
      if (source.instrumental) {
        return { mode: "instrumental", meta: source.instrumental };
      }
      return null;
    }

    if (source.instrumental) {
      return { mode: "instrumental", meta: source.instrumental };
    }
    if (source.sung) return { mode: "sung", meta: source.sung };
    return null;
  }, [selectedHymn, selectedVariantIndex, trackMode]);

  const activeAudioMeta = activeAudioSelection?.meta ?? null;
  const effectiveTrackMode = activeAudioSelection?.mode ?? trackMode;

  const isFolderConfiguredForTrack = useCallback(
    (mode: AudioTrackMode) =>
      Boolean(
        mode === "sung"
          ? audioFolders?.sung_dir
          : audioFolders?.instrumental_dir
      ),
    [audioFolders]
  );

  const isFolderValidForTrack = useCallback(
    (mode: AudioTrackMode) =>
      Boolean(
        mode === "sung"
          ? audioFolders?.sung_valid
          : audioFolders?.instrumental_valid
      ),
    [audioFolders]
  );

  const isActiveFolderConfigured =
    isFolderConfiguredForTrack(effectiveTrackMode);
  const isActiveFolderValid = isFolderValidForTrack(effectiveTrackMode);

  const audioUrl = useMemo(() => {
    if (!isActiveFolderValid || !activeAudioSelection) return null;
    return resolveHymnalAudioUrl(
      activeAudioSelection.mode,
      activeAudioSelection.meta.file,
      mediaRevision
    );
  }, [isActiveFolderValid, activeAudioSelection, mediaRevision]);

  const canUseSlideImages = Boolean(
    hymnalConfig.useSlideImages && audioFolders?.slides_valid
  );

  const markSlideImageFailed = useCallback((url: string) => {
    setFailedSlideImageUrls((prev) =>
      prev[url] ? prev : { ...prev, [url]: true }
    );
  }, []);

  const activeSlideImageUrl = useMemo(() => {
    if (!canUseSlideImages || !activeSlide) return null;
    return resolveHymnalSlideImageUrl(activeSlide.file, mediaRevision);
  }, [canUseSlideImages, activeSlide, mediaRevision]);

  const showActiveSlideImage = Boolean(
    activeSlideImageUrl && !failedSlideImageUrls[activeSlideImageUrl]
  );

  const nextSlide = selectedHymn?.slides[activeSlideIndex + 1] ?? null;
  const nextSlideImageUrl = useMemo(() => {
    if (!canUseSlideImages || !nextSlide) return null;
    return resolveHymnalSlideImageUrl(nextSlide.file, mediaRevision);
  }, [canUseSlideImages, nextSlide, mediaRevision]);

  useEffect(() => {
    if (!nextSlideImageUrl) return;
    const img = new window.Image();
    img.src = nextSlideImageUrl;
  }, [nextSlideImageUrl]);

  activeSlideImageUrlRef.current = activeSlideImageUrl;

  useEffect(() => {
    return () => {
      if (previewFadeTimerRef.current !== null) {
        window.clearTimeout(previewFadeTimerRef.current);
      }
      if (previewFadeRafRef.current !== null) {
        cancelAnimationFrame(previewFadeRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (previewFadeTimerRef.current !== null) {
      window.clearTimeout(previewFadeTimerRef.current);
      previewFadeTimerRef.current = null;
    }
    if (previewFadeRafRef.current !== null) {
      cancelAnimationFrame(previewFadeRafRef.current);
      previewFadeRafRef.current = null;
    }

    if (!showActiveSlideImage || !activeSlideImageUrl) {
      setPreviewBaseImageUrl(null);
      setPreviewIncomingImageUrl(null);
      setPreviewIncomingVisible(false);
      return;
    }

    if (!previewBaseImageUrl) {
      setPreviewBaseImageUrl(activeSlideImageUrl);
      setPreviewIncomingImageUrl(null);
      setPreviewIncomingVisible(false);
      return;
    }

    if (activeSlideImageUrl === previewBaseImageUrl) {
      setPreviewIncomingImageUrl(null);
      setPreviewIncomingVisible(false);
      return;
    }

    setPreviewIncomingImageUrl(activeSlideImageUrl);
    setPreviewIncomingVisible(false);
  }, [activeSlideImageUrl, showActiveSlideImage, previewBaseImageUrl]);

  const handlePreviewIncomingImageLoad = useCallback(
    (loadedUrl: string, imgEl: HTMLImageElement) => {
      const commit = () => {
        if (loadedUrl !== activeSlideImageUrlRef.current) return;
        if (!hymnalConfig.slideFadeTransition) {
          setPreviewBaseImageUrl(loadedUrl);
          setPreviewIncomingImageUrl(null);
          setPreviewIncomingVisible(false);
          return;
        }
        if (previewFadeRafRef.current !== null) {
          cancelAnimationFrame(previewFadeRafRef.current);
        }
        previewFadeRafRef.current = requestAnimationFrame(() => {
          previewFadeRafRef.current = null;
          setPreviewIncomingVisible(true);
        });
        if (previewFadeTimerRef.current !== null) {
          window.clearTimeout(previewFadeTimerRef.current);
        }
        previewFadeTimerRef.current = window.setTimeout(() => {
          previewFadeTimerRef.current = null;
          setPreviewBaseImageUrl(loadedUrl);
          setPreviewIncomingImageUrl(null);
          setPreviewIncomingVisible(false);
        }, 370);
      };

      if (typeof imgEl.decode === "function") {
        imgEl.decode().catch(() => {}).finally(commit);
      } else {
        commit();
      }
    },
    [hymnalConfig.slideFadeTransition]
  );

  const totalDurationMs =
    audioDurationMs ?? activeAudioMeta?.durationMs ?? null;

  const isSyncedTiming = selectedHymn
    ? hasReliableSlideTimings(selectedHymn)
    : false;

  const isCurrentHymnProjected = Boolean(
    isHymnLive &&
      selectedHymn &&
      projectedHymnSlide?.hymn_number === selectedHymn.number
  );

  const scheduledStopTarget = useMemo<ScheduledStopTarget | null>(() => {
    if (stopAtMs === null) return null;
    return { timeMs: stopAtMs, fadeEnabled: stopFadeEnabled, fadeDurationMs: stopFadeDurationMs };
  }, [stopAtMs, stopFadeEnabled, stopFadeDurationMs]);

  useEffect(() => {
    if (!audioUrl) {
      setIsPlaying(false);
    }
  }, [audioUrl]);

  useEffect(() => {
    const thumb = thumbRefs.current[activeSlideIndex];
    thumb?.scrollIntoView({
      behavior: "smooth",
      inline: "nearest",
      block: "nearest",
    });
  }, [activeSlideIndex, selectedHymnNumber]);

  const syncProjectorIfCurrentLive = useCallback(
    (hymn: HymnEntry, slideIdx: number, preserveBlank = true) => {
      if (!isHymnLive || projectedHymnSlide?.hymn_number !== hymn.number) {
        return;
      }
      const payload = buildProjectedSlidePayload(
        hymn,
        slideIdx,
        hymnalConfig,
        canUseSlideImages,
        mediaRevision
      );
      if (payload) {
        onProjectHymnSlide(payload, { preserveBlank });
      }
    },
    [
      isHymnLive,
      projectedHymnSlide?.hymn_number,
      hymnalConfig,
      canUseSlideImages,
      mediaRevision,
      onProjectHymnSlide,
    ]
  );

  useEffect(() => {
    activeSlideIndexRef.current = activeSlideIndex;
  }, [activeSlideIndex]);

  const resolveLegacySlideStopMs = useCallback(
    (hymn: HymnEntry, legacyStopAtSlideIndex: number | null | undefined): number | null => {
      if (legacyStopAtSlideIndex === null || legacyStopAtSlideIndex === undefined) return null;
      if (legacyStopAtSlideIndex < 1 || legacyStopAtSlideIndex >= hymn.slides.length) return null;
      const targetSlide = hymn.slides[legacyStopAtSlideIndex - 1];
      const nextSlideAfterTarget = hymn.slides[legacyStopAtSlideIndex];
      const resolved = targetSlide?.endMs ?? nextSlideAfterTarget?.startMs ?? null;
      return typeof resolved === "number" && Number.isFinite(resolved) && resolved >= 0
        ? Math.round(resolved)
        : null;
    },
    []
  );

  const loadHymnSelection = useCallback(
    (
      hymn: HymnEntry,
      options?: {
        trackMode?: AudioTrackMode;
        variantIndex?: number;
        stopAtMs?: number | null;
        stopAtSlideIndex?: number | null;
        stopFadeEnabled?: boolean;
        stopFadeDurationMs?: number | null;
        autoPlay?: boolean;
        playlistContext?: ActivePlaylistContext | null;
        projectOnLoad?: boolean;
      }
    ) => {
      const nextTrackMode = options?.trackMode ?? trackMode;
      const nextVariant = options?.variantIndex ?? -1;
      const shouldAutoPlay = Boolean(options?.autoPlay);
      const isSameSource =
        selectedHymn?.number === hymn.number &&
        trackMode === nextTrackMode &&
        selectedVariantIndex === nextVariant;

      const targetVariants = hymn.audio.variants ?? [];
      const targetSource =
        nextVariant >= 0 && nextVariant < targetVariants.length
          ? targetVariants[nextVariant]
          : hymn.audio;
      const targetEffectiveMode: AudioTrackMode =
        nextTrackMode === "sung"
          ? targetSource.sung
            ? "sung"
            : "instrumental"
          : targetSource.instrumental
            ? "instrumental"
            : "sung";
      const targetHasTrack = Boolean(
        targetEffectiveMode === "sung"
          ? targetSource.sung
          : targetSource.instrumental
      );
      const targetFolderValid = isFolderValidForTrack(targetEffectiveMode);
      const targetFolderConfigured =
        isFolderConfiguredForTrack(targetEffectiveMode);

      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
      cancelStopFade();

      const rawStopAtMs = options?.stopAtMs ?? null;
      const resolvedStopAtMs =
        rawStopAtMs !== null && Number.isFinite(rawStopAtMs) && rawStopAtMs >= 0
          ? Math.round(rawStopAtMs)
          : resolveLegacySlideStopMs(hymn, options?.stopAtSlideIndex ?? null);

      pendingSeekMsRef.current = null;
      scheduledStopTriggeredRef.current = false;
      setStopAtMs(resolvedStopAtMs);
      setStopFadeEnabled(options?.stopFadeEnabled ?? true);
      setStopFadeDurationMs(options?.stopFadeDurationMs ?? 2000);
      setCurrentMs(0);
      setAudioError(null);
      setActiveSlideIndex(0);
      activeSlideIndexRef.current = 0;
      if (!options?.playlistContext) {
        playedPlaylistItemIdsRef.current.clear();
      }
      setActivePlaylistContext(options?.playlistContext ?? null);

      if (options?.projectOnLoad) {
        const payload = buildProjectedSlidePayload(
          hymn,
          0,
          hymnalConfig,
          canUseSlideImages,
          mediaRevision
        );
        if (payload) {
          onProjectHymnSlide(payload, {
            openIfClosed: hymnalConfig.autoOpenProjectorOnPlay,
            preserveBlank: false,
          });
        }
      }

      if (shouldAutoPlay && targetHasTrack && !targetFolderValid) {
        resumePlaybackOnLoadRef.current = false;
        setIsPlaying(false);
        setAudioError(
          targetFolderConfigured
            ? `La carpeta de audios ${targetEffectiveMode === "sung" ? "cantados" : "instrumentales"} no existe o fue movida.`
            : `Configura la carpeta de audios ${targetEffectiveMode === "sung" ? "cantados" : "instrumentales"} para reproducir la pista.`
        );
        if (!isSameSource) {
          setAudioDurationMs(null);
          setTrackMode(nextTrackMode);
          setSelectedVariantIndex(nextVariant);
          setSelectedHymnNumber(hymn.number);
        }
        return;
      }

      if (isSameSource) {
        resumePlaybackOnLoadRef.current = false;
        if (shouldAutoPlay && audio && audioUrl) {
          audio
            .play()
            .then(() => setIsPlaying(true))
            .catch((err) => {
              setIsPlaying(false);
              setAudioError(
                `No se pudo reproducir la pista de audio: ${String(err)}`
              );
            });
        } else {
          setIsPlaying(false);
        }
        return;
      }

      resumePlaybackOnLoadRef.current = shouldAutoPlay;
      setIsPlaying(false);
      setAudioDurationMs(null);
      setTrackMode(nextTrackMode);
      setSelectedVariantIndex(nextVariant);
      setSelectedHymnNumber(hymn.number);
    },
    [
      trackMode,
      selectedHymn?.number,
      selectedVariantIndex,
      onProjectHymnSlide,
      hymnalConfig,
      canUseSlideImages,
      mediaRevision,
      audioUrl,
      isFolderValidForTrack,
      isFolderConfiguredForTrack,
      cancelStopFade,
      resolveLegacySlideStopMs,
    ]
  );

  const handleSelectHymn = useCallback(
    (hymn: HymnEntry) => {
      loadHymnSelection(hymn, {
        playlistContext: null,
        variantIndex: -1,
        stopAtMs: null,
        stopAtSlideIndex: null,
        stopFadeEnabled: true,
        stopFadeDurationMs: 2000,
        autoPlay: false,
      });
    },
    [loadHymnSelection]
  );

  const handleSelectFavorite = useCallback(
    (favorite: FavoriteHymnItem, hymn: HymnEntry) => {
      loadHymnSelection(hymn, {
        trackMode: favorite.trackMode,
        variantIndex: favorite.variantIndex ?? -1,
        stopAtMs: favorite.stopAtMs ?? null,
        stopAtSlideIndex: favorite.stopAtSlideIndex ?? null,
        stopFadeEnabled: favorite.stopFadeEnabled ?? true,
        stopFadeDurationMs: favorite.stopFadeDurationMs ?? 2000,
        playlistContext: null,
        autoPlay: false,
      });
    },
    [loadHymnSelection]
  );

  const handleSelectPlaylistItem = useCallback(
    (
      playlist: HymnPlaylist,
      itemIndex: number,
      autoPlay: boolean,
      selectOptions?: { resetPlayed?: boolean }
    ) => {
      const item = playlist.items[itemIndex];
      if (!item) return;
      const hymn = hymnsByNumber.get(item.hymnNumber);
      if (!hymn) return;
      if (
        selectOptions?.resetPlayed ||
        activePlaylistContext?.playlistId !== playlist.id
      ) {
        playedPlaylistItemIdsRef.current = new Set([item.id]);
      } else {
        playedPlaylistItemIdsRef.current.add(item.id);
      }
      const shouldProject =
        autoPlay && (projectorEnabled || hymnalConfig.autoOpenProjectorOnPlay);
      loadHymnSelection(hymn, {
        trackMode: item.trackMode,
        variantIndex: item.variantIndex ?? -1,
        stopAtMs: item.stopAtMs ?? null,
        stopAtSlideIndex: item.stopAtSlideIndex ?? null,
        stopFadeEnabled: item.stopFadeEnabled ?? true,
        stopFadeDurationMs: item.stopFadeDurationMs ?? 2000,
        autoPlay,
        playlistContext: { playlistId: playlist.id, itemIndex },
        projectOnLoad: shouldProject,
      });
    },
    [
      activePlaylistContext?.playlistId,
      hymnsByNumber,
      projectorEnabled,
      hymnalConfig.autoOpenProjectorOnPlay,
      loadHymnSelection,
    ]
  );

  const handlePlayPlaylist = useCallback(
    (playlist: HymnPlaylist) => {
      const validIndices = playlist.items
        .map((item, idx) => (hymnsByNumber.has(item.hymnNumber) ? idx : -1))
        .filter((idx) => idx >= 0);
      if (validIndices.length === 0) return;
      const startIndex = playlist.shuffle
        ? validIndices[Math.floor(Math.random() * validIndices.length)]
        : validIndices[0];
      handleSelectPlaylistItem(playlist, startIndex, true, {
        resetPlayed: true,
      });
    },
    [hymnsByNumber, handleSelectPlaylistItem]
  );

  const seekAudioToMs = useCallback(
    (targetMs: number) => {
      const clampedMs = Math.max(0, Math.round(targetMs));
      if (stopAtMs === null || clampedMs < stopAtMs) {
        scheduledStopTriggeredRef.current = false;
      }
      cancelStopFade();
      setCurrentMs(clampedMs);
      const audio = audioRef.current;
      if (!audio) return;

      if (audio.readyState >= 1) {
        const maxSec = Number.isFinite(audio.duration)
          ? audio.duration
          : Infinity;
        audio.currentTime = Math.min(clampedMs / 1000, maxSec);
        pendingSeekMsRef.current = null;
      } else {
        pendingSeekMsRef.current = clampedMs;
      }
    },
    [cancelStopFade, stopAtMs]
  );

  const handleSelectSlide = useCallback(
    (index: number, options?: { fromProjectClick?: boolean }) => {
      if (!selectedHymn) return;
      const clampedIndex = Math.max(
        0,
        Math.min(index, selectedHymn.slides.length - 1)
      );
      setActiveSlideIndex(clampedIndex);
      activeSlideIndexRef.current = clampedIndex;

      const slide = selectedHymn.slides[clampedIndex];
      if (slide && slide.startMs !== null && isSyncedTiming) {
        seekAudioToMs(slide.startMs);
      }

      if (
        projectorEnabled &&
        (options?.fromProjectClick || isCurrentHymnProjected)
      ) {
        const payload = buildProjectedSlidePayload(
          selectedHymn,
          clampedIndex,
          hymnalConfig,
          canUseSlideImages,
          mediaRevision
        );
        if (payload) {
          onProjectHymnSlide(payload, { preserveBlank: false });
        }
      }
    },
    [
      selectedHymn,
      isSyncedTiming,
      seekAudioToMs,
      projectorEnabled,
      isCurrentHymnProjected,
      hymnalConfig,
      canUseSlideImages,
      mediaRevision,
      onProjectHymnSlide,
    ]
  );

  const handleNavigateSlide = useCallback(
    (delta: number) => {
      if (!selectedHymn) return;
      const nextIndex = Math.max(
        0,
        Math.min(activeSlideIndex + delta, selectedHymn.slides.length - 1)
      );
      if (nextIndex === activeSlideIndex) return;
      handleSelectSlide(nextIndex);
    },
    [selectedHymn, activeSlideIndex, handleSelectSlide]
  );

  const handleProjectCurrentSlide = useCallback(() => {
    if (!selectedHymn) return;
    const payload = buildProjectedSlidePayload(
      selectedHymn,
      activeSlideIndex,
      hymnalConfig,
      canUseSlideImages,
      mediaRevision
    );
    if (payload) {
      onProjectHymnSlide(payload, { openIfClosed: true, preserveBlank: false });
    }
  }, [
    selectedHymn,
    activeSlideIndex,
    hymnalConfig,
    canUseSlideImages,
    mediaRevision,
    onProjectHymnSlide,
  ]);

  const handleTogglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    setAudioError(null);

    if (!audio.paused) {
      cancelStopFade();
      audio.pause();
      audio.volume = volumeRef.current;
      audio.muted = isMutedRef.current;
      setIsPlaying(false);
      return;
    }

    if (hymnalConfig.autoOpenProjectorOnPlay && selectedHymn) {
      const payload = buildProjectedSlidePayload(
        selectedHymn,
        activeSlideIndex,
        hymnalConfig,
        canUseSlideImages,
        mediaRevision
      );
      if (payload) {
        onProjectHymnSlide(payload, {
          openIfClosed: true,
          preserveBlank: false,
        });
      }
    }

    try {
      await audio.play();
      setIsPlaying(true);
    } catch (err) {
      setIsPlaying(false);
      setAudioError(`No se pudo reproducir la pista de audio: ${String(err)}`);
    }
  }, [
    audioUrl,
    cancelStopFade,
    hymnalConfig,
    canUseSlideImages,
    mediaRevision,
    selectedHymn,
    activeSlideIndex,
    onProjectHymnSlide,
  ]);

  const handleStopAudio = useCallback(() => {
    cancelStopFade();
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.volume = volumeRef.current;
      audio.muted = isMutedRef.current;
    }
    pendingSeekMsRef.current = null;
    resumePlaybackOnLoadRef.current = false;
    scheduledStopTriggeredRef.current = false;
    setIsPlaying(false);
    setCurrentMs(0);

    if (selectedHymn && isSyncedTiming) {
      setActiveSlideIndex(0);
      activeSlideIndexRef.current = 0;
      syncProjectorIfCurrentLive(selectedHymn, 0, true);
    }
  }, [cancelStopFade, selectedHymn, isSyncedTiming, syncProjectorIfCurrentLive]);

  useEffect(() => {
    if (stopSignal === lastStopSignalRef.current) return;
    lastStopSignalRef.current = stopSignal;
    playedPlaylistItemIdsRef.current.clear();
    setActivePlaylistContext(null);
    handleStopAudio();
  }, [stopSignal, handleStopAudio]);

  useEffect(() => {
    if (!onActiveHymnStateChange) return;
    if (!selectedHymn) {
      onActiveHymnStateChange(null);
      return;
    }
    onActiveHymnStateChange({
      number: selectedHymn.number,
      padded_number: selectedHymn.paddedNumber,
      title: selectedHymn.title,
      bible_reference: selectedHymn.bibleReference,
      active_slide_index: activeSlideIndex,
      is_playing: isPlaying,
      is_live: isHymnLive,
      slides: selectedHymn.slides.map((slide) => ({
        index: slide.index,
        kind: slide.kind,
        label: slide.label,
        lines: slide.lines,
        text: slide.text,
      })),
    });
  }, [
    onActiveHymnStateChange,
    selectedHymn,
    activeSlideIndex,
    isPlaying,
    isHymnLive,
  ]);

  useEffect(() => {
    if (!remoteCommand || !manifest) return;
    if (lastRemoteRequestIdRef.current === remoteCommand.requestId) return;
    lastRemoteRequestIdRef.current = remoteCommand.requestId;

    if (remoteCommand.action === "select_hymn") {
      const hymn = hymnsByNumber.get(remoteCommand.hymn_number);
      if (!hymn) return;
      loadHymnSelection(hymn, {
        playlistContext: null,
        variantIndex: -1,
        stopAtMs: null,
        stopAtSlideIndex: null,
        stopFadeEnabled: true,
        stopFadeDurationMs: 2000,
        autoPlay: Boolean(remoteCommand.auto_play),
        projectOnLoad: projectorEnabled,
      });
    } else if (remoteCommand.action === "select_slide") {
      handleSelectSlide(remoteCommand.slide_index, { fromProjectClick: true });
    } else if (remoteCommand.action === "playback") {
      if (remoteCommand.playback_action === "toggle_play") {
        void handleTogglePlayPause();
      } else if (remoteCommand.playback_action === "stop") {
        handleStopAudio();
      }
    }
  }, [
    remoteCommand,
    manifest,
    hymnsByNumber,
    loadHymnSelection,
    projectorEnabled,
    handleSelectSlide,
    handleTogglePlayPause,
    handleStopAudio,
  ]);

  const handleAudioEnded = useCallback(
    (fromScheduledStop = false) => {
      if (activePlaylistContext) {
        const playlist = playlists.find(
          (pl) => pl.id === activePlaylistContext.playlistId
        );
        if (playlist && playlist.autoPlayNext && playlist.items.length > 0) {
          if (playlist.shuffle) {
            const currentItem =
              playlist.items[activePlaylistContext.itemIndex];
            if (currentItem) {
              playedPlaylistItemIdsRef.current.add(currentItem.id);
            }

            const unplayedIndices: number[] = [];
            for (let idx = 0; idx < playlist.items.length; idx += 1) {
              const candidate = playlist.items[idx];
              if (
                hymnsByNumber.has(candidate.hymnNumber) &&
                !playedPlaylistItemIdsRef.current.has(candidate.id)
              ) {
                unplayedIndices.push(idx);
              }
            }

            if (unplayedIndices.length > 0) {
              const nextIndex =
                unplayedIndices[
                  Math.floor(Math.random() * unplayedIndices.length)
                ];
              handleSelectPlaylistItem(playlist, nextIndex, true);
              return;
            }

            if (playlist.loop) {
              const validIndices = playlist.items
                .map((item, idx) =>
                  hymnsByNumber.has(item.hymnNumber) ? idx : -1
                )
                .filter((idx) => idx >= 0);
              const candidateIndices =
                validIndices.length > 1
                  ? validIndices.filter(
                      (idx) => idx !== activePlaylistContext.itemIndex
                    )
                  : validIndices;
              if (candidateIndices.length > 0) {
                const nextIndex =
                  candidateIndices[
                    Math.floor(Math.random() * candidateIndices.length)
                  ];
                handleSelectPlaylistItem(playlist, nextIndex, true, {
                  resetPlayed: true,
                });
                return;
              }
            }
          } else {
            const nextIndex = activePlaylistContext.itemIndex + 1;
            if (nextIndex < playlist.items.length) {
              handleSelectPlaylistItem(playlist, nextIndex, true);
              return;
            }
            if (playlist.loop) {
              handleSelectPlaylistItem(playlist, 0, true);
              return;
            }
          }
        }
      }

      setIsPlaying(false);
      if (!fromScheduledStop && totalDurationMs !== null) {
        setCurrentMs(totalDurationMs);
      }
      if (hymnalConfig.closeProjectorOnHymnEnd) {
        if (projectorEnabled && onToggleProjectorEnabled) {
          onToggleProjectorEnabled();
        } else {
          closeProjectorWindow().catch(() => {});
        }
      }
    },
    [
      activePlaylistContext,
      playlists,
      hymnsByNumber,
      handleSelectPlaylistItem,
      totalDurationMs,
      hymnalConfig.closeProjectorOnHymnEnd,
      projectorEnabled,
      onToggleProjectorEnabled,
    ]
  );

  const startScheduledStopFade = useCallback(
    (triggerMs: number) => {
      const audio = audioRef.current;
      if (!audio) {
        handleStopAudio();
        return;
      }
      if (isStopFadeActiveRef.current) return;

      if (!stopFadeEnabled || stopFadeDurationMs <= 0) {
        cancelStopFade();
        audio.pause();
        audio.currentTime = 0;
        pendingSeekMsRef.current = null;
        resumePlaybackOnLoadRef.current = false;
        scheduledStopTriggeredRef.current = true;
        setCurrentMs(Math.max(0, Math.round(triggerMs)));
        setIsPlaying(false);
        handleAudioEnded(true);
        return;
      }

      const startVolume = audio.muted ? 0 : Math.max(0, Math.min(1, audio.volume));
      const fadeDuration = Math.max(100, Math.round(stopFadeDurationMs));
      const startedAt = performance.now();
      isStopFadeActiveRef.current = true;

      const step = (now: number) => {
        const currentAudio = audioRef.current;
        if (!currentAudio) {
          isStopFadeActiveRef.current = false;
          stopFadeRafRef.current = null;
          return;
        }
        const progress = Math.min(1, (now - startedAt) / fadeDuration);
        const nextVolume = startVolume * (1 - progress);
        currentAudio.volume = Math.max(0, Math.min(1, nextVolume));
        if (currentAudio.paused) {
          stopFadeRafRef.current = null;
          isStopFadeActiveRef.current = false;
          currentAudio.volume = volumeRef.current;
          currentAudio.muted = isMutedRef.current;
          return;
        }
        if (progress < 1) {
          stopFadeRafRef.current = window.requestAnimationFrame(step);
          return;
        }
        stopFadeRafRef.current = null;
        isStopFadeActiveRef.current = false;
        currentAudio.pause();
        currentAudio.currentTime = 0;
        currentAudio.volume = volumeRef.current;
        currentAudio.muted = isMutedRef.current;
        pendingSeekMsRef.current = null;
        resumePlaybackOnLoadRef.current = false;
        scheduledStopTriggeredRef.current = true;
        setCurrentMs(Math.max(0, Math.round(triggerMs)));
        setIsPlaying(false);
        handleAudioEnded(true);
      };

      stopFadeRafRef.current = window.requestAnimationFrame(step);
    },
    [cancelStopFade, handleAudioEnded, handleStopAudio, stopFadeDurationMs, stopFadeEnabled]
  );

  useEffect(() => {
    if (!selectedHymn || !isPlaying) return;

    let rafId = 0;
    let lastClockUpdate = 0;

    const tick = (now: number) => {
      const audio = audioRef.current;
      if (audio && !audio.paused) {
        const ms = Math.round(audio.currentTime * 1000);
        let triggeredStop = false;

        if (stopAtMs !== null && !scheduledStopTriggeredRef.current) {
          if (ms >= stopAtMs) {
            scheduledStopTriggeredRef.current = true;
            triggeredStop = true;
            setCurrentMs(stopAtMs);
            startScheduledStopFade(stopAtMs);
          }
        }

        if (!triggeredStop && !isStopFadeActiveRef.current) {
          if (isSyncedTiming) {
            const nextIdx = findActiveSlideIndex(selectedHymn.slides, ms);
            if (activeSlideIndexRef.current !== nextIdx) {
              activeSlideIndexRef.current = nextIdx;
              setActiveSlideIndex(nextIdx);
              syncProjectorIfCurrentLive(selectedHymn, nextIdx, true);
            }
          }
          if (now - lastClockUpdate >= 50) {
            lastClockUpdate = now;
            setCurrentMs(ms);
          }
        } else if (isStopFadeActiveRef.current && now - lastClockUpdate >= 50) {
          lastClockUpdate = now;
          setCurrentMs(ms);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    selectedHymn,
    stopAtMs,
    isSyncedTiming,
    syncProjectorIfCurrentLive,
    startScheduledStopFade,
  ]);

  const handleSwitchTrackMode = useCallback(
    (nextMode: AudioTrackMode) => {
      if (nextMode === trackMode) return;
      const audio = audioRef.current;
      const wasPlaying = Boolean(audio && !audio.paused);
      const currentSecMs = audio
        ? Math.round(audio.currentTime * 1000)
        : currentMs;
      cancelStopFade();
      if (audio) {
        audio.pause();
      }

      let nextEffectiveMode = nextMode;
      if (selectedHymn) {
        const variants = selectedHymn.audio.variants ?? [];
        const source =
          selectedVariantIndex >= 0 && selectedVariantIndex < variants.length
            ? variants[selectedVariantIndex]
            : selectedHymn.audio;
        nextEffectiveMode =
          nextMode === "sung"
            ? source.sung
              ? "sung"
              : "instrumental"
            : source.instrumental
              ? "instrumental"
              : "sung";
      }

      const nextFolderValid = isFolderValidForTrack(nextEffectiveMode);
      const nextFolderConfigured =
        isFolderConfiguredForTrack(nextEffectiveMode);

      if (nextFolderValid) {
        pendingSeekMsRef.current = currentSecMs;
        resumePlaybackOnLoadRef.current = wasPlaying;
        setAudioError(null);
      } else {
        pendingSeekMsRef.current = null;
        resumePlaybackOnLoadRef.current = false;
        setIsPlaying(false);
        setAudioError(
          wasPlaying
            ? nextFolderConfigured
              ? `La carpeta de audios ${nextEffectiveMode === "sung" ? "cantados" : "instrumentales"} no existe o fue movida.`
              : `Configura la carpeta de audios ${nextEffectiveMode === "sung" ? "cantados" : "instrumentales"} para reproducir la pista.`
            : null
        );
      }

      setAudioDurationMs(null);
      setTrackMode(nextMode);
    },
    [
      trackMode,
      currentMs,
      selectedHymn,
      selectedVariantIndex,
      isFolderValidForTrack,
      isFolderConfiguredForTrack,
      cancelStopFade,
    ]
  );

  const handleChangeVariant = useCallback((nextIndex: number) => {
    cancelStopFade();
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    pendingSeekMsRef.current = null;
    resumePlaybackOnLoadRef.current = false;
    scheduledStopTriggeredRef.current = false;
    setIsPlaying(false);
    setCurrentMs(0);
    setAudioDurationMs(null);
    setAudioError(null);
    setSelectedVariantIndex(nextIndex);
  }, [cancelStopFade]);

  const handleChangeScheduledStop = useCallback((nextTarget: ScheduledStopTarget | null) => {
    cancelStopFade();
    scheduledStopTriggeredRef.current = false;
    setStopAtMs(nextTarget?.timeMs ?? null);
    setStopFadeEnabled(nextTarget?.fadeEnabled ?? true);
    setStopFadeDurationMs(nextTarget?.fadeDurationMs ?? 2000);
    setIsStopModalOpen(false);
  }, [cancelStopFade]);

  const handleScrub = useCallback(
    (nextMs: number) => {
      if (!selectedHymn) return;
      seekAudioToMs(nextMs);
      if (isSyncedTiming) {
        const nextIdx = findActiveSlideIndex(selectedHymn.slides, nextMs);
        if (nextIdx !== activeSlideIndex) {
          setActiveSlideIndex(nextIdx);
          activeSlideIndexRef.current = nextIdx;
          syncProjectorIfCurrentLive(selectedHymn, nextIdx, true);
        }
      }
    },
    [
      selectedHymn,
      seekAudioToMs,
      isSyncedTiming,
      activeSlideIndex,
      syncProjectorIfCurrentLive,
    ]
  );

  const handleSaveFavorite = useCallback(
    (
      hymn: HymnEntry,
      mode: AudioTrackMode,
      variantIndex: number,
      savedStopTarget: ScheduledStopTarget | null
    ) => {
      setFavorites((prev) => {
        const existingIdx = prev.findIndex(
          (item) => item.hymnNumber === hymn.number
        );
        const nextItem: FavoriteHymnItem = {
          hymnNumber: hymn.number,
          trackMode: mode,
          variantIndex,
          stopAtSlideIndex: null,
          stopAtMs: savedStopTarget?.timeMs ?? null,
          stopFadeEnabled: savedStopTarget?.fadeEnabled ?? false,
          stopFadeDurationMs: savedStopTarget?.fadeDurationMs ?? null,
          addedAt:
            existingIdx >= 0
              ? prev[existingIdx].addedAt
              : new Date().toISOString(),
        };
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = nextItem;
          return copy;
        }
        return [nextItem, ...prev];
      });
      setFavoriteModalHymn(null);
    },
    []
  );

  const handleRemoveFavorite = useCallback((hymnNumber: number) => {
    setFavorites((prev) =>
      prev.filter((item) => item.hymnNumber !== hymnNumber)
    );
    setFavoriteModalHymn(null);
  }, []);

  const handleCreatePlaylist = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const created: HymnPlaylist = {
      id: createClientId("pl"),
      name: trimmed,
      autoPlayNext: true,
      loop: false,
      shuffle: false,
      items: [],
      createdAt: new Date().toISOString(),
    };
    setPlaylists((prev) => [created, ...prev]);
    setNewPlaylistName("");
    setOpenedPlaylistId(created.id);
    return created.id;
  }, []);

  const handleAddHymnToPlaylist = useCallback(
    (
      playlistId: string,
      hymn: HymnEntry,
      mode: AudioTrackMode,
      variantIndex: number,
      savedStopTarget: ScheduledStopTarget | null
    ) => {
      const newItem: PlaylistHymnItem = {
        id: createClientId("plitem"),
        hymnNumber: hymn.number,
        trackMode: mode,
        variantIndex,
        stopAtSlideIndex: null,
        stopAtMs: savedStopTarget?.timeMs ?? null,
        stopFadeEnabled: savedStopTarget?.fadeEnabled ?? false,
        stopFadeDurationMs: savedStopTarget?.fadeDurationMs ?? null,
      };
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId ? { ...pl, items: [...pl.items, newItem] } : pl
        )
      );
      setPlaylistModalHymn(null);
    },
    []
  );

  const handleCreatePlaylistAndAddHymn = useCallback(
    (
      playlistName: string,
      hymn: HymnEntry,
      mode: AudioTrackMode,
      variantIndex: number,
      savedStopTarget: ScheduledStopTarget | null
    ) => {
      const trimmed = playlistName.trim();
      if (!trimmed) return;
      const newItem: PlaylistHymnItem = {
        id: createClientId("plitem"),
        hymnNumber: hymn.number,
        trackMode: mode,
        variantIndex,
        stopAtSlideIndex: null,
        stopAtMs: savedStopTarget?.timeMs ?? null,
        stopFadeEnabled: savedStopTarget?.fadeEnabled ?? false,
        stopFadeDurationMs: savedStopTarget?.fadeDurationMs ?? null,
      };
      const created: HymnPlaylist = {
        id: createClientId("pl"),
        name: trimmed,
        autoPlayNext: true,
        loop: false,
        shuffle: false,
        items: [newItem],
        createdAt: new Date().toISOString(),
      };
      setPlaylists((prev) => [created, ...prev]);
      setOpenedPlaylistId(created.id);
      setPlaylistModalHymn(null);
    },
    []
  );

  const handleUpdatePlaylistSettings = useCallback(
    (
      playlistId: string,
      patch: Partial<
        Pick<HymnPlaylist, "name" | "autoPlayNext" | "loop" | "shuffle">
      >
    ) => {
      setPlaylists((prev) =>
        prev.map((pl) => (pl.id === playlistId ? { ...pl, ...patch } : pl))
      );
    },
    []
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
      if (openedPlaylistId === playlistId) {
        setOpenedPlaylistId(null);
      }
      if (activePlaylistContext?.playlistId === playlistId) {
        setActivePlaylistContext(null);
      }
    },
    [openedPlaylistId, activePlaylistContext]
  );

  const handleMovePlaylistItem = useCallback(
    (playlistId: string, fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) return;
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= pl.items.length ||
            toIndex >= pl.items.length
          ) {
            return pl;
          }
          const nextItems = [...pl.items];
          const [moved] = nextItems.splice(fromIndex, 1);
          nextItems.splice(toIndex, 0, moved);
          return { ...pl, items: nextItems };
        })
      );

      setActivePlaylistContext((prev) => {
        if (!prev || prev.playlistId !== playlistId) return prev;
        if (prev.itemIndex === fromIndex) {
          return { ...prev, itemIndex: toIndex };
        }
        if (fromIndex < prev.itemIndex && toIndex >= prev.itemIndex) {
          return { ...prev, itemIndex: prev.itemIndex - 1 };
        }
        if (fromIndex > prev.itemIndex && toIndex <= prev.itemIndex) {
          return { ...prev, itemIndex: prev.itemIndex + 1 };
        }
        return prev;
      });
    },
    []
  );

  const handleRemovePlaylistItem = useCallback(
    (playlistId: string, itemIndex: number) => {
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId
            ? { ...pl, items: pl.items.filter((_, idx) => idx !== itemIndex) }
            : pl
        )
      );
      setActivePlaylistContext((prev) => {
        if (!prev || prev.playlistId !== playlistId) return prev;
        if (prev.itemIndex === itemIndex) return null;
        if (prev.itemIndex > itemIndex) {
          return { ...prev, itemIndex: prev.itemIndex - 1 };
        }
        return prev;
      });
    },
    []
  );

  const handleTogglePlaylistItemMode = useCallback(
    (playlistId: string, itemIndex: number) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const nextItems = pl.items.map((item, idx) => {
            if (idx !== itemIndex) return item;
            const hymn = hymnsByNumber.get(item.hymnNumber);
            const nextMode: AudioTrackMode =
              item.trackMode === "sung" ? "instrumental" : "sung";
            if (
              (nextMode === "sung" && !hymn?.audio.sung) ||
              (nextMode === "instrumental" && !hymn?.audio.instrumental)
            ) {
              return item;
            }
            return { ...item, trackMode: nextMode };
          });
          return { ...pl, items: nextItems };
        })
      );
    },
    [hymnsByNumber]
  );

  useEffect(() => {
    if (
      !isActive ||
      shortcutsDisabled ||
      favoriteModalHymn ||
      playlistModalHymn ||
      isStopModalOpen
    ) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (isEditableTarget(event.target)) return;

      if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        handleNavigateSlide(-1);
        return;
      }

      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        handleNavigateSlide(1);
        return;
      }

      if (
        event.key === " " &&
        !(event.target instanceof HTMLButtonElement) &&
        audioUrl
      ) {
        event.preventDefault();
        void handleTogglePlayPause();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isActive,
    shortcutsDisabled,
    favoriteModalHymn,
    playlistModalHymn,
    isStopModalOpen,
    handleNavigateSlide,
    handleTogglePlayPause,
    audioUrl,
  ]);

  if (loadingManifest) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Cargando catálogo del himnario...
      </div>
    );
  }

  if (manifestError || !manifest || hymns.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400">
          <AlertTriangle className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          No se pudo cargar el himnario
        </h1>
        <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
          {manifestError ||
            "No hay datos disponibles en el manifiesto del himnario."}
        </p>
      </div>
    );
  }

  const sliderMaxMs = totalDurationMs ?? 0;
  const clampedSliderMs = Math.min(currentMs, sliderMaxMs);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
      <audio
        ref={audioRef}
        src={audioUrl ?? undefined}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setAudioDurationMs(Math.round(el.duration * 1000));
          }
          if (pendingSeekMsRef.current !== null) {
            const targetSec = pendingSeekMsRef.current / 1000;
            const maxSec = Number.isFinite(el.duration) ? el.duration : Infinity;
            el.currentTime = Math.min(targetSec, maxSec);
            setCurrentMs(Math.round(el.currentTime * 1000));
            pendingSeekMsRef.current = null;
          }
          if (resumePlaybackOnLoadRef.current) {
            resumePlaybackOnLoadRef.current = false;
            el.play()
              .then(() => setIsPlaying(true))
              .catch(() => setIsPlaying(false));
          }
        }}
        onEnded={() => handleAudioEnded(false)}
        onError={() => {
          if (!audioUrl) return;
          setIsPlaying(false);
          setAudioError(
            "No se pudo cargar el archivo de audio desde la carpeta configurada."
          );
        }}
      />

      <section className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {onOpenHymnalSettings && (
            <button
              type="button"
              onClick={onOpenHymnalSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Configurar medios
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {audioFolders?.slides_valid && onToggleUseSlideImages && (
            <div
              role="group"
              aria-label="Modo de visualización de diapositivas"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950"
            >
              <button
                type="button"
                onClick={() => onToggleUseSlideImages(false)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  !hymnalConfig.useSlideImages
                    ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Texto
              </button>
              <button
                type="button"
                onClick={() => onToggleUseSlideImages(true)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  hymnalConfig.useSlideImages
                    ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Imágenes
              </button>
            </div>
          )}
          <button
            type="button"
            disabled={!selectedHymn || !activeSlide}
            onClick={handleProjectCurrentSlide}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-40 ${
              isCurrentHymnProjected
                ? "bg-primary-600 ring-2 ring-primary-500/40 hover:bg-primary-700 dark:bg-primary-500 dark:ring-primary-400/40 dark:hover:bg-primary-400"
                : "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
            }`}
          >
            {isCurrentHymnProjected ? (
              <span
                className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_6px_rgba(110,231,183,0.85)]"
                aria-hidden="true"
              />
            ) : (
              <MonitorUp className="h-3.5 w-3.5" />
            )}
            {isCurrentHymnProjected
              ? "Proyectando en vivo"
              : "Proyectar diapositiva"}
          </button>
        </div>
      </section>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {isSidebarOpen ? (
          <aside className="flex w-84 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:w-96">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
              <div className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setSidebarTab("all")}
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  sidebarTab === "all"
                    ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                <Music className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Himnos</span>
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab("favorites")}
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  sidebarTab === "favorites"
                    ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                <Star className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Favoritos</span>
                {favorites.length > 0 && (
                  <span
                    className={`rounded-md px-1 text-[10px] tabular-nums ${
                      sidebarTab === "favorites"
                        ? "bg-white/20 text-white"
                        : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {favorites.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab("playlists")}
                title="Listas de reproducción"
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  sidebarTab === "playlists"
                    ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                <ListMusic className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Listas de reproducción</span>
              </button>
              </div>
              <button
                type="button"
                onClick={() => setIsSidebarOpen(false)}
                aria-label="Esconder barra lateral"
                title="Esconder barra lateral"
                className="shrink-0 rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>

          {sidebarTab === "all" && (
            <>
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <div className="mb-1.5 flex items-center gap-2">
                  <label
                    htmlFor="hymn-number-input"
                    className="w-20 shrink-0 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Número
                  </label>
                  <label
                    htmlFor="hymn-search-input"
                    className="flex-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Título o letra
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex w-20 shrink-0 items-center">
                    <Hash className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      id="hymn-number-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={4}
                      value={numberQuery}
                      onChange={(e) =>
                        setNumberQuery(e.target.value.replace(/\D/g, ""))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const targetNum = Number(numberQuery.trim());
                          if (targetNum > 0) {
                            const found = hymnsByNumber.get(targetNum);
                            if (found) {
                              e.preventDefault();
                              handleSelectHymn(found);
                            }
                          }
                        }
                      }}
                      aria-label="Número de himno"
                      title="Número de himno"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      placeholder=""
                      className={`w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-7 text-sm tabular-nums text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900 ${
                        numberQuery ? "pr-6" : "pr-2.5"
                      }`}
                    />
                    {numberQuery && (
                      <button
                        type="button"
                        onClick={() => setNumberQuery("")}
                        aria-label="Limpiar número"
                        className="absolute right-1.5 rounded-md p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  <div className="relative flex min-w-0 flex-1 items-center">
                    <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
                    <input
                      id="hymn-search-input"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      aria-label="Buscar por título o letra"
                      title="Buscar por título o letra"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      placeholder=""
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-8 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-2 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {numberQuery.trim() || searchQuery.trim()
                    ? `${searchResults.length} de ${hymns.length} himnos`
                    : `${hymns.length} himnos disponibles`}
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5">
                {searchResults.length === 0 ? (
                  <p className="px-3 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No se encontraron himnos con esa búsqueda.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {searchResults.map((match) => {
                      const { hymn } = match;
                      const isSelected = selectedHymn?.number === hymn.number;
                      const isProjected =
                        isHymnLive &&
                        projectedHymnSlide?.hymn_number === hymn.number;
                      const hasVariants =
                        (hymn.audio.variants?.length ?? 0) > 0;
                      const favEntry = favoritesByNumber.get(hymn.number);
                      const durationLabel = formatHymnDurationMs(
                        hymn.audio.sung?.durationMs ??
                          hymn.audio.instrumental?.durationMs
                      );
                      const hasTitleHighlights =
                        match.matchedBy === "title" &&
                        match.matchedTokens.length > 0;

                      return (
                        <button
                          key={hymn.number}
                          type="button"
                          onClick={() => handleSelectHymn(hymn)}
                          style={{
                            contentVisibility: "auto",
                            containIntrinsicSize: "64px",
                          }}
                          className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                            isSelected
                              ? "border-l-4 border-primary-600 bg-primary-50 text-slate-900 dark:border-primary-400 dark:bg-primary-950/60 dark:text-white"
                              : "border-l-4 border-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
                          }`}
                        >
                          <span
                            className={`mt-0.5 inline-flex w-11 shrink-0 items-center justify-center rounded-lg px-1.5 py-1 text-xs font-bold tabular-nums ${
                              isSelected
                                ? "bg-primary-600 text-white dark:bg-primary-500"
                                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {hymn.paddedNumber}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">
                              {hasTitleHighlights
                                ? renderHighlightedSegments(
                                    hymn.title,
                                    match.matchedTokens
                                  )
                                : hymn.title}
                            </p>
                            {match.matchedBy === "lyrics" &&
                              match.snippetText && (
                                <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-600 dark:text-slate-300">
                                  {match.snippetLabel && (
                                    <span className="font-semibold text-primary-700 dark:text-primary-300">
                                      {match.snippetLabel}:{" "}
                                    </span>
                                  )}
                                  {renderHighlightedSegments(
                                    match.snippetText,
                                    match.matchedTokens
                                  )}
                                </p>
                              )}
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="tabular-nums">
                                {durationLabel}
                              </span>
                              {hymn.hasLyrics && (
                                <span className="rounded bg-primary-100 px-1.5 py-0.2 font-semibold text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                                  Letra
                                </span>
                              )}
                              {favEntry && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.2 font-medium text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                  <Star className="h-2.5 w-2.5 fill-current" />
                                  {trackModeLabel(favEntry.trackMode)}
                                </span>
                              )}
                              {hasVariants && (
                                <span className="rounded bg-slate-200/80 px-1.5 py-0.2 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  {hymn.audio.variants?.length} variantes
                                </span>
                              )}
                              {hymn.syncStatus === "incomplete_timestamps" && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.2 font-medium text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                  Manual
                                </span>
                              )}
                              {isProjected && (
                                <span className="inline-flex items-center gap-1 rounded bg-primary-600 px-1.5 py-0.5 font-semibold text-white dark:bg-primary-500">
                                  <span
                                    className="h-1.5 w-1.5 rounded-full bg-emerald-300"
                                    aria-hidden="true"
                                  />
                                  En vivo
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {sidebarTab === "favorites" && (
            <>
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <label
                  htmlFor="favorites-search-input"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Buscar en favoritos
                </label>
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    id="favorites-search-input"
                    type="text"
                    value={favoritesQuery}
                    onChange={(e) => setFavoritesQuery(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder=""
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-9 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
                  />
                  {favoritesQuery && (
                    <button
                      type="button"
                      onClick={() => setFavoritesQuery("")}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2.5 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {favorites.length}{" "}
                  {favorites.length === 1
                    ? "himno favorito"
                    : "himnos favoritos"}
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5">
                {filteredFavorites.length === 0 ? (
                  <div className="flex flex-col items-center px-4 py-10 text-center">
                    <Star className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-700" />
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {favorites.length === 0
                        ? "Aún no tienes himnos favoritos"
                        : "Sin resultados en favoritos"}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Usa el botón Favorito en cualquier himno para guardarlo en
                      versión cantada o instrumental.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {filteredFavorites.map(({ favorite, hymn }) => {
                      const isSelected = selectedHymn?.number === hymn.number;
                      const variantLabel =
                        favorite.variantIndex !== undefined &&
                        favorite.variantIndex >= 0
                          ? hymn.audio.variants?.[favorite.variantIndex]?.label
                          : null;
                      const favStopLabel =
                        typeof favorite.stopAtMs === "number"
                          ? formatTimeMs(favorite.stopAtMs)
                          : (() => {
                              const legacyMs = resolveLegacySlideStopMs(
                                hymn,
                                favorite.stopAtSlideIndex ?? null
                              );
                              if (legacyMs !== null) return formatTimeMs(legacyMs);
                              if (favorite.stopAtSlideIndex == null) return null;
                              const legacySlide =
                                hymn.slides.find((s) => s.index === favorite.stopAtSlideIndex) ??
                                hymn.slides[favorite.stopAtSlideIndex - 1];
                              return legacySlide ? `Fin: ${legacySlide.label}` : `Hasta diap. ${favorite.stopAtSlideIndex}`;
                            })();

                      return (
                        <div
                          key={favorite.hymnNumber}
                          className={`group flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                            isSelected
                              ? "border-primary-500 bg-primary-50 dark:border-primary-400 dark:bg-primary-950/60"
                              : "border-slate-200 bg-slate-50/70 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:bg-slate-800/70"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectFavorite(favorite, hymn)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <span
                              className={`inline-flex w-10 shrink-0 items-center justify-center rounded-lg px-1.5 py-1 text-xs font-bold tabular-nums ${
                                isSelected
                                  ? "bg-primary-600 text-white dark:bg-primary-500"
                                  : "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {hymn.paddedNumber}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {hymn.title}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span
                                  className={`rounded px-1.5 py-0.5 font-semibold ${
                                    favorite.trackMode === "sung"
                                      ? "bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300"
                                      : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                  }`}
                                >
                                  {trackModeLabel(favorite.trackMode)}
                                </span>
                                {variantLabel && (
                                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {variantLabel}
                                  </span>
                                )}
                                {favStopLabel && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                    <Timer className="h-2.5 w-2.5" />
                                    {favStopLabel.startsWith("Fin:") || favStopLabel.startsWith("Hasta")
                                      ? favStopLabel
                                      : `Parada: ${favStopLabel}`}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setFavoriteModalHymn(hymn)}
                              aria-label="Editar favorito"
                              title="Cambiar pista"
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveFavorite(hymn.number)}
                              aria-label="Quitar de favoritos"
                              title="Quitar de favoritos"
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {sidebarTab === "playlists" && !openedPlaylist && (
            <>
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setPlaylistSidebarMode("create")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      playlistSidebarMode === "create"
                        ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    Nueva lista
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlaylistSidebarMode("search")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      playlistSidebarMode === "search"
                        ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    }`}
                  >
                    <Search className="h-3.5 w-3.5 shrink-0" />
                    Buscar lista
                  </button>
                </div>

                {playlistSidebarMode === "create" ? (
                  <>
                    <label
                      htmlFor="create-playlist-input"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      Nueva lista de reproducción
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="create-playlist-input"
                        type="text"
                        value={newPlaylistName}
                        onChange={(e) => setNewPlaylistName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleCreatePlaylist(newPlaylistName);
                          }
                        }}
                        placeholder=""
                        className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
                      />
                      <button
                        type="button"
                        disabled={!newPlaylistName.trim()}
                        onClick={() => handleCreatePlaylist(newPlaylistName)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-primary-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 disabled:opacity-40 dark:bg-primary-500 dark:hover:bg-primary-400"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Crear
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <label
                      htmlFor="search-playlist-input"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      Buscar lista de reproducción
                    </label>
                    <div className="relative flex items-center">
                      <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                      <input
                        id="search-playlist-input"
                        type="text"
                        value={playlistSearchQuery}
                        onChange={(e) => setPlaylistSearchQuery(e.target.value)}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder=""
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-9 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
                      />
                      {playlistSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setPlaylistSearchQuery("")}
                          aria-label="Limpiar búsqueda"
                          className="absolute right-2.5 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                      {playlistSearchQuery.trim()
                        ? `${filteredPlaylists.length} de ${playlists.length} listas`
                        : `${playlists.length} ${
                            playlists.length === 1
                              ? "lista guardada"
                              : "listas guardadas"
                          }`}
                    </p>
                  </>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-2.5">
                {playlists.length === 0 ? (
                  <div className="flex flex-col items-center px-4 py-10 text-center">
                    <ListMusic className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-700" />
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      No hay listas de reproducción
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Crea una lista para organizar los himnos del culto con su
                      pista cantada o instrumental.
                    </p>
                  </div>
                ) : displayedPlaylists.length === 0 ? (
                  <div className="flex flex-col items-center px-4 py-10 text-center">
                    <Search className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-700" />
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      No hay listas que coincidan con esa búsqueda
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Intenta con otro nombre o limpia el campo de búsqueda.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {displayedPlaylists.map((pl) => {
                      const isActivePl = activePlaylist?.id === pl.id;
                      return (
                        <div
                          key={pl.id}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                            isActivePl
                              ? "border-primary-500 bg-primary-50 dark:border-primary-400 dark:bg-primary-950/60"
                              : "border-slate-200 bg-slate-50/70 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:bg-slate-800/70"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setOpenedPlaylistId(pl.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {pl.name}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                              <span>
                                {pl.items.length}{" "}
                                {pl.items.length === 1 ? "himno" : "himnos"}
                              </span>
                              {pl.autoPlayNext && (
                                <span className="rounded bg-primary-100 px-1.5 py-0.5 font-semibold text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                                  Automática
                                </span>
                              )}
                              {pl.shuffle && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-slate-200 px-1.5 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  <Shuffle className="h-2.5 w-2.5" />
                                  Aleatorio
                                </span>
                              )}
                              {pl.loop && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-slate-200 px-1.5 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  <Repeat className="h-2.5 w-2.5" />
                                  Bucle
                                </span>
                              )}
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={pl.items.length === 0}
                              onClick={() => {
                                setOpenedPlaylistId(pl.id);
                                handlePlayPlaylist(pl);
                              }}
                              aria-label="Reproducir lista"
                              title="Reproducir lista"
                              className="rounded-lg bg-primary-600 p-1.5 text-white transition-colors hover:bg-primary-700 disabled:opacity-35 dark:bg-primary-500 dark:hover:bg-primary-400"
                            >
                              <Play className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePlaylist(pl.id)}
                              aria-label="Eliminar lista"
                              title="Eliminar lista"
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {sidebarTab === "playlists" && openedPlaylist && (
            <>
              <div className="space-y-3 border-b border-slate-200 p-3.5 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenedPlaylistId(null);
                      setRenamingPlaylistId(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:underline dark:text-primary-400"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Todas las listas
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingPlaylistId(openedPlaylist.id);
                        setRenameDraft(openedPlaylist.name);
                      }}
                      aria-label="Renombrar lista"
                      title="Renombrar lista"
                      className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePlaylist(openedPlaylist.id)}
                      aria-label="Eliminar lista"
                      title="Eliminar lista"
                      className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {renamingPlaylistId === openedPlaylist.id ? (
                  <div className="flex gap-1.5">
                    <label htmlFor="rename-playlist-input" className="sr-only">
                      Nuevo nombre de la lista
                    </label>
                    <input
                      id="rename-playlist-input"
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && renameDraft.trim()) {
                          handleUpdatePlaylistSettings(openedPlaylist.id, {
                            name: renameDraft.trim(),
                          });
                          setRenamingPlaylistId(null);
                        }
                      }}
                      autoFocus
                      placeholder=""
                      className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
                    />
                    <button
                      type="button"
                      disabled={!renameDraft.trim()}
                      onClick={() => {
                        handleUpdatePlaylistSettings(openedPlaylist.id, {
                          name: renameDraft.trim(),
                        });
                        setRenamingPlaylistId(null);
                      }}
                      aria-label="Guardar nombre"
                      className="rounded-xl bg-primary-600 p-1.5 text-white transition-colors hover:bg-primary-700 disabled:opacity-40 dark:bg-primary-500 dark:hover:bg-primary-400"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <h2 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                    {openedPlaylist.name}
                  </h2>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={openedPlaylist.items.length === 0}
                    onClick={() => handlePlayPlaylist(openedPlaylist)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 disabled:opacity-40 dark:bg-primary-500 dark:hover:bg-primary-400"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Reproducir lista
                  </button>
                  <button
                    type="button"
                    disabled={!selectedHymn}
                    onClick={() => {
                      if (selectedHymn) setPlaylistModalHymn(selectedHymn);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                    Añadir actual
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {openedPlaylist.items.length}{" "}
                    {openedPlaylist.items.length === 1 ? "himno" : "himnos"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Reproducción aleatoria"
                      aria-pressed={openedPlaylist.shuffle}
                      title={
                        openedPlaylist.shuffle
                          ? "Reproducción aleatoria activada"
                          : "Reproducción aleatoria desactivada"
                      }
                      onClick={() =>
                        handleUpdatePlaylistSettings(openedPlaylist.id, {
                          shuffle: !openedPlaylist.shuffle,
                        })
                      }
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                        openedPlaylist.shuffle
                          ? "border-primary-500 bg-primary-50 text-primary-700 ring-1 ring-primary-500/30 hover:bg-primary-100 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300 dark:hover:bg-primary-900/70"
                          : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      }`}
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Reproducción automática"
                      aria-pressed={openedPlaylist.autoPlayNext}
                      title={
                        openedPlaylist.autoPlayNext
                          ? "Reproducción automática activada"
                          : "Reproducción automática desactivada"
                      }
                      onClick={() =>
                        handleUpdatePlaylistSettings(openedPlaylist.id, {
                          autoPlayNext: !openedPlaylist.autoPlayNext,
                        })
                      }
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                        openedPlaylist.autoPlayNext
                          ? "border-primary-500 bg-primary-50 text-primary-700 ring-1 ring-primary-500/30 hover:bg-primary-100 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300 dark:hover:bg-primary-900/70"
                          : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      }`}
                    >
                      <ListVideo className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Reproducir en bucle"
                      aria-pressed={openedPlaylist.loop}
                      title={
                        openedPlaylist.loop
                          ? "Reproducir en bucle activado"
                          : "Reproducir en bucle desactivado"
                      }
                      onClick={() =>
                        handleUpdatePlaylistSettings(openedPlaylist.id, {
                          loop: !openedPlaylist.loop,
                        })
                      }
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                        openedPlaylist.loop
                          ? "border-primary-500 bg-primary-50 text-primary-700 ring-1 ring-primary-500/30 hover:bg-primary-100 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300 dark:hover:bg-primary-900/70"
                          : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      }`}
                    >
                      <Repeat className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5">
                {openedPlaylist.items.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Esta lista está vacía. Selecciona un himno y pulsa «Añadir a
                    lista» o «Añadir actual».
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {openedPlaylist.items.map((item, idx) => {
                      const hymn = hymnsByNumber.get(item.hymnNumber);
                      if (!hymn) return null;
                      const isCurrentItem =
                        activePlaylistContext?.playlistId ===
                          openedPlaylist.id &&
                        activePlaylistContext.itemIndex === idx;
                      const variantLabel =
                        item.variantIndex !== undefined &&
                        item.variantIndex >= 0
                          ? hymn.audio.variants?.[item.variantIndex]?.label
                          : null;
                      const itemStopLabel =
                        typeof item.stopAtMs === "number"
                          ? formatTimeMs(item.stopAtMs)
                          : (() => {
                              const legacyMs = resolveLegacySlideStopMs(
                                hymn,
                                item.stopAtSlideIndex ?? null
                              );
                              if (legacyMs !== null) return formatTimeMs(legacyMs);
                              if (item.stopAtSlideIndex == null) return null;
                              const legacySlide =
                                hymn.slides.find((s) => s.index === item.stopAtSlideIndex) ??
                                hymn.slides[item.stopAtSlideIndex - 1];
                              return legacySlide ? `Fin: ${legacySlide.label}` : `Hasta diap. ${item.stopAtSlideIndex}`;
                            })();

                      return (
                        <div
                          key={item.id}
                          draggable
                          onDragStart={() => setDraggedItemIndex(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (draggedItemIndex !== null) {
                              handleMovePlaylistItem(
                                openedPlaylist.id,
                                draggedItemIndex,
                                idx
                              );
                            }
                            setDraggedItemIndex(null);
                          }}
                          onDragEnd={() => setDraggedItemIndex(null)}
                          className={`flex items-center gap-1.5 rounded-xl border px-2 py-2 transition-colors ${
                            isCurrentItem
                              ? "border-primary-500 bg-primary-50 dark:border-primary-400 dark:bg-primary-950/60"
                              : "border-slate-200 bg-slate-50/70 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:bg-slate-800/70"
                          }`}
                        >
                          <span
                            className="cursor-grab text-slate-300 dark:text-slate-600"
                            title="Arrastra para reordenar"
                          >
                            <GripVertical className="h-3.5 w-3.5" />
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              handleSelectPlaylistItem(
                                openedPlaylist,
                                idx,
                                true
                              )
                            }
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <span className="w-5 shrink-0 text-center text-[11px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
                              {idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {hymn.paddedNumber} · {hymn.title}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
                                <span
                                  className={`rounded px-1.5 py-0.2 font-semibold ${
                                    item.trackMode === "sung"
                                      ? "bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300"
                                      : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                  }`}
                                >
                                  {trackModeLabel(item.trackMode)}
                                </span>
                                {variantLabel && (
                                  <span className="rounded bg-slate-200/80 px-1.5 py-0.2 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {variantLabel}
                                  </span>
                                )}
                                {itemStopLabel && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.2 font-medium text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                    <Timer className="h-2.5 w-2.5" />
                                    {itemStopLabel.startsWith("Fin:") || itemStopLabel.startsWith("Hasta")
                                      ? itemStopLabel
                                      : `Parada: ${itemStopLabel}`}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleTogglePlaylistItemMode(
                                  openedPlaylist.id,
                                  idx
                                )
                              }
                              title="Alternar Cantado / Instrumental"
                              aria-label="Alternar Cantado o Instrumental"
                              className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              {item.trackMode === "sung" ? "C" : "I"}
                            </button>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                handleMovePlaylistItem(
                                  openedPlaylist.id,
                                  idx,
                                  idx - 1
                                )
                              }
                              aria-label="Subir himno"
                              title="Subir"
                              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === openedPlaylist.items.length - 1}
                              onClick={() =>
                                handleMovePlaylistItem(
                                  openedPlaylist.id,
                                  idx,
                                  idx + 1
                                )
                              }
                              aria-label="Bajar himno"
                              title="Bajar"
                              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleRemovePlaylistItem(openedPlaylist.id, idx)
                              }
                              aria-label="Quitar de la lista"
                              title="Quitar"
                              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
        ) : (
          <div className="flex w-11 shrink-0 flex-col items-center border-r border-slate-200 bg-white pt-3 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Mostrar barra lateral del himnario"
              title="Mostrar barra lateral"
              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-primary-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-primary-400"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {selectedHymn && (
          <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-10 min-w-[3rem] shrink-0 items-center justify-center rounded-xl bg-primary-100 px-2.5 text-sm font-bold tabular-nums text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                  #{selectedHymn.paddedNumber}
                </span>
                <div className="min-w-0">
                  <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    {selectedHymn.title}
                  </h1>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {activeSlide?.label ?? `Diapositiva ${activeSlideIndex + 1}`}{" "}
                    ({activeSlideIndex + 1} de {selectedHymn.slideCount})
                    {activeSlide?.startMs !== null &&
                    activeSlide?.startMs !== undefined
                      ? ` · Inicio ${formatTimeMs(activeSlide.startMs)}`
                      : ""}
                    {selectedHymn.bibleReference
                      ? ` · ${selectedHymn.bibleReference}`
                      : ""}
                    {activePlaylist && activePlaylistContext
                      ? ` · Lista: ${activePlaylist.name} (${activePlaylistContext.itemIndex + 1}/${activePlaylist.items.length})`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFavoriteModalHymn(selectedHymn)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    selectedHymnFavorite
                      ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/70"
                      : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  <Star
                    className={`h-3.5 w-3.5 ${selectedHymnFavorite ? "fill-current" : ""}`}
                  />
                  {selectedHymnFavorite
                    ? `Favorito (${trackModeLabel(selectedHymnFavorite.trackMode)})`
                    : "Favorito"}
                </button>

                <CustomSelect
                  id="hymn-theme-select"
                  size="sm"
                  searchable
                  value={hymnalConfig.activeThemeId ?? ""}
                  options={hymnalConfig.savedThemes.map((theme) => ({
                    value: theme.id,
                    label: theme.name,
                  }))}
                  onChange={(themeId) => onSelectHymnalTheme?.(themeId)}
                  disabled={
                    !onSelectHymnalTheme || hymnalConfig.savedThemes.length === 0
                  }
                  placeholder={
                    hymnalConfig.savedThemes.length === 0
                      ? "Sin temas guardados"
                      : "Seleccionar tema"
                  }
                  searchLabel="Buscar tema"
                  emptyText="Sin temas guardados"
                  ariaLabel="Tema del himnario"
                  className="min-w-44"
                />

                <button
                  type="button"
                  onClick={() => setPlaylistModalHymn(selectedHymn)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ListPlus className="h-3.5 w-3.5" />
                  Añadir a lista
                </button>

                {selectedHymn.syncStatus === "incomplete_timestamps" ? (
                  <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/60 dark:text-amber-300">
                    Control manual
                  </span>
                ) : selectedHymn.syncStatus === "repaired_from_mp3_tag" ? (
                  <span className="rounded-lg border border-primary-200 bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700 dark:border-primary-800 dark:bg-primary-950/60 dark:text-primary-300">
                    Sincronización recuperada
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex min-h-0 flex-1 items-center justify-center p-3 lg:p-4">
              {activeSlide ? (
                <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 lg:p-5">
                  <div className="flex shrink-0 items-center justify-between gap-3">
                    {(activeSlide.kind === "cover"
                      ? hymnalConfig.showCurrentStanza.cover
                      : hymnalConfig.showCurrentStanza.stanzas) && (
                      <span
                        className={`inline-flex items-center rounded-xl px-3 py-1 text-xs font-bold tracking-wide ${
                          activeSlide.kind === "cover"
                            ? "border border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-800 dark:bg-primary-950/60 dark:text-primary-300"
                            : activeSlide.kind === "chorus"
                              ? "bg-primary-600 text-white dark:bg-primary-500"
                              : "border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {activeSlide.label}
                      </span>
                    )}

                    <div className="ml-auto flex items-center gap-2 text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        {activeSlide.startMs !== null
                          ? formatTimeMs(activeSlide.startMs)
                          : "Manual"}
                      </span>
                      <span>·</span>
                      <span>
                        {activeSlideIndex + 1} / {selectedHymn.slideCount}
                      </span>
                    </div>
                  </div>

                  {showActiveSlideImage && activeSlideImageUrl ? (
                    <div className="relative mt-2 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-slate-950">
                      {previewBaseImageUrl && (
                        <img
                          src={previewBaseImageUrl}
                          alt={`${selectedHymn.title} — ${activeSlide.label}`}
                          onError={() =>
                            markSlideImageFailed(previewBaseImageUrl)
                          }
                          className="h-full w-full object-contain"
                        />
                      )}
                      {previewIncomingImageUrl && (
                        <img
                          key={previewIncomingImageUrl}
                          src={previewIncomingImageUrl}
                          alt={`${selectedHymn.title} — ${activeSlide.label}`}
                          onLoad={(e) =>
                            handlePreviewIncomingImageLoad(
                              previewIncomingImageUrl,
                              e.currentTarget
                            )
                          }
                          onError={() =>
                            markSlideImageFailed(previewIncomingImageUrl)
                          }
                          style={{
                            opacity: previewIncomingVisible ? 1 : 0,
                            transition: hymnalConfig.slideFadeTransition
                              ? "opacity 350ms ease-in-out"
                              : "none",
                          }}
                          className="absolute inset-0 h-full w-full object-contain"
                        />
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 py-2 text-center">
                        <div className="my-auto mx-auto w-full">
                          {activeSlide.kind === "cover" ? (
                            <div
                              style={{
                                textAlign: coverTextAlign,
                              }}
                              className={`mx-auto flex w-full max-w-3xl flex-col ${
                                coverTextAlign === "left"
                                  ? "items-start"
                                  : coverTextAlign === "right"
                                  ? "items-end"
                                  : "items-center"
                              }`}
                            >
                              {hymnalConfig.showHymnNumber.cover && (
                                <span className="inline-flex items-center rounded-xl bg-primary-100 px-3 py-0.5 text-xs font-bold tabular-nums text-primary-700 dark:bg-primary-950 dark:text-primary-300 lg:text-sm">
                                  #{selectedHymn.paddedNumber}
                                </span>
                              )}
                              <h2
                                style={{
                                  fontSize: "clamp(1.25rem, 3.2vh, 2.25rem)",
                                  lineHeight: 1.2,
                                }}
                                className="mt-3 font-bold tracking-tight text-slate-900 dark:text-slate-100"
                              >
                                {selectedHymn.title}
                              </h2>
                              {selectedHymn.bibleReference && (
                                <p className="mt-2.5 text-sm font-semibold text-primary-700 dark:text-primary-300 lg:text-base">
                                  {selectedHymn.bibleReference}
                                </p>
                              )}
                              {!selectedHymn.hasLyrics && (
                                <p className="mt-4 max-w-lg rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                                  Este himno aún no tiene letra sincronizada extraída;
                                  puedes reproducir el audio y proyectar la portada.
                                </p>
                              )}
                            </div>
                          ) : selectedHymn.hasLyrics &&
                            (activeSlide.lines.length > 0 ||
                              activeSlide.text.trim().length > 0) ? (
                            <div
                              style={{
                                fontSize: "clamp(1rem, 2.5vh, 1.75rem)",
                                lineHeight: 1.3,
                                textAlign:
                                  hymnalConfig.projectorStyle.textAlign,
                              }}
                              className="mx-auto max-w-3xl space-y-1.5 font-semibold tracking-tight text-slate-900 dark:text-slate-100"
                            >
                              {(activeSlide.lines.length > 0
                                ? activeSlide.lines
                                : activeSlide.text.split("\n")
                              ).map((line, idx) => (
                                <p key={idx}>{line}</p>
                              ))}
                            </div>
                          ) : (
                            <div className="mx-auto flex max-w-md flex-col items-center text-center">
                              <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-primary-950/60 dark:text-primary-300">
                                <Music className="h-5 w-5" />
                              </div>
                              <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                                {hymnalConfig.showHymnNumber.stanzas
                                  ? `#${selectedHymn.paddedNumber} · ${selectedHymn.title}`
                                  : selectedHymn.title}
                              </p>
                              {hymnalConfig.showCurrentStanza.stanzas && (
                                <p className="mt-1 text-xs font-semibold text-primary-600 dark:text-primary-400">
                                  {activeSlide.label}
                                </p>
                              )}
                              <p className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                                La letra de este himno aún no ha sido extraída al
                                catálogo digital. Puedes usar los tiempos
                                sincronizados y el reproductor de audio.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      {activeSlide.kind !== "cover" &&
                        (hymnalConfig.showHymnNumber.stanzas ||
                          hymnalConfig.showFooterTitle ||
                          hymnalConfig.showCurrentStanza.stanzas) && (
                          <div
                            style={{
                              fontSize: `${
                                (0.75 * hymnalConfig.footerFontSize) / 100
                              }rem`,
                            }}
                            className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 pt-2 font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400"
                          >
                            {(hymnalConfig.showHymnNumber.stanzas ||
                              hymnalConfig.showFooterTitle) && (
                              <span className="truncate">
                                {[
                                  hymnalConfig.showHymnNumber.stanzas
                                    ? `#${selectedHymn.paddedNumber}`
                                    : null,
                                  hymnalConfig.showFooterTitle
                                    ? selectedHymn.title
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            )}
                            {hymnalConfig.showCurrentStanza.stanzas && (
                              <span className="ml-auto shrink-0">
                                {activeSlide.label}
                              </span>
                            )}
                          </div>
                        )}
                    </>
                  )}
                </div>
              ) : null}
            </div>

            {hymnalConfig.showSlideStrip && (
              <div className="shrink-0 border-t border-slate-200 bg-white px-5 py-2 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {selectedHymn.slides.map((slide, idx) => {
                    const isCurrent = idx === activeSlideIndex;
                    const isStopSlide =
                      stopAtMs !== null &&
                      slide.endMs !== null &&
                      Math.abs(slide.endMs - stopAtMs) <= 150;
                    const excerpt =
                      slide.lines.length > 0
                        ? slide.lines.slice(0, 2).join("\n")
                        : slide.text;
                    const slideThumbUrl = canUseSlideImages
                      ? resolveHymnalSlideImageUrl(slide.file, mediaRevision)
                      : null;
                    const showThumbImage = Boolean(
                      slideThumbUrl && !failedSlideImageUrls[slideThumbUrl]
                    );

                    return (
                      <button
                        key={slide.index}
                        ref={(el) => {
                          thumbRefs.current[idx] = el;
                        }}
                        type="button"
                        onClick={() =>
                          handleSelectSlide(idx, { fromProjectClick: true })
                        }
                        title={
                          isStopSlide
                            ? `La parada programada coincide con el final de ${slide.label}`
                            : undefined
                        }
                        className={`group flex ${
                          canUseSlideImages ? "w-36" : "w-44"
                        } shrink-0 flex-col overflow-hidden rounded-xl border text-left transition-all ${
                          isCurrent
                            ? "border-primary-600 bg-primary-50/70 ring-2 ring-primary-500/35 dark:border-primary-400 dark:bg-primary-950/50"
                            : isStopSlide
                              ? "border-amber-400 bg-amber-50/50 hover:bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30 dark:hover:bg-amber-950/50"
                              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/70 dark:hover:border-slate-700 dark:hover:bg-slate-900"
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-2 px-2.5 py-1 text-[11px] font-bold ${
                            isCurrent
                              ? "bg-primary-600 text-white dark:bg-primary-500"
                              : isStopSlide
                                ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-1">
                            <span className="truncate">{slide.label}</span>
                            {isStopSlide && (
                              <Timer
                                aria-label="Parada programada"
                                className="h-3 w-3 shrink-0"
                              />
                            )}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {slide.startMs !== null
                              ? formatTimeMs(slide.startMs)
                              : "Manual"}
                          </span>
                        </div>
                        {canUseSlideImages ? (
                          showThumbImage && slideThumbUrl ? (
                            <div className="aspect-[4/3] w-full overflow-hidden bg-slate-950">
                              <img
                                src={slideThumbUrl}
                                alt={`${selectedHymn.title} — ${slide.label}`}
                                loading="lazy"
                                onError={() =>
                                  markSlideImageFailed(slideThumbUrl)
                                }
                                className="h-full w-full object-contain"
                              />
                            </div>
                          ) : (
                            <div className="flex aspect-[4/3] w-full items-center justify-center px-2.5 py-1.5 text-center">
                              {excerpt ? (
                                <p className="line-clamp-3 whitespace-pre-line text-[11px] leading-snug text-slate-700 dark:text-slate-300">
                                  {excerpt}
                                </p>
                              ) : (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Sin letra extraída
                                </p>
                              )}
                            </div>
                          )
                        ) : (
                          <div className="flex min-h-[2.5rem] items-center px-2.5 py-1.5">
                            {excerpt ? (
                              <p className="line-clamp-2 whitespace-pre-line text-xs leading-snug text-slate-700 dark:text-slate-300">
                                {excerpt}
                              </p>
                            ) : (
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Sin letra extraída
                              </p>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="shrink-0 space-y-3 border-t border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
                    <button
                      type="button"
                      disabled={!selectedHymn.audio.sung}
                      onClick={() => handleSwitchTrackMode("sung")}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                        trackMode === "sung"
                          ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                      }`}
                    >
                      Cantado
                    </button>
                    <button
                      type="button"
                      disabled={!selectedHymn.audio.instrumental}
                      onClick={() => handleSwitchTrackMode("instrumental")}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                        trackMode === "instrumental"
                          ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                      }`}
                    >
                      Instrumental
                    </button>
                  </div>

                  {selectedHymn.audio.variants &&
                    selectedHymn.audio.variants.length > 0 && (
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="hymn-variant-select"
                          className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                        >
                          Variante
                        </label>
                        <CustomSelect
                          id="hymn-variant-select"
                          size="sm"
                          value={String(selectedVariantIndex)}
                          options={[
                            { value: "-1", label: "Amenes (Principal)" },
                            ...selectedHymn.audio.variants.map(
                              (variant, idx) => ({
                                value: String(idx),
                                label: variant.label,
                              })
                            ),
                          ]}
                          onChange={(nextValue) =>
                            handleChangeVariant(Number(nextValue))
                          }
                          ariaLabel="Variante"
                          className="min-w-44"
                        />
                      </div>
                    )}
                </div>

                <div className="flex items-center gap-3 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                  {scheduledStopTarget && (
                    <button
                      type="button"
                      onClick={() => setIsStopModalOpen(true)}
                      title="Cambiar o quitar parada programada"
                      className="inline-flex items-center gap-1 rounded-lg border border-primary-200 bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-primary-700 transition-colors hover:bg-primary-100 dark:border-primary-800 dark:bg-primary-950/60 dark:text-primary-300 dark:hover:bg-primary-900/70"
                    >
                      <Timer className="h-3 w-3" />
                      <span>
                        Parada: {formatTimeMs(scheduledStopTarget.timeMs)}
                        {scheduledStopTarget.fadeEnabled ? " (desvanecer)" : ""}
                      </span>
                    </button>
                  )}
                  <span>
                    {formatTimeMs(currentMs)} / {formatTimeMs(totalDurationMs)}
                  </span>
                </div>
              </div>

              <div className="relative flex h-6 items-center">
                {sliderMaxMs > 0 && (
                  <div className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2">
                    {selectedHymn.slides.map((slide) => {
                      if (slide.startMs === null || slide.startMs <= 0) {
                        return null;
                      }
                      const pct = Math.min(
                        100,
                        Math.max(0, (slide.startMs / sliderMaxMs) * 100)
                      );
                      return (
                        <span
                          key={slide.index}
                          style={{ left: `${pct}%` }}
                          className="absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-400/70 dark:bg-primary-300/60"
                        />
                      );
                    })}
                    {scheduledStopTarget && scheduledStopTarget.timeMs > 0 && (
                      <span
                        style={{
                          left: `${Math.min(
                            100,
                            Math.max(0, (scheduledStopTarget.timeMs / sliderMaxMs) * 100)
                          )}%`,
                        }}
                        title={`Parada programada: ${formatTimeMs(scheduledStopTarget.timeMs)}`}
                        className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-500 ring-2 ring-amber-400/40 dark:bg-amber-400"
                      />
                    )}
                  </div>
                )}
                <input
                  type="range"
                  aria-label="Progreso del himno"
                  min={0}
                  max={sliderMaxMs > 0 ? sliderMaxMs : 100}
                  step={50}
                  disabled={!audioUrl || sliderMaxMs <= 0}
                  value={sliderMaxMs > 0 ? clampedSliderMs : 0}
                  onChange={(e) => handleScrub(Number(e.target.value))}
                  className="relative z-10 w-full cursor-pointer accent-primary-600 dark:accent-primary-400 disabled:cursor-not-allowed disabled:opacity-40"
                />
              </div>

              {audioFolders && activeAudioSelection && !isActiveFolderValid && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300">
                  <span>
                    {isActiveFolderConfigured
                      ? `La carpeta de audios ${effectiveTrackMode === "sung" ? "cantados" : "instrumentales"} no existe o fue movida.`
                      : `Configura la carpeta de audios ${effectiveTrackMode === "sung" ? "cantados" : "instrumentales"} para reproducir la pista. Puedes seguir navegando y proyectando las letras.`}
                  </span>
                  {onOpenHymnalSettings && (
                    <button
                      type="button"
                      onClick={onOpenHymnalSettings}
                      className="font-semibold underline hover:no-underline"
                    >
                      Configurar audios
                    </button>
                  )}
                </div>
              )}

              {audioError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {audioError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activeSlideIndex <= 0}
                    onClick={() => handleNavigateSlide(-1)}
                    aria-label="Diapositiva anterior"
                    title="Diapositiva anterior"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    disabled={!audioUrl}
                    onClick={handleTogglePlayPause}
                    aria-label={isPlaying ? "Pausar" : "Reproducir"}
                    title={isPlaying ? "Pausar" : "Reproducir"}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary-600 text-white shadow-xs transition-colors hover:bg-primary-700 disabled:opacity-40 dark:bg-primary-500 dark:hover:bg-primary-400"
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={!audioUrl}
                    onClick={handleStopAudio}
                    aria-label="Detener reproducción"
                    title="Detener reproducción"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Square className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={activeSlideIndex >= selectedHymn.slides.length - 1}
                    onClick={() => handleNavigateSlide(1)}
                    aria-label="Diapositiva siguiente"
                    title="Diapositiva siguiente"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    disabled={!selectedHymn}
                    onClick={() => setIsStopModalOpen(true)}
                    aria-label="Programar parada"
                    title="Programar parada"
                    className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors disabled:opacity-40 ${
                      scheduledStopTarget
                        ? "border-primary-500 bg-primary-50 text-primary-700 ring-2 ring-primary-500/20 hover:bg-primary-100 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300 dark:hover:bg-primary-900/70"
                        : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Timer className="h-4 w-4" />
                    {scheduledStopTarget && (
                      <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary-600 ring-2 ring-white dark:bg-primary-400 dark:ring-slate-900" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsMuted((prev) => !prev)}
                    aria-label={isMuted ? "Activar sonido" : "Silenciar"}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    aria-label="Volumen"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const nextVol = Number(e.target.value);
                      setVolume(nextVol);
                      if (nextVol > 0 && isMuted) {
                        setIsMuted(false);
                      }
                    }}
                    className="w-24 cursor-pointer accent-primary-600 dark:accent-primary-400"
                  />
                </div>
              </div>
            </div>
          </main>
        )}
      </div>

      {favoriteModalHymn && (
        <FavoriteModal
          hymn={favoriteModalHymn}
          existingFavorite={
            favoritesByNumber.get(favoriteModalHymn.number) ?? null
          }
          defaultTrackMode={trackMode}
          defaultVariantIndex={selectedVariantIndex}
          currentStopTarget={
            favoriteModalHymn.number === selectedHymn?.number
              ? scheduledStopTarget
              : undefined
          }
          onSave={(mode, variantIdx, savedStopTarget) =>
            handleSaveFavorite(
              favoriteModalHymn,
              mode,
              variantIdx,
              savedStopTarget
            )
          }
          onRemove={() => handleRemoveFavorite(favoriteModalHymn.number)}
          onClose={() => setFavoriteModalHymn(null)}
        />
      )}

      {playlistModalHymn && (
        <AddToPlaylistModal
          hymn={playlistModalHymn}
          playlists={playlists}
          defaultPlaylistId={openedPlaylistId}
          defaultTrackMode={trackMode}
          defaultVariantIndex={selectedVariantIndex}
          currentStopTarget={
            playlistModalHymn.number === selectedHymn?.number
              ? scheduledStopTarget
              : undefined
          }
          onAdd={(playlistId, mode, variantIdx, savedStopTarget) =>
            handleAddHymnToPlaylist(
              playlistId,
              playlistModalHymn,
              mode,
              variantIdx,
              savedStopTarget
            )
          }
          onCreatePlaylistAndAdd={(name, mode, variantIdx, savedStopTarget) =>
            handleCreatePlaylistAndAddHymn(
              name,
              playlistModalHymn,
              mode,
              variantIdx,
              savedStopTarget
            )
          }
          onClose={() => setPlaylistModalHymn(null)}
        />
      )}

      {isStopModalOpen && selectedHymn && (
        <ScheduledStopModal
          hymn={selectedHymn}
          currentTimeMs={currentMs}
          totalDurationMs={totalDurationMs}
          currentStopTarget={scheduledStopTarget}
          onApply={handleChangeScheduledStop}
          onClose={() => setIsStopModalOpen(false)}
        />
      )}
    </div>
  );
}
