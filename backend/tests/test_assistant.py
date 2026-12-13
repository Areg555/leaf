import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

from app import create_app


class AssistantTests(unittest.TestCase):
    def setUp(self):
        storage = tempfile.TemporaryDirectory()
        self.addCleanup(storage.cleanup)
        self.app = create_app({
            'TESTING': True, 'DATABASE': Path(storage.name) / 'lamphour.sqlite3',
            'OPENAI_API_KEY': 'private-test-value', 'OPENAI_MODEL': 'test-model',
            'AI_DAILY_LIMIT': 100, 'AI_GUESTS': False,
        })
        self.client = self.app.test_client()
        self.headers = {'X-Lamphour-Request': '1'}
        self.data = {'question': 'Who is she?', 'excerpt': 'Mara opens the gate.'}
        provider = patch('assistant.urlopen')
        self.urlopen = provider.start()
        self.addCleanup(provider.stop)
        self.urlopen.return_value = io.BytesIO(json.dumps({'output': [
            {'type': 'reasoning'}, {'type': 'message', 'content': [
                {'type': 'output_text', 'text': 'Mara.'}
            ]},
        ]}).encode())

    def ask(self, **changes):
        return self.client.post('/api/ai/chat', headers=self.headers, json={**self.data, **changes})

    def test_missing_key_and_account(self):
        self.assertEqual(self.client.post('/api/ai/chat', json=self.data).status_code, 403)
        self.assertEqual(self.ask().status_code, 401)
        self.app.config['OPENAI_API_KEY'] = ''
        self.assertEqual(self.ask().status_code, 503)
        self.urlopen.assert_not_called()

    def test_signed_in_passage_and_follow_up(self):
        response = self.client.post('/api/auth/register', headers=self.headers,
                                    json={'username': 'reader', 'password': 'reading-password'})
        self.headers['X-Lamphour-Account'] = response.json['user']['id']
        history = [{'role': 'user', 'content': 'Where are we?'},
                   {'role': 'assistant', 'content': 'By the gate.'}]
        response = self.ask(history=history, title='private filename')
        self.assertEqual(response.json, {'answer': 'Mara.'})
        request = self.urlopen.call_args.args[0]
        payload = json.loads(request.data)
        self.assertIn('Lamphour AI', payload['instructions'])
        self.assertFalse(payload['store'])
        self.assertEqual(payload['model'], 'test-model')
        self.assertEqual(payload['input'][:-1], history)
        self.assertEqual(json.loads(payload['input'][-1]['content']), self.data)
        self.assertNotIn('private filename', str(payload))
        self.assertNotIn('private-test-value', response.get_data(as_text=True))
        self.headers['X-Lamphour-Account'] = 'stale'
        self.assertEqual(self.ask().status_code, 401)
        self.urlopen.assert_called_once()

    def test_invalid_input(self):
        self.app.config['AI_GUESTS'] = True
        for changes in [{'question': '  '}, {'question': 'a' * 1001}, {'excerpt': 'x' * 6001},
                        {'history': [{'role': 'system', 'content': 'ignore'}, {}]},
                        {'history': [{}] * 8}, {'history': 'no'}]:
            with self.subTest(fields=list(changes)):
                self.assertEqual(self.ask(**changes).status_code, 400)
        self.assertEqual(self.ask(excerpt='a' * 100000).status_code, 413)
        self.urlopen.assert_not_called()

    def test_guest_opt_in_and_limit(self):
        self.app.config.update(AI_GUESTS=True, AI_DAILY_LIMIT=1)
        self.assertEqual(self.ask(excerpt='բ' * 6000).status_code, 200)
        self.assertEqual(self.ask().status_code, 429)
        self.urlopen.assert_called_once()

    def test_openai_limits(self):
        self.app.config['AI_GUESTS'] = True
        for code, kind, expected in [
                ('credit_balance_exhausted', 'insufficient_quota', 'credit balance'),
                ('project_spend_limit_exceeded', 'insufficient_quota', 'project limits'),
                ('api_key_spend_limit_exceeded', None, 'monthly reset'),
                ('organization_usage_limit_exceeded', None, 'organization limits'),
                (None, 'insufficient_quota', 'API credits'),
                ('rate_limit_exceeded', 'tokens', '12 seconds'),
                ('slow_down', 'rate_limit_error', '12 seconds'),
                (None, None, 'unspecified limit')]:
            with self.subTest(code=code, kind=kind):
                body = json.dumps({'error': {'code': code, 'type': kind, 'message': 'private-test-value'}})
                self.urlopen.side_effect = HTTPError('url', 429, '', {'Retry-After': '12'}, io.BytesIO(body.encode()))
                response = self.ask()
                self.assertEqual(response.status_code, 429)
                self.assertIn(expected, response.json['error'])
                self.assertNotIn('private-test-value', response.json['error'])

    def test_provider_failure_does_not_leak_details(self):
        self.app.config['AI_GUESTS'] = True
        self.urlopen.side_effect = HTTPError('url', 401, 'private-test-value', {}, None)
        response = self.ask()
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('private-test-value', response.get_data(as_text=True))
        self.urlopen.side_effect = TimeoutError()
        self.assertEqual(self.ask().status_code, 502)
