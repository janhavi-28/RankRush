"use client";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BadgeCheck,
  Check,
  Copy,
  Eye,
  MousePointerClick,
  Plus,
  Share2,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { Logo } from "./Logo";
import {
  ACCENT_PALETTE,
  BG_PALETTE,
  ColorPalettePicker,
  isLightHex,
} from "./ColorPalette";
import {
  api,
  channelLabel,
  eventLabel,
  formatDate,
  formatNumber,
  type Full,
  type Session,
} from "../types";

const CHANNEL_COLORS: Record<string, string> = {
  x: "#17150f",
  twitter: "#17150f",
  linkedin: "#0a66c2",
  reddit: "#ff4500",
  whatsapp: "#16a34a",
  generic: "#b64500",
};

function Sparkline({
  values,
  labels,
  color,
}: {
  values: number[];
  labels?: string[];
  color: string;
}) {
  const data = values.length >= 2 ? values : [0, 0];
  const max = Math.max(...data);
  const w = 260;
  const h = 46;
  const padTop = 8;
  const padBottom = 4;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y =
      max <= 0
        ? h - padBottom
        : h - padBottom - (v / max) * (h - padTop - padBottom);
    return [x, y, v, labels?.[i] || ""] as const;
  });
  const line = pts
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;

  return (
    <svg
      className="rr-sparkline"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {max > 0 && <path d={area} fill={color} fillOpacity="0.12" />}
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {max > 0 &&
        pts.map(([x, y, v, lbl], i) =>
          v > 0 ? (
            <circle key={i} cx={x} cy={y} r="3" fill={color}>
              <title>{lbl ? `${lbl}: ${v}` : String(v)}</title>
            </circle>
          ) : null,
        )}
    </svg>
  );
}

function ProductDashboardDetail({
  p,
  session,
  copied,
  busy,
  onBack,
  onCopy,
  onAdd,
  onShare,
  onOpenAnalytics,
  onUnlockCustomize,
  onOpenCustomize,
  onUnlockFeatured,
  onVerifyProduct,
  onSavePreview,
  onUpgrade,
  onBuyAdSpot,
  onNavigate,
}: {
  p: Full;
  session: Session;
  copied: string;
  busy: boolean;
  onBack: () => void;
  onCopy: (code: string, url: string) => void;
  onAdd: (p?: Full) => void;
  onShare: (p: Full) => void;
  onOpenAnalytics: (p: Full) => void;
  onUnlockCustomize: (p: Full) => void;
  onOpenCustomize: (p: Full) => void;
  onUnlockFeatured: (p: Full) => void;
  onVerifyProduct?: (p: Full) => void;
  onSavePreview: (
    pid: string,
    bg: string,
    accent: string,
    showWm: boolean,
    title: string,
    tagline: string,
  ) => void;
  onUpgrade: () => void;
  onBuyAdSpot?: (pid: string) => void;
  onNavigate: (page: string) => void;
}) {
  const stats = session.stats;
  const plan = session.plan;
  const isPremium = Boolean(plan?.is_premium);
  const priceUsd = plan?.price_usd ?? 29;
  const ranked = session.products.find((item) => item.id === p.id);
  const primaryCode =
    p.primary_code ||
    p.links.find((l) => l.channel === "generic")?.code ||
    p.links[0]?.code ||
    "";
  const pv = p.preview_settings?.updated
    ? `?v=${String(p.preview_settings.updated).slice(-4)}`
    : "";
  const singleUrl = primaryCode
    ? `${location.origin}/r/${primaryCode}${pv}`
    : `${location.origin}/p/${p.id}${pv}`;
  const customActive = Boolean(
    p.customization_until && p.customization_until * 1000 > Date.now(),
  );
  const featuredActive = Boolean(
    p.featured_until && p.featured_until * 1000 > Date.now(),
  );
  const anActive = Boolean(p.analytics_active || stats.analytics_active);

  const visitors = p.metrics.find((a) => a.kind === "visit")?.n || 0;
  const opens = p.metrics.find((a) => a.kind === "open")?.n || 0;
  const clicks = p.metrics.find((a) => a.kind === "out")?.n || 0;
  const weeklyPts = ranked ? ranked.points : 0;
  const rankNum = ranked ? ranked.rank : 0;

  const sources = (p.sources || [])
    .filter((s) => s.n > 0)
    .map((s) => ({ channel: s.channel, label: channelLabel(s.channel), n: s.n }))
    .sort((a, b) => b.n - a.n);
  const totalSourceVisits = sources.reduce((sum, s) => sum + s.n, 0);

  const [bg, setBg] = useState(
    (p.preview_settings?.bg || "#fafaf8").toLowerCase(),
  );
  const [accent, setAccent] = useState(
    (p.preview_settings?.accent || "#b64500").toLowerCase(),
  );
  const [title, setTitle] = useState(p.preview_settings?.title || "");
  const [tagline, setTagline] = useState(p.preview_settings?.tagline || "");
  const [showWm, setShowWm] = useState(
    Boolean(p.preview_settings?.show_watermark),
  );
  const [fbData, setFbData] = useState<{
    total: number;
    target: number;
    clear_counts: Record<string, number>;
    useful_counts: Record<string, number>;
    items: { name: string; q1_clear: string; q2_useful: string; q3_note: string; created: number }[];
  } | null>(null);

  useEffect(() => {
    api("feedback/" + p.id)
      .then((res) => setFbData(res))
      .catch(() => {});
  }, [p.id]);

  const [range, setRange] = useState<"24h" | "7d">("24h");
  const activeSeries = range === "24h" ? p.series_24h : p.series_7d;
  const emptyLen = range === "24h" ? 24 : 7;
  const labels = activeSeries?.labels || [];
  const visitSeries = activeSeries?.visit || Array(emptyLen).fill(0);
  const openSeries = activeSeries?.open || Array(emptyLen).fill(0);
  const outSeries = activeSeries?.out || Array(emptyLen).fill(0);
  const pointsSeries = activeSeries?.points || Array(emptyLen).fill(0);

  const rangeText = range === "24h" ? "last 24 hours (hourly)" : "last 7 days (daily)";
  const kpis = [
    {
      id: "visitors",
      label: "Unique Visitors",
      value: formatNumber(visitors),
      sub: `All-time · Graph: ${rangeText}`,
      icon: Eye,
      color: "#16a34a",
      series: visitSeries as number[] | null,
    },
    {
      id: "opens",
      label: "Link Clicks",
      value: formatNumber(opens),
      sub: `All-time · Graph: ${rangeText}`,
      icon: MousePointerClick,
      color: "#2563eb",
      series: openSeries as number[] | null,
    },
    {
      id: "clicks",
      label: "Website Clicks",
      value: formatNumber(clicks),
      sub: `All-time · Graph: ${rangeText}`,
      icon: ArrowUpRight,
      color: "#b64500",
      series: outSeries as number[] | null,
    },
    {
      id: "weekly",
      label: "Weekly Points",
      value: formatNumber(weeklyPts),
      sub: `This week · Graph: ${rangeText}`,
      icon: TrendingUp,
      color: "#4f46e5",
      series: pointsSeries as number[] | null,
    },
    {
      id: "rank",
      label: "Current Rank",
      value: rankNum ? `#${rankNum}` : "—",
      sub:
        rankNum === 1
          ? "Leading this week"
          : ranked
            ? `+${formatNumber(ranked.next_points)} pts to pass next`
            : "Not ranked yet",
      icon: Trophy,
      color: "#d97706",
      series: null,
    },
    {
      id: "balance",
      label: "Account Wallet",
      value: formatNumber(stats.balance),
      sub: "Combined across all products",
      icon: Award,
      color: "#059669",
      series: null,
    },
  ];

  return (
    <div className="rr-dash">
      <div className="rr-dash-detail-top">
        <button
          type="button"
          className="rr-btn rr-btn-outline rr-btn-sm"
          onClick={onBack}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to products</span>
        </button>

        <div className="rr-dash-head-actions">
          <button
            type="button"
            className="rr-btn rr-btn-outline rr-btn-sm"
            onClick={() => onCopy(primaryCode, singleUrl)}
          >
            {copied === primaryCode ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
            <span>{copied === primaryCode ? "Copied" : "Copy link"}</span>
          </button>
          <button
            type="button"
            className="rr-btn rr-btn-outline rr-btn-sm"
            onClick={() => onShare(p)}
          >
            <Share2 size={14} aria-hidden="true" />
            <span>Share</span>
          </button>
          <button
            type="button"
            className="rr-btn rr-btn-accent rr-btn-sm"
            onClick={() =>
              anActive ? onOpenAnalytics(p) : onNavigate("Rewards")
            }
          >
            <span>{anActive ? "Full analytics" : "Analytics (50 pts)"}</span>
          </button>
        </div>
      </div>

      <div className="rr-dash-product-banner">
        <Logo p={p} size="md" />
        <div className="rr-dash-product-banner-info">
          <div className="rr-dash-title-wrap">
            <h1>{p.name}</h1>
            {p.is_verified && (
              <span className="rr-verified-pill">
                <BadgeCheck size={13} aria-hidden="true" />
                <span>Verified</span>
              </span>
            )}
            <span className="rr-chip">
              {p.status
                .replace("_", " ")
                .replace(/^\w/, (c) => c.toUpperCase())}
            </span>
          </div>
          <p className="rr-muted-line">
            {p.category} · {p.pricing} · {p.url}
          </p>
        </div>
        <button
          type="button"
          className="rr-btn rr-btn-outline rr-btn-xs"
          onClick={() => onAdd(p)}
        >
          Edit listing
        </button>
      </div>

      <section className="rr-dash-section">
        <div className="rr-dash-section-head">
          <h2>Real-time activity</h2>
          <div className="rr-timeframe-pills" role="tablist" aria-label="Graph timeframe">
            <button
              type="button"
              role="tab"
              aria-selected={range === "24h"}
              className={`rr-pill-tab rr-btn-xs ${range === "24h" ? "is-active" : ""}`}
              onClick={() => setRange("24h")}
            >
              Last 24h (hourly)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={range === "7d"}
              className={`rr-pill-tab rr-btn-xs ${range === "7d" ? "is-active" : ""}`}
              onClick={() => setRange("7d")}
            >
              Last 7 days
            </button>
          </div>
        </div>
        <div className="rr-overview-grid" aria-label={`${p.name} metrics`}>
          {kpis.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.id} className="rr-overview-card">
                <div className="rr-overview-card-head">
                  <span className="rr-overview-label">{item.label}</span>
                  <Icon
                    size={16}
                    className="rr-overview-icon"
                    aria-hidden="true"
                  />
                </div>
                <strong className="rr-overview-value">{item.value}</strong>
                <span className="rr-overview-sub">{item.sub}</span>
                {item.series ? (
                  <Sparkline
                    values={item.series}
                    labels={labels}
                    color={item.color}
                  />
                ) : (
                  <div className="rr-overview-footer-note">
                    {item.id === "balance" ? (
                      <button
                        type="button"
                        className="rr-text-link"
                        onClick={() => onNavigate("Rewards")}
                      >
                        Redeem points
                      </button>
                    ) : (
                      <span>Weekly reset: Monday 00:00 IST</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="rr-dash-section">
        <div className="rr-dash-section-head">
          <h2>Where visitors came from</h2>
          <span className="rr-muted-line">
            {totalSourceVisits === 0
              ? `No visits tracked for ${p.name} yet`
              : `${formatNumber(totalSourceVisits)} ${totalSourceVisits === 1 ? "visit" : "visits"} for ${p.name}`}
          </span>
        </div>
        <div className="rr-dash-table-card rr-sources-card">
          {sources.length === 0 ? (
            <p className="rr-muted-line">
              Share {p.name}&apos;s referral link on X, LinkedIn, Reddit, or
              WhatsApp to see visitor counts by platform.
            </p>
          ) : (
            <div className="rr-sources-list">
              {sources.map((s) => {
                const pct =
                  totalSourceVisits > 0
                    ? Math.round((s.n / totalSourceVisits) * 100)
                    : 0;
                const barColor =
                  CHANNEL_COLORS[s.channel.toLowerCase()] || "#5c584d";
                return (
                  <div key={s.channel} className="rr-source-row">
                    <span className="rr-source-name">
                      <span
                        className="rr-source-dot"
                        style={{ backgroundColor: barColor }}
                        aria-hidden="true"
                      />
                      {s.label}
                    </span>
                    <div className="rr-source-track" aria-hidden="true">
                      <div
                        className="rr-source-fill"
                        style={{
                          width: `${Math.max(4, pct)}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                    <strong className="rr-source-count">
                      {formatNumber(s.n)} <span>({pct}%)</span>
                    </strong>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="rr-dash-section">
        <div className="rr-dash-section-head">
          <h2>Referral link &amp; perks</h2>
        </div>
        <div className="rr-dash-table-card rr-dash-drawer">
          <div className="rr-dash-drawer-top">
            <div className="rr-dash-ref-box">
              <span className="rr-palette-label">
                {p.name} referral link
              </span>
              <div className="rr-copy-bar">
                <input
                  type="text"
                  readOnly
                  value={singleUrl}
                  aria-label={`Referral link for ${p.name}`}
                />
                <button
                  type="button"
                  className="rr-btn rr-btn-outline rr-btn-sm"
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
            </div>

            <div className="rr-dash-perks">
              <span className="rr-palette-label">Point perks</span>
              <div className="rr-btn-row">
                <button
                  type="button"
                  className="rr-btn rr-btn-outline rr-btn-xs"
                  disabled={busy || (!customActive && stats.balance < 100)}
                  onClick={() =>
                    customActive ? onOpenCustomize(p) : onUnlockCustomize(p)
                  }
                >
                  {customActive ? "Edit card style" : "Customize (100 pts)"}
                </button>
                <button
                  type="button"
                  className="rr-btn rr-btn-outline rr-btn-xs"
                  disabled={busy || featuredActive || stats.balance < 250}
                  onClick={() => onUnlockFeatured(p)}
                >
                  {featuredActive
                    ? `Featured until ${formatDate(p.featured_until!)}`
                    : "Feature 48h (250 pts)"}
                </button>
              </div>
            </div>
          </div>

          {!p.is_verified && p.verification_token && onVerifyProduct && (() => {
            const hosted = /\.(vercel\.app|netlify\.app|onrender\.com|github\.io|pages\.dev|web\.app|firebaseapp\.com|railway\.app|fly\.dev|herokuapp\.com|glitch\.me|repl\.co|replit\.app|substack\.com|notion\.site|carrd\.co|webflow\.io|framer\.website|bubbleapps\.io|streamlit\.app)(\/|$)/i.test(p.url);
            const metaTag = `<meta name="rankrush-verify" content="${p.verification_token}" />`;
            return (
              <div className="rr-dash-prem-section" style={{ display: "grid", gap: 10 }}>
                <div className="rr-dash-prem-head">
                  <h4>Ownership verification</h4>
                  <span className="rr-chip rr-chip-muted">
                    {hosted ? "Unverified · Hosted subdomain" : "Unverified"}
                  </span>
                </div>
                <p className="rr-muted-line">
                  {hosted
                    ? "Your site is on a hosted subdomain (like Vercel or Netlify), so email and DNS are not available. Follow either option below:"
                    : "Follow any one option below to earn the green Verified badge:"}
                </p>

                <div style={{ display: "grid", gap: 6 }}>
                  <small>
                    <strong>Option 1: Add a .txt file (easiest)</strong>
                  </small>
                  <ol style={{ margin: "0 0 4px 18px", padding: 0, fontSize: 12.5, color: "var(--ink-secondary)", display: "grid", gap: 2 }}>
                    <li>In your project, create <code>public/rankrush.txt</code> (or <code>public/.well-known/rankrush.txt</code>).</li>
                    <li>Paste only the code below inside the file and redeploy your site.</li>
                    <li>Check <code>{p.url.replace(/\/$/, "")}/rankrush.txt</code> opens, then click <strong>Verify now</strong>.</li>
                  </ol>
                  <div className="rr-copy-bar">
                    <input
                      type="text"
                      readOnly
                      value={p.verification_token}
                      aria-label="Verification token for .txt file"
                    />
                    <button
                      type="button"
                      className="rr-btn rr-btn-outline rr-btn-sm"
                      onClick={() => onCopy(`verify-txt-${p.id}`, p.verification_token || "")}
                    >
                      <span>{copied === `verify-txt-${p.id}` ? "Copied" : "Copy code"}</span>
                    </button>
                  </div>
                </div>

                <div style={{ display: "grid", gap: 6 }}>
                  <small>
                    <strong>Option 2: Add an HTML meta tag</strong>
                  </small>
                  <ol style={{ margin: "0 0 4px 18px", padding: 0, fontSize: 12.5, color: "var(--ink-secondary)", display: "grid", gap: 2 }}>
                    <li>Copy the tag below and paste it inside the <code>&lt;head&gt;</code> of your homepage.</li>
                    <li>Save and redeploy your site, then click <strong>Verify now</strong>.</li>
                  </ol>
                  <div className="rr-copy-bar">
                    <input
                      type="text"
                      readOnly
                      value={metaTag}
                      aria-label="Ownership verification meta tag"
                    />
                    <button
                      type="button"
                      className="rr-btn rr-btn-outline rr-btn-sm"
                      onClick={() => onCopy(`verify-${p.id}`, metaTag)}
                    >
                      <span>{copied === `verify-${p.id}` ? "Copied" : "Copy tag"}</span>
                    </button>
                  </div>
                </div>

                {!hosted && (
                  <div style={{ display: "grid", gap: 4 }}>
                    <small>
                      <strong>Option 3: Add a DNS TXT record (custom domains only)</strong>
                    </small>
                    <ol style={{ margin: "0 0 2px 18px", padding: 0, fontSize: 12.5, color: "var(--ink-secondary)", display: "grid", gap: 2 }}>
                      <li>Open your domain provider (GoDaddy, Cloudflare, Namecheap, or Hostinger).</li>
                      <li>Add a <code>TXT</code> record with Host <code>@</code> and Value <code>{p.verification_token}</code>.</li>
                      <li>Save, wait 1 to 5 minutes, then click <strong>Verify now</strong>.</li>
                    </ol>
                  </div>
                )}

                <div>
                  <button
                    type="button"
                    className="rr-btn rr-btn-accent rr-btn-sm"
                    disabled={busy}
                    onClick={() => onVerifyProduct(p)}
                  >
                    Verify now
                  </button>
                </div>
              </div>
            );
          })()}

          <div className="rr-dash-prem-section">
            <div className="rr-dash-prem-head">
              <h4>Homepage ad spot</h4>
              <span className={`rr-chip ${ranked?.ad_spot_until && ranked.ad_spot_until * 1000 > Date.now() ? "rr-chip-premium" : "rr-chip-muted"}`}>
                {ranked?.ad_spot_until && ranked.ad_spot_until * 1000 > Date.now()
                  ? `Active until ${formatDate(ranked.ad_spot_until)}`
                  : `$${priceUsd}/mo · Bought separately`}
              </span>
            </div>
            <p className="rr-muted-line">
              Homepage sponsor rail spots are purchased separately per product
              (not automatically included with Paid Premium).
            </p>
            {onBuyAdSpot && !(ranked?.ad_spot_until && ranked.ad_spot_until * 1000 > Date.now()) && (
              <div>
                <button
                  type="button"
                  className="rr-btn rr-btn-accent rr-btn-sm"
                  disabled={busy}
                  onClick={() => onBuyAdSpot(p.id)}
                >
                  Buy ad spot for {p.name} (${priceUsd}/mo)
                </button>
              </div>
            )}
          </div>

          <div className="rr-dash-prem-section">
            <div className="rr-dash-prem-head">
              <h4>First 10 Users Feedback</h4>
              <span className="rr-chip rr-chip-premium">
                {fbData ? `${Math.min(fbData.total, fbData.target)} / ${fbData.target} received` : "Loading..."}
              </span>
            </div>
            {fbData && (
              <div className="rr-progress-track" aria-hidden="true">
                <div
                  className="rr-progress-fill"
                  style={{ width: `${Math.min(100, (fbData.total / Math.max(1, fbData.target)) * 100)}%` }}
                />
              </div>
            )}
            {fbData && fbData.total === 0 ? (
              <p className="rr-muted-line">
                No feedback responses yet. Visitors can answer 3 quick questions
                on your product page.
              </p>
            ) : (
              fbData && (
                <div style={{ display: "grid", gap: 10 }}>
                  <div className="rr-muted-line" style={{ fontSize: 12.5 }}>
                    <strong>Clear what it does:</strong> Yes ({fbData.clear_counts.Yes || 0}) · Somewhat ({fbData.clear_counts.Somewhat || 0}) · No ({fbData.clear_counts.No || 0})
                    {"  |  "}
                    <strong>Would try/recommend:</strong> Yes ({fbData.useful_counts.Yes || 0}) · Maybe ({fbData.useful_counts.Maybe || 0}) · No ({fbData.useful_counts.No || 0})
                  </div>
                  <div style={{ display: "grid", gap: 8 }}>
                    {fbData.items.map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: "10px 12px",
                          borderRadius: 10,
                          border: "1px solid var(--border)",
                          background: "var(--surface)",
                          display: "grid",
                          gap: 4,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <strong style={{ fontSize: 13 }}>{item.name}</strong>
                          <span className="rr-muted-line" style={{ fontSize: 11.5 }}>
                            Clear: {item.q1_clear} · Try: {item.q2_useful}
                          </span>
                        </div>
                        {item.q3_note && (
                          <span style={{ fontSize: 13 }}>{item.q3_note}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )
            )}
          </div>

          <div className="rr-dash-prem-section">
            <div className="rr-dash-prem-head">
              <h4>Social preview colors &amp; watermark</h4>
              <span
                className={`rr-chip ${isPremium ? "rr-chip-premium" : "rr-chip-muted"}`}
              >
                {isPremium ? "Premium unlocked" : "Paid Premium"}
              </span>
            </div>

            {!isPremium ? (
              <div className="rr-dash-upsell">
                <p className="rr-muted-line">
                  Paid Premium (${priceUsd}/mo) unlocks custom preview colors,
                  watermark removal, homepage showcase rails, always-on
                  analytics, and unlimited product listings.
                </p>
                <button
                  type="button"
                  className="rr-btn rr-btn-accent rr-btn-sm"
                  disabled={busy}
                  onClick={onUpgrade}
                >
                  Upgrade to Premium (${priceUsd}/mo)
                </button>
              </div>
            ) : (
              <form
                className="rr-dash-preview-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  onSavePreview(p.id, bg, accent, showWm, title, tagline);
                }}
              >
                <div className="rr-dash-preview-controls">
                  <ColorPalettePicker
                    label="Preview background"
                    colors={BG_PALETTE}
                    value={bg}
                    onChange={setBg}
                  />
                  <ColorPalettePicker
                    label="Preview accent"
                    colors={ACCENT_PALETTE}
                    value={accent}
                    onChange={setAccent}
                  />
                  <div className="rr-dash-input-row">
                    <label className="rr-label">
                      Custom title (optional)
                      <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        maxLength={48}
                        placeholder={p.name}
                      />
                    </label>
                    <label className="rr-label">
                      Custom tagline (optional)
                      <input
                        value={tagline}
                        onChange={(e) => setTagline(e.target.value)}
                        maxLength={110}
                        placeholder={p.tagline}
                      />
                    </label>
                  </div>
                  <div className="rr-dash-save-row">
                    <label className="rr-check">
                      <input
                        type="checkbox"
                        checked={showWm}
                        onChange={(e) => setShowWm(e.target.checked)}
                      />
                      <span>Show RankRush watermark</span>
                    </label>
                    <button
                      type="submit"
                      className="rr-btn rr-btn-accent rr-btn-sm"
                      disabled={busy}
                    >
                      Save preview style
                    </button>
                  </div>
                </div>

                <div className="rr-dash-live-preview">
                  <span className="rr-palette-label">Live preview</span>
                  <div
                    className="rr-preview-mock"
                    style={{
                      backgroundColor: bg,
                      borderColor: accent,
                      color: isLightHex(bg) ? "#17150f" : "#ffffff",
                    }}
                  >
                    <span
                      className="rr-preview-mock-bar"
                      style={{ backgroundColor: accent }}
                    />
                    <div className="rr-preview-mock-body">
                      <Logo p={p} size="sm" />
                      <div className="rr-preview-mock-text">
                        <strong>{title.trim() || p.name}</strong>
                        <span
                          style={{
                            color: isLightHex(bg) ? "#5c584d" : "#cbd5e1",
                          }}
                        >
                          {tagline.trim() || p.tagline}
                        </span>
                      </div>
                    </div>
                    {showWm && (
                      <span
                        className="rr-preview-mock-wm"
                        style={{
                          color: isLightHex(bg) ? "#5c584d" : "#cbd5e1",
                        }}
                      >
                        RankRush
                      </span>
                    )}
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export function DashboardView({
  session,
  copied,
  busy,
  onCopy,
  onAdd,
  onShare,
  onOpenAnalytics,
  onUnlockCustomize,
  onOpenCustomize,
  onUnlockFeatured,
  onVerifyProduct,
  onDeleteProduct,
  onSavePreview,
  onUpgrade,
  onBuyAdSpot,
  onNavigate,
}: {
  session: Session;
  copied: string;
  busy: boolean;
  onCopy: (code: string, url: string) => void;
  onAdd: (p?: Full) => void;
  onShare: (p: Full) => void;
  onOpenAnalytics: (p: Full) => void;
  onUnlockCustomize: (p: Full) => void;
  onOpenCustomize: (p: Full) => void;
  onUnlockFeatured: (p: Full) => void;
  onVerifyProduct?: (p: Full) => void;
  onDeleteProduct?: (p: Full) => void;
  onSaveDomain?: (pid: string, domain: string) => void;
  onVerifyDomain?: (pid: string) => void;
  onSavePreview: (
    pid: string,
    bg: string,
    accent: string,
    showWm: boolean,
    title: string,
    tagline: string,
  ) => void;
  onUpgrade: () => void;
  onBuyAdSpot?: (pid: string) => void;
  onNavigate: (page: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(() => {
    try {
      return new URLSearchParams(location.search).get("product") || "";
    } catch {
      return "";
    }
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>("");
  const [deletingId, setDeletingId] = useState<string>("");
  const [verifyOpenId, setVerifyOpenId] = useState<string>("");
  const stats = session.stats;
  const plan = session.plan;
  const isPremium = Boolean(plan?.is_premium);
  const freeLimit = plan?.free_limit ?? 2;
  const publishedCount = plan?.published_count ?? 0;

  const selectedProduct = selectedId
    ? session.mine.find((item) => item.id === selectedId)
    : undefined;

  if (isPremium && selectedProduct && selectedProduct.status === "published") {
    return (
      <ProductDashboardDetail
        p={selectedProduct}
        session={session}
        copied={copied}
        busy={busy}
        onBack={() => {
          setSelectedId("");
          history.replaceState(null, "", "/dashboard");
        }}
        onCopy={onCopy}
        onAdd={onAdd}
        onShare={onShare}
        onOpenAnalytics={onOpenAnalytics}
        onUnlockCustomize={onUnlockCustomize}
        onOpenCustomize={onOpenCustomize}
        onUnlockFeatured={onUnlockFeatured}
        onVerifyProduct={onVerifyProduct}
        onSavePreview={onSavePreview}
        onUpgrade={onUpgrade}
        onBuyAdSpot={onBuyAdSpot}
        onNavigate={onNavigate}
      />
    );
  }

  return (
    <div className="rr-dash">
      <div className="rr-dash-head">
        <div className="rr-dash-title-wrap">
          <h1>Dashboard</h1>
          <span
            className={`rr-chip ${isPremium ? "rr-chip-premium" : "rr-chip-muted"}`}
          >
            {isPremium ? "Paid Premium" : "Free plan"}
          </span>
        </div>
        <div className="rr-dash-head-actions">
          <button
            type="button"
            className="rr-btn rr-btn-outline rr-btn-sm"
            onClick={() => onNavigate("Discover")}
          >
            Back to leaderboard
          </button>
          {!isPremium && (
            <button
              type="button"
              className="rr-btn rr-btn-outline rr-btn-sm"
              disabled={busy}
              onClick={onUpgrade}
            >
              Upgrade (${plan?.price_usd ?? 29}/mo)
            </button>
          )}
          <button
            type="button"
            className="rr-btn rr-btn-accent rr-btn-sm"
            onClick={() => onAdd()}
          >
            <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
            <span>Add product</span>
          </button>
        </div>
      </div>

      {!isPremium && (
        <section className="rr-kpi-grid" aria-label="Your points summary">
          <div className="rr-kpi-card">
            <span>Account Wallet</span>
            <strong>{formatNumber(stats.balance)}</strong>
            <small>Combined across all products</small>
          </div>
          <div className="rr-kpi-card">
            <span>Lifetime points</span>
            <strong>{formatNumber(stats.lifetime)}</strong>
            <small>All-time referral earnings</small>
          </div>
        </section>
      )}

      <section className="rr-dash-section">
        <div className="rr-dash-section-head">
          <h2>
            Your products ({publishedCount}
            {isPremium ? "" : ` / ${freeLimit}`})
          </h2>
          <span className="rr-muted-line">
            {isPremium
              ? "Select View beside a product to open its dashboard and graphs"
              : "Free dashboard shows your points and lets you manage or delete products"}
          </span>
        </div>

        {!session.mine.length ? (
          <div className="rr-dash-table-card rr-dash-empty">
            <p>
              No products listed yet. Free accounts can publish up to {freeLimit}{" "}
              active products.
            </p>
            <button
              type="button"
              className="rr-btn rr-btn-accent rr-btn-sm"
              onClick={() => onAdd()}
            >
              List your first product
            </button>
          </div>
        ) : (
          <div className="rr-dash-table-card">
            <div className="rr-dash-picker-head">
              <span>Product</span>
              <span>Rank</span>
              <span>Weekly pts</span>
              <span>Visitors</span>
              <span>Status</span>
              <span className="rr-align-right">Dashboard</span>
            </div>

            {session.mine.map((p) => {
              const ranked = session.products.find((item) => item.id === p.id);
              const visitors =
                p.metrics.find((a) => a.kind === "visit")?.n || 0;
              return (
                <div key={p.id}>
                <div className="rr-dash-picker-row">
                  <div className="rr-dash-prod-cell">
                    <Logo p={p} size="sm" />
                    <div className="rr-dash-prod-meta">
                      <strong>{p.name}</strong>
                      <span>
                        {p.category} · {p.pricing}
                      </span>
                    </div>
                  </div>
                  <span className="rr-dash-num">
                    {ranked ? `#${ranked.rank}` : "—"}
                  </span>
                  <span className="rr-dash-num">
                    {ranked ? `${formatNumber(ranked.points)} pts` : "—"}
                  </span>
                  <span className="rr-dash-num">{formatNumber(visitors)}</span>
                  <span>
                    <span className="rr-chip">
                      {p.status
                        .replace("_", " ")
                        .replace(/^\w/, (c) => c.toUpperCase())}
                    </span>
                  </span>
                  <div className="rr-dash-row-actions">
                    {isPremium && p.status === "published" ? (
                      <button
                        type="button"
                        className="rr-btn rr-btn-accent rr-btn-sm"
                        onClick={() => {
                          setSelectedId(p.id);
                          history.replaceState(null, "", `/dashboard?product=${encodeURIComponent(p.id)}`);
                        }}
                      >
                        View
                      </button>
                    ) : !isPremium && p.status === "published" && !p.is_verified && p.verification_token && onVerifyProduct ? (
                      <button
                        type="button"
                        className="rr-btn rr-btn-outline rr-btn-sm"
                        onClick={() => setVerifyOpenId(verifyOpenId === p.id ? "" : p.id)}
                      >
                        {verifyOpenId === p.id ? "Close" : "Verify"}
                      </button>
                    ) : (
                      p.status !== "suspended" &&
                      p.status !== "published" && (
                        <button
                          type="button"
                          className="rr-btn rr-btn-outline rr-btn-sm"
                          onClick={() => onAdd(p)}
                        >
                          Edit draft
                        </button>
                      )
                    )}
                    {onDeleteProduct &&
                      (confirmDeleteId === p.id ? (
                        <>
                          <button
                            type="button"
                            className="rr-btn rr-btn-accent rr-btn-sm"
                            disabled={deletingId === p.id}
                            onClick={async () => {
                              setDeletingId(p.id);
                              try {
                                await onDeleteProduct(p);
                              } finally {
                                setDeletingId("");
                                setConfirmDeleteId("");
                              }
                            }}
                          >
                            {deletingId === p.id ? "Deleting..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            className="rr-btn rr-btn-outline rr-btn-sm"
                            disabled={deletingId === p.id}
                            onClick={() => setConfirmDeleteId("")}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="rr-btn rr-btn-outline rr-btn-sm"
                          style={{ color: "#b91c1c", borderColor: "#fecaca" }}
                          onClick={() => setConfirmDeleteId(p.id)}
                        >
                          Delete
                        </button>
                      ))}
                  </div>
                </div>
                {!isPremium && verifyOpenId === p.id && !p.is_verified && p.verification_token && onVerifyProduct && (
                  <div
                    style={{
                      padding: "12px 16px",
                      borderTop: "1px solid var(--border)",
                      background: "var(--bg)",
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    <small>
                      <strong>Verify {p.name}:</strong> add{" "}
                      <code>{p.verification_token}</code> to{" "}
                      <code>{p.url.replace(/\/$/, "")}/rankrush.txt</code>, or paste{" "}
                      <code>{`<meta name="rankrush-verify" content="${p.verification_token}" />`}</code>{" "}
                      in <code>&lt;head&gt;</code>, then click <strong>Verify now</strong>.
                    </small>
                    <div className="rr-btn-row">
                      <button
                        type="button"
                        className="rr-btn rr-btn-outline rr-btn-sm"
                        onClick={() => onCopy(`free-ver-${p.id}`, p.verification_token || "")}
                      >
                        {copied === `free-ver-${p.id}` ? "Copied" : "Copy code"}
                      </button>
                      <button
                        type="button"
                        className="rr-btn rr-btn-accent rr-btn-sm"
                        disabled={busy}
                        onClick={() => onVerifyProduct(p)}
                      >
                        Verify now
                      </button>
                    </div>
                  </div>
                )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {(session.badges || []).length > 0 && (
        <section className="rr-dash-section">
          <div className="rr-dash-section-head">
            <h2>Badges &amp; Achievements</h2>
            <span className="rr-muted-line">
              {(session.badges || []).filter((b) => b.unlocked).length} /{" "}
              {(session.badges || []).length} unlocked
            </span>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: 10,
            }}
          >
            {(session.badges || []).map((b) => (
              <div
                key={b.id}
                className="rr-dash-table-card"
                style={{
                  padding: "12px 14px",
                  display: "grid",
                  gap: 6,
                  opacity: b.unlocked ? 1 : 0.72,
                  borderColor: b.unlocked ? "var(--accent-border)" : undefined,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <strong style={{ fontSize: 13.5 }}>{b.label}</strong>
                  <span className={`rr-chip ${b.unlocked ? "rr-chip-premium" : "rr-chip-muted"}`}>
                    {b.unlocked ? "Unlocked" : `${b.progress}/${b.target}`}
                  </span>
                </div>
                <span className="rr-muted-line" style={{ fontSize: 12 }}>
                  {b.description}
                </span>
                <div className="rr-progress-track" aria-hidden="true">
                  <div
                    className={`rr-progress-fill ${b.unlocked ? "is-done" : ""}`}
                    style={{ width: `${Math.min(100, (b.progress / Math.max(1, b.target)) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {session.earnings.length > 0 && (
        <section className="rr-dash-section">
          <div className="rr-dash-section-head">
            <h2>Recent account activity</h2>
            <span className="rr-muted-line">
              {formatNumber(stats.balance)} available pts ·{" "}
              {formatNumber(stats.lifetime)} lifetime pts
            </span>
          </div>
          <div className="rr-dash-table-card">
            <div className="rr-dash-tx-head">
              <span>Event</span>
              <span>Date</span>
              <span className="rr-align-right">Points</span>
            </div>
            {session.earnings.slice(0, 10).map((e, i) => (
              <div className="rr-dash-tx-row" key={i}>
                <span className="rr-dash-tx-event">{eventLabel(e.kind)}</span>
                <span className="rr-dash-tx-date">{formatDate(e.ts)}</span>
                <span className="rr-align-right">
                  <span
                    className={`rr-tx-badge ${e.amount > 0 ? "is-pos" : "is-neg"}`}
                  >
                    {e.amount > 0 ? "+" : ""}
                    {e.amount}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
