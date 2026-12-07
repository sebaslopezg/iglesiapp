import { invoke } from "@tauri-apps/api/core";

export interface BookMeta {
  number: number;
  code: string;
  name: string;
  testament: string;
  aliases: string[];
}

export interface CatalogEntry {
  id: string;
  name: string;
  language: string;
  download_url: string | null;
  installed: boolean;
  verse_count: number;
}

export interface VersionInfo {
  id: string;
  name: string;
  language: string;
  verse_count: number;
}

export interface VerseRow {
  book: number;
  chapter: number;
  verse: number;
  text: string;
}

export function fetchBibleBooks(): Promise<BookMeta[]> {
  return invoke<BookMeta[]>("get_bible_books");
}

export function fetchBibleCatalog(): Promise<CatalogEntry[]> {
  return invoke<CatalogEntry[]>("get_bible_catalog");
}

export function fetchInstalledVersions(): Promise<VersionInfo[]> {
  return invoke<VersionInfo[]>("get_installed_versions");
}

export function fetchChaptersForBook(
  versionId: string,
  book: number
): Promise<number[]> {
  return invoke<number[]>("get_chapters_for_book", {
    versionId,
    book,
  });
}

export function fetchChapterVerses(
  versionId: string,
  book: number,
  chapter: number
): Promise<VerseRow[]> {
  return invoke<VerseRow[]>("get_chapter_verses", {
    versionId,
    book,
    chapter,
  });
}

export function searchBibleText(
  versionId: string,
  query: string,
  limit = 50
): Promise<VerseRow[]> {
  return invoke<VerseRow[]>("search_bible_text", {
    versionId,
    query,
    limit,
  });
}

export function downloadBibleVersion(
  versionId: string,
  versionName: string,
  language: string
): Promise<VersionInfo> {
  return invoke<VersionInfo>("download_bible_version", {
    versionId,
    versionName,
    language,
  });
}

export function importBibleJson(
  filePath: string,
  versionId: string,
  versionName: string,
  language: string
): Promise<VersionInfo> {
  return invoke<VersionInfo>("import_bible_json", {
    filePath,
    versionId,
    versionName,
    language,
  });
}

export function deleteBibleVersion(versionId: string): Promise<void> {
  return invoke<void>("delete_bible_version", { versionId });
}
