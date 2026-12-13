# Lamphour — local React + Flask web app

Lamphour is a React and Flask book reader for PDF and TXT files. Register with a username and password to save your library, reading progress, bookmarks, preferences, and streaks in your account. You can open the same library from another browser connected to the same Lamphour server.

## Requirements

- CPython 3.10–3.14 for the local English storytellers (3.14 tested on Intel macOS)
- Node.js 22.12+ (or Node 20.19+)
- npm and an internet connection for the first installation
- A recent browser

## Run locally (two terminals)

Open the project folder in VS Code and run the following commands from its root.

### Terminal 1 — backend

```bash
cd backend
python3 app.py
```

On Windows, use `py app.py`. The first launch creates a project virtual environment, installs the pinned speech engine, and downloads the checksum-verified Kokoro model (about 334 MiB). Allow the download to finish. Later launches reuse these files.

The Flask API is now at `http://127.0.0.1:5000`. Visit `/api/health` to check it. Keep this terminal open. On later launches, run the same command.

### Terminal 2 — frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api` requests to Flask on port 5000, so no CORS configuration is needed. On subsequent launches, `npm run dev` is enough after dependencies are installed.

Choose **Create an account** to register, or **Continue as guest** to use the browser library. If you used the reader before accounts were added, open guest mode at the original hostname and port to access your existing books and reading history. Guest data stays in the browser where it was created. You can upload the original files again from inside your account.

To stop either server, press Ctrl+C. Account data is stored in `backend/instance/lamphour.sqlite3` by default. Set `LAMPHOUR_DATABASE` to use a different SQLite file. Existing installations continue using their original database file, session cookie and browser storage. Environment variables with the new `LAMPHOUR_` prefix take precedence over older settings.

## Lamphour Listen

Open a TXT book or a PDF with selectable text and press **Listen as audiobook**. Choose an English storyteller or a device voice from the voice menu. Lamphour remembers the choice in this browser. Pick a voice that matches the language of the book, choose a speed from 0.5× to 2×, or set a sleep timer for 5 to 60 minutes. Playback stays in the reader and requires no API key. Lamphour does not save audio files.

Pause and resume, skip sentences with the arrows, or drag the slider to another sentence on this page. Lamphour follows the current sentence, turns pages, and saves your sentence along with your reading progress. Returning to that page and pressing Listen starts at the saved sentence. Changing the voice restarts the sentence. Closing the player or leaving the reader stops narration.

Voice support depends on the browser and installed system voices. In browsers that support CSS custom highlights, the current sentence appears in green. PDF narration follows the text layer, so reading order may vary on multi-column pages. Image-only scans have no text to narrate.

### Local English storytellers

After a clone or pull, start the local backend with `python3 app.py` from `backend`. Open the reader on localhost. In **Listen as audiobook**, choose **George · Storyteller**, Heart, Emma, or Michael. George is the default in a new browser. A browser that remembers a device voice keeps that selection until you change it.

Git tracks the launcher, speech engine version, model release URL and checksum. Each computer downloads its own model into `backend/instance` and installs packages in `backend/.venv-story`. The model license is included in the download. Both directories stay local. Once installed, the storyteller synthesizes passages offline.

To run with only device voices, install `backend/requirements.txt` in your own virtual environment and start `python app.py --device-voices` from `backend`. Remote sites use browser voices.

## Highlights

In a TXT book or a PDF with selectable text, select a passage and choose **Highlight**. Use **Saved highlights** to return to a page or remove a highlight. TXT highlights follow the words as you adjust the font, spacing, or reading mode. Guest highlights stay in this browser. Signed-in readers can access their highlights with their account.

## Lamphour Notebook

Select text in a TXT book or a PDF with selectable text and choose **Save to notebook**. Lamphour saves the quote immediately with its book and page. Choose **Add a thought** to attach a comment. Highlighting is a separate action. On scanned pages without a text layer you can still write notes by hand.

Open the notebook button at the bottom right to see the current book. Choose **New note** to write about the current page, or select **All books** to browse the library. Click an entry’s book and page to return there. Quotes can be up to 6,000 characters and notes up to 4,000.

Guest entries stay in this browser. Account entries sync with reading progress. Deleting a book removes its notebook entries. The notebook uses no AI service or API key.

## Structure

```
./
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
    public/lamphour.png
    public/reading-nook.jpg
    public/reading-nook-wide.jpg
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

Sample TXT books, book importing and searching, PDF/TXT reader, PDF zoom and TXT font/spacing controls, light/dark/sepia reader themes, bookmarks, saved position, daily goals and 7/30/100-day milestones. Imported files are capped at 100 MB per file by default (adjust `LAMPHOUR_MAX_UPLOAD_BYTES` on the backend). PDF pages render on demand using the installed PDF.js worker, not on Flask. Reading time counts when an open book is loaded and the tab is visible and focused; it is an estimate, not proof of attention. Password-protected or corrupt PDFs may not open. Scanned documents are displayed as images when PDF.js supports them; OCR is not implemented. Signed-in readers need a connection to save and open account books. Deleting site data clears the browser session and guest library. Account data is available again after logging in.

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

The Flask development server is for local use. A hosted instance needs persistent storage for the SQLite database and backups of that file. Lamphour renders book pages in the browser and stores signed-in book files on the server. If hosting later on Linux/macOS, first run `npm run build` in frontend; Flask can serve the generated `frontend/dist` directory. Start a production WSGI server (from backend, virtual environment active):

```bash
gunicorn -c gunicorn.conf.py app:app
```

Put a reverse proxy with HTTPS in front of Gunicorn and set `LAMPHOUR_SECURE_COOKIE=1`. Configure the proxy for the maximum book upload size. If all requests arrive from the same proxy IP, they share Lamphour’s authentication rate limit. The example worker and thread counts are starting values. Test only your own running server:

```bash
python3 load_test.py --requests 1000 --concurrency 50
```

This tests 1,000 requests with up to 50 concurrent requests. Test actual login, book upload, and reading traffic on the target hardware before estimating capacity.

### Frontend routing and structure

The frontend uses React Router with browser history. Run `npm install` in `frontend` to install the new router dependency and update the lockfile before using `npm run dev` (or `npm ci` on subsequent installs). Pages live in `src/pages`, shared UI in `src/components`, session handling in `src/auth`, and reading state in `src/hooks`. For production hosting, configure the server to serve `index.html` for frontend routes such as `/library` and `/reader/:bookId`, while preserving API routes.
