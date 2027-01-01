import type React from "react";

export const categories = [
  "AI tools",
  "Productivity",
  "Design",
  "Developer tools",
  "Marketing",
  "Other",
];

export const roles = [
  "Enthusiast",
  "Student",
  "Developer",
  "Freelancer",
  "Founder",
  "Team member",
];

export const prices = ["Free", "Freemium", "Paid"];

export type RankTab = "all" | "weekly" | "today";

export type CardStyle = {
  bg_color: string;
  bg_end: string;
  glow_border: boolean;
  cta_label: string;
  offer_code: string;
  offer_text: string;
  banner_url: string;
  demo_url: string;
  extra_shots: string[];
  badge?: boolean;
};

export type CustomDomainInfo = {
  domain: string;
  token: string;
  verified: number;
};

export type PreviewSettings = {
  bg: string;
  accent: string;
  show_watermark: number | boolean;
  title?: string;
  tagline?: string;
  updated?: number;
};

export type PremiumSpot = {
  id: string;
  name: string;
  tagline: string;
  logo: string;
  domain: string;
  category: string;
  pricing: string;
};

export type PlanInfo = {
  plan: "free" | "premium";
  expires: number;
  is_premium: boolean;
  free_limit: number;
  published_count: number;
  price_usd?: number;
  payment_configured: boolean;
};

export type BuilderTotals = {
  visitors: number;
  opens: number;
  clicks: number;
  products_count: number;
};

export type Product = {
  id: string;
  name: string;
  tagline: string;
  description?: string;
  domain?: string;
  url?: string;
  category: string;
  pricing: string;
  logo: string;
  points: number;
  points_all: number;
  points_week: number;
  points_today: number;
  rank: number;
  rank_all: number;
  rank_week: number;
  rank_today: number;
  visitors: number;
  visitors_week: number;
  visitors_today: number;
  opens: number;
  clicks: number;
  stars: number | null;
  votes: number;
  published: number;
  next_points: number;
  top_points: number;
  next_points_all: number;
  top_points_all: number;
  next_points_week: number;
  top_points_week: number;
  next_points_today: number;
  top_points_today: number;
  is_owner?: boolean;
  card_style?: CardStyle | null;
  is_featured?: boolean;
  is_verified?: boolean;
  ad_spot_until?: number;
  awards?: string[];
  owner_premium?: boolean;
  custom_domain?: string;
  show_watermark?: boolean;
};

export type TimeSeries = {
  labels: string[];
  visit: number[];
  open: number[];
  out: number[];
  points: number[];
};

export type Full = Product & {
  url: string;
  description: string;
  shot: string;
  preview: string;
  owner: string;
  revision: number;
  status: string;
  reason: string;
  links: { code: string; channel: string }[];
  primary_code?: string;
  metrics: { kind: string; n: number }[];
  series_24h?: TimeSeries;
  series_7d?: TimeSeries;
  is_verified?: boolean;
  ad_spot_until?: number;
  awards?: string[];
  verification_token?: string;
  verification_method?: string;
  sources?: { channel: string; n: number }[];
  reviews: { name: string; body: string; rating: number }[];
  customization_until?: number;
  featured_until?: number;
  custom_domain_info?: CustomDomainInfo | null;
  preview_settings?: PreviewSettings;
  analytics_active?: boolean;
  report_count?: number;
  report_reason?: string;
};

export type AnalyticsData = {
  product_id: string;
  product_name: string;
  total_clicks: number;
  unique_visitors: number;
  website_clicks: number;
  conversion_rate: number;
  traffic_sources: { channel: string; count: number }[];
  organic_discovery: number;
  referred_opens: number;
  peak_hours: { hour: number; opens: number; visits: number }[];
  ranking_history: { day: string; rank: number; points: number }[];
  geo: { country: string; city: string; count: number }[];
  geo_available: boolean;
  expires: number;
  via_premium: boolean;
};

export type LiveStats = {
  online_now: number;
  visitors_today: number;
  visitors_total: number;
  points_today: number;
  points_total: number;
  products_count: number;
};

export type RecentEvent = {
  product_id: string;
  product_name: string;
  kind: string;
  amount: number;
  ts: number;
};

export type Session = {
  user: null | {
    admin: number;
    id: string;
    name: string;
    role: string;
    email: string;
  };
  products: Product[];
  featured?: Product[];
  premium_spots?: PremiumSpot[];
  premium_spot_limit?: number;
  premium_spots_left?: number;
  mine: Full[];
  queue: Full[];
  stats: {
    balance: number;
    lifetime: number;
    until: number;
    via_premium?: boolean;
    analytics_active?: boolean;
  };
  plan?: PlanInfo;
  builder_totals?: BuilderTotals;
  earnings: { kind: string; amount: number; ts: number }[];
  badges?: {
    id: string;
    label: string;
    description: string;
    progress: number;
    target: number;
    unlocked: boolean;
  }[];
  live?: LiveStats;
  claim_top?: { all: number; weekly: number; today: number };
  recent_events?: RecentEvent[];
  today?: string;
  supabase: string;
  key: string;
  week: string;
};

export function pointsFor(p: Product, tab: RankTab) {
  return tab === "all" ? p.points_all : tab === "today" ? p.points_today : p.points_week;
}

export function rankFor(p: Product, tab: RankTab) {
  return tab === "all" ? p.rank_all : tab === "today" ? p.rank_today : p.rank_week;
}

export function visitorsFor(p: Product, tab: RankTab) {
  return tab === "all" ? p.visitors : tab === "today" ? p.visitors_today : p.visitors_week;
}

export function gapFor(p: Product, tab: RankTab) {
  return tab === "all" ? p.next_points_all : tab === "today" ? p.next_points_today : p.next_points_week;
}

export function channelLabel(channel: string) {
  if (channel === "generic") return "Direct / Link";
  if (channel === "organic") return "Organic discovery";
  if (channel === "x") return "X";
  if (channel === "linkedin") return "LinkedIn";
  if (channel === "whatsapp") return "WhatsApp";
  if (channel === "reddit") return "Reddit";
  if (channel === "facebook") return "Facebook";
  if (channel === "youtube") return "YouTube";
  if (channel === "google") return "Google";
  return channel.charAt(0).toUpperCase() + channel.slice(1);
}

export function cardInlineStyle(cs?: CardStyle | null): React.CSSProperties | undefined {
  if (!cs) return undefined;
  const style: React.CSSProperties = {};
  if (cs.bg_color && cs.bg_end) {
    style.background = `linear-gradient(135deg, ${cs.bg_color}, ${cs.bg_end})`;
  } else if (cs.bg_color) {
    style.background = cs.bg_color;
  }
  return Object.keys(style).length ? style : undefined;
}

export async function api(path: string, data?: unknown, method?: string) {
  const r = await fetch("/api/" + path, {
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-RankRush": "1" },
    ...(data !== undefined
      ? { method: method || "POST", body: JSON.stringify(data) }
      : method
        ? { method }
        : {}),
  });
  const body = await r.json().catch(() => null);
  if (!r.ok)
    throw Error(
      typeof body?.detail === "string"
        ? body.detail
        : body?.detail?.[0]?.msg ||
            "Request failed. Check the fields and try again.",
    );
  return body;
}

export function formatDate(n: number) {
  return new Date(n * 1000).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function timeAgo(n: number) {
  const diff = Math.max(1, Math.floor(Date.now() / 1000 - n));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function eventLabel(kind: string) {
  if (kind === "visit") return "Unique visitor";
  if (kind === "share") return "Channel share";
  if (kind === "signup") return "Referred signup";
  if (kind === "publish") return "Product listing";
  if (kind === "analytics") return "Advanced analytics unlock";
  if (kind === "customize") return "Card customization unlock";
  if (kind === "featured") return "Featured placement unlock";
  return kind;
}

export function formatNumber(n: number) {
  return Number(n || 0).toLocaleString();
}

export function imageToJpeg(input: File, size: number) {
  return new Promise<string>((ok, no) => {
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(input.type) ||
      input.size > 6000000
    )
      return no(Error("Use JPG, PNG or WebP under 6 MB."));
    const img = new Image(),
      u = URL.createObjectURL(input);
    img.onload = () => {
      URL.revokeObjectURL(u);
      const c = document.createElement("canvas");
      const ratio = Math.min(1, size / Math.max(img.width, img.height));
      c.width = Math.max(1, img.width * ratio);
      c.height = Math.max(1, img.height * ratio);
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      ok(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(u);
      no(Error("This image cannot be opened."));
    };
    img.src = u;
  });
}

export async function socialPreview(p: { name: string; tagline: string; logo: string; shot: string }) {
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 630;
  const g = c.getContext("2d")!;
  g.fillStyle = "#faf8f5";
  g.fillRect(0, 0, 1200, 630);
  const logo = new Image(),
    shot = new Image();
  logo.src = p.logo;
  shot.src = p.shot;
  await Promise.all([logo.decode(), shot.decode()]);
  const ratio = Math.min(570 / shot.width, 510 / shot.height);
  g.drawImage(
    shot,
    860 - (shot.width * ratio) / 2,
    315 - (shot.height * ratio) / 2,
    shot.width * ratio,
    shot.height * ratio,
  );
  g.drawImage(logo, 54, 60, 96, 96);
  g.fillStyle = "#171512";
  g.font = "bold 54px sans-serif";
  g.fillText(p.name, 54, 237, 482);
  g.font = "30px sans-serif";
  let line = "",
    y = 306;
  for (const word of p.tagline.split(/\s+/)) {
    if (line && g.measureText(line + " " + word).width > 470) {
      g.fillText(line, 54, y, 470);
      y += 41;
      line = "";
    }
    line += (line ? " " : "") + word;
  }
  g.fillText(line, 54, y, 470);
  g.fillStyle = "#ea580c";
  g.font = "bold 32px sans-serif";
  g.fillText("RankRush", 54, 568);
  return c.toDataURL("image/jpeg", 0.82);
}

export function fallbackImage(label: string, size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f4efe8";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#ea580c";
  ctx.font = `bold ${Math.round(size / 4)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText((label || "R").slice(0, 1).toUpperCase(), size / 2, size * 0.62);
  return canvas.toDataURL("image/jpeg", 0.8);
}

let cachedClient: { url: string; key: string; client: any } | null = null;

export async function createSupabaseClient(s: Session) {
  if (cachedClient && cachedClient.url === s.supabase && cachedClient.key === s.key) {
    return cachedClient.client;
  }
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(s.supabase, s.key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "implicit",
    },
  });
  cachedClient = { url: s.supabase, key: s.key, client };
  return client;
}
