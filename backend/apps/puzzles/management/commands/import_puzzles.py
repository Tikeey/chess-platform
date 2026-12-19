"""Import puzzles in the Lichess puzzle database CSV format (CC0, database.lichess.org).

    docker compose exec backend python manage.py import_puzzles [path/to/file.csv]

Without a path it loads the fixture shipped in the repo (about 200 puzzles).
Safe to run many times: puzzles are matched by their Lichess id, and existing ones keep
their current data (an admin may have edited them). `--update` overwrites them from the file.
"""
import csv
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.puzzles import chess_logic
from apps.puzzles.models import Task

FIXTURE = Path(__file__).resolve().parents[2] / "fixtures" / "lichess_puzzles.csv"

# The first matching theme names the puzzle; titles are content, so they stay English (6.8).
TITLE_THEMES = [
    ("mateIn1", "Mate in 1"),
    ("mateIn2", "Mate in 2"),
    ("mateIn3", "Mate in 3"),
    ("mate", "Checkmate"),
    ("fork", "Fork"),
    ("pin", "Pin"),
    ("skewer", "Skewer"),
    ("discoveredAttack", "Discovered attack"),
    ("doubleCheck", "Double check"),
    ("sacrifice", "Sacrifice"),
    ("deflection", "Deflection"),
    ("attraction", "Attraction"),
    ("trappedPiece", "Trapped piece"),
    ("hangingPiece", "Hanging piece"),
    ("promotion", "Promotion"),
    ("advancedPawn", "Advanced pawn"),
    ("defensiveMove", "Defensive move"),
    ("endgame", "Endgame"),
]


def make_title(puzzle_id, themes):
    label = next((title for theme, title in TITLE_THEMES if theme in themes), "Tactic")
    return f"{label} #{puzzle_id}"


class Command(BaseCommand):
    help = "Import Lichess puzzles from a CSV file (defaults to the bundled fixture)."

    def add_arguments(self, parser):
        parser.add_argument("path", nargs="?", default=str(FIXTURE))
        parser.add_argument(
            "--update", action="store_true", help="overwrite existing puzzles with the file's data"
        )

    @transaction.atomic
    def handle(self, *args, path, update, **options):
        try:
            handle = open(path, newline="", encoding="utf-8")
        except OSError as error:
            raise CommandError(f"cannot open {path}: {error}") from None

        save = Task.objects.update_or_create if update else Task.objects.get_or_create
        created = existing = skipped = 0
        with handle:
            for row in csv.DictReader(handle):
                puzzle_id = row["PuzzleId"]
                try:
                    fen, moves = chess_logic.from_lichess(row["FEN"], row["Moves"].split())
                except chess_logic.PuzzleError as error:
                    skipped += 1
                    self.stderr.write(f"skipped {puzzle_id}: {error.code}")
                    continue
                themes = row.get("Themes", "").split()
                _, was_created = save(
                    source=Task.Source.LICHESS,
                    source_id=puzzle_id,
                    defaults={
                        "title": make_title(puzzle_id, themes),
                        "difficulty": int(row["Rating"]),
                        "position_fen": fen,
                        "solution_moves": " ".join(moves),
                        "themes": " ".join(themes),
                        "source_url": row.get("GameUrl", ""),
                    },
                )
                created += was_created
                existing += not was_created

        self.stdout.write(
            self.style.SUCCESS(f"Puzzles: {created} created, {existing} {'updated' if update else 'kept'}, {skipped} skipped.")
        )
