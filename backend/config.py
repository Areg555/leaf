"""Lamphour backend settings. Override limits with environment variables."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def setting(name, default):
    """Prefer Lamphour settings while supporting existing deployments."""
    return os.getenv(f'LAMPHOUR_{name}', os.getenv(f'LEAF_{name}', default))


def default_database():
    directory = ROOT / 'backend' / 'instance'
    existing = directory / 'leaf.sqlite3'
    return existing if existing.is_file() else directory / 'lamphour.sqlite3'


class Config:
    OPENAI_API_KEY = os.getenv('OPENAI_API_KEY', '').strip()
    OPENAI_MODEL = os.getenv('OPENAI_MODEL', 'gpt-4.1-mini')
    AI_GUESTS = setting('AI_GUESTS', '0') == '1'
    AI_DAILY_LIMIT = int(setting('AI_DAILY_LIMIT', '100'))
    HOST = '127.0.0.1'
    PORT = int(setting('PORT', '5000'))
    DEBUG = setting('DEBUG', '0') == '1'
    DATABASE = Path(setting('DATABASE', str(default_database())))
    SESSION_COOKIE_SECURE = setting('SECURE_COOKIE', '0') == '1'
    MAX_CONTENT_LENGTH = 16 * 1024  # API metadata, not book files
    MAX_UPLOAD_BYTES = int(setting('MAX_UPLOAD_BYTES', str(100 * 1024 * 1024)))
    GOAL_MINUTES = 10
    MILESTONES = (7, 30, 100)
    ALLOWED_FORMATS = ('PDF', 'TXT')
    FRONTEND_DIST = ROOT / 'frontend' / 'dist'
