import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Minus, Plus, Search } from "lucide-react";
import { SAMPLE_BIBLE_VERSIONS } from "../data/sampleBible";
import { parseBibleReference } from "../utils/referenceParser";

export function BibleViewer() {
  const [versionId, setVersionId] = useState(SAMPLE_BIBLE_VERSIONS[0].id);
  const [bookId, setBookId] = useState(SAMPLE_BIBLE_VERSIONS[0].books[0].id);
  const [chapterNumber, setChapterNumber] = useState(
    SAMPLE_BIBLE_VERSIONS[0].books[0].chapters[0].chapter
  );
  const [highlightedRange, setHighlightedRange] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState(20);

  const verseRefs = useRef<Record<number, HTMLParagraphElement | null>>({});

  const currentVersion = useMemo(
    () =>
      SAMPLE_BIBLE_VERSIONS.find((v) => v.id === versionId) ??
      SAMPLE_BIBLE_VERSIONS[0],
    [versionId]
  );

  const currentBook = useMemo(
    () =>
      currentVersion.books.find((b) => b.id === bookId) ??
      currentVersion.books[0],
    [currentVersion, bookId]
  );

  const currentChapter = useMemo(
    () =>
      currentBook.chapters.find((c) => c.chapter === chapterNumber) ??
      currentBook.chapters[0],
    [currentBook, chapterNumber]
  );

  useEffect(() => {
    if (highlightedRange) {
      const target = verseRefs.current[highlightedRange.start];
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedRange, bookId, chapterNumber]);

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    setSearchError(null);

    const parsed = parseBibleReference(searchQuery, currentVersion.books);
    if (!parsed) {
      setSearchError("No se encontró la cita en los libros cargados.");
      return;
    }

    const matchedBook = currentVersion.books.find((b) => b.id === parsed.bookId);
    const matchedChapter = matchedBook?.chapters.find(
      (c) => c.chapter === parsed.chapter
    );

    if (!matchedBook || !matchedChapter) {
      setSearchError("El capítulo solicitado no está disponible en esta versión.");
      return;
    }

    setBookId(matchedBook.id);
    setChapterNumber(matchedChapter.chapter);

    if (parsed.verseStart) {
      setHighlightedRange({
        start: parsed.verseStart,
        end: parsed.verseEnd ?? parsed.verseStart,
      });
    } else {
      setHighlightedRange(null);
    }
  }

  function handleBookChange(nextBookId: string) {
    setBookId(nextBookId);
    const nextBook = currentVersion.books.find((b) => b.id === nextBookId);
    if (nextBook && nextBook.chapters.length > 0) {
      setChapterNumber(nextBook.chapters[0].chapter);
    }
    setHighlightedRange(null);
  }

  function handleChapterChange(nextChapter: number) {
    setChapterNumber(nextChapter);
    setHighlightedRange(null);
  }

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-end gap-4">
          <form onSubmit={handleSearchSubmit} className="min-w-[260px] flex-1">
            <label
              htmlFor="bible-search-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Buscar cita bíblica
            </label>
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
              <input
                id="bible-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder=""
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-24 text-sm text-slate-900 shadow-sm transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
              />
              <button
                type="submit"
                className="absolute right-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                Buscar
              </button>
            </div>
          </form>

          <div className="w-48">
            <label
              htmlFor="bible-version-select"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Versión
            </label>
            <select
              id="bible-version-select"
              value={versionId}
              onChange={(e) => setVersionId(e.target.value)}
              className="w-full appearance-none rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-sm transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
            >
              {SAMPLE_BIBLE_VERSIONS.map((version) => (
                <option key={version.id} value={version.id}>
                  {version.id} — {version.name}
                </option>
              ))}
            </select>
          </div>

          <div className="w-40">
            <label
              htmlFor="bible-book-select"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Libro
            </label>
            <select
              id="bible-book-select"
              value={currentBook.id}
              onChange={(e) => handleBookChange(e.target.value)}
              className="w-full appearance-none rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-sm transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
            >
              {currentVersion.books.map((book) => (
                <option key={book.id} value={book.id}>
                  {book.name}
                </option>
              ))}
            </select>
          </div>

          <div className="w-28">
            <label
              htmlFor="bible-chapter-select"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Capítulo
            </label>
            <select
              id="bible-chapter-select"
              value={currentChapter.chapter}
              onChange={(e) => handleChapterChange(Number(e.target.value))}
              className="w-full appearance-none rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-sm transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
            >
              {currentBook.chapters.map((chapter) => (
                <option key={chapter.chapter} value={chapter.chapter}>
                  {chapter.chapter}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 p-1 shadow-sm dark:border-slate-700 dark:bg-slate-950">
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
              onClick={() => setFontSize((size) => Math.min(40, size + 2))}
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
      </header>

      <main className="flex-1 overflow-y-auto px-8 py-8">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {currentBook.name} {currentChapter.chapter}
                </h1>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {currentVersion.name} ({currentVersion.id})
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {currentChapter.verses.map((verseItem) => {
              const isHighlighted =
                highlightedRange !== null &&
                verseItem.verse >= highlightedRange.start &&
                verseItem.verse <= highlightedRange.end;

              return (
                <p
                  key={verseItem.verse}
                  ref={(el) => {
                    verseRefs.current[verseItem.verse] = el;
                  }}
                  onClick={() =>
                    setHighlightedRange({
                      start: verseItem.verse,
                      end: verseItem.verse,
                    })
                  }
                  style={{ fontSize: `${fontSize}px` }}
                  className={`cursor-pointer rounded-xl px-4 py-3 leading-relaxed transition-colors ${
                    isHighlighted
                      ? "border-l-4 border-indigo-600 bg-indigo-50 text-slate-950 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-white"
                      : "text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                  }`}
                >
                  <span className="mr-2 align-super text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {verseItem.verse}
                  </span>
                  {verseItem.text}
                </p>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
