import unittest
from app import create_app
from models import AppConfig, BookImport


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = create_app({'TESTING': True, 'MAX_UPLOAD_BYTES': 1024}).test_client()

    def test_health_and_config(self):
        self.assertEqual(self.client.get('/api/health').json['status'], 'ok')
        self.assertEqual(self.client.get('/api/config').json['maxUploadBytes'], 1024)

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
