import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from content.models import JLPTLevel, Vocab, WordType


EXPECTED_SOURCE_COUNT = 581
DEFAULT_SOURCE = (
    Path(__file__).resolve().parents[4]
    / "dataset_jbook"
    / "jlpt_n4_kosakata.json"
)
def _normalize(value):
    return "".join(unicodedata.normalize("NFKC", value).split())


def _reading_options(value):
    normalized = unicodedata.normalize("NFKC", value)
    options = {
        _normalize(part)
        for part in re.split(r"[·・,，、/／]", normalized)
        if _normalize(part)
    }
    return options or {_normalize(value)}


class Command(BaseCommand):
    help = "Add only N4 vocabulary entries not already present in the database."

    def add_arguments(self, parser):
        parser.add_argument(
            "--source",
            default=str(DEFAULT_SOURCE),
            help="Path to the curated N4 JSON file.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Compare and report without writing to the database.",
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
            existing = list(
                Vocab.objects.select_for_update()
                .filter(jlpt_level=JLPTLevel.N4)
                .only("id", "word", "reading", "meaning")
            )
            additions, skipped, source_duplicates = self._compare(source_rows, existing)
            self.stdout.write(
                f"Compared {len(source_rows)} source rows with {len(existing)} existing N4 rows: "
                f"{len(skipped)} already present, {len(additions)} new, "
                f"{len(source_duplicates)} repeated source identities."
            )
            for source_row, existing_row in skipped:
                if existing_row is not None and existing_row.word != source_row["word"]:
                    self.stdout.write(
                        f"  skipped existing split word/reading: "
                        f"{existing_row.word} [{existing_row.reading}] "
                        f"matches source {source_row['word']} [{source_row['kana']}]"
                    )

            if source_duplicates:
                formatted = [
                    f"{identity[0]} [{', '.join(sorted(identity[1]))}]"
                    for identity in source_duplicates
                ]
                raise CommandError(
                    "The source repeats N4 word/reading identities not found in the database; "
                    "refusing to create duplicate vocabulary:\n"
                    + "\n".join(formatted)
                )

            if options["dry_run"]:
                self.stdout.write("Dry run: database was not changed.")
                return

            Vocab.objects.bulk_create(
                [
                    Vocab(
                        word=row["word"],
                        reading=row["kana"],
                        meaning=row["arti"],
                        word_type=row["word_type"],
                        jlpt_level=JLPTLevel.N4,
                    )
                    for row in additions
                ],
                batch_size=200,
            )
            self.stdout.write(
                self.style.SUCCESS(
                    f"Added {len(additions)} new N4 entries; "
                    f"skipped {len(skipped)} entries already present."
                )
            )

    def _validate_source(self, document):
        if (
            not isinstance(document, dict)
            or document.get("level") != "n4"
            or document.get("total") != EXPECTED_SOURCE_COUNT
            or not isinstance(document.get("data"), list)
            or len(document["data"]) != EXPECTED_SOURCE_COUNT
        ):
            raise CommandError(
                f"Expected an N4 source with exactly {EXPECTED_SOURCE_COUNT} entries."
            )

        valid_types = {value for value, _label in WordType.choices}
        seen_numbers = set()
        rows = []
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
                raise CommandError(f"Source row {index} has a missing or repeated source number.")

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
            seen_numbers.add(number)
            rows.append({**row, "word": word})
        return rows

    def _compare(self, source_rows, existing_rows):
        existing_by_identity = defaultdict(list)
        existing_by_combined_meaning = defaultdict(list)
        for existing_row in existing_rows:
            word_key = _normalize(existing_row.word)
            for reading_key in _reading_options(existing_row.reading):
                existing_by_identity[(word_key, reading_key)].append(existing_row)
            existing_by_combined_meaning[
                (_normalize(existing_row.word + existing_row.reading), existing_row.meaning)
            ].append(existing_row)

        additions = []
        skipped = []
        source_seen = set()
        already_present_source_ids = set()
        repeated_source = set()
        for row in source_rows:
            word_key = _normalize(row["word"])
            reading_keys = _reading_options(row["kana"])
            identity = (word_key, frozenset(reading_keys))
            if identity in source_seen:
                if identity not in already_present_source_ids:
                    repeated_source.add(identity)
                else:
                    skipped.append((row, None))
                continue
            source_seen.add(identity)

            matches = []
            for reading_key in reading_keys:
                matches.extend(existing_by_identity.get((word_key, reading_key), []))
            if matches:
                skipped.append((row, matches[0]))
                already_present_source_ids.add(identity)
                continue

            combined_key = (
                _normalize(row["word"] + row["kana"]),
                row["arti"],
            )
            combined_matches = existing_by_combined_meaning.get(combined_key, [])
            if combined_matches:
                skipped.append((row, combined_matches[0]))
                already_present_source_ids.add(identity)
                continue
            additions.append(row)

        return additions, skipped, repeated_source
