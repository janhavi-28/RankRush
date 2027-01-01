"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Check,
  X,
} from "lucide-react";
import { Header } from "./components/Header";
import { LeaderboardView } from "./components/LeaderboardView";
import { TodayRankingView } from "./components/TodayRankingView";
import { DashboardView } from "./components/DashboardView";
import { AdminView } from "./components/AdminView";
import { EditorModal } from "./components/EditorModal";
import { Logo } from "./components/Logo";
import {
  AnalyticsModal,
  CustomizeModal,
  ProductDetailModal,
  ResetPasswordModal,
  RulesList,
  ShareModal,
  SignInModal,
} from "./components/Modals";
import {
  api,
  createSupabaseClient,
  formatDate,
  formatNumber,
  socialPreview,
  type AnalyticsData,
  type CardStyle,
  type Full,
  type Product,
  type RankTab,
  type Session,
} from "./types";

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [page, setPage] = useState("Discover");
  const [rankTab, setRankTab] = useState<RankTab>("weekly");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [modal, setModal] = useState("");
  const [selected, setSelected] = useState<Full>();
  const [ownerShare, setOwnerShare] = useState<Full>();
  const [publicShare, setPublicShare] = useState<Product>();
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData>();
  const [customizing, setCustomizing] = useState<Full>();
  const [editing, setEditing] = useState<Full>();
  const [prefill, setPrefill] = useState<{ url: string; category: string }>({
    url: "",
    category: "AI tools",
  });
  const [refCtx, setRefCtx] = useState<{ code: string; src: string }>({
    code: "",
    src: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  const [mail, setMail] = useState("");
  const [nextTarget, setNextTarget] = useState("");
  const [codeMode, setCodeMode] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [copied, setCopied] = useState("");
  const [partnerPasses, setPartnerPasses] = useState<{
    available: {
      product_id: string;
      product_name: string;
      product_logo: string;
      product_url: string;
      category: string;
      pricing: string;
      label: string;
      available_count: number;
    }[];
    my_claims: {
      id: string;
      product_id: string;
      product_name: string;
      product_url: string;
      label: string;
      code: string;
      claimed_at: number;
    }[];
    cost: number;
  }>({ available: [], my_claims: [], cost: 250 });

  const dialogRef = useRef<HTMLDialogElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const current =
      document.documentElement.getAttribute("data-theme") === "dark"
        ? "dark"
        : "light";
    setTheme(current);
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("rr-theme", next);
    } catch {}
  }

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      await fn();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    const data = (await api("state")) as Session;
    setSession(data);
    api("partner-passes")
      .then((pp) => {
        if (pp && Array.isArray(pp.available)) setPartnerPasses(pp);
      })
      .catch(() => {});
    if (data.user && modal === "Sign in") {
      setModal("");
      setErr("");
      setNotice("");
      setCodeMode(false);
      setNextTarget("");
    }
    return data;
  }

  function closeModal() {
    setModal("");
    setSelected(undefined);
    setOwnerShare(undefined);
    setPublicShare(undefined);
    setAnalyticsData(undefined);
    setCustomizing(undefined);
    setEditing(undefined);
    setErr("");
    setNotice("");
    setCodeMode(false);
    setNextTarget("");
    if (location.pathname.startsWith("/p/") || location.pathname.startsWith("/r/")) {
      history.replaceState(null, "", "/");
    }
  }

  function openLogin(target: string) {
    if (session?.user) {
      if (target) setPage(target);
      return;
    }
    setNextTarget(target);
    setModal("Sign in");
    setCodeMode(false);
    setNotice("");
    setErr("");
  }

  function openEditor(item?: Full, url = "", category = "AI tools") {
    setPrefill({ url, category });
    if (!session?.user) {
      openLogin("List");
      return;
    }
    setEditing(item);
    setModal("List");
    setErr("");
  }

  async function openProductById(id: string, ref = "", src = "") {
    setRefCtx({ code: ref, src });
    const p = await api("product/" + id);
    setSelected(p);
    const qs = new URLSearchParams();
    if (ref) qs.set("ref", ref);
    if (src) qs.set("src", src);
    if (!location.pathname.startsWith("/r/")) {
      history.replaceState(
        null,
        "",
        "/p/" + id + (qs.toString() ? "?" + qs.toString() : ""),
      );
    }
    setModal("Product");
    const docRef = document.referrer || "";
    const confirm = () => {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", confirm);
        if (location.pathname === "/p/" + id) {
          api("visit/" + id, { code: ref, src, referrer: docRef })
            .then(() => refresh())
            .catch(() => {});
        }
      }
    };
    document.addEventListener("visibilitychange", confirm);
    confirm();
  }

  function handleOpenProduct(p: Product) {
    run(() => openProductById(p.id));
  }

  function handleShareProduct(p: Product) {
    const owned = session?.mine.find(
      (item) => item.id === p.id && item.status === "published",
    );
    if (owned) {
      setOwnerShare(owned);
      setPublicShare(undefined);
    } else {
      setOwnerShare(undefined);
      setPublicShare(p);
    }
    setModal("Share");
  }

  async function copyLink(code: string, url: string) {
    await run(async () => {
      await navigator.clipboard.writeText(url);
      setCopied(code);
      setTimeout(() => setCopied(""), 2400);
    });
  }

  useEffect(() => {
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ""));
    const searchParams = new URLSearchParams(location.search);
    const authError =
      hashParams.get("error_description") ||
      searchParams.get("error_description") ||
      "";
    const isRecovery =
      hashParams.get("type") === "recovery" ||
      searchParams.get("type") === "recovery" ||
      searchParams.get("recovery") === "1";

    let active = true;
    let unsubscribe: (() => void) | null = null;

    (async () => {
      let data: Session;
      try {
        data = await refresh();
      } catch (e: any) {
        if (active) setErr(e?.message || "Unable to load RankRush.");
        return;
      }
      if (!active) return;

      if (authError) {
        setErr(authError.replace(/\+/g, " "));
        history.replaceState(null, "", "/");
      }

      if (data.supabase) {
        const client = await createSupabaseClient(data);
        if (!active) return;

        let inFlightExchange: Promise<void> | null = null;
        let sawRecovery = isRecovery;

        const openRecoveryModal = () => {
          sawRecovery = true;
          setModal("ResetPassword");
          setNotice("Enter your new password below.");
          setErr("");
        };

        const exchange = (accessToken: string) => {
          if (inFlightExchange) return inFlightExchange;
          inFlightExchange = (async () => {
            const profile = JSON.parse(localStorage.getItem("rr-profile") || "{}");
            try {
              await api("login", { access: accessToken, ...profile });
              localStorage.removeItem("rr-profile");
              data = await refresh();
              setModal((curr) => (curr === "Sign in" ? "" : curr));
              if (location.pathname === "/dashboard" && data.user) {
                setPage("Dashboard");
              }
              if (
                !sawRecovery &&
                (location.hash.includes("access_token") || location.search.includes("code="))
              ) {
                history.replaceState(
                  null,
                  "",
                  location.pathname === "/dashboard" ? "/dashboard" : "/",
                );
              }
            } catch (e: any) {
              const msg = String(e?.message || "").toLowerCase();
              if (msg.includes("sign in again") || msg.includes("confirm your email")) {
                await client.auth.signOut().catch(() => {});
              }
              setErr(e?.message || "Could not complete sign-in. Try signing in again.");
            } finally {
              inFlightExchange = null;
            }
          })();
          return inFlightExchange;
        };

        if (isRecovery) {
          openRecoveryModal();
        }

        const { data: sub } = client.auth.onAuthStateChange(
          async (event: string, nextSess: any) => {
            if (!active) return;
            if (event === "PASSWORD_RECOVERY") {
              openRecoveryModal();
              return;
            }
            if (
              !sawRecovery &&
              !data.user &&
              (event === "SIGNED_IN" || event === "INITIAL_SESSION") &&
              nextSess?.access_token
            ) {
              await exchange(nextSess.access_token);
            }
          },
        );
        unsubscribe = () => sub.subscription.unsubscribe();

        const sess = (await client.auth.getSession()).data.session;
        if (!active) return;
        if (sess?.access_token) {
          if (sawRecovery) {
            openRecoveryModal();
          } else if (!data.user) {
            await exchange(sess.access_token);
          }
        }
      }

      if (location.pathname === "/today") {
        setPage("Today");
      } else if (location.pathname === "/dashboard") {
        if (data.user) {
          setPage("Dashboard");
        } else if (!isRecovery) {
          setNextTarget("Dashboard");
          setModal("Sign in");
          setCodeMode(false);
          setNotice("");
          setErr("");
        }
      } else if (location.pathname.startsWith("/r/")) {
        const metaPid = document.querySelector('meta[name="rr-pid"]')?.getAttribute("content") || "";
        const metaRef = document.querySelector('meta[name="rr-ref"]')?.getAttribute("content") || "";
        const metaSrc = document.querySelector('meta[name="rr-src"]')?.getAttribute("content") || "";
        if (metaPid) {
          await openProductById(metaPid, metaRef, metaSrc);
        }
      } else if (location.pathname.startsWith("/p/")) {
        const params = new URLSearchParams(location.search);
        await openProductById(
          location.pathname.split("/")[2],
          params.get("ref") || "",
          params.get("src") || "",
        );
      }
    })();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        api("state")
          .then((data) => setSession(data))
          .catch(() => {});
      }
    }, 30000);
    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (modal) {
      dialogRef.current?.showModal();
      dialogRef.current?.scrollTo(0, 0);
    } else {
      dialogRef.current?.close();
    }
  }, [modal]);

  function navigate(target: string) {
    if (target === "Dashboard" && !session) {
      return;
    }
    if (target === "Dashboard" && !session?.user) {
      openLogin(target);
      return;
    }
    setPage(target);
    setErr("");
    setNotice("");
    if (target === "Today") {
      history.replaceState(null, "", "/today");
    } else if (target === "Dashboard") {
      history.replaceState(null, "", "/dashboard");
    } else if (location.pathname === "/today" || location.pathname === "/dashboard") {
      history.replaceState(null, "", "/");
    }
    run(async () => {
      await refresh();
    });
    window.scrollTo(0, 0);
  }

  async function completeLoginRedirect() {
    const target = nextTarget;
    if (target === "Product" && selected) {
      setModal("Product");
      setNotice("");
      setCodeMode(false);
      setNextTarget("");
      return;
    }
    if (target === "List") {
      setErr("");
      setNotice("");
      setCodeMode(false);
      setNextTarget("");
      setEditing(undefined);
      setModal("List");
      return;
    }
    closeModal();
    setPage(target || "Discover");
  }

  async function handleSignIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    await run(async () => {
      if (!session) return;
      if (session.supabase) {
        const c = await createSupabaseClient(session);
        const password = String(fields.password || "");
        if (authMode === "signup") {
          localStorage.setItem(
            "rr-profile",
            JSON.stringify({ name: fields.name, role: fields.role }),
          );
          const { data: authData, error: problem } = await c.auth.signUp({
            email: mail,
            password,
            options: { emailRedirectTo: location.origin },
          });
          if (problem) throw problem;
          if (authData.session?.access_token) {
            await api("login", {
              access: authData.session.access_token,
              name: fields.name,
              role: fields.role,
            });
            localStorage.removeItem("rr-profile");
            await refresh();
            await completeLoginRedirect();
            return;
          }
          setNotice(
            "Check your email to verify your account, then sign in with your password.",
          );
          return;
        }
        const { data: authData, error: problem } = await c.auth.signInWithPassword({
          email: mail.trim(),
          password,
        });
        if (problem) {
          if (problem.message.toLowerCase().includes("invalid login credentials")) {
            throw Error(
              "Invalid email or password. If you previously signed in with an email link, click 'Forgot password?' to set a password, or use 'Email me a sign-in link instead'.",
            );
          }
          throw problem;
        }
        if (!authData.session?.access_token) {
          throw Error("Verify your email first before signing in.");
        }
        await api("login", { access: authData.session.access_token });
        await refresh();
        await completeLoginRedirect();
        return;
      }
      if (!codeMode) {
        await api("code", { email: mail });
        setCodeMode(true);
        setNotice(
          "Local mode: enter the 6-digit code printed in your server terminal.",
        );
        return;
      }
      await api("login", { ...fields, email: mail });
      await refresh();
      await completeLoginRedirect();
    });
  }

  async function handleMagicLink() {
    await run(async () => {
      if (!session?.supabase) return;
      if (!mail.trim()) {
        throw Error("Enter your email address first.");
      }
      const c = await createSupabaseClient(session);
      const { error: problem } = await c.auth.signInWithOtp({
        email: mail.trim(),
        options: { emailRedirectTo: location.origin },
      });
      if (problem) throw problem;
      setNotice("Check your email for a sign-in link.");
    });
  }

  async function handleForgotPassword() {
    await run(async () => {
      if (!session?.supabase) return;
      if (!mail.trim()) {
        throw Error("Enter your email address first.");
      }
      const c = await createSupabaseClient(session);
      const { error: problem } = await c.auth.resetPasswordForEmail(mail.trim(), {
        redirectTo: location.origin + "/?recovery=1",
      });
      if (problem) throw problem;
      setNotice("Check your email for a password reset link.");
    });
  }

  async function handleResetPassword(password: string, confirm: string) {
    await run(async () => {
      if (!session?.supabase) return;
      if (password !== confirm) {
        throw Error("Passwords do not match.");
      }
      const c = await createSupabaseClient(session);
      const { error: problem } = await c.auth.updateUser({ password });
      if (problem) throw problem;
      const sess = (await c.auth.getSession()).data.session;
      if (sess?.access_token) {
        await api("login", { access: sess.access_token });
        await refresh();
      }
      closeModal();
      setNotice("Password updated. You are now signed in.");
      history.replaceState(null, "", "/");
    });
  }

  const user = session?.user;
  const stats = session?.stats;
  const plan = session?.plan;
  const isPremium = Boolean(plan?.is_premium);
  const priceUsd = plan?.price_usd ?? 29;
  const analyticsActive = Boolean(stats?.analytics_active || (stats && stats.until * 1000 > Date.now()));

  async function startRazorpayUpgrade() {
    if (!user) {
      openLogin("Rewards");
      return;
    }
    if (isPremium) {
      setNotice("Paid Premium is already active on your account.");
      return;
    }
    await run(async () => {
      const order = await api("billing/razorpay/order", {});
      if (!(window as any).Razorpay) {
        await new Promise<void>((ok, no) => {
          const sc = document.createElement("script");
          sc.src = "https://checkout.razorpay.com/v1/checkout.js";
          sc.onload = () => ok();
          sc.onerror = () => no(Error("Unable to load Razorpay Checkout."));
          document.head.appendChild(sc);
        });
      }
      const RazorpayCtor = (window as any).Razorpay;
      const rzp = new RazorpayCtor({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        name: "RankRush",
        description: `Paid Premium ($${priceUsd}/month)`,
        order_id: order.order_id,
        prefill: { name: order.user_name, email: order.user_email },
        handler: async (resp: any) => {
          await run(async () => {
            await api("billing/razorpay/verify", {
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            await refresh();
            setNotice("Paid Premium is now active.");
          });
        },
      });
      rzp.on("payment.failed", (resp: any) => {
        setErr(resp?.error?.description || "Payment failed. Please try again.");
      });
      rzp.open();
    });
  }

  const alerts = (
    <>
      {err && (
        <p role="alert" className="rr-alert rr-alert-error">
          {err}
        </p>
      )}
      {notice && (
        <p role="status" className="rr-alert rr-alert-note">
          {notice}
        </p>
      )}
    </>
  );

  const comparisonRows: [string, string, string][] = [
    ["Product listing", "Yes (up to 2 active)", "Unlimited"],
    ["Homepage left & right side rails", "No", "Included"],
    ["Referral tracking", "Yes", "Yes"],
    ["Earn and redeem points", "Yes", "Yes"],
    ["Weekly leaderboard", "Yes (referral-only)", "Yes (referral-only)"],
    ["Website watermark", "Visible", "Removed"],
    ["Custom social preview", "Limited", "Full"],
    ["Advanced analytics", "Via 50 points (2 days)", "Included"],
  ];

  return (
    <div className="rr-app">
      <Header
        session={session}
        page={page}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
        onSignIn={() => openLogin("")}
        onSignOut={() =>
          run(async () => {
            if (session?.supabase) {
              await (await createSupabaseClient(session)).auth.signOut();
            }
            await api("logout", {});
            await refresh();
            setPage("Discover");
          })
        }
        onListClick={() => openEditor()}
      />

      <main className={`rr-shell rr-main ${page === "Discover" ? "rr-shell-wide" : ""}`}>
        {!modal && alerts}

        {page === "Discover" && (
          <LeaderboardView
            session={session}
            loading={busy}
            tab={rankTab}
            onTabChange={setRankTab}
            onOpenTodayPage={() => navigate("Today")}
            onQuickList={(url, category) => openEditor(undefined, url, category)}
            onOpenProduct={handleOpenProduct}
            onShareProduct={handleShareProduct}
            onUpgrade={startRazorpayUpgrade}
            urlInputRef={urlInputRef}
          />
        )}

        {page === "Today" && (
          <TodayRankingView
            session={session}
            loading={busy}
            onBack={() => navigate("Discover")}
            onOpenProduct={handleOpenProduct}
            onShareProduct={handleShareProduct}
          />
        )}

        {page === "Dashboard" && user && session && (
          <DashboardView
            session={session}
            copied={copied}
            busy={busy}
            onCopy={copyLink}
            onAdd={(item) => openEditor(item)}
            onShare={(item) => {
              setOwnerShare(item);
              setPublicShare(undefined);
              setModal("Share");
            }}
            onOpenAnalytics={(item) =>
              run(async () => {
                const data = await api("analytics/" + item.id);
                setAnalyticsData(data);
                setModal("Analytics");
              })
            }
            onUnlockCustomize={(item) =>
              run(async () => {
                await api("rewards/customize/" + item.id, {});
                const fresh = await refresh();
                const updated = fresh.mine.find((m) => m.id === item.id);
                if (updated) {
                  setCustomizing(updated);
                  setModal("Customize");
                }
              })
            }
            onOpenCustomize={(item) => {
              setCustomizing(item);
              setModal("Customize");
            }}
            onUnlockFeatured={(item) =>
              run(async () => {
                await api("rewards/featured/" + item.id, {});
                await refresh();
                setNotice(`${item.name} is now featured for 48 hours.`);
              })
            }
            onVerifyProduct={(item) =>
              run(async () => {
                const res = await api(`products/${item.id}/verify`, {});
                await refresh();
                setNotice(
                  res.verified
                    ? `${item.name} is now verified.`
                    : res.detail || "Verification meta tag not found yet.",
                );
              })
            }
            onSubmitPasses={(pid, label, codes) =>
              run(async () => {
                const res = await api(`partner-passes/${pid}`, { label, codes });
                await refresh();
                setNotice(
                  `Submitted ${res.added} passes for review. You will receive 48h of Advanced Analytics free once approved.`,
                );
              })
            }
            onDeleteProduct={async (item) => {
              setErr("");
              try {
                await api(`products/${item.id}`, undefined, "DELETE");
                await refresh();
                setNotice(`Deleted ${item.name}.`);
              } catch (e: any) {
                setErr(e?.message || `Could not delete ${item.name}.`);
              }
            }}
            onSaveDomain={(pid, domain) =>
              run(async () => {
                await api("premium/domain/" + pid, { domain });
                await refresh();
                setNotice("Custom domain saved. Add the TXT record shown, then click Verify DNS.");
              })
            }
            onVerifyDomain={(pid) =>
              run(async () => {
                const res = await api("premium/domain/" + pid + "/verify", {});
                await refresh();
                setNotice(res.verified ? `${res.domain} verified.` : res.detail);
              })
            }
            onSavePreview={(pid, bg, accent, showWm, title, tagline) =>
              run(async () => {
                await api("premium/preview/" + pid, {
                  bg,
                  accent,
                  show_watermark: showWm,
                  title,
                  tagline,
                });
                await refresh();
                setNotice("Social preview settings updated.");
              })
            }
            onUpgrade={startRazorpayUpgrade}
            onNavigate={navigate}
          />
        )}

        {page === "Rewards" && (
          <div className="rr-secondary-page">
            <div className="rr-page-heading">
              <div>
                <span className="rr-eyebrow">Rewards &amp; Plans</span>
                <h1>
                  {user
                    ? `${formatNumber(stats?.balance || 0)} points available`
                    : "Use points or upgrade"}
                </h1>
                <p>
                  Spending points unlocks growth tools without reducing your
                  referral leaderboard rank.
                </p>
              </div>
              <button
                type="button"
                className="rr-btn rr-btn-outline"
                onClick={() => navigate("Discover")}
              >
                Back to leaderboard
              </button>
            </div>

            <div className="rr-reward-grid">
              <section className="rr-panel rr-reward-card">
                <div className="rr-reward-top">
                  <span className="rr-reward-duration">48 hours</span>
                  <span className="rr-chip">50 pts</span>
                </div>
                <h3>Advanced analytics</h3>
                <p>
                  Link clicks, unique visitors, conversion rate, traffic sources,
                  organic discovery, peak hours, and daily ranking history.
                </p>
                {analyticsActive ? (
                  <strong className="rr-active-tag">
                    {isPremium
                      ? "Included with Paid Premium"
                      : `Active until ${formatDate(stats?.until || 0)}`}
                  </strong>
                ) : (
                  <button
                    type="button"
                    className="rr-btn rr-btn-accent rr-btn-sm"
                    disabled={busy || (Boolean(user) && Number(stats?.balance) < 50)}
                    onClick={() =>
                      user
                        ? run(async () => {
                            await api("analytics", {});
                            await refresh();
                            setNotice("Advanced analytics unlocked for 48 hours.");
                          })
                        : openLogin("Rewards")
                    }
                  >
                    {user ? "Unlock for 50 points" : "Sign in to redeem"}
                  </button>
                )}
              </section>

              <section className="rr-panel rr-reward-card">
                <div className="rr-reward-top">
                  <span className="rr-reward-duration">3 days</span>
                  <span className="rr-chip">100 pts</span>
                </div>
                <h3>Card customization</h3>
                <p>
                  Custom background colors, highlighted border, cover banner,
                  demo video/GIF, custom CTA button, offer badge, and extra
                  screenshots.
                </p>
                <button
                  type="button"
                  className="rr-btn rr-btn-outline rr-btn-sm"
                  onClick={() => (user ? navigate("Dashboard") : openLogin("Dashboard"))}
                >
                  {user ? "Choose a product in Dashboard" : "Sign in to customize"}
                </button>
              </section>

              <section className="rr-panel rr-reward-card">
                <div className="rr-reward-top">
                  <span className="rr-reward-duration">2 days</span>
                  <span className="rr-chip">250 pts</span>
                </div>
                <h3>Partner 2-day Pro pass</h3>
                <p>
                  Redeem a single-use trial code for a verified Paid or Freemium
                  product, or feature your own listing for 48 hours.
                </p>
                <button
                  type="button"
                  className="rr-btn rr-btn-outline rr-btn-sm"
                  onClick={() => (user ? navigate("Dashboard") : openLogin("Dashboard"))}
                >
                  {user ? "Submit passes or feature in Dashboard" : "Sign in to redeem"}
                </button>
              </section>
            </div>

            <section className="rr-panel">
              <div className="rr-panel-head">
                <div className="rr-panel-head-info">
                  <h3>Partner 2-day Pro passes ({partnerPasses.cost} pts)</h3>
                  <span className="rr-muted-line">
                    Single-use codes submitted by verified Paid &amp; Freemium founders.
                    Founders earn 48h of Advanced Analytics free when approved.
                  </span>
                </div>
                <span className="rr-chip">{partnerPasses.available.length} available</span>
              </div>

              {partnerPasses.available.length === 0 ? (
                <p className="rr-empty">
                  No partner passes available yet. Have a verified Paid or Freemium
                  product? Open your Dashboard to submit 5–50 single-use trial codes
                  and unlock 48h of Advanced Analytics free.
                </p>
              ) : (
                <div className="rr-table-wrap">
                  <table className="rr-compare-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Offer</th>
                        <th>Left</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {partnerPasses.available.map((item) => {
                        const alreadyClaimed = partnerPasses.my_claims.some(
                          (c) => c.product_id === item.product_id,
                        );
                        return (
                          <tr key={`${item.product_id}-${item.label}`}>
                            <td>
                              <a
                                href={item.product_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600 }}
                              >
                                <Logo p={{ name: item.product_name, logo: item.product_logo }} size="sm" />
                                <span>{item.product_name}</span>
                              </a>
                            </td>
                            <td>{item.label}</td>
                            <td>{item.available_count}</td>
                            <td>
                              {alreadyClaimed ? (
                                <span className="rr-active-tag">Claimed</span>
                              ) : (
                                <button
                                  type="button"
                                  className="rr-btn rr-btn-accent rr-btn-sm"
                                  disabled={
                                    busy ||
                                    (Boolean(user) && Number(stats?.balance) < partnerPasses.cost)
                                  }
                                  onClick={() =>
                                    user
                                      ? run(async () => {
                                          const res = await api(
                                            `rewards/partner-pass/${item.product_id}`,
                                            {},
                                          );
                                          await refresh();
                                          setNotice(
                                            `Claimed ${item.product_name} pass. Your code is shown under My claimed passes: ${res.code}`,
                                          );
                                        })
                                      : openLogin("Rewards")
                                  }
                                >
                                  {user ? `Redeem for ${partnerPasses.cost} pts` : "Sign in to claim"}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {user && partnerPasses.my_claims.length > 0 && (
                <div className="rr-mt">
                  <h4 style={{ marginBottom: 8 }}>My claimed passes</h4>
                  <div className="rr-table-wrap">
                    <table className="rr-compare-table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Offer</th>
                          <th>Code</th>
                          <th>Claimed</th>
                        </tr>
                      </thead>
                      <tbody>
                        {partnerPasses.my_claims.map((claim) => (
                          <tr key={claim.id}>
                            <td>
                              <a
                                href={claim.product_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ fontWeight: 600 }}
                              >
                                {claim.product_name}
                              </a>
                            </td>
                            <td>{claim.label}</td>
                            <td>
                              <div className="rr-copy-bar" style={{ gap: 6 }}>
                                <code>{claim.code}</code>
                                <button
                                  type="button"
                                  className="rr-btn rr-btn-outline rr-btn-sm"
                                  onClick={() => copyLink(claim.id, claim.code)}
                                >
                                  {copied === claim.id ? "Copied" : "Copy"}
                                </button>
                              </div>
                            </td>
                            <td>{formatDate(claim.claimed_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            <section className="rr-panel">
              <div className="rr-panel-head">
                <div className="rr-panel-head-info">
                  <h3>Free vs Paid Premium</h3>
                  <span className="rr-muted-line">
                    Watermark removal, custom social previews, and homepage
                    showcase spots are exclusive to Paid Premium subscribers.
                  </span>
                </div>
                <span className={`rr-chip ${isPremium ? "rr-chip-premium" : ""}`}>
                  {isPremium ? "Your plan: Premium" : "Your plan: Free"}
                </span>
              </div>
              <div className="rr-table-wrap">
                <table className="rr-compare-table">
                  <thead>
                    <tr>
                      <th>Feature</th>
                      <th>Free</th>
                      <th>Paid Premium</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonRows.map(([feat, freeVal, premVal]) => (
                      <tr key={feat}>
                        <td>{feat}</td>
                        <td>{freeVal}</td>
                        <td>
                          <span className="rr-prem-cell">
                            <Check size={13} aria-hidden="true" />
                            <span>{premVal}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!isPremium && (
                <div className="rr-upgrade-row rr-mt">
                  <button
                    type="button"
                    className="rr-btn rr-btn-accent"
                    disabled={
                      busy ||
                      !plan?.payment_configured ||
                      (session?.premium_spots_left ?? 1) <= 0
                    }
                    onClick={startRazorpayUpgrade}
                  >
                    {(session?.premium_spots_left ?? 1) <= 0
                      ? `All ${session?.premium_spot_limit ?? 10} Premium spots full — Waitlist open`
                      : plan?.payment_configured
                        ? `Upgrade to Paid Premium — $${priceUsd}/mo`
                        : `Paid Premium ($${priceUsd}/mo) — Razorpay off`}
                  </button>
                  {!plan?.payment_configured && (
                    <form
                      className="rr-copy-bar rr-mt-sm"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const code = String(new FormData(e.currentTarget).get("code") || "");
                        if (!user) {
                          openLogin("Rewards");
                          return;
                        }
                        run(async () => {
                          await api("billing/redeem", { code });
                          await refresh();
                          setNotice("Paid Premium activated for 30 days.");
                        });
                      }}
                    >
                      <input
                        name="code"
                        required
                        minLength={3}
                        maxLength={64}
                        placeholder="Enter promo or invite code"
                        aria-label="Premium access code"
                      />
                      <button type="submit" className="rr-btn rr-btn-outline rr-btn-sm" disabled={busy}>
                        Activate Premium
                      </button>
                    </form>
                  )}
                </div>
              )}
            </section>

            <section className="rr-panel">
              <h3>How to earn referral points</h3>
              <RulesList />
            </section>
          </div>
        )}

        {page === "Reports" && user?.admin && session ? (
          <AdminView
            session={session}
            busy={busy}
            onModerate={(p, action, reason) =>
              run(async () => {
                await api("moderate/" + p.id, { reason, action });
                await refresh();
              })
            }
            onRefreshState={async () => {
              await refresh();
            }}
          />
        ) : null}
      </main>

      <footer className="rr-footer">
        <div className="rr-shell rr-footer-inner">
          <div className="rr-footer-brand">
            <strong>RankRush</strong>
            <span>Independent product discovery ranked by genuine referrals.</span>
          </div>
          <div className="rr-footer-meta">
            <span>Weekly reset: Monday 00:00 IST</span>
            <button
              type="button"
              className="rr-text-link"
              onClick={() => setModal("How it works")}
            >
              Scoring rules
            </button>
          </div>
        </div>
      </footer>

      <dialog
        ref={dialogRef}
        className="rr-dialog"
        onCancel={closeModal}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeModal();
        }}
      >
        <div className="rr-dialog-inner">
          <button
            type="button"
            aria-label="Close"
            className="rr-dialog-close"
            onClick={closeModal}
          >
            <X size={18} />
          </button>

          {modal === "Sign in" && (
            <SignInModal
              session={session}
              email={mail}
              onEmailChange={setMail}
              codeMode={codeMode}
              onResetCode={() => {
                setCodeMode(false);
                setNotice("");
              }}
              authMode={authMode}
              onAuthModeChange={(m) => {
                setAuthMode(m);
                setErr("");
                setNotice("");
              }}
              busy={busy}
              onSubmit={handleSignIn}
              onMagicLink={handleMagicLink}
              onForgotPassword={handleForgotPassword}
              onGoogleOAuth={() =>
                session &&
                run(async () => {
                  const c = await createSupabaseClient(session);
                  const { error: problem } = await c.auth.signInWithOAuth({
                    provider: "google",
                    options: { redirectTo: location.origin },
                  });
                  if (problem) throw problem;
                })
              }
            />
          )}

          {modal === "ResetPassword" && (
            <ResetPasswordModal
              busy={busy}
              onSubmit={handleResetPassword}
            />
          )}

          {modal === "List" && (
            <EditorModal
              initial={editing}
              prefillUrl={prefill.url}
              prefillCategory={prefill.category}
              isPremium={isPremium}
              userEmail={user?.email}
              busy={busy}
              save={(p) =>
                run(async () => {
                  const { previewStyle, ...productData } = p;
                  const saved = await api("products", {
                    ...productData,
                    preview: await socialPreview(productData),
                  });
                  if (isPremium && previewStyle && (saved?.id || productData.id)) {
                    const pid = saved?.id || productData.id;
                    await api("premium/preview/" + pid, {
                      bg: previewStyle.bg,
                      accent: previewStyle.accent,
                      show_watermark: previewStyle.show_watermark,
                      title: productData.name || "",
                      tagline: productData.tagline || "",
                    }).catch(() => {});
                  }
                  await refresh();
                  closeModal();
                  if (saved?.status === "pending_review") {
                    setPage("Dashboard");
                    setNotice(
                      "Approval request submitted. Your product will appear on the leaderboard once verified by Admin (or via meta tag in Dashboard).",
                    );
                  } else {
                    setPage("Discover");
                  }
                })
              }
            />
          )}

          {modal === "How it works" && (
            <>
              <h2>How RankRush works</h2>
              <p className="rr-modal-lead">
                RankRush replaces paid bidding with verified referral
                engagement. Free accounts can publish up to 2 products; Paid
                Premium removes watermarks and unlocks homepage showcase rails.
              </p>
              <RulesList />
              <p className="rr-alert rr-alert-note rr-mt">
                Self-referrals, duplicate visits, bots and repeated-share clicks
                are filtered automatically. Rankings track All-time, Weekly
                (Monday 00:00 IST) and Today (00:00 IST).
              </p>
            </>
          )}

          {modal === "Share" && (
            <ShareModal
              ownerProduct={ownerShare}
              publicProduct={publicShare}
              copied={copied}
              onCopy={copyLink}
            />
          )}

          {modal === "Analytics" && analyticsData && (
            <AnalyticsModal data={analyticsData} />
          )}

          {modal === "Customize" && customizing && (
            <CustomizeModal
              product={customizing}
              busy={busy}
              onSave={(style: CardStyle) =>
                run(async () => {
                  await api("card-style/" + customizing.id, style);
                  await refresh();
                  closeModal();
                })
              }
            />
          )}

          {modal === "Product" && selected && (
            <ProductDetailModal
              product={selected}
              user={user || null}
              busy={busy}
              onOutbound={() => {
                api("out/" + selected.id, {
                  code: refCtx.code,
                  src: refCtx.src,
                  referrer: document.referrer || "",
                }).catch(() => {});
              }}
              onShare={() => handleShareProduct(selected)}
              onLoginToReview={() => openLogin("Product")}
              onReview={(rating, body) =>
                run(async () => {
                  await api("review/" + selected.id, { rating, body });
                  setSelected(await api("product/" + selected.id));
                  await refresh();
                })
              }
              onReport={(reason) =>
                run(async () => {
                  await api("report/" + selected.id, { reason });
                  setNotice("Report submitted for moderation review.");
                })
              }
            />
          )}

          {alerts}
        </div>
      </dialog>
    </div>
  );
}
