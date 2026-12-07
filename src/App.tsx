import { useEffect, useState } from "react";
import { BookOpen, Music, Settings } from "lucide-react";
import { BibleViewer } from "./components/BibleViewer";
import { HymnalView } from "./components/HymnalView";
import { SettingsModal } from "./components/SettingsModal";
import { UpdateModal } from "./components/UpdateModal";
import { VersionManagerModal } from "./components/VersionManagerModal";
import { PrimaryColorId } from "./constants/themes";

type ActiveTab = "bible" | "hymnal";

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("bible");
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem("theme") === "dark";
  });
  const [primaryColor, setPrimaryColor] = useState<PrimaryColorId>(() => {
    return (localStorage.getItem("primaryColor") as PrimaryColorId) || "indigo";
  });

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

        <button
          type="button"
          onClick={() => setIsSettingsModalOpen(true)}
          aria-label="Configuración"
          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Settings className="h-4 w-4" />
        </button>
      </header>

      <div className="flex-1 overflow-hidden">
        {activeTab === "bible" ? (
          <BibleViewer
            versionsRefreshKey={versionsRefreshKey}
            onOpenVersionManager={() => setIsVersionModalOpen(true)}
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
