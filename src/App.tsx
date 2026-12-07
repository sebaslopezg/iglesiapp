import { useEffect, useState } from "react";
import { BookOpen, Eye, EyeOff, Music, Settings } from "lucide-react";
import { BibleViewer } from "./components/BibleViewer";
import { HymnalView } from "./components/HymnalView";
import {
  ProjectorConfig,
  SettingsModal,
} from "./components/SettingsModal";
import { UpdateModal } from "./components/UpdateModal";
import { VersionManagerModal } from "./components/VersionManagerModal";
import { PROJECTOR_FONT_OPTIONS } from "./constants/projector";
import { PrimaryColorId } from "./constants/themes";
import {
  closeProjectorWindow,
  openProjectorWindow,
  ProjectedVerse,
  updateProjectorState,
} from "./services/projectorService";

type ActiveTab = "bible" | "hymnal";

const PROJECTOR_CONFIG_KEY = "projector_config";

const DEFAULT_PROJECTOR_CONFIG: ProjectorConfig = {
  enabled: false,
  monitorIndex: 1,
  backgroundColor: "#000000",
  textColor: "#ffffff",
  fontFamily: PROJECTOR_FONT_OPTIONS[0].cssFamily,
};

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("bible");
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem("theme") === "dark";
  });
  const [primaryColor, setPrimaryColor] = useState<PrimaryColorId>(() => {
    return (localStorage.getItem("primaryColor") as PrimaryColorId) || "indigo";
  });

  const [projectorConfig, setProjectorConfig] = useState<ProjectorConfig>(
    () => {
      try {
        const saved = localStorage.getItem(PROJECTOR_CONFIG_KEY);
        if (saved) {
          return {
            ...DEFAULT_PROJECTOR_CONFIG,
            ...JSON.parse(saved),
            enabled: false,
          };
        }
      } catch {
        // Fallback to defaults
      }
      return DEFAULT_PROJECTOR_CONFIG;
    }
  );
  const [projectedVerse, setProjectedVerse] = useState<ProjectedVerse | null>(
    null
  );
  const [isProjectorBlanked, setIsProjectorBlanked] = useState(false);

  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isVersionModalOpen, setIsVersionModalOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [versionsRefreshKey, setVersionsRefreshKey] = useState(0);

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
    const payload = {
      verse: projectedVerse,
      style: {
        background_color: projectorConfig.backgroundColor,
        text_color: projectorConfig.textColor,
        font_family: projectorConfig.fontFamily,
      },
      is_blanked: isProjectorBlanked,
    };

    if (projectorConfig.enabled) {
      updateProjectorState(payload)
        .then(() => openProjectorWindow(projectorConfig.monitorIndex))
        .catch(() => {});
    } else {
      closeProjectorWindow().catch(() => {});
    }
  }, [projectorConfig.enabled, projectorConfig.monitorIndex]);

  useEffect(() => {
    updateProjectorState({
      verse: projectedVerse,
      style: {
        background_color: projectorConfig.backgroundColor,
        text_color: projectorConfig.textColor,
        font_family: projectorConfig.fontFamily,
      },
      is_blanked: isProjectorBlanked,
    }).catch(() => {});
  }, [
    projectedVerse,
    isProjectorBlanked,
    projectorConfig.backgroundColor,
    projectorConfig.textColor,
    projectorConfig.fontFamily,
    projectorConfig.enabled,
  ]);

  function handleProjectVerse(verse: ProjectedVerse) {
    setProjectedVerse(verse);
    if (isProjectorBlanked) {
      setIsProjectorBlanked(false);
    }
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setActiveTab("bible")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === "bible"
                ? "bg-primary-600 text-white shadow-xs dark:bg-primary-500"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Biblia
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("hymnal")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === "hymnal"
                ? "bg-primary-600 text-white shadow-xs dark:bg-primary-500"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            Himnario
          </button>
        </div>

        <div className="flex items-center gap-2">
          {projectorConfig.enabled && (
            <button
              type="button"
              onClick={() => setIsProjectorBlanked((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isProjectorBlanked
                  ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              }`}
            >
              {isProjectorBlanked ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Pantalla oculta
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Proyectando
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsSettingsModalOpen(true)}
            aria-label="Configuración"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-hidden">
        {activeTab === "bible" ? (
          <BibleViewer
            versionsRefreshKey={versionsRefreshKey}
            onOpenVersionManager={() => setIsVersionModalOpen(true)}
            onProjectVerse={handleProjectVerse}
          />
        ) : (
          <HymnalView />
        )}
      </div>

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode((prev) => !prev)}
        primaryColor={primaryColor}
        onChangePrimaryColor={setPrimaryColor}
        projectorConfig={projectorConfig}
        onChangeProjectorConfig={setProjectorConfig}
        onOpenVersions={() => setIsVersionModalOpen(true)}
        onOpenUpdates={() => setIsUpdateModalOpen(true)}
      />

      <VersionManagerModal
        isOpen={isVersionModalOpen}
        onClose={() => setIsVersionModalOpen(false)}
        onVersionsChanged={() => setVersionsRefreshKey((key) => key + 1)}
      />

      <UpdateModal
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
      />
    </div>
  );
}

export default App;
