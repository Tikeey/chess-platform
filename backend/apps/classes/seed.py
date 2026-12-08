"""Demo classes and lessons for seed_demo (CLAUDE.md 6.2, OQ-9).

Lesson texts are team-written English content. Puzzles are picked from the
imported Lichess fixture by theme, so run import_puzzles first.
Idempotent: classes are matched by title and owner, lessons by title.
"""
from django.utils import timezone

from apps.accounts.models import User
from apps.puzzles.models import Task

from .models import Classroom, Lesson, Membership

FORK = """A **fork** is one piece attacking two (or more) enemy pieces at once.
The opponent can save only one of them.

Knights are the best forkers: they jump, and nothing can block them.
Here the white knight on c7 gives check and attacks the rook on a8 at the same time:

```fen
r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1
```

Black must move the king, and the knight takes the rook.

**How to spot a fork**
- Look for enemy pieces that are not protected.
- Look for squares where one of your pieces would attack the king *and* another piece.
- Checks are the strongest forks, because the opponent has to answer the check first.

Now solve the puzzles below. Find the move that attacks two targets.
"""

PINS = """A **pin** attacks a piece that cannot move without exposing a more valuable
piece behind it. Here the bishop on b5 pins the knight on c6 to the black king,
so the knight is not allowed to move:

```fen
4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1
```

A **skewer** is a pin in reverse: the *more* valuable piece stands in front.
The rook on e1 checks the king on e5; when the king steps away,
the rook takes the queen on e8:

```fen
4q3/8/8/4k3/8/8/8/4R1K1 b - - 0 1
```

**Tips**
- Bishops, rooks and queens make pins and skewers (they move along lines).
- A pinned piece is a weak defender: attack it again.
"""

BACK_RANK = """The **back-rank mate**: a rook or queen gives check on the last rank,
and the king cannot escape because its own pawns block it.

```fen
6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1
```

White plays **Ra8#**. The pawns on f7, g7 and h7 take the king's escape squares.

**Lesson for your own games:** give your king an escape square ("luft"),
for example by moving the h-pawn one step.

Solve the puzzles below: every one of them ends in checkmate.
"""

ENDGAME = """In the endgame the king becomes a strong piece. Bring it to the centre!

**Opposition.** When two kings stand face to face with one square between them,
the side that does *not* have to move holds the opposition:

```fen
8/8/8/4k3/8/4K3/8/8 w - - 0 1
```

White is to move, so Black holds the opposition: the white king has to step aside
and let the black king forward. In pawn endgames this often decides the game.

**Checklist for endgames**
- Activate your king.
- Push passed pawns.
- Count moves before you race.
"""

WARMUP = """Welcome to our club group! Before the next session, solve the puzzles below.

They are short tactics: forks, pins and simple mates.
If you fail one, try again: retries do not change your rating.
See [the Lichess puzzle themes](https://lichess.org/training/themes) for more practice.
"""

# title, description, level, lessons: (level_no, title, content, theme, min_rating, max_rating)
PUBLIC_COURSES = [
    (
        "Tactics for beginners",
        "Learn the basic tactical patterns step by step: forks, pins, skewers "
        "and the back-rank mate. Every lesson ends with puzzles.",
        Classroom.Level.BEGINNER,
        [
            (1, "The fork", FORK, "fork", 600, 1200),
            (1, "Pins and skewers", PINS, "pin", 600, 1400),
            (2, "Back-rank mate", BACK_RANK, "mateIn", 600, 1300),
        ],
    ),
    (
        "Endgame essentials",
        "Key ideas of the endgame: an active king, the opposition and passed pawns.",
        Classroom.Level.INTERMEDIATE,
        [(1, "The king in the endgame", ENDGAME, "endgame", 1200, 1700)],
    ),
]

PRIVATE_CLASS = (
    "teacher",
    "Chess club: group A",
    "Weekly group of the school chess club. Homework puzzles after every session.",
    [(None, "Homework: warm-up", WARMUP, "short", 900, 1400)],
)

# username -> membership status in the private class
PRIVATE_MEMBERS = {
    "aigerim": Membership.Status.APPROVED,
    "dmitry": Membership.Status.APPROVED,
    "alex": Membership.Status.PENDING,
}
# A second private class of the same teacher, for the class comparison.
PRIVATE_CLASS_B = (
    "teacher",
    "Chess club: group B",
    "Evening group for older students.",
    "GROUPB26",
    {"arman": Membership.Status.APPROVED, "lena": Membership.Status.APPROVED, "nurlan": Membership.Status.APPROVED},
)
# public course index -> students who joined it
PUBLIC_MEMBERS = {0: ["aigerim", "dmitry", "sofia"], 1: ["sofia", "nurlan"]}

TASKS_PER_LESSON = 3


def pick_tasks(theme, min_rating, max_rating, count=TASKS_PER_LESSON):
    return list(
        Task.objects.filter(
            source=Task.Source.LICHESS,
            themes__contains=theme,
            difficulty__gte=min_rating,
            difficulty__lte=max_rating,
        ).order_by("difficulty", "id")[:count]
    )


def save_lessons(classroom, lessons):
    for position, (level_no, title, content, theme, low, high) in enumerate(lessons):
        lesson, _ = Lesson.objects.update_or_create(
            classroom=classroom,
            title=title,
            defaults={"content": content, "level_no": level_no, "position": position},
        )
        lesson.lesson_tasks.all().delete()
        for index, task in enumerate(pick_tasks(theme, low, high)):
            lesson.lesson_tasks.create(task=task, position=index)


def approve(classroom, user, status=Membership.Status.APPROVED):
    Membership.objects.update_or_create(
        classroom=classroom,
        user=user,
        defaults={
            "status": status,
            "decided_at": None if status == Membership.Status.PENDING else timezone.now(),
        },
    )


def seed_classes(stdout):
    admin = User.objects.get(username="admin")
    courses = []
    for title, description, level, lessons in PUBLIC_COURSES:
        course, _ = Classroom.objects.update_or_create(
            title=title,
            owner=admin,
            defaults={"description": description, "type": Classroom.Type.PUBLIC, "level": level},
        )
        save_lessons(course, lessons)
        courses.append(course)
        stdout.write(f"public course: {title}")

    for index, usernames in PUBLIC_MEMBERS.items():
        for username in usernames:
            approve(courses[index], User.objects.get(username=username))

    owner_name, title, description, lessons = PRIVATE_CLASS
    group, created = Classroom.objects.get_or_create(
        title=title,
        owner=User.objects.get(username=owner_name),
        defaults={"description": description, "type": Classroom.Type.PRIVATE, "join_code": "CLUB2026"},
    )
    save_lessons(group, lessons)
    for username, status in PRIVATE_MEMBERS.items():
        approve(group, User.objects.get(username=username), status)
    stdout.write(f"private class: {title} (join code {group.join_code})")

    owner_name, title, description, code, members = PRIVATE_CLASS_B
    group_b, _ = Classroom.objects.get_or_create(
        title=title,
        owner=User.objects.get(username=owner_name),
        defaults={"description": description, "type": Classroom.Type.PRIVATE, "join_code": code},
    )
    for username, status in members.items():
        approve(group_b, User.objects.get(username=username), status)
    stdout.write(f"private class: {title} (join code {group_b.join_code})")
