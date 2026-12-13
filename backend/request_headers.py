"""Support tabs opened before the Lamphour update until they reload."""
from flask import request


def client_header(name):
    return request.headers.get(f'X-Lamphour-{name}', request.headers.get(f'X-Leaf-{name}'))
