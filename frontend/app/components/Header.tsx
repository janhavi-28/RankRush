"use client";
import type { Session } from "../types";

export function Header({
  session,
  page,
  onNavigate,
  onSignIn,
  onSignOut,
}: {
  session: Session | null;
  page: string;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
  onNavigate: (tab: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onListClick?: () => void;
}) {
  const user = session?.user;
  const nav = [
    { id: "Discover", label: "Leaderboard" },
    { id: "Dashboard", label: "Dashboard" },
    { id: "Rewards", label: "Rewards" },
    ...(user?.admin ? [{ id: "Reports", label: "Reports" }] : []),
  ];

  return (
    <header className="rr-header">
      <div className="rr-header-inner">
        <button
          type="button"
          aria-label="RankRush home"
          className="rr-brand"
          onClick={() => onNavigate("Discover")}
        >
          <span className="rr-brand-text">RankRush</span>
        </button>

        <nav className="rr-nav" aria-label="Primary navigation">
          {nav.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`rr-nav-link ${page === item.id ? "is-active" : ""}`}
              onClick={() => onNavigate(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="rr-header-actions">
          {user ? (
            <button
              type="button"
              className="rr-auth-btn"
              aria-label="Sign out"
              title={`Sign out (${user.name})`}
              onClick={onSignOut}
            >
              Sign out
            </button>
          ) : (
            <button
              type="button"
              className="rr-auth-btn"
              onClick={onSignIn}
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
