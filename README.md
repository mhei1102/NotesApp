# NotesApp

A handwriting notes app that runs in the browser, designed for iPad with Apple Pencil. It also works with a mouse. Notes are stored on your device (IndexedDB); there is no account and no server.

The interface is currently in Cantonese (Traditional Chinese).

## Features

- Pens, highlighter, eraser, shapes, lasso, text boxes, images, tape and laser pointer
- Notebooks, folders, covers, bookmarks, tabs and trash
- Paper templates and page sizes, plus custom templates from a PDF page or image
- PDF import, annotation and export
- Search across titles, typed text and PDF text (not handwriting)
- Backup to a file and restore
- Works offline once loaded from a production build over HTTPS or localhost

## Status

Early, personal project. The automated tests pass, and features have been tried in desktop Chrome. Many iPad and Apple Pencil behaviours have not been verified yet. Notes live in browser storage, so keep backups.

## Run

```
npm install
npm run dev
npm test
npm run build
```

## Code layout

- `src/ink/` ink engine (no React)
- `src/ui/` React screens
- `src/store/` storage, saving and backup
- `src/pdf/` PDF import, rendering and export
- `src/search/` text search
- `src/model/` data types and paper definitions
- `tools/` Vite plugins and icon script

Built with help from Claude Code.

## License

MIT
