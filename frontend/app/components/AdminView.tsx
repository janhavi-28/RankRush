"use client";
import { useEffect, useState } from "react";
import { BadgeCheck, RefreshCw, Search, ShieldCheck, Users } from "lucide-react";
import { Logo } from "./Logo";
import { api, formatDate, formatNumber, type Full, type Session } from "../types";

type AdminSummary = {
  total_users: number;
  premium_users: number;
  free_users: number;
  published_products: number;
  verified_products: number;
  open_reports: number;
  paid_orders: number;
  pending_passes?: number;
  pending_requests?: number;
};

type AdminListingRequest = {
  product: string;
  product_name: string;
  product_url: string;
  category: string;
  pricing: string;
  owner_email: string;
  owner_name: string;
  github_url: string;
  linkedin_url: string;
  whatsapp: string;
  note: string;
  verified_company_email?: string;
  status: string;
  created: number;
};

type AdminPassBatch = {
  product: string;
  product_name: string;
  owner_email: string;
  label: string;
  status: string;
  count: number;
};

type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  admin: boolean;
  joined: number;
  plan: string;
  is_premium: boolean;
  is_comped: boolean;
  expires: number;
  balance: number;
  products_count: number;
};

type AdminProduct = {
  id: string;
  name: string;
  url: string;
  category: string;
  pricing: string;
  status: string;
  owner_email: string;
  owner_name: string;
  created: number;
  is_verified: boolean;
  verification_method: string;
};

type AdminPayment = {
  id: string;
  order_id: string;
  payment_id: string;
  amount_cents: number;
  currency: string;
  status: string;
  created: number;
  user_email: string;
  user_name: string;
};

type AdminOverview = {
  summary: AdminSummary;
  users: AdminUser[];
  products: AdminProduct[];
  payments: AdminPayment[];
  partner_batches?: AdminPassBatch[];
  listing_requests?: AdminListingRequest[];
};

export function AdminView({
  session,
  busy,
  onModerate,
  onRefreshState,
}: {
  session: Session;
  busy: boolean;
  onModerate: (p: Full, action: "dismiss" | "hide", reason: string) => void;
  onRefreshState: () => Promise<void>;
}) {
  const [tab, setTab] = useState<"users" | "products" | "requests" | "passes" | "payments" | "reports">("users");
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");

  async function load() {
    setLoading(true);
    setErr("");
    try {
      const res = (await api("admin/overview")) as AdminOverview;
      setData(res);
    } catch (e: any) {
      setErr(e.message || "Unable to load admin overview.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function act(fn: () => Promise<void>, okMsg: string) {
    setWorking(true);
    setErr("");
    setNote("");
    try {
      await fn();
      await load();
      await onRefreshState();
      setNote(okMsg);
    } catch (e: any) {
      setErr(e.message || "Action failed.");
    } finally {
      setWorking(false);
    }
  }

  const q = query.trim().toLowerCase();
  const filteredUsers = (data?.users || []).filter(
    (u) => !q || `${u.name} ${u.email} ${u.plan}`.toLowerCase().includes(q),
  );
  const filteredProducts = (data?.products || []).filter(
    (p) => !q || `${p.name} ${p.url} ${p.owner_email} ${p.status}`.toLowerCase().includes(q),
  );
  const s = data?.summary;

  return (
    <div className="rr-dash">
      <div className="rr-dash-head">
        <div className="rr-dash-title-wrap">
          <h1>Admin panel</h1>
          <span className="rr-chip rr-chip-premium">Admin only</span>
        </div>
        <button
          type="button"
          className="rr-btn rr-btn-outline rr-btn-sm"
          disabled={loading || working}
          onClick={load}
        >
          <RefreshCw size={14} className={loading ? "rr-spin" : ""} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {err && <p role="alert" className="rr-alert rr-alert-error">{err}</p>}
      {note && <p role="status" className="rr-alert rr-alert-note">{note}</p>}

      {s && (
        <section className="rr-kpi-grid rr-kpi-4" aria-label="Admin summary metrics">
          <div className="rr-kpi-card">
            <span>Total users</span>
            <strong>{formatNumber(s.total_users)}</strong>
          </div>
          <div className="rr-kpi-card">
            <span>Paid Premium</span>
            <strong>{formatNumber(s.premium_users)}</strong>
          </div>
          <div className="rr-kpi-card">
            <span>Free users</span>
            <strong>{formatNumber(s.free_users)}</strong>
          </div>
          <div className="rr-kpi-card">
            <span>Published / Verified</span>
            <strong>
              {formatNumber(s.published_products)} / {formatNumber(s.verified_products)}
            </strong>
          </div>
        </section>
      )}

      <div className="rr-filters-bar">
        <div className="rr-timeframe-pills" role="tablist" aria-label="Admin sections">
          {(
            [
              ["users", `Users (${s?.total_users ?? 0})`],
              ["products", `Products (${s?.published_products ?? 0})`],
              ["requests", `Requests (${s?.pending_requests ?? 0})`],
              ["passes", `Passes (${s?.pending_passes ?? 0})`],
              ["payments", `Payments (${s?.paid_orders ?? 0})`],
              ["reports", `Reports (${session.queue.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`rr-pill-tab ${tab === id ? "is-active" : ""}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {(tab === "users" || tab === "products") && (
          <div className="rr-search-wrap">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search users or products..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}
      </div>

      {loading && !data && (
        <div className="rr-dash-table-card rr-dash-empty">Loading admin data...</div>
      )}

      {tab === "users" && data && (
        <div className="rr-dash-table-card rr-table-wrap">
          <table className="rr-compare-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Plan</th>
                <th>Products</th>
                <th>Points</th>
                <th>Joined</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.name}</strong>
                    <div className="rr-muted-line">{u.email}</div>
                  </td>
                  <td>
                    <span className={`rr-chip ${u.is_premium ? "rr-chip-premium" : ""}`}>
                      {u.is_premium ? (u.is_comped ? "Premium (Free)" : "Premium") : "Free"}
                    </span>
                  </td>
                  <td>{u.products_count}</td>
                  <td>{formatNumber(u.balance)}</td>
                  <td>{formatDate(u.joined)}</td>
                  <td>
                    {u.is_comped ? (
                      <span className="rr-muted-line">Configured free</span>
                    ) : u.is_premium ? (
                      <button
                        type="button"
                        className="rr-btn rr-btn-outline rr-btn-xs"
                        disabled={working}
                        onClick={() =>
                          act(
                            () => api("admin/plan", { email: u.email, plan: "free", days: 1 }),
                            `Moved ${u.email} to Free plan.`,
                          )
                        }
                      >
                        Set Free
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="rr-btn rr-btn-accent rr-btn-xs"
                        disabled={working}
                        onClick={() =>
                          act(
                            () => api("admin/plan", { email: u.email, plan: "premium", days: 30 }),
                            `Granted 30 days of Premium to ${u.email}.`,
                          )
                        }
                      >
                        Grant Premium
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!filteredUsers.length && (
                <tr>
                  <td colSpan={6} className="rr-muted-line">
                    <Users size={14} aria-hidden="true" /> No matching users.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "products" && data && (
        <div className="rr-dash-table-card rr-table-wrap">
          <table className="rr-compare-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Verification</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                    <div className="rr-muted-line">{p.url}</div>
                  </td>
                  <td>
                    <span>{p.owner_email}</span>
                  </td>
                  <td>
                    <span className="rr-chip">{p.status}</span>
                  </td>
                  <td>
                    {p.is_verified ? (
                      <span className="rr-verified-pill">
                        <BadgeCheck size={13} aria-hidden="true" />
                        <span>Verified ({p.verification_method || "manual"})</span>
                      </span>
                    ) : (
                      <span className="rr-muted-line">Unverified</span>
                    )}
                  </td>
                  <td>
                    <div className="rr-btn-row">
                      <button
                        type="button"
                        className="rr-btn rr-btn-outline rr-btn-xs"
                        disabled={working}
                        onClick={() =>
                          act(
                            () => api(`admin/products/${p.id}/verify`, { verified: !p.is_verified }),
                            `${p.name} marked ${!p.is_verified ? "Verified" : "Unverified"}.`,
                          )
                        }
                      >
                        <ShieldCheck size={12} aria-hidden="true" />
                        <span>{p.is_verified ? "Unverify" : "Verify"}</span>
                      </button>
                      <button
                        type="button"
                        className="rr-btn rr-btn-outline rr-btn-xs"
                        disabled={working}
                        onClick={() =>
                          act(
                            () =>
                              api(`admin/products/${p.id}/status`, {
                                status: p.status === "suspended" ? "published" : "suspended",
                              }),
                            `${p.name} is now ${p.status === "suspended" ? "published" : "hidden"}.`,
                          )
                        }
                      >
                        {p.status === "suspended" ? "Restore" : "Hide"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "requests" && data && (
        <div className="rr-dash-table-card rr-table-wrap">
          <table className="rr-compare-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Owner</th>
                <th>Proof of ownership</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {(data.listing_requests || []).map((r) => (
                <tr key={r.product}>
                  <td>
                    <strong>{r.product_name}</strong>
                    <div className="rr-muted-line">
                      <a href={r.product_url} target="_blank" rel="noopener noreferrer">
                        {r.product_url}
                      </a>
                    </div>
                  </td>
                  <td>
                    <strong>{r.owner_name}</strong>
                    <div className="rr-muted-line">{r.owner_email}</div>
                  </td>
                  <td>
                    <div style={{ display: "grid", gap: 4, fontSize: 13 }}>
                      {r.verified_company_email && (
                        <span className="rr-chip rr-chip-premium" style={{ width: "fit-content" }}>
                          Company email verified: {r.verified_company_email}
                        </span>
                      )}
                      {r.github_url && (
                        <a href={r.github_url} target="_blank" rel="noopener noreferrer">
                          GitHub: {r.github_url}
                        </a>
                      )}
                      {r.linkedin_url && (
                        <a href={r.linkedin_url} target="_blank" rel="noopener noreferrer">
                          LinkedIn: {r.linkedin_url}
                        </a>
                      )}
                      {r.whatsapp && <span>WhatsApp: {r.whatsapp}</span>}
                      {r.note && <span className="rr-muted-line">Note: {r.note}</span>}
                    </div>
                  </td>
                  <td>
                    <span className={`rr-chip ${r.status === "approved" ? "rr-chip-premium" : ""}`}>
                      {r.status}
                    </span>
                  </td>
                  <td>
                    {r.status === "pending" ? (
                      <div className="rr-btn-row">
                        <button
                          type="button"
                          className="rr-btn rr-btn-accent rr-btn-xs"
                          disabled={working}
                          onClick={() =>
                            act(
                              () => api(`admin/requests/${r.product}/approve`, {}),
                              `${r.product_name} approved and published as Verified.`,
                            )
                          }
                        >
                          Approve &amp; Verify
                        </button>
                        <button
                          type="button"
                          className="rr-btn rr-btn-outline rr-btn-xs"
                          disabled={working}
                          onClick={() =>
                            act(
                              () =>
                                api(`admin/requests/${r.product}/reject`, {
                                  reason: "Ownership could not be verified.",
                                }),
                              `${r.product_name} request rejected.`,
                            )
                          }
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="rr-muted-line">{formatDate(r.created)}</span>
                    )}
                  </td>
                </tr>
              ))}
              {!(data.listing_requests || []).length && (
                <tr>
                  <td colSpan={5} className="rr-muted-line">
                    No approval requests yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "passes" && data && (
        <div className="rr-dash-table-card rr-table-wrap">
          <table className="rr-compare-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Owner</th>
                <th>Pass label</th>
                <th>Status</th>
                <th>Count</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {(data.partner_batches || []).map((b, idx) => (
                <tr key={`${b.product}-${b.status}-${idx}`}>
                  <td><strong>{b.product_name}</strong></td>
                  <td>{b.owner_email}</td>
                  <td>{b.label}</td>
                  <td>
                    <span className={`rr-chip ${b.status === "available" ? "rr-chip-premium" : ""}`}>
                      {b.status}
                    </span>
                  </td>
                  <td>{b.count}</td>
                  <td>
                    <div className="rr-btn-row">
                      {b.status === "pending" && (
                        <button
                          type="button"
                          className="rr-btn rr-btn-accent rr-btn-xs"
                          disabled={working}
                          onClick={() =>
                            act(
                              () => api(`admin/partner-passes/${b.product}/approve`, {}),
                              `Approved ${b.product_name} passes and granted 48h Analytics free.`,
                            )
                          }
                        >
                          Approve (+48h)
                        </button>
                      )}
                      {(b.status === "pending" || b.status === "available") && (
                        <button
                          type="button"
                          className="rr-btn rr-btn-outline rr-btn-xs"
                          disabled={working}
                          onClick={() =>
                            act(
                              () => api(`admin/partner-passes/${b.product}/disable`, {}),
                              `Disabled unused passes for ${b.product_name}.`,
                            )
                          }
                        >
                          Disable
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!(data.partner_batches || []).length && (
                <tr>
                  <td colSpan={6} className="rr-muted-line">
                    No partner pass batches submitted yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "payments" && data && (
        <div className="rr-dash-table-card rr-table-wrap">
          <table className="rr-compare-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Order ID</th>
                <th>Payment ID</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {data.payments.map((pay) => (
                <tr key={pay.id}>
                  <td>{pay.user_email}</td>
                  <td>{pay.order_id}</td>
                  <td>{pay.payment_id || "—"}</td>
                  <td>
                    {pay.currency} {(pay.amount_cents / 100).toFixed(2)}
                  </td>
                  <td>
                    <span className={`rr-chip ${pay.status === "paid" ? "rr-chip-premium" : ""}`}>
                      {pay.status}
                    </span>
                  </td>
                  <td>{formatDate(pay.created)}</td>
                </tr>
              ))}
              {!data.payments.length && (
                <tr>
                  <td colSpan={6} className="rr-muted-line">
                    No Razorpay payments recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "reports" && (
        <div className="rr-secondary-page">
          {!session.queue.length && (
            <div className="rr-dash-table-card rr-dash-empty">
              No open reports waiting for review.
            </div>
          )}
          {session.queue.map((p) => (
            <form
              className="rr-panel"
              key={p.id}
              onSubmit={(e) => {
                e.preventDefault();
                const reason = String(new FormData(e.currentTarget).get("reason") || "");
                const action =
                  (e.nativeEvent as SubmitEvent).submitter?.id === "hide-" + p.id
                    ? "hide"
                    : "dismiss";
                onModerate(p, action, reason);
              }}
            >
              <div className="rr-panel-head">
                <Logo p={p} size="md" />
                <div className="rr-panel-head-info">
                  <h3>{p.name}</h3>
                  <span className="rr-muted-line">
                    {p.tagline} · {p.pricing} · {p.category}
                  </span>
                </div>
              </div>
              <p>{p.description}</p>
              <p className="rr-alert rr-alert-error">
                {p.report_count} report(s): {p.report_reason}
              </p>
              <label className="rr-label">
                Moderation reason
                <input name="reason" maxLength={400} required />
              </label>
              <div className="rr-btn-row">
                <button
                  type="submit"
                  disabled={busy}
                  id={"dismiss-" + p.id}
                  className="rr-btn rr-btn-accent rr-btn-sm"
                >
                  Dismiss reports
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  id={"hide-" + p.id}
                  className="rr-btn rr-btn-outline rr-btn-sm"
                >
                  Hide product
                </button>
              </div>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}
