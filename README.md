# RankRush

RankRush is a local product leaderboard where referral activity earns points. The core flow is **List instantly → Share your link → Earn points → Climb the leaderboard → Unlock rewards**. It uses FastAPI, a static Next.js export, and SQLite. No Docker, Supabase, payments, or bidding are required.

## Run locally on Windows

From `D:\Projects\RankRush`, run `start-windows.cmd`, then open http://127.0.0.1:8000/. The script creates `.venv` and installs Python dependencies on first use. The frontend export is bundled after a build. Keep the server terminal open. Local sign-in prints a one-time six-digit code in that terminal; no email is sent. Use test data only.

For a manual start:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

## Try the journey

1. Sign in and choose **List product**. Enter a public HTTPS URL. RankRush fetches available title, description, logo, and social image. Edit the result, choose category and pricing, and provide any missing details manually. The website must be reachable when published.
2. Select **Publish Product**. The listing appears on the weekly board immediately. Open **Dashboard** to see rank, points, opens, unique visitors, website clicks, and five links.
3. Select **Share & Climb** to copy a link or open a platform share page. A fresh qualifying X visitor earns 2 visit points and, once per platform per day, 1 share point. A referred signup adds 5; that account's first published product adds 10.
4. At 50 available points, **Rewards** unlocks the channel breakdown for 48 hours. Spending does not reduce lifetime earnings or weekly rank.
5. Signed-in visitors can report a suspicious product. An admin sees only reported listings and can dismiss the report or hide the listing.

Existing listings in `under_review` are published once on startup, with their data preserved and links created. A copy of the original SQLite database should be taken before upgrading. This project's pre-migration backup is in `runtime/` and ignored by Git.

## Free vs Paid Premium

RankRush is a referral-ranked product discovery platform. Leaderboard positions are earned strictly through verified referrals and engagement — **you cannot pay to buy a higher rank**.

| Feature | Free | Paid Premium (\$29/month) |
| --- | --- | --- |
| **Active product listings** | Up to 2 published | Unlimited |
| **Leaderboard ranking** | Referral-only (Today / Weekly / All-time) | Referral-only (Today / Weekly / All-time) |
| **Short referral links (`/r/<code>`)** | Included | Included |
| **Earn & redeem points** | Included | Included |
| **Product ownership verification** | Auto (work email domain) or meta-tag | Auto (work email domain) or meta-tag |
| **Homepage left & right sponsor rails** | Not included | Included (limited to 10 spots total) |
| **RankRush watermark on social previews** | Visible | Removed by default |
| **Custom social preview (colors, title, tagline)** | Limited | Full 10-color background & accent palette |
| **Advanced analytics** | Redeem 50 pts for 48 hours | Always included |
| **Partner 2-day Pro passes (founder submission)** | Eligible if verified Paid/Freemium product | Eligible if verified Paid/Freemium product |
| **Waitlist protection** | N/A | When all 10 spots are filled, new upgrades pause |

### Free Plan

- **List up to 2 active products** instantly after automated URL, spam, and duplicate checks.
- **Compete fairly on the leaderboard** (Today, Weekly resetting Monday 00:00 IST, and All-time).
- **Track referrals** with short `/r/<code>` links across X, LinkedIn, Reddit, WhatsApp, and generic channels.
- **Unlock growth tools using points** (spending points never lowers your leaderboard rank).
- **Earn 48h of Advanced Analytics free (barter):** Founders of verified `Paid` or `Freemium` products can submit 5–50 single-use trial codes from the Dashboard. Once approved by an Admin, the founder receives 48 hours of Advanced Analytics free.

### Paid Premium (\$29/month)

- **Unlimited product listings:** Publish as many products as you own.
- **Homepage sponsor rails (capped at 10 active spots):** Appears in the fixed left/right sponsor rails on desktop (`rel="sponsored noopener"`).
- **Watermark-free social previews:** Removes the RankRush watermark from shared Open Graph / X / LinkedIn preview images by default.
- **Full social preview customization:** 10-color background and accent palettes, plus custom preview title and tagline overrides.
- **Always-on Advanced Analytics:** Real-time 24-hour (hourly IST) and 7-day (daily IST) sparklines, unique visitors, link clicks, outbound website clicks, and traffic source breakdown without spending points.
- **Billing:** Monthly subscription powered by Razorpay (default \$29/month, configurable via `PREMIUM_PRICE_USD`).

### Points & Rewards Summary

| Action / Reward | Cost | Duration / Limit |
| --- | --- | --- |
| Advanced analytics | 50 pts | 48 hours (Free for Paid Premium) |
| Card customization | 100 pts | 3 days (72 hours) |
| Featured placement | 250 pts | 2 days (48 hours) |
| Partner 2-day Pro pass | 250 pts | 1 single-use code per product per user |
| Founder pass batch barter | 5–50 unique codes | Grants founder 48h Advanced Analytics free on Admin approval |

### Verification & Fairness Rules

- **Blocked major domains:** Major public sites (e.g., `google.com`) cannot be listed.
- **Duplicate protection:** Each normalized website URL can only be listed once.
- **Ownership verification:** Products auto-verify with a matching work email domain, or verify manually via the `rankrush-verify` HTML `<meta>` tag.
- **No pay-to-rank:** Upgrading to Paid Premium or redeeming points never changes your referral-earned leaderboard rank.

## Tests and frontend build

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
cd frontend
npm.cmd ci
npm.cmd run build
```

The generated `frontend/out` is ignored by Git and served by FastAPI. After rebuilding, restart FastAPI. See [architecture](ARCHITECTURE.md), [product rules](PRODUCT.md), [validation and moderation](VERIFICATION.md), [test report](TESTING.md), and [roadmap](ROADMAP.md).
