"""In-memory reference rules. Inputs come from a trusted server after validation.

One instance models the whole platform. Use DB constraints and transactions in
a real service. This example does not persist data or identify human visitors.
"""
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))
CHANNELS = frozenset({"x", "linkedin", "reddit", "whatsapp"})


def local_day(at: datetime) -> date:
    if at.utcoffset() is None:
        raise ValueError("Use a timezone-aware server timestamp")
    return at.astimezone(IST).date()


def week_start(at: datetime) -> date:
    day = local_day(at)
    return day - timedelta(days=day.weekday())


@dataclass(frozen=True)
class Link:
    owner: str
    product: str
    channel: str


@dataclass(frozen=True)
class Entry:
    owner: str
    product: str
    at: datetime
    reason: str
    points: int


class Scoring:
    def __init__(self, links: dict[str, Link]):
        self.links = dict(links)
        self.entries: list[Entry] = []
        self.used: set[tuple] = set()
        self.referrals: dict[str, list[tuple[datetime, Link]]] = {}
        self.signups: dict[str, Link | None] = {}

    def _award(self, link, at, reason, points, *key):
        identity = (reason, *key)
        if identity in self.used:
            return 0
        self.used.add(identity)
        self.entries.append(Entry(link.owner, link.product, at, reason, points))
        return points

    def visit(self, code: str, product: str, visitor: str, at: datetime,
              *, eligible: bool) -> int:
        """visitor is a resolved ID. eligible is the server's verdict."""
        link = self.links.get(code)
        if (not eligible or not visitor or not link or link.product != product
                or visitor == link.owner):
            return 0
        points = self._award(link, at, "visit", 2, product, visitor, week_start(at))
        if not points:
            return 0
        self.referrals.setdefault(visitor, []).append((at, link))
        if link.channel in CHANNELS:
            points += self._award(link, at, "share", 1, link.owner,
                                  link.channel, local_day(at))
        return points

    def retire_product(self, product: str):
        """Invalidate outstanding referral claims without removing prior earnings."""
        for visitor, visits in self.referrals.items():
            self.referrals[visitor] = [(t, link) for t, link in visits
                                       if link.product != product]
        for account, link in self.signups.items():
            if link and link.product == product:
                self.signups[account] = None

    def verified_signup(self, account: str, visitor: str, at: datetime) -> int:
        """Call once the guest ID has been associated with a verified new user."""
        if account in self.signups:
            return 0
        candidates = [(t, link) for t, link in self.referrals.get(visitor, [])
                      if timedelta(0) <= at - t < timedelta(days=7)
                      and link.owner != account]
        link = min(candidates, key=lambda pair: pair[0])[1] if candidates else None
        self.signups[account] = link
        if link is None:
            return 0
        return self._award(link, at, "signup", 5, account)

    def first_publication(self, account: str, at: datetime) -> int:
        link = self.signups.get(account)
        if link is None:
            return 0
        return self._award(link, at, "publish", 10, account)

    def weekly_score(self, product: str, at: datetime) -> int:
        start = week_start(at)
        return sum(e.points for e in self.entries
                   if e.product == product and week_start(e.at) == start)

    def lifetime(self, owner: str) -> int:
        return sum(e.points for e in self.entries if e.owner == owner)
