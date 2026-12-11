"""Optional starting configuration for later Linux/macOS hosting; tune with load tests."""
import os
bind = os.getenv('LEAF_BIND', '127.0.0.1:5000')
workers = int(os.getenv('LEAF_WORKERS', '2'))
threads = int(os.getenv('LEAF_THREADS', '4'))
worker_class = 'gthread'
keepalive = 5
timeout = 30
accesslog = '-'
errorlog = '-'
