import io
import tempfile
import unittest
from pathlib import Path

from app import create_app


class AccountTests(unittest.TestCase):
    book_id = '12345678-1234-1234-1234-123456789abc'
    request_headers = {'X-Lamphour-Request': '1'}
    password = 'reading-password'

    def setUp(self):
        storage = tempfile.TemporaryDirectory()
        self.addCleanup(storage.cleanup)
        self.config = {'TESTING': True, 'DATABASE': Path(storage.name) / 'lamphour.sqlite3'}
        self.app = create_app(self.config)

    def auth(self, client, action='register', username='reader_one', password=None):
        return client.post('/api/auth/' + action, headers=self.request_headers,
                           json={'username': username, 'password': password or self.password})

    def account_headers(self, response):
        return {**self.request_headers, 'X-Lamphour-Account': response.json['user']['id']}

    def test_older_tabs_can_finish_syncing(self):
        client = self.app.test_client()
        self.assertTrue(client.get('/api/auth/session').json['lamphourHeaders'])
        user = self.auth(client).json['user']
        headers = {'X-Leaf-Request': '1', 'X-Leaf-Account': user['id']}
        self.assertEqual(client.patch('/api/library/progress', headers=headers,
                                     json={'last': 's2'}).status_code, 204)
        headers['X-Lamphour-Account'] = 'stale'
        self.assertEqual(client.get('/api/library', headers=headers).status_code, 401)

    def test_notebook_entries_merge_by_id_and_stay_private(self):
        client = self.app.test_client()
        headers = self.account_headers(self.auth(client))
        other = self.app.test_client()
        other_headers = self.account_headers(self.auth(other, username='reader_two'))
        first = '01234567-89ab-cdef-0123-456789abcdef'
        second = 'fedcba98-7654-3210-fedc-ba9876543210'
        quote = {'page': 2, 'quote': 'A passage', 'text': '', 'created': 123}
        note = {'page': 1, 'quote': '', 'text': 'A thought', 'created': 456}

        def save(notes):
            return client.patch('/api/library/progress', headers=headers,
                                json={'positions': {'s1': {'notes': notes}}}).status_code

        self.assertEqual(save({first: quote}), 204)
        self.assertEqual(save({second: note}), 204)
        edited = {**quote, 'text': 'My comment'}
        self.assertEqual(save({first: edited}), 204)
        positions = client.get('/api/library', headers=headers).json['state']['positions']
        self.assertEqual(positions['s1']['notes'], {first: edited, second: note})
        self.assertEqual(other.get('/api/library', headers=other_headers).json['state']['positions'], {})
        for patch in ([], {'bad': note}, {first: {}}, {first: {**note, 'text': '  '}},
                      {first: {**note, 'page': False}}, {first: {**note, 'text': 'a' * 4001}},
                      {first: {**quote, 'quote': 'a' * 6001}}, {first: {**note, 'created': -1}}):
            self.assertEqual(save(patch), 400)
        self.assertEqual(save({second: None}), 204)
        restored = create_app(self.config).test_client()
        headers = self.account_headers(self.auth(restored, 'login'))
        positions = restored.get('/api/library', headers=headers).json['state']['positions']
        self.assertEqual(positions['s1']['notes'], {first: edited})

    def test_listening_position_is_validated_and_independent_of_page_turns(self):
        client = self.app.test_client()
        headers = self.account_headers(self.auth(client))

        def save(position):
            return client.patch('/api/library/progress', headers=headers,
                                json={'positions': {'s1': position}}).status_code

        cursor = {'page': 2, 'sentence': 3}
        self.assertEqual(save({'page': 2, 'listening': cursor}), 204)
        self.assertEqual(save({'page': 1}), 204)
        for value in (None, {}, {**cursor, 'page': 0}, {**cursor, 'sentence': True},
                      {**cursor, 'sentence': -1}, {**cursor, 'text': 'bad'}):
            self.assertEqual(save({'listening': value}), 400)
        position = client.get('/api/library', headers=headers).json['state']['positions']['s1']
        self.assertEqual(position['page'], 1)
        self.assertEqual(position['listening'], cursor)

    def test_txt_highlights_persist_and_validate_offsets(self):
        client = self.app.test_client()
        headers = self.account_headers(self.auth(client))
        first = '01234567-89ab-cdef-0123-456789abcdef'
        second = 'fedcba98-7654-3210-fedc-ba9876543210'
        passage = {'page': 1, 'start': 7, 'text': 'A long passage. ' * 30}

        def save(changes):
            return client.patch('/api/library/progress', headers=headers,
                                json={'positions': {'s1': {'highlights': changes}}}).status_code

        self.assertEqual(save({first: passage}), 204)
        self.assertEqual(save({second: {**passage, 'page': 2}}), 204)
        for invalid in ({'start': -1}, {'start': True}, {'start': 1600, 'text': '🌿'},
                        {'text': ' '}, {'page': 0}, {'rects': []}, {'start': 1500}):
            self.assertEqual(save({first: {**passage, **invalid}}), 400)
        self.assertEqual(save({second: None}), 204)
        restored = create_app(self.config).test_client()
        headers = self.account_headers(self.auth(restored, 'login'))
        position = restored.get('/api/library', headers=headers).json['state']['positions']['s1']
        self.assertEqual(position['highlights'], {first: passage})

    def test_pdf_highlight_changes_preserve_other_highlights_and_bookmarks(self):
        client = self.app.test_client()
        headers = self.account_headers(self.auth(client))
        book = '/api/library/books/' + self.book_id
        response = client.put(book, headers=headers, data={
            'file': (io.BytesIO(b'%PDF-1.7\n'), 'Story.pdf'),
            'title': 'Story', 'type': 'PDF', 'style': 'botanical', 'total': '2',
        })
        self.assertEqual(response.status_code, 201)
        first = '01234567-89ab-cdef-0123-456789abcdef'
        second = 'fedcba98-7654-3210-fedc-ba9876543210'
        passage = {'page': 2, 'text': 'A passage', 'rects': [[1000, 2000, 3500, 2300]]}

        def save(position):
            return client.patch('/api/library/progress', headers=headers,
                                json={'positions': {self.book_id: position}})

        self.assertEqual(save({'marks': [1], 'highlights': {first: passage}}).status_code, 204)
        self.assertEqual(save({'highlights': {second: passage}}).status_code, 204)
        self.assertEqual(save({'highlights': {first: None}}).status_code, 204)
        self.assertEqual(save({'highlights': {second: {
            **passage, 'rects': [[3500, 2000, 1000, 2300]],
        }}}).status_code, 400)

        restored = create_app(self.config).test_client()
        headers = self.account_headers(self.auth(restored, 'login'))
        position = restored.get('/api/library', headers=headers).json['state']['positions'][self.book_id]
        self.assertEqual(position['highlights'], {second: passage})
        self.assertEqual(position['marks'], [1])

    def test_registration_login_and_session_revocation(self):
        client = self.app.test_client()
        self.assertIsNone(client.get('/api/auth/session').json['user'])
        self.assertEqual(self.auth(client, password='short').status_code, 400)
        registered = self.auth(client)
        self.assertEqual(registered.status_code, 201)
        self.assertIn('HttpOnly', registered.headers['Set-Cookie'])
        self.assertEqual(self.auth(client, username='READER_ONE').status_code, 409)
        self.assertEqual(self.auth(client, 'login', password='wrong-password').status_code, 401)
        self.assertEqual(client.post('/api/auth/logout').status_code, 403)

        old_cookie = client.get_cookie('leaf_session')
        self.assertEqual(client.post('/api/auth/logout', headers=self.account_headers(registered)).status_code, 204)
        client.set_cookie('leaf_session', old_cookie.value)
        self.assertIsNone(client.get('/api/auth/session').json['user'])
        logged_in = self.auth(client, 'login', username='READER_ONE')
        self.assertEqual(logged_in.json, registered.json)

    def test_library_files_progress_and_streaks_are_isolated_and_persistent(self):
        first = self.app.test_client()
        second = self.app.test_client()
        first_headers = self.account_headers(self.auth(first))
        second_headers = self.account_headers(self.auth(second, username='reader_two'))
        book = '/api/library/books/' + self.book_id
        library = '/api/library'
        progress = '/api/library/progress'
        content = b'First reader\'s book'
        response = first.put(book, headers=first_headers, data={
            'file': (io.BytesIO(content), 'Story.txt'),
            'title': 'Story', 'type': 'TXT', 'style': 'botanical', 'total': '3',
        })
        self.assertEqual(response.status_code, 201)
        self.assertEqual(first.get(book + '/content', headers=first_headers).data, content)
        self.assertEqual(second.get(book + '/content', headers=second_headers).status_code, 404)
        self.assertEqual(second.get(library, headers=first_headers).status_code, 401)
        self.assertEqual(self.app.test_client().get(library, headers=first_headers).status_code, 401)

        reading = {
            'positions': {self.book_id: {'page': 2, 'marks': [2], 'total': 3}, 's4': {'page': 2}},
            'days': {'2026-12-11': {'seconds': 600, 'done': True}},
            'last': self.book_id,
        }
        self.assertEqual(first.patch(progress, headers=first_headers, json=reading).status_code, 204)
        self.assertEqual(second.patch(progress, headers=first_headers, json=reading).status_code, 401)
        self.assertEqual(second.patch(progress, headers=second_headers, json={'positions': reading['positions']}).status_code, 204)
        empty = second.get(library, headers=second_headers).json
        self.assertEqual(empty['books'], [])
        self.assertEqual(empty['state']['days'], {})
        self.assertNotIn(self.book_id, empty['state']['positions'])

        restarted = create_app(self.config).test_client()
        headers = self.account_headers(self.auth(restarted, 'login'))
        restored = restarted.get(library, headers=headers).json
        self.assertEqual(restored['books'][0]['title'], 'Story')
        self.assertEqual(restored['state']['positions'][self.book_id], reading['positions'][self.book_id])
        self.assertEqual(restored['state']['days'], reading['days'])
        self.assertEqual(restored['state']['last'], self.book_id)

        self.assertEqual(restarted.delete(book, headers=headers).status_code, 204)
        removed = restarted.get(library, headers=headers).json
        self.assertEqual(removed['books'], [])
        self.assertNotIn(self.book_id, removed['state']['positions'])
        self.assertIsNone(removed['state']['last'])
        self.assertEqual(removed['state']['days'], reading['days'])
