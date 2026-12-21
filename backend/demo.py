"""Run python -m backend.demo from the repository root."""
from datetime import datetime, timedelta
from .scoring import IST
from .verification import Directory


def main():
    directory = Directory({"reviewer"})
    now = datetime(2026, 12, 21, 10, tzinfo=IST)
    directory.draft("draftly", "rahul")
    print("Product Authenticity Verification:", directory.submit("draftly", 1, "rahul").value)
    directory.decide("draftly", 1, "reviewer", approve=True,
                     reason="Demo matches listing", at=now)
    print("Listing:", directory.listings["draftly"].status.value)
    print("Example link /p/draftly?ref=" + directory.link_for("draftly", "x"))
    for label, channel, guest in [
        ("First X visitor", "x", "guest1"),
        ("Refresh", "x", "guest1"),
        ("First new LinkedIn visitor", "linkedin", "guest2"),
    ]:
        code = directory.link_for("draftly", channel)
        award = directory.visit(code, "draftly", guest, now, eligible=True)
        print(f"{label}: +{award}")
    scores = directory.scores
    print("Verified signup: +", scores.verified_signup("priya", "guest1", now), sep="")
    directory.draft("sketch", "priya")
    directory.submit("sketch", 1, "priya")
    print("Total before approval:", scores.lifetime("rahul"))
    bonus = directory.decide("sketch", 1, "reviewer", approve=True,
                             reason="Demo matches listing", at=now)
    print(f"First approved publication: +{bonus}")
    print("Product score this week:", scores.weekly_score("draftly", now))
    print("Product score next week:", scores.weekly_score("draftly", now + timedelta(days=7)))
    print("Builder lifetime points:", scores.lifetime("rahul"))


if __name__ == "__main__":
    main()
