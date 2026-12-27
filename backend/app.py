"""RankRush pilot. Serve the static Next.js export and API from a single origin."""

import hashlib
import hmac
import html
import json
import os
import re
import secrets
import threading
import time
from contextlib import asynccontextmanager
from datetime import datetime, time as dtime
from urllib.parse import urlparse

import httpx
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, ConfigDict, Field, HttpUrl

from .storage import ROOT, transaction
from .scoring import CHANNELS, IST, local_day, week_start
from .metadata import FetchError, fetch, inspect, normalize_url

ORIGIN = os.getenv("APP_ORIGIN", "http://127.0.0.1:8000").rstrip("/")
SUPA = os.getenv("SUPABASE_URL", "").rstrip("/")
PUBLIC = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
if bool(SUPA) != bool(PUBLIC) or PUBLIC and not PUBLIC.startswith("sb_publishable_"):
    raise RuntimeError("Set the Supabase URL and an sb_publishable_ key together")
if SUPA and not SUPA.startswith("https://"):
    raise RuntimeError("Use HTTPS for Supabase")
if not SUPA and urlparse(ORIGIN).hostname not in {"localhost", "127.0.0.1"}:
    raise RuntimeError("Local terminal login is for localhost only")
OUT = ROOT / "frontend" / "out"


@asynccontextmanager
async def lifespan(_):
    with transaction(init=True) as db:
        migrate_pending(db)
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)


def now():
    return int(time.time())


def week():
    return week_start(datetime.fromtimestamp(now(), IST)).isoformat()


def today_start_ts():
    today = local_day(datetime.fromtimestamp(now(), IST))
    return int(datetime.combine(today, dtime.min, tzinfo=IST).timestamp())


def today_label():
    return local_day(datetime.fromtimestamp(now(), IST)).isoformat()


def domain_of(url):
    host = (urlparse(url or "").hostname or "").lower()
    return host.removeprefix("www.")


def assign_ranks(rows, score_key, rank_key, next_key, top_key):
    ordered = sorted(
        rows,
        key=lambda r: (-int(r[score_key] or 0), -(int(r.get("published") or 0)), r["id"]),
    )
    for i, row in enumerate(ordered):
        pts = int(row[score_key] or 0)
        row[rank_key] = (
            ordered[i - 1][rank_key]
            if i and int(ordered[i - 1][score_key] or 0) == pts
            else i + 1
        )
        higher = min(
            (int(other[score_key] or 0) for other in ordered if int(other[score_key] or 0) > pts),
            default=None,
        )
        row[next_key] = higher - pts + 1 if higher is not None else 0
        top_score = int(ordered[0][score_key] or 0)
        row[top_key] = top_score - pts + 1 if row[rank_key] > 1 else 0
    return ordered


BOT_RE = re.compile(
    r"bot\b|spider|crawler|preview|whatsapp|facebookexternalhit|curl|wget|"
    r"python-requests|httpx|aiohttp|scrapy|phantom|slimer|selenium|puppeteer|"
    r"lighthouse|pingdom|uptimerobot|slurp|mediapartners|bytespider|semrush|"
    r"ahrefs|mj12bot|dotbot|duckduckbot|yandex|baiduspider|bingpreview|"
    r"slackbot|discordbot|telegrambot|twitterbot|linkedinbot|embedly|"
    r"quora link preview|outbrain|pinterest|googleother|applebot|petalbot|"
    r"node-fetch|axios|go-http-client|okhttp|java/",
    re.I,
)

# Sliding-window rate limiters for automated spam & burst protection.
rate_lock = threading.Lock()
visit_buckets: dict[str, list[int]] = {}
publish_buckets: dict[str, list[int]] = {}


def allow_rate(buckets, key, limit, window_sec):
    ts = now()
    cutoff = ts - window_sec
    with rate_lock:
        recent = [t for t in buckets.get(key, ()) if t > cutoff]
        if len(recent) >= limit:
            buckets[key] = recent
            return False
        recent.append(ts)
        buckets[key] = recent
        if len(buckets) > 4000:
            stale = [k for k, vals in buckets.items() if not vals or vals[-1] <= cutoff]
            for k in stale:
                buckets.pop(k, None)
        return True


def client_ip(req: Request):
    forwarded = req.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    return req.client.host if req.client else "unknown"


def is_bot_request(req: Request):
    ua = (req.headers.get("user-agent") or "").strip()
    if len(ua) < 8:
        return True
    return bool(BOT_RE.search(ua))


def check_spam_content(name: str, tagline: str, description: str):
    combined = " ".join((name, tagline, description))
    if re.search(r"(.)\1{14,}", combined):
        raise HTTPException(400, "Please remove excessive repeated characters.")
    url_count = len(re.findall(r"https?://", description, re.I))
    if url_count > 4:
        raise HTTPException(400, "Keep descriptions focused; include at most 4 links.")
    words = re.findall(r"[a-z0-9]+", description.lower())
    if len(words) >= 14:
        top = max(words.count(w) for w in set(words))
        if top / len(words) > 0.6:
            raise HTTPException(400, "Description looks repetitive. Describe what your product does.")


FREE_LISTING_LIMIT = 2
COST_ANALYTICS = 50
COST_CUSTOMIZE = 100
COST_FEATURED = 250
TTL_ANALYTICS = 172800  # 48h
TTL_CUSTOMIZE = 259200  # 72h
TTL_FEATURED = 172800   # 48h
HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
DOMAIN_RE = re.compile(r"^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")


def detect_platform(raw_referrer: str) -> str:
    if not raw_referrer:
        return ""
    host = (urlparse(raw_referrer).hostname or "").lower().removeprefix("www.")
    if not host:
        return ""
    if host in {"x.com", "twitter.com", "t.co", "mobile.twitter.com"} or host.endswith(".twitter.com"):
        return "x"
    if host in {"linkedin.com", "lnkd.in"} or host.endswith(".linkedin.com"):
        return "linkedin"
    if host in {"reddit.com", "redd.it", "old.reddit.com", "np.reddit.com"} or host.endswith(".reddit.com"):
        return "reddit"
    if host in {"whatsapp.com", "wa.me", "web.whatsapp.com", "api.whatsapp.com"} or host.endswith(".whatsapp.com"):
        return "whatsapp"
    if host in {"facebook.com", "fb.com", "m.facebook.com", "l.facebook.com", "lm.facebook.com"}:
        return "facebook"
    if host in {"youtube.com", "youtu.be", "m.youtube.com"}:
        return "youtube"
    if "google." in host:
        return "google"
    return ""


def get_geo(req: Request):
    country = (
        req.headers.get("cf-ipcountry")
        or req.headers.get("x-vercel-ip-country")
        or req.headers.get("x-country-code")
        or ""
    ).strip().upper()[:2]
    if country == "XX":
        country = ""
    city = (
        req.headers.get("cf-ipcity")
        or req.headers.get("x-vercel-ip-city")
        or ""
    ).strip()[:64]
    return country, city


def record_geo(db, activity_id: str, req: Request):
    country, city = get_geo(req)
    if country:
        db.query(
            "INSERT INTO activity_geo(activity_id,country,city) VALUES(?,?,?) ON CONFLICT DO NOTHING",
            activity_id,
            country,
            city,
        )


BLOCKED_DOMAINS = {
    "google.com", "youtube.com", "youtu.be", "facebook.com", "instagram.com",
    "x.com", "twitter.com", "amazon.com", "amazon.in", "apple.com",
    "microsoft.com", "github.com", "linkedin.com", "reddit.com",
    "wikipedia.org", "netflix.com", "openai.com", "meta.com", "tiktok.com",
    "whatsapp.com", "gmail.com", "yahoo.com",
}
FREE_EMAIL_DOMAINS = {
    "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com",
    "yahoo.com", "icloud.com", "me.com", "proton.me", "protonmail.com",
    "zoho.com", "aol.com", "mail.com",
}


def root_domain(url_or_host: str) -> str:
    host = (urlparse(url_or_host).hostname if "://" in url_or_host else url_or_host) or ""
    return host.lower().strip(".").removeprefix("www.")


def is_blocked_domain(url: str) -> bool:
    host = root_domain(url)
    return any(host == d or host.endswith("." + d) for d in BLOCKED_DOMAINS)


def email_matches_domain(email: str, url: str) -> bool:
    if "@" not in (email or ""):
        return False
    mail_dom = email.split("@", 1)[1].strip().lower()
    if mail_dom in FREE_EMAIL_DOMAINS:
        return False
    site_dom = root_domain(url)
    return bool(site_dom and (site_dom == mail_dom or site_dom.endswith("." + mail_dom)))


def ensure_verification(db, pid: str, owner_email: str, url: str):
    existing = db.one("SELECT product,token,method,verified FROM product_verifications WHERE product=?", pid)
    if existing and existing["verified"]:
        return existing
    if email_matches_domain(owner_email, url):
        tok = existing["token"] if existing else ("rr-" + secrets.token_hex(8))
        db.query(
            """INSERT INTO product_verifications(product,token,method,verified,updated) VALUES(?,?,'email_domain',1,?)
            ON CONFLICT(product) DO UPDATE SET method='email_domain',verified=1,updated=excluded.updated""",
            pid, tok, now(),
        )
        return {"product": pid, "token": tok, "method": "email_domain", "verified": 1}
    if not existing:
        tok = "rr-" + secrets.token_hex(8)
        db.query(
            "INSERT INTO product_verifications(product,token,method,verified,updated) VALUES(?,?,'',0,?)",
            pid, tok, now(),
        )
        return {"product": pid, "token": tok, "method": "", "verified": 0}
    return existing


def free_premium_emails():
    raw = os.getenv("FREE_PREMIUM_EMAILS", "janhavikolekar33@gmail.com")
    return {e.strip().lower() for e in raw.split(",") if e.strip()}


def get_plan(db, uid: str):
    if not uid:
        return {"plan": "free", "expires": 0, "is_premium": False}
    comp = free_premium_emails()
    if comp:
        person = db.one("SELECT email FROM people WHERE id=?", uid)
        if person and (person["email"] or "").strip().lower() in comp:
            return {
                "plan": "premium",
                "expires": now() + 10 * 365 * 86400,
                "is_premium": True,
            }
    row = db.one("SELECT plan,expires FROM subscriptions WHERE person=?", uid)
    active = bool(row and row["plan"] == "premium" and int(row["expires"]) > now())
    return {
        "plan": "premium" if active else "free",
        "expires": int(row["expires"]) if active else 0,
        "is_premium": active,
    }


def analytics_status(db, uid: str):
    plan = get_plan(db, uid)
    if plan["is_premium"]:
        return {"active": True, "until": plan["expires"], "via_premium": True}
    until_row = db.one("SELECT expires FROM unlocks WHERE person=?", uid)
    until = int(until_row["expires"]) if until_row else 0
    return {"active": until > now(), "until": until, "via_premium": False}


PREMIUM_PRICE_USD = int(os.getenv("PREMIUM_PRICE_USD", "29") or "29")
PREMIUM_SPOT_LIMIT = 10


def razorpay_creds():
    return (
        os.getenv("RAZORPAY_KEY_ID", "").strip(),
        os.getenv("RAZORPAY_KEY_SECRET", "").strip(),
    )


def payment_configured():
    kid, ksec = razorpay_creds()
    return bool(kid and ksec)


def safe_https_url(val: str) -> str:
    val = (val or "").strip()
    if not val:
        return ""
    parsed = urlparse(val)
    if parsed.scheme != "https" or not parsed.hostname or "." not in parsed.hostname:
        raise HTTPException(400, "Use a valid HTTPS URL for media links.")
    return val[:500]


def validate_style_payload(data: dict):
    bg_color = (data.get("bg_color") or "").strip()
    bg_end = (data.get("bg_end") or "").strip()
    if bg_color and not HEX_RE.fullmatch(bg_color):
        raise HTTPException(400, "Use a valid hex color like #fff7ed.")
    if bg_end and not HEX_RE.fullmatch(bg_end):
        raise HTTPException(400, "Use a valid hex color for the gradient end.")
    cta_label = (data.get("cta_label") or "").strip()[:28]
    offer_code = (data.get("offer_code") or "").strip()[:24]
    offer_text = (data.get("offer_text") or "").strip()[:60]
    banner_url = safe_https_url(data.get("banner_url") or "")
    demo_url = safe_https_url(data.get("demo_url") or "")
    raw_shots = data.get("extra_shots") or []
    if not isinstance(raw_shots, list) or len(raw_shots) > 3:
        raise HTTPException(400, "Add up to 3 extra screenshots.")
    extra_shots = [safe_https_url(str(s)) for s in raw_shots if str(s).strip()]
    return {
        "bg_color": bg_color,
        "bg_end": bg_end,
        "glow_border": bool(data.get("glow_border")),
        "cta_label": cta_label,
        "offer_code": offer_code,
        "offer_text": offer_text,
        "banner_url": banner_url,
        "demo_url": demo_url,
        "extra_shots": extra_shots,
        "badge": True,
    }


def record_rank_snapshots(db, rows, day_str: str):
    for row in rows:
        db.query(
            """INSERT INTO rank_history(product,day,rank,points) VALUES(?,?,?,?)
            ON CONFLICT(product,day) DO UPDATE SET rank=excluded.rank,points=excluded.points""",
            row["id"],
            day_str,
            int(row["rank"]),
            int(row["points_week"]),
        )


def token():
    return secrets.token_urlsafe(22)


def slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")
    return slug[:40] or "product"


def unique_slug(db, name: str) -> str:
    base = slugify(name)
    candidate = base
    n = 2
    while db.one("SELECT 1 FROM listings WHERE id=?", candidate):
        candidate = f"{base[:34]}-{n}"
        n += 1
    return candidate


def short_code(db) -> str:
    alphabet = "abcdefghjkmnpqrstuvwxyz23456789"
    for _ in range(20):
        code = "".join(secrets.choice(alphabet) for _ in range(8))
        if not db.one("SELECT 1 FROM links WHERE code=?", code):
            return code
    return secrets.token_urlsafe(8)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def require(value, detail, status=400):
    if not value:
        raise HTTPException(status, detail)


@app.middleware("http")
async def local_boundary(req: Request, call_next):
    host = (req.headers.get("host") or "").split(":")[0].lower()
    primary_host = (urlparse(ORIGIN).hostname or "").lower()
    if host != primary_host:
        allowed = False
        if req.method in ("GET", "HEAD") and host:
            with transaction(False) as db:
                allowed = bool(
                    db.one(
                        "SELECT 1 FROM custom_domains WHERE domain=? AND verified=1",
                        host,
                    )
                )
        if not allowed:
            return Response("Invalid host header", status_code=400)
    is_webhook = req.url.path == "/api/billing/razorpay/webhook"
    if req.method not in ("GET", "HEAD") and not is_webhook and (
        req.headers.get("origin") != ORIGIN or req.headers.get("x-rankrush") != "1"
    ):
        return Response(status_code=403)
    if int(req.headers.get("content-length", "0")) > 3000000:
        return Response(status_code=413)
    resp = await call_next(req)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "no-referrer"
    if not req.url.path.startswith(("/_next/", "/preview/")):
        resp.headers["Cache-Control"] = "no-store"
    return resp


def cookie(resp, name, value, ttl):
    resp.set_cookie(
        name,
        value,
        httponly=True,
        samesite="lax",
        secure=ORIGIN.startswith("https:"),
        max_age=ttl,
    )


def user(db, req, mandatory=True):
    u = db.one(
        """SELECT p.* FROM sessions s JOIN people p ON p.id=s.person
                  WHERE s.token=? AND s.expires>?""",
        digest(req.cookies.get("sid", "")),
        now(),
    )
    if mandatory:
        require(u, "Please sign in.", 401)
    return u


def device(db, req):
    key = req.cookies.get("vid", "")
    require(
        db.one("SELECT id FROM devices WHERE id=?", key),
        "Refresh the page and allow cookies.",
    )
    return key


def award(db, pid, kind, n, identity):
    rec = db.one("SELECT owner FROM listings WHERE id=? AND status='published'", pid)
    if not rec:
        return 0
    result = db.query(
        "INSERT INTO ledger VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING",
        kind + ":" + identity,
        rec["owner"],
        pid,
        n,
        kind,
        week(),
        now(),
    )
    return n if result.rowcount else 0


def links_for(db, pid):
    for channel in sorted(CHANNELS | {"generic"}):
        db.query(
            "INSERT INTO links VALUES(?,?,?) ON CONFLICT DO NOTHING",
            short_code(db), pid, channel,
        )


def migrate_pending(db):
    """Publish legacy pending listings without changing their assets or ledger."""
    pending = db.all("SELECT id,owner FROM listings WHERE status='under_review'")
    for item in pending:
        db.query("UPDATE listings SET status='published',reason='',published=? WHERE id=?", now(), item["id"])
        links_for(db, item["id"])
        owner = db.one("SELECT referred_by FROM people WHERE id=?", item["owner"])
        if owner and owner["referred_by"]:
            award(db, owner["referred_by"], "publish", 10, item["owner"])


class Data(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Login(Data):
    email: str = Field(default="", max_length=254)
    code: str = Field(default="", max_length=10)
    access: str = Field(default="", max_length=9000)
    name: str = Field(default="", max_length=45)
    role: str = Field(default="Enthusiast", max_length=35)


# Local development only. Terminal codes simulate delivery, never verify a real inbox.
codes = {}
guard = threading.Lock()


@app.post("/api/code")
def send_code(data: Login, req: Request):
    require(not SUPA, "Use Supabase sign-in", 403)
    mail = data.email.lower()
    require(
        re.fullmatch(r"[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}", mail),
        "Enter a valid email.",
    )
    with guard:
        code = f"{secrets.randbelow(1000000):06}"
        codes[mail] = (code, now() + 600, 5)
        print(f"\nLocal RankRush login for {mail}: {code}\n", flush=True)
    return {"sent": True}


@app.post("/api/login")
def login(data: Login, req: Request, resp: Response):
    if SUPA:
        require(data.access, "Sign in first.", 401)
        try:
            result = httpx.get(
                SUPA + "/auth/v1/user",
                headers={"apikey": PUBLIC, "Authorization": "Bearer " + data.access},
                timeout=8,
            )
        except httpx.HTTPError:
            raise HTTPException(503, "Unable to reach Supabase.")
        require(result.status_code == 200, "Sign in again.", 401)
        verified = result.json()
        require(
            verified.get("email_confirmed_at") and verified.get("email"),
            "Confirm your email.",
            403,
        )
        uid, mail = "sb-" + verified["id"], verified["email"].lower()
        # Ignore client-supplied roles and any admin flag in OAuth metadata.
        name = (verified.get("user_metadata") or {}).get("full_name", "")
        name = name if isinstance(name, str) else ""
    else:
        mail = data.email.lower()
        with guard:
            code, expiry, attempts = codes.get(mail, ("", 0, 0))
            require(attempts and expiry > now(), "Request a new code.", 401)
            codes[mail] = (code, expiry, attempts - 1)
            require(data.code == code, "Incorrect code.", 401)
            del codes[mail]
        uid, name = "local-" + digest(mail), ""
    with transaction() as db:
        browser = device(db, req)
        require(
            not db.one("SELECT id FROM people WHERE email=? AND id<>?", mail, uid),
            "Use a separate database when switching login providers.",
            409,
        )
        if not db.one("SELECT id FROM people WHERE id=?", uid):
            first = db.one(
                """SELECT a.product FROM activity a JOIN listings l ON l.id=a.product
                    WHERE device=? AND a.person IS NULL AND kind='visit' AND ts>?
                    AND l.owner<>? AND l.status='published'
                    AND NOT EXISTS (SELECT 1 FROM bindings WHERE device=?)
                    ORDER BY ts ASC LIMIT 1""",
                browser,
                now() - 604800,
                uid,
                browser,
            )
            db.query(
                "INSERT INTO people VALUES(?,?,?,?,0,?,?)",
                uid,
                mail,
                (data.name or name or "Builder")[:45],
                data.role,
                first["product"] if first else None,
                now(),
            )
            if first:
                award(db, first["product"], "signup", 5, uid)
        db.query(
            "INSERT INTO bindings VALUES(?,?) ON CONFLICT DO NOTHING", browser, uid
        )
        sid = token()
        db.query(
            "DELETE FROM sessions WHERE expires<=? OR token=?",
            now(),
            digest(req.cookies.get("sid", "")),
        )
        db.query("INSERT INTO sessions VALUES(?,?,?)", digest(sid), uid, now() + 604800)
        cookie(resp, "sid", sid, 604800)
    return {"ok": True}


@app.post("/api/logout")
def logout(req: Request, resp: Response):
    with transaction() as db:
        db.query(
            "DELETE FROM sessions WHERE token=?", digest(req.cookies.get("sid", ""))
        )
    resp.delete_cookie("sid")
    return {"ok": True}


def balances(db, uid):
    return db.one(
        """SELECT COALESCE(SUM(amount),0) AS balance,
        COALESCE(SUM(CASE WHEN amount>0 THEN amount ELSE 0 END),0) AS lifetime
        FROM ledger WHERE person=?""",
        uid,
    )


@app.get("/api/state")
def state(req: Request, resp: Response):
    with transaction() as db:
        ts_now = now()
        wk = week()
        day_ts = today_start_ts()
        day_str = today_label()
        browser = req.cookies.get("vid", "")
        if not db.one("SELECT id FROM devices WHERE id=?", browser):
            browser = token()
            db.query("INSERT INTO devices VALUES(?,?)", browser, ts_now)
            cookie(resp, "vid", browser, 90 * 86400)
        db.query(
            """INSERT INTO heartbeats(device,last_seen) VALUES(?,?)
            ON CONFLICT(device) DO UPDATE SET last_seen=excluded.last_seen""",
            browser,
            ts_now,
        )
        u = user(db, req, False)
        rows = db.all(
            """SELECT l.id,l.owner,l.name,l.url,l.tagline,l.description,l.category,l.pricing,l.logo,l.published,
            (SELECT COALESCE(SUM(amount),0) FROM ledger WHERE product=l.id AND week=? AND amount>0) AS points,
            (SELECT COALESCE(SUM(amount),0) FROM ledger WHERE product=l.id AND amount>0) AS points_all,
            (SELECT COALESCE(SUM(amount),0) FROM ledger WHERE product=l.id AND ts>=? AND amount>0) AS points_today,
            (SELECT COUNT(*) FROM activity WHERE product=l.id AND kind='visit') AS visitors,
            (SELECT COUNT(*) FROM activity WHERE product=l.id AND kind='visit' AND week=?) AS visitors_week,
            (SELECT COUNT(*) FROM activity WHERE product=l.id AND kind='visit' AND ts>=?) AS visitors_today,
            (SELECT COUNT(*) FROM activity WHERE product=l.id AND kind='open') AS opens,
            (SELECT COUNT(*) FROM activity WHERE product=l.id AND kind='out') AS clicks,
            (SELECT AVG(rating) FROM reviews WHERE product=l.id) AS stars,
            (SELECT COUNT(*) FROM reviews WHERE product=l.id) AS votes
            FROM listings l WHERE status='published'""",
            wk,
            day_ts,
            wk,
            day_ts,
        )
        style_map = {
            r["product"]: (json.loads(r["style_json"]), int(r["expires"]))
            for r in db.all("SELECT product,style_json,expires FROM card_styles WHERE expires>?", ts_now)
        }
        featured_map = {
            r["product"]: int(r["expires"])
            for r in db.all("SELECT product,expires FROM featured WHERE expires>?", ts_now)
        }
        premium_owners = {
            r["person"]
            for r in db.all("SELECT person FROM subscriptions WHERE plan='premium' AND expires>?", ts_now)
        }
        comp_emails = free_premium_emails()
        if comp_emails:
            for r in db.all("SELECT id,email FROM people"):
                if (r["email"] or "").strip().lower() in comp_emails:
                    premium_owners.add(r["id"])
        domain_map = {
            r["product"]: r
            for r in db.all("SELECT product,domain,verified FROM custom_domains")
        }
        preview_map = {
            r["product"]: r
            for r in db.all("SELECT product,bg,accent,show_watermark,updated FROM preview_settings")
        }
        ver_map = {
            r["product"]: r
            for r in db.all("SELECT product,token,method,verified FROM product_verifications")
        }
        for row in rows:
            pid = row["id"]
            owner_id = row["owner"]
            is_owner_prem = owner_id in premium_owners
            row["is_verified"] = bool((ver_map.get(pid) or {}).get("verified"))
            row["points_week"] = int(row["points"] or 0)
            row["points_all"] = int(row["points_all"] or 0)
            row["points_today"] = int(row["points_today"] or 0)
            row["points"] = row["points_week"]
            row["visitors"] = int(row["visitors"] or 0)
            row["visitors_week"] = int(row["visitors_week"] or 0)
            row["visitors_today"] = int(row["visitors_today"] or 0)
            row["opens"] = int(row["opens"] or 0)
            row["clicks"] = int(row["clicks"] or 0)
            row["domain"] = domain_of(row["url"])
            row["is_owner"] = bool(u and owner_id == u["id"])
            style_entry = style_map.get(pid)
            row["card_style"] = style_entry[0] if style_entry else None
            row["is_featured"] = pid in featured_map
            row["owner_premium"] = is_owner_prem
            dom = domain_map.get(pid)
            row["custom_domain"] = dom["domain"] if (is_owner_prem and dom and dom["verified"]) else ""
            ps = preview_map.get(pid)
            row["show_watermark"] = False if (is_owner_prem and ps and not ps["show_watermark"]) else True
            row.pop("owner", None)
        assign_ranks(rows, "points_all", "rank_all", "next_points_all", "top_points_all")
        assign_ranks(rows, "points_today", "rank_today", "next_points_today", "top_points_today")
        rows = assign_ranks(rows, "points_week", "rank", "next_points", "top_points")
        for row in rows:
            row["rank_week"] = row["rank"]
            row["next_points_week"] = row["next_points"]
            row["top_points_week"] = row["top_points"]
        if rows:
            record_rank_snapshots(db, rows, day_str)
        featured_rows = [r for r in rows if r["is_featured"]]
        premium_spots = [
            {
                "id": r["id"],
                "name": r["name"],
                "tagline": r["tagline"],
                "logo": r["logo"],
                "domain": r["custom_domain"] or r["domain"],
                "category": r["category"],
                "pricing": r["pricing"],
            }
            for r in rows
            if r["owner_premium"]
        ][:PREMIUM_SPOT_LIMIT]
        online_row = db.one("SELECT COUNT(*) AS n FROM heartbeats WHERE last_seen>=?", ts_now - 900)
        vis_today_row = db.one(
            "SELECT COUNT(DISTINCT device) AS n FROM activity WHERE ts>=? AND kind IN ('open','visit')",
            day_ts,
        )
        vis_total_row = db.one("SELECT COUNT(*) AS n FROM activity WHERE kind='visit'")
        pts_today_row = db.one(
            "SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE ts>=? AND amount>0",
            day_ts,
        )
        pts_total_row = db.one(
            "SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE amount>0"
        )
        live_stats = {
            "online_now": max(1, int(online_row["n"] if online_row else 1)),
            "visitors_today": int(vis_today_row["n"] if vis_today_row else 0),
            "visitors_total": int(vis_total_row["n"] if vis_total_row else 0),
            "points_today": int(pts_today_row["n"] if pts_today_row else 0),
            "points_total": int(pts_total_row["n"] if pts_total_row else 0),
            "products_count": len(rows),
        }
        claim_top = {
            "all": (max((r["points_all"] for r in rows), default=0) + 1) if rows else 1,
            "weekly": (max((r["points_week"] for r in rows), default=0) + 1) if rows else 1,
            "today": (max((r["points_today"] for r in rows), default=0) + 1) if rows else 1,
        }
        recent_events = db.all(
            """SELECT g.product AS product_id, l.name AS product_name, g.kind, g.amount, g.ts
            FROM ledger g JOIN listings l ON l.id=g.product
            WHERE g.amount>0 AND l.status='published'
            ORDER BY g.ts DESC LIMIT 10"""
        )
        mine, queue, stats, earnings = [], [], {}, []
        plan_info = {"plan": "free", "expires": 0, "is_premium": False, "free_limit": FREE_LISTING_LIMIT, "published_count": 0, "price_usd": PREMIUM_PRICE_USD, "payment_configured": payment_configured()}
        builder_totals = {"visitors": 0, "opens": 0, "clicks": 0, "products_count": 0}
        if u:
            uid = u["id"]
            plan_raw = get_plan(db, uid)
            an_status = analytics_status(db, uid)
            stats = dict(**balances(db, uid), until=an_status["until"], via_premium=an_status["via_premium"], analytics_active=an_status["active"])
            earnings = db.all(
                "SELECT kind,amount,ts FROM ledger WHERE person=? ORDER BY ts DESC LIMIT 30",
                uid,
            )
            mine = db.all(
                "SELECT * FROM listings WHERE owner=? ORDER BY created DESC", uid
            )
            published_count = sum(1 for item in mine if item["status"] == "published")
            plan_info = {
                **plan_raw,
                "free_limit": FREE_LISTING_LIMIT,
                "published_count": published_count,
                "price_usd": PREMIUM_PRICE_USD,
                "payment_configured": payment_configured(),
            }
            for item in mine:
                pid = item["id"]
                item["links"] = db.all(
                    "SELECT code,channel FROM links WHERE product=? ORDER BY channel",
                    pid,
                )
                generic_link = next((l["code"] for l in item["links"] if l["channel"] == "generic"), "")
                item["primary_code"] = generic_link
                item["metrics"] = db.all(
                    "SELECT kind,count(*) AS n FROM activity WHERE product=? GROUP BY kind",
                    pid,
                )
                if item["status"] == "published":
                    builder_totals["products_count"] += 1
                    for m in item["metrics"]:
                        if m["kind"] == "visit":
                            builder_totals["visitors"] += int(m["n"])
                        elif m["kind"] == "open":
                            builder_totals["opens"] += int(m["n"])
                        elif m["kind"] == "out":
                            builder_totals["clicks"] += int(m["n"])
                ranked = next((r for r in rows if r["id"] == pid), None)
                if ranked:
                    item["points_all"] = ranked["points_all"]
                    item["points_week"] = ranked["points_week"]
                    item["points_today"] = ranked["points_today"]
                    item["visitors"] = ranked["visitors"]
                cs = style_map.get(pid)
                item["card_style"] = cs[0] if cs else None
                item["customization_until"] = cs[1] if cs else 0
                item["featured_until"] = featured_map.get(pid, 0)
                dom = db.one("SELECT domain,token,verified FROM custom_domains WHERE product=?", pid)
                item["custom_domain_info"] = dom
                ver = ver_map.get(pid)
                item["is_verified"] = bool((ver or {}).get("verified"))
                item["verification_token"] = (ver or {}).get("token", "")
                item["verification_method"] = (ver or {}).get("method", "")
                ps = preview_map.get(pid)
                ov = db.one("SELECT title,tagline FROM preview_overrides WHERE product=?", pid)
                item["preview_settings"] = {
                    **(
                        dict(ps)
                        if ps
                        else {
                            "bg": "#fafaf8",
                            "accent": "#b64500",
                            "show_watermark": 0 if plan_raw["is_premium"] else 1,
                        }
                    ),
                    "title": ov["title"] if ov else "",
                    "tagline": ov["tagline"] if ov else "",
                }
                # Real timestamped series (24 hourly + 7 daily buckets in IST)
                ist_now = datetime.fromtimestamp(ts_now, IST)
                cur_hour_start = int(ist_now.replace(minute=0, second=0, microsecond=0).timestamp())
                cur_day_start = int(ist_now.replace(hour=0, minute=0, second=0, microsecond=0).timestamp())
                h_labels = [
                    datetime.fromtimestamp(cur_hour_start - (23 - i) * 3600, IST).strftime("%I %p").lstrip("0")
                    for i in range(24)
                ]
                d_labels = [
                    datetime.fromtimestamp(cur_day_start - (6 - i) * 86400, IST).strftime("%b %d")
                    for i in range(7)
                ]
                s24 = {"labels": h_labels, "visit": [0] * 24, "open": [0] * 24, "out": [0] * 24, "points": [0] * 24}
                s7 = {"labels": d_labels, "visit": [0] * 7, "open": [0] * 7, "out": [0] * 7, "points": [0] * 7}
                act_rows = db.all(
                    "SELECT kind, ts FROM activity WHERE product=? AND ts>=?",
                    pid,
                    cur_day_start - 6 * 86400,
                )
                for ar in act_rows:
                    kind = ar["kind"]
                    if kind not in ("visit", "open", "out"):
                        continue
                    ats = int(ar["ts"])
                    h_idx = 23 - int((cur_hour_start - ((ats // 3600) * 3600)) // 3600) if ats >= cur_hour_start - 23 * 3600 else -1
                    if 0 <= h_idx < 24:
                        s24[kind][h_idx] += 1
                    ist_day = int(datetime.fromtimestamp(ats, IST).replace(hour=0, minute=0, second=0, microsecond=0).timestamp())
                    d_idx = 6 - int((cur_day_start - ist_day) // 86400)
                    if 0 <= d_idx < 7:
                        s7[kind][d_idx] += 1
                led_rows = db.all(
                    "SELECT amount, ts FROM ledger WHERE product=? AND amount>0 AND ts>=?",
                    pid,
                    cur_day_start - 6 * 86400,
                )
                for lr in led_rows:
                    lts = int(lr["ts"])
                    amt = int(lr["amount"])
                    h_idx = 23 - int((cur_hour_start - ((lts // 3600) * 3600)) // 3600) if lts >= cur_hour_start - 23 * 3600 else -1
                    if 0 <= h_idx < 24:
                        s24["points"][h_idx] += amt
                    ist_day = int(datetime.fromtimestamp(lts, IST).replace(hour=0, minute=0, second=0, microsecond=0).timestamp())
                    d_idx = 6 - int((cur_day_start - ist_day) // 86400)
                    if 0 <= d_idx < 7:
                        s7["points"][d_idx] += amt
                item["series_24h"] = s24
                item["series_7d"] = s7
                item["analytics_active"] = an_status["active"]
                if an_status["active"]:
                    item["sources"] = db.all(
                        """SELECT channel, COUNT(*) AS n FROM activity
                        WHERE product=? AND kind='visit' GROUP BY channel ORDER BY n DESC""",
                        pid,
                    )
            if u["admin"]:
                queue = db.all(
                    """SELECT l.*,COUNT(r.person) AS report_count,
                    (SELECT reason FROM reports WHERE product=l.id AND status='open' ORDER BY created LIMIT 1) AS report_reason
                    FROM listings l JOIN reports r ON r.product=l.id AND r.status='open'
                    WHERE l.status='published' GROUP BY l.id ORDER BY COUNT(r.person) DESC,l.created"""
                )
        return dict(
            user=u,
            products=rows,
            featured=featured_rows,
            premium_spots=premium_spots,
            premium_spot_limit=PREMIUM_SPOT_LIMIT,
            premium_spots_left=max(0, PREMIUM_SPOT_LIMIT - len(premium_spots)),
            mine=mine,
            queue=queue,
            stats=stats,
            plan=plan_info,
            builder_totals=builder_totals,
            earnings=earnings,
            live=live_stats,
            claim_top=claim_top,
            recent_events=recent_events,
            today=day_str,
            supabase=SUPA,
            key=PUBLIC,
            week=wk,
        )


class Product(Data):
    id: str = ""
    name: str = Field(min_length=2, max_length=48)
    tagline: str = Field(min_length=5, max_length=110)
    url: HttpUrl
    category: str = Field(min_length=1, max_length=32)
    pricing: str = Field(min_length=1, max_length=18)
    description: str = Field(min_length=10, max_length=1600)
    logo: str = Field(
        max_length=125000, pattern=r"^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$"
    )
    shot: str = Field(
        max_length=1500000, pattern=r"^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$"
    )
    preview: str = Field(
        max_length=1000000, pattern=r"^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$"
    )
    submit: bool
    github_url: str = Field(default="", max_length=500)
    linkedin_url: str = Field(default="", max_length=500)
    whatsapp: str = Field(default="", max_length=40)
    proof_note: str = Field(default="", max_length=600)
    company_email: str = Field(default="", max_length=254)
    pass_label: str = Field(default="2-day Pro pass", max_length=60)
    pass_codes: str = Field(default="", max_length=4000)


class Website(Data):
    url: str = Field(min_length=8, max_length=2048)


class EmailOtpSend(Data):
    email: str = Field(min_length=5, max_length=254)


class EmailOtpConfirm(Data):
    email: str = Field(min_length=5, max_length=254)
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


def send_email_via_smtp(to_email: str, subject: str, text_body: str) -> bool:
    host = (os.getenv("SMTP_HOST") or "").strip()
    user_addr = (os.getenv("SMTP_USER") or "").strip()
    password = os.getenv("SMTP_PASSWORD") or ""
    if not (host and user_addr and password):
        return False
    port = int((os.getenv("SMTP_PORT") or "587").strip() or "587")
    from_addr = (os.getenv("SMTP_FROM") or f"RankRush <{user_addr}>").strip()
    import smtplib
    from email.message import EmailMessage

    msg = EmailMessage()
    msg["From"] = from_addr
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(text_body)
    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=10) as smtp:
                smtp.login(user_addr, password)
                smtp.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=10) as smtp:
                smtp.ehlo()
                smtp.starttls()
                smtp.ehlo()
                smtp.login(user_addr, password)
                smtp.send_message(msg)
        return True
    except Exception as exc:
        print(f"[RankRush SMTP ERROR] {exc}")
        return False


def send_email_via_resend(to_email: str, subject: str, text_body: str) -> bool:
    # Prefer direct company-email SMTP when configured
    if send_email_via_smtp(to_email, subject, text_body):
        return True
    api_key = (os.getenv("RESEND_API_KEY") or "").strip()
    if not api_key:
        return False
    from_email = (os.getenv("RESEND_FROM_EMAIL") or "RankRush <onboarding@resend.dev>").strip()
    payload = json.dumps(
        {
            "from": from_email,
            "to": [to_email],
            "subject": subject,
            "text": text_body,
        }
    ).encode("utf-8")
    try:
        req_obj = urllib.request.Request(
            "https://api.resend.com/emails",
            data=payload,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        urllib.request.urlopen(req_obj, timeout=6)
        return True
    except Exception:
        return False


def notify_admin_listing_request(
    product_name: str,
    product_url: str,
    owner_email: str,
    github_url: str,
    linkedin_url: str,
    whatsapp: str,
    note: str,
    verified_company_email: str = "",
):
    to_email = (os.getenv("ADMIN_NOTIFY_EMAIL") or "janhavikolekar33@gmail.com").strip()
    body = (
        f"New product approval request on RankRush\n\n"
        f"Product: {product_name}\n"
        f"Website: {product_url}\n"
        f"Submitted by: {owner_email}\n"
        f"Verified company email: {verified_company_email or 'Not verified'}\n"
        f"GitHub: {github_url}\n"
        f"LinkedIn: {linkedin_url}\n"
        f"WhatsApp: {whatsapp}\n"
        f"Note: {note or '-'}\n\n"
        f"Review and approve or reject in the Admin panel -> Requests."
    )
    send_email_via_resend(to_email, f"RankRush approval request: {product_name}", body)


@app.post("/api/verify-email/send")
def send_company_email_otp(data: EmailOtpSend, req: Request):
    mail = data.email.strip().lower()
    require("@" in mail and "." in mail.split("@", 1)[1], "Enter a valid company email address.", 400)
    mail_dom = mail.split("@", 1)[1]
    require(
        mail_dom not in FREE_EMAIL_DOMAINS,
        "Use a company or work email domain (not Gmail/Yahoo/Outlook).",
        400,
    )
    otp = f"{secrets.randbelow(1000000):06d}"
    with transaction() as db:
        u = user(db, req)
        db.query(
            """INSERT INTO email_otps(person,email,code,verified,expires) VALUES(?,?,?,0,?)
               ON CONFLICT(person,email) DO UPDATE SET
                 code=excluded.code, verified=0, expires=excluded.expires""",
            u["id"],
            mail,
            otp,
            now() + 600,
        )
    sent = send_email_via_resend(
        mail,
        "Your RankRush company email verification code",
        f"Your 6-digit RankRush verification code is: {otp}\n\nThis code expires in 10 minutes.",
    )
    if not sent:
        print(f"[RankRush OTP] {mail} -> {otp}")
    return {"sent": True, "email": mail, "email_delivered": sent, "dev_mode": not sent}


@app.post("/api/verify-email/confirm")
def confirm_company_email_otp(data: EmailOtpConfirm, req: Request):
    mail = data.email.strip().lower()
    with transaction() as db:
        u = user(db, req)
        row = db.one(
            "SELECT code,expires FROM email_otps WHERE person=? AND email=?",
            u["id"],
            mail,
        )
        require(row, "Request a verification code for this email first.", 400)
        require(int(row["expires"]) >= now(), "Code expired. Request a new code.", 400)
        require(row["code"] == data.code.strip(), "Incorrect 6-digit code.", 400)
        db.query(
            "UPDATE email_otps SET verified=1 WHERE person=? AND email=?",
            u["id"],
            mail,
        )
    mail_dom = mail.split("@", 1)[1]
    return {"verified": True, "email": mail, "domain": mail_dom}


@app.post("/api/metadata")
def metadata(data: Website, req: Request):
    with transaction(False) as db:
        u = user(db, req)
        if is_blocked_domain(str(data.url)):
            raise HTTPException(
                400,
                "Major public websites cannot be listed here. Submit your own product domain.",
            )
        try:
            normalized = normalize_url(str(data.url))
        except FetchError:
            normalized = ""
        if normalized:
            for existing in db.all("SELECT id,url FROM listings"):
                if normalize_url(existing["url"]) == normalized:
                    raise HTTPException(409, "This website is already listed.")
        owner_email = u["email"]
    try:
        info = inspect(data.url)
    except FetchError as exc:
        raise HTTPException(400, str(exc))
    info["email_matches_domain"] = email_matches_domain(owner_email, str(data.url))
    return info


@app.post("/api/products")
def save(data: Product, req: Request):
    with transaction(False) as db:
        uid_check = user(db, req)["id"]
    if data.submit:
        check_spam_content(data.name, data.tagline, data.description)
        require(
            allow_rate(publish_buckets, uid_check, 10, 3600),
            "Too many product submissions right now. Try again shortly.",
            429,
        )
    try:
        website = str(data.url)
        if is_blocked_domain(website):
            raise HTTPException(
                400,
                "Major public websites cannot be listed here. Submit your own product domain.",
            )
        if data.submit:
            website, _, _ = fetch(website, 600_000)
        normalized = normalize_url(website)
    except FetchError as exc:
        raise HTTPException(400, str(exc))
    import base64

    for field in (data.shot, data.logo, data.preview):
        try:
            raw = base64.b64decode(field.split(",")[1], validate=True)
        except ValueError:
            raise HTTPException(400, "Invalid image encoding.")
        require(
            raw.startswith(b"\xff\xd8") and raw.endswith(b"\xff\xd9"), "Invalid JPEG."
        )
    with transaction() as db:
        uid = user(db, req)["id"]
        if data.submit:
            plan = get_plan(db, uid)
            if not plan["is_premium"]:
                existing_pub = int(
                    db.one(
                        "SELECT COUNT(*) AS n FROM listings WHERE owner=? AND status='published' AND id<>?",
                        uid,
                        data.id or "",
                    )["n"]
                )
                require(
                    existing_pub < FREE_LISTING_LIMIT,
                    "Free accounts can publish up to 2 products. Upgrade to Premium for unlimited listings.",
                    403,
                )
        for existing in db.all("SELECT id,url FROM listings"):
            if existing["id"] != data.id and normalize_url(existing["url"]) == normalized:
                raise HTTPException(409, "This website is already listed.")
        owner = db.one("SELECT email,referred_by FROM people WHERE id=?", uid)
        owner_email = owner["email"] if owner else ""
        comp_email = data.company_email.strip().lower()
        verified_company_email = ""
        if comp_email:
            otp_row = db.one(
                "SELECT verified FROM email_otps WHERE person=? AND email=? AND verified=1",
                uid,
                comp_email,
            )
            if otp_row:
                verified_company_email = comp_email
        existing_ver = db.one("SELECT verified FROM product_verifications WHERE product=?", data.id or "")
        already_verified = bool(existing_ver and existing_ver["verified"])
        same_domain_verified = email_matches_domain(owner_email, website) or (
            bool(verified_company_email) and email_matches_domain(verified_company_email, website)
        )
        needs_approval = bool(
            data.submit
            and not already_verified
            and not same_domain_verified
        )
        # Validate optional coupon codes when submitted during listing
        unique_pass_codes = []
        raw_pass_codes = data.pass_codes.strip()
        if data.submit and raw_pass_codes:
            require(
                data.pricing in ("Paid", "Freemium"),
                "Coupon codes are only for Paid or Freemium products.",
                400,
            )
            parts = [c.strip() for c in re.split(r"[\r\n,]+", raw_pass_codes) if c.strip()]
            seen_codes = set()
            for code in parts:
                require(3 <= len(code) <= 64, "Each coupon code must be between 3 and 64 characters.")
                if code not in seen_codes:
                    seen_codes.add(code)
                    unique_pass_codes.append(code)
            require(
                5 <= len(unique_pass_codes) <= 50,
                "Submit between 5 and 50 unique single-use coupon codes (or leave the coupon box empty).",
            )
        owner_is_company = (
            "@" in owner_email
            and owner_email.split("@", 1)[1].strip().lower() not in FREE_EMAIL_DOMAINS
        )
        has_company_email = owner_is_company or bool(verified_company_email)
        effective_company_email = verified_company_email or (
            owner_email if owner_is_company else ""
        )
        if needs_approval and not has_company_email:
            gh = data.github_url.strip()
            li = data.linkedin_url.strip()
            wa = data.whatsapp.strip()
            wa_digits = re.sub(r"\D", "", wa)
            require(
                gh.startswith(("https://", "http://")),
                "Work email is required for instant publishing. Add your GitHub profile or repo URL to request approval.",
                400,
            )
            require(
                li.startswith(("https://", "http://")),
                "Add your LinkedIn profile URL to request approval.",
                400,
            )
            require(
                len(wa_digits) >= 7,
                "Add a valid WhatsApp number so we can confirm ownership.",
                400,
            )
        status = (
            "pending_review"
            if needs_approval
            else ("published" if data.submit else "draft")
        )
        pid = data.id or unique_slug(db, data.name)
        fields = (
            data.name,
            website,
            data.tagline,
            data.description,
            data.category,
            data.pricing,
            data.logo,
            data.shot,
            data.preview,
            status,
        )
        if data.id:
            cur = db.query(
                """UPDATE listings SET name=?,url=?,tagline=?,description=?,category=?,
                pricing=?,logo=?,shot=?,preview=?,status=?,reason='',revision=revision+1
                WHERE id=? AND owner=? AND status IN ('draft','rejected','pending_review')""",
                *fields,
                pid,
                uid,
            )
            require(cur.rowcount, "This listing cannot be edited.", 409)
        else:
            db.query(
                "INSERT INTO listings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1,'',?,NULL)",
                pid,
                uid,
                *fields,
                now(),
            )
        def save_optional_passes(target_pid: str):
            if not unique_pass_codes:
                return 0
            ts_now = now()
            lbl = (data.pass_label.strip() or "2-day Pro pass")[:60]
            for code in unique_pass_codes:
                db.query(
                    "INSERT INTO partner_passes(id,product,owner,label,code,status,claimed_by,claimed_at,created) VALUES(?,?,?,?,?,'pending',NULL,NULL,?)",
                    token(),
                    target_pid,
                    uid,
                    lbl,
                    code,
                    ts_now,
                )
            return len(unique_pass_codes)

        if needs_approval:
            ensure_verification(db, pid, owner_email, website)
            db.query(
                """INSERT INTO listing_requests(product,owner,github_url,linkedin_url,whatsapp,note,verified_company_email,status,created)
                   VALUES(?,?,?,?,?,?,?,'pending',?)
                   ON CONFLICT(product) DO UPDATE SET
                     github_url=excluded.github_url,
                     linkedin_url=excluded.linkedin_url,
                     whatsapp=excluded.whatsapp,
                     note=excluded.note,
                     verified_company_email=excluded.verified_company_email,
                     status='pending',
                     created=excluded.created""",
                pid,
                uid,
                data.github_url.strip(),
                data.linkedin_url.strip(),
                data.whatsapp.strip(),
                data.proof_note.strip(),
                effective_company_email,
                now(),
            )
            passes_added = save_optional_passes(pid)
            notify_admin_listing_request(
                data.name,
                website,
                owner_email,
                data.github_url.strip(),
                data.linkedin_url.strip(),
                data.whatsapp.strip(),
                data.proof_note.strip(),
                effective_company_email,
            )
            return {"id": pid, "status": "pending_review", "requires_approval": True, "passes_added": passes_added}
        if data.submit:
            db.query("UPDATE listings SET published=?,reason='' WHERE id=?", now(), pid)
            links_for(db, pid)
            if verified_company_email and email_matches_domain(verified_company_email, website):
                existing_tok = db.one("SELECT token FROM product_verifications WHERE product=?", pid)
                tok = existing_tok["token"] if existing_tok else ("rr-" + secrets.token_hex(8))
                db.query(
                    """INSERT INTO product_verifications(product,token,method,verified,updated) VALUES(?,?,'email_domain_otp',1,?)
                       ON CONFLICT(product) DO UPDATE SET method='email_domain_otp',verified=1,updated=excluded.updated""",
                    pid,
                    tok,
                    now(),
                )
            else:
                ensure_verification(db, pid, owner_email, website)
            passes_added = save_optional_passes(pid)
            if owner and owner["referred_by"]:
                award(db, owner["referred_by"], "publish", 10, uid)
            return {"id": pid, "status": status, "passes_added": passes_added}
        return {"id": pid, "status": status}


@app.delete("/api/products/{pid}")
def delete_product(pid: str, req: Request):
    with transaction() as db:
        u = user(db, req)
        rec = db.one("SELECT id,owner FROM listings WHERE id=?", pid)
        require(rec, "Product not found.", 404)
        require(rec["owner"] == u["id"] or u["admin"], "You can only delete your own product.", 403)
        db.query(
            "DELETE FROM activity_geo WHERE activity_id IN (SELECT id FROM activity WHERE product=?)",
            pid,
        )
        for tbl in (
            "activity",
            "decisions",
            "links",
            "reviews",
            "reports",
            "moderation_actions",
            "rank_history",
            "card_styles",
            "featured",
            "custom_domains",
            "preview_settings",
            "preview_overrides",
            "product_verifications",
            "partner_passes",
            "listing_requests",
        ):
            db.query(f"DELETE FROM {tbl} WHERE product=?", pid)
        db.query("DELETE FROM listings WHERE id=?", pid)
        return {"deleted": True, "id": pid}


@app.post("/api/products/{pid}/verify")
def verify_product_ownership(pid: str, req: Request):
    with transaction() as db:
        u = user(db, req)
        rec = db.one("SELECT id,url,owner FROM listings WHERE id=? AND owner=?", pid, u["id"])
        require(rec, "Product not found.", 404)
        ver = ensure_verification(db, pid, u["email"], rec["url"])
        if ver["verified"]:
            return {"verified": True, "method": ver["method"], "token": ver["token"]}
        tok = ver["token"]
    try:
        _, _, raw = fetch(rec["url"], 400_000)
        body = raw.decode("utf8", errors="ignore")
    except FetchError as exc:
        raise HTTPException(400, str(exc))
    if tok in body:
        with transaction() as db:
            db.query(
                """INSERT INTO product_verifications(product,token,method,verified,updated) VALUES(?,?,'meta_tag',1,?)
                ON CONFLICT(product) DO UPDATE SET method='meta_tag',verified=1,updated=excluded.updated""",
                pid, tok, now(),
            )
            row = db.one("SELECT status,owner FROM listings WHERE id=?", pid)
            if row and row["status"] == "pending_review":
                db.query("UPDATE listings SET status='published',published=?,reason='' WHERE id=?", now(), pid)
                db.query("UPDATE listing_requests SET status='approved' WHERE product=?", pid)
                links_for(db, pid)
                owner = db.one("SELECT referred_by FROM people WHERE id=?", row["owner"])
                if owner and owner["referred_by"]:
                    award(db, owner["referred_by"], "publish", 10, row["owner"])
        return {"verified": True, "method": "meta_tag", "token": tok}
    return {
        "verified": False,
        "method": "",
        "token": tok,
        "detail": f'Meta tag with content="{tok}" was not found on {rec["url"]}. Add it to your <head> and try again.',
    }


class Report(Data):
    reason: str = Field(min_length=10, max_length=400)


@app.post("/api/report/{pid}")
def report(pid: str, data: Report, req: Request):
    with transaction() as db:
        u = user(db, req)
        rec = live(db, pid)
        require(u["id"] != rec["owner"], "You cannot report your own listing.", 403)
        db.query(
            """INSERT INTO reports(product,person,reason,status,created) VALUES(?,?,?,'open',?)
            ON CONFLICT(product,person) DO UPDATE SET reason=excluded.reason,status='open',created=excluded.created""",
            pid, u["id"], data.reason, now(),
        )
        return {"ok": True}


class Moderation(Data):
    action: str = Field(pattern="^(dismiss|hide)$")
    reason: str = Field(min_length=3, max_length=400)


@app.post("/api/moderate/{pid}")
def moderate(pid: str, data: Moderation, req: Request):
    with transaction() as db:
        u = user(db, req)
        require(u["admin"], "Admin access required.", 403)
        require(db.one("SELECT 1 FROM reports WHERE product=? AND status='open'", pid), "No open reports.", 409)
        require(live(db, pid), "Product unavailable.", 404)
        if data.action == "hide":
            db.query("UPDATE listings SET status='suspended',reason=? WHERE id=?", data.reason, pid)
        db.query("UPDATE reports SET status=? WHERE product=? AND status='open'", "resolved" if data.action == "hide" else "dismissed", pid)
        db.query("INSERT INTO moderation_actions VALUES(?,?,?,?,?)", pid, u["id"], data.action, data.reason, now())
        return {"status": "suspended" if data.action == "hide" else "published"}


def live(db, pid):
    rec = db.one("SELECT * FROM listings WHERE id=? AND status='published'", pid)
    require(rec, "Product unavailable.", 404)
    return rec


@app.get("/api/product/{pid}")
def details(pid: str, req: Request):
    with transaction(False) as db:
        p = live(db, pid)
        p.pop("reason")
        wk = week()
        day_ts = today_start_ts()
        p["domain"] = domain_of(p["url"])
        p["points_all"] = int(
            db.one(
                "SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE product=? AND amount>0",
                pid,
            )["n"]
        )
        p["points_week"] = int(
            db.one(
                "SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE product=? AND week=? AND amount>0",
                pid,
                wk,
            )["n"]
        )
        p["points_today"] = int(
            db.one(
                "SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE product=? AND ts>=? AND amount>0",
                pid,
                day_ts,
            )["n"]
        )
        p["points"] = p["points_week"]
        p["visitors"] = int(
            db.one(
                "SELECT COUNT(*) AS n FROM activity WHERE product=? AND kind='visit'",
                pid,
            )["n"]
        )
        p["visitors_today"] = int(
            db.one(
                "SELECT COUNT(*) AS n FROM activity WHERE product=? AND kind='visit' AND ts>=?",
                pid,
                day_ts,
            )["n"]
        )
        p["opens"] = int(
            db.one(
                "SELECT COUNT(*) AS n FROM activity WHERE product=? AND kind='open'",
                pid,
            )["n"]
        )
        p["clicks"] = int(
            db.one(
                "SELECT COUNT(*) AS n FROM activity WHERE product=? AND kind='out'",
                pid,
            )["n"]
        )
        ts_now = now()
        cs = db.one("SELECT style_json FROM card_styles WHERE product=? AND expires>?", pid, ts_now)
        p["card_style"] = json.loads(cs["style_json"]) if cs else None
        p["is_featured"] = bool(db.one("SELECT 1 FROM featured WHERE product=? AND expires>?", pid, ts_now))
        p["reviews"] = db.all(
            """SELECT r.body,r.rating,b.name FROM reviews r
            JOIN people b ON r.person=b.id WHERE product=? ORDER BY r.ts DESC""",
            pid,
        )
        return p


class Review(Data):
    body: str = Field(min_length=2, max_length=450)
    rating: int = Field(ge=1, le=5)


@app.post("/api/review/{pid}")
def review(pid: str, data: Review, req: Request):
    with transaction() as db:
        uid = user(db, req)["id"]
        require(uid != live(db, pid)["owner"], "You cannot review your own work.", 403)
        db.query(
            """INSERT INTO reviews VALUES(?,?,?,?,?) ON CONFLICT(product,person)
                 DO UPDATE SET rating=excluded.rating,body=excluded.body,ts=excluded.ts""",
            pid,
            uid,
            data.rating,
            data.body,
            now(),
        )
        return {"ok": True}


class Visit(Data):
    code: str = Field(default="", max_length=64)
    src: str = Field(default="", max_length=32)
    referrer: str = Field(default="", max_length=500)


def resolve_channel(link, src: str, referrer: str, header_ref: str, cookie_ref: str):
    if link and link["channel"] in CHANNELS:
        return link["channel"]
    src_clean = (src or "").strip().lower()
    if src_clean in CHANNELS:
        return src_clean
    detected = (
        detect_platform(referrer)
        or detect_platform(header_ref)
        or detect_platform(cookie_ref)
    )
    if detected:
        return detected
    return "generic" if link else "organic"


@app.post("/api/visit/{pid}")
def visit(pid: str, data: Visit, req: Request):
    if is_bot_request(req):
        return {"points": 0, "reason": "bot_filtered"}
    with transaction() as db:
        p = live(db, pid)
        browser = device(db, req)
        uid = (user(db, req, False) or {}).get("id")
        if (
            p["owner"] == uid
            or db.one(
                "SELECT 1 FROM bindings WHERE device=? AND person=?",
                browser,
                p["owner"],
            )
        ):
            return {"points": 0, "reason": "self_referral"}
        link = db.one(
            "SELECT channel FROM links WHERE code=? AND product=?", data.code, pid
        )
        channel = resolve_channel(
            link,
            data.src,
            data.referrer,
            req.headers.get("referer", ""),
            req.cookies.get("rr_ref", ""),
        )

        def record(kind):
            aid = token()
            db.query(
                "INSERT INTO activity VALUES(?,?,?,?,?,?,?,?)",
                aid,
                pid,
                browser,
                uid,
                now(),
                kind,
                channel,
                week(),
            )
            record_geo(db, aid, req)

        record("open")
        if not link or db.one(
            """SELECT id FROM activity WHERE kind='visit' AND product=? AND week=?
                AND (device=? OR person=? OR device IN (SELECT device FROM bindings WHERE person=?))""",
            pid,
            week(),
            browser,
            uid,
            uid,
        ):
            return {"points": 0, "channel": channel}
        ip = client_ip(req)
        if not allow_rate(visit_buckets, ip, 40, 60):
            return {"points": 0, "reason": "rate_limited"}
        record("visit")
        pts = award(db, pid, "visit", 2, ":".join([pid, uid or browser, week()]))
        if pts and channel in CHANNELS:
            day = datetime.fromtimestamp(now(), IST).date().isoformat()
            pts += award(db, pid, "share", 1, ":".join([p["owner"], channel, day]))
        return {"points": pts, "channel": channel}


class Outbound(Data):
    code: str = Field(default="", max_length=64)
    src: str = Field(default="", max_length=32)
    referrer: str = Field(default="", max_length=500)


@app.post("/api/out/{pid}")
def outbound(pid: str, req: Request, data: Outbound | None = None):
    if is_bot_request(req):
        with transaction(False) as db:
            return {"url": live(db, pid)["url"]}
    payload = data or Outbound()
    with transaction() as db:
        p = live(db, pid)
        browser = device(db, req)
        uid = (user(db, req, False) or {}).get("id")
        if uid != p["owner"] and not db.one(
            "SELECT 1 FROM bindings WHERE device=? AND person=?",
            browser,
            p["owner"],
        ):
            day_ts = today_start_ts()
            dup = db.one(
                "SELECT id FROM activity WHERE product=? AND kind='out' AND device=? AND ts>=?",
                pid,
                browser,
                day_ts,
            )
            if not dup:
                link = db.one(
                    "SELECT channel FROM links WHERE code=? AND product=?",
                    payload.code,
                    pid,
                )
                channel = resolve_channel(
                    link,
                    payload.src,
                    payload.referrer,
                    req.headers.get("referer", ""),
                    req.cookies.get("rr_ref", ""),
                )
                aid = token()
                db.query(
                    "INSERT INTO activity VALUES(?,?,?,?,?,?,?,?)",
                    aid,
                    pid,
                    browser,
                    uid,
                    now(),
                    "out",
                    channel,
                    week(),
                )
                record_geo(db, aid, req)
        return {"url": p["url"]}


@app.post("/api/analytics")
def unlock(req: Request):
    with transaction() as db:
        uid = user(db, req)["id"]
        require(not get_plan(db, uid)["is_premium"], "Analytics is already included in Premium.", 409)
        require(
            not db.one(
                "SELECT person FROM unlocks WHERE person=? AND expires>?", uid, now()
            ),
            "Analytics already active.",
            409,
        )
        require(balances(db, uid)["balance"] >= COST_ANALYTICS, "You need 50 points.", 409)
        db.query(
            "INSERT INTO ledger VALUES(?,?,?,?,?,?,?)",
            token(),
            uid,
            "",
            -COST_ANALYTICS,
            "analytics",
            week(),
            now(),
        )
        db.query(
            """INSERT INTO unlocks VALUES(?,?) ON CONFLICT(person)
                 DO UPDATE SET expires=excluded.expires""",
            uid,
            now() + TTL_ANALYTICS,
        )
        return {"ok": True}


@app.get("/api/analytics/{pid}")
def product_analytics(pid: str, req: Request):
    with transaction(False) as db:
        uid = user(db, req)["id"]
        p = db.one("SELECT * FROM listings WHERE id=? AND owner=?", pid, uid)
        require(p, "Product not found.", 404)
        status = analytics_status(db, uid)
        require(status["active"], "Unlock Advanced Analytics (50 points) or upgrade to Premium.", 403)
        opens = int(db.one("SELECT COUNT(*) AS n FROM activity WHERE product=? AND kind='open'", pid)["n"])
        visits = int(db.one("SELECT COUNT(*) AS n FROM activity WHERE product=? AND kind='visit'", pid)["n"])
        clicks = int(db.one("SELECT COUNT(*) AS n FROM activity WHERE product=? AND kind='out'", pid)["n"])
        conv = round((clicks / visits) * 100, 1) if visits > 0 else 0.0
        sources = db.all(
            "SELECT channel, COUNT(*) AS count FROM activity WHERE product=? AND kind='visit' GROUP BY channel ORDER BY count DESC",
            pid,
        )
        organic = int(
            db.one(
                "SELECT COUNT(*) AS n FROM activity WHERE product=? AND kind='open' AND channel='organic'",
                pid,
            )["n"]
        )
        referred = max(0, opens - organic)
        hour_buckets = [{"hour": h, "opens": 0, "visits": 0} for h in range(24)]
        for row in db.all("SELECT ts,kind FROM activity WHERE product=? AND kind IN ('open','visit')", pid):
            hr = datetime.fromtimestamp(int(row["ts"]), IST).hour
            if row["kind"] == "open":
                hour_buckets[hr]["opens"] += 1
            else:
                hour_buckets[hr]["visits"] += 1
        history = db.all(
            "SELECT day,rank,points FROM rank_history WHERE product=? ORDER BY day ASC LIMIT 30",
            pid,
        )
        geo = db.all(
            """SELECT g.country,g.city,COUNT(*) AS count
            FROM activity_geo g JOIN activity a ON a.id=g.activity_id
            WHERE a.product=? AND a.kind='visit'
            GROUP BY g.country,g.city ORDER BY count DESC LIMIT 12""",
            pid,
        )
        return {
            "product_id": pid,
            "product_name": p["name"],
            "total_clicks": opens,
            "unique_visitors": visits,
            "website_clicks": clicks,
            "conversion_rate": conv,
            "traffic_sources": sources,
            "organic_discovery": organic,
            "referred_opens": referred,
            "peak_hours": hour_buckets,
            "ranking_history": history,
            "geo": geo,
            "geo_available": bool(geo),
            "expires": status["until"],
            "via_premium": status["via_premium"],
        }


@app.post("/api/rewards/customize/{pid}")
def unlock_customize(pid: str, req: Request):
    with transaction() as db:
        uid = user(db, req)["id"]
        rec = db.one("SELECT id FROM listings WHERE id=? AND owner=? AND status='published'", pid, uid)
        require(rec, "Publish this product before customizing its card.", 404)
        existing = db.one("SELECT expires FROM card_styles WHERE product=?", pid)
        require(not (existing and int(existing["expires"]) > now()), "Card customization is already active.", 409)
        require(balances(db, uid)["balance"] >= COST_CUSTOMIZE, "You need 100 points.", 409)
        exp = now() + TTL_CUSTOMIZE
        db.query(
            "INSERT INTO ledger VALUES(?,?,?,?,?,?,?)",
            token(),
            uid,
            pid,
            -COST_CUSTOMIZE,
            "customize",
            week(),
            now(),
        )
        default_style = json.dumps({"bg_color": "", "bg_end": "", "glow_border": True, "cta_label": "Visit website", "offer_code": "", "offer_text": "", "banner_url": "", "demo_url": "", "extra_shots": [], "badge": True})
        db.query(
            """INSERT INTO card_styles(product,style_json,expires) VALUES(?,?,?)
            ON CONFLICT(product) DO UPDATE SET expires=excluded.expires""",
            pid,
            default_style,
            exp,
        )
        return {"ok": True, "expires": exp}


class CardStylePayload(Data):
    bg_color: str = Field(default="", max_length=16)
    bg_end: str = Field(default="", max_length=16)
    glow_border: bool = False
    cta_label: str = Field(default="", max_length=28)
    offer_code: str = Field(default="", max_length=24)
    offer_text: str = Field(default="", max_length=60)
    banner_url: str = Field(default="", max_length=500)
    demo_url: str = Field(default="", max_length=500)
    extra_shots: list[str] = Field(default_factory=list, max_length=3)


@app.post("/api/card-style/{pid}")
def save_card_style(pid: str, data: CardStylePayload, req: Request):
    with transaction() as db:
        uid = user(db, req)["id"]
        rec = db.one("SELECT id FROM listings WHERE id=? AND owner=? AND status='published'", pid, uid)
        require(rec, "Product not found.", 404)
        row = db.one("SELECT expires FROM card_styles WHERE product=?", pid)
        require(row and int(row["expires"]) > now(), "Unlock Card Customization (100 points) first.", 403)
        cleaned = validate_style_payload(data.model_dump())
        db.query(
            "UPDATE card_styles SET style_json=? WHERE product=?",
            json.dumps(cleaned),
            pid,
        )
        return {"ok": True, "style": cleaned}


@app.post("/api/rewards/featured/{pid}")
def unlock_featured(pid: str, req: Request):
    with transaction() as db:
        uid = user(db, req)["id"]
        rec = db.one("SELECT id FROM listings WHERE id=? AND owner=? AND status='published'", pid, uid)
        require(rec, "Publish this product before featuring it.", 404)
        existing = db.one("SELECT expires FROM featured WHERE product=?", pid)
        require(not (existing and int(existing["expires"]) > now()), "Featured placement is already active.", 409)
        require(balances(db, uid)["balance"] >= COST_FEATURED, "You need 250 points.", 409)
        exp = now() + TTL_FEATURED
        db.query(
            "INSERT INTO ledger VALUES(?,?,?,?,?,?,?)",
            token(),
            uid,
            pid,
            -COST_FEATURED,
            "featured",
            week(),
            now(),
        )
        db.query(
            """INSERT INTO featured(product,expires) VALUES(?,?)
            ON CONFLICT(product) DO UPDATE SET expires=excluded.expires""",
            pid,
            exp,
        )
        return {"ok": True, "expires": exp}


class PreviewPayload(Data):
    bg: str = Field(default="#faf8f5", max_length=16)
    accent: str = Field(default="#ea580c", max_length=16)
    show_watermark: bool = False
    title: str = Field(default="", max_length=48)
    tagline: str = Field(default="", max_length=110)


def active_premium_spots_count(db, ts_now: int | None = None) -> int:
    t = now() if ts_now is None else ts_now
    premium_owners = {
        r["person"]
        for r in db.all("SELECT person FROM subscriptions WHERE plan='premium' AND expires>?", t)
    }
    comp_emails = free_premium_emails()
    if comp_emails:
        for r in db.all("SELECT id,email FROM people"):
            if (r["email"] or "").strip().lower() in comp_emails:
                premium_owners.add(r["id"])
    if not premium_owners:
        return 0
    rows = db.all("SELECT owner FROM listings WHERE status='published'")
    return sum(1 for r in rows if r["owner"] in premium_owners)


def activate_premium_for_user(db, uid: str, days: int = 30):
    ts = now()
    existing = db.one("SELECT plan,expires FROM subscriptions WHERE person=?", uid)
    base = max(ts, int(existing["expires"])) if (existing and existing["plan"] == "premium") else ts
    exp = base + days * 86400
    db.query(
        """INSERT INTO subscriptions(person,plan,expires,updated) VALUES(?,'premium',?,?)
        ON CONFLICT(person) DO UPDATE SET plan='premium',expires=excluded.expires,updated=excluded.updated""",
        uid,
        exp,
        ts,
    )
    return exp


@app.post("/api/billing/razorpay/order")
def create_razorpay_order(req: Request):
    key_id, key_secret = razorpay_creds()
    require(key_id and key_secret, "Razorpay keys are not configured on the server yet.", 503)
    with transaction() as db:
        u = user(db, req)
        if not get_plan(db, u["id"])["is_premium"]:
            require(
                active_premium_spots_count(db) < PREMIUM_SPOT_LIMIT,
                f"All {PREMIUM_SPOT_LIMIT} homepage Premium spots are currently filled. You are on the waitlist until a spot opens.",
                409,
            )
        amount_cents = PREMIUM_PRICE_USD * 100
        receipt = f"rr_{secrets.token_hex(8)}"
        try:
            r = httpx.post(
                "https://api.razorpay.com/v1/orders",
                auth=(key_id, key_secret),
                json={
                    "amount": amount_cents,
                    "currency": "USD",
                    "receipt": receipt,
                    "notes": {"person": u["id"], "plan": "premium"},
                },
                timeout=10,
            )
        except httpx.HTTPError:
            raise HTTPException(503, "Unable to reach Razorpay.")
        require(r.status_code in (200, 201), "Razorpay order creation failed.", 502)
        order = r.json()
        db.query(
            "INSERT INTO payments(id,person,order_id,payment_id,amount_cents,currency,status,created) VALUES(?,?,?,'',?,?,'created',?)",
            token(),
            u["id"],
            order["id"],
            amount_cents,
            "USD",
            now(),
        )
        return {
            "order_id": order["id"],
            "amount": amount_cents,
            "currency": "USD",
            "key_id": key_id,
            "user_name": u["name"],
            "user_email": u["email"],
        }


class RazorpayVerifyPayload(Data):
    razorpay_order_id: str = Field(min_length=4, max_length=120)
    razorpay_payment_id: str = Field(min_length=4, max_length=120)
    razorpay_signature: str = Field(min_length=10, max_length=256)


@app.post("/api/billing/razorpay/verify")
def verify_razorpay_payment(data: RazorpayVerifyPayload, req: Request):
    _, key_secret = razorpay_creds()
    require(key_secret, "Razorpay keys are not configured.", 503)
    msg = f"{data.razorpay_order_id}|{data.razorpay_payment_id}".encode()
    expected = hmac.new(key_secret.encode(), msg, hashlib.sha256).hexdigest()
    require(hmac.compare_digest(expected, data.razorpay_signature), "Invalid payment signature.", 400)
    with transaction() as db:
        uid = user(db, req)["id"]
        pay = db.one(
            "SELECT id,status FROM payments WHERE order_id=? AND person=?",
            data.razorpay_order_id,
            uid,
        )
        require(pay, "Payment order not found.", 404)
        if pay["status"] == "paid":
            return {"ok": True, "expires": get_plan(db, uid)["expires"]}
        db.query(
            "UPDATE payments SET payment_id=?,status='paid' WHERE id=?",
            data.razorpay_payment_id,
            pay["id"],
        )
        exp = activate_premium_for_user(db, uid, 30)
        return {"ok": True, "expires": exp}


@app.post("/api/billing/razorpay/webhook")
async def razorpay_webhook(req: Request):
    secret = os.getenv("RAZORPAY_WEBHOOK_SECRET", "").strip()
    require(secret, "Webhook secret not configured.", 503)
    raw = await req.body()
    sig = req.headers.get("x-razorpay-signature", "")
    expected = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    require(sig and hmac.compare_digest(expected, sig), "Invalid webhook signature.", 400)
    payload = json.loads(raw.decode("utf-8"))
    event = payload.get("event", "")
    if event not in ("payment.captured", "order.paid"):
        return {"ok": True}
    entity = (payload.get("payload") or {}).get("payment", {}).get("entity") or {}
    order_id = entity.get("order_id") or ""
    payment_id = entity.get("id") or ""
    if not order_id:
        return {"ok": True}
    with transaction() as db:
        pay = db.one("SELECT id,person,status FROM payments WHERE order_id=?", order_id)
        if pay and pay["status"] != "paid":
            db.query("UPDATE payments SET payment_id=?,status='paid' WHERE id=?", payment_id, pay["id"])
            activate_premium_for_user(db, pay["person"], 30)
    return {"ok": True}


class RedeemCodePayload(Data):
    code: str = Field(min_length=3, max_length=64)


@app.post("/api/billing/redeem")
def redeem_premium_code(data: RedeemCodePayload, req: Request):
    expected = os.getenv("PREMIUM_TEST_CODE", "").strip()
    require(expected, "Access code redemption is not enabled.", 403)
    require(hmac.compare_digest(data.code.strip(), expected), "Invalid access code.", 403)
    with transaction() as db:
        uid = user(db, req)["id"]
        if not get_plan(db, uid)["is_premium"]:
            require(
                active_premium_spots_count(db) < PREMIUM_SPOT_LIMIT,
                f"All {PREMIUM_SPOT_LIMIT} homepage Premium spots are currently filled. You are on the waitlist until a spot opens.",
                409,
            )
        exp = activate_premium_for_user(db, uid, 30)
        return {"ok": True, "expires": exp}


@app.post("/api/premium/preview/{pid}")
def set_preview_settings(pid: str, data: PreviewPayload, req: Request):
    with transaction() as db:
        uid = user(db, req)["id"]
        require(
            get_plan(db, uid)["is_premium"],
            "Watermark removal and custom social previews are exclusive to Paid Premium.",
            403,
        )
        rec = db.one("SELECT id FROM listings WHERE id=? AND owner=?", pid, uid)
        require(rec, "Product not found.", 404)
        require(HEX_RE.fullmatch(data.bg) and HEX_RE.fullmatch(data.accent), "Use valid hex colors.")
        db.query(
            """INSERT INTO preview_settings(product,bg,accent,show_watermark,updated) VALUES(?,?,?,?,?)
            ON CONFLICT(product) DO UPDATE SET bg=excluded.bg,accent=excluded.accent,show_watermark=excluded.show_watermark,updated=excluded.updated""",
            pid,
            data.bg,
            data.accent,
            1 if data.show_watermark else 0,
            now(),
        )
        db.query(
            """INSERT INTO preview_overrides(product,title,tagline,updated) VALUES(?,?,?,?)
            ON CONFLICT(product) DO UPDATE SET title=excluded.title,tagline=excluded.tagline,updated=excluded.updated""",
            pid,
            data.title.strip()[:48],
            data.tagline.strip()[:110],
            now(),
        )
        return {
            "ok": True,
            "bg": data.bg,
            "accent": data.accent,
            "show_watermark": data.show_watermark,
            "title": data.title.strip()[:48],
            "tagline": data.tagline.strip()[:110],
        }


class AdminPlanPayload(Data):
    email: str = Field(min_length=4, max_length=254)
    plan: str = Field(pattern="^(free|premium)$")
    days: int = Field(default=30, ge=1, le=365)


@app.post("/api/admin/plan")
def admin_set_plan(data: AdminPlanPayload, req: Request):
    with transaction() as db:
        u = user(db, req)
        require(u["admin"], "Admin access required.", 403)
        target = db.one("SELECT id FROM people WHERE email=?", data.email.strip().lower())
        require(target, "Account not found.", 404)
        exp = now() + data.days * 86400 if data.plan == "premium" else 0
        db.query(
            """INSERT INTO subscriptions(person,plan,expires,updated) VALUES(?,?,?,?)
            ON CONFLICT(person) DO UPDATE SET plan=excluded.plan,expires=excluded.expires,updated=excluded.updated""",
            target["id"],
            data.plan,
            exp,
            now(),
        )
        return {"email": data.email.lower(), "plan": data.plan, "expires": exp}


@app.get("/api/admin/overview")
def admin_overview(req: Request):
    with transaction(False) as db:
        u = user(db, req)
        require(u["admin"], "Admin access required.", 403)
        ts = now()
        comp_emails = free_premium_emails()
        people = db.all("SELECT id,email,name,role,admin,joined FROM people ORDER BY joined DESC")
        subs = {r["person"]: r for r in db.all("SELECT person,plan,expires,updated FROM subscriptions")}
        ver_map = {r["product"]: r for r in db.all("SELECT product,method,verified,updated FROM product_verifications")}
        bal_map = {
            r["person"]: int(r["bal"])
            for r in db.all("SELECT person, COALESCE(SUM(amount),0) AS bal FROM ledger GROUP BY person")
        }
        prod_counts = {
            r["owner"]: int(r["n"])
            for r in db.all("SELECT owner, COUNT(*) AS n FROM listings GROUP BY owner")
        }
        users_out = []
        premium_count = 0
        for p in people:
            pid = p["id"]
            sub = subs.get(pid)
            is_comp = (p["email"] or "").strip().lower() in comp_emails
            is_prem = is_comp or bool(sub and sub["plan"] == "premium" and int(sub["expires"]) > ts)
            if is_prem:
                premium_count += 1
            users_out.append({
                "id": pid,
                "name": p["name"],
                "email": p["email"],
                "role": p["role"],
                "admin": bool(p["admin"]),
                "joined": int(p["joined"]),
                "plan": "premium" if is_prem else "free",
                "is_premium": is_prem,
                "is_comped": is_comp,
                "expires": int(sub["expires"]) if (sub and sub["plan"] == "premium") else 0,
                "balance": bal_map.get(pid, 0),
                "products_count": prod_counts.get(pid, 0),
            })
        listings = db.all(
            """SELECT l.id,l.name,l.url,l.category,l.pricing,l.status,l.created,l.published,
                      p.email AS owner_email,p.name AS owner_name
               FROM listings l JOIN people p ON p.id=l.owner
               ORDER BY l.created DESC"""
        )
        products_out = []
        published_count = 0
        verified_count = 0
        for item in listings:
            if item["status"] == "published":
                published_count += 1
            ver = ver_map.get(item["id"])
            is_ver = bool(ver and ver["verified"])
            if is_ver:
                verified_count += 1
            products_out.append({
                **item,
                "is_verified": is_ver,
                "verification_method": ver["method"] if ver else "",
            })
        payments_out = db.all(
            """SELECT pay.id,pay.order_id,pay.payment_id,pay.amount_cents,pay.currency,pay.status,pay.created,
                      p.email AS user_email,p.name AS user_name
               FROM payments pay JOIN people p ON p.id=pay.person
               ORDER BY pay.created DESC LIMIT 100"""
        )
        open_reports = int(db.one("SELECT COUNT(*) AS n FROM reports WHERE status='open'")["n"])
        partner_batches = db.all(
            """SELECT pp.product, l.name AS product_name, p.email AS owner_email,
                      pp.label, pp.status, COUNT(*) AS count
               FROM partner_passes pp
               JOIN listings l ON l.id=pp.product
               JOIN people p ON p.id=pp.owner
               GROUP BY pp.product, l.name, p.email, pp.label, pp.status
               ORDER BY l.name, pp.status"""
        )
        listing_requests = db.all(
            """SELECT lr.product, l.name AS product_name, l.url AS product_url,
                      l.category, l.pricing, p.email AS owner_email, p.name AS owner_name,
                      lr.github_url, lr.linkedin_url, lr.whatsapp, lr.note,
                      lr.verified_company_email, lr.status, lr.created
               FROM listing_requests lr
               JOIN listings l ON l.id=lr.product
               JOIN people p ON p.id=lr.owner
               ORDER BY CASE lr.status WHEN 'pending' THEN 0 ELSE 1 END, lr.created DESC"""
        )
        return {
            "summary": {
                "total_users": len(users_out),
                "premium_users": premium_count,
                "free_users": len(users_out) - premium_count,
                "published_products": published_count,
                "verified_products": verified_count,
                "open_reports": open_reports,
                "paid_orders": sum(1 for pay in payments_out if pay["status"] == "paid"),
                "pending_passes": sum(int(b["count"]) for b in partner_batches if b["status"] == "pending"),
                "pending_requests": sum(1 for r in listing_requests if r["status"] == "pending"),
            },
            "users": users_out,
            "products": products_out,
            "payments": payments_out,
            "partner_batches": partner_batches,
            "listing_requests": listing_requests,
        }


class AdminRejectRequestPayload(Data):
    reason: str = Field(default="Ownership could not be verified.", max_length=400)


@app.post("/api/admin/requests/{pid}/approve")
def admin_approve_listing_request(pid: str, req: Request):
    with transaction() as db:
        u = user(db, req)
        require(u["admin"], "Admin access required.", 403)
        rec = db.one("SELECT id,owner,url FROM listings WHERE id=?", pid)
        require(rec, "Product not found.", 404)
        ts = now()
        db.query("UPDATE listings SET status='published',published=?,reason='' WHERE id=?", ts, pid)
        db.query("UPDATE listing_requests SET status='approved' WHERE product=?", pid)
        existing = db.one("SELECT token FROM product_verifications WHERE product=?", pid)
        tok = existing["token"] if existing else ("rr-" + secrets.token_hex(8))
        db.query(
            """INSERT INTO product_verifications(product,token,method,verified,updated) VALUES(?,?,'admin',1,?)
               ON CONFLICT(product) DO UPDATE SET method='admin',verified=1,updated=excluded.updated""",
            pid, tok, ts,
        )
        links_for(db, pid)
        owner = db.one("SELECT referred_by FROM people WHERE id=?", rec["owner"])
        if owner and owner["referred_by"]:
            award(db, owner["referred_by"], "publish", 10, rec["owner"])
        return {"id": pid, "status": "published", "verified": True}


@app.post("/api/admin/requests/{pid}/reject")
def admin_reject_listing_request(pid: str, data: AdminRejectRequestPayload, req: Request):
    with transaction() as db:
        u = user(db, req)
        require(u["admin"], "Admin access required.", 403)
        cur = db.query(
            "UPDATE listings SET status='rejected',reason=? WHERE id=?",
            data.reason.strip() or "Ownership could not be verified.",
            pid,
        )
        require(cur.rowcount, "Product not found.", 404)
        db.query("UPDATE listing_requests SET status='rejected' WHERE product=?", pid)
        return {"id": pid, "status": "rejected"}


class AdminVerifyPayload(Data):
    verified: bool


@app.post("/api/admin/products/{pid}/verify")
def admin_verify_product(pid: str, data: AdminVerifyPayload, req: Request):
    with transaction() as db:
        u = user(db, req)
        require(u["admin"], "Admin access required.", 403)
        rec = db.one("SELECT id FROM listings WHERE id=?", pid)
        require(rec, "Product not found.", 404)
        existing = db.one("SELECT token FROM product_verifications WHERE product=?", pid)
        tok = existing["token"] if existing else ("rr-" + secrets.token_hex(8))
        db.query(
            """INSERT INTO product_verifications(product,token,method,verified,updated) VALUES(?,?,'admin',?,?)
            ON CONFLICT(product) DO UPDATE SET method='admin',verified=excluded.verified,updated=excluded.updated""",
            pid, tok, 1 if data.verified else 0, now(),
        )
        return {"id": pid, "verified": data.verified}


class AdminStatusPayload(Data):
    status: str = Field(pattern="^(published|suspended)$")


@app.post("/api/admin/products/{pid}/status")
def admin_set_product_status(pid: str, data: AdminStatusPayload, req: Request):
    with transaction() as db:
        u = user(db, req)
        require(u["admin"], "Admin access required.", 403)
        cur = db.query("UPDATE listings SET status=? WHERE id=?", data.status, pid)
        require(cur.rowcount, "Product not found.", 404)
        return {"id": pid, "status": data.status}


COST_PARTNER_PASS = 250


class PartnerPassSubmit(Data):
    label: str = Field(default="2-day Pro pass", min_length=3, max_length=60)
    codes: str = Field(min_length=3, max_length=4000)


@app.post("/api/partner-passes/{pid}")
def submit_partner_passes(pid: str, data: PartnerPassSubmit, req: Request):
    with transaction() as db:
        u = user(db, req)
        rec = db.one(
            "SELECT id,owner,pricing,status FROM listings WHERE id=? AND owner=? AND status='published'",
            pid,
            u["id"],
        )
        require(rec, "Published product not found.", 404)
        require(
            rec["pricing"] in ("Paid", "Freemium"),
            "Partner passes are only for Paid or Freemium products.",
            400,
        )
        ver = db.one("SELECT verified FROM product_verifications WHERE product=?", pid)
        require(
            ver and ver["verified"],
            "Verify product ownership first before submitting partner passes.",
            403,
        )
        raw_parts = [c.strip() for c in re.split(r"[\r\n,]+", data.codes) if c.strip()]
        unique_codes = []
        seen = set()
        for code in raw_parts:
            require(3 <= len(code) <= 64, "Each code must be between 3 and 64 characters.")
            if code not in seen:
                seen.add(code)
                unique_codes.append(code)
        require(5 <= len(unique_codes) <= 50, "Submit between 5 and 50 unique single-use codes.")
        ts = now()
        label = data.label.strip()
        for code in unique_codes:
            db.query(
                "INSERT INTO partner_passes(id,product,owner,label,code,status,claimed_by,claimed_at,created) VALUES(?,?,?,?,?,'pending',NULL,NULL,?)",
                token(),
                pid,
                u["id"],
                label,
                code,
                ts,
            )
        return {"added": len(unique_codes), "status": "pending", "label": label}


@app.get("/api/partner-passes")
def list_partner_passes(req: Request):
    with transaction(False) as db:
        u = user(db, req, mandatory=False)
        available = db.all(
            """SELECT pp.product AS product_id, l.name AS product_name, l.logo AS product_logo,
                      l.url AS product_url, l.category, l.pricing, pp.label,
                      COUNT(*) AS available_count
               FROM partner_passes pp
               JOIN listings l ON l.id=pp.product
               WHERE pp.status='available' AND l.status='published'
               GROUP BY pp.product, l.name, l.logo, l.url, l.category, l.pricing, pp.label
               ORDER BY COUNT(*) DESC, l.name"""
        )
        my_claims = []
        if u:
            my_claims = db.all(
                """SELECT pp.id, pp.product AS product_id, l.name AS product_name,
                          l.url AS product_url, pp.label, pp.code, pp.claimed_at
                   FROM partner_passes pp
                   JOIN listings l ON l.id=pp.product
                   WHERE pp.claimed_by=?
                   ORDER BY pp.claimed_at DESC""",
                u["id"],
            )
        return {"available": available, "my_claims": my_claims, "cost": COST_PARTNER_PASS}


@app.post("/api/rewards/partner-pass/{pid}")
def redeem_partner_pass(pid: str, req: Request):
    with transaction() as db:
        u = user(db, req)
        uid = u["id"]
        already = db.one(
            "SELECT id FROM partner_passes WHERE product=? AND claimed_by=?",
            pid,
            uid,
        )
        require(not already, "You already claimed a pass for this product.", 409)
        require(balances(db, uid)["balance"] >= COST_PARTNER_PASS, "You need 250 points.", 409)
        pass_row = db.one(
            "SELECT id,label,code FROM partner_passes WHERE product=? AND status='available' ORDER BY created ASC LIMIT 1",
            pid,
        )
        require(pass_row, "No passes are currently available for this product.", 404)
        ts = now()
        db.query(
            "UPDATE partner_passes SET status='claimed', claimed_by=?, claimed_at=? WHERE id=?",
            uid,
            ts,
            pass_row["id"],
        )
        db.query(
            "INSERT INTO ledger VALUES(?,?,?,?,?,?,?)",
            "partner_pass:" + uid + ":" + pass_row["id"],
            uid,
            pid,
            -COST_PARTNER_PASS,
            "partner_pass",
            week(),
            ts,
        )
        return {
            "id": pass_row["id"],
            "product_id": pid,
            "label": pass_row["label"],
            "code": pass_row["code"],
            "claimed_at": ts,
        }


@app.post("/api/admin/partner-passes/{pid}/approve")
def admin_approve_partner_passes(pid: str, req: Request):
    with transaction() as db:
        u = user(db, req)
        require(u["admin"], "Admin access required.", 403)
        rec = db.one("SELECT id,owner FROM listings WHERE id=?", pid)
        require(rec, "Product not found.", 404)
        res = db.query(
            "UPDATE partner_passes SET status='available' WHERE product=? AND status='pending'",
            pid,
        )
        require(res.rowcount, "No pending passes for this product.", 400)
        # Grant founder 48h of Advanced Analytics free + 5 bonus points once per product
        ts = now()
        existing = db.one("SELECT expires FROM unlocks WHERE person=?", rec["owner"])
        base = max(ts, int(existing["expires"])) if existing else ts
        exp = base + TTL_ANALYTICS
        db.query(
            """INSERT INTO unlocks(person,expires) VALUES(?,?)
            ON CONFLICT(person) DO UPDATE SET expires=excluded.expires""",
            rec["owner"],
            exp,
        )
        bonus_dedupe = "partner_pass_bonus:" + pid
        if not db.one("SELECT 1 FROM ledger WHERE dedupe=?", bonus_dedupe):
            db.query(
                "INSERT INTO ledger VALUES(?,?,?,?,?,?,?)",
                bonus_dedupe,
                rec["owner"],
                pid,
                5,
                "coupon_bonus",
                week(),
                ts,
            )
        return {"approved": res.rowcount, "analytics_until": exp, "bonus_points": 5}


@app.post("/api/admin/partner-passes/{pid}/disable")
def admin_disable_partner_passes(pid: str, req: Request):
    with transaction() as db:
        u = user(db, req)
        require(u["admin"], "Admin access required.", 403)
        res = db.query(
            "UPDATE partner_passes SET status='disabled' WHERE product=? AND status IN ('pending','available')",
            pid,
        )
        return {"disabled": res.rowcount}


def render_product_html(pid: str, req: Request, ref_code: str = "", ref_src: str = ""):
    with transaction(False) as db:
        p = live(db, pid)
        plan = get_plan(db, p["owner"])
        ov = db.one("SELECT title,tagline FROM preview_overrides WHERE product=?", pid) if plan["is_premium"] else None
        ps = db.one("SELECT bg,accent,show_watermark,updated FROM preview_settings WHERE product=?", pid) if plan["is_premium"] else None
    raw_title = (ov["title"] if (ov and ov["title"]) else p["name"])
    raw_desc = (ov["tagline"] if (ov and ov["tagline"]) else p["tagline"])
    show_wm = False if (plan["is_premium"] and not ps) else not (plan["is_premium"] and ps and not ps["show_watermark"])
    title = html.escape(raw_title + (" • RankRush" if show_wm else ""))
    desc = html.escape(raw_desc)
    ver_src = f"{ps['bg'] if ps else ''}:{ps['accent'] if ps else ''}:{ps['updated'] if ps else 0}:{1 if show_wm else 0}:{raw_title}:{raw_desc}"
    img_ver = hashlib.sha1(ver_src.encode("utf8")).hexdigest()[:10]
    img_url = f"{ORIGIN}/preview/{pid}.jpg?v={img_ver}"
    page_url = f"{ORIGIN}/r/{html.escape(ref_code)}" if ref_code else f"{ORIGIN}/p/{pid}"
    meta_extra = (
        f'<meta name="rr-pid" content="{html.escape(pid)}"/>'
        f'<meta name="rr-ref" content="{html.escape(ref_code)}"/>'
        f'<meta name="rr-src" content="{html.escape(ref_src)}"/>'
        if ref_code
        else ""
    )
    tags = (
        f'<meta property="og:type" content="website"/>'
        f'<meta property="og:url" content="{page_url}"/>'
        f'<meta property="og:title" content="{title}"/>'
        f'<meta property="og:description" content="{desc}"/>'
        f'<meta property="og:image" content="{img_url}"/>'
        f'<meta property="og:image:type" content="image/jpeg"/>'
        f'<meta property="og:image:width" content="1200"/>'
        f'<meta property="og:image:height" content="630"/>'
        '<meta name="twitter:card" content="summary_large_image"/>'
        f'<meta name="twitter:title" content="{title}"/>'
        f'<meta name="twitter:description" content="{desc}"/>'
        f'<meta name="twitter:image" content="{img_url}"/>'
        f"{meta_extra}"
    )
    resp = HTMLResponse(
        (OUT / "index.html")
        .read_text(encoding="utf8")
        .replace("</head>", tags + "</head>")
    )
    ref_hdr = req.headers.get("referer", "")
    if detect_platform(ref_hdr):
        cookie(resp, "rr_ref", ref_hdr[:300], 300)
    return resp


@app.get("/", response_class=HTMLResponse)
def home_or_custom_domain(req: Request):
    host = (req.headers.get("host") or "").split(":")[0].lower()
    primary_host = (urlparse(ORIGIN).hostname or "").lower()
    if host and host != primary_host:
        with transaction(False) as db:
            dom = db.one("SELECT product FROM custom_domains WHERE domain=? AND verified=1", host)
        if dom:
            return render_product_html(dom["product"], req)
    return HTMLResponse((OUT / "index.html").read_text(encoding="utf8"))


@app.get("/today", response_class=HTMLResponse)
def today_page():
    return HTMLResponse((OUT / "index.html").read_text(encoding="utf8"))


@app.get("/dashboard", response_class=HTMLResponse)
def dashboard_page():
    return HTMLResponse((OUT / "index.html").read_text(encoding="utf8"))


@app.get("/p/{pid}", response_class=HTMLResponse)
def product_page(pid: str, req: Request):
    return render_product_html(pid, req)


@app.get("/r/{code}", response_class=HTMLResponse)
def short_referral_page(code: str, req: Request):
    with transaction(False) as db:
        link = db.one("SELECT product,channel,code FROM links WHERE code=?", code)
        require(link, "Referral link not found.", 404)
    src = "" if link["channel"] == "generic" else link["channel"]
    return render_product_html(link["product"], req, ref_code=link["code"], ref_src=src)


@app.get("/preview/{pid}.jpg")
def branded(pid: str):
    import base64
    import textwrap
    from io import BytesIO
    from PIL import Image, ImageDraw, ImageFont

    with transaction(False) as db:
        p = live(db, pid)
        plan = get_plan(db, p["owner"])
        ps = db.one("SELECT bg,accent,show_watermark FROM preview_settings WHERE product=?", pid)
        ov = db.one("SELECT title,tagline FROM preview_overrides WHERE product=?", pid) if plan["is_premium"] else None
    show_wm = False if (plan["is_premium"] and not ps) else not (plan["is_premium"] and ps and not ps["show_watermark"])
    disp_name = (ov["title"] if (ov and ov["title"]) else p["name"])
    disp_tag = (ov["tagline"] if (ov and ov["tagline"]) else p["tagline"])
    # For Paid Premium, always render server-side with wrapped text and clean layout.
    if plan["is_premium"]:
        bg_hex = ps["bg"] if (ps and HEX_RE.fullmatch(ps["bg"])) else "#fafaf8"
        accent_hex = ps["accent"] if (ps and HEX_RE.fullmatch(ps["accent"])) else "#b64500"
        hex_clean = bg_hex.lstrip("#")
        lum = (
            int(hex_clean[0:2], 16) * 299
            + int(hex_clean[2:4], 16) * 587
            + int(hex_clean[4:6], 16) * 114
        ) / 1000
        fg_title = "#17150f" if lum > 155 else "#ffffff"
        fg_desc = "#5c584d" if lum > 155 else "#cbd5e1"
        try:
            canvas = Image.new("RGB", (1200, 630), bg_hex)
            draw = ImageDraw.Draw(canvas)
            draw.rectangle([0, 0, 1200, 10], fill=accent_hex)
            logo_bytes = base64.b64decode(p["logo"].split(",")[1])
            shot_bytes = base64.b64decode(p["shot"].split(",")[1])
            with Image.open(BytesIO(logo_bytes)) as lg:
                lg = lg.convert("RGB")
                lg.thumbnail((88, 88))
                canvas.paste(lg, (60, 64))
            with Image.open(BytesIO(shot_bytes)) as sh:
                sh = sh.convert("RGB")
                sh.thumbnail((520, 480))
                canvas.paste(sh, (890 - sh.width // 2, 320 - sh.height // 2))
            font_lg = ImageFont.load_default(size=44)
            font_md = ImageFont.load_default(size=24)
            title_lines = textwrap.wrap(disp_name, width=20)[:2]
            ty = 185
            for line in title_lines:
                draw.text((60, ty), line, fill=fg_title, font=font_lg)
                ty += 54
            tag_lines = textwrap.wrap(disp_tag, width=32)[:4]
            dy = ty + 16
            for i, line in enumerate(tag_lines):
                if i == 3 and len(" ".join(tag_lines)) < len(disp_tag):
                    line = line.rstrip(" .") + "..."
                draw.text((60, dy), line, fill=fg_desc, font=font_md)
                dy += 34
            if show_wm:
                draw.text((60, 548), "RankRush", fill=accent_hex, font=font_md)
            out = BytesIO()
            canvas.save(out, "JPEG", quality=84, optimize=True)
            return Response(
                out.getvalue(),
                media_type="image/jpeg",
                headers={"Cache-Control": "public, max-age=60"},
            )
        except Exception:
            pass
    return Response(
        base64.b64decode(p["preview"].split(",")[1]),
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=3600"},
    )


if OUT.is_dir():
    app.mount("/", StaticFiles(directory=OUT, html=True))
