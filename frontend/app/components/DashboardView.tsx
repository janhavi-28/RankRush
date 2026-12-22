"use client";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Share2,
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
  onSaveDomain,
  onVerifyDomain,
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
  onSaveDomain: (pid: string, domain: string) => void;
  onVerifyDomain: (pid: string) => void;
  onSavePreview: (pid: string, bg: string, accent: string, showWm: boolean, title: string, tagline: string) => void;
  onUpgrade: () => void;
  onNavigate: (page: string) => void;
}) {
  const stats = session.stats;
  const plan = session.plan;
  const totals = session.builder_totals || { visitors: 0, opens: 0, clicks: 0, products_count: 0 };
  const isPremium = Boolean(plan?.is_premium);
  const priceUsd = plan?.price_usd ?? 29;
  const freeLimit = plan?.free_limit ?? 2;
  const publishedCount = plan?.published_count ?? 0;

  return (
    <div className="rr-secondary-page">
      <div className="rr-page-heading">
        <div>
          <span className="rr-eyebrow">
            {isPremium ? "Paid Premium" : "Free plan"}
          </span>
          <h1>Your dashboard</h1>
          <p>
            Manage your products, copy your single referral link, and track
            engagement across all your listings.
          </p>
        </div>
        <button
          type="button"
          className="rr-btn rr-btn-outline"
          onClick={() => onNavigate("Discover")}
        >
          Back to leaderboard
        </button>
      </div>

      <div className="rr-kpi-grid rr-kpi-4">
        <div className="rr-kpi-card">
          <span>Available points</span>
          <strong>{formatNumber(stats.balance)}</strong>
        </div>
        <div className="rr-kpi-card">
          <span>Lifetime points</span>
          <strong>{formatNumber(stats.lifetime)}</strong>
        </div>
        <div className="rr-kpi-card">
          <span>Total visitors brought</span>
          <strong>{formatNumber(totals.visitors)}</strong>
        </div>
        <div className="rr-kpi-card">
          <span>Products listed</span>
          <strong>
            {publishedCount}
            {isPremium ? "" : ` / ${freeLimit}`}
          </strong>
        </div>
      </div>

      {!session.mine.length && (
        <section className="rr-panel">
          <h3>Ready to launch?</h3>
          <p>
            Free accounts can publish up to {freeLimit} active products. Upgrade
            to Premium anytime for unlimited listings, watermark removal, and
            custom domains.
          </p>
          <button
            type="button"
            className="rr-btn rr-btn-accent"
            onClick={() => onAdd()}
          >
            List your first product
          </button>
        </section>
      )}

      {session.mine.map((p) => {
        const ranked = session.products.find((item) => item.id === p.id);
        const target = ranked ? ranked.points + ranked.next_points : 0;
        const primaryCode =
          p.primary_code ||
          p.links.find((l) => l.channel === "generic")?.code ||
          p.links[0]?.code ||
          "";
        const singleUrl = `${location.origin}/p/${p.id}?ref=${primaryCode}`;
        const customActive = Boolean(p.customization_until && p.customization_until * 1000 > Date.now());
        const featuredActive = Boolean(p.featured_until && p.featured_until * 1000 > Date.now());
        const anActive = Boolean(p.analytics_active || stats.analytics_active);

        return (
          <section key={p.id} className="rr-panel">
            <div className="rr-panel-head">
              <Logo p={p} size="md" />
              <div className="rr-panel-head-info">
                <h3>{p.name}</h3>
                <span className="rr-muted-line">
                  {p.category} · {p.pricing}
                </span>
              </div>
              <span className="rr-chip">
                {p.status.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase())}
              </span>
            </div>

            {p.status === "published" ? (
              <>
                {ranked && (
                  <div className="rr-climb-box">
                    <div className="rr-climb-head">
                      <span className="rr-rank-badge is-r1">
                        #{ranked.rank} this week
                      </span>
                      <strong>{formatNumber(ranked.points)} weekly points</strong>
                    </div>
                    {ranked.rank === 1 ? (
                      <p>You hold #1 this week. Keep sharing to stay ahead.</p>
                    ) : (
                      <>
                        <p>
                          Earn <strong>{formatNumber(ranked.next_points)}</strong>{" "}
                          more {ranked.next_points === 1 ? "point" : "points"} to
                          pass the next product, or{" "}
                          <strong>{formatNumber(ranked.top_points)}</strong> to
                          claim #1.
                        </p>
                        <progress
                          value={ranked.points}
                          max={target || 1}
                          aria-label="Progress to next rank"
                        />
                      </>
                    )}
                    <div className="rr-btn-row">
                      <button
                        type="button"
                        className="rr-btn rr-btn-accent rr-btn-sm"
                        onClick={() => onShare(p)}
                      >
                        <Share2 size={14} aria-hidden="true" />
                        <span>Share &amp; Climb</span>
                      </button>
                      <button
                        type="button"
                        className="rr-btn rr-btn-outline rr-btn-sm"
                        onClick={() =>
                          anActive ? onOpenAnalytics(p) : onNavigate("Rewards")
                        }
                      >
                        <span>
                          {anActive ? "Open analytics" : "Analytics (50 pts)"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="rr-btn rr-btn-outline rr-btn-sm"
                        disabled={busy || (!customActive && stats.balance < 100)}
                        onClick={() =>
                          customActive ? onOpenCustomize(p) : onUnlockCustomize(p)
                        }
                      >
                        <span>
                          {customActive ? "Edit card style" : "Customize (100 pts)"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="rr-btn rr-btn-outline rr-btn-sm"
                        disabled={busy || featuredActive || stats.balance < 250}
                        onClick={() => onUnlockFeatured(p)}
                      >
                        <span>
                          {featuredActive
                            ? `Featured until ${formatDate(p.featured_until!)}`
                            : "Feature 48h (250 pts)"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <p>{p.description}</p>
                <a
                  className="rr-ext-link"
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {p.url}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>

                <div className="rr-kpi-grid rr-kpi-compact">
                  {[
                    ["open", "Link clicks"],
                    ["visit", "Unique visitors"],
                    ["out", "Website clicks"],
                  ].map(([k, label]) => (
                    <div key={k} className="rr-kpi-card">
                      <span>{label}</span>
                      <strong>
                        {p.metrics.find((a) => a.kind === k)?.n || 0}
                      </strong>
                    </div>
                  ))}
                </div>

                <h4>Your referral link</h4>
                <div className="rr-copy-bar">
                  <input type="text" readOnly value={singleUrl} aria-label={`Referral link for ${p.name}`} />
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
                  <p className="rr-muted-line rr-mt-sm">
                    Traffic sources:{" "}
                    {p.sources
                      .map((i) => `${channelLabel(i.channel)} ${i.n}`)
                      .join(", ") || "No visits yet"}
                  </p>
                )}

                <div className="rr-premium-box rr-mt">
                  <div className="rr-side-head">
                    <h4>Paid Premium settings</h4>
                    <span className={`rr-chip ${isPremium ? "rr-chip-premium" : "rr-chip-muted"}`}>
                      {isPremium ? "Unlocked" : "Money only"}
                    </span>
                  </div>

                  {!isPremium ? (
                    <div className="rr-premium-upsell">
                      <p className="rr-muted-line">
                        Paid Premium (${priceUsd}/mo) unlocks watermark removal,
                        verified custom domains, full social preview editing,
                        left &amp; right homepage showcase placement, always-on
                        analytics, and unlimited product listings.
                      </p>
                      <button
                        type="button"
                        className="rr-btn rr-btn-accent rr-btn-sm rr-mt-sm"
                        disabled={busy}
                        onClick={onUpgrade}
                      >
                        Upgrade to Premium (${priceUsd}/mo)
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="rr-two-col">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const domain = String(
                              new FormData(e.currentTarget).get("domain") || "",
                            );
                            onSaveDomain(p.id, domain);
                          }}
                        >
                          <label className="rr-label">
                            Custom domain
                            <input
                              name="domain"
                              placeholder="app.yourdomain.com"
                              defaultValue={p.custom_domain_info?.domain || ""}
                            />
                          </label>
                          {p.custom_domain_info && (
                            <small className="rr-field-help">
                              TXT: {p.custom_domain_info.token} ·{" "}
                              {p.custom_domain_info.verified ? "Verified" : "Pending DNS"}
                            </small>
                          )}
                          <div className="rr-btn-row">
                            <button
                              type="submit"
                              className="rr-btn rr-btn-outline rr-btn-xs"
                              disabled={busy}
                            >
                              Save domain
                            </button>
                            {p.custom_domain_info && !p.custom_domain_info.verified && (
                              <button
                                type="button"
                                className="rr-btn rr-btn-soft rr-btn-xs"
                                disabled={busy}
                                onClick={() => onVerifyDomain(p.id)}
                              >
                                Verify DNS
                              </button>
                            )}
                          </div>
                        </form>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const fd = new FormData(e.currentTarget);
                            onSavePreview(
                              p.id,
                              String(fd.get("bg") || "#faf8f5"),
                              String(fd.get("accent") || "#ea580c"),
                              fd.get("show_watermark") === "on",
                              String(fd.get("title") || ""),
                              String(fd.get("tagline") || ""),
                            );
                          }}
                        >
                          <label className="rr-label">
                            Preview background hex
                            <input
                              name="bg"
                              defaultValue={p.preview_settings?.bg || "#faf8f5"}
                            />
                          </label>
                          <label className="rr-label">
                            Preview accent hex
                            <input
                              name="accent"
                              defaultValue={p.preview_settings?.accent || "#ea580c"}
                            />
                          </label>
                          <label className="rr-label">
                            Custom preview title (optional)
                            <input
                              name="title"
                              maxLength={48}
                              placeholder={p.name}
                              defaultValue={p.preview_settings?.title || ""}
                            />
                          </label>
                          <label className="rr-label">
                            Custom preview tagline (optional)
                            <input
                              name="tagline"
                              maxLength={110}
                              placeholder={p.tagline}
                              defaultValue={p.preview_settings?.tagline || ""}
                            />
                          </label>
                          <label className="rr-check">
                            <input
                              type="checkbox"
                              name="show_watermark"
                              defaultChecked={Boolean(p.preview_settings?.show_watermark)}
                            />
                            <span>Show RankRush watermark</span>
                          </label>
                          <button
                            type="submit"
                            className="rr-btn rr-btn-outline rr-btn-xs"
                            disabled={busy}
                          >
                            Save preview style
                          </button>
                        </form>
                      </div>

                      <div className="rr-live-preview-wrap rr-mt">
                        <small className="rr-field-help">Live social preview image</small>
                        <img
                          className="rr-detail-shot"
                          src={`/preview/${p.id}.jpg?v=${p.preview_settings?.show_watermark ? 1 : 0}-${encodeURIComponent(p.preview_settings?.bg || "")}`}
                          alt={`${p.name} social preview`}
                        />
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                <p>
                  {p.status === "suspended"
                    ? `This product was hidden after a report: ${p.reason}`
                    : p.reason || "Your draft is private."}
                </p>
                {p.status !== "suspended" && (
                  <button
                    type="button"
                    className="rr-btn rr-btn-outline"
                    onClick={() => onAdd(p)}
                  >
                    Edit listing
                  </button>
                )}
              </>
            )}
          </section>
        );
      })}

      <section className="rr-panel">
        <div className="rr-panel-head">
          <div className="rr-panel-head-info">
            <h3>Points &amp; Premium rewards</h3>
            <span className="rr-muted-line">
              Spend points without lowering your weekly leaderboard rank
            </span>
          </div>
        </div>
        <button
          type="button"
          className="rr-btn rr-btn-outline"
          onClick={() => onNavigate("Rewards")}
        >
          <span>View rewards &amp; plans</span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </section>

      {session.earnings.length > 0 && (
        <section className="rr-panel">
          <h3>Points history</h3>
          <div className="rr-ledger-list">
            {session.earnings.map((e, i) => (
              <div className="rr-ledger-row" key={i}>
                <span className="rr-ledger-kind">{eventLabel(e.kind)}</span>
                <small>{formatDate(e.ts)}</small>
                <strong className={e.amount > 0 ? "is-pos" : "is-neg"}>
                  {e.amount > 0 ? "+" : ""}
                  {e.amount}
                </strong>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
