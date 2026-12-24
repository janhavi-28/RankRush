"use client";
import { useState } from "react";
import {
  ArrowUpRight,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  MousePointerClick,
  Package,
  Plus,
  Share2,
  TrendingUp,
} from "lucide-react";
import { Logo } from "./Logo";
import {
  channelLabel,
  eventLabel,
  formatDate,
  formatNumber,
  type Full,
  type Session,
} from "../types";

const BG_PALETTE = [
  { hex: "#fafaf8", label: "Warm Off-White" },
  { hex: "#ffffff", label: "Pure White" },
  { hex: "#fff3ea", label: "Soft Peach" },
  { hex: "#eef5fd", label: "Soft Sky" },
  { hex: "#f0fdf4", label: "Soft Mint" },
  { hex: "#f5f3ff", label: "Soft Lavender" },
  { hex: "#fefce8", label: "Soft Cream" },
  { hex: "#fdf2f8", label: "Soft Blush" },
  { hex: "#17150f", label: "Near Black" },
  { hex: "#1e293b", label: "Slate Dark" },
];

const ACCENT_PALETTE = [
  { hex: "#b64500", label: "Burnt Orange" },
  { hex: "#ea580c", label: "Vibrant Orange" },
  { hex: "#17150f", label: "Near Black" },
  { hex: "#2563eb", label: "Royal Blue" },
  { hex: "#059669", label: "Emerald" },
  { hex: "#7c3aed", label: "Violet" },
  { hex: "#db2777", label: "Pink" },
  { hex: "#dc2626", label: "Crimson" },
  { hex: "#d97706", label: "Amber" },
  { hex: "#0d9488", label: "Teal" },
];

function isLightHex(hex: string) {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

function Sparkline({
  values,
  color,
  id,
}: {
  values: number[];
  color: string;
  id: string;
}) {
  const data = values.length >= 2 ? values : [0, values[0] || 0];
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const w = 260;
  const h = 44;
  const padTop = 6;
  const padBottom = 3;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - padBottom - ((v - min) / span) * (h - padTop - padBottom);
    return [x, y] as const;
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
      <path d={area} fill={color} fillOpacity="0.1" />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        data-id={id}
      />
    </svg>
  );
}

function ColorPalettePicker({
  label,
  colors,
  value,
  onChange,
}: {
  label: string;
  colors: { hex: string; label: string }[];
  value: string;
  onChange: (hex: string) => void;
}) {
  const normalized = (value || "").toLowerCase();
  return (
    <div className="rr-palette-group">
      <span className="rr-palette-label">{label}</span>
      <div className="rr-palette-grid" role="radiogroup" aria-label={label}>
        {colors.map((c) => {
          const active = normalized === c.hex.toLowerCase();
          const checkColor = isLightHex(c.hex) ? "#17150f" : "#ffffff";
          return (
            <button
              key={c.hex}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${c.label} (${c.hex})`}
              title={c.label}
              className={`rr-swatch ${active ? "is-active" : ""}`}
              style={{ backgroundColor: c.hex }}
              onClick={() => onChange(c.hex)}
            >
              {active && <Check size={13} strokeWidth={3} color={checkColor} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ProductSettingsDrawer({
  p,
  isPremium,
  priceUsd,
  stats,
  busy,
  customActive,
  featuredActive,
  singleUrl,
  primaryCode,
  copied,
  onCopy,
  onUnlockCustomize,
  onOpenCustomize,
  onUnlockFeatured,
  onSavePreview,
  onUpgrade,
}: {
  p: Full;
  isPremium: boolean;
  priceUsd: number;
  stats: Session["stats"];
  busy: boolean;
  customActive: boolean;
  featuredActive: boolean;
  singleUrl: string;
  primaryCode: string;
  copied: string;
  onCopy: (code: string, url: string) => void;
  onUnlockCustomize: (p: Full) => void;
  onOpenCustomize: (p: Full) => void;
  onUnlockFeatured: (p: Full) => void;
  onSavePreview: (
    pid: string,
    bg: string,
    accent: string,
    showWm: boolean,
    title: string,
    tagline: string,
  ) => void;
  onUpgrade: () => void;
}) {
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

  return (
    <div className="rr-dash-drawer">
      <div className="rr-dash-drawer-top">
        <div className="rr-dash-ref-box">
          <span className="rr-palette-label">Your referral link</span>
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
          {p.sources && (
            <small className="rr-muted-line">
              Traffic sources:{" "}
              {p.sources
                .map((i) => `${channelLabel(i.channel)} ${i.n}`)
                .join(", ") || "No visits yet"}
            </small>
          )}
        </div>

        <div className="rr-dash-perks">
          <span className="rr-palette-label">Quick actions</span>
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

      <div className="rr-dash-prem-section">
        <div className="rr-dash-prem-head">
          <h4>Social preview &amp; watermark</h4>
          <span
            className={`rr-chip ${isPremium ? "rr-chip-premium" : "rr-chip-muted"}`}
          >
            {isPremium ? "Premium unlocked" : "Paid Premium"}
          </span>
        </div>

        {!isPremium ? (
          <div className="rr-dash-upsell">
            <p className="rr-muted-line">
              Paid Premium (${priceUsd}/mo) unlocks custom social preview colors,
              watermark removal, homepage showcase rails, always-on analytics,
              and unlimited product listings.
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
  );
}

function buildSeries(
  earnings: Session["earnings"],
  filterKinds: string[] | null,
  cumulative: boolean,
  fallbackTotal: number,
): number[] {
  const buckets = 7;
  const nowSec = Math.floor(Date.now() / 1000);
  const daySec = 86400;
  const arr = Array(buckets).fill(0);
  let matched = 0;

  for (const e of earnings) {
    if (filterKinds && !filterKinds.includes(e.kind)) continue;
    if (e.amount <= 0 && cumulative) continue;
    const ageDays = Math.floor((nowSec - e.ts) / daySec);
    if (ageDays >= 0 && ageDays < buckets) {
      arr[buckets - 1 - ageDays] += e.amount > 0 ? e.amount : 0;
      matched += 1;
    }
  }

  if (matched === 0 && fallbackTotal > 0) {
    return [0, 0, 0, 0, 0, Math.max(0, Math.floor(fallbackTotal * 0.6)), fallbackTotal];
  }
  if (!cumulative) return arr;
  let running = 0;
  const totalInWindow = arr.reduce((a, b) => a + b, 0);
  if (fallbackTotal > totalInWindow) {
    running = fallbackTotal - totalInWindow;
  }
  return arr.map((v) => {
    running += v;
    return running;
  });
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
  onSavePreview,
  onUpgrade,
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
  onNavigate: (page: string) => void;
}) {
  const [openId, setOpenId] = useState<string>(session.mine[0]?.id || "");
  const stats = session.stats;
  const plan = session.plan;
  const totals = session.builder_totals || {
    visitors: 0,
    opens: 0,
    clicks: 0,
    products_count: 0,
  };
  const isPremium = Boolean(plan?.is_premium);
  const priceUsd = plan?.price_usd ?? 29;
  const freeLimit = plan?.free_limit ?? 2;
  const publishedCount = plan?.published_count ?? 0;

  const visitorSeries = buildSeries(session.earnings, ["visit"], false, totals.visitors);
  const clickSeries = buildSeries(session.earnings, ["share", "visit"], false, totals.opens);
  const outSeries = buildSeries(session.earnings, ["visit", "signup"], false, totals.clicks);
  const balanceSeries = buildSeries(session.earnings, null, true, stats.balance);
  const lifetimeSeries = buildSeries(session.earnings, null, true, stats.lifetime);
  const productsSeries = buildSeries(session.earnings, ["listing"], true, publishedCount);

  const sourceTotalsMap = new Map<string, number>();
  for (const prod of session.mine) {
    for (const s of prod.sources || []) {
      if (s.n > 0) {
        sourceTotalsMap.set(s.channel, (sourceTotalsMap.get(s.channel) || 0) + s.n);
      }
    }
  }
  const sourceTotals = [...sourceTotalsMap.entries()]
    .map(([channel, n]) => ({ channel, label: channelLabel(channel), n }))
    .sort((a, b) => b.n - a.n);
  const totalSourceVisits = sourceTotals.reduce((sum, s) => sum + s.n, 0);
  const channelColors: Record<string, string> = {
    x: "#17150f",
    twitter: "#17150f",
    linkedin: "#0a66c2",
    reddit: "#ff4500",
    whatsapp: "#16a34a",
    generic: "#b64500",
  };

  const kpis = [
    {
      id: "visitors",
      label: "Total Visitors",
      value: formatNumber(totals.visitors),
      sub: "Unique qualifying visits",
      icon: Eye,
      color: "#16a34a",
      series: visitorSeries,
    },
    {
      id: "opens",
      label: "Link Clicks",
      value: formatNumber(totals.opens),
      sub: "Referral link opens",
      icon: MousePointerClick,
      color: "#2563eb",
      series: clickSeries,
    },
    {
      id: "clicks",
      label: "Website Clicks",
      value: formatNumber(totals.clicks),
      sub: "Outbound site visits",
      icon: ArrowUpRight,
      color: "#b64500",
      series: outSeries,
    },
    {
      id: "balance",
      label: "Available Points",
      value: formatNumber(stats.balance),
      sub: "Spendable balance",
      icon: Award,
      color: "#059669",
      series: balanceSeries,
    },
    {
      id: "lifetime",
      label: "Lifetime Points",
      value: formatNumber(stats.lifetime),
      sub: "Earned all-time",
      icon: TrendingUp,
      color: "#4f46e5",
      series: lifetimeSeries,
    },
    {
      id: "products",
      label: "Products Listed",
      value: isPremium
        ? `${publishedCount}`
        : `${publishedCount} / ${freeLimit}`,
      sub: isPremium ? "Paid Premium · Unlimited" : "Free plan limit",
      icon: Package,
      color: "#5c584d",
      series: productsSeries,
    },
  ];

  return (
    <div className="rr-dash">
      <div className="rr-dash-head">
        <div className="rr-dash-title-wrap">
          <h1>Overview</h1>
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

      <section className="rr-overview-grid" aria-label="Dashboard metrics">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.id} className="rr-overview-card">
              <div className="rr-overview-card-head">
                <span className="rr-overview-label">{item.label}</span>
                <Icon size={16} className="rr-overview-icon" aria-hidden="true" />
              </div>
              <strong className="rr-overview-value">{item.value}</strong>
              <span className="rr-overview-sub">{item.sub}</span>
              <Sparkline
                values={item.series}
                color={item.color}
                id={item.id}
              />
            </div>
          );
        })}
      </section>

      <section className="rr-dash-section">
        <div className="rr-dash-section-head">
          <h2>Where visitors came from</h2>
          <span className="rr-muted-line">
            {totalSourceVisits === 0
              ? "No source data yet"
              : `${formatNumber(totalSourceVisits)} total tracked ${totalSourceVisits === 1 ? "visit" : "visits"}`}
          </span>
        </div>
        <div className="rr-dash-table-card rr-sources-card">
          {sourceTotals.length === 0 ? (
            <p className="rr-muted-line">
              Share your referral link on X, LinkedIn, Reddit, or WhatsApp to see where your visitors come from.
            </p>
          ) : (
            <div className="rr-sources-list">
              {sourceTotals.map((s) => {
                const pct = totalSourceVisits > 0 ? Math.round((s.n / totalSourceVisits) * 100) : 0;
                const barColor = channelColors[s.channel.toLowerCase()] || "#5c584d";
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
                        style={{ width: `${Math.max(4, pct)}%`, backgroundColor: barColor }}
                      />
                    </div>
                    <strong className="rr-source-count">
                      {formatNumber(s.n)}{" "}
                      <span>({pct}%)</span>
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
          <h2>Your products</h2>
          <button
            type="button"
            className="rr-text-link"
            onClick={() => onNavigate("Rewards")}
          >
            Rewards &amp; plans
          </button>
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
            <div className="rr-dash-table-head">
              <span>Product</span>
              <span>Rank</span>
              <span>Points</span>
              <span>Visitors</span>
              <span>Clicks</span>
              <span>Status</span>
              <span className="rr-align-right">Actions</span>
            </div>

            {session.mine.map((p) => {
              const ranked = session.products.find((item) => item.id === p.id);
              const primaryCode =
                p.primary_code ||
                p.links.find((l) => l.channel === "generic")?.code ||
                p.links[0]?.code ||
                "";
              const singleUrl = `${location.origin}/p/${p.id}?ref=${primaryCode}`;
              const customActive = Boolean(
                p.customization_until &&
                  p.customization_until * 1000 > Date.now(),
              );
              const featuredActive = Boolean(
                p.featured_until && p.featured_until * 1000 > Date.now(),
              );
              const anActive = Boolean(
                p.analytics_active || stats.analytics_active,
              );
              const visitors =
                p.metrics.find((a) => a.kind === "visit")?.n || 0;
              const clicks = p.metrics.find((a) => a.kind === "out")?.n || 0;
              const isOpen = openId === p.id;

              return (
                <div key={p.id} className="rr-dash-product-item">
                  <div className="rr-dash-table-row">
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
                    <span className="rr-dash-num">
                      {formatNumber(visitors)}
                    </span>
                    <span className="rr-dash-num">{formatNumber(clicks)}</span>

                    <span>
                      <span className="rr-chip">
                        {p.status
                          .replace("_", " ")
                          .replace(/^\w/, (c) => c.toUpperCase())}
                      </span>
                    </span>

                    <div className="rr-dash-row-actions">
                      {p.status === "published" ? (
                        <>
                          <button
                            type="button"
                            className="rr-btn rr-btn-outline rr-btn-xs"
                            title="Copy referral link"
                            onClick={() => onCopy(primaryCode, singleUrl)}
                          >
                            {copied === primaryCode ? (
                              <Check size={12} aria-hidden="true" />
                            ) : (
                              <Copy size={12} aria-hidden="true" />
                            )}
                            <span>
                              {copied === primaryCode ? "Copied" : "Link"}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="rr-btn rr-btn-outline rr-btn-xs"
                            onClick={() => onShare(p)}
                          >
                            <Share2 size={12} aria-hidden="true" />
                            <span>Share</span>
                          </button>
                          <button
                            type="button"
                            className="rr-btn rr-btn-outline rr-btn-xs"
                            onClick={() =>
                              anActive
                                ? onOpenAnalytics(p)
                                : onNavigate("Rewards")
                            }
                          >
                            <span>{anActive ? "Analytics" : "50 pts"}</span>
                          </button>
                          <button
                            type="button"
                            className={`rr-btn rr-btn-xs ${isOpen ? "rr-btn-accent" : "rr-btn-outline"}`}
                            aria-expanded={isOpen}
                            onClick={() => setOpenId(isOpen ? "" : p.id)}
                          >
                            <span>Style</span>
                            {isOpen ? (
                              <ChevronUp size={13} aria-hidden="true" />
                            ) : (
                              <ChevronDown size={13} aria-hidden="true" />
                            )}
                          </button>
                        </>
                      ) : (
                        p.status !== "suspended" && (
                          <button
                            type="button"
                            className="rr-btn rr-btn-outline rr-btn-xs"
                            onClick={() => onAdd(p)}
                          >
                            Edit listing
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {p.status === "published" && isOpen && (
                    <ProductSettingsDrawer
                      p={p}
                      isPremium={isPremium}
                      priceUsd={priceUsd}
                      stats={stats}
                      busy={busy}
                      customActive={customActive}
                      featuredActive={featuredActive}
                      singleUrl={singleUrl}
                      primaryCode={primaryCode}
                      copied={copied}
                      onCopy={onCopy}
                      onUnlockCustomize={onUnlockCustomize}
                      onOpenCustomize={onOpenCustomize}
                      onUnlockFeatured={onUnlockFeatured}
                      onSavePreview={onSavePreview}
                      onUpgrade={onUpgrade}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {session.earnings.length > 0 && (
        <section className="rr-dash-section">
          <div className="rr-dash-section-head">
            <h2>Recent activity</h2>
          </div>
          <div className="rr-dash-table-card">
            <div className="rr-dash-tx-head">
              <span>Event</span>
              <span>Date</span>
              <span className="rr-align-right">Points</span>
            </div>
            {session.earnings.slice(0, 12).map((e, i) => (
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
