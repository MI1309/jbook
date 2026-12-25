from django.db import models
import uuid

class JLPTLevel(models.IntegerChoices):
    N5 = 5, 'N5'
    N4 = 4, 'N4'
    N3 = 3, 'N3'
    N2 = 2, 'N2'
    N1 = 1, 'N1'

class WordType(models.TextChoices):
    NOUN = 'noun', 'Noun (Kata Benda)'
    GODAN_VERB = 'godan', 'Godan Verb (Kata Kerja Golongan 1)'
    ICHIDAN_VERB = 'ichidan', 'Ichidan Verb (Kata Kerja Golongan 2)'
    SURU_VERB = 'suru', 'Suru Verb (Kata Kerja Golongan 3)'
    INTRANSITIVE_VERB = 'intransitive', 'Intransitive Verb (Kata Kerja Intransitif)'
    TRANSITIVE_VERB = 'transitive', 'Transitive Verb (Kata Kerja Transitif)'
    ADJECTIVE_I = 'i_adj', 'I-Adjective (Kata Sifat I)'
    ADJECTIVE_NA = 'na_adj', 'Na-Adjective (Kata Sifat Na)'
    ADVERB = 'adverb', 'Adverb (Kata Keterangan)'
    PARTICLE = 'particle', 'Particle (Partikel)'
    SUFFIX = 'suffix', 'Suffix (Akhiran)'
    CONJUNCTION = 'conjunction', 'Conjunction (Kata Sambung)'
    EXPRESSION = 'expression', 'Expression (Ungkapan)'
    INTERJECTION = 'interjection', 'Interjection (Kata Seru)'
    PRONOUN = 'pronoun', 'Pronoun (Kata Ganti)'
    COUNTER = 'counter', 'Counter (Kata Bantu Bilangan)'
    OTHER = 'other', 'Lain-lain'


class CurriculumLevel(models.Model):
    code = models.CharField(max_length=2, unique=True)
    name = models.CharField(max_length=100)
    display_order = models.PositiveSmallIntegerField(unique=True)

    class Meta:
        ordering = ['display_order']

    def __str__(self):
        return self.code


class ReferenceBook(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255)
    original_title = models.CharField(max_length=255, blank=True)
    publisher = models.CharField(max_length=255, blank=True)
    edition = models.CharField(max_length=100, blank=True)
    author = models.CharField(max_length=255, blank=True)
    isbn = models.CharField(max_length=20, blank=True)
    source_url = models.URLField(blank=True)
    notes = models.TextField(blank=True)
    jlpt_levels = models.ManyToManyField(CurriculumLevel, related_name='reference_books', blank=True)

    class Meta:
        ordering = ['title']

    def __str__(self):
        return self.title


class CurriculumUnit(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    jlpt_level = models.ForeignKey(CurriculumLevel, on_delete=models.CASCADE, related_name='units')
    reference_book = models.ForeignKey(ReferenceBook, on_delete=models.CASCADE, related_name='units')
    original_unit_number = models.PositiveSmallIntegerField()
    display_title = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)
    display_order = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ['display_order', 'original_unit_number', 'id']
        constraints = [
            models.UniqueConstraint(fields=['jlpt_level', 'reference_book', 'original_unit_number'], name='unique_curriculum_original_unit'),
            models.UniqueConstraint(fields=['jlpt_level', 'reference_book', 'display_order'], name='unique_curriculum_display_order_per_book'),
        ]

    def __str__(self):
        return self.display_title or f'{self.reference_book.title} - Unit {self.original_unit_number}'

class Kanji(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    character = models.CharField(max_length=1)
    meaning = models.CharField(max_length=255, help_text="Arti dalam Bahasa Indonesia")
    onyomi = models.JSONField(default=list)
    kunyomi = models.JSONField(default=list)
    strokes = models.IntegerField()
    jlpt_level = models.IntegerField(choices=JLPTLevel.choices)
    radical = models.CharField(max_length=5, blank=True, null=True, help_text="Radikal utama")
    word_type = models.CharField(max_length=20, choices=WordType.choices, blank=True, null=True, help_text="Tipe kata utama jika ada")
    examples = models.JSONField(default=list, help_text="List of words using this Kanji with Indonesian meanings")
    curriculum_units = models.ManyToManyField('CurriculumUnit', related_name='kanji_items', blank=True)
    
    # 🌟 TAMBAHAN BARU: Field untuk menyimpan data teks mentah SVG dari KanjiVG
    svg_data = models.TextField(blank=True, null=True, help_text="Data mentah file SVG dari KanjiVG")

    def __str__(self):
        return self.character

class FeatureSetting(models.Model):
    key = models.CharField(max_length=100, unique=True)
    value = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.key

class Grammar(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255)
    slug = models.SlugField(max_length=255, unique=True, null=True, blank=True)
    structure = models.CharField(max_length=255)
    explanation = models.TextField(help_text="Penjelasan detail dalam Bahasa Indonesia")
    sections = models.JSONField(default=dict, blank=True, null=True)
    tags = models.JSONField(default=list, blank=True)
    source_data = models.JSONField(blank=True, null=True)
    chapter = models.IntegerField(default=0, help_text="Bab / Chapter number")
    jlpt_level = models.IntegerField(choices=JLPTLevel.choices)
    sentences = models.JSONField(default=list, help_text="Contoh kalimat dengan terjemahan Bahasa Indonesia")
    curriculum_units = models.ManyToManyField('CurriculumUnit', related_name='grammar_items', blank=True)

    def __str__(self):
        return self.title

class Vocab(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    word = models.CharField(max_length=255)
    reading = models.CharField(max_length=255)
    furigana = models.CharField(max_length=255, blank=True, null=True, help_text="Cara baca spesifik dalam Kana (Furigana)")
    meaning = models.CharField(max_length=255, help_text="Arti kata dalam Bahasa Indonesia")
    word_type = models.CharField(max_length=20, choices=WordType.choices, blank=True, null=True, help_text="Tipe kata (e.g. Noun, Godan Verb)")
    kanji_rel = models.ManyToManyField(Kanji, related_name='vocab', blank=True)
    jlpt_level = models.IntegerField(choices=JLPTLevel.choices, default=JLPTLevel.N5)
    examples = models.JSONField(default=list, help_text="Contoh kalimat")
    curriculum_units = models.ManyToManyField('CurriculumUnit', related_name='vocab_items', blank=True)
    # Per-character furigana mapping (list aligned with `word` characters)
    furigana_map = models.JSONField(default=list, help_text="List of furigana segments aligned per character in `word`")

    def __str__(self):
        return self.word

class GrammarSentence(models.Model):
    grammar = models.ForeignKey(Grammar, on_delete=models.CASCADE, related_name='sentence_records')
    order = models.PositiveIntegerField(default=0)
    jp = models.TextField()
    translation = models.TextField()
    expressions = models.ManyToManyField(Vocab, blank=True, related_name='grammar_sentences')

    class Meta:
        ordering = ['order', 'id']
        constraints = [
            models.UniqueConstraint(fields=['grammar', 'order'], name='unique_grammar_sentence_order'),
        ]

    def __str__(self):
        return self.jp

class Particle(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    character = models.CharField(max_length=10, help_text="Karakter partikel (e.g. は, が, を)")
    meaning = models.CharField(max_length=255, help_text="Arti/Fungsi singkat")
    explanation = models.TextField(help_text="Penjelasan penggunaan")
    jlpt_level = models.IntegerField(choices=JLPTLevel.choices, default=JLPTLevel.N5)
    sentences = models.JSONField(default=list, help_text="Contoh kalimat dengan placeholder ( ) dan terjemahan")
    curriculum_units = models.ManyToManyField('CurriculumUnit', related_name='particle_items', blank=True)

    def __str__(self):
        return self.character

class Blog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255)
    slug = models.SlugField(unique=True, max_length=255)
    content = models.TextField(help_text="Konten blog (Markdown/HTML)")
    excerpt = models.TextField(blank=True, null=True, help_text="Cuplikan singkat postingan")
    featured_image = models.ImageField(upload_to='blog/featured/', blank=True, null=True, help_text="Gambar utama postingan")
    tags = models.JSONField(default=list, help_text="Tags/Kategori")
    is_published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        from utils.sanitize import sanitize_html
        self.content = sanitize_html(self.content)
        self.excerpt = sanitize_html(self.excerpt)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title

class MediaAttachment(models.Model):
    MEDIA_TYPES = [
        ('image', 'Image'),
        ('audio', 'Audio'),
        ('video', 'Video'),
        ('document', 'Document'),
        ('other', 'Other'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    file = models.FileField(upload_to='blog/media/%Y/%m/%d/')
    filename = models.CharField(max_length=255)
    media_type = models.CharField(max_length=20, choices=MEDIA_TYPES, default='image')
    mime_type = models.CharField(max_length=100, blank=True, null=True)
    file_size = models.PositiveIntegerField(default=0, help_text="Ukuran file dalam bytes")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.filename

class ContentSuggestion(models.Model):
    TYPES = [
        ('kanji', 'Kanji'),
        ('bunpo', 'Grammar'),
    ]
    STATUS = [
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    type = models.CharField(max_length=10, choices=TYPES)
    data = models.JSONField()
    status = models.CharField(max_length=10, choices=STATUS, default='pending')
    approval_token = models.UUIDField(default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        from utils.sanitize import sanitize_json_strings
        self.data = sanitize_json_strings(self.data)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.type} suggestion - {self.status}"

class Announcement(models.Model):
    ANNOUNCEMENT_TYPES = [
        ('info', 'Informasi (Biru)'),
        ('warning', 'Peringatan (Kuning)'),
        ('important', 'Penting (Merah)'),
        ('success', 'Sukses (Hijau)'),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255)
    content = models.TextField(help_text="Isi pengumuman (mendukung teks panjang)")
    type = models.CharField(max_length=20, choices=ANNOUNCEMENT_TYPES, default='info')
    is_active = models.BooleanField(default=True)
    show_as_popup = models.BooleanField(default=False, help_text="Jika dicentang, akan muncul sebagai modal popup, jika tidak hanya sebagai banner")
    priority = models.IntegerField(default=0, help_text="Prioritas pengumuman (makin besar makin awal muncul)")
    show_from = models.DateTimeField(null=True, blank=True, help_text="Mulai ditampilkan pada")
    show_until = models.DateTimeField(null=True, blank=True, help_text="Selesai ditampilkan pada")
    deleted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        from utils.sanitize import sanitize_html
        self.content = sanitize_html(self.content)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.title} ({self.get_type_display()})"

class ChangelogRelease(models.Model):
    CATEGORIES = [
        ('feature', 'Fitur Baru'),
        ('fix', 'Perbaikan Bug'),
        ('improvement', 'Peningkatan'),
    ]
    version = models.CharField(max_length=40, unique=True)
    title = models.CharField(max_length=255)
    summary = models.CharField(max_length=1000)
    markdown = models.TextField()
    category = models.CharField(max_length=20, choices=CATEGORIES, default='feature')
    badge = models.CharField(max_length=80, blank=True)
    release_date = models.DateField()
    is_published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-release_date', '-created_at']

    def __str__(self):
        return f"{self.version} - {self.title}"

class QuestionType(models.TextChoices):
    FILL_BLANK    = 'fill_blank',     'Fill in the Blank'
    CONTEXT_MATCH = 'context_match',  'Context Match'
    CHOICE        = 'choice',         'Multiple Choice'

class MinnaQuestion(models.Model):
    """
    Bank soal latihan khusus buku Minna no Nihongo.
    Mendukung tiga tipe soal:
      - fill_blank   : Kalimat dengan ____ → pilih kata yang tepat
      - context_match: Tampilkan arti Indonesia → pilih kalimat Jepang yang benar
      - choice       : Pilihan ganda standar
    """
    id             = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    book           = models.IntegerField(choices=[(1, 'Minna no Nihongo 1'), (2, 'Minna no Nihongo 2')],
                                         help_text="Nomor buku Minna no Nihongo (1 atau 2)")
    chapter        = models.IntegerField(help_text="Nomor bab dalam buku")
    question_type  = models.CharField(max_length=20, choices=QuestionType.choices,
                                       help_text="Tipe soal latihan")

    # Teks soal
    question_jp    = models.TextField(help_text="Kalimat/soal dalam bahasa Jepang")
    question_id    = models.TextField(blank=True, help_text="Konteks soal dalam Bahasa Indonesia (opsional)")

    # Jawaban dan pilihan
    correct_answer = models.CharField(max_length=512, help_text="Jawaban yang benar")
    options        = models.JSONField(default=list,
                                       help_text="Daftar pilihan jawaban (list of string)")

    # Penjelasan setelah menjawab
    explanation    = models.TextField(blank=True,
                                       help_text="Penjelasan singkat setelah user menjawab")

    # Relasi ke konten yang relevan
    grammar = models.ForeignKey('Grammar', null=True, blank=True, on_delete=models.SET_NULL,
                                 related_name='minna_questions',
                                 help_text="Pola tata bahasa yang terkait")
    vocab   = models.ForeignKey('Vocab', null=True, blank=True, on_delete=models.SET_NULL,
                                 related_name='minna_questions',
                                 help_text="Kosakata yang terkait")

    jlpt_level = models.IntegerField(choices=JLPTLevel.choices, default=JLPTLevel.N5,
                                      help_text="Level JLPT yang sesuai")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['book', 'chapter', 'question_type']
        indexes  = [
            models.Index(fields=['book', 'chapter']),
            models.Index(fields=['question_type', 'jlpt_level']),
        ]

    def __str__(self):
        return f"[Minna {self.book} Bab {self.chapter}] {self.get_question_type_display()} — {self.question_jp[:50]}"


# ─── Doukai / Dokkai: Reading Comprehension ───────────────────────────────────

class DoukaiPassage(models.Model):
    """
    Teks cerita (passage) untuk latihan membaca (読解 / Doukai).
    Hanya bisa ditambahkan oleh admin lewat Django Admin.
    Setiap passage memiliki beberapa soal Benar/Salah (DoukaiQuestion).
    """
    id          = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title       = models.CharField(max_length=300, help_text="Judul cerita (bahasa Indonesia)")
    text_jp     = models.TextField(help_text="Teks cerita dalam bahasa Jepang")
    text_id     = models.TextField(blank=True, help_text="Terjemahan Indonesia (opsional)")
    book        = models.IntegerField(
                    null=True, blank=True,
                    choices=[(1, 'Minna no Nihongo 1'), (2, 'Minna no Nihongo 2')],
                    help_text="Dari buku Minna no Nihongo berapa? (opsional)")
    chapter     = models.IntegerField(null=True, blank=True, help_text="Nomor bab dalam buku (opsional)")
    jlpt_level  = models.IntegerField(
                    choices=JLPTLevel.choices, null=True, blank=True,
                    help_text="Level JLPT yang sesuai (opsional)")
    created_at  = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['book', 'chapter', 'created_at']
        indexes  = [
            models.Index(fields=['book', 'chapter']),
        ]
        verbose_name        = 'Doukai Passage'
        verbose_name_plural = 'Doukai Passages'

    def __str__(self):
        bab = f"Bab {self.chapter}" if self.chapter else "Tanpa Bab"
        buku = f"Minna {self.book}" if self.book else "Umum"
        return f"[{buku} — {bab}] {self.title}"

    @property
    def question_count(self):
        return self.questions.count()


class DoukaiQuestion(models.Model):
    """
    Soal Benar/Salah untuk satu passage Doukai.
    is_correct = True  → pernyataan ini BENAR berdasarkan isi cerita.
    is_correct = False → pernyataan ini SALAH berdasarkan isi cerita.
    """
    id            = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    passage       = models.ForeignKey(
                        DoukaiPassage, related_name='questions',
                        on_delete=models.CASCADE,
                        help_text="Passage cerita yang terkait dengan soal ini")
    question_text = models.TextField(help_text="Pernyataan tentang isi cerita (bisa JP atau ID)")
    is_correct    = models.BooleanField(
                        help_text="True = pernyataan ini BENAR sesuai isi cerita")
    explanation   = models.TextField(blank=True, help_text="Penjelasan singkat setelah user menjawab")
    order         = models.IntegerField(default=0, help_text="Urutan tampil soal")

    class Meta:
        ordering = ['order', 'id']
        verbose_name        = 'Doukai Question'
        verbose_name_plural = 'Doukai Questions'

    def __str__(self):
        status = "✓ Benar" if self.is_correct else "✗ Salah"
        return f"[{status}] {self.question_text[:80]}"
# ─── Modul Latihan Kustom ───────────────────────────────────

class CustomModuleType(models.TextChoices):
    GENERAL = 'general', 'Umum'
    DOKKAI = 'dokkai', 'Dokkai (Reading)'
    CHOUKAI = 'choukai', 'Choukai (Listening)'

class CustomModule(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    module_type = models.CharField(max_length=20, choices=CustomModuleType.choices, default=CustomModuleType.GENERAL)
    passage = models.TextField(blank=True, help_text="Teks bacaan untuk Dokkai")
    audio_url = models.CharField(max_length=512, blank=True, help_text="URL Audio untuk Choukai")
    is_published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        from utils.sanitize import sanitize_html
        self.description = sanitize_html(self.description)
        self.passage = sanitize_html(self.passage)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"[{self.get_module_type_display()}] {self.title}"

class CustomQuestionType(models.TextChoices):
    CHOICE = 'choice', 'Pilihan Ganda'
    TRUE_FALSE = 'true_false', 'Benar/Salah (Maru/Batsu)'
    FILL_BLANK = 'fill_blank', 'Isian Singkat'

class CustomQuestion(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    module = models.ForeignKey(CustomModule, related_name='questions', on_delete=models.CASCADE)
    question_type = models.CharField(max_length=20, choices=CustomQuestionType.choices, default=CustomQuestionType.CHOICE)
    question_text = models.TextField()
    options = models.JSONField(default=list, blank=True, help_text="Daftar pilihan jika tipe soal adalah Pilihan Ganda")
    correct_answer = models.CharField(max_length=512, help_text="Jawaban benar (Teks atau 'True'/'False')")
    explanation = models.TextField(blank=True)
    order = models.IntegerField(default=0)

    def save(self, *args, **kwargs):
        from utils.sanitize import sanitize_html, sanitize_json_strings
        self.question_text = sanitize_html(self.question_text)
        self.correct_answer = sanitize_html(self.correct_answer)
        self.explanation = sanitize_html(self.explanation)
        self.options = sanitize_json_strings(self.options)
        super().save(*args, **kwargs)

    class Meta:
        ordering = ['order', 'id']

    def __str__(self):
        return self.question_text[:50]
