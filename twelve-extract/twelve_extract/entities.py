"""
Entity resolution.

Coreference across the record: "the driver", "Mr. Johnson", "the operator" should
resolve to one canonical entity so facts about them line up. We keep this
deterministic and conservative — merging only on strong signals (shared surname,
explicit alias rules, exact normalised match). Aggressive merging would corrupt
the fact base, so when in doubt we keep entities separate.

An optional `alias_rules` mapping lets the case team assert known equivalences
("the driver" -> "Robert Johnson") that the attorney has confirmed.
"""
from __future__ import annotations

import re
from typing import Dict, List, Optional

from .schema import Entity, EntityRef, Fact


_TITLE = re.compile(r"^(mr|mrs|ms|dr|officer|sgt|det|the)\.?\s+", re.I)


def _norm(name: str) -> str:
    return _TITLE.sub("", name.strip()).lower()


def _surname(name: str) -> Optional[str]:
    parts = _norm(name).split()
    return parts[-1] if parts else None


class EntityResolver:
    def __init__(self, alias_rules: Optional[Dict[str, str]] = None):
        # alias_rules: surface-form (lower) -> canonical display name
        self.alias_rules = {k.lower(): v for k, v in (alias_rules or {}).items()}
        self._by_key: Dict[str, Entity] = {}
        self._counter = 0

    def _new_id(self, kind: str) -> str:
        self._counter += 1
        return f"{kind[:3]}-{self._counter:03d}"

    def _canonical_for(self, kind: str, mention: str) -> Entity:
        # 1) explicit attorney-confirmed alias
        rule = self.alias_rules.get(mention.strip().lower())
        key: str
        display: str
        if rule:
            display = rule
            key = f"{kind}:{_norm(rule)}"
        else:
            # 2) merge on surname for persons; on normalised form otherwise
            sk = _surname(mention) if kind == "person" else _norm(mention)
            key = f"{kind}:{sk}"
            display = mention.strip()

        ent = self._by_key.get(key)
        if ent is None:
            ent = Entity(id=self._new_id(kind), kind=kind, canonical=display, aliases=[])
            self._by_key[key] = ent
        # record the surface form as an alias
        if mention.strip() not in ent.aliases and mention.strip().lower() != ent.canonical.lower():
            ent.aliases.append(mention.strip())
        return ent

    def resolve(self, facts: List[Fact]) -> List[Entity]:
        """Attach canonical entity ids to every fact's EntityRefs in place."""
        for f in facts:
            for ref in f.entities:
                ent = self._canonical_for(ref.kind, ref.mention)
                ref.id = ent.id
        return list(self._by_key.values())

    def merge(self, keep_id: str, drop_id: str, facts: List[Fact]) -> None:
        """Attorney action: fold one entity into another and repoint facts."""
        keep = next((e for e in self._by_key.values() if e.id == keep_id), None)
        drop = next((e for e in self._by_key.values() if e.id == drop_id), None)
        if not keep or not drop:
            return
        keep.aliases = list(dict.fromkeys(keep.aliases + [drop.canonical] + drop.aliases))
        for f in facts:
            for ref in f.entities:
                if ref.id == drop_id:
                    ref.id = keep_id
        # remove dropped
        for k, v in list(self._by_key.items()):
            if v.id == drop_id:
                del self._by_key[k]
