"use client";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Eye,
  Search,
  Share2,
  Star,
  Tag,
} from "lucide-react";
import { Logo } from "./Logo";
import {
  cardInlineStyle,
  categories,
  formatNumber,
  gapFor,
  pointsFor,
  rankFor,
  visitorsFor,
  type Product,
  type Session,
} from "../types";

export function TodayRankingView({
  session,
  loading,
  onBack,
  onOpenProduct,
  onShareProduct,
}: {
  session: Session | null;
  loading: boolean;
  onBack: () => void;
  onOpenProduct: (p: Product) => void;
  onShareProduct: (p: Product) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");

  const allProducts = session?.products || [];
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
      const pa = pointsFor(a, "today");
      const pb = pointsFor(b, "today");
      if (pb !== pa) return pb - pa;
      if (b.points_week !== a.points_week) return b.points_week - a.points_week;
      if (b.published !== a.published) return b.published - a.published;
      return a.id.localeCompare(b.id);
    });

  return (
    <div className="rr-today-page">
      <div className="rr-today-page-head">
        <button
          type="button"
          className="rr-btn rr-btn-outline rr-btn-sm"
          onClick={onBack}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Back to Leaderboard</span>
        </button>

        <div className="rr-today-page-title">
          <div>
            <h1>Today&apos;s ranking</h1>
            <p>Full daily leaderboard · Resets daily at 00:00 IST</p>
          </div>
        </div>
      </div>

      <div className="rr-controls">
        <div className="rr-search-wrap rr-search-wide">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search today's products"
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

      {loading && !session && (
        <div className="rr-empty-card">Loading today&apos;s ranking...</div>
      )}

      {session && (
        <div className="rr-rank-list">
          {filtered.map((p) => {
            const rank = rankFor(p, "today");
            const pts = pointsFor(p, "today");
            const vis = visitorsFor(p, "today");
            const gap = gapFor(p, "today");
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
                        <span className="rr-meta-item" title="Validated unique visitors today">
                          <Eye size={13} aria-hidden="true" />
                          <span>
                            {formatNumber(vis)} {vis === 1 ? "visit" : "visits"} today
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
                      <span className="rr-points-num">{formatNumber(pts)}</span>
                      <span className="rr-points-unit">{pts === 1 ? "pt" : "pts"}</span>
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

          {!filtered.length && (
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
    </div>
  );
}
