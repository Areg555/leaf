import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path
from app import create_app
from models import AppConfig, BookImport


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = create_app({'TESTING': True, 'MAX_UPLOAD_BYTES': 1024}).test_client()

    def test_health_and_config(self):
        self.assertEqual(self.client.get('/api/health').json['status'], 'ok')
        self.assertEqual(self.client.get('/api/config').json['maxUploadBytes'], 1024)

    def test_refresh_library_and_reader(self):
        with tempfile.TemporaryDirectory() as directory:
            dist = Path(directory)
            (dist / 'index.html').write_text('Lamphour')
            self.client.application.config['FRONTEND_DIST'] = dist
            for path in ('/library', '/reader/s1'):
                with self.client.get(path) as response:
                    self.assertEqual(response.data, b'Lamphour')
            self.assertEqual(self.client.get('/assets/missing.js').status_code, 404)

    @patch('story_voice.available', return_value=False)
    def test_story_voice_optional(self, available):
        self.assertEqual(self.client.get('/api/config').json['storyVoices'], [])
        self.assertEqual(self.client.post('/api/narrate', headers={'X-Lamphour-Request': '1'}).status_code, 503)

    @patch('story_voice.available', return_value=True)
    @patch('story_voice.render', return_value=b'wav')
    def test_narration_accepts_local_short_passages(self, render, available):
        url = '/api/narrate'
        data = {'text': 'The old oak.', 'voice': 'George', 'paragraph': True}
        headers = {'X-Lamphour-Request': '1'}
        self.assertEqual(self.client.post(url, json=data).status_code, 403)
        self.assertEqual(self.client.post(url, json=data, headers=headers,
                         environ_overrides={'REMOTE_ADDR': '192.0.2.1'}).status_code, 403)
        for patch_data in ({'voice': 'unknown'}, {'text': 'a' * 301}, {'text': ' '}, {'paragraph': 42}):
            self.assertEqual(self.client.post(url, json={**data, **patch_data}, headers=headers).status_code, 400)
        render.assert_not_called()
        result = self.client.post(url, json=data, headers=headers)
        self.assertEqual(result.mimetype, 'audio/wav')
        self.assertEqual(result.headers['Cache-Control'], 'no-store')
        render.assert_called_once_with('The old oak.', 'George', True)

    def test_valid_import(self):
        response = self.client.post('/api/books/validate', json={'format': 'pdf', 'size': 100})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json['valid'])

    def test_invalid_imports(self):
        for data in ({}, {'format': 'EXE', 'size': 1}, {'format': 'TXT', 'size': 1025},
                     {'format': 'TXT', 'size': True}, {'format': 'TXT', 'size': 0}):
            with self.subTest(data=data):
                self.assertEqual(self.client.post('/api/books/validate', json=data).status_code, 400)

    def test_missing_api(self):
        self.assertEqual(self.client.get('/api/missing').status_code, 404)

    def test_large_request(self):
        response = self.client.post('/api/books/validate', json={'data': 'a' * 20000})
        self.assertEqual(response.status_code, 413)


if __name__ == '__main__':
    unittest.main()
