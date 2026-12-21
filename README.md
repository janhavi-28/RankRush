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

## Tests and frontend build

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
cd frontend
npm.cmd ci
npm.cmd run build
```

The generated `frontend/out` is ignored by Git and served by FastAPI. After rebuilding, restart FastAPI. See [architecture](ARCHITECTURE.md), [product rules](PRODUCT.md), [validation and moderation](VERIFICATION.md), [test report](TESTING.md), and [roadmap](ROADMAP.md).
