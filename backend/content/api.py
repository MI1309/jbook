import json
from difflib import get_close_matches
from typing import Any
from django.db import IntegrityError, transaction
from ninja import File, Router, Schema, Query
from ninja.files import UploadedFile
from ninja.errors import HttpError
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from ninja.security import HttpBearer
from core.decorators import block_automation, rate_limit
from django.conf import settings
from .models import Kanji, Grammar, Blog, ContentSuggestion, Announcement, ChangelogRelease, Vocab, FeatureSetting, CurriculumLevel, ReferenceBook, CurriculumUnit
from .grammar_relations import serialize_grammar, serialize_grammars
from django.shortcuts import get_object_or_404
from django.db.models import F, Q
from uuid import UUID
from datetime import datetime
from django.http import HttpResponse
from users.api import AuthBearer

router = Router()

@router.get("/changelog")
@rate_limit(key='ip', rate='200/m')
def public_changelog(request):
    return list(
        ChangelogRelease.objects
        .filter(is_published=True)
        .values('id', 'version', 'title', 'summary', 'markdown', 'category', 'badge', 'release_date')
    )

def get_disabled_kanji_levels():
    setting = FeatureSetting.objects.filter(key='kanji_visibility').first()
    if not setting or not isinstance(setting.value, dict):
        return set()
    return {level for level in setting.value.get('disabled_levels', []) if level in range(1, 6)}

@router.get("/kanji/visibility")
def kanji_visibility(request):
    disabled_levels = sorted(get_disabled_kanji_levels())
    return {
        "disabled_levels": disabled_levels,
        "enabled_levels": [level for level in range(1, 6) if level not in disabled_levels],
    }

def get_disabled_vocab_levels():
    setting = FeatureSetting.objects.filter(key='vocab_visibility').first()
    if not setting or not isinstance(setting.value, dict):
        return set()
    return {level for level in setting.value.get('disabled_levels', []) if level in range(1, 6)}

def get_disabled_bunpo_levels():
    setting = FeatureSetting.objects.filter(key='bunpo_visibility').first()
    if not setting or not isinstance(setting.value, dict):
        return set()
    return {level for level in setting.value.get('disabled_levels', []) if level in range(1, 6)}

@router.get("/bunpo/visibility")
def bunpo_visibility(request):
    disabled_levels = sorted(get_disabled_bunpo_levels())
    return {
        "disabled_levels": disabled_levels,
        "enabled_levels": [level for level in range(1, 6) if level not in disabled_levels],
    }


def serialize_curriculum_book(book):
    return {
        "id": str(book.id),
        "title": book.title,
        "original_title": book.original_title,
        "publisher": book.publisher,
        "edition": book.edition,
        "author": book.author,
        "isbn": book.isbn,
        "source_url": book.source_url,
        "notes": book.notes,
        "jlpt_levels": list(book.jlpt_levels.order_by("display_order").values_list("code", flat=True)),
    }


def serialize_curriculum_unit(unit):
    return {
        "id": str(unit.id),
        "jlpt_level": unit.jlpt_level.code,
        "reference_book_id": str(unit.reference_book_id),
        "reference_book_title": unit.reference_book.title,
        "original_unit_number": unit.original_unit_number,
        "display_title": unit.display_title,
        "description": unit.description,
        "display_order": unit.display_order,
    }


@router.get("/curriculum/levels")
def curriculum_levels(request):
    return list(CurriculumLevel.objects.values("id", "code", "name", "display_order"))


@router.get("/curriculum/books")
def curriculum_books(request, level: Optional[str] = None):
    books = ReferenceBook.objects.prefetch_related("jlpt_levels").all()
    if level:
        curriculum_level = CurriculumLevel.objects.filter(code=level.upper()).first()
        if curriculum_level is None:
            raise HttpError(404, "Level kurikulum tidak ditemukan")
        books = books.filter(jlpt_levels=curriculum_level)
    return [serialize_curriculum_book(book) for book in books.distinct()]


@router.get("/curriculum/books/{book_id}")
def curriculum_book_detail(request, book_id: UUID):
    book = get_object_or_404(ReferenceBook.objects.prefetch_related("jlpt_levels"), id=book_id)
    return serialize_curriculum_book(book)


@router.get("/curriculum/units")
def curriculum_units(request, book: Optional[UUID] = None, level: Optional[str] = None):
    units = CurriculumUnit.objects.select_related("jlpt_level", "reference_book")
    if level:
        curriculum_level = CurriculumLevel.objects.filter(code=level.upper()).first()
        if curriculum_level is None:
            raise HttpError(404, "Level kurikulum tidak ditemukan")
        units = units.filter(jlpt_level=curriculum_level)
    if book:
        if not ReferenceBook.objects.filter(id=book).exists():
            raise HttpError(404, "Buku referensi tidak ditemukan")
        units = units.filter(reference_book_id=book)
    else:
        return []
    return [serialize_curriculum_unit(unit) for unit in units]


@router.get("/curriculum/units/{unit_id}")
def curriculum_unit_detail(request, unit_id: UUID):
    unit = get_object_or_404(
        CurriculumUnit.objects.select_related("jlpt_level", "reference_book"),
        id=unit_id,
    )
    return {
        **serialize_curriculum_unit(unit),
        "reference_book": serialize_curriculum_book(unit.reference_book),
    }


@router.get("/curriculum/units/{unit_id}/materials")
def curriculum_unit_materials(request, unit_id: UUID):
    unit = get_object_or_404(CurriculumUnit, id=unit_id)
    grammar = unit.grammar_items.all().order_by("title")
    vocab = unit.vocab_items.all().order_by("word")
    kanji = unit.kanji_items.all().order_by("character")
    particles = unit.particle_items.all().order_by("character")
    return {
        "unit_id": str(unit.id),
        "grammar": [
            {"id": str(item.id), "title": item.title, "structure": item.structure, "explanation": item.explanation}
            for item in grammar
        ],
        "vocab": [
            {"id": str(item.id), "word": item.word, "reading": item.reading, "meaning": item.meaning}
            for item in vocab
        ],
        "kanji": [
            {"id": str(item.id), "character": item.character, "meaning": item.meaning, "jlpt_level": item.jlpt_level}
            for item in kanji
        ],
        "particles": [
            {"id": str(item.id), "character": item.character, "meaning": item.meaning, "explanation": item.explanation}
            for item in particles
        ],
    }

@router.get("/vocab/visibility")
@router.get("/kotoba/visibility")
def vocab_visibility(request):
    disabled_levels = sorted(get_disabled_vocab_levels())
    return {
        "disabled_levels": disabled_levels,
        "enabled_levels": [level for level in range(1, 6) if level not in disabled_levels],
    }

@router.get("/kanji/sitemap")
@block_automation()
def kanji_sitemap(request):
    disabled_levels = get_disabled_kanji_levels()
    return [
        {
            "id": str(kanji.id),
            "character": kanji.character,
            "meaning": kanji.meaning,
            "onyomi": kanji.onyomi,
            "kunyomi": kanji.kunyomi,
            "jlpt_level": kanji.jlpt_level,
        }
        for kanji in Kanji.objects.exclude(jlpt_level__in=disabled_levels).only('id', 'character', 'meaning', 'onyomi', 'kunyomi', 'jlpt_level')
    ]


def get_file_url(file_field):
    if not file_field:
        return None
    name = str(file_field.name) if hasattr(file_field, 'name') else str(file_field)
    if name.startswith('http://') or name.startswith('https://'):
        return name
    media_url = settings.MEDIA_URL if settings.MEDIA_URL.endswith('/') else f"{settings.MEDIA_URL}/"
    if not media_url.startswith('/') and not media_url.startswith('http'):
        media_url = f"/{media_url}"
    return f"{media_url}{name.lstrip('/')}"

class AuthBearer(HttpBearer):
    def authenticate(self, request, token):
        from ninja_jwt.authentication import JWTAuth
        from django.contrib.auth import get_user_model
        User = get_user_model()
        try:
            # JWTAuth returns (user, token)
            auth_result = JWTAuth().authenticate(request, token)
            if auth_result:
                user = auth_result[0] if isinstance(auth_result, tuple) else auth_result
                # Pastikan user adalah objek User dan punya akses staff
                if user and (getattr(user, 'is_staff', False) or getattr(user, 'is_superuser', False)):
                    return user
        except Exception as e:
            print(f"Auth error: {e}")
            return None
        return None

class ListQuerySchema(Schema):
    level: Optional[str] = None
    search: Optional[str] = None
    limit: int = Field(50, ge=1, le=100)
    page: int = Field(1, ge=1)


def parse_levels(value):
    if value is None:
        return []
    if isinstance(value, int):
        return [value]
    levels = []
    for token in str(value).split(','):
        token = token.strip()
        if token.isdigit():
            levels.append(int(token))
    return levels

class VocabSchema(Schema):
    id: UUID
    word: str = Field(..., max_length=255)
    reading: str = Field(..., max_length=255)
    meaning: str = Field(..., max_length=1000)
    word_type: Optional[str] = None
    jlpt_level: int = Field(..., ge=1, le=5)
    furigana: Optional[str] = None
    furigana_map: Optional[List[str]] = Field(default_factory=list)
    examples: List[dict] = Field(default_factory=list)
    conjugations: Optional[List[dict]] = None

class UpdateVocabSchema(Schema):
    word: Optional[str] = None
    meaning: Optional[str] = None
    word_type: Optional[str] = None
    reading: Optional[str] = None
    furigana: Optional[str] = None

class UpdateKanjiSchema(Schema):
    meaning: Optional[str] = None
    onyomi: Optional[List[str]] = Field(default_factory=list)
    kunyomi: Optional[List[str]] = Field(default_factory=list)
    strokes: Optional[int] = None
    jlpt_level: Optional[int] = None

class KanjiSchema(Schema):
    id: UUID
    character: str = Field(..., min_length=1, max_length=5)
    meaning: str = Field(..., max_length=500)
    onyomi: List[str] = Field(default_factory=list)
    kunyomi: List[str] = Field(default_factory=list)
    strokes: int = Field(..., ge=1)
    jlpt_level: int = Field(..., ge=1, le=5)
    word_type: Optional[str] = None
    examples: List[dict] = Field(default_factory=list)
    svg_data: Optional[str] = None
    radical: Optional[str] = None

@router.put("/vocab/{vocab_id}", response=VocabSchema, auth=AuthBearer())
@rate_limit(key='user', rate='30/m')
def update_vocab(request, vocab_id: UUID, data: UpdateVocabSchema):
    vocab = get_object_or_404(Vocab, id=vocab_id)
    for attr, value in data.dict(exclude_unset=True).items():
        setattr(vocab, attr, value)
    vocab.save()
    return vocab

@router.put("/kanji/{kanji_id}", response=KanjiSchema, auth=AuthBearer())
@rate_limit(key='user', rate='30/m')
def update_kanji(request, kanji_id: UUID, data: UpdateKanjiSchema):
    kanji = get_object_or_404(Kanji, id=kanji_id)
    for attr, value in data.dict(exclude_unset=True).items():
        setattr(kanji, attr, value)
    kanji.save()
    return kanji

@router.delete("/kanji/{kanji_id}", auth=AuthBearer())
@rate_limit(key='user', rate='10/m')
def delete_kanji(request, kanji_id: UUID):
    kanji = get_object_or_404(Kanji, id=kanji_id)
    kanji.delete()
    return {"success": True}

class AnnouncementSchema(Schema):
    id: UUID
    title: str = Field(..., max_length=255)
    content: str = Field(..., max_length=10000)
    type: str = Field(..., max_length=100)
    priority: int = Field(..., ge=0, le=100)
    show_from: Optional[datetime] = None
    show_until: Optional[datetime] = None
    is_active: bool
    show_as_popup: bool
    created_at: datetime

class AnnouncementCreateSchema(Schema):
    title: str = Field(..., max_length=255)
    content: str = Field(..., max_length=10000)
    type: str = Field(..., max_length=100)
    is_active: Optional[bool] = True
    show_as_popup: Optional[bool] = False

@router.get("/announcements", response=List[AnnouncementSchema])
def list_announcements(request, response: HttpResponse):
    from django.utils import timezone
    from django.db.models import Q
    
    now = timezone.now()
    qs = Announcement.objects.filter(
        is_active=True,
        deleted_at__isnull=True
    ).filter(
        Q(show_from__isnull=True) | Q(show_from__lte=now)
    ).filter(
        Q(show_until__isnull=True) | Q(show_until__gte=now)
    ).order_by('-priority', '-created_at')
    
    response["Cache-Control"] = "public, max-age=300"
    return qs

class BlogSchema(Schema):
    id: UUID
    title: str = Field(..., max_length=255)
    slug: str = Field(..., max_length=255, pattern=r"^[a-zA-Z0-9-]+$")
    content: str = Field(..., max_length=100000)
    excerpt: Optional[str] = None
    featured_image_url: Optional[str] = None
    tags: List[str]
    is_published: bool
    created_at: datetime
    updated_at: datetime

class GrammarSchema(Schema):
    id: UUID
    title: str = Field(..., max_length=255)
    structure: str = Field(..., max_length=500)
    explanation: str = Field(..., max_length=10000)
    chapter: int = Field(..., ge=0)
    jlpt_level: int = Field(..., ge=1, le=5)
    sentences: List[dict] = Field(default_factory=list)
    slug: Optional[str] = None
    sections: Optional[dict] = None
    tags: List[str] = Field(default_factory=list)


class StrictBunpoSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


class BunpoMainFunctionSchema(StrictBunpoSchema):
    summary: str
    points: List[str]


class BunpoVariationSchema(StrictBunpoSchema):
    label: str
    formula: str
    example: str


class BunpoSentencePatternSchema(StrictBunpoSchema):
    formula: str
    variations: List[BunpoVariationSchema]
    notes: List[str]


class BunpoExampleSchema(StrictBunpoSchema):
    jp: str
    id: str
    reading: Optional[str] = None
    level: Optional[str] = None
    expressions: List[dict[str, Any]] = Field(default_factory=list)


class BunpoComparisonItemSchema(StrictBunpoSchema):
    vs: str
    difference: str
    example: str


class BunpoComparisonSchema(StrictBunpoSchema):
    summary: str
    items: List[BunpoComparisonItemSchema]


class BunpoNuanceSchema(StrictBunpoSchema):
    summary: str
    points: List[str]


class BunpoCoreExplanationSchema(StrictBunpoSchema):
    summary: str
    text: str


class BunpoMistakeSchema(StrictBunpoSchema):
    wrong: str
    correct: str
    reason: str


class BunpoFaqSchema(StrictBunpoSchema):
    q: str
    a: str


class BunpoConceptNodeSchema(StrictBunpoSchema):
    id: str
    label: str
    type: str


class BunpoConceptEdgeSchema(StrictBunpoSchema):
    from_: str = Field(alias="from")
    to: str
    label: str


class BunpoConceptMapSchema(StrictBunpoSchema):
    summary: str
    nodes: List[BunpoConceptNodeSchema]
    edges: List[BunpoConceptEdgeSchema]


class BunpoSectionSchema(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mainFunction: BunpoMainFunctionSchema
    sentencePattern: BunpoSentencePatternSchema
    examples: List[BunpoExampleSchema]
    comparison: BunpoComparisonSchema
    nuance: BunpoNuanceSchema
    coreExplanation: BunpoCoreExplanationSchema
    commonMistakes: List[BunpoMistakeSchema]
    faq: List[BunpoFaqSchema]
    conceptMap: BunpoConceptMapSchema


class BunpoImportSchema(StrictBunpoSchema):
    title: str = Field(..., min_length=1, max_length=255)
    jlpt_level: int = Field(..., ge=1, le=5, strict=True)
    slug: str = Field(..., min_length=1, max_length=255, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    structure: str = Field(default="", max_length=255)
    explanation: str = ""
    sections: BunpoSectionSchema
    tags: List[str] = Field(default_factory=list)
    chapter: Optional[int] = Field(default=None, ge=0, strict=True)
    sentences: Optional[List[dict[str, Any]]] = None


class BunpoStaffAuth(AuthBearer):
    def authenticate(self, request, token):
        user = super().authenticate(request, token)
        if getattr(user, "is_staff", False) or getattr(user, "is_superuser", False):
            return user
        raise HttpError(403, "Import Bunpo hanya dapat dilakukan oleh admin.")


_BUNPO_SECTION_MODELS = {
    "mainFunction": BunpoMainFunctionSchema,
    "sentencePattern": BunpoSentencePatternSchema,
    "examples": BunpoExampleSchema,
    "comparison": BunpoComparisonSchema,
    "nuance": BunpoNuanceSchema,
    "coreExplanation": BunpoCoreExplanationSchema,
    "commonMistakes": BunpoMistakeSchema,
    "faq": BunpoFaqSchema,
    "conceptMap": BunpoConceptMapSchema,
}


def _bunpo_validation_message(error, index):
    location = list(error.get("loc", ()))
    error_type = error.get("type", "")
    field = str(location[-1]) if location else "data"
    parent = location[:-1]

    if error_type == "extra_forbidden":
        if parent == ["sections"]:
            allowed = list(BunpoSectionSchema.model_fields)
        elif len(parent) == 2 and parent[0] == "sections" and parent[1] in _BUNPO_SECTION_MODELS:
            allowed = list(_BUNPO_SECTION_MODELS[parent[1]].model_fields)
        else:
            allowed = list(BunpoImportSchema.model_fields)
        suggestion = [candidate for candidate in get_close_matches(field, allowed, n=2, cutoff=0.55) if candidate != field][:1]
        suffix = f" Maksud Anda '{suggestion[0]}'?" if suggestion else f" Key yang valid: {', '.join(allowed)}."
        return f"Data ke-{index}: key '{field}' tidak dikenal.{suffix}"

    if error_type == "missing":
        return f"Data ke-{index}: field wajib '{field}' belum diisi."
    if error_type in {"int_type", "int_parsing", "greater_than_equal", "less_than_equal"}:
        return f"Data ke-{index}: '{field}' harus berupa angka bulat antara 1 sampai 5."
    if error_type in {"string_type", "list_type", "dict_type", "model_type"}:
        expected = {
            "string_type": "teks",
            "list_type": "array",
            "dict_type": "object",
            "model_type": "object",
        }[error_type]
        return f"Data ke-{index}: '{field}' harus berupa {expected}."
    return f"Data ke-{index}: nilai '{field}' tidak valid ({error.get('msg', 'format salah')})."


@router.post("/grammar/bulk-import", auth=BunpoStaffAuth())
@rate_limit(key="user", rate="10/m")
def bulk_import_bunpo(request):
    try:
        raw_items = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise HttpError(400, "Body harus berupa JSON array yang valid.")

    if not isinstance(raw_items, list) or not raw_items:
        raise HttpError(400, "Payload harus berupa array berisi minimal satu data Bunpo.")
    if len(raw_items) > 500:
        raise HttpError(400, "Maksimal 500 data per batch.")

    validated = []
    errors = []
    seen_slugs = set()
    for index, item in enumerate(raw_items, start=1):
        try:
            parsed = BunpoImportSchema.model_validate(item)
            if parsed.slug in seen_slugs:
                errors.append(f"Data ke-{index}: slug '{parsed.slug}' duplikat di dalam batch.")
            seen_slugs.add(parsed.slug)
            validated.append(parsed)
        except ValidationError as exc:
            errors.extend(_bunpo_validation_message(error, index) for error in exc.errors())

    if errors:
        detail = "Batch tidak disimpan karena validasi gagal:\n" + "\n".join(errors)
        raise HttpError(422, detail)

    results = []
    try:
        with transaction.atomic():
            for item in validated:
                defaults = {
                    "title": item.title,
                    "jlpt_level": item.jlpt_level,
                    "structure": item.structure,
                    "explanation": item.explanation,
                    "sections": item.sections.model_dump(by_alias=True),
                    "tags": item.tags,
                }
                if item.chapter is not None:
                    defaults["chapter"] = item.chapter
                if item.sentences is not None:
                    defaults["sentences"] = item.sentences

                grammar, created = Grammar.objects.update_or_create(slug=item.slug, defaults=defaults)
                results.append({"id": str(grammar.id), "slug": grammar.slug, "created": created})
    except IntegrityError:
        raise HttpError(409, "Import bentrok dengan data Bunpo yang baru saja diubah. Coba ulangi batch.")

    return {"success": True, "count": len(results), "items": results}

class KanjiListResponse(BaseModel):
    items: List[KanjiSchema]
    total: int
    page: int
    pages: int

class GrammarListResponse(BaseModel):
    items: List[GrammarSchema]
    total: int
    page: int
    pages: int

@router.get("/kanji", response=KanjiListResponse)
@block_automation()
@rate_limit(key='ip', rate='60/m')
def list_kanji(request, 
               params: ListQuerySchema = Query(...),
               radical: Optional[str] = None,
               random_order: bool = False):
    if params.page > 100:
        raise HttpError(429, "Pagination limit exceeded.")
    from django.db.models import Q

    disabled_levels = get_disabled_kanji_levels()
    qs = Kanji.objects.exclude(jlpt_level__in=disabled_levels)
    
    if params.level:
        levels = parse_levels(params.level)
        if levels:
            valid_levels = [level for level in levels if level not in disabled_levels]
            if valid_levels:
                qs = qs.filter(jlpt_level__in=valid_levels)
            else:
                qs = qs.none()
        else:
            qs = qs.none()
        
    if radical:
        qs = qs.filter(radical=radical)
    else:
        qs = qs.exclude(jlpt_level=1, character=F('radical'))
        
    if params.search:
        # Search in character, meaning, onyomi, kunyomi
        from utils.kana import to_romaji
        search_romaji = to_romaji(params.search)
        qs = qs.filter(
            Q(character__icontains=params.search) | 
            Q(meaning__icontains=params.search) |
            Q(onyomi__icontains=params.search) |  # Simple text matching in JSON array string representation
            Q(kunyomi__icontains=params.search) |
            Q(onyomi__icontains=search_romaji) |
            Q(kunyomi__icontains=search_romaji)
        )
        
    if random_order:
        qs = qs.order_by('?')
    else:
        qs = qs.order_by('jlpt_level', 'strokes')
    
    total = qs.count()
    pages = (total + params.limit - 1) // params.limit
    offset = (params.page - 1) * params.limit
    
    # Pagination
    results = list(qs[offset : offset + params.limit])
    
    from utils.kana import to_kana, to_katakana

    missing_example_chars = [
        k.character for k in results
        if not any(isinstance(ex, dict) and ex.get("word") for ex in (k.examples or []))
    ]
    vocab_query = Q(word__in=[
        word
        for k in results
        for word in (k.character, f"～{k.character}")
    ])
    for character in missing_example_chars:
        vocab_query |= Q(word__contains=character)

    from .models import Vocab
    vocab_rows = list(
        Vocab.objects.filter(vocab_query)
        .only('word', 'word_type', 'reading', 'meaning')
        .order_by('pk')
    )
    vocab_by_word = {}
    for vocab in vocab_rows:
        vocab_by_word.setdefault(vocab.word, vocab)

    for k in results:
        vocab = vocab_by_word.get(k.character) or vocab_by_word.get(f"～{k.character}")
        if vocab:
            k.word_type = vocab.word_type

        if k.character in missing_example_chars:
            vocab_ex = next((item for item in vocab_rows if k.character in item.word), None)
            if vocab_ex:
                k.examples = [{
                    "word": vocab_ex.word,
                    "reading": to_kana(vocab_ex.reading.lower()) if vocab_ex.reading else "",
                    "meaning": vocab_ex.meaning,
                    "type": vocab_ex.word_type,
                }]

        # Format onyomi/kunyomi to Katakana/Hiragana (defensive: data can contain nulls)
        k.onyomi = [to_katakana(r.lower()) for r in (k.onyomi or []) if isinstance(r, str) and r]
        k.kunyomi = [to_kana(r.lower()) for r in (k.kunyomi or []) if isinstance(r, str) and r]

    return {
        "items": results,
        "total": total,
        "page": params.page,
        "pages": pages
    }

@router.get("/kanji/{kanji_id}", response=KanjiSchema)
@block_automation()
@rate_limit(key='ip', rate='120/m')
def get_kanji(request, kanji_id: str):
    try:
        # Menangani UUID baik dengan atau tanpa strip
        if '-' not in kanji_id and len(kanji_id) == 32:
            import uuid
            kanji_id = str(uuid.UUID(kanji_id))
    except (ValueError, TypeError):
        pass

    kanji = get_object_or_404(
        Kanji.objects.exclude(jlpt_level__in=get_disabled_kanji_levels()),
        id=kanji_id,
    )
    from .models import Vocab
    
    # Dynamically find vocabulary that contains this Kanji
    vocab_matches = Vocab.objects.filter(word__contains=kanji.character)[:10]
    
    # Convert to example format
    dynamic_examples = []
    for v in vocab_matches:
        dynamic_examples.append({
            "word": v.word,
            "reading": v.reading,
            "meaning": v.meaning,
            "type": v.word_type
        })
        
    # Merge with existing static examples, avoiding duplicates by word
    existing_words = {ex.get('word') for ex in kanji.examples}
    
    # We create a new list to avoid mutating the database object directly if it's cached
    merged_examples = list(kanji.examples)
    for dex in dynamic_examples:
        if dex['word'] not in existing_words:
            merged_examples.append(dex)
            existing_words.add(dex['word'])
            
    # Update the object's examples field for the response (doesn't save to DB)
    kanji.examples = merged_examples
    
    # Also find top-level word_type if not already set (fallback)
    if not kanji.word_type:
        v = Vocab.objects.filter(word=kanji.character).first()
        if v:
            kanji.word_type = v.word_type
        else:
            v_tilde = Vocab.objects.filter(word=f"～{kanji.character}").first()
            if v_tilde:
                kanji.word_type = v_tilde.word_type
    
    # Format readings
    from utils.kana import to_kana, to_katakana
    kanji.onyomi = [to_katakana(r.lower()) for r in (kanji.onyomi or []) if isinstance(r, str) and r]
    kanji.kunyomi = [to_kana(r.lower()) for r in (kanji.kunyomi or []) if isinstance(r, str) and r]
        
    return kanji

class GrammarListQuerySchema(ListQuerySchema):
    chapter: Optional[int] = None
    unit: Optional[UUID] = None

@router.get("/bunpo", response=GrammarListResponse)
@router.get("/grammar", response=GrammarListResponse)
@block_automation()
@rate_limit(key='ip', rate='60/m')
def list_grammar(request, 
                 params: GrammarListQuerySchema = Query(...)):
    if params.page > 100:
        raise HttpError(429, "Pagination limit exceeded.")
    qs = Grammar.objects.exclude(jlpt_level__in=get_disabled_bunpo_levels())
    if params.unit:
        qs = qs.filter(curriculum_units__id=params.unit)
    if params.level:
        levels = parse_levels(params.level)
        if levels:
            qs = qs.filter(jlpt_level__in=levels)

    if params.chapter:
        qs = qs.filter(chapter=params.chapter)

    if params.search:
        from django.db.models import Q
        qs = qs.filter(
            Q(title__icontains=params.search) | 
            Q(structure__icontains=params.search) | 
            Q(explanation__icontains=params.search)
        )
    
    # Keep page boundaries stable when chapter and title are identical.
    qs = qs.order_by('chapter', 'title', 'id')
    
    total = qs.count()
    pages = (total + params.limit - 1) // params.limit
    offset = (params.page - 1) * params.limit
    
    return {
        "items": serialize_grammars(qs[offset : offset + params.limit]),
        "total": total,
        "page": params.page,
        "pages": pages
    }

@router.get("/bunpo/{grammar_id}", response=GrammarSchema)
@router.get("/grammar/{grammar_id}", response=GrammarSchema)
@block_automation()
@rate_limit(key='ip', rate='120/m')
def get_grammar(request, grammar_id: str):
    try:
        if '-' not in grammar_id and len(grammar_id) == 32:
            import uuid
            grammar_id = str(uuid.UUID(grammar_id))
    except (ValueError, TypeError):
        pass
    grammar = get_object_or_404(
        Grammar.objects.exclude(jlpt_level__in=get_disabled_bunpo_levels()),
        id=grammar_id,
    )
    return serialize_grammar(grammar, include_source_data=False)


class VocabSchema(Schema):
    id: UUID
    word: str
    reading: Optional[str] = None
    furigana: Optional[str] = None
    furigana_map: Optional[List[str]] = Field(default_factory=list)
    meaning: str
    word_type: Optional[str] = None
    jlpt_level: int
    examples: List[dict] = []
    conjugations: Optional[List[dict]] = None
    conjugations_complete: Optional[dict] = None

@router.get("/random-kotoba", response=VocabSchema)
@block_automation()
@rate_limit(key='ip', rate='60/m')
def get_random_kotoba(request):
    from .models import Vocab
    # Efficient enough for small datasets
    vocab = Vocab.objects.exclude(jlpt_level__in=get_disabled_vocab_levels()).order_by('?').first()
    if not vocab:
        return 404, {"message": "No vocabulary found"}
    return vocab

class VocabListQuerySchema(ListQuerySchema):
    word_type: Optional[str] = None

class VocabListResponse(BaseModel):
    items: List[VocabSchema]
    total: int
    page: int
    pages: int

@router.get("/kotoba", response=VocabListResponse)
@router.get("/vocab", response=VocabListResponse)
@block_automation()
@rate_limit(key='ip', rate='60/m')
def list_vocab(request, 
               params: VocabListQuerySchema = Query(...)):
    if params.page > 100:
        raise HttpError(429, "Pagination limit exceeded.")
    from .models import Vocab, WordType
    from django.db.models import Q
    from utils.kana import to_kana
    from utils.conjugation import deconjugate_verb
    
    disabled_levels = get_disabled_vocab_levels()
    qs = Vocab.objects.exclude(jlpt_level__in=disabled_levels).order_by('jlpt_level', 'word')
    
    if params.level:
        levels = parse_levels(params.level)
        if levels:
            valid_levels = [l for l in levels if l not in disabled_levels]
            if valid_levels:
                qs = qs.filter(jlpt_level__in=valid_levels)
            else:
                qs = qs.none()
        else:
            qs = qs.none()
        
    if params.word_type:
        if params.word_type == 'verb':
            qs = qs.filter(word_type__in=[
                WordType.GODAN_VERB,
                WordType.ICHIDAN_VERB,
                WordType.SURU_VERB,
                WordType.INTRANSITIVE_VERB,
                WordType.TRANSITIVE_VERB,
            ])
        elif params.word_type == 'adjective':
            qs = qs.filter(word_type__in=[
                WordType.ADJECTIVE_I,
                WordType.ADJECTIVE_NA,
            ])
        else:
            qs = qs.filter(word_type=params.word_type)

    if params.search:
        from utils.kana import to_kana, to_romaji
        search_kana = to_kana(params.search)
        search_romaji = to_romaji(params.search)
        
        # --- Deconjugate search term to find dictionary forms ---
        deconj_candidates = deconjugate_verb(params.search)
        
        # Build Q object for search
        search_q = Q()
        
        # 1. Original search terms
        search_q |= Q(word__icontains=params.search)
        search_q |= Q(reading__icontains=params.search)
        search_q |= Q(meaning__icontains=params.search)
        search_q |= Q(word__icontains=search_kana)
        search_q |= Q(reading__icontains=search_kana)
        search_q |= Q(reading__icontains=search_romaji)
        
        # 2. Add deconjugated candidate searches: ONLY EXACT MATCH on reading, and only for EXACT VERB TYPES!
        if deconj_candidates:
            # EXACT verb types from WordType enum!
            verb_types = [
                WordType.GODAN_VERB,
                WordType.ICHIDAN_VERB,
                WordType.SURU_VERB,
                WordType.INTRANSITIVE_VERB,
                WordType.TRANSITIVE_VERB,
            ]
            verb_q = Q(word_type__in=verb_types)
            deconj_q = Q()
            for candidate in deconj_candidates:
                # Use EXACT match for reading, not contains!
                deconj_q |= Q(reading__iexact=candidate)
            search_q |= verb_q & deconj_q
        
        qs = qs.filter(search_q)
        
    total = qs.count()
    pages = (total + params.limit - 1) // params.limit
    offset = (params.page - 1) * params.limit
    
    items = list(qs[offset : offset + params.limit])
    from utils.kana import to_kana
    for v in items:
        if v.reading:
            v.reading = to_kana(v.reading.lower())
        if v.furigana:
            v.furigana = to_kana(v.furigana.lower())
            
    return {
        "items": items,
        "total": total,
        "page": params.page,
        "pages": pages
    }
class SyncRequestSchema(Schema):
    data: List[dict]


class TranslateRequestSchema(Schema):
    text: str = Field(..., max_length=500)


@router.post("/kotoba/sync", auth=AuthBearer())
@rate_limit(key='user', rate='10/m')
def sync_kotoba(request, payload: SyncRequestSchema):
    from utils.kotoba_sync import sync_kotoba_data
    if len(payload.data) > 1000:
        return 400, {"error": "Batch sync limited to 1000 items per request"}
    return sync_kotoba_data(payload.data)


@router.post("/kotoba/translate", auth=AuthBearer())
@rate_limit(key='ip', rate='60/m')
def translate_kotoba(request, payload: TranslateRequestSchema):
    from utils.kotoba_sync import translate_ja_to_id, generate_furigana
    meaning = translate_ja_to_id(payload.text)
    furigana = generate_furigana(payload.text)
    return {"word": payload.text, "meaning": meaning, "furigana": furigana}


@router.post("/kotoba/import", auth=AuthBearer())
@rate_limit(key='user', rate='5/m')
def import_kotoba(request, file: UploadedFile = File(...)):
    import json
    from utils.kotoba_sync import sync_kotoba_data
    max_size = 5 * 1024 * 1024
    if hasattr(file, 'size') and file.size > max_size:
        return 400, {"error": "File too large. Max 5MB."}
    try:
        raw = file.read()
        if len(raw) > max_size:
            return 400, {"error": "File too large. Max 5MB."}
        data = json.loads(raw.decode('utf-8'))
        if not isinstance(data, list):
            return 400, {"error": "Format JSON harus array/list of objects."}
        if len(data) > 10000:
            return 400, {"error": "Too many items. Max 10000 per import."}
        return sync_kotoba_data(data)
    except json.JSONDecodeError:
        return 400, {"error": "Invalid JSON format"}
    except Exception:
        return 400, {"error": "Import failed"}


@router.get("/kotoba/{vocab_id}", response=VocabSchema)
@router.get("/vocab/{vocab_id}", response=VocabSchema)
@block_automation()
@rate_limit(key='ip', rate='120/m')
def get_vocab(request, vocab_id: str):
    from .models import Vocab, WordType
    try:
        if '-' not in vocab_id and len(vocab_id) == 32:
            import uuid
            vocab_id = str(uuid.UUID(vocab_id))
    except (ValueError, TypeError):
        pass
    vocab = get_object_or_404(
        Vocab.objects.exclude(jlpt_level__in=get_disabled_vocab_levels()),
        id=vocab_id,
    )
    from utils.kana import to_kana
    if vocab.reading:
        vocab.reading = to_kana(vocab.reading.lower())
    if vocab.furigana:
        vocab.furigana = to_kana(vocab.furigana.lower())
    
    if not vocab.furigana_map and vocab.word:
        try:
            from utils.kotoba_sync import generate_furigana_map
            vocab.furigana_map = generate_furigana_map(vocab.word)
        except Exception:
            pass
    
    # Populate conjugations dynamically ONLY IF IT'S A VERB (STRICT CHECK using official WordType enum!)
    vocab.conjugations = None
    vocab.conjugations_complete = None
    
    # ONLY ALLOW EXPLICIT VERB TYPES FROM THE WordType ENUM!
    verb_types = {
        WordType.GODAN_VERB,
        WordType.ICHIDAN_VERB,
        WordType.SURU_VERB,
        WordType.INTRANSITIVE_VERB,
        WordType.TRANSITIVE_VERB,
    }
    
    if vocab.word_type in verb_types:
        from utils.conjugation import conjugate_verb, conjugate_verb_complete
        vocab.conjugations = conjugate_verb(vocab.word, vocab.reading, vocab.word_type)
        vocab.conjugations_complete = conjugate_verb_complete(vocab.word, vocab.reading, vocab.word_type)

    return vocab


@router.get("/kotoba/{vocab_id}/audio")
@router.get("/vocab/{vocab_id}/audio")
def get_vocab_audio(request, vocab_id: str):
    from .models import Vocab
    import requests
    from django.http import StreamingHttpResponse
    import urllib.parse
    
    try:
        if '-' not in vocab_id and len(vocab_id) == 32:
            import uuid
            vocab_id = str(uuid.UUID(vocab_id))
    except (ValueError, TypeError):
        pass
        
    vocab = get_object_or_404(Vocab, id=vocab_id)
    text = vocab.word
    
    # Remove annotations/examples from text if present
    if " " in text:
        text = text.split(" ")[0]
    if "(" in text:
        text = text.split("(")[0]
    if "（" in text:
        text = text.split("（")[0]
        
    # Use reading for accurate furigana pronunciation if available
    text_to_speak = vocab.reading if vocab.reading else text
    
    encoded_text = urllib.parse.quote(text_to_speak)
    tts_url = f"https://translate.google.com/translate_tts?ie=UTF-8&tl=ja&client=tw-ob&q={encoded_text}"
    
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
    }
    
    req = requests.get(tts_url, headers=headers, stream=True)
    response = StreamingHttpResponse(
        req.iter_content(chunk_size=4096),
        content_type="audio/mpeg"
    )
    response["Content-Disposition"] = f'inline; filename="{vocab_id}.mp3"'
    return response


@router.get("/tts")
@rate_limit(key='ip', rate='60/m')  # Max 60 TTS requests per IP per minute
def get_arbitrary_tts(request, text: str = Query(..., max_length=500)):
    import requests
    from django.http import StreamingHttpResponse
    import urllib.parse

    if not text or not text.strip():
        return 400, {"error": "Text parameter is required"}

    encoded_text = urllib.parse.quote(text[:500])
    tts_url = f"https://translate.google.com/translate_tts?ie=UTF-8&tl=ja&client=tw-ob&q={encoded_text}"

    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
    }

    try:
        req = requests.get(tts_url, headers=headers, stream=True, timeout=10)
        req.raise_for_status()
        response = StreamingHttpResponse(
            req.iter_content(chunk_size=4096),
            content_type="audio/mpeg"
        )
        return response
    except Exception as e:
        return 502, {"error": "TTS service unavailable"}



class VocabCreateSchema(Schema):
    word: str = Field(..., max_length=255)
    reading: Optional[str] = None
    furigana: Optional[str] = None
    meaning: Optional[str] = None
    word_type: Optional[str] = None
    jlpt_level: Optional[int] = Field(5, ge=1, le=5)
    examples: List[dict] = Field(default_factory=list)

@router.post("/kotoba", response={200: VocabSchema, 400: dict}, auth=AuthBearer())
@router.post("/vocab", response={200: VocabSchema, 400: dict}, auth=AuthBearer())
@rate_limit(key='user', rate='30/m')
def create_vocab(request, payload: VocabCreateSchema):
    from .models import Vocab
    try:
        vocab = Vocab.objects.create(**payload.dict())
        return 200, vocab
    except Exception as e:
        return 400, {"error": "Failed to create vocabulary"}

@router.delete("/kotoba/{vocab_id}", auth=AuthBearer())
@router.delete("/vocab/{vocab_id}", auth=AuthBearer())
@rate_limit(key='user', rate='60/m')
def delete_vocab(request, vocab_id: str):
    from .models import Vocab
    vocab = get_object_or_404(Vocab, id=vocab_id)
    vocab.delete()
    return {"success": True}

@router.get("/blog", response=List[BlogSchema])
def list_blog(request):
    from utils.sanitize import sanitize_html
    blogs = list(Blog.objects.filter(is_published=True).order_by('-created_at'))
    for b in blogs:
        b.content = sanitize_html(b.content)
        b.excerpt = sanitize_html(b.excerpt)
        b.featured_image_url = get_file_url(b.featured_image)
    return blogs

@router.get("/blog/{slug}", response=BlogSchema)
def get_blog(request, slug: str):
    from utils.sanitize import sanitize_html
    blog = get_object_or_404(Blog, slug=slug, is_published=True)
    blog.content = sanitize_html(blog.content)
    blog.excerpt = sanitize_html(blog.excerpt)
    blog.featured_image_url = get_file_url(blog.featured_image)
    return blog

class SuggestionSchema(Schema):
    type: str = Field(..., max_length=100)
    data: dict = Field(..., max_length=10000)  # Cap the data size

@router.post("/suggest")
@rate_limit(key='ip', rate='3/h')  # Max 3 suggestions per IP per hour (anti spam)
@rate_limit(key='ip', rate='10/m')
def suggest_content(request, payload: SuggestionSchema):
    from django.core.mail import send_mail
    from django.conf import settings
    import json

    valid_types = {'kanji', 'bunpo'}
    if payload.type not in valid_types:
        return 400, {"error": f"Invalid suggestion type. Must be one of: {', '.join(valid_types)}"}

    suggestion = ContentSuggestion.objects.create(
        type=payload.type,
        data=payload.data
    )

    approve_url = f"{settings.BACKEND_URL}/api/content/suggest/{suggestion.id}/approve?token={suggestion.approval_token}"
    reject_url = f"{settings.BACKEND_URL}/api/content/suggest/{suggestion.id}/reject?token={suggestion.approval_token}"

    subject = f"[JBook] New Content Suggestion: {payload.type.upper()}"
    message = f"Tipe: {payload.type}\nData:\n{json.dumps(payload.data, indent=2)}\n\n" \
              f"Klik link di bawah untuk menyetujui:\n{approve_url}\n\n" \
              f"Klik link di bawah untuk menolak:\n{reject_url}"

    # Only try to send email if credentials are actually configured
    if settings.EMAIL_HOST_USER and settings.EMAIL_HOST_PASSWORD:
        try:
            send_mail(
                subject,
                message,
                settings.DEFAULT_FROM_EMAIL,
                [settings.EMAIL_HOST_USER],
                fail_silently=True,
            )
        except Exception:
            pass

    return {"message": "Saran kamu sudah dikirim ke admin untuk direview. Terima kasih!"}

@router.get("/suggest/{id}/approve")
def approve_suggestion(request, id: UUID, token: UUID):
    from django.http import HttpResponse
    suggestion = get_object_or_404(ContentSuggestion, id=id, approval_token=token, status='pending')
    
    if suggestion.type == 'kanji':
        Kanji.objects.create(**suggestion.data)
    elif suggestion.type == 'bunpo':
        Grammar.objects.create(**suggestion.data)
        
    suggestion.status = 'approved'
    suggestion.save()
    
    return HttpResponse("Suggestion approved! Content has been added to the database.")

@router.get("/suggest/{id}/reject")
def reject_suggestion(request, id: UUID, token: UUID):
    from django.http import HttpResponse
    suggestion = get_object_or_404(ContentSuggestion, id=id, approval_token=token, status='pending')
    suggestion.status = 'rejected'
    suggestion.save()
    return HttpResponse("Suggestion rejected.")



# Custom Module Public API
from .models import CustomModule, CustomQuestion

class CustomQuestionPublicSchema(Schema):
    id: UUID
    question_type: str = Field(..., max_length=100)
    question_text: str = Field(..., max_length=5000)
    options: List[str]
    order: int = Field(..., ge=0)
    # Note: correct_answer and explanation are NOT included here to prevent cheating!
    # They will be validated in a separate endpoint or when submitting.
    
class CustomModulePublicSchema(Schema):
    id: UUID
    title: str = Field(..., max_length=255)
    description: str = Field(..., max_length=10000)
    module_type: str = Field(..., max_length=100)
    passage: str = Field(..., max_length=100000)
    audio_url: str = Field(..., max_length=1000)

@router.get("/custom-modules", response=List[CustomModulePublicSchema])
def public_list_custom_modules(request):
    from utils.sanitize import sanitize_html
    modules = list(CustomModule.objects.filter(is_published=True).order_by('-created_at'))
    for module in modules:
        module.description = sanitize_html(module.description)
        module.passage = sanitize_html(module.passage)
    return modules

@router.get("/custom-modules/{id}", response=CustomModulePublicSchema)
def public_get_custom_module(request, id: str):
    from utils.sanitize import sanitize_html
    module = get_object_or_404(CustomModule, id=id, is_published=True)
    module.description = sanitize_html(module.description)
    module.passage = sanitize_html(module.passage)
    return module

@router.get("/custom-modules/{id}/questions", response=List[CustomQuestionPublicSchema])
def public_get_custom_questions(request, id: str):
    module = get_object_or_404(CustomModule, id=id, is_published=True)
    return CustomQuestion.objects.filter(module=module).order_by('order', 'id')

class SubmitAnswerSchema(Schema):
    answers: dict  # question_id -> user_answer

@router.post("/custom-modules/{id}/submit")
@rate_limit(key='ip', rate='10/m')
def public_submit_custom_module(request, id: str, payload: SubmitAnswerSchema):
    module = get_object_or_404(CustomModule, id=id, is_published=True)
    questions = CustomQuestion.objects.filter(module=module)
    
    results = {}
    score = 0
    total = len(questions)
    
    for q in questions:
        user_answer = payload.answers.get(str(q.id))
        is_correct = False
        
        if user_answer and str(user_answer).strip().lower() == str(q.correct_answer).strip().lower():
            is_correct = True
            score += 1
            
        results[str(q.id)] = {
            "is_correct": is_correct,
            "correct_answer": q.correct_answer,
            "user_answer": user_answer,
            "explanation": q.explanation
        }
        
    return {
        "score": score,
        "total": total,
        "results": results
    }
