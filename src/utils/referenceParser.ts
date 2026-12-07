import { BookMeta } from "../services/bibleService";

export interface ParsedReference {
  bookNumber: number;
  chapter: number;
  verseStart?: number;
  verseEnd?: number;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function parseBibleReference(
  query: string,
  books: BookMeta[]
): ParsedReference | null {
  const cleaned = query.trim();
  if (!cleaned) return null;

  const match = cleaned.match(/^(.+?)\s+(\d+)(?::(\d+)(?:-(\d+))?)?$/);
  if (!match) return null;

  const rawBook = normalizeText(match[1]);
  const chapter = Number(match[2]);
  const verseStart = match[3] ? Number(match[3]) : undefined;
  const verseEnd = match[4] ? Number(match[4]) : verseStart;

  const matchedBook = books.find((book) => {
    const normalizedName = normalizeText(book.name);
    if (normalizedName === rawBook || normalizedName.startsWith(rawBook)) {
      return true;
    }
    return book.aliases.some((alias) => normalizeText(alias) === rawBook);
  });

  if (!matchedBook) return null;

  return {
    bookNumber: matchedBook.number,
    chapter,
    verseStart,
    verseEnd,
  };
}
