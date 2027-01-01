"""Isolated SQLite checks for instant publishing and moderation."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import app as web, storage

JPEG = "data:image/jpeg;base64,/9j/2Q=="
PRODUCT = dict(name="Example", tagline="A useful example website", description="An example product for this test.", category="Productivity", pricing="Free", url="https://example.org", logo=JPEG, shot=JPEG, preview=JPEG, submit=True)


class Journey(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        for obj, key, value in [
            (storage, "DSN", ""),
            (storage, "LOCAL", Path(temp.name) / "test.sqlite3"),
            (web, "SUPA", ""),
            (web, "PUBLIC", ""),
            (web, "codes", {}),
            (web, "visit_buckets", {}),
            (web, "publish_buckets", {}),
        ]:
            mocked = patch.object(obj, key, value)
            mocked.start()
            self.addCleanup(mocked.stop)
        with storage.transaction(init=True):
            pass
        mocked = patch.object(web, "fetch", side_effect=lambda url, limit: (url, "text/html", b"<title>Example</title>"))
        mocked.start()
        self.addCleanup(mocked.stop)

    def client(self):
        c = TestClient(web.app, base_url=web.ORIGIN, headers={"origin": web.ORIGIN, "x-rankrush": "1"})
        self.addCleanup(c.close)
        self.state(c)
        return c

    def state(self, c):
        r = c.get("/api/state")
        self.assertEqual(r.status_code, 200)
        return r.json()

    def post(self, c, path, payload=None, status=200):
        r = c.post("/api/" + path, json=payload or {})
        self.assertEqual(r.status_code, status, r.text[:250])
        return r.json()

    def login(self, c, name):
        mail = name + "@example.org"
        with patch("builtins.print"):
            self.post(c, "code", {"email": mail})
        data = dict(email=mail, code=web.codes[mail][0], name=name, role="Student")
        self.post(c, "login", data)
        self.post(c, "login", data, 401)
        return c

    def test_login_and_boundaries(self):
        c = self.client()
        self.post(c, "products", PRODUCT, 401)
        self.post(c, "metadata", {"url": "https://example.org"}, 401)
        self.post(c, "login", {"email": "bad@example.org", "code": "123456"}, 401)
        self.assertEqual(c.post("/api/code", headers={"origin": "https://example.org"}).status_code, 403)
        self.login(c, "local")
        self.post(c, "products", dict(PRODUCT, url="http://example.org"), 400)
        self.post(c, "products", dict(PRODUCT, preview="data:image/jpeg;base64,AA=="), 400)
        self.post(c, "logout")
        self.assertIsNone(self.state(c)["user"])

    def test_instant_publish_duplicate_and_migration(self):
        builder = self.login(self.client(), "builder")
        pid = self.post(builder, "products", dict(PRODUCT, submit=False))["id"]
        self.assertEqual(self.state(builder)["mine"][0]["status"], "draft")
        self.assertFalse(self.state(builder)["mine"][0]["links"])
        self.post(builder, "products", dict(PRODUCT, id=pid))
        mine = self.state(builder)["mine"][0]
        self.assertEqual(mine["status"], "published")
        self.assertEqual(len(mine["links"]), 5)
        self.assertEqual(self.state(builder)["products"][0]["id"], pid)
        self.post(builder, "products", dict(PRODUCT, url="https://www.example.org/?ref=1"), 409)
        self.post(builder, "products", dict(PRODUCT, id=pid), 409)
        self.assertIn("og:image", builder.get("/p/" + pid).text)
        with storage.transaction() as db:
            db.query("UPDATE listings SET status='under_review',published=NULL WHERE id=?", pid)
            db.query("DELETE FROM links WHERE product=?", pid)
            before = db.one("SELECT COUNT(*) AS n FROM ledger")["n"]
            web.migrate_pending(db)
            web.migrate_pending(db)
            self.assertEqual(db.one("SELECT status FROM listings WHERE id=?", pid)["status"], "published")
            self.assertEqual(db.one("SELECT COUNT(*) AS n FROM links WHERE product=?", pid)["n"], 5)
            self.assertEqual(db.one("SELECT COUNT(*) AS n FROM ledger")["n"], before)

    def test_unavailable_website_cannot_publish(self):
        c = self.login(self.client(), "unavailable")
        with patch.object(web, "fetch", side_effect=web.FetchError("Website is unavailable.")):
            self.post(c, "products", PRODUCT, 400)
        self.assertFalse(self.state(c)["mine"])

    def test_referrals_rankings_reviews_rewards_and_reports(self):
        owner = self.login(self.client(), "owner")
        other = self.login(self.client(), "other")
        pid = self.post(owner, "products", PRODUCT)["id"]
        second = self.post(other, "products", dict(PRODUCT, name="Second", url="https://second.example.org"))["id"]
        links = {i["channel"]: i["code"] for i in self.state(owner)["mine"][0]["links"]}
        visit = "visit/" + pid
        self.assertEqual(self.post(owner, visit, {"code": links["x"]})["points"], 0)
        guest = self.client()
        self.assertEqual(self.post(guest, visit, {"code": "bad"})["points"], 0)
        self.assertEqual(self.post(guest, visit, {"code": links["x"]})["points"], 3)
        self.assertEqual(self.post(guest, visit, {"code": links["linkedin"]})["points"], 0)
        bot = self.client()
        bot.headers["user-agent"] = "Twitterbot"
        self.assertEqual(self.post(bot, visit, {"code": links["x"]})["points"], 0)
        rows = self.state(owner)["products"]
        top = next(p for p in rows if p["id"] == pid)
        lower = next(p for p in rows if p["id"] == second)
        self.assertEqual((top["rank"], top["next_points"], top["top_points"]), (1, 0, 0))
        self.assertEqual((lower["rank"], lower["next_points"], lower["top_points"]), (2, 4, 4))
        self.login(guest, "visitor")
        self.assertEqual(self.state(owner)["stats"]["balance"], 8)
        self.post(guest, "products", dict(PRODUCT, name="Third", url="https://third.example.org"))
        self.assertEqual(self.state(owner)["stats"]["balance"], 18)
        self.post(guest, "products", dict(PRODUCT, name="Fourth", url="https://fourth.example.org"))
        self.assertEqual(self.state(owner)["stats"]["balance"], 18)
        self.post(guest, "review/" + pid, {"rating": 5, "body": "Helpful."})
        self.assertEqual(next(p for p in self.state(owner)["products"] if p["id"] == pid)["stars"], 5)
        self.post(owner, "report/" + pid, {"reason": "This is my own listing."}, 403)
        self.post(guest, "report/" + pid, {"reason": "This product appears suspicious."})
        self.assertFalse(self.state(owner)["queue"])
        with storage.transaction() as db:
            db.query("UPDATE people SET admin=1 WHERE email='other@example.org'")
        self.assertEqual(self.state(other)["queue"][0]["id"], pid)
        self.post(other, "moderate/" + pid, {"action": "dismiss", "reason": "Listing is valid."})
        self.assertFalse(self.state(other)["queue"])
        self.post(guest, "report/" + pid, {"reason": "A new suspicious detail."})
        self.post(other, "moderate/" + pid, {"action": "hide", "reason": "Confirmed suspicious."})
        self.assertEqual(guest.get("/api/product/" + pid).status_code, 404)
        self.assertEqual(self.state(owner)["mine"][0]["status"], "suspended")
        self.assertEqual(self.state(owner)["stats"]["balance"], 18)
        self.post(owner, "analytics", status=409)
        other_links = {i["channel"]: i["code"] for i in self.state(other)["mine"][0]["links"]}
        for _ in range(25):
            self.assertEqual(self.post(self.client(), "visit/" + second, {"code": other_links["generic"]})["points"], 2)
        before = self.state(other)
        self.post(other, "analytics")
        after = self.state(other)
        self.assertEqual(after["stats"]["balance"], before["stats"]["balance"] - 50)
        self.assertEqual(after["stats"]["lifetime"], before["stats"]["lifetime"])
        self.assertEqual(next(p for p in after["products"] if p["id"] == second)["points"], next(p for p in before["products"] if p["id"] == second)["points"])
        self.assertIn("sources", after["mine"][0])
        with patch.object(web, "now", return_value=web.now() + 172801):
            self.login(other, "other")
            self.assertNotIn("sources", self.state(other)["mine"][0])

    def test_metadata_and_supabase_boundary(self):
        c = self.login(self.client(), "lookup")
        with patch.object(web, "inspect", return_value={"name": "Example", "description": "Found"}) as lookup:
            self.assertEqual(self.post(c, "metadata", {"url": "https://example.org"})["name"], "Example")
            lookup.assert_called_once()
        with patch.object(web, "SUPA", "https://example.org"), patch.object(web, "PUBLIC", "sb_publishable_example"), patch.object(web.httpx, "get") as lookup:
            self.post(c, "code", {"email": "test@example.org"}, 403)
            lookup.return_value.status_code = 401
            self.post(c, "login", {"access": "invalid"}, 401)
            lookup.return_value.status_code = 200
            lookup.return_value.json.return_value = {"email": "hosted@example.org", "id": "hosted"}
            self.post(c, "login", {"access": "fake"}, 403)

    def test_rank_gaps_and_ties(self):
        c = self.login(self.client(), "ranker")
        uid = self.state(c)["user"]["id"]
        with storage.transaction() as db:
            db.query(
                "INSERT INTO subscriptions(person,plan,expires,updated) VALUES(?,'premium',?,?)",
                uid, web.now() + 86400 * 30, web.now(),
            )
        ids = []
        for n, score in enumerate((500, 350, 300)):
            pid = self.post(c, "products", dict(PRODUCT, name=f"Rank {n}", url=f"https://rank{n}.example.org"))["id"]
            ids.append(pid)
            with storage.transaction() as db:
                db.query("INSERT INTO ledger VALUES(?,?,?,?,?,?,?)", f"rank:{n}", uid, pid, score, "visit", web.week(), web.now())
        rows = {row["id"]: row for row in self.state(c)["products"]}
        self.assertEqual((rows[ids[2]]["rank"], rows[ids[2]]["next_points"], rows[ids[2]]["top_points"]), (3, 51, 201))
        self.assertEqual((rows[ids[1]]["rank"], rows[ids[1]]["next_points"], rows[ids[1]]["top_points"]), (2, 151, 151))
        with storage.transaction() as db:
            db.query("UPDATE ledger SET amount=500 WHERE dedupe='rank:1'")
        rows = {row["id"]: row for row in self.state(c)["products"]}
        self.assertEqual((rows[ids[0]]["rank"], rows[ids[0]]["next_points"], rows[ids[0]]["top_points"]), (1, 0, 0))
        self.assertEqual((rows[ids[1]]["rank"], rows[ids[1]]["next_points"], rows[ids[1]]["top_points"]), (1, 0, 0))
        self.assertEqual((rows[ids[2]]["rank"], rows[ids[2]]["next_points"], rows[ids[2]]["top_points"]), (3, 201, 201))

    def test_timeframes_live_stats_and_spam_protection(self):
        owner = self.login(self.client(), "statsowner")
        p1 = self.post(owner, "products", dict(PRODUCT, name="Alpha", url="https://alpha.example.org"))["id"]
        p2 = self.post(owner, "products", dict(PRODUCT, name="Beta", url="https://beta.example.org"))["id"]
        links1 = {i["channel"]: i["code"] for i in self.state(owner)["mine"][0 if self.state(owner)["mine"][0]["id"] == p1 else 1]["links"]}
        owner_id = self.state(owner)["user"]["id"]
        # Seed historical (last week / old) points for p2 so all-time != weekly != today.
        with storage.transaction() as db:
            old_ts = web.now() - 86400 * 10
            db.query("INSERT INTO ledger VALUES(?,?,?,?,?,?,?)", "hist:p2", owner_id, p2, 20, "visit", "2020-01-06", old_ts)
        # Validated visit today on p1 earns 3 pts (2 visit + 1 share).
        guest = self.client()
        self.assertEqual(self.post(guest, "visit/" + p1, {"code": links1["x"]})["points"], 3)
        # Duplicate visit in same week earns 0.
        self.assertEqual(self.post(guest, "visit/" + p1, {"code": links1["x"]})["points"], 0)
        # Expanded bot filter blocks scrapers and empty UAs.
        for ua in ("curl/8.4.0", "python-requests/2.31", "short"):
            bot = self.client()
            bot.headers["user-agent"] = ua
            self.assertEqual(self.post(bot, "visit/" + p1, {"code": links1["generic"]})["points"], 0)
        st = self.state(owner)
        by_id = {p["id"]: p for p in st["products"]}
        # All-time leader is p2 (20 pts); weekly & today leader is p1 (3 pts).
        self.assertEqual(by_id[p2]["rank_all"], 1)
        self.assertEqual(by_id[p1]["rank_week"], 1)
        self.assertEqual(by_id[p1]["rank_today"], 1)
        self.assertEqual(st["claim_top"]["all"], 21)
        self.assertEqual(st["claim_top"]["weekly"], 4)
        self.assertEqual(st["claim_top"]["today"], 4)
        self.assertEqual(st["live"]["products_count"], 2)
        self.assertGreaterEqual(st["live"]["online_now"], 1)
        self.assertGreaterEqual(st["live"]["visitors_total"], 1)
        self.assertGreaterEqual(st["live"]["points_today"], 3)
        self.assertTrue(len(st["recent_events"]) >= 1)
        # Automated spam screening blocks repetitive/link-stuffed descriptions.
        spam_desc = " ".join(["https://spam.example.org/" + str(i) for i in range(6)])
        self.post(owner, "products", dict(PRODUCT, name="Spam", url="https://spam1.example.org", description=spam_desc), 400)
        self.post(owner, "products", dict(PRODUCT, name="Repeat", url="https://spam2.example.org", description="aaaaaaaaaaaaaaaaaaaa"), 400)
        # Detail endpoint returns live counters.
        detail = owner.get("/api/product/" + p1).json()
        self.assertEqual(detail["points_today"], 3)
        self.assertEqual(detail["visitors"], 1)

    def test_single_link_free_limit_rewards_and_premium(self):
        # 1. Free listing limit = 2 active products per builder
        founder = self.login(self.client(), "limitfounder")
        p1 = self.post(founder, "products", dict(PRODUCT, name="Prod One", url="https://one.example.org"))["id"]
        p2 = self.post(founder, "products", dict(PRODUCT, name="Prod Two", url="https://two.example.org"))["id"]
        self.post(founder, "products", dict(PRODUCT, name="Prod Three", url="https://three.example.org"), 403)

        # Draft is still allowed beyond 2? Actually publishing is blocked at 2 active!
        draft_id = self.post(founder, "products", dict(PRODUCT, name="Draft Three", url="https://draft3.example.org", submit=False))["id"]
        self.post(founder, "products", dict(PRODUCT, id=draft_id, name="Draft Three", url="https://draft3.example.org", submit=True), 403)

        # 2. Single primary referral link + automatic referrer platform detection & src param
        mine_p1 = next(item for item in self.state(founder)["mine"] if item["id"] == p1)
        primary_code = mine_p1["primary_code"]
        self.assertTrue(primary_code)
        # Visit via single link with Reddit referrer -> auto-detected as reddit (+2 visit + +1 share = 3)
        g_reddit = self.client()
        r1 = self.post(g_reddit, "visit/" + p1, {"code": primary_code, "referrer": "https://www.reddit.com/r/SideProject"})
        self.assertEqual((r1["points"], r1["channel"]), (3, "reddit"))
        # Visit via single link with built-in src=linkedin -> (+2 visit + +1 share = 3)
        g_li = self.client()
        r2 = self.post(g_li, "visit/" + p1, {"code": primary_code, "src": "linkedin"})
        self.assertEqual((r2["points"], r2["channel"]), (3, "linkedin"))
        # Outbound click deduplicated per device/day and attributes channel
        self.post(g_reddit, "out/" + p1, {"code": primary_code, "referrer": "https://www.reddit.com/r/SideProject"})
        self.post(g_reddit, "out/" + p1, {"code": primary_code, "referrer": "https://www.reddit.com/r/SideProject"})
        self.assertEqual(self.state(founder)["builder_totals"]["clicks"], 1)
        # Builder-wide totals summed across products
        self.assertEqual(self.state(founder)["builder_totals"]["visitors"], 2)

        # 3. Free accounts cannot remove watermark (money-only)
        self.post(founder, "premium/preview/" + p1, {"bg": "#ffffff", "accent": "#111111", "show_watermark": False}, 403)
        # Analytics endpoint gated until unlocked or Premium
        self.assertEqual(founder.get("/api/analytics/" + p1).status_code, 403)

        # 4. Seed enough points to test 50-pt Analytics, 100-pt Customize, and 250-pt Featured rewards
        uid = self.state(founder)["user"]["id"]
        with storage.transaction() as db:
            db.query("INSERT INTO ledger VALUES(?,?,?,?,?,?,?)", "bonus:seed", uid, p1, 400, "visit", web.week(), web.now())
        before_rank_pts = next(r for r in self.state(founder)["products"] if r["id"] == p1)["points"]
        # 50-pt analytics unlock
        self.post(founder, "analytics")
        an = founder.get("/api/analytics/" + p1)
        self.assertEqual(an.status_code, 200)
        an_data = an.json()
        self.assertEqual(an_data["unique_visitors"], 2)
        self.assertEqual(an_data["website_clicks"], 1)
        self.assertEqual(an_data["conversion_rate"], 50.0)
        self.assertTrue(len(an_data["peak_hours"]) == 24)
        self.assertTrue(len(an_data["ranking_history"]) >= 1)
        # 100-pt card customization unlock & save
        self.post(founder, "rewards/customize/" + p1)
        self.post(founder, "card-style/" + p1, {
            "bg_color": "#fff7ed",
            "bg_end": "#ffedd5",
            "glow_border": True,
            "cta_label": "Try Now",
            "offer_code": "LAUNCH20",
            "offer_text": "20% off",
            "banner_url": "https://example.org/banner.png",
            "demo_url": "https://example.org/demo.mp4",
            "extra_shots": ["https://example.org/s1.png"],
        })
        # 250-pt featured placement (separate strip, does not reduce weekly points!)
        self.post(founder, "rewards/featured/" + p1)
        st = self.state(founder)
        self.assertEqual(st["stats"]["balance"], 6)  # 406 - 50 - 100 - 250 = 6
        self.assertEqual(next(r for r in st["products"] if r["id"] == p1)["points"], before_rank_pts)
        self.assertEqual(len(st["featured"]), 1)
        self.assertEqual(st["featured"][0]["id"], p1)
        self.assertEqual(st["featured"][0]["card_style"]["offer_code"], "LAUNCH20")

        # 5. Admin grants Paid Premium -> unlocks unlimited listings, custom domain, watermark removal
        admin = self.login(self.client(), "adminboss")
        with storage.transaction() as db:
            db.query("UPDATE people SET admin=1 WHERE email='adminboss@example.org'")
        self.post(admin, "admin/plan", {"email": "limitfounder@example.org", "plan": "premium", "days": 30})
        # Can now publish a 3rd product!
        p3 = self.post(founder, "products", dict(PRODUCT, id=draft_id, name="Draft Three", url="https://draft3.example.org", submit=True))["id"]
        self.assertEqual(p3, draft_id)
        # Can remove watermark & customize preview
        self.post(founder, "premium/preview/" + p1, {"bg": "#ffffff", "accent": "#ea580c", "show_watermark": False})
        preview_resp = founder.get("/preview/" + p1 + ".jpg")
        self.assertEqual(preview_resp.status_code, 200)
        self.assertTrue(preview_resp.content.startswith(b"\xff\xd8"))
        # Analytics stays accessible via Premium
        self.assertTrue(founder.get("/api/analytics/" + p1).json()["via_premium"])

    def test_razorpay_dns_verify_preview_override_and_premium_rails(self):
        import hashlib, hmac, json
        founder = self.login(self.client(), "rzpuser")
        p1 = self.post(founder, "products", dict(PRODUCT, name="RailApp", url="https://railapp.example.org"))["id"]
        # Without Razorpay keys configured -> 503
        with patch.dict("os.environ", {"RAZORPAY_KEY_ID": "", "RAZORPAY_KEY_SECRET": ""}):
            self.post(founder, "billing/razorpay/order", {}, 503)
        # With Razorpay keys configured -> create order + verify signature + webhook
        with patch.dict("os.environ", {"RAZORPAY_KEY_ID": "rzp_test_123", "RAZORPAY_KEY_SECRET": "sec_123", "RAZORPAY_WEBHOOK_SECRET": "whsec_123"}):
            with patch.object(web.httpx, "post") as mock_rzp:
                mock_rzp.return_value.status_code = 200
                mock_rzp.return_value.json.return_value = {"id": "order_test_001"}
                order = self.post(founder, "billing/razorpay/order", {})
                self.assertEqual(order["order_id"], "order_test_001")
                self.assertEqual(order["amount"], 2900)
                self.assertEqual(order["currency"], "USD")
            sig = hmac.new(b"sec_123", b"order_test_001|pay_test_001", hashlib.sha256).hexdigest()
            self.post(founder, "billing/razorpay/verify", {"razorpay_order_id": "order_test_001", "razorpay_payment_id": "pay_test_001", "razorpay_signature": "bad_signature_1234"}, 400)
            res = self.post(founder, "billing/razorpay/verify", {"razorpay_order_id": "order_test_001", "razorpay_payment_id": "pay_test_001", "razorpay_signature": sig})
            self.assertTrue(res["ok"])
            # Webhook idempotency check
            wh_body = json.dumps({"event": "payment.captured", "payload": {"payment": {"entity": {"order_id": "order_test_001", "id": "pay_test_001"}}}}).encode()
            wh_sig = hmac.new(b"whsec_123", wh_body, hashlib.sha256).hexdigest()
            wh_resp = founder.post("/api/billing/razorpay/webhook", content=wh_body, headers={"x-razorpay-signature": wh_sig})
            self.assertEqual(wh_resp.status_code, 200)
        # Paid Premium user now appears in homepage premium_spots!
        st = self.state(founder)
        self.assertTrue(st["plan"]["is_premium"])
        self.assertEqual(len(st["premium_spots"]), 1)
        self.assertEqual(st["premium_spots"][0]["id"], p1)
        # Unused custom domain DNS endpoints removed (falls through to static GET mount -> 405)
        self.post(founder, "premium/domain/" + p1, {"domain": "app.railapp.example.org"}, 405)
        self.post(founder, "premium/domain/" + p1 + "/verify", {}, 405)
        # 12-spot capacity check blocks non-premium checkout when full
        waitlist_user = self.login(self.client(), "waitlistuser")
        with patch.object(web, "PREMIUM_SPOT_LIMIT", 1), patch.dict("os.environ", {"PREMIUM_TEST_CODE": "RANK-TEST-30"}):
            self.post(waitlist_user, "billing/redeem", {"code": "RANK-TEST-30"}, 409)
        # Preview overrides + watermark removal reflected in /p/{pid}
        self.post(founder, "premium/preview/" + p1, {"bg": "#ffffff", "accent": "#ea580c", "show_watermark": False, "title": "RailApp Pro", "tagline": "Custom social tagline"})
        self.assertGreater(self.state(founder)["mine"][0]["preview_settings"]["updated"], 0)
        html_page = founder.get("/p/" + p1).text
        self.assertIn("RailApp Pro", html_page)
        self.assertNotIn("RailApp Pro • RankRush", html_page)

        # Env-configured test/promo code redemption
        tester = self.login(self.client(), "codetester")
        with patch.dict("os.environ", {"PREMIUM_TEST_CODE": "RANK-TEST-30"}):
            self.post(tester, "billing/redeem", {"code": "WRONG"}, 403)
            self.post(tester, "billing/redeem", {"code": "RANK-TEST-30"})
            self.assertTrue(self.state(tester)["plan"]["is_premium"])
        self.assertEqual(founder.get("/today").status_code, 200)
        self.assertEqual(founder.get("/dashboard").status_code, 200)
        x_code = next(l["code"] for l in self.state(founder)["mine"][0]["links"] if l["channel"] == "x")
        short_resp = founder.get("/r/" + x_code)
        self.assertEqual(short_resp.status_code, 200)
        self.assertIn(f'name="rr-ref" content="{x_code}"', short_resp.text)
        self.assertIn('name="rr-src" content="x"', short_resp.text)

        # Free comped Premium for janhavikolekar33@gmail.com
        comp = self.client()
        with patch("builtins.print"):
            self.post(comp, "code", {"email": "janhavikolekar33@gmail.com"})
        self.post(comp, "login", {"email": "janhavikolekar33@gmail.com", "code": web.codes["janhavikolekar33@gmail.com"][0], "name": "Janhavi", "role": "Founder"})
        self.assertTrue(self.state(comp)["plan"]["is_premium"])

    def test_verification_and_admin_overview(self):
        # Blocked major domain rejected immediately on both metadata fetch and publish
        user_c = self.login(self.client(), "indie")
        self.post(user_c, "metadata", {"url": "https://google.com"}, 400)
        self.post(user_c, "products", dict(PRODUCT, url="https://google.com"), 400)
        # Personal Gmail publishes immediately as unverified (no Verified badge)
        gmail_user = self.client()
        with patch("builtins.print"):
            self.post(gmail_user, "code", {"email": "maker@gmail.com"})
        self.post(gmail_user, "login", {"email": "maker@gmail.com", "code": web.codes["maker@gmail.com"][0], "name": "GmailMaker", "role": "Founder"})
        gm_res = self.post(gmail_user, "products", dict(PRODUCT, name="GmailApp", url="https://gmailapp.net"))
        self.assertEqual(gm_res["status"], "published")
        self.assertFalse(gm_res["is_verified"])
        # Non-matching work email also publishes immediately as unverified
        res_sub = self.post(user_c, "products", dict(PRODUCT, url="https://indietool.net"))
        pid = res_sub["id"]
        self.assertEqual(res_sub["status"], "published")
        self.assertFalse(res_sub["is_verified"])
        # Duplicate URL caught early on /api/metadata
        self.post(user_c, "metadata", {"url": "https://indietool.net"}, 409)
        mine = self.state(user_c)["mine"][0]
        self.assertFalse(mine["is_verified"])
        # Method 2a: .well-known/rankrush.txt verification
        tok = mine["verification_token"]
        def fetch_txt(url, limit):
            if url.endswith("/.well-known/rankrush.txt"):
                return (url, "text/plain", tok.encode())
            return (url, "text/html", b"<html></html>")
        with patch.object(web, "fetch", side_effect=fetch_txt):
            res = self.post(user_c, f"products/{pid}/verify", {})
            self.assertTrue(res["verified"])
            self.assertEqual(res["method"], "well_known_txt")
        # Method 2b: meta tag verification on GmailApp
        gm_tok = self.state(gmail_user)["mine"][0]["verification_token"]
        with patch.object(web, "fetch", side_effect=lambda url, limit: (url, "text/html", f'<meta name="rankrush-verify" content="{gm_tok}">'.encode() if not url.endswith(".txt") else b"")):
            res = self.post(gmail_user, f"products/{gm_res['id']}/verify", {})
            self.assertTrue(res["verified"])
            self.assertEqual(res["method"], "meta_tag")
        # Method 2c: DNS TXT verification on custom domain
        dns_res = self.post(user_c, "products", dict(PRODUCT, name="DnsApp", url="https://dnsapp.net"))
        dns_pid = dns_res["id"]
        with patch.object(web, "fetch", side_effect=lambda url, limit: (url, "text/html", b"<html></html>")), patch.object(web, "check_dns_txt", return_value=True):
            res = self.post(user_c, f"products/{dns_pid}/verify", {})
            self.assertTrue(res["verified"])
            self.assertEqual(res["method"], "dns_txt")
        # Method 3: Hosted subdomain (*.vercel.app) cannot auto-verify via email or DNS
        vercel_res = self.post(gmail_user, "products", dict(PRODUCT, name="VercelApp", url="https://acme.vercel.app"))
        self.assertFalse(vercel_res["is_verified"])
        with patch.object(web, "fetch", side_effect=lambda url, limit: (url, "text/html", b"<html></html>")), patch.object(web, "check_dns_txt", return_value=True) as dns_mock:
            res = self.post(gmail_user, f"products/{vercel_res['id']}/verify", {})
            self.assertFalse(res["verified"])
            self.assertTrue(res["is_hosted_subdomain"])
            dns_mock.assert_not_called()
        # Method 1: Work email domain match auto-verifies & publishes instantly
        corp = self.client()
        with patch("builtins.print"):
            self.post(corp, "code", {"email": "owner@mybrand.example.org"})
        self.post(corp, "login", {"email": "owner@mybrand.example.org", "code": web.codes["owner@mybrand.example.org"][0], "name": "Corp", "role": "Founder"})
        cpid = self.post(corp, "products", dict(PRODUCT, name="MyBrand", url="https://mybrand.example.org"))["id"]
        self.assertTrue(self.state(corp)["mine"][0]["is_verified"])
        self.assertEqual(self.state(corp)["mine"][0]["verification_method"], "email_domain")
        # Non-admin blocked from admin overview
        self.assertEqual(user_c.get("/api/admin/overview").status_code, 403)
        # Admin can read overview, toggle verify, and toggle status
        admin = self.login(self.client(), "superadmin")
        with storage.transaction() as db:
            db.query("UPDATE people SET admin=1 WHERE email=?", "superadmin@example.org")
        ov = admin.get("/api/admin/overview").json()
        self.assertGreaterEqual(ov["summary"]["total_users"], 4)
        self.assertEqual(len(ov["users"]), ov["summary"]["total_users"])
        self.assertTrue(self.post(admin, f"admin/products/{cpid}/verify", {"verified": False})["verified"] is False)
        self.assertEqual(self.post(admin, f"admin/products/{pid}/status", {"status": "suspended"})["status"], "suspended")

    def test_partner_passes_barter_and_redemption(self):
        # Free product rejected (400)
        free_owner = self.login(self.client(), "freeowner")
        fpid = self.post(free_owner, "products", dict(PRODUCT, name="FreeTool", url="https://freetool.example.org", pricing="Free"))["id"]
        self.post(free_owner, f"partner-passes/{fpid}", {"label": "2-day Pro pass", "codes": "F1\nF2\nF3\nF4\nF5"}, 400)

        # Unverified Paid product publishes immediately, rejected from partner passes (403) until verified
        paid_owner = self.login(self.client(), "paidowner")
        ppid = self.post(paid_owner, "products", dict(PRODUCT, name="ProTool", url="https://protool.net", pricing="Paid"))["id"]
        self.post(paid_owner, f"partner-passes/{ppid}", {"label": "2-day Pro pass", "codes": "P1\nP2\nP3\nP4\nP5"}, 403)

        # Admin approves request (publishes & verifies), then founder submits 5 single-use codes
        admin = self.login(self.client(), "passadmin")
        with storage.transaction() as db:
            db.query("UPDATE people SET admin=1 WHERE email=?", "passadmin@example.org")
        self.post(admin, f"admin/requests/{ppid}/approve", {})
        # Fewer than 5 unique codes rejected (400)
        self.post(paid_owner, f"partner-passes/{ppid}", {"label": "2-day Pro pass", "codes": "CODE1\nCODE2\nCODE1"}, 400)
        sub = self.post(paid_owner, f"partner-passes/{ppid}", {"label": "2-day Pro pass", "codes": "CODE-A1\nCODE-A2\nCODE-A3\nCODE-A4\nCODE-A5"})
        self.assertEqual(sub["added"], 5)
        self.assertEqual(sub["status"], "pending")

        # Pending passes visible in admin overview but not in public rewards
        ov = admin.get("/api/admin/overview").json()
        self.assertEqual(ov["summary"]["pending_passes"], 5)
        self.assertEqual(len(free_owner.get("/api/partner-passes").json()["available"]), 0)

        # Admin approves -> founder receives 48h analytics free
        app_res = self.post(admin, f"admin/partner-passes/{ppid}/approve", {})
        self.assertEqual(app_res["approved"], 5)
        self.assertTrue(self.state(paid_owner)["stats"]["analytics_active"])

        # Public rewards shows 5 available
        avail = free_owner.get("/api/partner-passes").json()["available"]
        self.assertEqual(len(avail), 1)
        self.assertEqual(avail[0]["available_count"], 5)

        # Insufficient points rejected (409)
        self.post(free_owner, f"rewards/partner-pass/{ppid}", {}, 409)

        # Grant 250 points and redeem atomically
        with storage.transaction() as db:
            uid = db.one("SELECT id FROM people WHERE email=?", "freeowner@example.org")["id"]
            db.query("INSERT INTO ledger VALUES('seed_250',?,?,250,'seed','2026-W01',?)", uid, fpid, web.now())
        claimed = self.post(free_owner, f"rewards/partner-pass/{ppid}", {})
        self.assertTrue(claimed["code"].startswith("CODE-A"))
        self.assertEqual(self.state(free_owner)["stats"]["balance"], 0)
        self.assertEqual(len(free_owner.get("/api/partner-passes").json()["my_claims"]), 1)

        # Duplicate claim for same product rejected (409)
        self.post(free_owner, f"rewards/partner-pass/{ppid}", {}, 409)

        # Admin disables remaining 4 passes
        dis = self.post(admin, f"admin/partner-passes/{ppid}/disable", {})
        self.assertEqual(dis["disabled"], 4)
        self.assertEqual(len(free_owner.get("/api/partner-passes").json()["available"]), 0)

    def test_delete_product_ownership_and_cleanup(self):
        owner = self.login(self.client(), "delowner")
        other = self.login(self.client(), "delother")
        pid = self.post(owner, "products", dict(PRODUCT, name="TempApp", url="https://tempapp.example.org"))["id"]
        # Non-owner cannot delete
        r_bad = other.delete(f"/api/products/{pid}", headers={"X-RankRush": "1"})
        self.assertEqual(r_bad.status_code, 403)
        # Owner deletes cleanly
        r_ok = owner.delete(f"/api/products/{pid}", headers={"X-RankRush": "1"})
        self.assertEqual(r_ok.status_code, 200)
        self.assertTrue(r_ok.json()["deleted"])
        self.assertEqual(len(self.state(owner)["mine"]), 0)

    def test_company_email_otp_and_listing_coupon_bonus(self):
        maker = self.login(self.client(), "otpmaker")
        # Free email domain rejected for company OTP
        self.post(maker, "verify-email/send", {"email": "me@gmail.com"}, 400)
        # Same-domain OTP allows instant publish as Verified + saves optional coupon codes
        with patch("builtins.print"):
            sent = self.post(maker, "verify-email/send", {"email": "founder@otpapp.net"})
        self.assertTrue(sent["sent"])
        with storage.transaction() as db:
            otp_code = db.one("SELECT code FROM email_otps WHERE email='founder@otpapp.net'")["code"]
        self.post(maker, "verify-email/confirm", {"email": "founder@otpapp.net", "code": "000000"}, 400)
        conf = self.post(maker, "verify-email/confirm", {"email": "founder@otpapp.net", "code": otp_code})
        self.assertTrue(conf["verified"])
        res = self.post(
            maker,
            "products",
            dict(
                PRODUCT,
                name="OtpApp",
                url="https://otpapp.net",
                pricing="Paid",
                company_email="founder@otpapp.net",
                pass_label="2-day Pro pass",
                pass_codes="OTP-1\nOTP-2\nOTP-3\nOTP-4\nOTP-5",
            ),
        )
        self.assertEqual(res["status"], "published")
        self.assertEqual(res["passes_added"], 5)
        self.assertTrue(self.state(maker)["mine"][0]["is_verified"])
        # Admin approves coupon codes -> grants +5 bonus points once
        admin = self.login(self.client(), "otpadmin")
        with storage.transaction() as db:
            db.query("UPDATE people SET admin=1 WHERE email=?", "otpadmin@example.org")
        app_res = self.post(admin, f"admin/partner-passes/{res['id']}/approve", {})
        self.assertEqual(app_res["bonus_points"], 5)
        self.assertEqual(self.state(maker)["stats"]["balance"], 5)
        # Parent company email OTP still publishes unverified (different domain)
        with patch("builtins.print"):
            self.post(maker, "verify-email/send", {"email": "contact@parentco.io"})
        with storage.transaction() as db:
            p_otp = db.one("SELECT code FROM email_otps WHERE email='contact@parentco.io'")["code"]
        self.post(maker, "verify-email/confirm", {"email": "contact@parentco.io", "code": p_otp})
        req_res = self.post(
            maker,
            "products",
            dict(
                PRODUCT,
                name="ChildApp",
                url="https://childapp.net",
                company_email="contact@parentco.io",
            ),
        )
        self.assertEqual(req_res["status"], "published")
        self.assertFalse(req_res["is_verified"])
