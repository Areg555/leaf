"""Flask API and optional production serving for Lamphour."""
import sys

if __name__ == '__main__' and '--device-voices' not in sys.argv:
    from local_runtime import prepare
    prepare()

from flask import Flask, jsonify, request, send_from_directory, abort
from werkzeug.exceptions import HTTPException
from accounts import init_accounts
import story_voice
from config import Config
from models import AppConfig, BookImport


def create_app(test_config=None):
    app = Flask(__name__, static_folder=None)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)
    init_accounts(app)
    app.add_url_rule('/api/narrate', view_func=story_voice.narrate, methods=['POST'])

    def policy():
        return AppConfig(app.config['MAX_UPLOAD_BYTES'], app.config['GOAL_MINUTES'],
                         app.config['MILESTONES'], app.config['ALLOWED_FORMATS'])

    @app.get('/api/health')
    def health():
        return jsonify(status='ok', storage='account-and-browser')

    @app.get('/api/config')
    def config():
        return jsonify(**policy().to_dict(), aiConfigured=bool(app.config['OPENAI_API_KEY']),
                       aiGuests=app.config['AI_GUESTS'],
                       storyVoices=list(story_voice.VOICES) if story_voice.available() else [])

    @app.post('/api/books/validate')
    def validate_book():
        # Only format and size are sent to this endpoint. No book content or title.
        try:
            book = BookImport.from_json(request.get_json(silent=True))
            book.validate(policy())
        except ValueError as exc:
            return jsonify(error=str(exc)), 400
        return jsonify(valid=True)

    @app.errorhandler(HTTPException)
    def http_error(exc):
        if request.path.startswith('/api/'):
            return jsonify(error=exc.description), exc.code
        return exc

    @app.after_request
    def security_headers(response):
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Referrer-Policy'] = 'no-referrer'
        response.headers['X-Frame-Options'] = 'DENY'
        if request.path.startswith('/api/'):
            response.headers['Cache-Control'] = 'no-store'
        elif response.mimetype == 'text/html':
            response.headers['Cache-Control'] = 'no-cache'
            response.headers['Content-Security-Policy'] = (
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                "img-src 'self' data: blob:; font-src 'self' data: blob:; "
                "connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; "
                "base-uri 'none'; frame-ancestors 'none'")
        return response

    @app.get('/')
    @app.get('/library')
    @app.get('/streaks')
    @app.get('/settings')
    @app.get('/reader/<book_id>')
    def index(book_id=None):
        dist = app.config['FRONTEND_DIST']
        if (dist / 'index.html').is_file():
            return send_from_directory(dist, 'index.html')
        return jsonify(message='Lamphour API is running. Start Vite and open http://localhost:5173.'), 200

    @app.get('/<path:filename>')
    def frontend_asset(filename):
        if filename.startswith('api/'):
            abort(404)
        response = send_from_directory(app.config['FRONTEND_DIST'], filename,
                                       max_age=31536000 if filename.startswith('assets/') else 3600)
        return response

    return app


app = create_app()

if __name__ == '__main__':
    app.run(host=Config.HOST, port=Config.PORT, debug=Config.DEBUG)
