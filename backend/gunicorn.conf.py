"""Optional starting configuration for later Linux/macOS hosting; tune with load tests."""
from config import setting

bind = setting('BIND', '127.0.0.1:5000')
workers = int(setting('WORKERS', '2'))
threads = int(setting('THREADS', '4'))
worker_class = 'gthread'
keepalive = 5
timeout = 30
accesslog = '-'
errorlog = '-'
