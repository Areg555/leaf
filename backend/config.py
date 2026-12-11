"""Leaf backend settings. Override limits with environment variables."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Config:
    HOST = '127.0.0.1'
    PORT = int(os.getenv('LEAF_PORT', '5000'))
    DEBUG = os.getenv('LEAF_DEBUG', '0') == '1'
    DATABASE = Path(os.getenv('LEAF_DATABASE', str(ROOT / 'backend' / 'instance' / 'leaf.sqlite3')))
    SESSION_COOKIE_SECURE = os.getenv('LEAF_SECURE_COOKIE', '0') == '1'
    MAX_CONTENT_LENGTH = 16 * 1024  # API metadata, not book files
    MAX_UPLOAD_BYTES = int(os.getenv('LEAF_MAX_UPLOAD_BYTES', str(100 * 1024 * 1024)))
    GOAL_MINUTES = 10
    MILESTONES = (7, 30, 100)
    ALLOWED_FORMATS = ('PDF', 'TXT')
    FRONTEND_DIST = ROOT / 'frontend' / 'dist'
