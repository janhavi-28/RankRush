"use client";
import { FormEvent, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  Eye,
  Flag,
  MousePointerClick,
  Share2,
  Star,
  Tag,
  Video,
} from "lucide-react";
import { Logo } from "./Logo";
import {
  api,
  channelLabel,
  formatDate,
  formatNumber,
  roles,
  type AnalyticsData,
  type CardStyle,
  type Full,
  type Product,
  type Session,
} from "../types";

export function RulesList() {
  const rows = [
    ["Share bonus (once per platform/day when your first visitor clicks through)", "+1"],
    ["Unique qualifying visitor (per product each week)", "+2"],
    ["Referred signup", "+5"],
    ["Referred account's first product listing", "+10"],
  ];
  return (
    <div className="rr-ledger-list">
      {rows.map(([label, pts]) => (
        <div key={label} className="rr-ledger-row">
          <span className="rr-ledger-kind">{label}</span>
          <strong className="is-pos">{pts}</strong>
        </div>
      ))}
    </div>
  );
}

export function SignInModal({
  session,
  email,
  onEmailChange,
  codeMode,
  onResetCode,
  authMode,
  onAuthModeChange,
  busy,
  onSubmit,
  onMagicLink,
  onForgotPassword,
  onGoogleOAuth,
}: {
  session: Session | null;
  email: string;
  onEmailChange: (v: string) => void;
  codeMode: boolean;
  onResetCode: () => void;
  authMode: "signin" | "signup";
  onAuthModeChange: (mode: "signin" | "signup") => void;
  busy: boolean;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onMagicLink: () => void;
  onForgotPassword: () => void;
  onGoogleOAuth: () => void;
}) {
  const isSupa = Boolean(session?.supabase);
  const showProfileFields = isSupa ? authMode === "signup" : !codeMode;

  return (
    <>
      <h2>{isSupa && authMode === "signin" ? "Sign in to RankRush" : "Join RankRush"}</h2>
      <p className="rr-modal-lead">
        {isSupa
          ? authMode === "signup"
            ? "Create an account. We will send a one-time verification link to your email."
            : "Sign in with your email and password."
          : "Sign in or create a free account to launch products and track referrals."}
      </p>

      {isSupa && (
        <>
          <div className="rr-tab-group rr-mb" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={authMode === "signin"}
              className={`rr-tab-btn ${authMode === "signin" ? "is-active" : ""}`}
              onClick={() => onAuthModeChange("signin")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === "signup"}
              className={`rr-tab-btn ${authMode === "signup" ? "is-active" : ""}`}
              onClick={() => onAuthModeChange("signup")}
            >
              Create account
            </button>
          </div>

          <button
            type="button"
            className="rr-btn rr-btn-outline rr-btn-wide rr-mb"
            onClick={onGoogleOAuth}
          >
            Continue with Google
          </button>
        </>
      )}

      <form onSubmit={onSubmit}>
        <label className="rr-label">
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            readOnly={codeMode}
            placeholder="you@example.com"
          />
        </label>

        {isSupa && (
          <>
            <label className="rr-label">
              Password
              <input
                name="password"
                type="password"
                required
                minLength={6}
                maxLength={128}
                autoComplete={authMode === "signup" ? "new-password" : "current-password"}
                placeholder={authMode === "signup" ? "At least 6 characters" : "Your password"}
              />
            </label>
            {authMode === "signin" && (
              <div className="rr-auth-row">
                <button
                  type="button"
                  className="rr-auth-forgot"
                  disabled={busy}
                  onClick={onForgotPassword}
                >
                  Forgot password?
                </button>
              </div>
            )}
          </>
        )}

        <div hidden={!showProfileFields}>
          <label className="rr-label">
            Display name for new accounts
            <input name="name" maxLength={45} placeholder="Your name" />
          </label>
          <label className="rr-label">
            I&apos;m joining as
            <select name="role" defaultValue={roles[0]}>
              {roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>

        {codeMode && (
          <label className="rr-label">
            Sign-in code
            <input
              name="code"
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              placeholder="6-digit code"
            />
          </label>
        )}

        <button
          type="submit"
          className="rr-btn rr-btn-accent rr-btn-wide"
          disabled={busy || !session}
        >
          {codeMode
            ? "Sign in"
            : isSupa
              ? authMode === "signup"
                ? "Create account & send verification link"
                : "Sign in"
              : "Get local sign-in code"}
        </button>

        {isSupa && (
          <button
            type="button"
            className="rr-btn rr-btn-ghost rr-btn-wide rr-mt-sm"
            disabled={busy || !email}
            onClick={onMagicLink}
          >
            Email me a sign-in link instead
          </button>
        )}

        {!isSupa && !codeMode && (
          <small className="rr-field-help">
            Local mode: check the server terminal for your 6-digit login code.
          </small>
        )}

        {codeMode && (
          <button
            type="button"
            className="rr-btn rr-btn-ghost rr-btn-wide rr-mt-sm"
            onClick={onResetCode}
          >
            Use another email or resend
          </button>
        )}
      </form>
    </>
  );
}

export function ResetPasswordModal({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (password: string, confirm: string) => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSubmit(password, confirm);
  }

  return (
    <>
      <h2>Set a new password</h2>
      <p className="rr-modal-lead">
        Choose a new password for your RankRush account.
      </p>
      <form onSubmit={handleSubmit}>
        <label className="rr-label">
          New password
          <input
            type="password"
            required
            minLength={6}
            maxLength={128}
            autoComplete="new-password"
            placeholder="At least 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="rr-label">
          Confirm new password
          <input
            type="password"
            required
            minLength={6}
            maxLength={128}
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
        <button
          type="submit"
          className="rr-btn rr-btn-accent rr-btn-wide"
          disabled={busy}
        >
          Save new password
        </button>
      </form>
    </>
  );
}

export function ShareModal({
  ownerProduct,
  publicProduct,
  copied,
  onCopy,
}: {
  ownerProduct?: Full;
  publicProduct?: Product;
  copied: string;
  onCopy: (code: string, url: string) => void;
}) {
  if (ownerProduct) {
    const primaryCode =
      ownerProduct.primary_code ||
      ownerProduct.links.find((l) => l.channel === "generic")?.code ||
      ownerProduct.links[0]?.code ||
      "";
    const pv = ownerProduct.preview_settings?.updated
      ? `?v=${String(ownerProduct.preview_settings.updated).slice(-4)}`
      : "";
    const singleUrl = primaryCode
      ? `${location.origin}/r/${primaryCode}${pv}`
      : `${location.origin}/p/${ownerProduct.id}${pv}`;
    const channelUrl = (ch: string) => {
      const found = ownerProduct.links.find((l) => l.channel === ch)?.code;
      return found
        ? `${location.origin}/r/${found}${pv}`
        : `${singleUrl}${singleUrl.includes("?") ? "&" : "?"}src=${ch}`;
    };
    const text = encodeURIComponent(`Check out ${ownerProduct.name}`);
    const socials = [
      {
        id: "x",
        name: "X",
        href: `https://twitter.com/intent/tweet?url=${encodeURIComponent(channelUrl("x"))}&text=${text}`,
      },
      {
        id: "linkedin",
        name: "LinkedIn",
        href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(channelUrl("linkedin"))}`,
      },
      {
        id: "reddit",
        name: "Reddit",
        href: `https://www.reddit.com/submit?url=${encodeURIComponent(channelUrl("reddit"))}&title=${text}`,
      },
      {
        id: "whatsapp",
        name: "WhatsApp",
        href: `https://wa.me/?text=${text}%20${encodeURIComponent(channelUrl("whatsapp"))}`,
      },
    ];

    return (
      <>
        <h2>Share &amp; Climb</h2>
        <p className="rr-modal-lead">
          One referral link works everywhere. Manual shares auto-detect
          supported referrers; built-in share buttons tag the platform directly.
        </p>

        <div className="rr-copy-bar">
          <input type="text" readOnly value={singleUrl} aria-label="Your referral link" />
          <button
            type="button"
            className="rr-btn rr-btn-accent rr-btn-sm"
            onClick={() => onCopy(primaryCode, singleUrl)}
          >
            {copied === primaryCode ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
            <span>{copied === primaryCode ? "Copied" : "Copy link"}</span>
          </button>
        </div>

        <div className="rr-share-list rr-mt">
          {socials.map((s) => (
            <div key={s.id} className="rr-share-row">
              <strong className="rr-share-name">{s.name}</strong>
              <a
                className="rr-btn rr-btn-soft rr-btn-xs"
                target="_blank"
                rel="noopener noreferrer"
                href={s.href}
              >
                <span>Share</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </div>
          ))}
        </div>
        <small className="rr-field-help">
          Points are earned when real visitors click through (+2 unique visitor,
          plus a +1 share bonus once per platform each day on the first visit).
        </small>
      </>
    );
  }

  if (!publicProduct) return null;
  const shareUrl = `${location.origin}/p/${publicProduct.id}`;
  const encoded = encodeURIComponent(shareUrl);
  const text = encodeURIComponent(`Check out ${publicProduct.name} on RankRush`);
  const socials = [
    { name: "X", href: `https://twitter.com/intent/tweet?url=${encoded}&text=${text}` },
    { name: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${encoded}` },
    { name: "Reddit", href: `https://www.reddit.com/submit?url=${encoded}&title=${text}` },
    { name: "WhatsApp", href: `https://wa.me/?text=${text}%20${encoded}` },
  ];

  return (
    <>
      <h2>Share {publicProduct.name}</h2>
      <p className="rr-modal-lead">
        Share this product page with friends and builders. Founders track their
        own referral link inside their dashboard.
      </p>
      <div className="rr-copy-bar">
        <input type="text" readOnly value={shareUrl} aria-label="Product link" />
        <button
          type="button"
          className="rr-btn rr-btn-accent rr-btn-sm"
          onClick={() => onCopy("pub-" + publicProduct.id, shareUrl)}
        >
          {copied === "pub-" + publicProduct.id ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
          <span>{copied === "pub-" + publicProduct.id ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <div className="rr-share-list rr-mt">
        {socials.map((s) => (
          <div key={s.name} className="rr-share-row">
            <strong className="rr-share-name">{s.name}</strong>
            <a
              className="rr-btn rr-btn-outline rr-btn-xs"
              target="_blank"
              rel="noopener noreferrer"
              href={s.href}
            >
              <span>Post</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </div>
        ))}
      </div>
    </>
  );
}

export function AnalyticsModal({ data }: { data: AnalyticsData }) {
  const maxSource = Math.max(1, ...data.traffic_sources.map((s) => s.count));
  const maxHour = Math.max(1, ...data.peak_hours.map((h) => h.opens));
  const totalSplit = Math.max(1, data.organic_discovery + data.referred_opens);
  const organicPct = Math.round((data.organic_discovery / totalSplit) * 100);

  return (
    <div className="rr-analytics-modal">
      <div className="rr-panel-head">
        <div className="rr-panel-head-info">
          <h2>{data.product_name} analytics</h2>
          <span className="rr-muted-line">
            {data.via_premium
              ? "Included with Paid Premium"
              : `Active until ${formatDate(data.expires)}`}
          </span>
        </div>
      </div>

      <div className="rr-detail-stats rr-stats-4">
        <div className="rr-detail-stat">
          <span>Link clicks</span>
          <strong>{formatNumber(data.total_clicks)}</strong>
        </div>
        <div className="rr-detail-stat">
          <span>Unique visitors</span>
          <strong>{formatNumber(data.unique_visitors)}</strong>
        </div>
        <div className="rr-detail-stat">
          <span>Website clicks</span>
          <strong>{formatNumber(data.website_clicks)}</strong>
        </div>
        <div className="rr-detail-stat">
          <span>Conversion</span>
          <strong>{data.conversion_rate}%</strong>
        </div>
      </div>

      <div className="rr-an-section">
        <h3>Traffic sources</h3>
        {!data.traffic_sources.length && (
          <p className="rr-muted-line">No qualified visits recorded yet.</p>
        )}
        <div className="rr-bar-list">
          {data.traffic_sources.map((s) => (
            <div key={s.channel} className="rr-bar-row">
              <span className="rr-bar-label">{channelLabel(s.channel)}</span>
              <div className="rr-bar-track">
                <div
                  className="rr-bar-fill"
                  style={{ width: `${Math.max(4, (s.count / maxSource) * 100)}%` }}
                />
              </div>
              <strong className="rr-bar-val">{s.count}</strong>
            </div>
          ))}
        </div>
      </div>

      <div className="rr-an-section">
        <h3>Organic discovery vs referred</h3>
        <div className="rr-split-stats">
          <div>
            <span>Organic (RankRush)</span>
            <strong>
              {formatNumber(data.organic_discovery)} ({organicPct}%)
            </strong>
          </div>
          <div>
            <span>Shared / Referred</span>
            <strong>
              {formatNumber(data.referred_opens)} ({100 - organicPct}%)
            </strong>
          </div>
        </div>
      </div>

      <div className="rr-an-section">
        <h3>Peak hours (IST)</h3>
        <div className="rr-hour-chart" aria-label="Traffic by hour of day IST">
          {data.peak_hours.map((h) => (
            <div
              key={h.hour}
              className="rr-hour-col"
              title={`${String(h.hour).padStart(2, "0")}:00 IST — ${h.opens} opens, ${h.visits} visits`}
            >
              <div
                className="rr-hour-bar"
                style={{
                  height: h.opens ? `${Math.max(10, (h.opens / maxHour) * 100)}%` : "2px",
                }}
              />
              {h.hour % 6 === 0 && <span>{h.hour}h</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="rr-an-section">
        <h3>Ranking history</h3>
        {!data.ranking_history.length ? (
          <p className="rr-muted-line">Daily snapshots start recording automatically.</p>
        ) : (
          <div className="rr-ledger-list">
            {data.ranking_history.slice(-7).map((r) => (
              <div key={r.day} className="rr-ledger-row">
                <span className="rr-ledger-kind">{r.day}</span>
                <small>#{r.rank}</small>
                <strong>{r.points} pts</strong>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rr-an-section">
        <h3>Geographical insights</h3>
        {!data.geo_available ? (
          <p className="rr-muted-line">
            Country and city tracking reads CDN headers (such as Cloudflare or
            Vercel) automatically when deployed online. No data available on localhost.
          </p>
        ) : (
          <div className="rr-ledger-list">
            {data.geo.map((g, i) => (
              <div key={i} className="rr-ledger-row">
                <span className="rr-ledger-kind">
                  {g.country}
                  {g.city ? ` — ${g.city}` : ""}
                </span>
                <strong>{g.count}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function CustomizeModal({
  product,
  busy,
  onSave,
}: {
  product: Full;
  busy: boolean;
  onSave: (style: CardStyle) => void;
}) {
  const initial = product.card_style;
  const [shotsText, setShotsText] = useState((initial?.extra_shots || []).join("\n"));

  return (
    <>
      <h2>Customize {product.name}</h2>
      <p className="rr-modal-lead">
        {product.customization_until
          ? `Active until ${formatDate(product.customization_until)}.`
          : "Customize how your card appears on the leaderboard."}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const extra = shotsText
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 3);
          onSave({
            bg_color: String(fd.get("bg_color") || ""),
            bg_end: String(fd.get("bg_end") || ""),
            glow_border: fd.get("glow_border") === "on",
            cta_label: String(fd.get("cta_label") || ""),
            offer_code: String(fd.get("offer_code") || ""),
            offer_text: String(fd.get("offer_text") || ""),
            banner_url: String(fd.get("banner_url") || ""),
            demo_url: String(fd.get("demo_url") || ""),
            extra_shots: extra,
          });
        }}
      >
        <div className="rr-two-col">
          <label className="rr-label">
            Background hex
            <input
              name="bg_color"
              placeholder="#fff7ed"
              defaultValue={initial?.bg_color || ""}
            />
          </label>
          <label className="rr-label">
            Gradient end hex
            <input
              name="bg_end"
              placeholder="#ffedd5"
              defaultValue={initial?.bg_end || ""}
            />
          </label>
        </div>

        <label className="rr-check">
          <input
            type="checkbox"
            name="glow_border"
            defaultChecked={Boolean(initial?.glow_border)}
          />
          <span>Highlighted accent border</span>
        </label>

        <label className="rr-label">
          Custom CTA button text
          <select name="cta_label" defaultValue={initial?.cta_label || "Visit website"}>
            {["Visit website", "Try Now", "Get Early Access", "Start Free Trial", "View Demo"].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
        </label>

        <div className="rr-two-col">
          <label className="rr-label">
            Offer label
            <input
              name="offer_text"
              maxLength={60}
              placeholder="20% off"
              defaultValue={initial?.offer_text || ""}
            />
          </label>
          <label className="rr-label">
            Discount code
            <input
              name="offer_code"
              maxLength={24}
              placeholder="LAUNCH20"
              defaultValue={initial?.offer_code || ""}
            />
          </label>
        </div>

        <label className="rr-label">
          Cover banner image URL (HTTPS)
          <input
            name="banner_url"
            type="url"
            placeholder="https://..."
            defaultValue={initial?.banner_url || ""}
          />
        </label>

        <label className="rr-label">
          Demo video or GIF URL (HTTPS)
          <input
            name="demo_url"
            type="url"
            placeholder="https://..."
            defaultValue={initial?.demo_url || ""}
          />
        </label>

        <label className="rr-label">
          Extra screenshot URLs (up to 3, one per line)
          <textarea
            value={shotsText}
            onChange={(e) => setShotsText(e.target.value)}
            placeholder="https://..."
          />
        </label>

        <button
          type="submit"
          className="rr-btn rr-btn-accent rr-btn-wide"
          disabled={busy}
        >
          Save customization
        </button>
      </form>
    </>
  );
}

export function ProductDetailModal({
  product,
  user,
  busy,
  onOutbound,
  onShare,
  onLoginToReview,
  onReview,
  onReport,
}: {
  product: Full;
  user: Session["user"];
  busy: boolean;
  onOutbound: () => void;
  onShare: () => void;
  onLoginToReview: () => void;
  onReview: (rating: number, body: string) => void;
  onReport: (reason: string) => void;
}) {
  const cs = product.card_style;
  return (
    <div className="rr-detail">
      {cs?.banner_url && (
        <img className="rr-card-banner rr-mb" src={cs.banner_url} alt={`${product.name} banner`} />
      )}
      <div className="rr-detail-head">
        <Logo p={product} size="lg" />
        <div className="rr-detail-title">
          <h2>{product.name}</h2>
          <div className="rr-product-meta">
            <span className="rr-chip">{product.category}</span>
            <span className="rr-chip rr-chip-muted">{product.pricing}</span>
            {cs?.badge && <span className="rr-chip rr-chip-premium">Premium</span>}
            {product.domain && (
              <span className="rr-product-domain">{product.domain}</span>
            )}
          </div>
        </div>
      </div>

      <p className="rr-detail-tagline">{product.tagline}</p>

      {cs?.offer_code && (
        <p className="rr-alert rr-alert-offer">
          <Tag size={14} aria-hidden="true" />
          <span>
            {cs.offer_text ? `${cs.offer_text} — ` : "Special offer: "}
            <strong>{cs.offer_code}</strong>
          </span>
        </p>
      )}

      <div className="rr-detail-stats">
        <div className="rr-detail-stat">
          <span>All-time</span>
          <strong>{formatNumber(product.points_all || 0)}</strong>
        </div>
        <div className="rr-detail-stat">
          <span>Weekly</span>
          <strong>{formatNumber(product.points_week || product.points || 0)}</strong>
        </div>
        <div className="rr-detail-stat">
          <span>Today</span>
          <strong>{formatNumber(product.points_today || 0)}</strong>
        </div>
        <div className="rr-detail-stat">
          <span>
            <Eye size={12} aria-hidden="true" /> Visitors
          </span>
          <strong>{formatNumber(product.visitors || 0)}</strong>
        </div>
        <div className="rr-detail-stat">
          <span>
            <MousePointerClick size={12} aria-hidden="true" /> Clicks
          </span>
          <strong>{formatNumber(product.clicks || 0)}</strong>
        </div>
      </div>

      <img className="rr-detail-shot" src={product.shot} alt={`${product.name} preview`} />

      {cs?.extra_shots && cs.extra_shots.length > 0 && (
        <div className="rr-extra-shots">
          {cs.extra_shots.map((url, idx) => (
            <img key={idx} src={url} alt={`${product.name} screenshot ${idx + 2}`} />
          ))}
        </div>
      )}

      <p className="rr-detail-desc">{product.description}</p>

      <div className="rr-btn-row rr-mt">
        <a
          className="rr-btn rr-btn-accent"
          href={product.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onOutbound}
        >
          <span>{cs?.cta_label || "Visit website"}</span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
        {cs?.demo_url && (
          <a
            className="rr-btn rr-btn-outline"
            href={cs.demo_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Video size={14} aria-hidden="true" />
            <span>Watch demo</span>
          </a>
        )}
        <button
          type="button"
          className="rr-btn rr-btn-outline"
          onClick={onShare}
        >
          <Share2 size={14} aria-hidden="true" />
          <span>Share</span>
        </button>
      </div>

      <hr className="rr-divider" />

      <h3>Reviews</h3>
      {!product.reviews.length && (
        <p className="rr-muted-line">No reviews yet. Be the first to review.</p>
      )}
      {product.reviews.map((r, i) => (
        <div className="rr-review-card" key={i}>
          <div className="rr-review-head">
            <strong>{r.name}</strong>
            <span className="rr-review-stars">
              <Star size={13} fill="currentColor" aria-hidden="true" />
              {r.rating}/5
            </span>
          </div>
          <p>{r.body}</p>
        </div>
      ))}

      {!user ? (
        <button
          type="button"
          className="rr-btn rr-btn-outline rr-mt-sm"
          onClick={onLoginToReview}
        >
          Sign in to review
        </button>
      ) : (
        product.owner !== user.id && (
          <>
            <form
              className="rr-mt"
              onSubmit={(e) => {
                e.preventDefault();
                const fields = new FormData(e.currentTarget);
                onReview(Number(fields.get("rating")), String(fields.get("body") || ""));
              }}
            >
              <label className="rr-label">
                Your rating
                <select name="rating" defaultValue="5">
                  {["5", "4", "3", "2", "1"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="rr-label">
                Review
                <textarea name="body" required minLength={2} maxLength={450} />
              </label>
              <button
                type="submit"
                className="rr-btn rr-btn-accent rr-btn-sm"
                disabled={busy}
              >
                Save review
              </button>
            </form>

            <hr className="rr-divider" />
            <FirstTenFeedback productId={product.id} user={user} busy={busy} />

            <hr className="rr-divider" />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const reason = String(new FormData(e.currentTarget).get("reason") || "");
                onReport(reason);
              }}
            >
              <h4 className="rr-report-title">
                <Flag size={14} aria-hidden="true" />
                <span>Report suspicious listing</span>
              </h4>
              <label className="rr-label">
                What concerns you?
                <textarea name="reason" minLength={10} maxLength={400} required />
              </label>
              <button
                type="submit"
                className="rr-btn rr-btn-outline rr-btn-sm"
                disabled={busy}
              >
                Send report
              </button>
            </form>
          </>
        )
      )}
    </div>
  );
}

function FirstTenFeedback({
  productId,
  user,
  busy,
}: {
  productId: string;
  user: Session["user"] | null;
  busy: boolean;
}) {
  const [fb, setFb] = useState<{
    total: number;
    target: number;
    clear_counts: Record<string, number>;
    useful_counts: Record<string, number>;
    mine: { q1_clear: string; q2_useful: string; q3_note: string } | null;
    items: { name: string; q1_clear: string; q2_useful: string; q3_note: string }[];
  } | null>(null);
  const [q1, setQ1] = useState("Yes");
  const [q2, setQ2] = useState("Yes");
  const [q3, setQ3] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    api("feedback/" + productId)
      .then((res) => {
        setFb(res);
        if (res?.mine) {
          setQ1(res.mine.q1_clear);
          setQ2(res.mine.q2_useful);
          setQ3(res.mine.q3_note || "");
        }
      })
      .catch(() => {});
  }, [productId]);

  if (!user) return null;

  return (
    <section>
      <h3>
        First 10 Users Feedback
        {fb ? ` (${Math.min(fb.total, fb.target)}/${fb.target})` : ""}
      </h3>
      <p className="rr-muted-line">
        Help the founder with 3 quick answers about this product.
      </p>
      <form
        className="rr-mt-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setMsg("");
          setErr("");
          try {
            await api("feedback/" + productId, {
              q1_clear: q1,
              q2_useful: q2,
              q3_note: q3.trim(),
            });
            const updated = await api("feedback/" + productId);
            setFb(updated);
            setMsg("Thanks for sharing early feedback.");
          } catch (ex: any) {
            setErr(ex?.message || "Could not save feedback.");
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="rr-two-col">
          <label className="rr-label">
            1. Is it clear what this product does?
            <select value={q1} onChange={(e) => setQ1(e.currentTarget.value)}>
              <option value="Yes">Yes</option>
              <option value="Somewhat">Somewhat</option>
              <option value="No">No</option>
            </select>
          </label>
          <label className="rr-label">
            2. Would you try or recommend it?
            <select value={q2} onChange={(e) => setQ2(e.currentTarget.value)}>
              <option value="Yes">Yes</option>
              <option value="Maybe">Maybe</option>
              <option value="No">No</option>
            </select>
          </label>
        </div>
        <label className="rr-label">
          3. One thing to improve (optional)
          <input
            type="text"
            maxLength={240}
            value={q3}
            onChange={(e) => setQ3(e.currentTarget.value)}
            placeholder="Quick suggestion for the founder..."
          />
        </label>
        {err && <p className="rr-alert rr-alert-error">{err}</p>}
        {msg && <p className="rr-alert rr-alert-note">{msg}</p>}
        <button
          type="submit"
          className="rr-btn rr-btn-outline rr-btn-sm"
          disabled={busy || saving}
        >
          {saving ? "Saving..." : fb?.mine ? "Update feedback" : "Send feedback"}
        </button>
      </form>
    </section>
  );
}
