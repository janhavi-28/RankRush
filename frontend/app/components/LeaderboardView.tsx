"use client";
import { FormEvent, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Eye,
  Link2,
  Plus,
  Search,
  Share2,
  Star,
  Tag,
} from "lucide-react";
import { Logo } from "./Logo";
import {
  cardInlineStyle,
  categories,
  eventLabel,
  formatNumber,
  gapFor,
  pointsFor,
  rankFor,
  timeAgo,
  visitorsFor,
  type Product,
  type PremiumSpot,
  type RankTab,
  type Session,
} from "../types";

function SideSpotCard({
  spot,
  tintIndex,
  onOpen,
}: {
  spot: PremiumSpot;
  tintIndex: number;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className={`rr-side-spot rr-tint-${tintIndex % 6}`}
      onClick={onOpen}
    >
      <img className="rr-spot-logo" src={spot.logo} alt={`${spot.name} logo`} />
      <strong className="rr-spot-name">{spot.name}</strong>
      <span className="rr-spot-tag">{spot.tagline}</span>
    </button>
  );
}

export function LeaderboardView({
  session,
  loading,
  tab,
  onTabChange,
  onOpenTodayPage,
  onQuickList,
  onOpenProduct,
  onShareProduct,
  onUpgrade,
  urlInputRef,
}: {
  session: Session | null;
  loading: boolean;
  tab: RankTab;
  onTabChange: (t: RankTab) => void;
  onOpenTodayPage: () => void;
  onQuickList: (url: string, category: string) => void;
  onOpenProduct: (p: Product) => void;
  onShareProduct: (p: Product) => void;
  onUpgrade: () => void;
  urlInputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [draftUrl, setDraftUrl] = useState("");
  const [draftCategory, setDraftCategory] = useState(categories[0]);

  const allProducts = session?.products || [];
  const featured = session?.featured || [];
  const premiumSpots = session?.premium_spots || [];
  const spotLimit = session?.premium_spot_limit ?? 12;
  const spotsLeft = session?.premium_spots_left ?? Math.max(0, spotLimit - premiumSpots.length);
  const leftSpots = premiumSpots.filter((_, idx) => idx % 2 === 0);
  const rightSpots = premiumSpots.filter((_, idx) => idx % 2 === 1);
  const priceUsd = session?.plan?.price_usd ?? 29;
  const claimPoints = session?.claim_top ? session.claim_top[tab] : 1;

  const filtered = allProducts
    .filter((p) => {
      const matchCat = category === "All" || p.category === category;
      const needle = query.trim().toLowerCase();
      const matchQuery =
        !needle ||
        [p.name, p.tagline, p.category, p.domain || ""]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      return matchCat && matchQuery;
    })
    .sort((a, b) => {
      const pa = pointsFor(a, tab);
      const pb = pointsFor(b, tab);
      if (pb !== pa) return pb - pa;
      if (b.published !== a.published) return b.published - a.published;
      return a.id.localeCompare(b.id);
    });

  const todayRanking = [...allProducts]
    .sort((a, b) => {
      if (b.points_today !== a.points_today) return b.points_today - a.points_today;
      if (b.points_week !== a.points_week) return b.points_week - a.points_week;
      return b.published - a.published;
    })
    .slice(0, 1);

  const live = session?.live;
  const stats = [
    {
      label: "Online now",
      value: live ? formatNumber(live.online_now) : "--",
      live: true,
    },
    {
      label: "Visitors today",
      value: live ? formatNumber(live.visitors_today) : "--",
    },
    {
      label: "Listed products",
      value: live ? formatNumber(live.products_count) : "--",
    },
    {
      label: "Referral points",
      value: live ? formatNumber(live.points_total) : "--",
    },
  ];

  const recentEvents = session?.recent_events || [];

  function handleLaunch(e: FormEvent) {
    e.preventDefault();
    const cleaned = draftUrl.trim();
    const normalized =
      cleaned && !/^https?:\/\//i.test(cleaned) ? "https://" + cleaned : cleaned;
    onQuickList(normalized, draftCategory);
  }

  const tabMeta: { id: RankTab; label: string }[] = [
    { id: "all", label: "All-time" },
    { id: "weekly", label: "Weekly" },
    { id: "today", label: "Today" },
  ];

  const tabSubLabel =
    tab === "all"
      ? "All-time leader"
      : tab === "today"
        ? "Resets daily at 00:00 IST"
        : "Resets Monday at 00:00 IST";

  function openSpot(spot: PremiumSpot) {
    const match = allProducts.find((p) => p.id === spot.id);
    if (match) {
      onOpenProduct(match);
    }
  }

  return (
    <div className="rr-home-frame">
      <aside className="rr-rail rr-rail-left" aria-label="Premium showcase left">
        {leftSpots.map((spot, i) => (
          <SideSpotCard
            key={spot.id}
            spot={spot}
            tintIndex={i * 2}
            onOpen={() => openSpot(spot)}
          />
        ))}
        {spotsLeft > 0 && leftSpots.length === 0 && (
          <button type="button" className="rr-spot-cta" onClick={onUpgrade}>
            <strong>Premium spot</strong>
            <span>{spotsLeft}/{spotLimit} spots left</span>
            <small>Upgrade ${priceUsd}/mo</small>
          </button>
        )}
      </aside>

      <div className="rr-home">
      <section className="rr-hero">
        <div className="rr-hero-badge">
          <span className="rr-live-dot" aria-hidden="true" />
          <span>Referral-ranked discovery · No bidding · No pay-to-rank</span>
        </div>

        <h1 className="rr-hero-title">
          Claim #1 with{" "}
          <span className="rr-hero-points">
            {formatNumber(claimPoints)} {claimPoints === 1 ? "point" : "points"}
          </span>
        </h1>

        <p className="rr-hero-sub">
          Submit your product instantly, share your referral link, and climb the
          public leaderboard through verified visits, signups and launches.
        </p>

        <form className="rr-launch-bar" onSubmit={handleLaunch} aria-label="List a product">
          <div className="rr-launch-field rr-launch-url">
            <Link2 size={16} className="rr-field-icon" aria-hidden="true" />
            <input
              ref={urlInputRef}
              type="text"
              inputMode="url"
              aria-label="Product URL"
              placeholder="https://yourproduct.com"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
            />
          </div>
          <div className="rr-launch-divider" aria-hidden="true" />
          <div className="rr-launch-field rr-launch-cat">
            <select
              aria-label="Product category"
              value={draftCategory}
              onChange={(e) => setDraftCategory(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="rr-btn rr-btn-accent rr-launch-submit">
            <Plus size={16} strokeWidth={2.5} />
            <span>List Product</span>
          </button>
        </form>

        <div className="rr-stats-strip" role="region" aria-label="Live statistics">
          {stats.map((item) => (
            <div key={item.label} className="rr-stat-pill">
              {item.live && <span className="rr-live-dot" aria-hidden="true" />}
              <strong>{item.value}</strong>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </section>

      {featured.length > 0 && (
        <section className="rr-featured-section" aria-label="Featured products">
          <div className="rr-featured-head">
            <h2>Featured spotlight</h2>
            <span className="rr-featured-note">
              Separate from referral leaderboard rank
            </span>
          </div>
          <div className="rr-featured-grid">
            {featured.map((p) => {
              const cs = p.card_style;
              return (
                <article
                  key={"feat-" + p.id}
                  className={`rr-featured-card ${cs?.glow_border ? "is-glow" : ""}`}
                  style={cardInlineStyle(cs)}
                >
                  {cs?.banner_url && (
                    <img
                      className="rr-card-banner"
                      src={cs.banner_url}
                      alt={`${p.name} banner`}
                    />
                  )}
                  <button
                    type="button"
                    className="rr-featured-inner"
                    onClick={() => onOpenProduct(p)}
                  >
                    <Logo p={p} size="md" />
                    <div className="rr-featured-info">
                      <div className="rr-product-title-row">
                        <h3>{p.name}</h3>
                        <span className="rr-chip rr-chip-featured">Featured</span>
                      </div>
                      <p>{p.tagline}</p>
                      <div className="rr-product-meta">
                        <span className="rr-chip">{p.category}</span>
                        {cs?.offer_code && (
                          <span className="rr-offer-pill">
                            <Tag size={11} aria-hidden="true" />
                            {cs.offer_code}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <div className="rr-board-layout">
        <section className="rr-board-main" aria-label="Product leaderboard">
          <div className="rr-controls">
            <div className="rr-tab-group" role="tablist" aria-label="Ranking timeframe">
              {tabMeta.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    className={`rr-tab-btn ${active ? "is-active" : ""}`}
                    onClick={() => onTabChange(item.id)}
                  >
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="rr-search-wrap">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search products"
                placeholder="Search products..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="rr-cat-row" role="group" aria-label="Category filters">
            {["All", ...categories].map((c) => (
              <button
                key={c}
                type="button"
                className={`rr-cat-pill ${category === c ? "is-active" : ""}`}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="rr-list-header">
            <span className="rr-list-title">
              {tab === "all"
                ? "All-time leaderboard"
                : tab === "today"
                  ? "Today's leaderboard"
                  : "Weekly leaderboard"}
            </span>
            <span className="rr-list-meta">{tabSubLabel}</span>
          </div>

          {loading && !session && (
            <div className="rr-empty-card">Loading leaderboard...</div>
          )}

          {session && (
            <div className="rr-rank-list">
              {filtered.map((p) => {
                const rank = rankFor(p, tab);
                const pts = pointsFor(p, tab);
                const vis = visitorsFor(p, tab);
                const gap = gapFor(p, tab);
                const isTop = rank === 1;
                const isPodium = rank >= 1 && rank <= 3;
                const cs = p.card_style;
                const displayDomain = p.custom_domain || p.domain;

                return (
                  <article
                    key={p.id}
                    className={`rr-product-card ${isTop ? "is-first" : ""} ${cs?.glow_border ? "is-glow" : ""}`}
                    style={cardInlineStyle(cs)}
                  >
                    {cs?.banner_url && (
                      <img
                        className="rr-card-banner"
                        src={cs.banner_url}
                        alt={`${p.name} banner`}
                      />
                    )}
                    <div className="rr-product-row">
                      <button
                        type="button"
                        className="rr-product-main"
                        onClick={() => onOpenProduct(p)}
                      >
                        <span
                          className={`rr-rank-badge ${isPodium ? `is-r${rank}` : ""}`}
                          aria-label={`Rank ${rank}`}
                        >
                          #{rank}
                        </span>

                        <Logo p={p} size="md" />

                        <div className="rr-product-info">
                          <div className="rr-product-title-row">
                            <h3 className="rr-product-name">{p.name}</h3>
                            {displayDomain && (
                              <span className="rr-product-domain">{displayDomain}</span>
                            )}
                            {cs?.badge && (
                              <span className="rr-chip rr-chip-premium">Premium</span>
                            )}
                          </div>
                          <p className="rr-product-desc">{p.tagline}</p>
                          <div className="rr-product-meta">
                            <span className="rr-chip">{p.category}</span>
                            <span className="rr-chip rr-chip-muted">{p.pricing}</span>
                            <span className="rr-meta-item" title="Validated unique visitors">
                              <Eye size={13} aria-hidden="true" />
                              <span>
                                {formatNumber(vis)} {vis === 1 ? "visitor" : "visitors"}
                              </span>
                            </span>
                            <span className="rr-meta-item rr-rating-pill" title="Independent user rating">
                              <Star size={12} fill="currentColor" aria-hidden="true" />
                              <span>
                                {p.stars ? `${Number(p.stars).toFixed(1)} (${p.votes})` : "No reviews"}
                              </span>
                            </span>
                            {cs?.offer_code && (
                              <span className="rr-offer-pill">
                                <Tag size={11} aria-hidden="true" />
                                {cs.offer_text ? `${cs.offer_text}: ` : ""}
                                {cs.offer_code}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      <div className="rr-product-side">
                        <div className="rr-points-box">
                          <span className="rr-points-num">
                            {formatNumber(pts)}
                          </span>
                          <span className="rr-points-unit">
                            {pts === 1 ? "pt" : "pts"}
                          </span>
                        </div>

                        <div className="rr-product-actions">
                          <button
                            type="button"
                            className="rr-btn rr-btn-soft rr-btn-xs"
                            aria-label={`Share ${p.name}`}
                            onClick={() => onShareProduct(p)}
                          >
                            <Share2 size={13} aria-hidden="true" />
                            <span>Share</span>
                          </button>
                          <button
                            type="button"
                            className="rr-btn rr-btn-outline rr-btn-xs"
                            aria-label={`View details for ${p.name}`}
                            onClick={() => onOpenProduct(p)}
                          >
                            <span>{cs?.cta_label || "Details"}</span>
                            <ArrowUpRight size={13} aria-hidden="true" />
                          </button>
                        </div>

                        {rank > 1 && gap > 0 && category === "All" && !query && (
                          <span className="rr-gap-hint">+{formatNumber(gap)} to pass</span>
                        )}
                        {isTop && (
                          <span className="rr-gap-hint is-leading">Leading</span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}

              {!allProducts.length && (
                <div className="rr-empty-card">
                  <p>No products listed yet. Be the first to launch and claim #1.</p>
                  <button
                    type="button"
                    className="rr-btn rr-btn-accent rr-btn-sm"
                    onClick={() => urlInputRef.current?.focus()}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>List the first product</span>
                  </button>
                </div>
              )}

              {allProducts.length > 0 && !filtered.length && (
                <div className="rr-empty-card">
                  <p>No products match your current filter.</p>
                  <button
                    type="button"
                    className="rr-btn rr-btn-outline rr-btn-sm"
                    onClick={() => {
                      setQuery("");
                      setCategory("All");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="rr-sidebar" aria-label="Today's ranking and scoring">
          <div className="rr-side-card">
            <div className="rr-side-head">
              <div className="rr-side-title-group">
                <h2>Today&apos;s ranking</h2>
                <span className="rr-side-tag">IST</span>
              </div>
              <button
                type="button"
                className="rr-see-all-link"
                onClick={onOpenTodayPage}
              >
                <span>See all</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>

            <div className="rr-today-list">
              {!todayRanking.length && (
                <p className="rr-muted-line">No products ranked today yet.</p>
              )}
              {todayRanking.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="rr-today-row"
                  onClick={() => onOpenProduct(p)}
                >
                  <span className="rr-mini-rank is-r1">#1</span>
                  <Logo p={p} size="sm" />
                  <div className="rr-today-info">
                    <strong>{p.name}</strong>
                    <span>
                      {formatNumber(p.visitors_today)}{" "}
                      {p.visitors_today === 1 ? "visit" : "visits"} today
                    </span>
                  </div>
                  <span className="rr-today-pts">+{formatNumber(p.points_today)}</span>
                </button>
              ))}
            </div>
          </div>

          {recentEvents.length > 0 && (
            <div className="rr-side-card">
              <div className="rr-side-head">
                <h2>Live activity</h2>
                <span className="rr-live-dot" aria-hidden="true" />
              </div>
              <div className="rr-activity-list">
                {recentEvents.slice(0, 5).map((ev, i) => (
                  <div key={`${ev.product_id}-${ev.ts}-${i}`} className="rr-activity-row">
                    <div className="rr-activity-copy">
                      <strong>{ev.product_name}</strong>
                      <span>
                        {eventLabel(ev.kind)} · {timeAgo(ev.ts)}
                      </span>
                    </div>
                    <span className="rr-activity-pts">+{ev.amount}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {premiumSpots.length > 0 && (
        <section className="rr-mobile-spots" aria-label="Premium showcase">
          <div className="rr-list-header">
            <span className="rr-list-title">Premium showcase</span>
            <button type="button" className="rr-text-link" onClick={onUpgrade}>
              {spotsLeft}/{spotLimit} spots left · ${priceUsd}/mo
            </button>
          </div>
          <div className="rr-mobile-spots-grid">
            {premiumSpots.map((spot, i) => (
              <SideSpotCard
                key={"mob-" + spot.id}
                spot={spot}
                tintIndex={i}
                onOpen={() => openSpot(spot)}
              />
            ))}
          </div>
        </section>
      )}
      </div>

      <aside className="rr-rail rr-rail-right" aria-label="Premium showcase right">
        {rightSpots.map((spot, i) => (
          <SideSpotCard
            key={spot.id}
            spot={spot}
            tintIndex={i * 2 + 1}
            onOpen={() => openSpot(spot)}
          />
        ))}
        <button type="button" className="rr-spot-cta" onClick={onUpgrade}>
          <strong>Feature here</strong>
          <span>{spotsLeft}/{spotLimit} spots left</span>
          <small>Paid Premium · ${priceUsd}/mo</small>
        </button>
      </aside>
    </div>
  );
}
