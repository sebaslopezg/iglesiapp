import {
  FormEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Loader2,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  BookMeta,
  fetchBibleBooks,
  fetchChaptersForBook,
  fetchChapterVerses,
  fetchInstalledVersions,
  searchBibleText,
  VerseRow,
  VersionInfo,
} from "../services/bibleService";
import { ProjectedVerse } from "../services/projectorService";
import type {
  RemoteBibleCommand,
  RemoteBibleState,
} from "../services/remoteService";
import { parseBibleReference } from "../utils/referenceParser";
import {
  isEditableTarget,
  matchesShortcut,
  ShortcutsConfig,
} from "../utils/shortcuts";
import { CustomSelect, CustomSelectOption } from "./CustomSelect";

export type VerseSelectionSource = "click" | "navigate";

interface BibleViewerProps {
  isActive?: boolean;
  versionsRefreshKey: number;
  defaultBibleVersionId: string;
  onOpenVersionManager: () => void;
  onSelectVerse: (verse: ProjectedVerse, source: VerseSelectionSource) => void;
  shortcutsConfig: ShortcutsConfig;
  shortcutsDisabled: boolean;
  remoteCommand?: (RemoteBibleCommand & { requestId: number }) | null;
  onActiveBibleStateChange?: (state: RemoteBibleState | null) => void;
}

interface SavedVerseItem {
  id: string;
  versionId: string;
  bookNumber: number;
  bookName: string;
  chapter: number;
  verseStart: number;
  verseEnd: number;
  previewText: string;
}

interface LastBiblePosition {
  book: number;
  chapter: number;
  verse: number;
  verseEnd?: number;
  versionId?: string;
}

type SidebarTab = "history" | "favorites";

const HISTORY_STORAGE_KEY = "bible_verse_history";
const FAVORITES_STORAGE_KEY = "bible_verse_favorites";
const SIDEBAR_OPEN_STORAGE_KEY = "bible_sidebar_open";
const LAST_POSITION_STORAGE_KEY = "bible_last_position_v1";
const MAX_HISTORY_ITEMS = 40;

function readLastPosition(): LastBiblePosition | null {
  try {
    const raw = localStorage.getItem(LAST_POSITION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastBiblePosition>;
    if (
      typeof parsed.book !== "number" ||
      !Number.isInteger(parsed.book) ||
      parsed.book < 1 ||
      typeof parsed.chapter !== "number" ||
      !Number.isInteger(parsed.chapter) ||
      parsed.chapter < 1 ||
      typeof parsed.verse !== "number" ||
      !Number.isInteger(parsed.verse) ||
      parsed.verse < 1
    ) {
      return null;
    }
    const verseEnd =
      typeof parsed.verseEnd === "number" &&
      Number.isInteger(parsed.verseEnd) &&
      parsed.verseEnd >= parsed.verse
        ? parsed.verseEnd
        : undefined;
    const versionId =
      typeof parsed.versionId === "string" && parsed.versionId.trim()
        ? parsed.versionId
        : undefined;
    return {
      book: parsed.book,
      chapter: parsed.chapter,
      verse: parsed.verse,
      verseEnd,
      versionId,
    };
  } catch {
    return null;
  }
}

function writeLastPosition(position: LastBiblePosition): void {
  try {
    localStorage.setItem(LAST_POSITION_STORAGE_KEY, JSON.stringify(position));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function buildVerseItemId(
  versionId: string,
  bookNumber: number,
  chapter: number,
  verseStart: number,
  verseEnd: number
): string {
  return `${versionId}-${bookNumber}-${chapter}-${verseStart}-${verseEnd}`;
}

function formatReferenceLabel(
  bookName: string,
  chapter: number,
  verseStart: number,
  verseEnd: number
): string {
  return verseEnd > verseStart
    ? `${bookName} ${chapter}:${verseStart}-${verseEnd}`
    : `${bookName} ${chapter}:${verseStart}`;
}

export function BibleViewer({
  isActive = true,
  versionsRefreshKey,
  defaultBibleVersionId,
  onOpenVersionManager,
  onSelectVerse,
  shortcutsConfig,
  shortcutsDisabled,
  remoteCommand,
  onActiveBibleStateChange,
}: BibleViewerProps) {
  const lastRemoteRequestIdRef = useRef<number | null>(null);
  const [initialPosition] = useState<LastBiblePosition | null>(() =>
    readLastPosition()
  );
  const hasValidatedInitialRef = useRef(false);

  const [books, setBooks] = useState<BookMeta[]>([]);
  const [versions, setVersions] = useState<VersionInfo[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  const [versionId, setVersionId] = useState("");
  const [bookNumber, setBookNumber] = useState(
    () => initialPosition?.book ?? 1
  );
  const [chapters, setChapters] = useState<number[]>([]);
  const [chapterNumber, setChapterNumber] = useState(
    () => initialPosition?.chapter ?? 1
  );
  const [verses, setVerses] = useState<VerseRow[]>([]);
  const [loadingVerses, setLoadingVerses] = useState(false);

  const [highlightedRange, setHighlightedRange] = useState<{
    start: number;
    end: number;
  } | null>(() =>
    initialPosition
      ? {
          start: initialPosition.verse,
          end: initialPosition.verseEnd ?? initialPosition.verse,
        }
      : null
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<VerseRow[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState(20);

  const [isSuggestionsOpen, setIsSuggestionsOpen] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(0);

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    return localStorage.getItem(SIDEBAR_OPEN_STORAGE_KEY) !== "false";
  });
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("history");

  const [history, setHistory] = useState<SavedVerseItem[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as SavedVerseItem[]) : [];
    } catch {
      return [];
    }
  });

  const [favorites, setFavorites] = useState<SavedVerseItem[]>(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as SavedVerseItem[]) : [];
    } catch {
      return [];
    }
  });

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchBoxRef = useRef<HTMLFormElement | null>(null);
  const verseRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    localStorage.setItem(SIDEBAR_OPEN_STORAGE_KEY, String(isSidebarOpen));
  }, [isSidebarOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota errors
    }
  }, [favorites]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(event.target as Node)
      ) {
        setIsSuggestionsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadInitialData() {
      setLoadingInit(true);
      try {
        const [loadedBooks, loadedVersions] = await Promise.all([
          fetchBibleBooks(),
          fetchInstalledVersions(),
        ]);
        if (!active) return;
        setBooks(loadedBooks);
        setVersions(loadedVersions);
        if (initialPosition && !hasValidatedInitialRef.current) {
          hasValidatedInitialRef.current = true;
          const bookExists = loadedBooks.some(
            (b) => b.number === initialPosition.book
          );
          if (!bookExists) {
            setBookNumber(loadedBooks[0]?.number ?? 1);
            setChapterNumber(1);
            setHighlightedRange(null);
          }
        }
        setVersionId((prev) => {
          if (prev && loadedVersions.some((v) => v.id === prev)) return prev;
          if (
            defaultBibleVersionId &&
            loadedVersions.some((v) => v.id === defaultBibleVersionId)
          ) {
            return defaultBibleVersionId;
          }
          if (
            initialPosition?.versionId &&
            loadedVersions.some((v) => v.id === initialPosition.versionId)
          ) {
            return initialPosition.versionId;
          }
          return loadedVersions[0]?.id ?? "";
        });
      } catch (err) {
        if (active) setSearchError(String(err));
      } finally {
        if (active) setLoadingInit(false);
      }
    }
    loadInitialData();
    return () => {
      active = false;
    };
  }, [versionsRefreshKey, defaultBibleVersionId, initialPosition]);

  useEffect(() => {
    if (!versionId) {
      setChapters([]);
      setVerses([]);
      return;
    }

    let active = true;
    async function loadChapters() {
      const availableChapters = await fetchChaptersForBook(
        versionId,
        bookNumber
      );
      if (!active) return;
      setChapters(availableChapters);
      if (
        availableChapters.length > 0 &&
        !availableChapters.includes(chapterNumber)
      ) {
        setChapterNumber(availableChapters[0]);
        setHighlightedRange(null);
      }
    }
    loadChapters();
    return () => {
      active = false;
    };
  }, [versionId, bookNumber]);

  useEffect(() => {
    if (!versionId) return;

    let active = true;
    async function loadVerses() {
      setLoadingVerses(true);
      try {
        const rows = await fetchChapterVerses(
          versionId,
          bookNumber,
          chapterNumber
        );
        if (!active) return;
        setVerses(rows);
        setHighlightedRange((prev) => {
          if (!prev) return null;
          return rows.some((row) => row.verse === prev.start) ? prev : null;
        });
      } finally {
        if (active) setLoadingVerses(false);
      }
    }
    loadVerses();
    return () => {
      active = false;
    };
  }, [versionId, bookNumber, chapterNumber]);

  useEffect(() => {
    if (loadingInit || !versionId) return;
    const verse = highlightedRange?.start ?? 1;
    const verseEnd =
      highlightedRange && highlightedRange.end > highlightedRange.start
        ? highlightedRange.end
        : undefined;
    writeLastPosition({
      book: bookNumber,
      chapter: chapterNumber,
      verse,
      ...(verseEnd ? { verseEnd } : {}),
      versionId,
    });
  }, [loadingInit, versionId, bookNumber, chapterNumber, highlightedRange]);

  useEffect(() => {
    if (highlightedRange && !loadingVerses && !loadingInit) {
      const target = verseRefs.current[highlightedRange.start];
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedRange, verses, loadingVerses, loadingInit]);

  const currentVersion = useMemo(
    () => versions.find((v) => v.id === versionId) ?? null,
    [versions, versionId]
  );

  const currentBook = useMemo(
    () => books.find((b) => b.number === bookNumber) ?? null,
    [books, bookNumber]
  );

  const bookNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const book of books) {
      map.set(book.number, book.name);
    }
    return map;
  }, [books]);

  const favoriteIds = useMemo(
    () => new Set(favorites.map((item) => item.id)),
    [favorites]
  );

  const versionOptions = useMemo<CustomSelectOption[]>(
    () =>
      versions.map((version) => ({
        value: version.id,
        label: version.name
          ? `${version.id} — ${version.name}`
          : version.id,
      })),
    [versions]
  );

  const chapterOptions = useMemo<CustomSelectOption[]>(
    () =>
      chapters.map((chapter) => ({
        value: String(chapter),
        label: String(chapter),
      })),
    [chapters]
  );

  const bookSuggestions = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return [];

    if (/^.+?\s+\d+/.test(trimmed)) return [];

    const normalizedQuery = normalizeForMatch(trimmed);
    const exactOrPrefix: BookMeta[] = [];
    const contains: BookMeta[] = [];

    for (const book of books) {
      const normalizedName = normalizeForMatch(book.name);
      const matchesPrefix =
        normalizedName.startsWith(normalizedQuery) ||
        book.aliases.some((alias) =>
          normalizeForMatch(alias).startsWith(normalizedQuery)
        );
      if (matchesPrefix) {
        exactOrPrefix.push(book);
      } else if (normalizedName.includes(normalizedQuery)) {
        contains.push(book);
      }
    }

    return [...exactOrPrefix, ...contains].slice(0, 7);
  }, [searchQuery, books]);

  useEffect(() => {
    setActiveSuggestionIndex(0);
  }, [bookSuggestions.length, searchQuery]);

  const addHistoryEntry = useCallback((entry: Omit<SavedVerseItem, "id">) => {
    const id = buildVerseItemId(
      entry.versionId,
      entry.bookNumber,
      entry.chapter,
      entry.verseStart,
      entry.verseEnd
    );
    setHistory((prev) => {
      const filtered = prev.filter((item) => item.id !== id);
      return [{ ...entry, id }, ...filtered].slice(0, MAX_HISTORY_ITEMS);
    });
  }, []);

  const handleSelectVerse = useCallback(
    (verseItem: VerseRow, source: VerseSelectionSource = "click") => {
      const bookName =
        bookNameMap.get(verseItem.book) ?? `Libro ${verseItem.book}`;
      setHighlightedRange({
        start: verseItem.verse,
        end: verseItem.verse,
      });
      addHistoryEntry({
        versionId,
        bookNumber: verseItem.book,
        bookName,
        chapter: verseItem.chapter,
        verseStart: verseItem.verse,
        verseEnd: verseItem.verse,
        previewText: verseItem.text,
      });
      onSelectVerse(
        {
          reference: formatReferenceLabel(
            bookName,
            verseItem.chapter,
            verseItem.verse,
            verseItem.verse
          ),
          version_id: versionId,
          text: verseItem.text,
        },
        source
      );
    },
    [bookNameMap, versionId, addHistoryEntry, onSelectVerse]
  );

  const navigateVerse = useCallback(
    async (direction: -1 | 1) => {
      if (!versionId || verses.length === 0) return;

      const currentIndex = highlightedRange
        ? verses.findIndex((v) => v.verse === highlightedRange.start)
        : -1;

      if (currentIndex === -1) {
        const initialVerse =
          direction === 1 ? verses[0] : verses[verses.length - 1];
        if (initialVerse) handleSelectVerse(initialVerse, "navigate");
        return;
      }

      const nextIndex = currentIndex + direction;
      if (nextIndex >= 0 && nextIndex < verses.length) {
        handleSelectVerse(verses[nextIndex], "navigate");
        return;
      }

      const currentChapterIndex = chapters.indexOf(chapterNumber);
      const targetChapter = chapters[currentChapterIndex + direction];
      if (!targetChapter) return;

      const nextChapterVerses = await fetchChapterVerses(
        versionId,
        bookNumber,
        targetChapter
      );
      if (nextChapterVerses.length === 0) return;

      setChapterNumber(targetChapter);
      setVerses(nextChapterVerses);
      const targetVerse =
        direction === 1
          ? nextChapterVerses[0]
          : nextChapterVerses[nextChapterVerses.length - 1];
      handleSelectVerse(targetVerse, "navigate");
    },
    [
      versionId,
      verses,
      highlightedRange,
      chapters,
      chapterNumber,
      bookNumber,
      handleSelectVerse,
    ]
  );

  useEffect(() => {
    if (!onActiveBibleStateChange) return;
    if (!versionId || !highlightedRange || verses.length === 0) {
      onActiveBibleStateChange(null);
      return;
    }
    const matchingVerses = verses.filter(
      (v) =>
        v.book === bookNumber &&
        v.chapter === chapterNumber &&
        v.verse >= highlightedRange.start &&
        v.verse <= highlightedRange.end
    );
    if (matchingVerses.length === 0) return;

    const bookName = bookNameMap.get(bookNumber) ?? `Libro ${bookNumber}`;
    onActiveBibleStateChange({
      version_id: versionId,
      book: bookNumber,
      book_name: bookName,
      chapter: chapterNumber,
      verse_start: highlightedRange.start,
      verse_end: highlightedRange.end,
      reference: formatReferenceLabel(
        bookName,
        chapterNumber,
        highlightedRange.start,
        highlightedRange.end
      ),
      text: matchingVerses.map((v) => v.text).join(" "),
    });
  }, [
    onActiveBibleStateChange,
    versionId,
    bookNumber,
    chapterNumber,
    highlightedRange,
    verses,
    bookNameMap,
  ]);

  useEffect(() => {
    if (!remoteCommand) return;
    if (lastRemoteRequestIdRef.current === remoteCommand.requestId) return;
    lastRemoteRequestIdRef.current = remoteCommand.requestId;

    if (remoteCommand.action === "navigate_verse") {
      void navigateVerse(remoteCommand.direction);
      return;
    }

    const targetVersion =
      remoteCommand.version_id &&
      versions.some((v) => v.id === remoteCommand.version_id)
        ? remoteCommand.version_id
        : versionId;
    if (!targetVersion) return;

    const targetBook = remoteCommand.book;
    const targetChapter = remoteCommand.chapter;
    const targetVerseStart = remoteCommand.verse;
    const targetVerseEnd = Math.max(
      targetVerseStart,
      remoteCommand.verse_end ?? targetVerseStart
    );

    let active = true;
    fetchChapterVerses(targetVersion, targetBook, targetChapter)
      .then((rows) => {
        if (!active || rows.length === 0) return;
        if (targetVersion !== versionId) {
          setVersionId(targetVersion);
        }
        setBookNumber(targetBook);
        setChapterNumber(targetChapter);
        setVerses(rows);
        setSearchResults(null);
        setSearchError(null);
        setHighlightedRange({ start: targetVerseStart, end: targetVerseEnd });

        const selectedRows = rows.filter(
          (v) => v.verse >= targetVerseStart && v.verse <= targetVerseEnd
        );
        const fallbackRow = selectedRows[0] ?? rows[0];
        if (!fallbackRow) return;

        const bookName = bookNameMap.get(targetBook) ?? `Libro ${targetBook}`;
        const rangeStart = selectedRows.length > 0 ? targetVerseStart : fallbackRow.verse;
        const rangeEnd = selectedRows.length > 0 ? targetVerseEnd : fallbackRow.verse;
        const combinedText =
          selectedRows.length > 0
            ? selectedRows.map((v) => v.text).join(" ")
            : fallbackRow.text;

        addHistoryEntry({
          versionId: targetVersion,
          bookNumber: targetBook,
          bookName,
          chapter: targetChapter,
          verseStart: rangeStart,
          verseEnd: rangeEnd,
          previewText: combinedText,
        });
        onSelectVerse(
          {
            reference: formatReferenceLabel(
              bookName,
              targetChapter,
              rangeStart,
              rangeEnd
            ),
            version_id: targetVersion,
            text: combinedText,
          },
          "navigate"
        );
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [
    remoteCommand,
    versions,
    versionId,
    bookNameMap,
    navigateVerse,
    addHistoryEntry,
    onSelectVerse,
  ]);

  useEffect(() => {
    if (!isActive || shortcutsDisabled || !versionId) return;

    function handleGlobalKeyDown(event: globalThis.KeyboardEvent) {
      if (shortcutsConfig.presenterEnabled) {
        if (event.key === "PageDown") {
          event.preventDefault();
          navigateVerse(1);
          return;
        }
        if (event.key === "PageUp") {
          event.preventDefault();
          navigateVerse(-1);
          return;
        }
      }

      if (!shortcutsConfig.navEnabled) return;

      const hasModifier = event.ctrlKey || event.altKey || event.metaKey;
      if (!hasModifier && isEditableTarget(event.target)) return;

      if (matchesShortcut(event, shortcutsConfig.prevVerseShortcut)) {
        event.preventDefault();
        navigateVerse(-1);
      } else if (matchesShortcut(event, shortcutsConfig.nextVerseShortcut)) {
        event.preventDefault();
        navigateVerse(1);
      }
    }

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [shortcutsDisabled, versionId, shortcutsConfig, navigateVerse]);

  function toggleFavorite(entry: Omit<SavedVerseItem, "id">) {
    const id = buildVerseItemId(
      entry.versionId,
      entry.bookNumber,
      entry.chapter,
      entry.verseStart,
      entry.verseEnd
    );
    setFavorites((prev) => {
      if (prev.some((item) => item.id === id)) {
        return prev.filter((item) => item.id !== id);
      }
      return [{ ...entry, id }, ...prev];
    });
  }

  function applyBookSuggestion(book: BookMeta) {
    setSearchQuery(`${book.name} `);
    setIsSuggestionsOpen(false);
    setSearchError(null);
    searchInputRef.current?.focus();
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!isSuggestionsOpen || bookSuggestions.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveSuggestionIndex((prev) => (prev + 1) % bookSuggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveSuggestionIndex(
        (prev) => (prev - 1 + bookSuggestions.length) % bookSuggestions.length
      );
    } else if (event.key === "Tab") {
      event.preventDefault();
      applyBookSuggestion(bookSuggestions[activeSuggestionIndex]);
    } else if (event.key === "Enter" && !event.ctrlKey) {
      const parsed = parseBibleReference(searchQuery, books);
      if (!parsed) {
        event.preventDefault();
        applyBookSuggestion(bookSuggestions[activeSuggestionIndex]);
      }
    } else if (event.key === "Escape") {
      setIsSuggestionsOpen(false);
    }
  }

  async function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    setSearchError(null);
    setSearchResults(null);
    setIsSuggestionsOpen(false);

    const trimmed = searchQuery.trim();
    if (!trimmed || !versionId) return;

    const parsed = parseBibleReference(trimmed, books);
    if (parsed) {
      const availableChapters = await fetchChaptersForBook(
        versionId,
        parsed.bookNumber
      );
      if (!availableChapters.includes(parsed.chapter)) {
        setSearchError(
          "El capítulo solicitado no existe en el libro seleccionado."
        );
        return;
      }

      setBookNumber(parsed.bookNumber);
      setChapters(availableChapters);
      setChapterNumber(parsed.chapter);

      if (parsed.verseStart) {
        const endVerse = parsed.verseEnd ?? parsed.verseStart;
        setHighlightedRange({
          start: parsed.verseStart,
          end: endVerse,
        });

        const chapterRows = await fetchChapterVerses(
          versionId,
          parsed.bookNumber,
          parsed.chapter
        );
        const rangeRows = chapterRows.filter(
          (row) => row.verse >= parsed.verseStart! && row.verse <= endVerse
        );
        if (rangeRows.length > 0) {
          const bookName =
            bookNameMap.get(parsed.bookNumber) ?? `Libro ${parsed.bookNumber}`;
          const combinedText = rangeRows.map((row) => row.text).join(" ");
          addHistoryEntry({
            versionId,
            bookNumber: parsed.bookNumber,
            bookName,
            chapter: parsed.chapter,
            verseStart: parsed.verseStart,
            verseEnd: endVerse,
            previewText: combinedText,
          });
          onSelectVerse(
            {
              reference: formatReferenceLabel(
                bookName,
                parsed.chapter,
                parsed.verseStart,
                endVerse
              ),
              version_id: versionId,
              text: combinedText,
            },
            "click"
          );
        }
      } else {
        setHighlightedRange(null);
      }
      return;
    }

    const matches = await searchBibleText(versionId, trimmed, 50);
    if (matches.length === 0) {
      setSearchError(
        "No se encontraron versículos que coincidan con la búsqueda."
      );
      return;
    }
    setSearchResults(matches);
  }

  function handleSelectSearchResult(row: VerseRow) {
    setSearchResults(null);
    setBookNumber(row.book);
    setChapterNumber(row.chapter);
    handleSelectVerse(row);
  }

  function handleSelectSavedItem(item: SavedVerseItem) {
    setSearchResults(null);
    setSearchError(null);
    const activeVersion = versions.some((v) => v.id === item.versionId)
      ? item.versionId
      : versionId;
    if (activeVersion !== versionId) {
      setVersionId(activeVersion);
    }
    setBookNumber(item.bookNumber);
    setChapterNumber(item.chapter);
    setHighlightedRange({
      start: item.verseStart,
      end: item.verseEnd,
    });
    onSelectVerse(
      {
        reference: formatReferenceLabel(
          item.bookName,
          item.chapter,
          item.verseStart,
          item.verseEnd
        ),
        version_id: activeVersion,
        text: item.previewText,
      },
      "click"
    );
  }

  function handleRemoveSidebarItem(id: string) {
    if (sidebarTab === "history") {
      setHistory((prev) => prev.filter((item) => item.id !== id));
    } else {
      setFavorites((prev) => prev.filter((item) => item.id !== id));
    }
  }

  function handleChapterChange(nextChapter: number) {
    setChapterNumber(nextChapter);
    setHighlightedRange(null);
    setSearchResults(null);
  }

  if (loadingInit) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Cargando biblioteca bíblica...
      </div>
    );
  }

  if (versions.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-100 text-primary-600 dark:bg-primary-950 dark:text-primary-400">
          <BookOpen className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          No hay versiones descargadas
        </h1>
        <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
          Descarga una o más versiones de la Biblia para almacenarlas localmente
          en este equipo y consultarlas sin conexión a internet.
        </p>
        <button
          type="button"
          onClick={onOpenVersionManager}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
        >
          <Download className="h-4 w-4" />
          Descargar versiones
        </button>
      </div>
    );
  }

  const activeSidebarItems = sidebarTab === "history" ? history : favorites;

  return (
    <div className="flex h-full flex-col">
      <section className="border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-end gap-3.5">
          <form
            ref={searchBoxRef}
            onSubmit={handleSearchSubmit}
            autoComplete="off"
            className="relative min-w-[260px] flex-1"
          >
            <label
              htmlFor="bible-search-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Buscar cita o palabra
            </label>
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
              <input
                ref={searchInputRef}
                id="bible-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSuggestionsOpen(true);
                }}
                onFocus={() => setIsSuggestionsOpen(true)}
                onKeyDown={handleSearchKeyDown}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder=""
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-24 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
              />
              <button
                type="submit"
                className="absolute right-1.5 rounded-lg bg-primary-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
              >
                Buscar
              </button>
            </div>

            {isSuggestionsOpen && bookSuggestions.length > 0 && (
              <ul
                role="listbox"
                className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
              >
                {bookSuggestions.map((book, index) => {
                  const isActive = index === activeSuggestionIndex;
                  return (
                    <li key={book.number}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          applyBookSuggestion(book);
                        }}
                        onMouseEnter={() => setActiveSuggestionIndex(index)}
                        className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-sm transition-colors ${
                          isActive
                            ? "bg-primary-50 font-semibold text-primary-700 dark:bg-primary-950/60 dark:text-primary-300"
                            : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span>{book.name}</span>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {book.testament}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </form>

          <div className="w-52">
            <label
              htmlFor="bible-version-select"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Versión
            </label>
            <CustomSelect
              id="bible-version-select"
              value={versionId}
              options={versionOptions}
              onChange={setVersionId}
              searchable={true}
              searchLabel="Buscar versión de la Biblia"
              emptyText="No se encontraron versiones"
              size="md"
              ariaLabel="Versión de la Biblia"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Versículo
            </span>
            <div className="flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 p-1 shadow-xs dark:border-slate-700 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => navigateVerse(-1)}
                aria-label="Versículo anterior"
                className="inline-flex h-8 w-9 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-primary-100 hover:text-primary-700 dark:text-slate-200 dark:hover:bg-primary-950 dark:hover:text-primary-300"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigateVerse(1)}
                aria-label="Versículo siguiente"
                className="inline-flex h-8 w-9 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-primary-100 hover:text-primary-700 dark:text-slate-200 dark:hover:bg-primary-950 dark:hover:text-primary-300"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="w-24">
            <label
              htmlFor="bible-chapter-select"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Capítulo
            </label>
            <CustomSelect
              id="bible-chapter-select"
              value={String(chapterNumber)}
              options={chapterOptions}
              onChange={(nextChapter) =>
                handleChapterChange(Number(nextChapter))
              }
              emptyText="Sin capítulos"
              size="md"
              ariaLabel="Capítulo"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 p-1 shadow-xs dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setFontSize((size) => Math.max(14, size - 2))}
              aria-label="Reducir tamaño de texto"
              className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-[2.5rem] text-center text-xs font-semibold text-slate-700 dark:text-slate-300">
              {fontSize}px
            </span>
            <button
              type="button"
              onClick={() => setFontSize((size) => Math.min(44, size + 2))}
              aria-label="Aumentar tamaño de texto"
              className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {searchError && (
          <p className="mt-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">
            {searchError}
          </p>
        )}
      </section>

      <div className="flex flex-1 overflow-hidden">
        {isSidebarOpen ? (
          <aside className="flex w-72 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
              <div className="inline-flex flex-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setSidebarTab("history")}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                    sidebarTab === "history"
                      ? "bg-white text-primary-700 shadow-xs dark:bg-slate-800 dark:text-primary-300"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Historial
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab("favorites")}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                    sidebarTab === "favorites"
                      ? "bg-white text-primary-700 shadow-xs dark:bg-slate-800 dark:text-primary-300"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <Star className="h-3.5 w-3.5" />
                  Favoritos
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsSidebarOpen(false)}
                aria-label="Esconder barra lateral"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>

            {sidebarTab === "history" && history.length > 0 && (
              <div className="flex justify-end border-b border-slate-100 px-3 py-1.5 dark:border-slate-800/70">
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                  Limpiar historial
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-2.5">
              {activeSidebarItems.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {sidebarTab === "history"
                    ? "Los versículos que selecciones aparecerán aquí para navegar rápidamente."
                    : "Marca versículos con la estrella para guardarlos como favoritos."}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {activeSidebarItems.map((item) => {
                    const isCurrent =
                      item.bookNumber === bookNumber &&
                      item.chapter === chapterNumber &&
                      highlightedRange?.start === item.verseStart &&
                      highlightedRange?.end === item.verseEnd;

                    const isFav = favoriteIds.has(item.id);
                    const referenceLabel = formatReferenceLabel(
                      item.bookName,
                      item.chapter,
                      item.verseStart,
                      item.verseEnd
                    );

                    return (
                      <div
                        key={item.id}
                        className={`group relative rounded-xl border transition-colors ${
                          isCurrent
                            ? "border-primary-300 bg-primary-50/70 dark:border-primary-700 dark:bg-primary-950/50"
                            : "border-transparent hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-800 dark:hover:bg-slate-950"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSavedItem(item)}
                          className="w-full px-3 py-2.5 pr-14 text-left"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-bold text-primary-700 dark:text-primary-300">
                              {referenceLabel}
                            </span>
                            <span className="shrink-0 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              {item.versionId}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                            {item.previewText}
                          </p>
                        </button>

                        <div className="absolute right-1.5 top-2 flex items-center gap-0.5">
                          {sidebarTab === "history" && (
                            <button
                              type="button"
                              onClick={() => toggleFavorite(item)}
                              aria-label={
                                isFav
                                  ? `Quitar ${referenceLabel} de favoritos`
                                  : `Guardar ${referenceLabel} en favoritos`
                              }
                              className={`rounded-md p-1 transition-colors ${
                                isFav
                                  ? "text-amber-500"
                                  : "text-slate-400 opacity-0 hover:bg-slate-200 hover:text-amber-500 focus-visible:opacity-100 group-hover:opacity-100 dark:hover:bg-slate-800"
                              }`}
                            >
                              <Star
                                className="h-3.5 w-3.5"
                                fill={isFav ? "currentColor" : "none"}
                              />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveSidebarItem(item.id)}
                            aria-label={`Quitar ${referenceLabel}`}
                            className="rounded-md p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-200 hover:text-slate-700 focus-visible:opacity-100 group-hover:opacity-100 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        ) : (
          <div className="flex w-11 shrink-0 flex-col items-center border-r border-slate-200 bg-white pt-3 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Mostrar panel de historial y favoritos"
              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-primary-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-primary-400"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-4xl">
            {searchResults ? (
              <div>
                <div className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 px-8 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Resultados de búsqueda ({searchResults.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSearchResults(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <X className="h-3.5 w-3.5" />
                      Volver al capítulo
                    </button>
                  </div>
                </div>
                <div className="space-y-2.5 px-8 py-6">
                  {searchResults.map((row) => (
                    <button
                      key={`${row.book}-${row.chapter}-${row.verse}`}
                      type="button"
                      onClick={() => handleSelectSearchResult(row)}
                      className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-primary-400 hover:bg-primary-50/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-primary-500 dark:hover:bg-primary-950/30"
                    >
                      <p className="text-xs font-bold text-primary-600 dark:text-primary-400">
                        {bookNameMap.get(row.book) ?? `Libro ${row.book}`}{" "}
                        {row.chapter}:{row.verse}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                        {row.text}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 px-8 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div>
                      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                        {currentBook?.name ?? ""} {chapterNumber}
                      </h1>
                      {currentVersion && (
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {currentVersion.name} ({currentVersion.id})
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-8 py-6">
                  {loadingVerses ? (
                  <div className="flex items-center justify-center py-12 text-sm text-slate-500 dark:text-slate-400">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Cargando capítulo...
                  </div>
                ) : (
                  <div className="space-y-3">
                    {verses.map((verseItem) => {
                      const isHighlighted =
                        highlightedRange !== null &&
                        verseItem.verse >= highlightedRange.start &&
                        verseItem.verse <= highlightedRange.end;

                      const verseId = buildVerseItemId(
                        versionId,
                        verseItem.book,
                        verseItem.chapter,
                        verseItem.verse,
                        verseItem.verse
                      );
                      const isFav = favoriteIds.has(verseId);
                      const bookName =
                        bookNameMap.get(verseItem.book) ??
                        `Libro ${verseItem.book}`;

                      return (
                        <div
                          key={verseItem.verse}
                          ref={(el) => {
                            verseRefs.current[verseItem.verse] = el;
                          }}
                          className={`group flex items-start justify-between gap-3 rounded-xl px-4 py-3 transition-colors ${
                            isHighlighted
                              ? "border-l-4 border-primary-600 bg-primary-50 text-slate-950 dark:border-primary-400 dark:bg-primary-950/60 dark:text-white"
                              : "text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                          }`}
                        >
                          <p
                            onClick={() => handleSelectVerse(verseItem)}
                            style={{ fontSize: `${fontSize}px` }}
                            className="flex-1 cursor-pointer leading-relaxed"
                          >
                            <span className="mr-2 align-super text-xs font-bold text-primary-600 dark:text-primary-400">
                              {verseItem.verse}
                            </span>
                            {verseItem.text}
                          </p>

                          <button
                            type="button"
                            onClick={() =>
                              toggleFavorite({
                                versionId,
                                bookNumber: verseItem.book,
                                bookName,
                                chapter: verseItem.chapter,
                                verseStart: verseItem.verse,
                                verseEnd: verseItem.verse,
                                previewText: verseItem.text,
                              })
                            }
                            aria-label={
                              isFav
                                ? "Quitar de favoritos"
                                : "Guardar en favoritos"
                            }
                            className={`mt-1 shrink-0 rounded-lg p-1.5 transition-all ${
                              isFav
                                ? "text-amber-500"
                                : "text-slate-400 opacity-0 hover:bg-slate-200 hover:text-amber-500 focus-visible:opacity-100 group-hover:opacity-100 dark:hover:bg-slate-800"
                            }`}
                          >
                            <Star
                              className="h-4 w-4"
                              fill={isFav ? "currentColor" : "none"}
                            />
                          </button>
                        </div>
                      );
                    })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
