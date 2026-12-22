"""A1 tongue twister (#123): how much of the twister came out as the right words.

The app shows the day's twister (web/src/lib/stage/twisters.ts) and you say it three times. The
take doesn't say which one it was, so it's compared with the whole list and the closest wins: no
day to get wrong around midnight. TWISTERS must match the web list (test_twister.py checks).

A word counts when the transcript has that same word in that order: "shells" for "sells" is a
slip. Names (and a few Indian words) don't count either way, because the transcript often spells
them its own way. The transcript also tends to tidy up a slurred word in a well-known line, so
this catches clear slips, not every small one.
"""

import re
from itertools import pairwise

TWISTERS = [
    "She sells seashells by the seashore, but the shells she sells are surely seashells.",
    "Vivek’s van wove west while Wendy’s wagon veered away.",
    "Farhan’s fresh French fries fell from the first-floor fridge.",
    "Pack the black backpack back in the back of the Batmobile.",
    (
        "Peter Piper picked a peck of pickled peppers. A peck of pickled peppers Peter Piper "
        "picked. If Peter Piper picked a peck of pickled peppers, where’s the peck of pickled "
        "peppers Peter Piper picked?"
    ),
    "Theo’s thirsty therapist threw thirteen thermoses through the theatre.",
    "Lara’s lorry rarely rolls along the lower lane.",
    "Chaya’s chef shouldn’t chop such short, chunky chillies.",
    "Six slippery snails slid slowly seaward, searching for shiny silver shells.",
    "Toby’s tidy teapot tipped twice, totally by accident.",
    "Grumpy Girish grew greener grass behind the great grey garage.",
    "Mumbai’s Monday monsoon made Mona’s mum miss many meetings.",
    "A proper copper coffee pot, a proper copper coffee pot, a proper copper coffee pot.",
    "Would Wasim’s washing wait while we wash the white windows?",
    "Quick clerks quote crooked clocks quite calmly.",
    "Shy Shreya shared six short speeches she should’ve shortened.",
    "Red leather, yellow leather, red leather, yellow leather. Rarely really rolling red leather.",
    "Bilal’s glossy blue globe glows below the blinds.",
    "Dev dug a deep ditch, then Dhruv ditched the digging.",
    "Five fluffy phoenixes fled from four furious falcons.",
    "Which wristwatches are Swiss wristwatches, and which Swiss wristwatches are wristwatches?",
    "Rahul’s railway relatives really relish lemon rolls.",
    "Nani never noticed nine naughty nephews nibbling nankhatai.",
    "Stubborn Stanley’s stapler stopped stapling at Stuti’s stationery store.",
    "Six sleek swans swam swiftly southwards, while seven swift swallows swept silently skywards.",
    "Bold Balbir’s builder billed a blind bulldog double.",
    "Jaya’s jolly judge juggled juicy jamuns.",
    "Think: nothing’s nothing until something thin sings.",
    (
        "Betty Botter bought some butter, but she said the butter’s bitter. If I put it in my "
        "batter, it will make my batter bitter."
    ),
    "Pallavi’s plumber placed plenty of pliers on the plastic platter.",
    "Zoya’s lazy zebra zigzags as Zara’s easy ox dozes.",
    "Kabir’s kooky cook keeps cracked cookies in khaki cupboards.",
    "Brisk brave brigadiers brandished broad bright blades, blundering boldly behind blue banners.",
    "Every evening, Vani’s violin wins over weary villagers.",
    "Sasha’s sister should stash six sheets in Shashi’s suitcase.",
    "Tanvi’s taxi took twenty-two tight turns to Tata Theatre.",
    "Three free throws thrilled thirty-three thoughtful throwers throughout Thursday.",
    "Chirag’s cheeky chicken chose chutney over cheese.",
    "Gita gave Garima a glittering green glass goblet.",
    "Clever Chris clicked, cropped and crumpled Clara’s crooked clippings.",
]


def _set(words: str) -> set[str]:
    return set(words.split())


# Left out of the count, without apostrophes ("Vivek's" is "viveks").
NAMES = _set(
    "viveks wendys farhans theos laras chayas tobys girish mumbais monas wasims shreya bilals "
    "dev dhruv rahuls nani nankhatai stanleys stutis balbirs jayas jamuns pallavis zoyas zaras "
    "kabirs vanis sashas shashis tanvis tata chirags gita garima chris claras botter"
)
# The transcript's spelling: ours.
SPELLINGS = {
    "gray": "grey", "theater": "theatre", "chilies": "chillies", "chilis": "chillies",
    "southward": "southwards", "skyward": "skywards", "thermos": "thermoses",
}  # fmt: skip
ONES = [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen",
    "nineteen",
]  # fmt: skip
TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]


def _number(token: str) -> list[str]:
    n = int(token)
    if n < 20:
        return [ONES[n]]
    if n < 100:
        return [TENS[n // 10 - 2], *([ONES[n % 10]] if n % 10 else [])]
    return [token]


def words_of(text: str) -> list[str]:
    """ "Thirty-three free throws" -> thirty three free throws; "33" -> thirty three."""
    out: list[str] = []
    for token in re.findall(r"[a-z0-9]+", re.sub(r"['\u2019]", "", text.lower())):
        out += _number(token) if token.isdigit() else [SPELLINGS.get(token, token)]
    return out


def _joined_up(heard: list[str], twister: list[str]) -> list[str]:
    """ "sea shells" -> seashells and "blueblack" -> blue black, when that's the twister's way."""
    known = set(twister)
    pairs = {a + b: [a, b] for a, b in pairwise(twister)}
    out: list[str] = []
    i = 0
    while i < len(heard):
        two = heard[i] + heard[i + 1] if i + 1 < len(heard) else ""
        if two in known and not (heard[i] in known and heard[i + 1] in known):
            out.append(two)
            i += 2
            continue
        out += pairs[heard[i]] if heard[i] not in known and heard[i] in pairs else [heard[i]]
        i += 1
    return out


def _missed(target: list[str], heard: list[str]) -> list[int]:
    """The target words with no match in the longest run of matches in order (LCS)."""
    n, m = len(target), len(heard)
    best = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            best[i][j] = (
                best[i + 1][j + 1] + 1
                if target[i] == heard[j]
                else max(best[i + 1][j], best[i][j + 1])
            )
    missed, i, j = [], 0, 0
    while i < n:
        if j < m and target[i] == heard[j]:
            i, j = i + 1, j + 1
        elif j < m and best[i][j + 1] >= best[i + 1][j]:
            j += 1
        else:
            missed.append(i)
            i += 1
    return missed


def compare(heard_text: str, times: int = 3) -> dict | None:
    """{"twister", "right", "words", "share", "missed": words slipped on, most often first}."""
    heard_all = words_of(heard_text)
    if not heard_all:
        return None
    top = None
    for twister in TWISTERS:
        once = words_of(twister)
        if not set(once) & set(heard_all) - NAMES:
            continue
        heard = [w for w in _joined_up(heard_all, once) if w not in NAMES]
        target = [w for w in once if w not in NAMES] * times
        missed = _missed(target, heard)
        right = len(target) - len(missed)
        if top is None or right / len(target) > top["share"]:
            slips = [target[i] for i in missed]
            top = {
                "twister": twister, "right": right, "words": len(target),
                "share": right / len(target), "heard": len(heard),
                "missed": sorted(dict.fromkeys(slips), key=lambda w: -slips.count(w)),
            }  # fmt: skip
    return top
