"use client";
import { FormEvent, useState } from "react";
import { BadgeCheck, Plus, Share2 } from "lucide-react";
import { Logo } from "./Logo";
import {
  api,
  categories,
  formatNumber,
  pointsFor,
  rankFor,
  type Product,
  type PremiumSpot,
  type RankTab,
  type Session,
} from "../types";

function SponsorSlot({
  spot,
  url,
  tintIndex,
  spotsLeft,
  spotLimit,
  priceUsd,
  onUpgrade,
}: {
  spot: PremiumSpot | null;
  url: string;
  tintIndex: number;
  spotsLeft: number;
  spotLimit: number;
  priceUsd: number;
  onUpgrade: () => void;
}) {
  if (!spot) {
    return (
      <button type="button" className="rr-sponsor-empty" onClick={onUpgrade}>
        <span className="rr-sponsor-plus" aria-hidden="true">
          <Plus size={11} strokeWidth={3} color="#ffffff" />
        </span>
        <strong>Advertise here</strong>
        <span>
          {spotsLeft}/{spotLimit} spots left ·
        </span>
        <small>${priceUsd}/mo</small>
      </button>
    );
  }

  return (
    <a
      className={`rr-sponsor-card rr-tint-${tintIndex % 6}`}
      href={url}
      target="_blank"
      rel="sponsored noopener"
    >
      <span className="rr-sponsor-ad">Ad</span>
      <img className="rr-sponsor-logo" src={spot.logo} alt={`${spot.name} logo`} />
      <strong className="rr-sponsor-name">{spot.name}</strong>
      <span className="rr-sponsor-desc">{spot.tagline}</span>
    </a>
  );
}

export function LeaderboardView({
  session,
  loading,
  tab,
  onTabChange,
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
  onOpenTodayPage?: () => void;
  onQuickList: (url: string, category: string) => void;
  onOpenProduct: (p: Product) => void;
  onShareProduct?: (p: Product) => void;
  onUpgrade: () => void;
  urlInputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const [category, setCategory] = useState("All");
  const [draftUrl, setDraftUrl] = useState("");

  const allProducts = session?.products || [];
  const premiumSpots = session?.premium_spots || [];
  const spotLimit = session?.premium_spot_limit ?? 10;
  const spotsLeft =
    session?.premium_spots_left ?? Math.max(0, spotLimit - premiumSpots.length);
  const leftSpots = premiumSpots.filter((_, idx) => idx % 2 === 0);
  const rightSpots = premiumSpots.filter((_, idx) => idx % 2 === 1);
  // Show filled paid spots plus only 1 "Advertise here" block per side while spots remain
  const leftSlots: (PremiumSpot | null)[] =
    spotsLeft > 0 && leftSpots.length < 5 ? [...leftSpots, null] : leftSpots;
  const rightSlots: (PremiumSpot | null)[] =
    spotsLeft > 0 && rightSpots.length < 5 ? [...rightSpots, null] : rightSpots;
  const priceUsd = session?.plan?.price_usd ?? 29;
  const claimPoints = session?.claim_top ? session.claim_top[tab] : 1;

  const filtered = allProducts
    .filter((p) => category === "All" || p.category === category)
    .sort((a, b) => {
      const pa = pointsFor(a, tab);
      const pb = pointsFor(b, tab);
      if (pb !== pa) return pb - pa;
      if (b.published !== a.published) return b.published - a.published;
      return a.id.localeCompare(b.id);
    });

  function handleLaunch(e: FormEvent) {
    e.preventDefault();
    const cleaned = draftUrl.trim();
    const normalized =
      cleaned && !/^https?:\/\//i.test(cleaned) ? "https://" + cleaned : cleaned;
    const chosenCategory = category === "All" ? categories[0] : category;
    setDraftUrl("");
    onQuickList(normalized, chosenCategory);
  }

  function spotUrl(spot: PremiumSpot | null): string {
    if (!spot) return "#";
    const match = allProducts.find((p) => p.id === spot.id);
    if (match?.url) return match.url;
    if (spot.domain) return `https://${spot.domain}`;
    return `/p/${spot.id}`;
  }

  const tabMeta: { id: RankTab; label: string }[] = [
    { id: "weekly", label: "Weekly" },
    { id: "today", label: "Today" },
    { id: "all", label: "All-time" },
  ];

  return (
    <div className="rr-home-wrap">
      <aside className="rr-rail rr-rail-left" aria-label="Sponsored products left">
        {leftSlots.map((spot, i) => (
          <SponsorSlot
            key={spot ? spot.id : `left-empty-${i}`}
            spot={spot}
            url={spotUrl(spot)}
            tintIndex={i * 2}
            spotsLeft={spotsLeft}
            spotLimit={spotLimit}
            priceUsd={priceUsd}
            onUpgrade={onUpgrade}
          />
        ))}
      </aside>

      <div className="rr-center-col">
        <section className="rr-hero">
          <div className="rr-hero-badge">
            <span className="rr-hero-dot" aria-hidden="true" />
            <span>Referral-ranked discovery · No bidding · No pay-to-rank</span>
          </div>

          <h1 className="rr-hero-title">
            Claim #1 with{" "}
            <span className="rr-hero-points">
              {formatNumber(claimPoints)}{" "}
              {claimPoints === 1 ? "point" : "points"}
            </span>
          </h1>
          <p className="rr-hero-sub">
            Submit your product instantly, share your referral link, and climb
            the public leaderboard through verified visits, signups and launches.
          </p>

          <form
            className="rr-launch-bar"
            onSubmit={handleLaunch}
            aria-label="List a product"
          >
            <input
              ref={urlInputRef}
              type="text"
              inputMode="url"
              aria-label="Product URL"
              placeholder="https://yourproduct.com"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
            />
            <button type="submit" className="rr-launch-submit">
              List product
            </button>
          </form>
        </section>

        <div className="rr-filters-bar">
          <div
            className="rr-timeframe-pills"
            role="tablist"
            aria-label="Ranking timeframe"
          >
            {tabMeta.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  className={`rr-pill-tab ${active ? "is-active" : ""}`}
                  onClick={() => onTabChange(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <select
            className="rr-cat-select"
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="All">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <section className="rr-board-card" aria-label="Product leaderboard">
          {loading && !session && (
            <div className="rr-board-empty">Loading leaderboard...</div>
          )}

          {session && (
            <>
              {filtered.map((p) => {
                const rank = rankFor(p, tab);
                const pts = pointsFor(p, tab);
                const isFirst = rank === 1;
                const isSecond = rank === 2;
                const isThird = rank === 3;

                return (
                  <div
                    key={p.id}
                    className={`rr-board-row ${isFirst ? "is-first" : isSecond ? "is-second" : isThird ? "is-third" : ""}`}
                  >
                    <button
                      type="button"
                      className="rr-board-main"
                      onClick={() => onOpenProduct(p)}
                    >
                      <span className="rr-board-rank">{rank}</span>
                      <Logo p={p} size="md" />
                      <div className="rr-board-info">
                        <strong className="rr-board-name">
                          {p.name}
                          {p.is_verified && (
                            <span
                              className="rr-verified-icon"
                              title="Verified owner"
                              aria-label="Verified owner"
                            >
                              <BadgeCheck size={14} aria-hidden="true" />
                            </span>
                          )}
                          {(p.awards || []).map((award) => {
                            const cls =
                              award === "Most Visits"
                                ? "rr-award-blue"
                                : award === "Most Loved"
                                  ? "rr-award-green"
                                  : "rr-award-orange";
                            return (
                              <span key={award} className={`rr-award-pill ${cls}`}>
                                {award}
                              </span>
                            );
                          })}
                        </strong>
                        <span className="rr-board-tagline">{p.tagline}</span>
                      </div>
                    </button>

                    <div className="rr-board-right">
                      <span className="rr-board-pts">
                        {formatNumber(pts)} pts
                      </span>
                      {onShareProduct && (
                        <button
                          type="button"
                          className="rr-share-icon-btn"
                          title={`Share ${p.name}`}
                          aria-label={`Share ${p.name}`}
                          onClick={() => onShareProduct(p)}
                        >
                          <Share2 size={14} aria-hidden="true" />
                        </button>
                      )}
                      <a
                        className={`rr-visit-btn ${isFirst ? "is-first" : ""}`}
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          api("out/" + p.id, {
                            code: "",
                            src: "",
                            referrer: document.referrer || "",
                          }).catch(() => {});
                        }}
                      >
                        Visit
                      </a>
                    </div>
                  </div>
                );
              })}

              {filtered.length < 3 && (
                <div className="rr-board-open-spot">
                  <span>Spot #3 is open. </span>
                  <button
                    type="button"
                    className="rr-claim-link"
                    onClick={() => urlInputRef.current?.focus()}
                  >
                    Claim it
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {spotsLeft > 0 && (
          <div style={{ display: "flex", justifyContent: "center", marginTop: 14 }}>
            <button
              type="button"
              className="rr-chip rr-chip-premium"
              onClick={onUpgrade}
              style={{
                cursor: "pointer",
                padding: "7px 14px",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              Get this spot at ${priceUsd}/mo · {spotsLeft}/{spotLimit} spots left
            </button>
          </div>
        )}

        <section className="rr-mobile-spots" aria-label="Sponsored products">
          <div className="rr-mobile-spots-grid">
            {premiumSpots.map((spot, i) => (
              <SponsorSlot
                key={`mob-${spot.id}`}
                spot={spot}
                url={spotUrl(spot)}
                tintIndex={i}
                spotsLeft={spotsLeft}
                spotLimit={spotLimit}
                priceUsd={priceUsd}
                onUpgrade={onUpgrade}
              />
            ))}
            {spotsLeft > 0 && (
              <SponsorSlot
                spot={null}
                url="#"
                tintIndex={0}
                spotsLeft={spotsLeft}
                spotLimit={spotLimit}
                priceUsd={priceUsd}
                onUpgrade={onUpgrade}
              />
            )}
          </div>
        </section>
      </div>

      <aside className="rr-rail rr-rail-right" aria-label="Sponsored products right">
        {rightSlots.map((spot, i) => (
          <SponsorSlot
            key={spot ? spot.id : `right-empty-${i}`}
            spot={spot}
            url={spotUrl(spot)}
            tintIndex={i * 2 + 1}
            spotsLeft={spotsLeft}
            spotLimit={spotLimit}
            priceUsd={priceUsd}
            onUpgrade={onUpgrade}
          />
        ))}
      </aside>
    </div>
  );
}
