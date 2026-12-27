from django.db.models import prefetch_related_objects
import re
import unicodedata
from functools import lru_cache
from urllib.parse import quote
from uuid import UUID


_KANA_ROMAJI = {
    'あ': 'a', 'い': 'i', 'う': 'u', 'え': 'e', 'お': 'o',
    'か': 'ka', 'き': 'ki', 'く': 'ku', 'け': 'ke', 'こ': 'ko',
    'さ': 'sa', 'し': 'shi', 'す': 'su', 'せ': 'se', 'そ': 'so',
    'た': 'ta', 'ち': 'chi', 'つ': 'tsu', 'て': 'te', 'と': 'to',
    'な': 'na', 'に': 'ni', 'ぬ': 'nu', 'ね': 'ne', 'の': 'no',
    'は': 'ha', 'ひ': 'hi', 'ふ': 'fu', 'へ': 'he', 'ほ': 'ho',
    'ま': 'ma', 'み': 'mi', 'む': 'mu', 'め': 'me', 'も': 'mo',
    'や': 'ya', 'ゆ': 'yu', 'よ': 'yo',
    'ら': 'ra', 'り': 'ri', 'る': 'ru', 'れ': 're', 'ろ': 'ro',
    'わ': 'wa', 'を': 'wo', 'ん': 'n',
    'が': 'ga', 'ぎ': 'gi', 'ぐ': 'gu', 'げ': 'ge', 'ご': 'go',
    'ざ': 'za', 'じ': 'ji', 'ず': 'zu', 'ぜ': 'ze', 'ぞ': 'zo',
    'だ': 'da', 'ぢ': 'ji', 'づ': 'zu', 'で': 'de', 'ど': 'do',
    'ば': 'ba', 'び': 'bi', 'ぶ': 'bu', 'べ': 'be', 'ぼ': 'bo',
    'ぱ': 'pa', 'ぴ': 'pi', 'ぷ': 'pu', 'ぺ': 'pe', 'ぽ': 'po',
    'ぁ': 'a', 'ぃ': 'i', 'ぅ': 'u', 'ぇ': 'e', 'ぉ': 'o',
    'ゃ': 'ya', 'ゅ': 'yu', 'ょ': 'yo', 'っ': '', 'ー': '',
}
_KANA_DIGRAPHS = {
    'きゃ': 'kya', 'きゅ': 'kyu', 'きょ': 'kyo', 'しゃ': 'sha', 'しゅ': 'shu', 'しょ': 'sho',
    'ちゃ': 'cha', 'ちゅ': 'chu', 'ちょ': 'cho', 'にゃ': 'nya', 'にゅ': 'nyu', 'にょ': 'nyo',
    'ひゃ': 'hya', 'ひゅ': 'hyu', 'ひょ': 'hyo', 'みゃ': 'mya', 'みゅ': 'myu', 'みょ': 'myo',
    'りゃ': 'rya', 'りゅ': 'ryu', 'りょ': 'ryo', 'ぎゃ': 'gya', 'ぎゅ': 'gyu', 'ぎょ': 'gyo',
    'じゃ': 'ja', 'じゅ': 'ju', 'じょ': 'jo', 'びゃ': 'bya', 'びゅ': 'byu', 'びょ': 'byo',
    'ぴゃ': 'pya', 'ぴゅ': 'pyu', 'ぴょ': 'pyo',
}
_KANJI_PATTERN = re.compile(r'[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]')
_LATIN_PATTERN = re.compile(r'[A-Za-z]')


def _normalize_uuid(value):
    if not isinstance(value, str):
        return None
    try:
        return str(UUID(value))
    except ValueError:
        return None


def _default_furigana(text, reading=None):
    if isinstance(reading, str) and reading.strip():
        return reading
    if not isinstance(text, str) or not _KANJI_PATTERN.search(text) or _LATIN_PATTERN.search(text):
        return ''

    return ''.join(
        item.get('hira', '')
        for item in _furigana_converter().convert(unicodedata.normalize('NFKC', text))
    )


@lru_cache(maxsize=1)
def _furigana_converter():
    import pykakasi
    return pykakasi.kakasi()


def _serialize_source_material(source_data):
    if not isinstance(source_data, dict):
        return source_data, []

    serialized_source = dict(source_data)
    detail = source_data.get('detail') if isinstance(source_data.get('detail'), dict) else {}
    section_key = 'bagian' if isinstance(detail.get('bagian'), list) else None
    sections = detail.get('bagian') if section_key else source_data.get('bagian')
    if not isinstance(sections, list):
        return serialized_source, []

    expression_ids = []
    for section in sections:
        if not isinstance(section, dict) or not isinstance(section.get('isi'), list):
            continue
        for content in section['isi']:
            if isinstance(content, dict) and content.get('type') == 'example':
                ids = content.get('expression_ids', [])
                if isinstance(ids, list):
                    expression_ids.extend(
                        normalized_id
                        for value in ids
                        if (normalized_id := _normalize_uuid(value))
                    )

    from .models import Vocab, WordType
    expressions = {
        str(expression.id): {
            'id': str(expression.id),
            'word': expression.word,
            'reading': expression.reading,
            'meaning': expression.meaning,
            'word_type': expression.word_type,
        }
        for expression in Vocab.objects.filter(id__in=expression_ids, word_type=WordType.EXPRESSION)
    }
    serialized_sections = []
    furigana_sections = []
    for section in sections:
        if not isinstance(section, dict):
            serialized_sections.append(section)
            furigana_sections.append([])
            continue
        serialized_section = dict(section)
        serialized_contents = []
        furigana_content = []
        for content in section.get('isi', []) if isinstance(section.get('isi'), list) else []:
            if isinstance(content, str):
                serialized_contents.append(content)
                furigana_content.append(_default_furigana(content))
                continue
            if not isinstance(content, dict):
                serialized_contents.append(content)
                furigana_content.append('')
                continue

            item = dict(content)
            if item.get('type') == 'example':
                raw_ids = item.get('expression_ids', [])
                ids = []
                if isinstance(raw_ids, list):
                    for value in raw_ids:
                        normalized_id = _normalize_uuid(value)
                        if normalized_id and normalized_id not in ids:
                            ids.append(normalized_id)
                item['expression_ids'] = ids
                item['expressions'] = [expressions[expression_id] for expression_id in ids if expression_id in expressions]
                reading = _default_furigana(item.get('jp'), item.get('reading'))
                if reading:
                    item['reading'] = reading
                furigana_content.append(reading)
            else:
                item['type'] = 'text'
                reading = _default_furigana(item.get('text'), item.get('reading'))
                if reading:
                    item['reading'] = reading
                furigana_content.append(reading)
            serialized_contents.append(item)

        serialized_section['isi'] = serialized_contents
        serialized_sections.append(serialized_section)
        furigana_sections.append(furigana_content)

    if section_key:
        serialized_detail = dict(detail)
        serialized_detail['bagian'] = serialized_sections
        serialized_source['detail'] = serialized_detail
    else:
        serialized_source['bagian'] = serialized_sections
    return serialized_source, furigana_sections


def generate_bunpo_slug(title):
    normalized = str(title or '').strip().lower()
    if not normalized:
        return None
    normalized = re.sub(r'[～〜~]', ' ', normalized).strip()
    normalized = re.sub(r'[^\w\s-]', '', normalized, flags=re.UNICODE)
    normalized = re.sub(r'\s+', ' ', normalized).strip()
    if re.search(r'[一-龯々〆ヵヶ]', normalized):
        return quote(normalized, safe='-')

    normalized = ''.join(
        chr(ord(character) - 0x60) if '\u30a1' <= character <= '\u30f6' else character
        for character in normalized
    )
    if normalized == 'は':
        normalized = 'わ'
    else:
        normalized = re.sub(r'は(?=[\s]|$)', 'わ', normalized)
    result = []
    index = 0
    while index < len(normalized):
        pair = normalized[index:index + 2]
        if pair in _KANA_DIGRAPHS:
            result.append(_KANA_DIGRAPHS[pair])
            index += 2
            continue
        character = normalized[index]
        if character == 'っ' and index + 1 < len(normalized):
            next_pair = normalized[index + 1:index + 3]
            next_romaji = _KANA_DIGRAPHS.get(next_pair, _KANA_ROMAJI.get(normalized[index + 1], ''))
            if next_romaji:
                result.append(next_romaji[0])
        else:
            result.append(_KANA_ROMAJI.get(character, character))
        index += 1

    slug = ''.join(result)
    slug = re.sub(r'[^a-z0-9]+', '-', slug)
    return re.sub(r'^-+|-+$', '', slug) or quote(normalized, safe='-')


def serialize_grammar(grammar, include_source_data=False):
    prefetch_related_objects([grammar], 'sentence_records__expressions')
    legacy_sentences = grammar.sentences if isinstance(grammar.sentences, list) else []
    sentence_rows = list(grammar.sentence_records.all())
    sentences = []

    if sentence_rows:
        for row in sentence_rows:
            sentence = dict(legacy_sentences[row.order]) if row.order < len(legacy_sentences) and isinstance(legacy_sentences[row.order], dict) else {}
            expressions = [
                {
                    'id': str(expression.id),
                    'word': expression.word,
                    'reading': expression.reading,
                    'meaning': expression.meaning,
                    'word_type': expression.word_type,
                }
                for expression in row.expressions.all()
            ]
            sentence.update({
                'jp': row.jp,
                'id': row.translation,
                'expression_ids': [expression['id'] for expression in expressions],
                'expressions': expressions,
            })
            if include_source_data:
                reading = _default_furigana(sentence.get('jp'), sentence.get('reading'))
                if reading:
                    sentence['reading'] = reading
            sentences.append(sentence)
    else:
        sentences = [dict(sentence) for sentence in legacy_sentences if isinstance(sentence, dict)]
        if include_source_data:
            for sentence in sentences:
                reading = _default_furigana(sentence.get('jp') or sentence.get('ja'), sentence.get('reading'))
                if reading:
                    sentence['reading'] = reading

    sections = dict(grammar.sections) if isinstance(grammar.sections, dict) else None
    if sections is not None:
        sections.pop('miniPractice', None)
        examples = sections.get('examples')
        if include_source_data and isinstance(examples, list):
            sections['examples'] = [
                ({
                    **example,
                    **({'reading': reading} if (reading := _default_furigana(example.get('jp'), example.get('reading'))) else {}),
                } if isinstance(example, dict) else example)
                for example in examples
            ]
    tags = grammar.tags if isinstance(grammar.tags, list) else []
    generated_slug = generate_bunpo_slug(grammar.title)
    source_id = grammar.source_data.get('id_materi') if isinstance(grammar.source_data, dict) else None
    material_slug = f'{generated_slug}-{source_id}' if generated_slug and source_id else None

    serialized = {
        'id': grammar.id,
        'title': grammar.title,
        'structure': grammar.structure,
        'explanation': grammar.explanation,
        'chapter': grammar.chapter,
        'jlpt_level': grammar.jlpt_level,
        'sentences': sentences,
        'slug': grammar.slug if material_slug and grammar.slug == material_slug else generated_slug,
        'sections': sections,
        'tags': [tag for tag in tags if isinstance(tag, str)],
    }
    if include_source_data:
        source_data, source_furigana = _serialize_source_material(grammar.source_data)
        serialized['source_data'] = source_data
        serialized['source_furigana'] = source_furigana
    return serialized


def serialize_grammars(grammars):
    grammars = list(grammars)
    prefetch_related_objects(grammars, 'sentence_records__expressions')
    return [serialize_grammar(grammar) for grammar in grammars]