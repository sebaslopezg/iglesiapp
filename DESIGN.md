# Design System — IglesiApp

## Typography
- **Font Family**: Always `sans-serif` (`Inter`, `Segoe UI`, `system-ui`, `-apple-system`, `sans-serif`). Never use serif or monospace fonts for UI copy or scripture display.
- **Scale**:
  - App title / Header: `text-lg font-semibold tracking-tight`
  - Scripture reference heading: `text-2xl font-bold tracking-tight`
  - Scripture verse text: `text-lg leading-relaxed` (scalable for projection/reading)
  - Verse numbers: `text-xs font-semibold align-super mr-1.5`
  - Controls & Labels: `text-sm font-medium`

## Color Palette & Theme
The application supports **Light Mode** and **Dark Mode** via Tailwind's `dark` class strategy, plus selectable **Primary Accent Colors** based on Adventist Identity guidelines (`emperor`, `denim`, `ming`, `earth`, `campfire`, `grapevine`, `tree-frog`, `warm`, `cool`) via `data-primary` CSS custom properties (`primary-*` tokens), all persisted in `localStorage`.

### Light Mode
- Background canvas: `bg-slate-50`
- Surface / Cards / Header: `bg-white`
- Primary text: `text-slate-900`
- Secondary text: `text-slate-500`
- Borders: `border-slate-200`
- Accent / Primary action: `bg-primary-600 hover:bg-primary-700 text-white`
- Highlighted verse: `bg-primary-50 border-l-4 border-primary-600`

### Dark Mode
- Background canvas: `dark:bg-slate-950`
- Surface / Cards / Header: `dark:bg-slate-900`
- Primary text: `dark:text-slate-100`
- Secondary text: `dark:text-slate-400`
- Borders: `dark:border-slate-800`
- Accent / Primary action: `dark:bg-primary-500 dark:hover:bg-primary-400 dark:text-white`
- Highlighted verse: `dark:bg-primary-950/60 dark:border-l-4 dark:border-primary-400`

## Form Controls & Inputs
- **Never** leave `<input>`, `<select>`, or `<textarea>` with default browser styling.
- Every input must include:
  - Rounded corners (`rounded-xl` or `rounded-lg`)
  - Explicit border and subtle shadow (`border border-slate-300 dark:border-slate-700 shadow-sm`)
  - Surface background (`bg-white dark:bg-slate-900`)
  - Clear focus ring (`focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500`)
  - Smooth transitions (`transition-colors`)
  - Proper padding and optional leading/trailing icons.
- **Placeholders**: Always empty (`placeholder=""`). Never include example text inside placeholders; use external `<label>` elements instead.

## Layout & Spacing
- Full-viewport desktop layout (`h-screen overflow-hidden flex flex-col`) without a sidebar, maximizing horizontal space for scripture and hymnal content.
- Compact top bar (`h-14`) with a small segmented switcher on the top-left (**Biblia** / **Himnario**) and utility actions on the top-right (Version Manager, Updater, Theme Toggle).
- Generous breathing room (`p-6`, `gap-4`) so operators can quickly scan and click during live church services.
