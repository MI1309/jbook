import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from django.contrib.contenttypes.models import ContentType
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction

from content.models import JLPTLevel, Vocab, WordType
from learning.models import UserBookmark, UserProgress


EXPECTED_SOURCE_COUNT = 1800
DEFAULT_SOURCE = (
    Path(__file__).resolve().parents[4]
    / "dataset_jbook"
    / "jlpt_n3_kosakata.json"
)


def _normalize(value):
    return "".join(unicodedata.normalize("NFKC", value).split())


def _reading_options(value):
    options = {
        _normalize(part)
        for part in re.split(r"[·・,，、/／]", unicodedata.normalize("NFKC", value))
        if _normalize(part)
    }
    return options or {_normalize(value)}


class Command(BaseCommand):
    help = "Replace N3 vocabulary with the curated source while preserving matched record IDs."

    def add_arguments(self, parser):
        parser.add_argument(
            "--source",
            default=str(DEFAULT_SOURCE),
            help="Path to the curated N3 JSON file.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Validate and report changes without writing to the database.",
        )

    def handle(self, *args, **options):
        source_path = Path(options["source"])
        try:
            document = json.loads(source_path.read_text(encoding="utf-8"))
        except OSError as exc:
            raise CommandError(f"Could not read source file {source_path}: {exc}") from exc
        except json.JSONDecodeError as exc:
            raise CommandError(f"Source file is not valid JSON: {exc}") from exc

        source_rows = self._validate_source(document)
        with transaction.atomic():
            existing_rows = list(
                Vocab.objects.select_for_update()
                .filter(jlpt_level=JLPTLevel.N3)
                .order_by("id")
            )
            plan = self._build_plan(source_rows, existing_rows)
            self._ensure_stale_rows_are_unreferenced(plan["stale"])
            self._report_plan(plan, dry_run=options["dry_run"])
            if options["dry_run"]:
                return

            updated = 0
            meanings_replaced = 0
            for source_row, existing in plan["matched"]:
                values = {
                    "word": source_row["word"],
                    "reading": source_row["kana"],
                    "meaning": source_row["arti"],
                    "word_type": source_row["word_type"],
                    "jlpt_level": JLPTLevel.N3,
                }
                changed_fields = [
                    field
                    for field, value in values.items()
                    if getattr(existing, field) != value
                ]
                if changed_fields:
                    if "meaning" in changed_fields:
                        meanings_replaced += 1
                    for field in changed_fields:
                        setattr(existing, field, values[field])
                    existing.save(update_fields=changed_fields)
                    updated += 1

            Vocab.objects.bulk_create(
                [
                    Vocab(
                        word=row["word"],
                        reading=row["kana"],
                        meaning=row["arti"],
                        word_type=row["word_type"],
                        jlpt_level=JLPTLevel.N3,
                    )
                    for row in plan["created"]
                ],
                batch_size=200,
            )
            if plan["stale"]:
                Vocab.objects.filter(
                    jlpt_level=JLPTLevel.N3,
                    id__in=[row.id for row in plan["stale"]],
                ).delete()

            self._verify_database(source_rows)

        self.stdout.write(
            self.style.SUCCESS(
                f"N3 replacement complete: {EXPECTED_SOURCE_COUNT} source rows; "
                f"{len(plan['matched'])} matched; {len(plan['created'])} created; "
                f"{updated} updated ({meanings_replaced} meanings replaced from source); "
                f"{len(plan['stale'])} obsolete rows removed."
            )
        )

    def _validate_source(self, document):
        if (
            not isinstance(document, dict)
            or document.get("level") != "n3"
            or document.get("total") != EXPECTED_SOURCE_COUNT
            or not isinstance(document.get("data"), list)
            or len(document["data"]) != EXPECTED_SOURCE_COUNT
        ):
            raise CommandError(
                f"Expected an N3 source with exactly {EXPECTED_SOURCE_COUNT} entries."
            )

        valid_types = {value for value, _label in WordType.choices}
        seen_numbers = set()
        seen_entries = set()
        source_rows = []
        for index, row in enumerate(document["data"], start=1):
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
                raise CommandError(f"Source row {index} must have a non-empty kana.")
            if not isinstance(meaning, str) or not meaning.strip():
                raise CommandError(f"Source row {index} must have a non-empty arti.")
            if not isinstance(word_type, str) or word_type not in valid_types:
                raise CommandError(f"Source row {index} has invalid word_type {word_type!r}.")
            if not isinstance(number, int) or isinstance(number, bool) or number in seen_numbers:
                raise CommandError(f"Source row {index} has a missing or duplicate source number.")

            word = kanji or kana
            for field_name, value in (
                ("word", word),
                ("reading", kana),
                ("meaning", meaning),
            ):
                max_length = Vocab._meta.get_field(field_name).max_length
                if len(value) > max_length:
                    raise CommandError(
                        f"Source row {index} {field_name} exceeds the database field limit."
                    )

            entry_key = (
                _normalize(word),
                tuple(sorted(_reading_options(kana))),
                _normalize(meaning),
            )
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
        old_by_word = defaultdict(list)
        old_by_combined_meaning = defaultdict(list)
        for old_index, old in enumerate(existing_rows):
            old_by_word[_normalize(old.word)].append(old_index)
            old_by_combined_meaning[
                (_normalize(old.word + old.reading), _normalize(old.meaning))
            ].append(old_index)

        available_old = set(range(len(existing_rows)))
        matched_by_source = {}
        source_meaning_counts = Counter(
            (
                _normalize(row["word"]),
                tuple(sorted(_reading_options(row["kana"]))),
                _normalize(row["arti"]),
            )
            for row in source_rows
        )

        def candidates_for(row):
            word_key = _normalize(row["word"])
            reading_keys = _reading_options(row["kana"])
            return [
                old_index
                for old_index in old_by_word[word_key]
                if old_index in available_old
                and reading_keys.intersection(
                    _reading_options(existing_rows[old_index].reading)
                )
            ]

        for source_index, row in enumerate(source_rows):
            candidates = candidates_for(row)
            same_meaning = [
                old_index
                for old_index in candidates
                if _normalize(existing_rows[old_index].meaning) == _normalize(row["arti"])
            ]
            if same_meaning:
                matched_by_source[source_index] = same_meaning[0]
                available_old.remove(same_meaning[0])

        for source_index, row in enumerate(source_rows):
            if source_index in matched_by_source:
                continue
            candidates = candidates_for(row)
            if candidates:
                matched_by_source[source_index] = candidates[0]
                available_old.remove(candidates[0])
                continue

            combined_key = (
                _normalize(row["word"] + row["kana"]),
                _normalize(row["arti"]),
            )
            combined_matches = [
                old_index
                for old_index in old_by_combined_meaning[combined_key]
                if old_index in available_old
            ]
            if source_meaning_counts[
                (
                    _normalize(row["word"]),
                    tuple(sorted(_reading_options(row["kana"]))),
                    _normalize(row["arti"]),
                )
            ] == 1 and len(combined_matches) == 1:
                matched_by_source[source_index] = combined_matches[0]
                available_old.remove(combined_matches[0])

        matched = [
            (row, existing_rows[matched_by_source[index]])
            for index, row in enumerate(source_rows)
            if index in matched_by_source
        ]
        created = [
            row for index, row in enumerate(source_rows) if index not in matched_by_source
        ]
        return {
            "matched": matched,
            "created": created,
            "stale": [existing_rows[index] for index in sorted(available_old)],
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
                "Refusing to remove obsolete N3 rows that still have related data:\n"
                + "\n".join(blocked)
            )

    def _report_plan(self, plan, dry_run):
        update_count = sum(
            any(
                getattr(existing, field) != value
                for field, value in {
                    "word": row["word"],
                    "reading": row["kana"],
                    "meaning": row["arti"],
                    "word_type": row["word_type"],
                    "jlpt_level": JLPTLevel.N3,
                }.items()
            )
            for row, existing in plan["matched"]
        )
        action = "would be" if dry_run else "will be"
        self.stdout.write(
            f"Validated {EXPECTED_SOURCE_COUNT} source rows: "
            f"{len(plan['matched'])} matched, {len(plan['created'])} to create, "
            f"{update_count} to update, "
            f"{len(plan['stale'])} obsolete rows {action} removed."
        )
        for row in plan["stale"]:
            self.stdout.write(f"  obsolete: {row.word} [{row.reading}] — {row.meaning}")
        if dry_run:
            self.stdout.write("Dry run: database was not changed.")

    def _verify_database(self, source_rows):
        actual_rows = list(
            Vocab.objects.filter(jlpt_level=JLPTLevel.N3).values_list(
                "word", "reading", "meaning", "word_type"
            )
        )
        expected = Counter(
            (row["word"], row["kana"], row["arti"], row["word_type"])
            for row in source_rows
        )
        if len(actual_rows) != EXPECTED_SOURCE_COUNT or Counter(actual_rows) != expected:
            raise CommandError(
                "Post-import verification failed: N3 rows do not exactly match the source."
            )
