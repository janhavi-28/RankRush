"use client";
import { LogOut, Moon, Plus, Sun } from "lucide-react";
import type { Session } from "../types";

export function Header({
  session,
  page,
  theme,
  onToggleTheme,
  onNavigate,
  onSignIn,
  onSignOut,
  onListClick,
}: {
  session: Session | null;
  page: string;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onNavigate: (tab: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onListClick: () => void;
}) {
  const user = session?.user;
  const onlineNow = session?.live?.online_now;
  const nav = [
    { id: "Discover", label: "Leaderboard" },
    { id: "Dashboard", label: "Dashboard" },
    { id: "Rewards", label: "Rewards" },
    ...(user?.admin ? [{ id: "Reports", label: "Reports" }] : []),
  ];

  return (
    <header className="rr-header">
      <div className="rr-shell rr-header-inner">
        <div className="rr-header-left">
          <button
            type="button"
            aria-label="RankRush home"
            className="rr-brand"
            onClick={() => onNavigate("Discover")}
          >
            <span className="rr-brand-dot" aria-hidden="true" />
            <span className="rr-brand-text">RankRush</span>
          </button>
          {typeof onlineNow === "number" && (
            <span className="rr-live-pill" title="Active visitors in the last 15 minutes">
              <span className="rr-live-dot" aria-hidden="true" />
              <span>{onlineNow} live</span>
            </span>
          )}
        </div>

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
          <button
            type="button"
            className="rr-icon-btn"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            onClick={onToggleTheme}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          {user ? (
            <button
              type="button"
              className="rr-btn rr-btn-ghost rr-signout-btn"
              aria-label="Sign out"
              title={`Sign out (${user.name})`}
              onClick={onSignOut}
            >
              <LogOut size={15} />
              <span className="rr-hide-sm">Sign out</span>
            </button>
          ) : (
            <button
              type="button"
              className="rr-btn rr-btn-ghost"
              onClick={onSignIn}
            >
              Sign in
            </button>
          )}
          <button
            type="button"
            className="rr-btn rr-btn-accent rr-btn-sm"
            onClick={onListClick}
          >
            <Plus size={15} strokeWidth={2.5} />
            <span>List Product</span>
          </button>
        </div>
      </div>
    </header>
  );
}
