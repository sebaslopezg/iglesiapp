use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize)]
pub struct CatalogEntry {
    pub id: String,
    pub name: String,
    pub language: String,
    pub download_url: Option<String>,
    pub installed: bool,
    pub verse_count: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct VersionInfo {
    pub id: String,
    pub name: String,
    pub language: String,
    pub verse_count: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct VerseRow {
    pub book: i32,
    pub chapter: i32,
    pub verse: i32,
    pub text: String,
}

#[derive(Debug, Deserialize)]
pub struct RemoteLanguageGroup {
    pub language: String,
    pub translations: Vec<RemoteTranslation>,
}

#[derive(Debug, Deserialize)]
pub struct RemoteTranslation {
    pub short_name: String,
    pub full_name: String,
}

#[derive(Debug, Deserialize)]
struct BollsVerse {
    book: i32,
    chapter: i32,
    verse: i32,
    text: String,
}

#[derive(Debug, Deserialize)]
struct BodrukBook {
    chapters: Vec<Vec<String>>,
}

struct BuiltinCatalogItem {
    id: &'static str,
    name: &'static str,
    language: &'static str,
}

pub const BOLLS_LANGUAGES_URL: &str =
    "https://bolls.life/static/bolls/app/views/languages.json";

const BUILTIN_FALLBACK_CATALOG: &[BuiltinCatalogItem] = &[
    BuiltinCatalogItem { id: "RV1960", name: "Reina-Valera 1960", language: "Español" },
    BuiltinCatalogItem { id: "NTV", name: "Nueva Traducción Viviente", language: "Español" },
    BuiltinCatalogItem { id: "LBLA", name: "La Biblia de las Américas", language: "Español" },
    BuiltinCatalogItem { id: "PDT", name: "Palabra de Dios para Todos", language: "Español" },
    BuiltinCatalogItem { id: "BTX3", name: "La Biblia Textual 3ra Edición", language: "Español" },
    BuiltinCatalogItem { id: "RV2004", name: "Reina Valera Gómez 2004", language: "Español" },
    BuiltinCatalogItem { id: "KJV", name: "King James Version", language: "English" },
];

pub fn translation_download_url(version_id: &str) -> String {
    format!("https://bolls.life/static/translations/{version_id}.json")
}

pub fn open_db(db_path: &PathBuf) -> Result<Connection, String> {
    if let Some(parent) = db_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create data directory: {e}"))?;
    }

    let conn = Connection::open(db_path).map_err(|e| format!("Failed to open database: {e}"))?;
    conn.execute_batch(
        "PRAGMA foreign_keys = ON;
         PRAGMA journal_mode = WAL;
         CREATE TABLE IF NOT EXISTS versions (
             id TEXT PRIMARY KEY,
             name TEXT NOT NULL,
             language TEXT NOT NULL,
             source TEXT NOT NULL,
             verse_count INTEGER NOT NULL DEFAULT 0,
             installed_at INTEGER NOT NULL
         );
         CREATE TABLE IF NOT EXISTS verses (
             version_id TEXT NOT NULL,
             book INTEGER NOT NULL,
             chapter INTEGER NOT NULL,
             verse INTEGER NOT NULL,
             text TEXT NOT NULL,
             PRIMARY KEY (version_id, book, chapter, verse),
             FOREIGN KEY (version_id) REFERENCES versions(id) ON DELETE CASCADE
         );
         CREATE INDEX IF NOT EXISTS idx_verses_lookup
             ON verses(version_id, book, chapter);",
    )
    .map_err(|e| format!("Failed to initialize schema: {e}"))?;

    Ok(conn)
}

pub fn build_catalog(
    conn: &Connection,
    remote_groups: Option<Vec<RemoteLanguageGroup>>,
) -> Result<Vec<CatalogEntry>, String> {
    let mut stmt = conn
        .prepare("SELECT id, name, language, verse_count FROM versions ORDER BY name ASC")
        .map_err(|e| e.to_string())?;

    let installed_rows = stmt
        .query_map([], |row| {
            Ok(VersionInfo {
                id: row.get(0)?,
                name: row.get(1)?,
                language: row.get(2)?,
                verse_count: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut installed_map: HashMap<String, VersionInfo> = HashMap::new();
    for row in installed_rows {
        let info = row.map_err(|e| e.to_string())?;
        installed_map.insert(info.id.clone(), info);
    }

    let mut catalog: Vec<CatalogEntry> = Vec::new();

    if let Some(groups) = remote_groups {
        for group in groups {
            for item in group.translations {
                let installed_info = installed_map.remove(&item.short_name);
                catalog.push(CatalogEntry {
                    download_url: Some(translation_download_url(&item.short_name)),
                    id: item.short_name,
                    name: item.full_name,
                    language: group.language.clone(),
                    installed: installed_info.is_some(),
                    verse_count: installed_info.map(|v| v.verse_count).unwrap_or(0),
                });
            }
        }
    } else {
        for item in BUILTIN_FALLBACK_CATALOG {
            let installed_info = installed_map.remove(item.id);
            catalog.push(CatalogEntry {
                id: item.id.to_string(),
                name: item.name.to_string(),
                language: item.language.to_string(),
                download_url: Some(translation_download_url(item.id)),
                installed: installed_info.is_some(),
                verse_count: installed_info.map(|v| v.verse_count).unwrap_or(0),
            });
        }
    }

    for (_, custom) in installed_map {
        catalog.push(CatalogEntry {
            id: custom.id,
            name: custom.name,
            language: custom.language,
            download_url: None,
            installed: true,
            verse_count: custom.verse_count,
        });
    }

    Ok(catalog)
}

pub fn get_installed_versions(conn: &Connection) -> Result<Vec<VersionInfo>, String> {
    let mut stmt = conn
        .prepare("SELECT id, name, language, verse_count FROM versions ORDER BY name ASC")
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            Ok(VersionInfo {
                id: row.get(0)?,
                name: row.get(1)?,
                language: row.get(2)?,
                verse_count: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn get_chapters_for_book(
    conn: &Connection,
    version_id: &str,
    book: i32,
) -> Result<Vec<i32>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT DISTINCT chapter FROM verses
             WHERE version_id = ?1 AND book = ?2
             ORDER BY chapter ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![version_id, book], |row| row.get(0))
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn get_chapter_verses(
    conn: &Connection,
    version_id: &str,
    book: i32,
    chapter: i32,
) -> Result<Vec<VerseRow>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT book, chapter, verse, text FROM verses
             WHERE version_id = ?1 AND book = ?2 AND chapter = ?3
             ORDER BY verse ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![version_id, book, chapter], |row| {
            Ok(VerseRow {
                book: row.get(0)?,
                chapter: row.get(1)?,
                verse: row.get(2)?,
                text: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn search_verses(
    conn: &Connection,
    version_id: &str,
    query: &str,
    limit: i64,
) -> Result<Vec<VerseRow>, String> {
    let pattern = format!("%{}%", query.trim());
    let mut stmt = conn
        .prepare(
            "SELECT book, chapter, verse, text FROM verses
             WHERE version_id = ?1 AND text LIKE ?2
             ORDER BY book ASC, chapter ASC, verse ASC
             LIMIT ?3",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![version_id, pattern, limit], |row| {
            Ok(VerseRow {
                book: row.get(0)?,
                chapter: row.get(1)?,
                verse: row.get(2)?,
                text: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn delete_version(conn: &Connection, version_id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM versions WHERE id = ?1", params![version_id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn sanitize_verse_text(raw: &str) -> String {
    let mut cleaned = String::with_capacity(raw.len());
    let mut chars = raw.chars().peekable();
    let mut in_strong_tag = false;
    let mut in_html_tag = false;

    while let Some(ch) = chars.next() {
        if ch == '<' {
            let mut tag = String::new();
            while let Some(&next_ch) = chars.peek() {
                chars.next();
                if next_ch == '>' {
                    break;
                }
                tag.push(next_ch);
            }
            let normalized = tag.trim().to_ascii_lowercase();
            if normalized == "s" {
                in_strong_tag = true;
            } else if normalized == "/s" {
                in_strong_tag = false;
            } else if normalized == "br" || normalized == "br/" || normalized == "/p" {
                if !cleaned.ends_with(' ') && !cleaned.is_empty() {
                    cleaned.push(' ');
                }
            }
            in_html_tag = false;
            continue;
        }

        if !in_strong_tag && !in_html_tag {
            cleaned.push(ch);
        }
    }

    cleaned
        .replace("&nbsp;", " ")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&amp;", "&")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn parse_verses_from_json(json_str: &str) -> Result<Vec<VerseRow>, String> {
    let trimmed = json_str.trim_start_matches('\u{feff}').trim();

    if let Ok(bolls_verses) = serde_json::from_str::<Vec<BollsVerse>>(trimmed) {
        if !bolls_verses.is_empty() {
            return Ok(bolls_verses
                .into_iter()
                .map(|v| VerseRow {
                    book: v.book,
                    chapter: v.chapter,
                    verse: v.verse,
                    text: sanitize_verse_text(&v.text),
                })
                .collect());
        }
    }

    if let Ok(bodruk_books) = serde_json::from_str::<Vec<BodrukBook>>(trimmed) {
        if !bodruk_books.is_empty() {
            let mut verses = Vec::with_capacity(31200);
            for (book_idx, book) in bodruk_books.into_iter().enumerate() {
                let book_num = (book_idx + 1) as i32;
                for (chap_idx, chapter) in book.chapters.into_iter().enumerate() {
                    let chap_num = (chap_idx + 1) as i32;
                    for (verse_idx, text) in chapter.into_iter().enumerate() {
                        verses.push(VerseRow {
                            book: book_num,
                            chapter: chap_num,
                            verse: (verse_idx + 1) as i32,
                            text: sanitize_verse_text(&text),
                        });
                    }
                }
            }
            return Ok(verses);
        }
    }

    Err("Unsupported Bible JSON format.".to_string())
}

pub fn store_version(
    conn: &mut Connection,
    version_id: &str,
    name: &str,
    language: &str,
    source: &str,
    verses: &[VerseRow],
) -> Result<VersionInfo, String> {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);

    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM verses WHERE version_id = ?1", params![version_id])
        .map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT OR REPLACE INTO versions (id, name, language, source, verse_count, installed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![version_id, name, language, source, verses.len() as i64, timestamp],
    )
    .map_err(|e| e.to_string())?;

    {
        let mut stmt = tx
            .prepare(
                "INSERT OR REPLACE INTO verses (version_id, book, chapter, verse, text)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
            )
            .map_err(|e| e.to_string())?;

        for row in verses {
            stmt.execute(params![version_id, row.book, row.chapter, row.verse, row.text])
                .map_err(|e| e.to_string())?;
        }
    }

    tx.commit().map_err(|e| e.to_string())?;

    Ok(VersionInfo {
        id: version_id.to_string(),
        name: name.to_string(),
        language: language.to_string(),
        verse_count: verses.len() as i64,
    })
}
