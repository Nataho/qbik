import type { MouseEvent } from "react";
import { Link, NavLink } from "react-router-dom";
import { useApp } from "../AppContext";
import { CubeMark } from "./icons";

const NAV_ITEMS = [
  { to: "/", label: "Speed", accent: "green", end: true },
  { to: "/blind", label: "Blind", accent: "red", end: false },
  { to: "/find", label: "Find", accent: "yellow", end: false },
  { to: "/history", label: "History", accent: "blue", end: false },
  { to: "/account", label: "Account", accent: "orange", end: false },
] as const;

function releasePointerFocus(event: MouseEvent<HTMLAnchorElement>) {
  // Pointer clicks leave focus on the nav link; clear it so Space goes to the timer.
  if (event.detail > 0) event.currentTarget.blur();
}

export function Header() {
  const { me, currentSession, solves } = useApp();
  const displayName = me?.kind === "user" ? me.username : "Guest";
  const initial = displayName?.slice(0, 1).toUpperCase() ?? "G";
  const solveCount = solves.length || currentSession?.solveCount || 0;

  return (
    <header className="app-header">
      <div className="header-left">
        <Link to="/" className="brand" aria-label="Qbik home" onClick={releasePointerFocus}>
          <CubeMark />
          <span className="brand-word">QBIK</span>
        </Link>
        {currentSession ? (
          <span className="session-chip" title="Current solve session">
            <span className="session-chip-dot" />
            {currentSession.name}
            <span className="session-chip-count">{solveCount}</span>
          </span>
        ) : null}
      </div>

      <nav className="main-nav" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={releasePointerFocus}
            className={({ isActive }) =>
              `nav-chip nav-chip--${item.accent}${isActive ? " is-active" : ""}`
            }
          >
            <span className="nav-chip-dot" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <Link
        to="/account"
        className="account-chip"
        aria-label={`Account: ${displayName}`}
        onClick={releasePointerFocus}
      >
        <span className={`account-avatar${me?.kind === "guest" ? " account-avatar--guest" : ""}`}>
          {me?.kind === "user" ? initial : "G"}
        </span>
        <span className="account-name">{displayName}</span>
      </Link>
    </header>
  );
}
