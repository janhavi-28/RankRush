CREATE TABLE IF NOT EXISTS people (
 id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL,
 admin INTEGER NOT NULL DEFAULT 0, referred_by TEXT, joined BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES people(id), expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS devices (
 id TEXT PRIMARY KEY, created BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS bindings (
 device TEXT NOT NULL, person TEXT NOT NULL, PRIMARY KEY(device,person)
);
CREATE TABLE IF NOT EXISTS listings (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES people(id), name TEXT NOT NULL,
 url TEXT NOT NULL, tagline TEXT NOT NULL, description TEXT NOT NULL,
 category TEXT NOT NULL, pricing TEXT NOT NULL, logo TEXT NOT NULL, shot TEXT NOT NULL, preview TEXT NOT NULL,
 status TEXT NOT NULL, revision INTEGER NOT NULL, reason TEXT NOT NULL,
 created BIGINT NOT NULL, published BIGINT
);
CREATE TABLE IF NOT EXISTS decisions (
 product TEXT NOT NULL REFERENCES listings(id), revision INTEGER NOT NULL, reviewer TEXT NOT NULL,
 verdict TEXT NOT NULL, reason TEXT NOT NULL, ts BIGINT NOT NULL, PRIMARY KEY(product, revision, verdict)
);
CREATE TABLE IF NOT EXISTS links (
 code TEXT PRIMARY KEY, product TEXT NOT NULL REFERENCES listings(id), channel TEXT NOT NULL,
 UNIQUE(product,channel)
);
CREATE TABLE IF NOT EXISTS activity (
 id TEXT PRIMARY KEY, product TEXT NOT NULL, device TEXT NOT NULL, person TEXT, ts BIGINT NOT NULL,
 kind TEXT NOT NULL, channel TEXT NOT NULL, week TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS visits_by_device ON activity(device,ts);
CREATE INDEX IF NOT EXISTS visits_by_listing ON activity(product,week);
CREATE INDEX IF NOT EXISTS activity_by_ts ON activity(ts);
CREATE TABLE IF NOT EXISTS heartbeats (
 device TEXT PRIMARY KEY, last_seen BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS ledger (
 dedupe TEXT PRIMARY KEY, person TEXT NOT NULL, product TEXT NOT NULL, amount INTEGER NOT NULL,
 kind TEXT NOT NULL, week TEXT NOT NULL, ts BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS earnings ON ledger(product, week);
CREATE INDEX IF NOT EXISTS ledger_by_ts ON ledger(ts);
CREATE TABLE IF NOT EXISTS reviews (
 product TEXT NOT NULL REFERENCES listings(id), person TEXT NOT NULL REFERENCES people(id),
 rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT NOT NULL, ts BIGINT NOT NULL,
 PRIMARY KEY(product,person)
);
CREATE TABLE IF NOT EXISTS unlocks (
 person TEXT PRIMARY KEY, expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
 product TEXT NOT NULL REFERENCES listings(id), person TEXT NOT NULL REFERENCES people(id),
 reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created BIGINT NOT NULL,
 PRIMARY KEY(product,person)
);
CREATE INDEX IF NOT EXISTS open_reports ON reports(product,status);
CREATE TABLE IF NOT EXISTS moderation_actions (
 product TEXT NOT NULL REFERENCES listings(id), admin TEXT NOT NULL REFERENCES people(id),
 action TEXT NOT NULL, reason TEXT NOT NULL, created BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS activity_geo (
 activity_id TEXT PRIMARY KEY, country TEXT NOT NULL, city TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rank_history (
 product TEXT NOT NULL REFERENCES listings(id), day TEXT NOT NULL,
 rank INTEGER NOT NULL, points INTEGER NOT NULL, PRIMARY KEY(product, day)
);
CREATE TABLE IF NOT EXISTS card_styles (
 product TEXT PRIMARY KEY REFERENCES listings(id), style_json TEXT NOT NULL, expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS featured (
 product TEXT PRIMARY KEY REFERENCES listings(id), expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS subscriptions (
 person TEXT PRIMARY KEY REFERENCES people(id), plan TEXT NOT NULL DEFAULT 'free',
 expires BIGINT NOT NULL DEFAULT 0, updated BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS custom_domains (
 product TEXT PRIMARY KEY REFERENCES listings(id), domain TEXT UNIQUE NOT NULL,
 token TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, updated BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS preview_settings (
 product TEXT PRIMARY KEY REFERENCES listings(id), bg TEXT NOT NULL DEFAULT '#faf8f5',
 accent TEXT NOT NULL DEFAULT '#ea580c', show_watermark INTEGER NOT NULL DEFAULT 1, updated BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS preview_overrides (
 product TEXT PRIMARY KEY REFERENCES listings(id), title TEXT NOT NULL DEFAULT '',
 tagline TEXT NOT NULL DEFAULT '', updated BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
 id TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES people(id),
 order_id TEXT UNIQUE NOT NULL, payment_id TEXT NOT NULL DEFAULT '',
 amount_cents INTEGER NOT NULL, currency TEXT NOT NULL,
 status TEXT NOT NULL, created BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS product_verifications (
 product TEXT PRIMARY KEY REFERENCES listings(id), token TEXT NOT NULL,
 method TEXT NOT NULL DEFAULT '', verified INTEGER NOT NULL DEFAULT 0, updated BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS partner_passes (
 id TEXT PRIMARY KEY, product TEXT NOT NULL REFERENCES listings(id),
 owner TEXT NOT NULL REFERENCES people(id), label TEXT NOT NULL,
 code TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
 claimed_by TEXT, claimed_at BIGINT, created BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS partner_passes_by_product ON partner_passes(product, status);

CREATE TABLE IF NOT EXISTS listing_requests (
  product TEXT PRIMARY KEY REFERENCES listings(id),
  owner TEXT NOT NULL REFERENCES people(id),
  github_url TEXT NOT NULL DEFAULT '',
  linkedin_url TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  verified_company_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS listing_requests_by_status ON listing_requests(status, created);

CREATE TABLE IF NOT EXISTS email_otps (
  person TEXT NOT NULL REFERENCES people(id),
  email TEXT NOT NULL,
  code TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  expires BIGINT NOT NULL,
  PRIMARY KEY(person, email)
);

CREATE TABLE IF NOT EXISTS product_feedback (
  product TEXT NOT NULL REFERENCES listings(id),
  person TEXT NOT NULL REFERENCES people(id),
  q1_clear TEXT NOT NULL,
  q2_useful TEXT NOT NULL,
  q3_note TEXT NOT NULL DEFAULT '',
  created BIGINT NOT NULL,
  PRIMARY KEY(product, person)
);

CREATE TABLE IF NOT EXISTS ad_spots (
  product TEXT PRIMARY KEY REFERENCES listings(id),
  owner TEXT NOT NULL REFERENCES people(id),
  expires BIGINT NOT NULL,
  created BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_spot_orders (
  order_id TEXT PRIMARY KEY,
  product TEXT NOT NULL REFERENCES listings(id),
  person TEXT NOT NULL REFERENCES people(id)
);
