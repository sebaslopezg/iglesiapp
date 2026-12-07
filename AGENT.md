# Agent Preferences

## Code Style & Conventions
- Use few comments; keep code self-explanatory and only comment non-obvious logic.
- Write all comments, variable names, function names, types, and identifiers in English.
- Never put example values in HTML input placeholders; always leave `placeholder=""` (empty) or omit it.
- Keep UI labels and user-facing text in Spanish unless otherwise specified.

## Architecture & Stack
- Desktop framework: Tauri v2 with Rust backend.
- Frontend: React + TypeScript + Vite + Tailwind CSS.
- Follow the visual and styling standards defined in `DESIGN.md`.
- Prefer offline-first local data storage (SQLite / local JSON) so the app works reliably without internet on the church computer.
