import json
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from django.contrib.contenttypes.models import ContentType
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction

from content.models import JLPTLevel, Vocab, WordType
from learning.models import UserBookmark, UserProgress


EXPECTED_SOURCE_COUNT = 669
DEFAULT_SOURCE = (
    Path(__file__).resolve().parents[4]
    / "dataset_jbook"
    / "jlpt_n5_kosakata.json"
)


def _normalize(value):
    return "".join(unicodedata.normalize("NFKC", value).split())


def _identity(word, reading):
    return _normalize(word), _normalize(reading)


def _combined_identity(word, reading):
    return _normalize(word + reading)


class Command(BaseCommand):
    help = "Synchronize N5 vocabulary from the curated Japanese-Indonesian source."

    def add_arguments(self, parser):
        parser.add_argument(
            "--source",
            default=str(DEFAULT_SOURCE),
            help="Path to the curated N5 JSON file.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Validate and report changes without writing to the database.",
        )

    def handle(self, *args, **options):
        source_path = Path(options["source"])
        try:
            source_data = json.loads(source_path.read_text(encoding="utf-8"))
        except OSError as exc:
            raise CommandError(f"Could not read source file {source_path}: {exc}") from exc
        except json.JSONDecodeError as exc:
            raise CommandError(f"Source file is not valid JSON: {exc}") from exc

        source_rows = self._validate_source(source_data)
        with transaction.atomic():
            existing_rows = list(
                Vocab.objects.select_for_update()
                .filter(jlpt_level=JLPTLevel.N5)
                .order_by("id")
            )
            plan = self._build_plan(source_rows, existing_rows)
            self._ensure_stale_rows_are_unreferenced(plan["stale"])
            self._report_plan(plan, dry_run=options["dry_run"])
            if options["dry_run"]:
                return

            meaning_updates = 0
            updated = 0
            for source_row, existing in plan["matched"]:
                values = {
                    "word": source_row["word"],
                    "reading": source_row["kana"],
                    "meaning": source_row["arti"],
                    "word_type": source_row["word_type"],
                }
                changed_fields = [
                    field
                    for field, value in values.items()
                    if getattr(existing, field) != value
                ]
                if changed_fields:
                    if "meaning" in changed_fields:
                        meaning_updates += 1
                    for field in changed_fields:
                        setattr(existing, field, values[field])
                    existing.save(update_fields=changed_fields)
                    updated += 1

            Vocab.objects.bulk_create(
                [
                    Vocab(
                        word=source_row["word"],
                        reading=source_row["kana"],
                        meaning=source_row["arti"],
                        word_type=source_row["word_type"],
                        jlpt_level=JLPTLevel.N5,
                    )
                    for source_row in plan["created"]
                ],
                batch_size=200,
            )
            if plan["stale"]:
                Vocab.objects.filter(
                    jlpt_level=JLPTLevel.N5,
                    id__in=[row.id for row in plan["stale"]],
                ).delete()

            self._verify_database(source_rows)

        self.stdout.write(
            self.style.SUCCESS(
                "N5 import complete: "
                f"{len(source_rows)} rows; "
                f"{len(plan['matched'])} matched; "
                f"{len(plan['created'])} created; "
                f"{updated} updated "
                f"({meaning_updates} meanings replaced from source); "
                f"{len(plan['stale'])} obsolete rows removed."
            )
        )

    def _validate_source(self, data):
        if not isinstance(data, list) or len(data) != EXPECTED_SOURCE_COUNT:
            actual_count = len(data) if isinstance(data, list) else "not a list"
            raise CommandError(
                f"Expected exactly {EXPECTED_SOURCE_COUNT} source rows; got {actual_count}."
            )

        valid_types = {value for value, _label in WordType.choices}
        seen_numbers = set()
        seen_entries = set()
        source_rows = []
        for index, row in enumerate(data, start=1):
            if not isinstance(row, dict):
                raise CommandError(f"Source row {index} must be a JSON object.")

            kanji = row.get("kanji")
            kana = row.get("kana")
            meaning = row.get("arti")
            word_type = row.get("word_type")
            number = row.get("no")
            if kanji is not None and not isinstance(kanji, str):
                raise CommandError(f"Source row {index} has an invalid kanji value.")
            if not isinstance(kana, str) or not kana.strip():
                raise CommandError(f"Source row {index} must have a non-empty kana value.")
            if not isinstance(meaning, str) or not meaning.strip():
                raise CommandError(f"Source row {index} must have a non-empty arti value.")
            if not isinstance(word_type, str) or word_type not in valid_types:
                raise CommandError(
                    f"Source row {index} has unsupported word_type {word_type!r}."
                )
            if not isinstance(number, int) or isinstance(number, bool) or number in seen_numbers:
                raise CommandError(f"Source row {index} has a missing or duplicate source number.")

            word = kanji or kana
            if len(word) > Vocab._meta.get_field("word").max_length:
                raise CommandError(f"Source row {index} word exceeds the database field limit.")
            if len(kana) > Vocab._meta.get_field("reading").max_length:
                raise CommandError(f"Source row {index} kana exceeds the database field limit.")
            if len(meaning) > Vocab._meta.get_field("meaning").max_length:
                raise CommandError(f"Source row {index} arti exceeds the database field limit.")

            entry_key = (*_identity(word, kana), _normalize(meaning))
            if entry_key in seen_entries:
                raise CommandError(
                    f"Duplicate source vocabulary entry at row {index} "
                    "(same word, reading, and meaning)."
                )
            seen_numbers.add(number)
            seen_entries.add(entry_key)
            source_rows.append({**row, "word": word})

        return source_rows

    def _build_plan(self, source_rows, existing_rows):
        old_by_identity = defaultdict(list)
        old_by_combined_meaning = defaultdict(list)
        for old_index, old in enumerate(existing_rows):
            old_by_identity[_identity(old.word, old.reading)].append(old_index)
            old_by_combined_meaning[
                (_combined_identity(old.word, old.reading), old.meaning)
            ].append(old_index)

        source_combined_meaning_counts = Counter(
            (
                _combined_identity(row["word"], row["kana"]),
                row["arti"],
            )
            for row in source_rows
        )
        unused_old = set(range(len(existing_rows)))
        matched_by_source = {}

        def match_by_identity(require_same_meaning):
            for source_index, source_row in enumerate(source_rows):
                if source_index in matched_by_source:
                    continue
                candidates = old_by_identity[
                    _identity(source_row["word"], source_row["kana"])
                ]
                if require_same_meaning:
                    candidates = [
                        old_index
                        for old_index in candidates
                        if existing_rows[old_index].meaning == source_row["arti"]
                    ]
                old_index = next(
                    (candidate for candidate in candidates if candidate in unused_old),
                    None,
                )
                if old_index is not None:
                    matched_by_source[source_index] = old_index
                    unused_old.remove(old_index)

        match_by_identity(require_same_meaning=True)
        match_by_identity(require_same_meaning=False)

        for source_index, source_row in enumerate(source_rows):
            if source_index in matched_by_source:
                continue
            combined_key = (
                _combined_identity(source_row["word"], source_row["kana"]),
                source_row["arti"],
            )
            if source_combined_meaning_counts[combined_key] != 1:
                continue
            candidates = [
                old_index
                for old_index in old_by_combined_meaning[combined_key]
                if old_index in unused_old
            ]
            if len(candidates) == 1:
                matched_by_source[source_index] = candidates[0]
                unused_old.remove(candidates[0])

        matched = [
            (source_row, existing_rows[matched_by_source[index]])
            for index, source_row in enumerate(source_rows)
            if index in matched_by_source
        ]
        created = [
            source_row
            for index, source_row in enumerate(source_rows)
            if index not in matched_by_source
        ]
        return {
            "matched": matched,
            "created": created,
            "stale": [existing_rows[index] for index in sorted(unused_old)],
        }

    def _ensure_stale_rows_are_unreferenced(self, stale_rows):
        if not stale_rows:
            return

        tables = set(connection.introspection.table_names())
        vocab_content_type = ContentType.objects.get_for_model(Vocab)
        blocked = []
        for vocab in stale_rows:
            references = []
            for relation in Vocab._meta.related_objects:
                related_model = relation.related_model
                if (
                    related_model._meta.db_table in tables
                    and related_model.objects.filter(**{relation.field.name: vocab}).exists()
                ):
                    references.append(related_model._meta.label)
            for field in Vocab._meta.local_many_to_many:
                if field.m2m_db_table() in tables and getattr(vocab, field.name).exists():
                    references.append(field.name)
            if (
                UserProgress._meta.db_table in tables
                and UserProgress.objects.filter(
                    content_type=vocab_content_type,
                    object_id=vocab.id,
                ).exists()
            ):
                references.append(UserProgress._meta.label)
            if (
                UserBookmark._meta.db_table in tables
                and UserBookmark.objects.filter(
                    content_type=vocab_content_type,
                    object_id=vocab.id,
                ).exists()
            ):
                references.append(UserBookmark._meta.label)
            if references:
                blocked.append(
                    f"{vocab.word!r} ({vocab.id}): {', '.join(sorted(set(references)))}"
                )

        if blocked:
            raise CommandError(
                "Refusing to remove obsolete N5 rows that still have related data:\n"
                + "\n".join(blocked)
            )

    def _report_plan(self, plan, dry_run):
        update_count = sum(
            any(
                getattr(existing, field) != value
                for field, value in {
                    "word": source_row["word"],
                    "reading": source_row["kana"],
                    "meaning": source_row["arti"],
                    "word_type": source_row["word_type"],
                }.items()
            )
            for source_row, existing in plan["matched"]
        )
        action = "would be" if dry_run else "will be"
        self.stdout.write(
            f"Validated {EXPECTED_SOURCE_COUNT} source rows: "
            f"{len(plan['matched'])} matched, "
            f"{len(plan['created'])} to create, "
            f"{update_count} to update, "
            f"{len(plan['stale'])} obsolete rows {action} removed."
        )
        for row in plan["stale"]:
            self.stdout.write(f"  obsolete: {row.word} [{row.reading}]")
        if dry_run:
            self.stdout.write("Dry run: database was not changed.")

    def _verify_database(self, source_rows):
        actual_rows = list(
            Vocab.objects.filter(jlpt_level=JLPTLevel.N5).values_list(
                "word", "reading", "meaning", "word_type"
            )
        )
        expected = Counter(
            (row["word"], row["kana"], row["arti"], row["word_type"])
            for row in source_rows
        )
        actual = Counter(actual_rows)
        if len(actual_rows) != EXPECTED_SOURCE_COUNT or actual != expected:
            raise CommandError(
                "Post-import verification failed: N5 rows do not exactly match the source."
            )
