# RankRush — Summary

## What it is
- Referral-ranked product discovery platform.
- Rankings come strictly from verified referrals and engagement (no pay-to-rank).
- Flow: List product -> Share short `/r/<code>` link -> Earn points -> Climb leaderboard -> Unlock rewards.

## Free Plan
- Up to 2 active published products.
- Dashboard shows only points (available/lifetime + recent activity) and product rows with **Delete** (no View / graphs).
- Compete on Today, Weekly, and All-time leaderboards.
- Short referral links (`/r/<code>`) for X, LinkedIn, Reddit, WhatsApp, and generic sharing.
- Earn and spend points without losing leaderboard rank.
- Watermark stays visible on social preview images.
- Basic social preview styling.
- Advanced analytics available via points (50 pts for 48 hours).
- No homepage left/right sponsor rail spots.
- Paid or Freemium founders can submit 5–50 single-use trial codes to earn 48 hours of Advanced Analytics free and +5 bonus points once approved.

## Paid Premium (\$29/month)
- Unlimited active published products.
- Homepage left and right sponsor rails (5 per side, 10 active spots total).
- RankRush watermark removed from social preview images by default.
- Full 10-color background and accent palette for social previews, plus custom title and tagline.
- Full product dashboard with **View** (24h hourly and 7d daily sparklines, unique visitors, link clicks, website clicks, traffic sources) and **Delete**.
- Automatic activation via Razorpay Checkout (no manual approval needed).
- Still referral-only on the leaderboard (does not buy a higher rank).
- Same Partner 2-day Pro pass submission access if product is Paid/Freemium.

## Points & Rewards
- 50 pts: Advanced analytics for 48 hours (always free on Paid Premium).
- 100 pts: Card customization for 3 days.
- 250 pts: Featured placement for 2 days.
- 250 pts: Partner 2-day Pro pass (1 single-use trial code per product per user).
- Optional 5–50 coupon codes submitted in listing modal or Dashboard (Paid/Freemium): +5 bonus points once per product + 48 hours of Advanced Analytics free + future benefits on Admin approval.

## Verification, Auth & Safety
- Major public domains are blocked on metadata fetch and publish.
- Duplicate URLs are blocked early on **Fetch website details** (`409`) and on publish.
- Same-domain work email publishes immediately as **Verified**.
- Any verified company email (signed in or via 6-digit OTP, including parent company emails) makes GitHub, LinkedIn, and WhatsApp optional.
- Personal email only (Gmail/Yahoo/Outlook without verified company email) requires GitHub URL, LinkedIn URL, and WhatsApp number and waits as `pending_review` in **Admin -> Requests**.
- Delete uses inline **Delete -> Confirm / Cancel** with its own state (removes product + child rows; keeps earned `ledger` points).
- Direct company-email SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`) supported for OTPs and approval alerts (Resend API kept as optional fallback).
- Supabase auth uses `flowType: "implicit"` with `/?recovery=1` guard so magic links and password resets work across tabs/browsers and surface errors clearly.
- Admin panel (`janhavikolekar33@gmail.com` only) has **Users**, **Products**, **Requests**, **Passes**, **Payments**, and **Reports** tabs.

## Pending Setup (External)
- Add `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` in Render (and optionally in Supabase Custom SMTP to remove Supabase's hourly email rate limit).
- Rotate `RAZORPAY_KEY_SECRET` before switching from test mode to live payments.
- Confirm Supabase **Redirect URLs** includes `https://rankrush-et49.onrender.com/**`.
