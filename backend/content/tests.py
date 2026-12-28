import json
import tempfile
from io import StringIO
from pathlib import Path
from unittest.mock import patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.contrib.auth import get_user_model
from ninja_jwt.tokens import RefreshToken
from users.models import TTSPointSession

from .models import FeatureSetting, Vocab, Kanji, Grammar, GrammarSentence, WordType, CurriculumLevel, ReferenceBook, CurriculumUnit, Particle, ChangelogRelease
from .admin_api import _save_bunpo_sentences
from .grammar_relations import generate_bunpo_slug


class BunpoBulkImportTests(TestCase):
    endpoint = '/api/content/grammar/bulk-import'

    def setUp(self):
        self.admin = get_user_model().objects.create_user(username='bunpo-import-admin', is_staff=True)
        self.regular_user = get_user_model().objects.create_user(username='bunpo-import-user')

    def auth_headers(self, user):
        token = RefreshToken.for_user(user).access_token
        return {'HTTP_AUTHORIZATION': f'Bearer {token}'}

    def make_item(self, title, slug, level=5):
        return {
            'title': title,
            'slug': slug,
            'jlpt_level': level,
            'structure': 'N1 は N2 です',
            'explanation': 'Pernyataan nominal sopan.',
            'sections': {
                'mainFunction': {'summary': 'Fungsi', 'points': ['Poin']},
                'sentencePattern': {'formula': 'N1 は N2 です。', 'variations': [], 'notes': []},
                'examples': [],
                'comparison': {'summary': '', 'items': []},
                'nuance': {'summary': '', 'points': []},
                'coreExplanation': {'summary': '', 'text': ''},
                'commonMistakes': [],
                'faq': [],
                'conceptMap': {
                    'summary': '',
                    'nodes': [{'id': 'topic', 'label': 'Topik', 'type': 'noun'}],
                    'edges': [{'from': 'topic', 'to': 'topic', 'label': 'ditandai'}],
                },
            },
        }

    def test_staff_imports_batch_and_public_grammar_contains_sections(self):
        single_response = self.client.post(
            self.endpoint,
            data=json.dumps([self.make_item('～は～です', 'wa-desu')], ensure_ascii=False),
            content_type='application/json',
            secure=True,
            **self.auth_headers(self.admin),
        )
        self.assertEqual(single_response.status_code, 200, single_response.content)
        original_id = Grammar.objects.get(slug='wa-desu').id

        items = [
            self.make_item('～は～です', 'wa-desu'),
            self.make_item('～も～です', 'mo-desu'),
            self.make_item('～ではありません', 'ja-arimasen'),
        ]
        response = self.client.post(
            self.endpoint,
            data=json.dumps(items, ensure_ascii=False),
            content_type='application/json',
            secure=True,
            **self.auth_headers(self.admin),
        )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()['count'], 3)
        record = Grammar.objects.get(slug='wa-desu')
        self.assertEqual(record.id, original_id)
        self.assertEqual(record.sections['mainFunction']['summary'], 'Fungsi')
        self.assertEqual(record.sections['conceptMap']['edges'][0]['from'], 'topic')
        self.assertEqual(record.tags, [])
        self.assertNotIn('miniPractice', record.sections)
        record.sections['miniPractice'] = [{'question': 'legacy'}]
        record.save(update_fields=['sections'])

        public_response = self.client.get('/api/content/grammar?limit=30&page=1', secure=True)
        public_record = next(item for item in public_response.json()['items'] if item['slug'] == 'wa-desu')
        self.assertEqual(public_record['sections']['mainFunction']['summary'], 'Fungsi')
        self.assertNotIn('miniPractice', public_record['sections'])

    def test_bulk_import_ignores_mini_practice_and_unknown_section_keys(self):
        item = self.make_item('～は～です', 'wa-desu')
        item['sections']['miniPractice'] = [{'question': 'legacy'}]
        item['sections']['mainFuncton'] = {'summary': 'typo'}

        response = self.client.post(
            self.endpoint,
            data=json.dumps([item], ensure_ascii=False),
            content_type='application/json',
            secure=True,
            **self.auth_headers(self.admin),
        )

        self.assertEqual(response.status_code, 200, response.content)
        sections = Grammar.objects.get(slug='wa-desu').sections
        self.assertNotIn('miniPractice', sections)
        self.assertNotIn('mainFuncton', sections)

    def test_bulk_import_without_mini_practice_is_valid(self):
        response = self.client.post(
            self.endpoint,
            data=json.dumps([self.make_item('～は～です', 'wa-desu')], ensure_ascii=False),
            content_type='application/json',
            secure=True,
            **self.auth_headers(self.admin),
        )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertNotIn('miniPractice', Grammar.objects.get(slug='wa-desu').sections)

    def test_bulk_import_without_title_fails_clearly(self):
        item = self.make_item('～は～です', 'wa-desu')
        item.pop('title')

        response = self.client.post(
            self.endpoint,
            data=json.dumps([item], ensure_ascii=False),
            content_type='application/json',
            secure=True,
            **self.auth_headers(self.admin),
        )

        self.assertEqual(response.status_code, 422)
        self.assertIn("field wajib 'title'", response.json()['detail'])
        self.assertEqual(Grammar.objects.count(), 0)

    def test_invalid_item_rejects_entire_batch_with_indexed_errors(self):
        valid_item = self.make_item('～は～です', 'wa-desu')
        invalid_item = self.make_item('～も～です', 'mo-desu')
        invalid_item['jlpt_level'] = 'N5'
        invalid_item['sections'].pop('mainFunction')

        response = self.client.post(
            self.endpoint,
            data=json.dumps([valid_item, invalid_item], ensure_ascii=False),
            content_type='application/json',
            secure=True,
            **self.auth_headers(self.admin),
        )

        self.assertEqual(response.status_code, 422)
        detail = response.json()['detail']
        self.assertIn("Data ke-2", detail)
        self.assertIn("jlpt_level", detail)
        self.assertIn("mainFunction", detail)
        self.assertEqual(Grammar.objects.count(), 0)

    def test_non_staff_user_cannot_import(self):
        response = self.client.post(
            self.endpoint,
            data=json.dumps([self.make_item('～は～です', 'wa-desu')], ensure_ascii=False),
            content_type='application/json',
            secure=True,
            **self.auth_headers(self.regular_user),
        )

        self.assertEqual(response.status_code, 403)
        self.assertEqual(Grammar.objects.count(), 0)


class VocabListApiTests(TestCase):
    def setUp(self):
        FeatureSetting.objects.create(
            key='vocab_visibility',
            value={'disabled_levels': [1, 2, 3]},
        )
        Vocab.objects.create(word='word-four', reading='reading-four', meaning='meaning-four', jlpt_level=4)
        Vocab.objects.create(word='word-five', reading='reading-five', meaning='meaning-five', jlpt_level=5)

    def test_vocab_list_uses_clean_paginated_response_contract(self):
        response = self.client.get('/api/content/vocab?level=4%2C5&limit=30&page=1', secure=True)

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(set(payload), {'items', 'total', 'page', 'pages'})
        self.assertEqual([item['jlpt_level'] for item in payload['items']], [4, 5])

    def test_vocab_list_excludes_disabled_levels_when_explicitly_requested(self):
        response = self.client.get('/api/content/vocab?level=1%2C2%2C3&limit=30&page=1', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['items'], [])


@override_settings(CACHES={
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        'LOCATION': 'content-kotoba-static-route-tests',
    }
})
class KotobaStaticEndpointRoutingTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username='kotoba-route-user',
            is_staff=True,
        )
        token = RefreshToken.for_user(self.user).access_token
        self.auth_headers = {'HTTP_AUTHORIZATION': f'Bearer {token}'}

    def test_sync_route_is_not_captured_as_a_vocab_id(self):
        with patch('utils.kotoba_sync.sync_kotoba_data', return_value={'synced': 0}) as sync:
            response = self.client.post(
                '/api/content/kotoba/sync',
                data=json.dumps({'data': []}),
                content_type='application/json',
                secure=True,
                **self.auth_headers,
            )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json(), {'synced': 0})
        sync.assert_called_once_with([])

    def test_translate_route_is_not_captured_as_a_vocab_id(self):
        with (
            patch('utils.kotoba_sync.translate_ja_to_id', return_value='test meaning'),
            patch('utils.kotoba_sync.generate_furigana', return_value='テスト'),
        ):
            response = self.client.post(
                '/api/content/kotoba/translate',
                data=json.dumps({'text': 'テスト'}),
                content_type='application/json',
                secure=True,
                **self.auth_headers,
            )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(
            response.json(),
            {'word': 'テスト', 'meaning': 'test meaning', 'furigana': 'テスト'},
        )

    def test_import_route_is_not_captured_as_a_vocab_id(self):
        upload = SimpleUploadedFile('kotoba.json', b'[]', content_type='application/json')
        with patch('utils.kotoba_sync.sync_kotoba_data', return_value={'synced': 0}) as sync:
            response = self.client.post(
                '/api/content/kotoba/import',
                {'file': upload},
                secure=True,
                **self.auth_headers,
            )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json(), {'synced': 0})
        sync.assert_called_once_with([])


class GrammarListPaginationTests(TestCase):
    def test_tied_grammar_rows_have_stable_order_across_pages(self):
        grammars = [
            Grammar.objects.create(
                title='Same title',
                slug=f'same-title-{index}',
                structure='Structure',
                explanation='Explanation',
                chapter=1,
                jlpt_level=5,
            )
            for index in range(3)
        ]

        first_page = self.client.get('/api/content/grammar?limit=2&page=1', secure=True)
        second_page = self.client.get('/api/content/grammar?limit=2&page=2', secure=True)

        self.assertEqual(first_page.status_code, 200)
        self.assertEqual(second_page.status_code, 200)
        actual_ids = [item['id'] for item in first_page.json()['items'] + second_page.json()['items']]
        expected_ids = [str(grammar.id) for grammar in sorted(grammars, key=lambda grammar: str(grammar.id))]
        self.assertEqual(actual_ids, expected_ids)


class AdminGrammarListTests(TestCase):
    def test_paginated_admin_list_normalizes_legacy_json_fields(self):
        admin = get_user_model().objects.create_user(username='grammar-list-admin', is_staff=True)
        grammar = Grammar.objects.create(
            title='Legacy grammar',
            slug='legacy-grammar',
            structure='N は N です',
            explanation='Explanation',
            chapter=1,
            jlpt_level=5,
            sections=['legacy malformed sections'],
            tags=['valid', 5],
            sentences=[None, 'legacy sentence', {'jp': 'これは本です。'}],
        )
        token = RefreshToken.for_user(admin).access_token

        response = self.client.get(
            '/api/admin/grammar?page=1&limit=20',
            secure=True,
            HTTP_AUTHORIZATION=f'Bearer {token}',
        )

        self.assertEqual(response.status_code, 200, response.content)
        payload = response.json()
        self.assertEqual(payload['total'], 1)
        self.assertEqual(payload['items'][0]['id'], str(grammar.id))
        self.assertIsNone(payload['items'][0]['sections'])
        self.assertEqual(payload['items'][0]['tags'], ['valid'])
        self.assertEqual(payload['items'][0]['sentences'], [{'jp': 'これは本です。'}])

    def test_paginated_admin_list_does_not_apply_import_constraints_to_legacy_rows(self):
        admin = get_user_model().objects.create_user(username='grammar-legacy-admin', is_staff=True)
        grammar = Grammar.objects.create(
            title='Legacy grammar',
            slug='legacy-out-of-range',
            structure='Legacy structure',
            explanation='x' * 10001,
            chapter=-1,
            jlpt_level=6,
            sentences=[],
        )
        token = RefreshToken.for_user(admin).access_token

        response = self.client.get(
            '/api/admin/grammar?page=1&limit=20',
            secure=True,
            HTTP_AUTHORIZATION=f'Bearer {token}',
        )

        self.assertEqual(response.status_code, 200, response.content)
        item = response.json()['items'][0]
        self.assertEqual(item['id'], str(grammar.id))
        self.assertEqual(item['chapter'], -1)
        self.assertEqual(item['jlpt_level'], 6)
        self.assertEqual(len(item['explanation']), 10001)


class AdminBunpoCrudRouteTests(TestCase):
    def test_title_slug_uses_romanized_pattern(self):
        self.assertEqual(generate_bunpo_slug('は'), 'wa')
        self.assertEqual(generate_bunpo_slug('～は～です'), 'wa-desu')

    def test_detail_and_update_use_admin_bunpo_route(self):
        admin = get_user_model().objects.create_user(username='bunpo-crud-admin', is_staff=True)
        grammar = Grammar.objects.create(
            title='Legacy title',
            slug='legacy-title',
            structure='N は N です',
            explanation='Old explanation',
            sections={'mainFunction': {'summary': 'Fungsi lama', 'points': []}},
            source_data={
                'kelompok': 'Partikel',
                'url': 'https://example.com/old',
                'detail': {'bagian': [{'judul': 'Topik lama', 'isi': ['Isi lama']}]},
            },
            chapter=1,
            jlpt_level=5,
            sentences=[],
        )
        token = RefreshToken.for_user(admin).access_token
        headers = {'HTTP_AUTHORIZATION': f'Bearer {token}'}
        detail_url = f'/api/admin/bunpo/{grammar.id}'

        detail_response = self.client.get(detail_url, secure=True, **headers)
        self.assertEqual(detail_response.status_code, 200, detail_response.content)
        self.assertEqual(detail_response.json()['title'], 'Legacy title')
        self.assertEqual(detail_response.json()['slug'], 'legacy-title')
        self.assertEqual(detail_response.json()['sections']['mainFunction']['summary'], 'Fungsi lama')
        self.assertEqual(detail_response.json()['source_data']['kelompok'], 'Partikel')

        updated_source_data = {
            'kelompok': 'Kata Sifat',
            'url': 'https://example.com/new',
            'judul_halaman': 'Judul halaman baru',
            'detail': {'bagian': [{'judul': 'Topik baru', 'isi': ['Paragraf baru']}]},
        }

        update_response = self.client.put(
            detail_url,
            data=json.dumps({
                'title': 'Updated title',
                'structure': 'N が あります',
                'explanation': 'Updated explanation',
                'chapter': 2,
                'jlpt_level': 4,
                'sentences': [],
                'source_data': updated_source_data,
            }),
            content_type='application/json',
            secure=True,
            **headers,
        )
        self.assertEqual(update_response.status_code, 200, update_response.content)
        grammar.refresh_from_db()
        self.assertEqual(grammar.title, 'Updated title')
        self.assertEqual(grammar.chapter, 2)
        self.assertEqual(grammar.sections, {})
        self.assertEqual(grammar.source_data, updated_source_data)

    def test_update_without_source_data_preserves_existing_material(self):
        admin = get_user_model().objects.create_user(username='bunpo-preserve-source-admin', is_staff=True)
        grammar = Grammar.objects.create(
            title='Bunpo materi',
            structure='N が',
            explanation='Penjelasan',
            source_data={'kelompok': 'Partikel', 'detail': {'bagian': [{'judul': 'Topik', 'isi': ['Isi'] }]}},
            chapter=0,
            jlpt_level=5,
            sentences=[],
        )
        token = RefreshToken.for_user(admin).access_token
        headers = {'HTTP_AUTHORIZATION': f'Bearer {token}'}
        response = self.client.put(
            f'/api/admin/bunpo/{grammar.id}',
            data=json.dumps({
                'title': grammar.title,
                'structure': grammar.structure,
                'explanation': grammar.explanation,
                'chapter': grammar.chapter,
                'jlpt_level': grammar.jlpt_level,
                'sentences': [],
            }),
            content_type='application/json',
            secure=True,
            **headers,
        )

        self.assertEqual(response.status_code, 200, response.content)
        grammar.refresh_from_db()
        self.assertEqual(grammar.source_data['detail']['bagian'][0]['isi'], ['Isi'])

    def test_material_example_expression_is_saved_and_returned(self):
        admin = get_user_model().objects.create_user(username='bunpo-material-expression-admin', is_staff=True)
        expression = Vocab.objects.create(
            word='〜の一つ',
            reading='no hitotsu',
            meaning='salah satu',
            word_type=WordType.EXPRESSION,
            jlpt_level=4,
        )
        grammar = Grammar.objects.create(
            title='Nの一つ',
            structure='Nの一つ',
            explanation='Penjelasan',
            chapter=0,
            jlpt_level=4,
            sentences=[],
        )
        token = RefreshToken.for_user(admin).access_token
        headers = {'HTTP_AUTHORIZATION': f'Bearer {token}'}
        source_data = {
            'kelompok': 'Ungkapan',
            'detail': {
                'bagian': [{
                    'judul': 'Contoh',
                    'isi': [{
                        'type': 'example',
                        'jp': '読書は趣味の一つです。',
                        'reading': '',
                        'id': 'Membaca adalah salah satu hobi.',
                        'expression_ids': [str(expression.id)],
                    }],
                }],
            },
        }

        response = self.client.put(
            f'/api/admin/bunpo/{grammar.id}',
            data=json.dumps({
                'title': grammar.title,
                'structure': grammar.structure,
                'explanation': grammar.explanation,
                'chapter': grammar.chapter,
                'jlpt_level': grammar.jlpt_level,
                'sentences': [],
                'source_data': source_data,
            }),
            content_type='application/json',
            secure=True,
            **headers,
        )

        self.assertEqual(response.status_code, 200, response.content)
        grammar.refresh_from_db()
        self.assertEqual(grammar.source_data, source_data)
        detail_response = self.client.get(
            f'/api/admin/bunpo/{grammar.id}',
            secure=True,
            **headers,
        )
        self.assertEqual(detail_response.status_code, 200, detail_response.content)
        saved_example = detail_response.json()['source_data']['detail']['bagian'][0]['isi'][0]
        self.assertEqual(saved_example['expressions'][0]['id'], str(expression.id))
        self.assertTrue(saved_example['reading'])

        source_data['detail']['bagian'][0]['isi'][0]['expression_ids'] = ['not-a-valid-uuid']
        invalid_response = self.client.put(
            f'/api/admin/bunpo/{grammar.id}',
            data=json.dumps({
                'title': grammar.title,
                'structure': grammar.structure,
                'explanation': grammar.explanation,
                'chapter': grammar.chapter,
                'jlpt_level': grammar.jlpt_level,
                'sentences': [],
                'source_data': source_data,
            }),
            content_type='application/json',
            secure=True,
            **headers,
        )
        self.assertEqual(invalid_response.status_code, 400)
        grammar.refresh_from_db()
        self.assertEqual(grammar.source_data['detail']['bagian'][0]['isi'][0]['expression_ids'], [str(expression.id)])

    def test_material_source_slug_survives_duplicate_pattern_and_title_edit(self):
        admin = get_user_model().objects.create_user(username='bunpo-material-slug-admin', is_staff=True)
        grammar = Grammar.objects.create(
            title='～そうです',
            slug='soudesu-0211',
            structure='～そうです',
            explanation='Katanya / kabar',
            source_data={'id_materi': '0211', 'detail': {'bagian': []}},
            chapter=0,
            jlpt_level=4,
            sentences=[],
        )
        headers = {'HTTP_AUTHORIZATION': f'Bearer {RefreshToken.for_user(admin).access_token}'}
        detail_url = f'/api/admin/bunpo/{grammar.id}'

        detail_response = self.client.get(detail_url, secure=True, **headers)
        self.assertEqual(detail_response.status_code, 200, detail_response.content)
        self.assertEqual(detail_response.json()['slug'], 'soudesu-0211')

        update_response = self.client.put(
            detail_url,
            data=json.dumps({
                'title': '～そうでした',
                'structure': grammar.structure,
                'explanation': grammar.explanation,
                'chapter': 0,
                'jlpt_level': 4,
                'sentences': [],
            }),
            content_type='application/json',
            secure=True,
            **headers,
        )
        self.assertEqual(update_response.status_code, 200, update_response.content)
        grammar.refresh_from_db()
        self.assertEqual(grammar.slug, 'soudeshita-0211')
        self.assertEqual(update_response.json()['slug'], 'soudeshita-0211')


class AdminKanjiCrudRouteTests(TestCase):
    def test_create_read_update_delete(self):
        admin = get_user_model().objects.create_user(username='kanji-crud-admin', is_staff=True)
        token = RefreshToken.for_user(admin).access_token
        headers = {'HTTP_AUTHORIZATION': f'Bearer {token}'}
        create_response = self.client.post(
            '/api/admin/kanji',
            data=json.dumps({
                'character': '森',
                'meaning': 'hutan',
                'onyomi': ['シン'],
                'kunyomi': ['もり'],
                'strokes': 12,
                'jlpt_level': 5,
                'radical': '木',
                'word_type': '',
                'examples': [{'word': '森林', 'reading': 'しんりん', 'meaning': 'hutan'}],
            }),
            content_type='application/json', secure=True, **headers,
        )
        self.assertEqual(create_response.status_code, 200, create_response.content)
        kanji_id = create_response.json()['id']
        detail_url = f'/api/admin/kanji/{kanji_id}'
        self.assertEqual(self.client.get(detail_url, secure=True, **headers).status_code, 200)

        update_payload = {
            'character': '林', 'meaning': 'rimba', 'onyomi': ['リン'],
            'kunyomi': ['はやし'], 'strokes': 8, 'jlpt_level': 4,
            'radical': '木', 'word_type': '', 'examples': [],
        }
        update_response = self.client.put(
            detail_url, data=json.dumps(update_payload),
            content_type='application/json', secure=True, **headers,
        )
        self.assertEqual(update_response.status_code, 200, update_response.content)
        self.assertEqual(update_response.json()['meaning'], 'rimba')
        self.assertEqual(self.client.delete(detail_url, secure=True, **headers).status_code, 200)


class AdminKotobaCrudRouteTests(TestCase):
    def test_create_read_update_delete(self):
        admin = get_user_model().objects.create_user(username='kotoba-crud-admin', is_staff=True)
        token = RefreshToken.for_user(admin).access_token
        headers = {'HTTP_AUTHORIZATION': f'Bearer {token}'}
        create_response = self.client.post(
            '/api/admin/vocab',
            data=json.dumps({
                'word': '勉強', 'reading': 'べんきょう', 'meaning': 'belajar',
                'word_type': 'noun', 'jlpt_level': 5,
                'examples': [{'sentence': '勉強します。', 'meaning': 'Saya belajar.'}],
            }),
            content_type='application/json', secure=True, **headers,
        )
        self.assertEqual(create_response.status_code, 200, create_response.content)
        vocab_id = create_response.json()['id']
        detail_url = f'/api/admin/vocab/{vocab_id}'
        self.assertEqual(self.client.get(detail_url, secure=True, **headers).status_code, 200)

        update_response = self.client.put(
            detail_url,
            data=json.dumps({
                'word': '勉強', 'reading': 'べんきょう', 'meaning': 'kegiatan belajar',
                'word_type': 'noun', 'jlpt_level': 4, 'examples': [],
            }),
            content_type='application/json', secure=True, **headers,
        )
        self.assertEqual(update_response.status_code, 200, update_response.content)
        self.assertEqual(update_response.json()['meaning'], 'kegiatan belajar')
        self.assertEqual(self.client.delete(detail_url, secure=True, **headers).status_code, 200)


class AdminStatsTests(TestCase):
    def test_stats_include_dashboard_counts(self):
        admin = get_user_model().objects.create_user(username='stats-admin', is_staff=True)
        TTSPointSession.objects.create(user=admin, points=1)
        token = RefreshToken.for_user(admin).access_token

        response = self.client.get(
            '/api/admin/stats',
            secure=True,
            HTTP_AUTHORIZATION=f'Bearer {token}',
        )

        self.assertEqual(response.status_code, 200, response.content)
        payload = response.json()
        self.assertEqual(payload['user_count'], 1)
        self.assertEqual(payload['vocab_count'], 0)
        self.assertEqual(payload['kanji_count'], 0)
        self.assertEqual(payload['tts_session_count'], 1)

class ChangelogReleaseApiTests(TestCase):
    def setUp(self):
        self.admin = get_user_model().objects.create_user(username='changelog-admin', is_staff=True)
        self.token = RefreshToken.for_user(self.admin).access_token
        self.headers = {'HTTP_AUTHORIZATION': f'Bearer {self.token}'}

    def payload(self, **overrides):
        return {
            'version': 'v2.0.0',
            'title': 'Rilis Baru',
            'summary': 'Ringkasan pembaruan.',
            'markdown': '## Fitur baru\n\n- Markdown **didukung**.',
            'category': 'feature',
            'badge': 'Terbaru',
            'release_date': '2026-12-25',
            'is_published': False,
            **overrides,
        }

    def test_public_endpoint_only_returns_published_releases(self):
        ChangelogRelease.objects.create(**self.payload())
        published = ChangelogRelease.objects.create(**self.payload(
            version='v1.9.0',
            is_published=True,
        ))

        response = self.client.get('/api/content/changelog', secure=True)

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual([release['version'] for release in response.json()], ['v1.9.0'])
        self.assertEqual(response.json()[0]['id'], published.id)
        self.assertEqual(response.json()[0]['markdown'], '## Fitur baru\n\n- Markdown **didukung**.')

    def test_admin_can_create_update_publish_export_and_delete_release(self):
        create_response = self.client.post(
            '/api/admin/changelog',
            data=json.dumps(self.payload()),
            content_type='application/json',
            secure=True,
            **self.headers,
        )
        self.assertEqual(create_response.status_code, 200, create_response.content)
        release_id = create_response.json()['id']

        detail_response = self.client.get(
            f'/api/admin/changelog/{release_id}',
            secure=True,
            **self.headers,
        )
        self.assertEqual(detail_response.status_code, 200, detail_response.content)

        update_response = self.client.put(
            f'/api/admin/changelog/{release_id}',
            data=json.dumps(self.payload(title='Judul diperbarui', is_published=True)),
            content_type='application/json',
            secure=True,
            **self.headers,
        )
        self.assertEqual(update_response.status_code, 200, update_response.content)
        self.assertEqual(update_response.json()['title'], 'Judul diperbarui')

        export_response = self.client.get(
            f'/api/admin/changelog/{release_id}/export',
            secure=True,
            **self.headers,
        )
        self.assertEqual(export_response.status_code, 200, export_response.content)
        self.assertIn('text/markdown', export_response['Content-Type'])
        self.assertIn('## Fitur baru', export_response.content.decode())

        public_response = self.client.get('/api/content/changelog', secure=True)
        self.assertEqual(public_response.status_code, 200, public_response.content)
        self.assertEqual(public_response.json()[0]['version'], 'v2.0.0')

        delete_response = self.client.delete(
            f'/api/admin/changelog/{release_id}',
            secure=True,
            **self.headers,
        )
        self.assertEqual(delete_response.status_code, 200, delete_response.content)
        self.assertEqual(self.client.get('/api/content/changelog', secure=True).json(), [])

    def test_non_admin_cannot_manage_releases_and_duplicate_version_is_rejected(self):
        user = get_user_model().objects.create_user(username='changelog-user')
        user_token = RefreshToken.for_user(user).access_token
        user_headers = {'HTTP_AUTHORIZATION': f'Bearer {user_token}'}

        forbidden_response = self.client.post(
            '/api/admin/changelog',
            data=json.dumps(self.payload()),
            content_type='application/json',
            secure=True,
            **user_headers,
        )
        self.assertEqual(forbidden_response.status_code, 403, forbidden_response.content)

        ChangelogRelease.objects.create(**self.payload())
        duplicate_response = self.client.post(
            '/api/admin/changelog',
            data=json.dumps(self.payload()),
            content_type='application/json',
            secure=True,
            **self.headers,
        )
        self.assertEqual(duplicate_response.status_code, 409, duplicate_response.content)


class KanjiListApiTests(TestCase):
    def setUp(self):
        FeatureSetting.objects.update_or_create(
            key='kanji_visibility',
            defaults={'value': {'disabled_levels': [1, 2, 3]}},
        )
        Kanji.objects.create(character='四', meaning='four', strokes=5, jlpt_level=4)
        Kanji.objects.create(character='五', meaning='five', strokes=4, jlpt_level=5)

    def test_kanji_list_excludes_disabled_levels_when_explicitly_requested(self):
        response = self.client.get('/api/content/kanji?level=1%2C2%2C3&limit=30&page=1', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['items'], [])

    def test_kanji_list_can_return_random_samples_for_a_level(self):
        response = self.client.get(
            '/api/content/kanji?level=4&limit=3&page=1&random_order=true',
            secure=True,
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['items'])
        self.assertTrue(all(item['jlpt_level'] == 4 for item in response.json()['items']))

    def test_kanji_list_uses_one_vocab_query_for_word_types_and_example_fallbacks(self):
        Vocab.objects.create(
            word='四',
            reading='よん',
            meaning='empat',
            word_type=WordType.NOUN,
        )
        Vocab.objects.create(
            word='五つ',
            reading='いつつ',
            meaning='lima benda',
            word_type=WordType.NOUN,
        )

        with self.assertNumQueries(4):
            response = self.client.get('/api/content/kanji?level=4%2C5&limit=30&page=1', secure=True)

        self.assertEqual(response.status_code, 200, response.content)
        items = {item['character']: item for item in response.json()['items']}
        self.assertEqual(items['四']['word_type'], WordType.NOUN)
        self.assertEqual(items['五']['examples'][0]['word'], '五つ')


class KanjiVisibilityDefaultsTests(TestCase):
    def test_all_levels_are_enabled_without_visibility_setting(self):
        FeatureSetting.objects.filter(key='kanji_visibility').delete()

        response = self.client.get('/api/content/kanji/visibility', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['disabled_levels'], [])
        self.assertEqual(response.json()['enabled_levels'], [1, 2, 3, 4, 5])


class KanjiSitemapLevelTests(TestCase):
    def test_sitemap_includes_level_for_records_with_colliding_readings(self):
        n1 = Kanji.objects.create(
            character='與',
            meaning='memberi',
            onyomi=['ヨ'],
            kunyomi=['あた.える'],
            strokes=14,
            jlpt_level=1,
        )
        n3 = Kanji.objects.create(
            character='与',
            meaning='memberi',
            onyomi=['ヨ'],
            kunyomi=['あた.える'],
            strokes=3,
            jlpt_level=3,
        )

        response = self.client.get('/api/content/kanji/sitemap', secure=True)

        self.assertEqual(response.status_code, 200)
        records = {item['id']: item for item in response.json()}
        self.assertEqual(records[str(n1.id)]['jlpt_level'], 1)
        self.assertEqual(records[str(n3.id)]['jlpt_level'], 3)


class BunpoVisibilityTests(TestCase):
    def setUp(self):
        FeatureSetting.objects.update_or_create(
            key='bunpo_visibility',
            defaults={'value': {'disabled_levels': [3]}},
        )
        self.disabled_grammar = Grammar.objects.create(title='N3 grammar', structure='N3', explanation='N3', chapter=1, jlpt_level=3)
        Grammar.objects.create(title='N4 grammar', structure='N4', explanation='N4', chapter=1, jlpt_level=4)

    def test_public_bunpo_visibility_reports_enabled_levels(self):
        response = self.client.get('/api/content/bunpo/visibility', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['disabled_levels'], [3])
        self.assertEqual(response.json()['enabled_levels'], [1, 2, 4, 5])

    def test_bunpo_list_hides_disabled_levels(self):
        response = self.client.get('/api/content/bunpo?limit=30&page=1', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item['jlpt_level'] for item in response.json()['items']], [4])

    def test_bunpo_detail_hides_disabled_level(self):
        response = self.client.get(f'/api/content/bunpo/{self.disabled_grammar.id}', secure=True)

        self.assertEqual(response.status_code, 404)


class BunpoSourceDataTests(TestCase):
    def setUp(self):
        self.source_record = {
            'kelompok': 'Bentuk Kata Kerja',
            'pola': '～てみる',
            'arti': 'Mencoba melakukan sesuatu.',
            'url': 'https://bunpou.jepang.org/materi/test',
            'detail': {
                'judul_halaman': '～てみる',
                'bagian': [{'judul': 'Contoh', 'isi': ['試してみる。', 'Mencoba.']}],
            },
        }

    def _write_source(self, records):
        temporary_file = tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', suffix='.json', delete=False)
        with temporary_file:
            json.dump(records, temporary_file, ensure_ascii=False)
        self.addCleanup(Path(temporary_file.name).unlink, missing_ok=True)
        return temporary_file.name

    def test_import_preserves_source_data_and_is_idempotent(self):
        source_path = self._write_source([self.source_record])
        first_output = StringIO()
        second_output = StringIO()

        call_command('import_bunpo_source', source_path, stdout=first_output, no_color=True)
        call_command('import_bunpo_source', source_path, stdout=second_output, no_color=True)

        grammar = Grammar.objects.get(title=self.source_record['pola'])
        self.assertEqual(grammar.source_data, self.source_record)
        self.assertEqual(grammar.structure, self.source_record['pola'])
        self.assertEqual(grammar.explanation, self.source_record['arti'])
        self.assertEqual(grammar.chapter, 0)
        self.assertEqual(grammar.jlpt_level, 3)
        self.assertEqual(first_output.getvalue().strip(), 'Import finished. Created: 1, already imported: 0.')
        self.assertEqual(second_output.getvalue().strip(), 'Import finished. Created: 0, already imported: 1.')

    def test_import_conflict_does_not_partially_create_records(self):
        Grammar.objects.create(
            title=self.source_record['pola'],
            structure='Existing structure',
            explanation='Existing explanation',
            chapter=1,
            jlpt_level=3,
        )
        another_record = {**self.source_record, 'pola': '～ながら', 'url': 'https://bunpou.jepang.org/materi/another'}
        source_path = self._write_source([another_record, self.source_record])

        with self.assertRaises(CommandError):
            call_command('import_bunpo_source', source_path)

        self.assertFalse(Grammar.objects.filter(title='～ながら').exists())
        self.assertEqual(Grammar.objects.count(), 1)

    def test_detail_api_returns_source_but_list_api_does_not(self):
        grammar = Grammar.objects.create(
            title=self.source_record['pola'],
            structure=self.source_record['pola'],
            explanation=self.source_record['arti'],
            chapter=0,
            jlpt_level=3,
            source_data=self.source_record,
        )

        detail = self.client.get(f'/api/content/bunpo/{grammar.id}', secure=True)
        listing = self.client.get('/api/content/bunpo?limit=30&page=1', secure=True)

        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()['source_data'], self.source_record)
        self.assertEqual(listing.status_code, 200)
        self.assertIsNone(listing.json()['items'][0].get('source_data'))


class CurriculumApiTests(TestCase):
    def setUp(self):
        self.levels = {level.code: level for level in CurriculumLevel.objects.all()}
        self.n4_book = ReferenceBook.objects.get(title='Minna no Nihongo Shokyu II')
        self.n4_unit = CurriculumUnit.objects.get(
            jlpt_level=self.levels['N4'],
            reference_book=self.n4_book,
            original_unit_number=1,
        )

    def test_all_jlpt_curriculum_levels_are_listed(self):
        response = self.client.get('/api/content/curriculum/levels', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item['code'] for item in response.json()], ['N5', 'N4', 'N3', 'N2', 'N1'])

    def test_books_are_filtered_by_level(self):
        response = self.client.get('/api/content/curriculum/books?level=N4', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item['title'] for item in response.json()], ['Minna no Nihongo Shokyu II'])

    def test_level_without_seeded_books_returns_an_empty_list(self):
        response = self.client.get('/api/content/curriculum/books?level=N3', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])

    def test_book_detail_includes_available_bibliography(self):
        response = self.client.get(f'/api/content/curriculum/books/{self.n4_book.id}', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['title'], 'Minna no Nihongo Shokyu II')
        self.assertEqual(response.json()['jlpt_levels'], ['N4'])
        self.assertEqual(response.json()['isbn'], '')

    def test_units_preserve_original_numbers_and_display_order(self):
        response = self.client.get(f'/api/content/curriculum/units?book={self.n4_book.id}', secure=True)

        self.assertEqual(response.status_code, 200)
        units = response.json()
        self.assertEqual(len(units), 25)
        self.assertEqual([unit['original_unit_number'] for unit in units], list(range(1, 26)))
        self.assertEqual([unit['display_order'] for unit in units], list(range(26, 51)))

    def test_same_original_number_from_another_book_is_not_mixed(self):
        book = ReferenceBook.objects.create(title='Manual N4 reference')
        book.jlpt_levels.add(self.levels['N4'])
        CurriculumUnit.objects.create(
            jlpt_level=self.levels['N4'], reference_book=book,
            original_unit_number=1, display_order=1,
        )

        response = self.client.get(f'/api/content/curriculum/units?book={book.id}', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 1)
        self.assertEqual(response.json()[0]['reference_book_title'], 'Manual N4 reference')

    def test_material_filter_uses_curriculum_unit_relation(self):
        grammar = Grammar.objects.create(
            title='Mapped N4 pattern', structure='N + です', explanation='Unit-scoped item',
            chapter=1, jlpt_level=4,
        )
        grammar.curriculum_units.add(self.n4_unit)
        vocab = Vocab.objects.create(word='一つ', reading='ひとつ', meaning='satu', jlpt_level=4)
        vocab.curriculum_units.add(self.n4_unit)
        kanji = Kanji.objects.create(character='一', meaning='satu', strokes=1, jlpt_level=5)
        kanji.curriculum_units.add(self.n4_unit)
        particle = Particle.objects.create(
            character='まで', meaning='sampai', explanation='Batas', jlpt_level=4,
        )
        particle.curriculum_units.add(self.n4_unit)
        Grammar.objects.create(
            title='Unmapped pattern', structure='N + でした', explanation='Legacy only',
            chapter=1, jlpt_level=4,
        )

        listing = self.client.get(f'/api/content/bunpo?unit={self.n4_unit.id}', secure=True)
        materials = self.client.get(f'/api/content/curriculum/units/{self.n4_unit.id}/materials', secure=True)

        self.assertEqual([item['title'] for item in listing.json()['items']], ['Mapped N4 pattern'])
        self.assertEqual([item['title'] for item in materials.json()['grammar']], ['Mapped N4 pattern'])
        self.assertEqual([item['word'] for item in materials.json()['vocab']], ['一つ'])
        self.assertEqual([item['character'] for item in materials.json()['kanji']], ['一'])
        self.assertEqual([item['character'] for item in materials.json()['particles']], ['まで'])

    def test_unknown_level_and_book_return_not_found(self):
        level_response = self.client.get('/api/content/curriculum/books?level=N0', secure=True)
        book_response = self.client.get('/api/content/curriculum/units?book=00000000-0000-0000-0000-000000000000', secure=True)

        self.assertEqual(level_response.status_code, 404)
        self.assertEqual(book_response.status_code, 404)

    def test_legacy_chapter_filter_remains_compatible(self):
        Grammar.objects.create(
            title='Legacy N3 pattern', structure='N3 pattern', explanation='Existing curriculum data',
            chapter=51, jlpt_level=3,
        )

        response = self.client.get('/api/content/bunpo?chapter=51', secure=True)

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item['chapter'] for item in response.json()['items']], [51])


class GrammarExpressionRelationTests(TestCase):
    def setUp(self):
        self.expression = Vocab.objects.create(
            word='〜の一つ',
            reading='no hitotsu',
            meaning='salah satu',
            word_type=WordType.EXPRESSION,
            jlpt_level=4,
        )
        self.grammar = Grammar.objects.create(
            title='Nの一つ',
            structure='Nの一つ',
            explanation='Salah satu dari sesuatu.',
            chapter=1,
            jlpt_level=4,
            sentences=[{'jp': '読書は趣味の一つです。', 'id': 'Membaca adalah salah satu hobi.'}],
        )
        sentence = GrammarSentence.objects.create(
            grammar=self.grammar,
            order=0,
            jp='読書は趣味の一つです。',
            translation='Membaca adalah salah satu hobi.',
        )
        sentence.expressions.add(self.expression)

    def test_public_bunpo_detail_includes_linked_expression(self):
        self.grammar.source_data = {
            'detail': {
                'bagian': [
                    {
                        'judul': 'Contoh',
                        'isi': [
                            '必死に練習した。',
                            {
                                'type': 'example',
                                'jp': '読書は趣味の一つです。',
                                'id': 'Membaca adalah salah satu hobi.',
                                'expression_ids': [str(self.expression.id)],
                            },
                            'Belajar 日本語.',
                        ],
                    },
                ],
            },
        }
        self.grammar.save(update_fields=['source_data'])

        response = self.client.get(f'/api/content/bunpo/{self.grammar.id}', secure=True)

        self.assertEqual(response.status_code, 200)
        sentence = response.json()['sentences'][0]
        self.assertEqual(sentence['expression_ids'], [str(self.expression.id)])
        self.assertEqual(sentence['expressions'][0]['word'], self.expression.word)
        self.assertTrue(sentence['reading'])
        self.assertTrue(response.json()['source_furigana'][0][0])
        self.assertTrue(response.json()['source_furigana'][0][1])
        self.assertEqual(response.json()['source_furigana'][0][2], '')
        material_example = response.json()['source_data']['detail']['bagian'][0]['isi'][1]
        self.assertEqual(material_example['expressions'][0]['id'], str(self.expression.id))
        self.assertTrue(material_example['reading'])

    def test_sentence_updates_replace_expression_relations(self):
        replacement = Vocab.objects.create(
            word='別の表現',
            reading='betsu no hyougen',
            meaning='ungkapan lain',
            word_type=WordType.EXPRESSION,
            jlpt_level=4,
        )

        _save_bunpo_sentences(self.grammar, [{
            'jp': '別の例文です。',
            'id': 'Ini contoh lain.',
            'expression_ids': [str(replacement.id)],
        }])

        sentence = self.grammar.sentence_records.get(order=0)
        self.assertEqual(sentence.jp, '別の例文です。')
        self.assertEqual(list(sentence.expressions.values_list('id', flat=True)), [replacement.id])
        self.assertEqual(self.grammar.sentences, [{'jp': '別の例文です。', 'id': 'Ini contoh lain.'}])


class N5SourceImportTests(TestCase):
    def _write_source(self, records):
        temporary_file = tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', suffix='.json', delete=False)
        with temporary_file:
            json.dump(records, temporary_file, ensure_ascii=False)
        self.addCleanup(Path(temporary_file.name).unlink, missing_ok=True)
        return temporary_file.name

    def _source_rows(self):
        return [
            {
                'kanji': f'語{index}',
                'kana': f'ご{index}',
                'arti': f'arti {index}',
                'word_type': 'noun',
                'no': index + 1,
            }
            for index in range(669)
        ]

    def test_import_reconciles_source_and_is_idempotent(self):
        from learning.models import UserVocabulary

        source_rows = self._source_rows()
        source_rows[1] = {
            **source_rows[1],
            'kanji': source_rows[0]['kanji'],
            'kana': source_rows[0]['kana'],
        }
        source_path = self._write_source(source_rows)
        existing = Vocab.objects.create(
            word=source_rows[0]['kanji'],
            reading=source_rows[0]['kana'],
            meaning='old meaning',
            word_type=WordType.PARTICLE,
            jlpt_level=5,
            examples=[{'jp': 'preserve'}],
        )
        stale = Vocab.objects.create(
            word='obsolete',
            reading='obsolete',
            meaning='not in source',
            jlpt_level=5,
        )
        n4_vocab = Vocab.objects.create(
            word='N4 word',
            reading='N4 reading',
            meaning='N4 meaning',
            jlpt_level=4,
        )
        user = get_user_model().objects.create_user(username='n5-import-test')
        saved = UserVocabulary.objects.create(user=user, vocabulary=existing)
        first_output = StringIO()
        second_output = StringIO()

        call_command(
            'import_jlpt_n5_source',
            source=source_path,
            stdout=first_output,
            no_color=True,
        )
        call_command(
            'import_jlpt_n5_source',
            source=source_path,
            stdout=second_output,
            no_color=True,
        )

        existing.refresh_from_db()
        self.assertEqual(Vocab.objects.filter(jlpt_level=5).count(), 669)
        self.assertEqual(
            Vocab.objects.filter(
                jlpt_level=5,
                word=source_rows[0]['kanji'],
                reading=source_rows[0]['kana'],
            ).count(),
            2,
        )
        self.assertEqual(existing.meaning, source_rows[0]['arti'])
        self.assertEqual(existing.word_type, 'noun')
        self.assertEqual(existing.examples, [{'jp': 'preserve'}])
        self.assertTrue(UserVocabulary.objects.filter(pk=saved.pk).exists())
        self.assertFalse(Vocab.objects.filter(pk=stale.pk).exists())
        self.assertTrue(Vocab.objects.filter(pk=n4_vocab.pk).exists())
        self.assertIn('669 rows', first_output.getvalue())
        self.assertIn('0 to create', second_output.getvalue())
        self.assertIn('0 obsolete rows will be removed', second_output.getvalue())

    def test_duplicate_source_entry_is_rejected_without_writes(self):
        source_rows = self._source_rows()
        source_rows[1] = {**source_rows[0], 'no': source_rows[1]['no']}
        source_path = self._write_source(source_rows)
        existing = Vocab.objects.create(
            word='keep',
            reading='keep',
            meaning='unchanged',
            jlpt_level=5,
        )

        with self.assertRaises(CommandError):
            call_command('import_jlpt_n5_source', source=source_path)

        existing.refresh_from_db()
        self.assertEqual(existing.meaning, 'unchanged')
        self.assertEqual(Vocab.objects.filter(jlpt_level=5).count(), 1)

    def test_obsolete_row_with_learning_data_blocks_the_import(self):
        from learning.models import UserVocabulary

        source_rows = self._source_rows()
        source_path = self._write_source(source_rows)
        existing = Vocab.objects.create(
            word=source_rows[0]['kanji'],
            reading=source_rows[0]['kana'],
            meaning='old meaning',
            jlpt_level=5,
        )
        stale = Vocab.objects.create(
            word='obsolete',
            reading='obsolete',
            meaning='not in source',
            jlpt_level=5,
        )
        user = get_user_model().objects.create_user(username='n5-import-linked')
        UserVocabulary.objects.create(user=user, vocabulary=stale)

        with self.assertRaises(CommandError):
            call_command('import_jlpt_n5_source', source=source_path)

        existing.refresh_from_db()
        self.assertEqual(existing.meaning, 'old meaning')
        self.assertTrue(Vocab.objects.filter(pk=stale.pk).exists())
        self.assertEqual(Vocab.objects.filter(jlpt_level=5).count(), 2)


class AddMissingN4VocabularyTests(TestCase):
    def _write_source(self, records):
        temporary_file = tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', suffix='.json', delete=False)
        with temporary_file:
            json.dump({'level': 'n4', 'total': len(records), 'data': records}, temporary_file, ensure_ascii=False)
        self.addCleanup(Path(temporary_file.name).unlink, missing_ok=True)
        return temporary_file.name

    def _source_rows(self):
        return [
            {
                'kanji': f'語{index}',
                'kana': f'ご{index}',
                'arti': f'arti {index}',
                'no': index + 1,
                'word_type': 'noun',
            }
            for index in range(581)
        ]

    def test_adds_only_missing_n4_entries_and_skips_existing_identities(self):
        source_rows = self._source_rows()
        source_path = self._write_source(source_rows)
        exact_match = Vocab.objects.create(
            word=source_rows[0]['kanji'],
            reading=source_rows[0]['kana'],
            meaning='existing meaning is left unchanged',
            jlpt_level=4,
        )
        split_match = Vocab.objects.create(
            word=f"{source_rows[1]['kanji']}ご",
            reading='1',
            meaning=source_rows[1]['arti'],
            jlpt_level=4,
        )
        n5_vocab = Vocab.objects.create(
            word='N5 word',
            reading='n5',
            meaning='N5 meaning',
            jlpt_level=5,
        )

        call_command('add_missing_n4_vocab', source=source_path)
        call_command('add_missing_n4_vocab', source=source_path)

        exact_match.refresh_from_db()
        split_match.refresh_from_db()
        self.assertEqual(Vocab.objects.filter(jlpt_level=4).count(), 581)
        self.assertEqual(exact_match.meaning, 'existing meaning is left unchanged')
        self.assertEqual(exact_match.word_type, None)
        self.assertEqual(split_match.word, f"{source_rows[1]['kanji']}ご")
        self.assertEqual(split_match.reading, '1')
        self.assertEqual(Vocab.objects.filter(jlpt_level=5).count(), 1)
        self.assertTrue(Vocab.objects.filter(pk=n5_vocab.pk).exists())

    def test_repeated_unmatched_source_identity_aborts_without_writes(self):
        source_rows = self._source_rows()
        source_rows[1] = {
            **source_rows[0],
            'no': source_rows[1]['no'],
            'arti': 'another sense',
        }
        source_path = self._write_source(source_rows)
        existing = Vocab.objects.create(
            word='keep',
            reading='keep',
            meaning='unchanged',
            jlpt_level=4,
        )

        with self.assertRaises(CommandError):
            call_command('add_missing_n4_vocab', source=source_path)

        existing.refresh_from_db()
        self.assertEqual(existing.meaning, 'unchanged')
        self.assertEqual(Vocab.objects.filter(jlpt_level=4).count(), 1)


class ReplaceN3VocabularyTests(TestCase):
    def _write_source(self, records):
        temporary_file = tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', suffix='.json', delete=False)
        with temporary_file:
            json.dump(
                {'level': 'n3', 'tipe': 'kosakata', 'total': len(records), 'data': records},
                temporary_file,
                ensure_ascii=False,
            )
        self.addCleanup(Path(temporary_file.name).unlink, missing_ok=True)
        return temporary_file.name

    def _source_rows(self):
        return [
            {
                'kanji': f'語{index}',
                'kana': f'ご{index}',
                'arti': f'arti {index}',
                'no': index + 1,
                'word_type': 'noun',
            }
            for index in range(1800)
        ]

    def test_replaces_n3_data_exactly_and_preserves_matched_ids(self):
        source_rows = self._source_rows()
        source_rows[1] = {
            **source_rows[1],
            'kanji': source_rows[0]['kanji'],
            'kana': source_rows[0]['kana'],
        }
        source_rows[1]['arti'] = 'sense kedua'
        source_path = self._write_source(source_rows)
        matched = Vocab.objects.create(
            word=source_rows[0]['kanji'],
            reading=source_rows[0]['kana'],
            meaning='old meaning',
            word_type=WordType.PARTICLE,
            jlpt_level=3,
            examples=[{'jp': 'preserve'}],
        )
        obsolete = Vocab.objects.create(
            word='obsolete',
            reading='obsolete',
            meaning='not in source',
            jlpt_level=3,
        )
        n2_vocab = Vocab.objects.create(
            word='N2 word',
            reading='N2 reading',
            meaning='N2 meaning',
            jlpt_level=2,
        )

        call_command('replace_n3_vocab_from_source', source=source_path)
        call_command('replace_n3_vocab_from_source', source=source_path)

        matched.refresh_from_db()
        self.assertEqual(Vocab.objects.filter(jlpt_level=3).count(), 1800)
        self.assertEqual(matched.meaning, source_rows[0]['arti'])
        self.assertEqual(matched.word_type, 'noun')
        self.assertEqual(matched.examples, [{'jp': 'preserve'}])
        self.assertTrue(Vocab.objects.filter(pk=matched.pk).exists())
        self.assertFalse(Vocab.objects.filter(pk=obsolete.pk).exists())
        self.assertTrue(Vocab.objects.filter(pk=n2_vocab.pk).exists())
        self.assertEqual(
            Vocab.objects.filter(
                jlpt_level=3,
                word=source_rows[0]['kanji'],
                reading=source_rows[0]['kana'],
            ).count(),
            2,
        )

    def test_duplicate_source_entry_is_rejected_before_writes(self):
        source_rows = self._source_rows()
        source_rows[1] = {**source_rows[0], 'no': source_rows[1]['no']}
        source_path = self._write_source(source_rows)
        existing = Vocab.objects.create(
            word='keep',
            reading='keep',
            meaning='unchanged',
            jlpt_level=3,
        )

        with self.assertRaises(CommandError):
            call_command('replace_n3_vocab_from_source', source=source_path)

        existing.refresh_from_db()
        self.assertEqual(existing.meaning, 'unchanged')
        self.assertEqual(Vocab.objects.filter(jlpt_level=3).count(), 1)

    def test_obsolete_row_with_learning_data_blocks_replacement(self):
        from learning.models import UserVocabulary

        source_rows = self._source_rows()
        source_path = self._write_source(source_rows)
        existing = Vocab.objects.create(
            word=source_rows[0]['kanji'],
            reading=source_rows[0]['kana'],
            meaning='old meaning',
            jlpt_level=3,
        )
        obsolete = Vocab.objects.create(
            word='obsolete',
            reading='obsolete',
            meaning='not in source',
            jlpt_level=3,
        )
        user = get_user_model().objects.create_user(username='n3-import-linked')
        UserVocabulary.objects.create(user=user, vocabulary=obsolete)

        with self.assertRaises(CommandError):
            call_command('replace_n3_vocab_from_source', source=source_path)

        existing.refresh_from_db()
        self.assertEqual(existing.meaning, 'old meaning')
        self.assertTrue(Vocab.objects.filter(pk=obsolete.pk).exists())
        self.assertEqual(Vocab.objects.filter(jlpt_level=3).count(), 2)
