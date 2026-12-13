"""Account sessions and server-side reading libraries."""
import hashlib
import json
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from datetime import date
from pathlib import Path

from flask import Blueprint, Response, abort, current_app, g, jsonify, request
from request_headers import client_header
from werkzeug.security import check_password_hash, generate_password_hash
from assistant import reply, validate_chat

accounts = Blueprint('accounts', __name__, url_prefix='/api')
COOKIE = 'leaf_session'
SESSION_SECONDS = 30 * 24 * 3600
USERNAME = re.compile(r'[a-zA-Z0-9_]{3,32}')
BOOK_ID = re.compile(r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}')
SAMPLE_IDS = {'s1', 's2', 's3', 's4'}
STYLES = {'botanical', 'dusk', 'night', 'clay', 'slate'}
DEFAULT_STATE = {
    'settings': {'goal': 10, 'mode': 'light', 'font': 20, 'spacing': 1.8, 'zoom': 1},
    'days': {}, 'positions': {}, 'last': 's1',
}


@contextmanager
def database(path):
    connection = sqlite3.connect(path, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute('PRAGMA foreign_keys = ON')
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def init_accounts(app):
    path = Path(app.config['DATABASE'])
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with database(path) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE,
                password_hash TEXT NOT NULL, reading_state TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
                expires INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS books (
                user_id TEXT NOT NULL REFERENCES users(id), id TEXT NOT NULL,
                metadata TEXT NOT NULL, content BLOB NOT NULL,
                PRIMARY KEY (user_id, id)
            );
            CREATE TABLE IF NOT EXISTS auth_attempts (
                ip TEXT PRIMARY KEY, window INTEGER NOT NULL, attempts INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS ai_usage (
                minute INTEGER PRIMARY KEY, attempts INTEGER NOT NULL
            );
        """)
    app.register_blueprint(accounts)


def connect():
    return database(current_app.config['DATABASE'])


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


@accounts.before_request
def session_user():
    # The custom header requires a same-origin request or a CORS preflight.
    if request.method not in ('GET', 'HEAD', 'OPTIONS') and client_header('Request') != '1':
        abort(403)
    g.user = None
    token = request.cookies.get(COOKIE)
    if token:
        with connect() as db:
            g.user = db.execute(
                'SELECT users.id, username FROM sessions JOIN users ON users.id = user_id '
                'WHERE token_hash = ? AND expires > ?',
                (token_hash(token), int(time.time())),
            ).fetchone()


def user_id():
    # A tab left open after switching accounts must never write to the new account.
    if g.user is None or client_header('Account') != g.user['id']:
        abort(401, 'Your session has changed. Sign in again.')
    return g.user['id']


@accounts.post('/ai/chat')
def chat():
    config = current_app.config
    if not config['OPENAI_API_KEY']:
        abort(503, 'Lamphour AI needs an OpenAI key. Set OPENAI_API_KEY on the Flask server and restart it.')
    if not config['AI_GUESTS'] or client_header('Account'):
        user_id()
    request.max_content_length = 96 * 1024
    messages = validate_chat(request.get_json(silent=True))
    # A shared budget protects the server key even across workers and new accounts.
    minute = int(time.time()) // 60
    with connect() as db:
        db.execute('DELETE FROM ai_usage WHERE minute < ?', (minute - minute % 1440,))
        db.execute('INSERT INTO ai_usage VALUES (?, 1) ON CONFLICT(minute) '
                   'DO UPDATE SET attempts = attempts + 1', (minute,))
        if db.execute('SELECT SUM(attempts) FROM ai_usage').fetchone()[0] > config['AI_DAILY_LIMIT']:
            abort(429, 'Lamphour AI has reached its daily limit. Try again tomorrow.')
        if db.execute('SELECT attempts FROM ai_usage WHERE minute = ?', (minute,)).fetchone()[0] > 10:
            abort(429, 'Lamphour AI is busy. Try again in a minute.')
    return jsonify(answer=reply(messages))


def credentials():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        abort(400, 'Enter a username and password.')
    username, password = data.get('username'), data.get('password')
    if not isinstance(username, str) or not USERNAME.fullmatch(username.strip()):
        abort(400, 'Use 3–32 letters, numbers, or underscores for your username.')
    if not isinstance(password, str) or not 1 <= len(password) <= 128:
        abort(400, 'Enter a password of up to 128 characters.')
    try:
        password.encode('utf-8')
    except UnicodeEncodeError:
        abort(400, 'Enter a valid password.')
    # Bound expensive password hashing across workers on the local server.
    window = int(time.time()) // 60
    with connect() as db:
        db.execute('DELETE FROM auth_attempts WHERE window < ?', (window,))
        db.execute(
            'INSERT INTO auth_attempts VALUES (?, ?, 1) ON CONFLICT(ip) '
            'DO UPDATE SET attempts = attempts + 1',
            (request.remote_addr or '', window),
        )
        attempts = db.execute('SELECT attempts FROM auth_attempts WHERE ip = ?',
                              (request.remote_addr or '',)).fetchone()[0]
    if attempts > 20:
        abort(429, 'Too many attempts. Try again in a minute.')
    return username.strip(), password


def start_session(user, status=200):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    with connect() as db:
        db.execute('DELETE FROM sessions WHERE expires <= ?', (now,))
        previous = request.cookies.get(COOKIE)
        if previous:
            db.execute('DELETE FROM sessions WHERE token_hash = ?', (token_hash(previous),))
        db.execute('INSERT INTO sessions VALUES (?, ?, ?)',
                   (token_hash(token), user['id'], now + SESSION_SECONDS))
    response = jsonify(user=dict(user))
    response.set_cookie(COOKIE, token, max_age=SESSION_SECONDS, httponly=True,
                        samesite='Lax', secure=current_app.config['SESSION_COOKIE_SECURE'])
    return response, status


@accounts.post('/auth/register')
def register():
    username, password = credentials()
    if len(password) < 8:
        abort(400, 'Use at least 8 characters for your password.')
    user = {'id': secrets.token_hex(16), 'username': username}
    password_hash = generate_password_hash(password)
    try:
        with connect() as db:
            db.execute('INSERT INTO users VALUES (?, ?, ?, ?)',
                       (user['id'], username, password_hash, json.dumps(DEFAULT_STATE)))
    except sqlite3.IntegrityError:
        abort(409, 'That username is already taken.')
    return start_session(user, 201)


@accounts.post('/auth/login')
def login():
    username, password = credentials()
    with connect() as db:
        user = db.execute('SELECT id, username, password_hash FROM users WHERE username = ?',
                          (username,)).fetchone()
    if user is None or not check_password_hash(user['password_hash'], password):
        abort(401, 'Incorrect username or password.')
    return start_session({'id': user['id'], 'username': user['username']})


@accounts.get('/auth/session')
def session_info():
    return jsonify(user=dict(g.user) if g.user else None, lamphourHeaders=True)


@accounts.post('/auth/logout')
def logout():
    if g.user:
        user_id()
        with connect() as db:
            db.execute('DELETE FROM sessions WHERE token_hash = ?',
                       (token_hash(request.cookies[COOKIE]),))
    response = Response(status=204)
    response.delete_cookie(COOKIE)
    return response


@accounts.get('/library')
def library():
    owner = user_id()
    with connect() as db:
        db.execute('BEGIN')
        user = db.execute('SELECT reading_state FROM users WHERE id = ?', (owner,)).fetchone()
        books = db.execute('SELECT metadata FROM books WHERE user_id = ? ORDER BY rowid DESC',
                           (owner,)).fetchall()
    return jsonify(state=json.loads(user['reading_state']),
                   books=[json.loads(book['metadata']) for book in books])


@accounts.put('/library/books/<book_id>')
def store_book(book_id):
    owner = user_id()
    limit = current_app.config['MAX_UPLOAD_BYTES']
    request.max_content_length = limit + 16 * 1024
    file = request.files.get('file')
    title = request.form.get('title', '').strip()
    style = request.form.get('style')
    fmt = request.form.get('type')
    total = request.form.get('total', type=int)
    if (not BOOK_ID.fullmatch(book_id) or not 1 <= len(title) <= 255
            or style not in STYLES or fmt not in current_app.config['ALLOWED_FORMATS']
            or total is None or not 0 <= total <= 1_000_000):
        abort(400, 'Invalid book details.')
    if file is None:
        abort(400, 'Choose a PDF or TXT file.')
    content = file.read(limit + 1)
    if len(content) > limit:
        abort(413, 'This book exceeds the upload size limit.')
    if not content or (fmt == 'PDF' and b'%PDF-' not in content[:1024]):
        abort(400, 'The file is empty or invalid.')
    book = dict(id=book_id, title=title, author='Imported book', type=fmt, style=style, total=total)
    with connect() as db:
        inserted = db.execute(
            'INSERT INTO books VALUES (?, ?, ?, ?) ON CONFLICT(user_id, id) DO NOTHING',
            (owner, book_id, json.dumps(book), content),
        )
        if not inserted.rowcount:
            previous = db.execute('SELECT metadata FROM books WHERE user_id = ? AND id = ?',
                                  (owner, book_id)).fetchone()
            return jsonify(json.loads(previous['metadata']))
    return jsonify(book), 201


@accounts.get('/library/books/<book_id>/content')
def book_content(book_id):
    with connect() as db:
        book = db.execute('SELECT content FROM books WHERE user_id = ? AND id = ?',
                          (user_id(), book_id)).fetchone()
    if book is None:
        abort(404, 'This book is missing from your library.')
    return Response(book['content'], mimetype='application/octet-stream',
                    headers={'Content-Disposition': 'attachment'})


@accounts.delete('/library/books/<book_id>')
def remove_book(book_id):
    owner = user_id()
    with connect() as db:
        db.execute('DELETE FROM books WHERE user_id = ? AND id = ?', (owner, book_id))
        state = json.loads(db.execute('SELECT reading_state FROM users WHERE id = ?',
                                      (owner,)).fetchone()[0])
        state['positions'].pop(book_id, None)
        if state['last'] == book_id:
            state['last'] = None
        db.execute('UPDATE users SET reading_state = ? WHERE id = ?', (json.dumps(state), owner))
    return '', 204


def validate_highlights(highlights):
    if not isinstance(highlights, dict):
        abort(400, 'Invalid highlights.')
    for key, highlight in highlights.items():
        if not BOOK_ID.fullmatch(key):
            abort(400, 'Invalid highlight ID.')
        if highlight is None:
            continue
        if not isinstance(highlight, dict):
            abort(400, 'Invalid highlight.')
        page, text = highlight.get('page'), highlight.get('text')
        if (type(page) is not int or not 1 <= page <= 1_000_000
                or not isinstance(text, str) or not text.strip()):
            abort(400, 'Invalid highlight.')
        if highlight.keys() == {'page', 'text', 'start'}:
            # TXT pages break at 1,600 JS code units plus a possible trailing separator.
            start = highlight['start']
            units = len(text.encode('utf-16-le', errors='surrogatepass')) // 2
            if type(start) is not int or start < 0 or start + units > 1601:
                abort(400, 'Invalid text highlight.')
            continue
        rects = highlight.get('rects')
        if (highlight.keys() != {'page', 'text', 'rects'} or len(text) > 300
                or not isinstance(rects, list) or not 1 <= len(rects) <= 256):
            abort(400, 'Invalid PDF highlight.')
        for rect in rects:
            if (not isinstance(rect, list) or len(rect) != 4
                    or any(type(value) is not int or not 0 <= value <= 10_000 for value in rect)
                    or rect[0] >= rect[2] or rect[1] >= rect[3]):
                abort(400, 'Invalid PDF highlight coordinates.')


def validate_notes(notes):
    if not isinstance(notes, dict):
        abort(400, 'Invalid notebook.')
    for key, entry in notes.items():
        if not BOOK_ID.fullmatch(key):
            abort(400, 'Invalid note ID.')
        if entry is None:
            continue
        if not isinstance(entry, dict) or entry.keys() != {'page', 'quote', 'text', 'created'}:
            abort(400, 'Invalid note.')
        quote, text = entry['quote'], entry['text']
        if (type(entry['page']) is not int or not 1 <= entry['page'] <= 1_000_000
                or type(entry['created']) is not int or not 0 <= entry['created'] <= 2**53 - 1
                or not isinstance(quote, str) or len(quote) > 6000
                or not isinstance(text, str) or len(text) > 4000
                or not (quote.strip() or text.strip())):
            abort(400, 'Invalid note.')


def validate_patch(patch):
    if not isinstance(patch, dict) or patch.keys() - {'settings', 'positions', 'days', 'last'}:
        abort(400, 'Invalid reading progress.')
    for field in ('settings', 'positions', 'days'):
        if field in patch and not isinstance(patch[field], dict):
            abort(400, 'Invalid reading progress.')
    limits = {'goal': (1, 120), 'font': (14, 36), 'spacing': (1.2, 2.6), 'zoom': (.5, 3)}
    for key, value in patch.get('settings', {}).items():
        valid = (isinstance(value, str) and value in ('light', 'dark', 'sepia')) if key == 'mode' else (
            key in limits and type(value) in (int, float) and limits[key][0] <= value <= limits[key][1]
        )
        if not valid:
            abort(400, 'Invalid reading settings.')
    for position in patch.get('positions', {}).values():
        if not isinstance(position, dict) or position.keys() - {'page', 'total', 'marks', 'highlights', 'notes', 'listening'}:
            abort(400, 'Invalid book position.')
        for key in ('page', 'total'):
            if key in position and (type(position[key]) is not int or not 1 <= position[key] <= 1_000_000):
                abort(400, 'Invalid page number.')
        if 'listening' in position:
            cursor = position['listening']
            if (not isinstance(cursor, dict) or cursor.keys() != {'page', 'sentence'}
                    or type(cursor['page']) is not int or not 1 <= cursor['page'] <= 1_000_000
                    or type(cursor['sentence']) is not int or not 0 <= cursor['sentence'] <= 1_000_000):
                abort(400, 'Invalid listening position.')
        if 'marks' in position:
            marks = position['marks']
            if not isinstance(marks, list) or any(type(n) is not int or not 1 <= n <= 1_000_000 for n in marks):
                abort(400, 'Invalid bookmarks.')
        if 'notes' in position:
            validate_notes(position['notes'])
        if 'highlights' in position:
            validate_highlights(position['highlights'])
    for key, day in patch.get('days', {}).items():
        try:
            if date.fromisoformat(key).isoformat() != key:
                raise ValueError
        except ValueError:
            abort(400, 'Invalid reading date.')
        if (not isinstance(day, dict) or day.keys() != {'seconds', 'done'}
                or type(day['seconds']) is not int or not 0 <= day['seconds'] <= 90000
                or type(day['done']) is not bool):
            abort(400, 'Invalid reading time.')
    if 'last' in patch and patch['last'] is not None and not isinstance(patch['last'], str):
        abort(400, 'Invalid current book.')


@accounts.patch('/library/progress')
def save_progress():
    owner = user_id()
    request.max_content_length = 64 * 1024
    patch = request.get_json(silent=True)
    validate_patch(patch)
    with connect() as db:
        db.execute('BEGIN IMMEDIATE')
        owned_books = SAMPLE_IDS | {book['id'] for book in db.execute(
            'SELECT id FROM books WHERE user_id = ?', (owner,))}
        state = json.loads(db.execute('SELECT reading_state FROM users WHERE id = ?', (owner,)).fetchone()[0])
        state['settings'].update(patch.get('settings', {}))
        for book_id, position in patch.get('positions', {}).items():
            if book_id in owned_books:
                saved_position = state['positions'].setdefault(book_id, {'page': 1, 'marks': []})
                for field in ('highlights', 'notes'):
                    changes = position.pop(field, {})
                    if not changes:
                        continue
                    entries = saved_position.setdefault(field, {})
                    for key, entry in changes.items():
                        if entry is None:
                            entries.pop(key, None)
                        else:
                            entries[key] = entry
                saved_position.update(position)
        for key, day in patch.get('days', {}).items():
            saved = state['days'].setdefault(key, {'seconds': 0, 'done': False})
            saved['seconds'] = max(saved['seconds'], day['seconds'])
            saved['done'] = saved['done'] or day['done']
        if 'last' in patch and (patch['last'] is None or patch['last'] in owned_books):
            state['last'] = patch['last']
        db.execute('UPDATE users SET reading_state = ? WHERE id = ?', (json.dumps(state), owner))
    return '', 204
