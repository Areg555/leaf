# Leaf — local React + Flask web app

Leaf is a React and Flask book reader for PDF and TXT files. Register with a username and password to save your library, reading progress, bookmarks, preferences, and streaks in your account. You can open the same library from another browser connected to the same Leaf server.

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

Choose **Create an account** to register, or **Continue as guest** to use the browser library. If you used Leaf before accounts were added, open guest mode at the original hostname and port to access your existing books and reading history. Guest data stays in the browser where it was created. You can upload the original files again from inside your account.

To stop either server, press Ctrl+C. Account data is stored in `backend/instance/leaf.sqlite3` by default. Set `LEAF_DATABASE` to use a different SQLite file.

## Structure

```
Leaf/
  backend/
    app.py               # Flask routes and app factory
    accounts.py          # sessions and private reading libraries
    config.py            # limits, port, feature configuration
    models.py            # typed API request and response models
    requirements.txt
    gunicorn.conf.py     # optional production settings
    load_test.py         # optional API load-test utility
    tests/               # API and account tests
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
        AccountScreen.tsx
    scripts/
      copy-pdf-assets.mjs
    tests/
      reading.test.mjs
```

## Implemented features

Original Leaf layout, sample TXT books, book importing and searching, PDF/TXT reader, PDF zoom and TXT font/spacing controls, light/dark/sepia reader themes, bookmarks, saved position, daily goals and 7/30/100-day milestones. Imported files are capped at 100 MB per file by default (adjust `LEAF_MAX_UPLOAD_BYTES` on the backend). PDF pages render on demand using the installed PDF.js worker, not on Flask. Reading time counts when an open book is loaded and the tab is visible and focused; it is an estimate, not proof of attention. Password-protected or corrupt PDFs may not open. Scanned documents are displayed as images when PDF.js supports them; OCR is not implemented. Signed-in readers need a connection to save and open account books. Deleting site data clears the browser session and guest library. Account data is available again after logging in.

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

The Flask development server is for local use. A hosted instance needs persistent storage for the SQLite database and backups of that file. Leaf renders book pages in the browser and stores signed-in book files on the server. If hosting later on Linux/macOS, first run `npm run build` in frontend; Flask can serve the generated `frontend/dist` directory. Start a production WSGI server (from backend, virtual environment active):

```bash
gunicorn -c gunicorn.conf.py app:app
```

Put a reverse proxy with HTTPS in front of Gunicorn and set `LEAF_SECURE_COOKIE=1`. Configure the proxy for the maximum book upload size. If all requests arrive from the same proxy IP, they share Leaf’s authentication rate limit. The example worker and thread counts are starting values. Test only your own running server:

```bash
python3 load_test.py --requests 1000 --concurrency 50
```

This tests 1,000 requests with up to 50 concurrent requests. Test actual login, book upload, and reading traffic on the target hardware before estimating capacity.

### Frontend routing and structure

The frontend uses React Router with browser history. Run `npm install` in `frontend` to install the new router dependency and update the lockfile before using `npm run dev` (or `npm ci` on subsequent installs). Pages live in `src/pages`, shared UI in `src/components`, session handling in `src/auth`, and reading state in `src/hooks`. For production hosting, configure the server to serve `index.html` for frontend routes such as `/library` and `/reader/:bookId`, while preserving API routes.
