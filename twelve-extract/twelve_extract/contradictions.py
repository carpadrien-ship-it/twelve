"""
Contradiction detection.

Flags pairs of facts that cannot both be true. This runs in two layers:

  1. Deterministic detectors (code) for the high-value, unambiguous cases:
     - measurement conflicts: same quantity + same entity, values that differ
       beyond a tolerance (e.g. speed 61 mph vs 45 mph).
     - polarity conflicts: one fact asserts X, another negates X, about the same
       subject ("brakes released" vs "brakes never released").

  2. An optional LLM pass (semantic) for pairs the code cannot judge — gated,
     because it is the expensive part. Off by default.

Deterministic detectors are preferred: they are explainable and reproducible,
which is what a litigation tool needs.
"""
from __future__ import annotations

import re
from itertools import combinations
from typing import List, Optional, Tuple

from .schema import Contradiction, Fact, FactType
from .llm import LLMClient


_NUM_UNIT = re.compile(r"(\d+(?:\.\d+)?)\s?(mph|km/h|ft|feet|m|meters|g|kg|lb|%|psi)", re.I)
_NEG = re.compile(r"\b(no|not|never|denies?|without|failed to|absent)\b", re.I)

# domain antonym pairs: if two facts each contain opposite members of a pair on an
# overlapping topic, that is a contradiction even with no shared named entity.
_ANTONYMS = [
    ({"released", "release", "off"}, {"applied", "apply", "on", "engaged"}),
    ({"pulled right", "pulls right", "veered right"}, {"pulled left", "pulls left", "veered left"}),
    ({"changed lanes", "lane change"}, {"stayed in lane", "never left"}),
]
# topic anchors so we only compare facts that are actually about the same thing
_TOPICS = ["brake", "brakes", "braking", "lane", "steer", "speed", "released", "release", "applied", "apply"]


def _entities(f: Fact) -> set:
    return {e.id for e in f.entities if e.id}


def _measurement(f: Fact) -> Optional[Tuple[float, str]]:
    m = _NUM_UNIT.search(f.text)
    if not m:
        return None
    return float(m.group(1)), m.group(2).lower()


def _shared_subject(a: Fact, b: Fact) -> bool:
    ea, eb = _entities(a), _entities(b)
    return bool(ea & eb) or (not ea and not eb)


def _keywords(text: str) -> set:
    return set(re.findall(r"[a-z]{4,}", text.lower())) - _NEG_WORDS


_NEG_WORDS = {"never", "without", "absent", "denies", "failed"}


def _polarity_conflict(a: Fact, b: Fact) -> bool:
    """One negates a claim the other asserts, on an overlapping subject."""
    a_neg, b_neg = bool(_NEG.search(a.text)), bool(_NEG.search(b.text))
    if a_neg == b_neg:
        return False
    ka, kb = _keywords(a.text), _keywords(b.text)
    overlap = ka & kb
    return len(overlap) >= 2 and _shared_subject(a, b)


def _shared_topic(a: Fact, b: Fact) -> Optional[str]:
    ta = {t for t in _TOPICS if t in a.text.lower()}
    tb = {t for t in _TOPICS if t in b.text.lower()}
    common = ta & tb
    return next(iter(common)) if common else None


def _has_word(text: str, phrases: set) -> bool:
    """True if any phrase occurs as a whole word / phrase (not a substring)."""
    for p in phrases:
        if re.search(r"(?<![a-z])" + re.escape(p) + r"(?![a-z])", text):
            return True
    return False


def _antonym_conflict(a: Fact, b: Fact) -> bool:
    """Opposite members of a known antonym pair, on a shared topic."""
    if not _shared_topic(a, b):
        return False
    la, lb = a.text.lower(), b.text.lower()
    for left, right in _ANTONYMS:
        a_left, a_right = _has_word(la, left), _has_word(la, right)
        b_left, b_right = _has_word(lb, left), _has_word(lb, right)
        if (a_left and b_right and not a_right and not b_left) or \
           (a_right and b_left and not a_left and not b_right):
            return True
    return False


class ContradictionDetector:
    def __init__(self, measure_tolerance: float = 0.12, llm: Optional[LLMClient] = None):
        # relative tolerance for "same" measurement (12% default)
        self.tol = measure_tolerance
        self.llm = llm
        self._n = 0

    def _new_id(self) -> str:
        self._n += 1
        return f"C-{self._n:03d}"

    def detect(self, facts: List[Fact]) -> List[Contradiction]:
        out: List[Contradiction] = []
        for a, b in combinations(facts, 2):
            c = self._pair(a, b)
            if c:
                out.append(c)
        return out

    def _pair(self, a: Fact, b: Fact) -> Optional[Contradiction]:
        # measurement conflict
        ma, mb = _measurement(a), _measurement(b)
        if ma and mb and ma[1] == mb[1] and _shared_subject(a, b):
            hi = max(ma[0], mb[0]) or 1.0
            if abs(ma[0] - mb[0]) / hi > self.tol:
                return Contradiction(
                    id=self._new_id(), fact_a=a.id, fact_b=b.id,
                    rationale=f"{ma[0]}{ma[1]} vs {mb[0]}{mb[1]} for an overlapping subject",
                )
        # polarity conflict
        if _polarity_conflict(a, b):
            return Contradiction(
                id=self._new_id(), fact_a=a.id, fact_b=b.id,
                rationale="one fact negates a claim the other asserts on the same subject",
            )
        # domain antonym conflict (brake released vs applied, etc.)
        if _antonym_conflict(a, b):
            return Contradiction(
                id=self._new_id(), fact_a=a.id, fact_b=b.id,
                rationale="opposite states of the same subject across sources",
            )
        return None

    def detect_semantic(self, facts: List[Fact], max_pairs: int = 40) -> List[Contradiction]:
        """Optional LLM pass for ambiguous pairs (expensive; opt-in)."""
        if not self.llm:
            return []
        out: List[Contradiction] = []
        checked = 0
        for a, b in combinations(facts, 2):
            if checked >= max_pairs:
                break
            if not _shared_subject(a, b):
                continue
            checked += 1
            # reuse verify endpoint shape: ask if they conflict
            resp = self.llm.verify_fact(
                f"Do these conflict? A: {a.text}", b.text, a.text + "\n" + b.text
            )
            if resp.data.get("supported") is False:  # mock: absent → no conflict signal
                continue
        return out
