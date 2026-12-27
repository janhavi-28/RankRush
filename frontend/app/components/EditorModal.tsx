"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, RefreshCw } from "lucide-react";
import { Logo } from "./Logo";
import {
  ACCENT_PALETTE,
  BG_PALETTE,
  ColorPalettePicker,
} from "./ColorPalette";
import {
  api,
  categories,
  fallbackImage,
  imageToJpeg,
  prices,
  type Full,
} from "../types";

const FREE_EMAILS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
  "live.com",
]);

function isWorkEmail(email: string): boolean {
  if (!email || !email.includes("@")) return false;
  const mailDom = email.split("@")[1].trim().toLowerCase();
  return Boolean(mailDom && !FREE_EMAILS.has(mailDom));
}

function checkDomainMatch(email: string, rawUrl: string): boolean {
  if (!email || !email.includes("@") || !rawUrl) return false;
  const mailDom = email.split("@")[1].trim().toLowerCase();
  if (!mailDom || FREE_EMAILS.has(mailDom)) return false;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
    return Boolean(host && (host === mailDom || host.endsWith("." + mailDom)));
  } catch {
    return false;
  }
}

export function EditorModal({
  initial,
  prefillUrl,
  prefillCategory,
  isPremium,
  userEmail,
  save,
  busy,
}: {
  initial?: Full;
  prefillUrl?: string;
  prefillCategory?: string;
  isPremium?: boolean;
  userEmail?: string;
  save: (data: any) => void;
  busy: boolean;
}) {
  const [logo, setLogo] = useState(initial?.logo || "");
  const [shot, setShot] = useState(initial?.shot || "");
  const [bg, setBg] = useState(
    (initial?.preview_settings?.bg || "#fafaf8").toLowerCase(),
  );
  const [accent, setAccent] = useState(
    (initial?.preview_settings?.accent || "#b64500").toLowerCase(),
  );
  const [showWm, setShowWm] = useState(
    initial?.preview_settings
      ? Boolean(initial.preview_settings.show_watermark)
      : !isPremium,
  );
  const [error, setError] = useState("");
  const [fetching, setFetching] = useState(false);
  const [fetched, setFetched] = useState(false);
  const [serverEmailMatch, setServerEmailMatch] = useState<boolean | null>(null);
  const [typedUrl, setTypedUrl] = useState(initial?.url || prefillUrl || "");
  const [selectedPricing, setSelectedPricing] = useState(initial?.pricing || prices[0]);
  const [companyEmail, setCompanyEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMsg, setOtpMsg] = useState("");
  const [otpErr, setOtpErr] = useState("");
  const [verifiedCompanyEmail, setVerifiedCompanyEmail] = useState("");
  const [preview, setPreview] = useState<any>(null);
  const form = useRef<HTMLFormElement>(null);
  const autoFetchedRef = useRef(false);

  const verifiedOtpMatchesProduct =
    Boolean(verifiedCompanyEmail) && checkDomainMatch(verifiedCompanyEmail, typedUrl);
  const emailMatches =
    verifiedOtpMatchesProduct ||
    (serverEmailMatch !== null
      ? serverEmailMatch
      : checkDomainMatch(userEmail || "", typedUrl));
  const hasCompanyEmail =
    Boolean(verifiedCompanyEmail) || isWorkEmail(userEmail || "");
  const needsApproval =
    !initial?.is_verified && Boolean(typedUrl) && !emailMatches;

  async function sendOtp() {
    if (!companyEmail.trim() || otpBusy) return;
    setOtpBusy(true);
    setOtpMsg("");
    setOtpErr("");
    try {
      const res = await api("verify-email/send", { email: companyEmail.trim() });
      setOtpSent(true);
      setOtpMsg(
        res.dev_mode
          ? "Code printed in server terminal (RESEND_API_KEY not set in this environment)."
          : `6-digit code sent to ${res.email}.`,
      );
    } catch (e: any) {
      setOtpErr(e.message || "Could not send verification code.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function confirmOtp() {
    if (!companyEmail.trim() || otpCode.trim().length !== 6 || otpBusy) return;
    setOtpBusy(true);
    setOtpMsg("");
    setOtpErr("");
    try {
      const res = await api("verify-email/confirm", {
        email: companyEmail.trim(),
        code: otpCode.trim(),
      });
      setVerifiedCompanyEmail(res.email);
      setOtpSent(false);
      setOtpCode("");
      setOtpMsg(
        checkDomainMatch(res.email, typedUrl)
          ? `Verified ${res.email}. Your product can now publish immediately.`
          : `Verified ${res.email}. This will be attached to your approval request for faster Admin review.`,
      );
    } catch (e: any) {
      setOtpErr(e.message || "Invalid or expired code.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function fetchDetails(rawUrl: string) {
    const trimmed = rawUrl.trim();
    if (!trimmed || fetching) return;
    setTypedUrl(trimmed);
    setFetching(true);
    setError("");
    try {
      const info = await api("metadata", { url: trimmed });
      if (typeof info.email_matches_domain === "boolean") {
        setServerEmailMatch(info.email_matches_domain);
      }
      for (const key of ["name", "tagline", "description"]) {
        const field = form.current?.elements.namedItem(key) as
          | HTMLInputElement
          | HTMLTextAreaElement
          | null;
        if (field && info[key] && (!field.value || !fetched)) {
          field.value = info[key];
        }
      }
      if (info.logo) setLogo(info.logo);
      if (info.shot) setShot(info.shot);
      setFetched(true);
      if (!info.name && !info.description) {
        setError("No metadata was found. Enter the details manually.");
      }
    } catch (problem: any) {
      setError(
        problem.message +
          (String(problem.message || "").toLowerCase().includes("already listed")
            ? ""
            : " You can enter details manually, but the website must be reachable to publish."),
      );
    } finally {
      setFetching(false);
    }
  }

  useEffect(() => {
    if (!initial && prefillUrl && !autoFetchedRef.current) {
      autoFetchedRef.current = true;
      fetchDetails(prefillUrl);
    }
  }, [initial, prefillUrl]);

  function collect() {
    const fields = Object.fromEntries(new FormData(form.current!).entries());
    return {
      ...fields,
      id: initial?.id || "",
      company_email: verifiedCompanyEmail || "",
      logo: logo || fallbackImage(String(fields.name), 200),
      shot: shot || fallbackImage(String(fields.name), 800),
      ...(isPremium
        ? { previewStyle: { bg, accent, show_watermark: showWm } }
        : {}),
    };
  }

  const startUrl = initial?.url || prefillUrl || "";
  const startCat = initial?.category || prefillCategory || categories[0];

  return (
    <>
      <h2>{initial ? "Edit listing" : "List your product"}</h2>
      <p className="rr-modal-lead">
        Publishes straight to the leaderboard after automated URL and spam
        checks. No manual approval queue.
      </p>

      <form
        ref={form}
        hidden={Boolean(preview)}
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          setPreview(collect());
        }}
      >
        <label className="rr-label">
          Product website URL
          <input
            name="url"
            type="url"
            required
            pattern="https://.+"
            defaultValue={startUrl}
            placeholder="https://yourproduct.com"
            onChange={(e) => {
              setTypedUrl(e.currentTarget.value);
              setServerEmailMatch(null);
            }}
            onBlur={(e) => {
              if (e.currentTarget.value && e.currentTarget.value !== initial?.url) {
                fetchDetails(e.currentTarget.value);
              }
            }}
          />
        </label>

        <button
          type="button"
          className="rr-btn rr-btn-outline rr-btn-wide"
          disabled={fetching}
          onClick={() =>
            fetchDetails(
              (form.current?.elements.namedItem("url") as HTMLInputElement).value,
            )
          }
        >
          <RefreshCw size={14} className={fetching ? "rr-spin" : ""} aria-hidden="true" />
          <span>{fetching ? "Fetching website details..." : "Fetch website details"}</span>
        </button>

        <small className="rr-field-help">
          Available title, description, logo and social image are filled
          automatically. Edit any field before publishing.
        </small>

        <label className="rr-label">
          Product name
          <input
            name="name"
            minLength={2}
            maxLength={48}
            required
            defaultValue={initial?.name}
            placeholder="Your product name"
          />
        </label>

        <label className="rr-label">
          Tagline
          <input
            name="tagline"
            minLength={5}
            maxLength={110}
            required
            defaultValue={initial?.tagline}
            placeholder="One clear sentence describing what it does"
          />
        </label>

        <label className="rr-label">
          Description
          <textarea
            name="description"
            required
            minLength={10}
            maxLength={1600}
            defaultValue={initial?.description}
            placeholder="How does it work and who is it built for?"
          />
        </label>

        <div className="rr-two-col">
          <label className="rr-label">
            Category
            <select name="category" defaultValue={startCat}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="rr-label">
            Pricing
            <select
              name="pricing"
              value={selectedPricing}
              onChange={(e) => setSelectedPricing(e.currentTarget.value)}
            >
              {prices.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>

        {(selectedPricing === "Paid" || selectedPricing === "Freemium") && (
          <div className="rr-alert rr-alert-note" style={{ display: "grid", gap: 8 }}>
            <strong>Share coupon codes (Optional)</strong>
            <small>
              If you give 5–50 single-use trial coupon codes, you may get 5 bonus
              points and future benefits once approved (plus 48h Advanced Analytics free).
            </small>
            <label className="rr-label">
              Offer label
              <input
                name="pass_label"
                maxLength={60}
                defaultValue="2-day Pro pass"
                placeholder="2-day Pro pass"
              />
            </label>
            <label className="rr-label">
              Single-use coupon codes (one per line or comma-separated)
              <textarea
                name="pass_codes"
                rows={3}
                maxLength={4000}
                placeholder={"PRO-TRIAL-001\nPRO-TRIAL-002\nPRO-TRIAL-003\nPRO-TRIAL-004\nPRO-TRIAL-005"}
              />
            </label>
          </div>
        )}

        {["Logo", "Social preview image"].map((label, i) => {
          const ready = i ? Boolean(shot) : Boolean(logo);
          return (
            <label key={label} className="rr-label">
              <span className="rr-label-row">
                {label}
                {ready && (
                  <span className="rr-inline-ok">
                    <Check size={13} aria-hidden="true" /> Ready
                  </span>
                )}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  try {
                    const f = e.target.files?.[0];
                    if (f) {
                      const dataUrl = await imageToJpeg(f, i ? 1200 : 200);
                      (i ? setShot : setLogo)(dataUrl);
                      setError("");
                    }
                  } catch (err: any) {
                    setError(err.message);
                  }
                }}
              />
            </label>
          );
        })}

        {isPremium && (
          <div className="rr-editor-colors">
            <ColorPalettePicker
              label="Preview background color"
              colors={BG_PALETTE}
              value={bg}
              onChange={setBg}
            />
            <ColorPalettePicker
              label="Preview accent color"
              colors={ACCENT_PALETTE}
              value={accent}
              onChange={setAccent}
            />
            <label className="rr-check">
              <input
                type="checkbox"
                checked={showWm}
                onChange={(e) => setShowWm(e.target.checked)}
              />
              <span>Show RankRush watermark</span>
            </label>
          </div>
        )}

        {verifiedCompanyEmail && verifiedOtpMatchesProduct && (
          <div className="rr-alert rr-alert-note">
            <strong>Company email verified:</strong> {verifiedCompanyEmail}. You can
            publish immediately without manual approval.
          </div>
        )}

        {needsApproval && (
          <div className="rr-alert rr-alert-note" style={{ display: "grid", gap: 10 }}>
            <strong>Verify with company email OTP or request approval</strong>
            <small>
              Your signed-in email ({userEmail}) does not match this product domain.
              Verify a company email with a 6-digit OTP (same domain publishes instantly;
              parent company domain fast-tracks Admin review), or provide proof links below.
            </small>
            <div style={{ display: "grid", gap: 8 }}>
              <label className="rr-label">
                Company email (optional for faster verification)
                <div className="rr-copy-bar" style={{ gap: 6 }}>
                  <input
                    type="email"
                    value={companyEmail}
                    disabled={Boolean(verifiedCompanyEmail)}
                    onChange={(e) => {
                      setCompanyEmail(e.currentTarget.value);
                      if (otpErr) setOtpErr("");
                    }}
                    placeholder="contact@yourcompany.com"
                  />
                  {!verifiedCompanyEmail && (
                    <button
                      type="button"
                      className="rr-btn rr-btn-outline rr-btn-sm"
                      disabled={otpBusy || !companyEmail.trim()}
                      onClick={sendOtp}
                    >
                      {otpBusy ? "Sending..." : otpSent ? "Resend OTP" : "Send OTP"}
                    </button>
                  )}
                </div>
              </label>
              {otpSent && !verifiedCompanyEmail && (
                <div className="rr-copy-bar" style={{ gap: 6 }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.currentTarget.value.replace(/\D/g, ""))}
                    placeholder="Enter 6-digit OTP"
                    aria-label="6-digit OTP code"
                  />
                  <button
                    type="button"
                    className="rr-btn rr-btn-accent rr-btn-sm"
                    disabled={otpBusy || otpCode.length !== 6}
                    onClick={confirmOtp}
                  >
                    Verify OTP
                  </button>
                </div>
              )}
              {otpErr && (
                <p role="alert" className="rr-alert rr-alert-error" style={{ margin: 0 }}>
                  {otpErr}
                </p>
              )}
              {otpMsg && <small className="rr-inline-ok">{otpMsg}</small>}
              {verifiedCompanyEmail && !verifiedOtpMatchesProduct && (
                <small className="rr-inline-ok">
                  Verified parent company email: {verifiedCompanyEmail}
                </small>
              )}
            </div>
            <label className="rr-label">
              GitHub profile or repo URL{hasCompanyEmail ? " (optional)" : ""}
              <input
                name="github_url"
                type="url"
                required={!hasCompanyEmail}
                pattern="https?://.+"
                placeholder="https://github.com/yourname/yourrepo"
              />
            </label>
            <label className="rr-label">
              LinkedIn profile URL{hasCompanyEmail ? " (optional)" : ""}
              <input
                name="linkedin_url"
                type="url"
                required={!hasCompanyEmail}
                pattern="https?://.+"
                placeholder="https://linkedin.com/in/yourname"
              />
            </label>
            <label className="rr-label">
              WhatsApp number{hasCompanyEmail ? " (optional)" : ""}
              <input
                name="whatsapp"
                type="tel"
                required={!hasCompanyEmail}
                minLength={7}
                maxLength={40}
                placeholder="+91 98765 43210"
              />
            </label>
            <label className="rr-label">
              Short note (optional)
              <input
                name="proof_note"
                maxLength={600}
                placeholder="Anything else confirming you built this product"
              />
            </label>
          </div>
        )}

        <label className="rr-check">
          <input type="checkbox" required />
          <span>I built this product or have permission to list it.</span>
        </label>

        {error && <p className="rr-alert rr-alert-error">{error}</p>}

        <button type="submit" className="rr-btn rr-btn-accent rr-btn-wide">
          <span>Preview listing</span>
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      </form>

      {preview && (
        <div className="rr-preview-step">
          <div className="rr-preview-head">
            <Logo p={preview} size="md" />
            <div>
              <h3>{preview.name}</h3>
              <span className="rr-chip">{preview.category}</span>
            </div>
          </div>
          <p className="rr-preview-tagline">{preview.tagline}</p>
          <img className="rr-detail-shot" src={preview.shot} alt="Social preview" />
          <p>{preview.description}</p>
          <small className="rr-field-help">
            {preview.url} · {preview.pricing} · {preview.category}
          </small>
          <p className="rr-alert rr-alert-note">
            {needsApproval
              ? "Because your email does not match the product domain, this listing will be saved for Admin approval and will appear on the leaderboard once verified."
              : "Publishing puts your product live immediately and generates unique referral links for X, LinkedIn, Reddit, WhatsApp and direct sharing."}
          </p>
          <div className="rr-btn-row">
            <button
              type="button"
              className="rr-btn rr-btn-ghost"
              onClick={() => setPreview(null)}
            >
              Edit
            </button>
            <button
              type="button"
              disabled={busy}
              className="rr-btn rr-btn-outline"
              onClick={() => save({ ...preview, submit: false })}
            >
              Save draft
            </button>
            <button
              type="button"
              disabled={busy}
              className="rr-btn rr-btn-accent"
              onClick={() => save({ ...preview, submit: true })}
            >
              {needsApproval ? "Request approval" : "Publish Product"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
