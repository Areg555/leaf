# Leaf — local React + Flask web app

A local-first book reader based on the supplied Leaf HTML design and Book Reading App PRD. The frontend is a real React + TypeScript app using Vite. Flask provides an API; it does not receive book contents, personal reading history, or bookmarks. There are no user accounts or cross-device synchronization in this version.

## Requirements

- Python 3.10 or newer
- Node.js 22.12+ (or Node 20.19+)
- npm and an internet connection for the first installation
- A recent browser

## Run locally (two terminals)

Extract the zip and open the **Leaf** folder in VS Code. Use the following commands from the Leaf folder.

### Terminal 1 — backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 app.py
```

The Flask API is now at `http://127.0.0.1:5000`. Visit `/api/health` to check it. Keep this terminal open. On later launches, you only need to activate the existing `.venv` and run `python3 app.py`.

### Terminal 2 — frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api` requests to Flask on port 5000, so no CORS configuration is needed. On subsequent launches, `npm run dev` is enough after dependencies are installed.

To stop either server, press Ctrl+C. The browser stores books by origin: keep using `http://localhost:5173`, not a different hostname or port, to see the same library.

## Structure

```
Leaf/
  backend/
    app.py               # Flask routes and app factory
    config.py            # limits, port, feature configuration
    models.py            # typed API request and response models
    requirements.txt
    gunicorn.conf.py     # optional production settings
    load_test.py         # optional API load-test utility
    tests/test_api.py
  frontend/
    index.html
    package.json
    vite.config.ts
    tsconfig.json
    public/leaf.svg
    src/
      main.tsx
      App.tsx
      index.css
      api.ts
      types.ts
      reading.ts
      samples.ts
      storage.ts
      components/
        Shared.tsx
        Screens.tsx
        Reader.tsx
    scripts/
      copy-pdf-assets.mjs
    tests/
      reading.test.mjs
```

## Implemented features

Original Leaf layout, sample TXT books, book importing and searching, PDF/TXT reader, PDF zoom and TXT font/spacing controls, light/dark/sepia reader themes, bookmarks, saved position, daily goals and 7/30/100-day milestones. Imported files are capped at 100 MB per file by default (adjust `LEAF_MAX_UPLOAD_BYTES` on the backend). PDF pages render on demand using the installed PDF.js worker, not on Flask. Reading time counts when an open book is loaded and the tab is visible and focused; it is an estimate, not proof of attention. Password-protected or corrupt PDFs may not open. Scanned documents are displayed as images when PDF.js supports them; OCR is not implemented. Reading position and streaks are local browser data. Deleting site data removes the local library and progress. Multiple devices, accounts, database-backed synchronization, and importing data from the old standalone HTML are not included.

## Testing

After installing dependencies:

```bash
# in backend, with virtual environment active
python3 -m unittest discover -s tests -v
```

```bash
# in frontend
npm test
npm run typecheck
npm run build
```

Manual check: open the sample book, advance a page, bookmark it, return to the library, reopen it, and reload the browser. Confirm the page and bookmark are restored. Import a TXT and a PDF; change reader settings; set a five-minute goal and keep the reader in the focused tab until the goal completes. Confirm the current/longest streak and milestone screen update. Test desktop and mobile widths. Test with Flask running and check Settings > Flask backend shows connected. Try invalid and oversized files.

## Later hosting and 1,000-user target

No hosting is needed now. The server is stateless: it returns config and validates file metadata, while PDF rendering and storage are performed by each user's browser. This avoids per-user file transfer/storage load. The Flask development server is not suitable for production. If hosting later on Linux/macOS, first run `npm run build` in frontend; Flask can serve the generated `frontend/dist` directory. Start a production WSGI server (from backend, virtual environment active):

```bash
gunicorn -c gunicorn.conf.py app:app
```

Put a reverse proxy with HTTPS and caching in front of Gunicorn. The example worker/thread counts are starting values, not capacity guarantees. Test only your own running server:

```bash
python3 load_test.py --requests 1000 --concurrency 50
```

This tests 1,000 requests at up to 50 concurrent requests, not 1,000 simultaneous users. A real deployment must be tested on its actual hardware using a realistic arrival rate, peak traffic and static asset workload. If accounts or cloud storage are added, introduce authenticated server-side models and PostgreSQL, plus object storage for books, rather than relying on this local-first design.

## Verification in the build environment

Python syntax and API model validation were checked. TypeScript sources were transpiled for syntax checking and the dependency-free reading logic was tested. Full Flask integration tests and the Vite typecheck/build could not be run here because package downloads were blocked by DNS. First-run installation needs internet access. No browser or 1,000-user load test has been completed.
