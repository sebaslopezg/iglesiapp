import { useCallback, useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";
import { check, Update } from "@tauri-apps/plugin-updater";
import {
  BookOpen,
  Download,
  Eye,
  EyeOff,
  MonitorOff,
  MonitorUp,
  Music,
  Settings,
  Sparkles,
  Wifi,
  X,
} from "lucide-react";
import { BibleViewer, VerseSelectionSource } from "./components/BibleViewer";
import { DevicesView } from "./components/DevicesView";
import { HymnalView } from "./components/HymnalView";
import {
  ProjectorConfig,
  SettingsPage,
  SettingsSection,
} from "./components/SettingsPage";
import {
  parseReleaseNotesLines,
  UpdateModal,
} from "./components/UpdateModal";
import { VersionManagerModal } from "./components/VersionManagerModal";
import {
  ReleaseNoteEntry,
  WhatsNewModal,
} from "./components/WhatsNewModal";
import releaseNotesJson from "./data/releaseNotes.json";
import { PROJECTOR_FONT_OPTIONS } from "./constants/projector";
import {
  DEFAULT_PRIMARY_COLOR,
  isValidPrimaryColor,
  PrimaryColorId,
} from "./constants/themes";
import {
  applyHymnalTheme,
  DEFAULT_HYMNAL_CONFIG,
  ExportedHymnalConfigPayload,
  fetchHymnalAudioFolders,
  HymnalConfig,
  loadHymnalFavorites,
  loadHymnalManifest,
  loadHymnalPlaylists,
  loadStoredHymnalConfig,
  normalizeHymnalConfig,
  normalizeHymnalFavorites,
  normalizeHymnalPlaylists,
  saveHymnalFavorites,
  saveHymnalPlaylists,
  saveStoredHymnalConfig,
} from "./services/hymnalService";
import {
  clearProjectorBackgroundImage,
  closeProjectorWindow,
  hymnalStyleToProjectorStyle,
  loadProjectorBackgroundImage,
  openProjectorWindow,
  ProjectedHymnSlide,
  ProjectedVerse,
  ProjectorState,
  ProjectorStyle,
  readTextFile,
  registerBackgroundVideo,
  saveProjectorBackgroundDataUrl,
  saveProjectorBackgroundImage,
  setProjectorVisibility,
  updateProjectorState,
  writeTextFile,
} from "./services/projectorService";
import {
  ClientPermissions,
  ConnectedClientInfo,
  fetchConnectedClients,
  fetchRemoteServerStatus,
  kickRemoteClient,
  RemoteBibleCommand,
  RemoteBibleState,
  RemoteHymnalCommand,
  RemoteHymnState,
  RemoteServerStatus,
  setRemoteHymnCatalog,
  startRemoteServer,
  stopRemoteServer,
  updateClientPermissions,
  updateRemoteLiveState,
} from "./services/remoteService";
import {
  DEFAULT_SHORTCUTS_CONFIG,
  ForwardedKeyEvent,
  matchesShortcut,
  ShortcutsConfig,
} from "./utils/shortcuts";

type MainTab = "bible" | "hymnal" | "devices";
type ActiveView = MainTab | "settings";
type ProjectedContent =
  | { kind: "verse"; verse: ProjectedVerse }
  | { kind: "hymn"; slide: ProjectedHymnSlide }
  | null;

interface ExportedConfigPayload {
  schemaVersion: number;
  isDarkMode: boolean;
  primaryColor: PrimaryColorId;
  defaultBibleVersionId?: string;
  projectorConfig: Omit<ProjectorConfig, "enabled">;
  hymnalConfig?: HymnalConfig;
  shortcutsConfig: ShortcutsConfig;
  projectorBackgroundImage: string | null;
}

const PROJECTOR_CONFIG_KEY = "projector_config";
const SHORTCUTS_CONFIG_KEY = "shortcuts_config";
const DEFAULT_BIBLE_VERSION_KEY = "default_bible_version";

const DEFAULT_PROJECTOR_CONFIG: ProjectorConfig = {
  enabled: false,
  monitorIndex: 1,
  backgroundColor: "#000000",
  textColor: "#ffffff",
  fontFamily: PROJECTOR_FONT_OPTIONS[0].cssFamily,
  projectionMode: "click",
  autoProjectOnNavigate: true,
  backgroundVideo: null,
  bgVideoLoop: true,
  bgVideoFade: true,
  bgBlur: 0,
  bgBrightness: 100,
  bgContrast: 100,
  bgSaturate: 100,
  bgOverlayOpacity: 35,
  showVerseReference: true,
  showVerseVersion: true,
  verseMetaPosition: "bottom",
  verseMetaFontSize: 100,
  activeThemeId: null,
};

export function App() {
  const [activeView, setActiveView] = useState<ActiveView>("bible");
  const [lastMainTab, setLastMainTab] = useState<MainTab>("bible");
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem("theme") === "dark";
  });
  const [primaryColor, setPrimaryColor] = useState<PrimaryColorId>(() => {
    const saved = localStorage.getItem("primaryColor");
    return isValidPrimaryColor(saved) ? saved : DEFAULT_PRIMARY_COLOR;
  });
  const [defaultBibleVersionId, setDefaultBibleVersionId] = useState<string>(
    () => localStorage.getItem(DEFAULT_BIBLE_VERSION_KEY) || ""
  );

  const [projectorConfig, setProjectorConfig] = useState<ProjectorConfig>(
    () => {
      try {
        const saved = localStorage.getItem(PROJECTOR_CONFIG_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<ProjectorConfig>;
          if (parsed && typeof parsed === "object") {
            return {
              ...DEFAULT_PROJECTOR_CONFIG,
              ...parsed,
              backgroundVideo:
                typeof parsed.backgroundVideo === "string" &&
                parsed.backgroundVideo.trim()
                  ? parsed.backgroundVideo.trim()
                  : null,
              bgVideoLoop:
                typeof parsed.bgVideoLoop === "boolean"
                  ? parsed.bgVideoLoop
                  : DEFAULT_PROJECTOR_CONFIG.bgVideoLoop,
              bgVideoFade:
                typeof parsed.bgVideoFade === "boolean"
                  ? parsed.bgVideoFade
                  : DEFAULT_PROJECTOR_CONFIG.bgVideoFade,
              showVerseReference:
                typeof parsed.showVerseReference === "boolean"
                  ? parsed.showVerseReference
                  : DEFAULT_PROJECTOR_CONFIG.showVerseReference,
              showVerseVersion:
                typeof parsed.showVerseVersion === "boolean"
                  ? parsed.showVerseVersion
                  : DEFAULT_PROJECTOR_CONFIG.showVerseVersion,
              verseMetaPosition:
                parsed.verseMetaPosition === "top" ||
                parsed.verseMetaPosition === "bottom"
                  ? parsed.verseMetaPosition
                  : DEFAULT_PROJECTOR_CONFIG.verseMetaPosition,
              verseMetaFontSize:
                typeof parsed.verseMetaFontSize === "number" &&
                Number.isFinite(parsed.verseMetaFontSize)
                  ? Math.min(
                      200,
                      Math.max(60, Math.round(parsed.verseMetaFontSize))
                    )
                  : DEFAULT_PROJECTOR_CONFIG.verseMetaFontSize,
              activeThemeId:
                typeof parsed.activeThemeId === "string" &&
                parsed.activeThemeId.trim()
                  ? parsed.activeThemeId.trim()
                  : null,
              enabled: false,
            };
          }
        }
      } catch {
        // Fallback to defaults
      }
      return DEFAULT_PROJECTOR_CONFIG;
    }
  );
  const [projectorBackgroundImage, setProjectorBackgroundImage] = useState<
    string | null
  >(null);

  const [shortcutsConfig, setShortcutsConfig] = useState<ShortcutsConfig>(
    () => {
      try {
        const saved = localStorage.getItem(SHORTCUTS_CONFIG_KEY);
        if (saved) {
          return { ...DEFAULT_SHORTCUTS_CONFIG, ...JSON.parse(saved) };
        }
      } catch {
        // Fallback to defaults
      }
      return DEFAULT_SHORTCUTS_CONFIG;
    }
  );

  const [hymnalConfig, setHymnalConfig] = useState<HymnalConfig>(
    DEFAULT_HYMNAL_CONFIG
  );
  const [hymnalConfigLoaded, setHymnalConfigLoaded] = useState(false);
  const skipNextHymnalPersistRef = useRef(false);

  const [selectedVerse, setSelectedVerse] = useState<ProjectedVerse | null>(
    null
  );
  const [projectedContent, setProjectedContent] =
    useState<ProjectedContent>(null);
  const [isProjectorHidden, setIsProjectorHidden] = useState(false);
  const [hasVisitedHymnal, setHasVisitedHymnal] = useState(false);
  const [isHymnPlaying, setIsHymnPlaying] = useState(false);
  const [isHymnalModalOpen, setIsHymnalModalOpen] = useState(false);
  const [hymnalStopSignal, setHymnalStopSignal] = useState(0);

  const [isVersionModalOpen, setIsVersionModalOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [pendingUpdate, setPendingUpdate] = useState<Update | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [whatsNewEntry, setWhatsNewEntry] = useState<ReleaseNoteEntry | null>(
    null
  );
  const [versionsRefreshKey, setVersionsRefreshKey] = useState(0);
  const [hymnalAudioRefreshKey, setHymnalAudioRefreshKey] = useState(0);
  const [hymnalDataRefreshKey, setHymnalDataRefreshKey] = useState(0);
  const [hymnalSlidesValid, setHymnalSlidesValid] = useState(false);
  const [settingsSection, setSettingsSection] =
    useState<SettingsSection>("appearance");

  const [remoteServerStatus, setRemoteServerStatus] =
    useState<RemoteServerStatus>({
      running: false,
      port: 8765,
      urls: [],
      client_count: 0,
    });
  const [connectedClients, setConnectedClients] = useState<
    ConnectedClientInfo[]
  >([]);
  const [remotePortInput, setRemotePortInput] = useState("8765");
  const [remoteServerError, setRemoteServerError] = useState<string | null>(
    null
  );
  const [remoteBusyAction, setRemoteBusyAction] = useState(false);
  const [activeBibleRemoteState, setActiveBibleRemoteState] =
    useState<RemoteBibleState | null>(null);
  const [activeHymnRemoteState, setActiveHymnRemoteState] =
    useState<RemoteHymnState | null>(null);
  const [pendingBibleCommand, setPendingBibleCommand] = useState<
    (RemoteBibleCommand & { requestId: number }) | null
  >(null);
  const [pendingHymnalCommand, setPendingHymnalCommand] = useState<
    (RemoteHymnalCommand & { requestId: number }) | null
  >(null);
  const remoteCommandSeqRef = useRef(0);

  const anyModalOpen =
    isVersionModalOpen || isUpdateModalOpen || Boolean(whatsNewEntry);
  const shortcutsDisabled = anyModalOpen || activeView === "settings";

  useEffect(() => {
    if (!isTauri()) return;
    let active = true;

    getVersion()
      .then((currentVersion) => {
        if (!active) return;
        const lastSeen = localStorage.getItem("last_seen_version");
        if (lastSeen !== currentVersion) {
          const notes = releaseNotesJson as ReleaseNoteEntry[];
          const matched = notes.find((item) => item.version === currentVersion);
          if (matched) {
            setWhatsNewEntry(matched);
          } else {
            localStorage.setItem("last_seen_version", currentVersion);
          }
        }
      })
      .catch(() => {});

    const timer = window.setTimeout(() => {
      check()
        .then((update) => {
          if (!active || !update) return;
          setPendingUpdate(update);
          setUpdateBannerDismissed(false);
        })
        .catch(() => {});
    }, 1500);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const handleCloseWhatsNew = useCallback(() => {
    if (whatsNewEntry) {
      try {
        localStorage.setItem("last_seen_version", whatsNewEntry.version);
      } catch {
        // Ignore storage errors
      }
    }
    setWhatsNewEntry(null);
  }, [whatsNewEntry]);

  const buildProjectorStyle = useCallback((): ProjectorStyle => {
    return {
      background_color: projectorConfig.backgroundColor,
      text_color: projectorConfig.textColor,
      font_family: projectorConfig.fontFamily,
      background_image: projectorBackgroundImage,
      background_video: projectorConfig.backgroundVideo,
      bg_video_loop: projectorConfig.bgVideoLoop,
      bg_video_fade: projectorConfig.bgVideoFade,
      bg_blur: projectorConfig.bgBlur,
      bg_brightness: projectorConfig.bgBrightness,
      bg_contrast: projectorConfig.bgContrast,
      bg_saturate: projectorConfig.bgSaturate,
      bg_overlay_opacity: projectorConfig.bgOverlayOpacity,
      show_verse_reference: projectorConfig.showVerseReference,
      show_verse_version: projectorConfig.showVerseVersion,
      verse_meta_position: projectorConfig.verseMetaPosition,
      verse_meta_font_size: projectorConfig.verseMetaFontSize,
    };
  }, [projectorConfig, projectorBackgroundImage]);

  useEffect(() => {
    loadProjectorBackgroundImage()
      .then((img) => setProjectorBackgroundImage(img))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    loadStoredHymnalConfig()
      .then((loaded) => {
        if (!active) return;
        skipNextHymnalPersistRef.current = true;
        setHymnalConfig(loaded);
        setHymnalConfigLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        skipNextHymnalPersistRef.current = true;
        setHymnalConfigLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    listen<boolean>("projector:visibility-changed", (event) => {
      setIsProjectorHidden(!event.payload);
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDarkMode]);

  useEffect(() => {
    document.documentElement.setAttribute("data-primary", primaryColor);
    localStorage.setItem("primaryColor", primaryColor);
  }, [primaryColor]);

  useEffect(() => {
    localStorage.setItem(DEFAULT_BIBLE_VERSION_KEY, defaultBibleVersionId);
  }, [defaultBibleVersionId]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PROJECTOR_CONFIG_KEY,
        JSON.stringify(projectorConfig)
      );
    } catch {
      // Ignore storage errors
    }
  }, [projectorConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SHORTCUTS_CONFIG_KEY,
        JSON.stringify(shortcutsConfig)
      );
    } catch {
      // Ignore storage errors
    }
  }, [shortcutsConfig]);

  useEffect(() => {
    if (!hymnalConfigLoaded) return;
    if (skipNextHymnalPersistRef.current) {
      skipNextHymnalPersistRef.current = false;
      return;
    }
    saveStoredHymnalConfig(hymnalConfig).catch(() => {});
  }, [hymnalConfig, hymnalConfigLoaded]);

  useEffect(() => {
    let active = true;
    fetchHymnalAudioFolders()
      .then((status) => {
        if (active) {
          setHymnalSlidesValid(status.slides_valid);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [hymnalAudioRefreshKey]);

  useEffect(() => {
    setProjectedContent((prev) => {
      if (!prev || prev.kind !== "hymn") return prev;
      const isCover = prev.slide.kind === "cover";
      return {
        kind: "hymn",
        slide: {
          ...prev.slide,
          use_slide_image: hymnalConfig.useSlideImages && hymnalSlidesValid,
          media_revision: hymnalAudioRefreshKey + 1,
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
        },
      };
    });
  }, [
    hymnalConfig.useSlideImages,
    hymnalSlidesValid,
    hymnalAudioRefreshKey,
    hymnalConfig.projectorStyle,
    hymnalConfig.showFooterTitle,
    hymnalConfig.footerFontSize,
    hymnalConfig.showHymnNumber.cover,
    hymnalConfig.showHymnNumber.stanzas,
    hymnalConfig.showCurrentStanza.cover,
    hymnalConfig.showCurrentStanza.stanzas,
    hymnalConfig.slideFadeTransition,
  ]);

  useEffect(() => {
    const payload: ProjectorState = {
      verse:
        projectedContent?.kind === "verse" ? projectedContent.verse : null,
      hymn_slide:
        projectedContent?.kind === "hymn" ? projectedContent.slide : null,
      style: buildProjectorStyle(),
      is_blanked: false,
    };

    if (projectorConfig.enabled) {
      setIsProjectorHidden(false);
      updateProjectorState(payload)
        .then(() => openProjectorWindow(projectorConfig.monitorIndex))
        .catch(() => {});
    } else {
      setIsProjectorHidden(false);
      closeProjectorWindow().catch(() => {});
    }
  }, [projectorConfig.enabled, projectorConfig.monitorIndex]);

  useEffect(() => {
    updateProjectorState({
      verse:
        projectedContent?.kind === "verse" ? projectedContent.verse : null,
      hymn_slide:
        projectedContent?.kind === "hymn" ? projectedContent.slide : null,
      style: buildProjectorStyle(),
      is_blanked: false,
    }).catch(() => {});
  }, [projectedContent, buildProjectorStyle, projectorConfig.enabled]);

  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    const unlisteners: Array<() => void> = [];

    fetchRemoteServerStatus()
      .then((status) => {
        if (disposed) return;
        setRemoteServerStatus(status);
        setRemotePortInput(String(status.port || 8765));
        if (status.running) {
          loadHymnalManifest()
            .then((manifest) =>
              setRemoteHymnCatalog(
                manifest.hymns.map((h) => ({
                  number: h.number,
                  padded_number: h.paddedNumber,
                  title: h.title,
                }))
              )
            )
            .catch(() => {});
        }
      })
      .catch(() => {});

    fetchConnectedClients()
      .then((list) => {
        if (!disposed) setConnectedClients(list);
      })
      .catch(() => {});

    listen<ConnectedClientInfo[]>("remote:clients-changed", (event) => {
      setConnectedClients(event.payload);
    }).then((fn) => {
      if (disposed) fn();
      else unlisteners.push(fn);
    });

    listen<RemoteServerStatus>("remote:server-status-changed", (event) => {
      setRemoteServerStatus(event.payload);
    }).then((fn) => {
      if (disposed) fn();
      else unlisteners.push(fn);
    });

    listen<RemoteBibleCommand>("remote:bible-command", (event) => {
      remoteCommandSeqRef.current += 1;
      setPendingBibleCommand({
        ...event.payload,
        requestId: remoteCommandSeqRef.current,
      });
    }).then((fn) => {
      if (disposed) fn();
      else unlisteners.push(fn);
    });

    listen<RemoteHymnalCommand>("remote:hymnal-command", (event) => {
      setHasVisitedHymnal(true);
      remoteCommandSeqRef.current += 1;
      setPendingHymnalCommand({
        ...event.payload,
        requestId: remoteCommandSeqRef.current,
      });
    }).then((fn) => {
      if (disposed) fn();
      else unlisteners.push(fn);
    });

    return () => {
      disposed = true;
      for (const fn of unlisteners) fn();
    };
  }, []);

  useEffect(() => {
    if (!remoteServerStatus.running) return;
    const activeMode: "bible" | "hymnal" | "none" =
      projectedContent?.kind === "hymn"
        ? "hymnal"
        : projectedContent?.kind === "verse"
          ? "bible"
          : lastMainTab === "hymnal"
            ? "hymnal"
            : lastMainTab === "bible"
              ? "bible"
              : "none";

    updateRemoteLiveState({
      active_mode: activeMode,
      bible: activeBibleRemoteState,
      hymnal: activeHymnRemoteState,
    }).catch(() => {});
  }, [
    remoteServerStatus.running,
    projectedContent?.kind,
    lastMainTab,
    activeBibleRemoteState,
    activeHymnRemoteState,
  ]);

  async function handleStartRemoteServer() {
    setRemoteServerError(null);
    const parsedPort = Number(remotePortInput);
    if (!Number.isInteger(parsedPort) || parsedPort < 1024 || parsedPort > 65535) {
      setRemoteServerError("El puerto debe ser un número entero entre 1024 y 65535.");
      return;
    }

    setRemoteBusyAction(true);
    try {
      const status = await startRemoteServer(parsedPort);
      setRemoteServerStatus(status);
      loadHymnalManifest()
        .then((manifest) =>
          setRemoteHymnCatalog(
            manifest.hymns.map((h) => ({
              number: h.number,
              padded_number: h.paddedNumber,
              title: h.title,
            }))
          )
        )
        .catch(() => {});
    } catch (err) {
      setRemoteServerError(
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setRemoteBusyAction(false);
    }
  }

  async function handleStopRemoteServer() {
    setRemoteServerError(null);
    setRemoteBusyAction(true);
    try {
      const status = await stopRemoteServer();
      setRemoteServerStatus(status);
      setConnectedClients([]);
    } catch (err) {
      setRemoteServerError(
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setRemoteBusyAction(false);
    }
  }

  async function handleUpdateClientPermissions(
    clientId: string,
    permissions: ClientPermissions
  ) {
    try {
      const updated = await updateClientPermissions(clientId, permissions);
      setConnectedClients(updated);
    } catch (err) {
      setRemoteServerError(
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  async function handleKickRemoteClient(clientId: string) {
    try {
      const updated = await kickRemoteClient(clientId);
      setConnectedClients(updated);
    } catch (err) {
      setRemoteServerError(
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  function handleSelectMainTab(tab: MainTab) {
    if (tab === "hymnal") {
      setHasVisitedHymnal(true);
    }
    setLastMainTab(tab);
    setActiveView(tab);
  }

  function handleToggleSettingsPage() {
    if (activeView === "settings") {
      setActiveView(lastMainTab);
    } else {
      setSettingsSection("appearance");
      setActiveView("settings");
    }
  }

  const handleOpenHymnalSettings = useCallback(() => {
    setSettingsSection("hymnal");
    setActiveView("settings");
  }, []);

  async function handleToggleProjectorVisibility() {
    if (!projectorConfig.enabled) return;
    const nextVisible = isProjectorHidden;
    setIsProjectorHidden(!nextVisible);
    try {
      await setProjectorVisibility(nextVisible, projectorConfig.monitorIndex);
    } catch {
      // Ignore visibility toggle errors
    }
  }

  async function handlePickBackgroundImage() {
    const selected = await open({
      multiple: false,
      filters: [
        { name: "Imágenes", extensions: ["png", "jpg", "jpeg", "webp"] },
      ],
    });
    if (typeof selected === "string") {
      const dataUrl = await saveProjectorBackgroundImage(selected);
      setProjectorBackgroundImage(dataUrl);
      setProjectorConfig((prev) => ({
        ...prev,
        backgroundVideo: null,
        activeThemeId: null,
      }));
    }
  }

  async function handleClearBackgroundImage() {
    try {
      await clearProjectorBackgroundImage();
    } catch {
      // Ignore delete errors
    }
    setProjectorBackgroundImage(null);
    setProjectorConfig((prev) =>
      prev.activeThemeId ? { ...prev, activeThemeId: null } : prev
    );
  }

  async function handleApplyBackgroundImageDataUrl(dataUrl: string | null) {
    if (dataUrl) {
      await saveProjectorBackgroundDataUrl(dataUrl);
      setProjectorBackgroundImage(dataUrl);
    } else {
      try {
        await clearProjectorBackgroundImage();
      } catch {
        // Ignore delete errors
      }
      setProjectorBackgroundImage(null);
    }
  }

  async function handlePickBackgroundVideo() {
    const selected = await open({
      multiple: false,
      title: "Seleccionar video de fondo",
      filters: [
        { name: "Videos", extensions: ["mp4", "webm", "mov", "m4v"] },
      ],
    });
    if (typeof selected !== "string") return;
    const videoId = await registerBackgroundVideo(selected);
    try {
      await clearProjectorBackgroundImage();
    } catch {
      // Ignore delete errors
    }
    setProjectorBackgroundImage(null);
    setProjectorConfig((prev) => ({
      ...prev,
      backgroundVideo: videoId,
      activeThemeId: null,
    }));
  }

  function handleClearBackgroundVideo() {
    setProjectorConfig((prev) =>
      prev.backgroundVideo || prev.activeThemeId
        ? { ...prev, backgroundVideo: null, activeThemeId: null }
        : prev
    );
  }

  async function handleExportConfig(): Promise<string | null> {
    const targetPath = await save({
      defaultPath: "iglesiapp-config.json",
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (!targetPath) return null;

    const { enabled: _ignored, ...portableProjector } = projectorConfig;
    const payload: ExportedConfigPayload = {
      schemaVersion: 1,
      isDarkMode,
      primaryColor,
      defaultBibleVersionId,
      projectorConfig: portableProjector,
      hymnalConfig,
      shortcutsConfig,
      projectorBackgroundImage,
    };

    await writeTextFile(targetPath, JSON.stringify(payload, null, 2));
    return "Configuración exportada correctamente.";
  }

  async function handleImportConfig(): Promise<string | null> {
    const selected = await open({
      multiple: false,
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (typeof selected !== "string") return null;

    const raw = await readTextFile(selected);
    const parsed = JSON.parse(raw) as Partial<ExportedConfigPayload>;

    if (typeof parsed.isDarkMode === "boolean") {
      setIsDarkMode(parsed.isDarkMode);
    }
    if (
      typeof parsed.primaryColor === "string" &&
      isValidPrimaryColor(parsed.primaryColor)
    ) {
      setPrimaryColor(parsed.primaryColor);
    }
    if (typeof parsed.defaultBibleVersionId === "string") {
      setDefaultBibleVersionId(parsed.defaultBibleVersionId);
    }
    if (parsed.projectorConfig && typeof parsed.projectorConfig === "object") {
      const imported = parsed.projectorConfig;
      setProjectorConfig((prev) => ({
        ...DEFAULT_PROJECTOR_CONFIG,
        ...imported,
        backgroundVideo:
          typeof imported.backgroundVideo === "string" &&
          imported.backgroundVideo.trim()
            ? imported.backgroundVideo.trim()
            : null,
        bgVideoLoop:
          typeof imported.bgVideoLoop === "boolean"
            ? imported.bgVideoLoop
            : DEFAULT_PROJECTOR_CONFIG.bgVideoLoop,
        bgVideoFade:
          typeof imported.bgVideoFade === "boolean"
            ? imported.bgVideoFade
            : DEFAULT_PROJECTOR_CONFIG.bgVideoFade,
        showVerseReference:
          typeof imported.showVerseReference === "boolean"
            ? imported.showVerseReference
            : DEFAULT_PROJECTOR_CONFIG.showVerseReference,
        showVerseVersion:
          typeof imported.showVerseVersion === "boolean"
            ? imported.showVerseVersion
            : DEFAULT_PROJECTOR_CONFIG.showVerseVersion,
        verseMetaPosition:
          imported.verseMetaPosition === "top" ||
          imported.verseMetaPosition === "bottom"
            ? imported.verseMetaPosition
            : DEFAULT_PROJECTOR_CONFIG.verseMetaPosition,
        verseMetaFontSize:
          typeof imported.verseMetaFontSize === "number" &&
          Number.isFinite(imported.verseMetaFontSize)
            ? Math.min(
                200,
                Math.max(60, Math.round(imported.verseMetaFontSize))
              )
            : DEFAULT_PROJECTOR_CONFIG.verseMetaFontSize,
        activeThemeId:
          typeof imported.activeThemeId === "string" &&
          imported.activeThemeId.trim()
            ? imported.activeThemeId.trim()
            : null,
        enabled: prev.enabled,
      }));
    }
    if (parsed.shortcutsConfig && typeof parsed.shortcutsConfig === "object") {
      setShortcutsConfig({
        ...DEFAULT_SHORTCUTS_CONFIG,
        ...parsed.shortcutsConfig,
      });
    }
    if (parsed.hymnalConfig && typeof parsed.hymnalConfig === "object") {
      setHymnalConfig(normalizeHymnalConfig(parsed.hymnalConfig));
    }
    if (parsed.projectorBackgroundImage) {
      await saveProjectorBackgroundDataUrl(parsed.projectorBackgroundImage);
      setProjectorBackgroundImage(parsed.projectorBackgroundImage);
    } else if (parsed.projectorBackgroundImage === null) {
      await clearProjectorBackgroundImage();
      setProjectorBackgroundImage(null);
    }

    return "Configuración importada y aplicada correctamente.";
  }

  async function handleExportHymnalConfig(): Promise<string | null> {
    const targetPath = await save({
      defaultPath: "iglesiapp-himnos-config.json",
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (!targetPath) return null;

    const payload: ExportedHymnalConfigPayload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      hymnalConfig,
      favorites: loadHymnalFavorites(),
      playlists: loadHymnalPlaylists(),
    };

    await writeTextFile(targetPath, JSON.stringify(payload, null, 2));
    return "Configuración de himnos exportada correctamente.";
  }

  async function handleImportHymnalConfig(): Promise<string | null> {
    const selected = await open({
      multiple: false,
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (typeof selected !== "string") return null;

    const raw = await readTextFile(selected);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("El archivo seleccionado no es un JSON válido.");
    }

    if (!parsed || typeof parsed !== "object") {
      throw new Error(
        "El archivo no tiene un formato válido de configuración de himnos."
      );
    }

    const candidate = parsed as Partial<ExportedHymnalConfigPayload>;
    const hasHymnalConfig =
      candidate.hymnalConfig !== undefined &&
      candidate.hymnalConfig !== null &&
      typeof candidate.hymnalConfig === "object";
    const hasFavorites = Array.isArray(candidate.favorites);
    const hasPlaylists = Array.isArray(candidate.playlists);

    if (!hasHymnalConfig && !hasFavorites && !hasPlaylists) {
      throw new Error(
        "El archivo JSON no contiene configuración, favoritos ni listas de himnos."
      );
    }

    if (hasHymnalConfig) {
      setHymnalConfig(normalizeHymnalConfig(candidate.hymnalConfig));
    }
    if (hasFavorites) {
      saveHymnalFavorites(normalizeHymnalFavorites(candidate.favorites));
    }
    if (hasPlaylists) {
      saveHymnalPlaylists(normalizeHymnalPlaylists(candidate.playlists));
    }
    if (hasFavorites || hasPlaylists) {
      setHymnalDataRefreshKey((prev) => prev + 1);
    }

    return "Configuración de himnos importada y aplicada correctamente.";
  }

  const handleShowSelectedVerse = useCallback(() => {
    if (!selectedVerse) return;
    setProjectedContent({ kind: "verse", verse: selectedVerse });
    if (isProjectorHidden && projectorConfig.enabled) {
      setIsProjectorHidden(false);
      setProjectorVisibility(true, projectorConfig.monitorIndex).catch(
        () => {}
      );
    }
  }, [
    selectedVerse,
    isProjectorHidden,
    projectorConfig.enabled,
    projectorConfig.monitorIndex,
  ]);

  const handleSelectVerse = useCallback(
    (verse: ProjectedVerse, source: VerseSelectionSource) => {
      setSelectedVerse(verse);
      const shouldAutoProject =
        projectorConfig.projectionMode === "click" ||
        (projectorConfig.projectionMode === "manual" &&
          projectorConfig.autoProjectOnNavigate &&
          source === "navigate");

      if (shouldAutoProject) {
        setProjectedContent({ kind: "verse", verse });
        if (isProjectorHidden && projectorConfig.enabled) {
          setIsProjectorHidden(false);
          setProjectorVisibility(true, projectorConfig.monitorIndex).catch(
            () => {}
          );
        }
      }
    },
    [
      projectorConfig.projectionMode,
      projectorConfig.autoProjectOnNavigate,
      projectorConfig.enabled,
      projectorConfig.monitorIndex,
      isProjectorHidden,
    ]
  );

  const handleProjectHymnSlide = useCallback(
    (
      slide: ProjectedHymnSlide,
      options?: { openIfClosed?: boolean; preserveBlank?: boolean }
    ) => {
      setProjectedContent({ kind: "hymn", slide });
      if (options?.openIfClosed && !projectorConfig.enabled) {
        setProjectorConfig((prev) => ({ ...prev, enabled: true }));
      }
      if (
        !options?.preserveBlank &&
        isProjectorHidden &&
        (projectorConfig.enabled || options?.openIfClosed)
      ) {
        setIsProjectorHidden(false);
        setProjectorVisibility(true, projectorConfig.monitorIndex).catch(
          () => {}
        );
      }
    },
    [isProjectorHidden, projectorConfig.enabled, projectorConfig.monitorIndex]
  );

  const handleToggleProjectorEnabled = useCallback(() => {
    setProjectorConfig((prev) => ({ ...prev, enabled: !prev.enabled }));
  }, []);

  const handleCloseProjector = useCallback(() => {
    setIsProjectorHidden(false);
    setProjectorConfig((prev) =>
      prev.enabled ? { ...prev, enabled: false } : prev
    );
    closeProjectorWindow().catch(() => {});
  }, []);

  const handleStopHymnAndCloseProjector = useCallback(() => {
    setHymnalStopSignal((prev) => prev + 1);
    handleCloseProjector();
  }, [handleCloseProjector]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    listen<ForwardedKeyEvent>("projector:keydown", (event) => {
      const payload = event.payload;
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: payload.key,
          code: payload.code,
          ctrlKey: payload.ctrlKey,
          altKey: payload.altKey,
          shiftKey: payload.shiftKey,
          metaKey: payload.metaKey,
          bubbles: true,
          cancelable: true,
        })
      );
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const handleToggleUseSlideImages = useCallback((useSlideImages: boolean) => {
    setHymnalConfig((prev) =>
      prev.useSlideImages === useSlideImages
        ? prev
        : { ...prev, useSlideImages }
    );
  }, []);

  useEffect(() => {
    function handleMainWindowKeyDown(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        !anyModalOpen &&
        !isHymnalModalOpen &&
        activeView !== "settings"
      ) {
        if (
          activeView === "hymnal" ||
          isHymnPlaying ||
          projectedContent?.kind === "hymn"
        ) {
          if (projectorConfig.enabled || isHymnPlaying) {
            event.preventDefault();
            handleStopHymnAndCloseProjector();
            return;
          }
        } else if (projectorConfig.enabled && !isProjectorHidden) {
          event.preventDefault();
          setIsProjectorHidden(true);
          setProjectorVisibility(false, projectorConfig.monitorIndex).catch(
            () => {}
          );
          return;
        }
      }

      if (
        projectorConfig.enabled &&
        activeView === "bible" &&
        !shortcutsDisabled &&
        matchesShortcut(event, shortcutsConfig.showVerseShortcut)
      ) {
        event.preventDefault();
        handleShowSelectedVerse();
      }
    }

    window.addEventListener("keydown", handleMainWindowKeyDown);
    return () => window.removeEventListener("keydown", handleMainWindowKeyDown);
  }, [
    activeView,
    anyModalOpen,
    isHymnalModalOpen,
    isHymnPlaying,
    projectedContent?.kind,
    shortcutsDisabled,
    projectorConfig.enabled,
    projectorConfig.monitorIndex,
    isProjectorHidden,
    shortcutsConfig.showVerseShortcut,
    handleShowSelectedVerse,
    handleStopHymnAndCloseProjector,
  ]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => handleSelectMainTab("bible")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeView === "bible"
                ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Biblia
          </button>
          <button
            type="button"
            onClick={() => handleSelectMainTab("hymnal")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeView === "hymnal"
                ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            Himnario
          </button>
          <button
            type="button"
            onClick={() => handleSelectMainTab("devices")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeView === "devices"
                ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            Dispositivos
            {remoteServerStatus.running && (
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  activeView === "devices" ? "bg-emerald-300" : "bg-emerald-500"
                }`}
              />
            )}
            {connectedClients.length > 0 && (
              <span
                className={`ml-0.5 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-4 ${
                  activeView === "devices"
                    ? "bg-white/25 text-white"
                    : "bg-primary-100 text-primary-700 dark:bg-primary-900/70 dark:text-primary-200"
                }`}
              >
                {connectedClients.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {pendingUpdate && (
            <button
              type="button"
              onClick={() => setIsUpdateModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-primary-300 bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-100 dark:border-primary-700 dark:bg-primary-950/60 dark:text-primary-300 dark:hover:bg-primary-900/70"
            >
              <Download className="h-3.5 w-3.5" />
              Actualizar a v{pendingUpdate.version}
            </button>
          )}

          {activeView !== "settings" && !projectorConfig.enabled && (
            <button
              type="button"
              onClick={handleToggleProjectorEnabled}
              className="inline-flex items-center gap-1.5 rounded-xl border border-primary-600 bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-100 dark:border-primary-500 dark:bg-primary-950/50 dark:text-primary-300 dark:hover:bg-primary-900/70"
            >
              <MonitorUp className="h-3.5 w-3.5" />
              Abrir proyector
            </button>
          )}

          {projectorConfig.enabled &&
            projectorConfig.projectionMode === "manual" &&
            activeView === "bible" && (
              <button
                type="button"
                disabled={!selectedVerse}
                onClick={handleShowSelectedVerse}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 disabled:opacity-40 dark:bg-primary-500 dark:hover:bg-primary-400"
              >
                <MonitorUp className="h-3.5 w-3.5" />
                Mostrar
              </button>
            )}

          {projectorConfig.enabled && (
            <>
              <button
                type="button"
                onClick={handleToggleProjectorVisibility}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isProjectorHidden
                    ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/70"
                    : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/70"
                }`}
              >
                {isProjectorHidden ? (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    Mostrar pantalla
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    Ocultar pantalla
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCloseProjector}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/70"
              >
                <MonitorOff className="h-3.5 w-3.5" />
                Cerrar proyector
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleToggleSettingsPage}
            aria-label="Configuración"
            className={`inline-flex items-center justify-center rounded-xl border p-2 transition-colors ${
              activeView === "settings"
                ? "border-primary-600 bg-primary-600 text-white hover:bg-primary-700 dark:border-primary-500 dark:bg-primary-500 dark:hover:border-primary-400 dark:hover:bg-primary-400"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-hidden">
        <div className={activeView === "bible" ? "h-full" : "hidden"}>
          <BibleViewer
            isActive={activeView === "bible"}
            versionsRefreshKey={versionsRefreshKey}
            defaultBibleVersionId={defaultBibleVersionId}
            onOpenVersionManager={() => setIsVersionModalOpen(true)}
            onSelectVerse={handleSelectVerse}
            shortcutsConfig={shortcutsConfig}
            shortcutsDisabled={shortcutsDisabled}
            remoteCommand={pendingBibleCommand}
            onActiveBibleStateChange={setActiveBibleRemoteState}
          />
        </div>
        {(activeView === "hymnal" || hasVisitedHymnal) && (
          <div className={activeView === "hymnal" ? "h-full" : "hidden"}>
            <HymnalView
              isActive={activeView === "hymnal"}
              projectorEnabled={projectorConfig.enabled}
              projectedHymnSlide={
                projectedContent?.kind === "hymn"
                  ? projectedContent.slide
                  : null
              }
              isHymnLive={projectedContent?.kind === "hymn"}
              shortcutsDisabled={shortcutsDisabled}
              hymnalConfig={hymnalConfig}
              stopSignal={hymnalStopSignal}
              audioFoldersRefreshKey={hymnalAudioRefreshKey}
              dataRefreshKey={hymnalDataRefreshKey}
              onOpenHymnalSettings={handleOpenHymnalSettings}
              onSelectHymnalTheme={(themeId) =>
                setHymnalConfig((prev) => applyHymnalTheme(prev, themeId))
              }
              onProjectHymnSlide={handleProjectHymnSlide}
              onToggleProjectorEnabled={handleToggleProjectorEnabled}
              onToggleUseSlideImages={handleToggleUseSlideImages}
              onPlaybackStateChange={setIsHymnPlaying}
              onModalOpenChange={setIsHymnalModalOpen}
              remoteCommand={pendingHymnalCommand}
              onActiveHymnStateChange={setActiveHymnRemoteState}
            />
          </div>
        )}
        {activeView === "devices" && (
          <DevicesView
            serverStatus={remoteServerStatus}
            clients={connectedClients}
            portInput={remotePortInput}
            serverError={remoteServerError}
            busyAction={remoteBusyAction}
            onChangePortInput={setRemotePortInput}
            onStartServer={handleStartRemoteServer}
            onStopServer={handleStopRemoteServer}
            onUpdatePermissions={handleUpdateClientPermissions}
            onKickClient={handleKickRemoteClient}
          />
        )}
        {activeView === "settings" && (
          <SettingsPage
            onBack={() => setActiveView(lastMainTab)}
            initialSection={settingsSection}
            onHymnalAudioFoldersChanged={() =>
              setHymnalAudioRefreshKey((prev) => prev + 1)
            }
            isDarkMode={isDarkMode}
            onToggleDarkMode={() => setIsDarkMode((prev) => !prev)}
            primaryColor={primaryColor}
            onChangePrimaryColor={setPrimaryColor}
            projectorConfig={projectorConfig}
            onChangeProjectorConfig={setProjectorConfig}
            projectorBackgroundImage={projectorBackgroundImage}
            onApplyBackgroundImageDataUrl={handleApplyBackgroundImageDataUrl}
            onPickBackgroundImage={handlePickBackgroundImage}
            onClearBackgroundImage={handleClearBackgroundImage}
            onPickBackgroundVideo={handlePickBackgroundVideo}
            onClearBackgroundVideo={handleClearBackgroundVideo}
            hymnalConfig={hymnalConfig}
            onChangeHymnalConfig={setHymnalConfig}
            shortcutsConfig={shortcutsConfig}
            onChangeShortcutsConfig={setShortcutsConfig}
            defaultBibleVersionId={defaultBibleVersionId}
            onChangeDefaultBibleVersionId={setDefaultBibleVersionId}
            versionsRefreshKey={versionsRefreshKey}
            onOpenVersions={() => setIsVersionModalOpen(true)}
            onOpenUpdates={() => setIsUpdateModalOpen(true)}
            onExportConfig={handleExportConfig}
            onImportConfig={handleImportConfig}
            onExportHymnalConfig={handleExportHymnalConfig}
            onImportHymnalConfig={handleImportHymnalConfig}
          />
        )}
      </div>

      <VersionManagerModal
        isOpen={isVersionModalOpen}
        onClose={() => setIsVersionModalOpen(false)}
        onVersionsChanged={() => setVersionsRefreshKey((key) => key + 1)}
      />

      <UpdateModal
        isOpen={isUpdateModalOpen}
        initialUpdate={pendingUpdate}
        onUpdateFound={(update) => {
          setPendingUpdate(update);
          if (update) setUpdateBannerDismissed(false);
        }}
        onClose={() => setIsUpdateModalOpen(false)}
      />

      <WhatsNewModal
        isOpen={Boolean(whatsNewEntry)}
        entry={whatsNewEntry}
        onClose={handleCloseWhatsNew}
      />

      {pendingUpdate && !updateBannerDismissed && !isUpdateModalOpen && (
        <div className="fixed right-4 bottom-4 z-40 w-full max-w-sm overflow-hidden rounded-2xl border border-primary-200 bg-white shadow-2xl dark:border-primary-800/80 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 bg-primary-50/70 px-4 py-3 dark:border-slate-800 dark:bg-primary-950/40">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" />
              <p className="text-xs font-bold text-primary-900 dark:text-primary-200">
                Nueva versión v{pendingUpdate.version} disponible
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUpdateBannerDismissed(true)}
              aria-label="Cerrar notificación"
              className="rounded-md p-0.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-3 px-4 py-3">
            {(() => {
              const lines = parseReleaseNotesLines(pendingUpdate.body);
              if (lines.length === 0) {
                return (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Hay una nueva actualización lista para descargar e instalar.
                  </p>
                );
              }
              const preview = lines.slice(0, 3);
              const remaining = lines.length - preview.length;
              return (
                <div className="space-y-1.5">
                  <ul className="space-y-1 text-xs leading-snug text-slate-700 dark:text-slate-200">
                    {preview.map((line, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary-500 dark:bg-primary-400" />
                        <span className="line-clamp-2">{line}</span>
                      </li>
                    ))}
                  </ul>
                  {remaining > 0 && (
                    <p className="text-[11px] font-medium text-primary-600 dark:text-primary-400">
                      +{remaining} novedades más...
                    </p>
                  )}
                </div>
              );
            })()}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setUpdateBannerDismissed(true)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                Más tarde
              </button>
              <button
                type="button"
                onClick={() => setIsUpdateModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
              >
                <Download className="h-3.5 w-3.5" />
                Ver novedades y actualizar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
