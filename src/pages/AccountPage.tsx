import { useState } from "react";
import { Link } from "react-router-dom";
import { formatDateTime, formatRelativeExpiry } from "../../shared/time";
import { useApp } from "../AppContext";
import { useToast } from "../components/ToastProvider";
import { ArrowRightIcon, CubeMark } from "../components/icons";

export function AccountPage() {
  const { me, currentSession, solves, logout } = useApp();
  const toast = useToast();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      toast.show("Signed out. You are solving as a guest again.", "info");
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Could not sign out.", "error");
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="page-shell account-page" data-page="account">
      <div className="page-topline">
        <div>
          <div className="eyebrow eyebrow--accent">Account</div>
          <h1>{me?.kind === "user" ? `Hi, ${me.username}` : "You're a guest"}</h1>
          <p className="page-lead">
            {me?.kind === "user"
              ? "Your sessions follow your username and password."
              : "Guest times live in this browser and disappear after four hours of inactivity."}
          </p>
        </div>
        <Link to="/" className="btn btn--green">
          Back to timer
          <ArrowRightIcon />
        </Link>
      </div>

      <div className="account-layout">
        <section className="panel account-panel">
          <div className="account-mark">
            <CubeMark size={44} />
          </div>
          <div className="account-details">
            <div className="eyebrow">Identity</div>
            <h2>{me?.kind === "user" ? me.username : "Anonymous guest"}</h2>
            <p className="muted">
              {me?.kind === "user"
                ? `Member since ${formatDateTime(me.createdAt)}`
                : "No username, no password, just a temporary UUID."}
            </p>
            {me?.kind === "guest" && me.expiresAt ? (
              <p className="account-expiry">
                Expires after four hours of inactivity. Current window:{" "}
                <strong>{formatRelativeExpiry(me.expiresAt)}</strong>
              </p>
            ) : null}
          </div>

          <div className="account-stats">
            <div>
              <span>Current session</span>
              <strong>{currentSession?.name ?? "—"}</strong>
            </div>
            <div>
              <span>Solves</span>
              <strong>{solves.length}</strong>
            </div>
          </div>

          <div className="account-actions">
            {me?.kind === "guest" ? (
              <>
                <Link to="/register" className="btn btn--orange">
                  Create an account
                  <ArrowRightIcon />
                </Link>
                <Link to="/login" className="btn btn--outline">
                  Sign in
                </Link>
              </>
            ) : (
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
              >
                {loggingOut ? "Signing out…" : "Sign out"}
              </button>
            )}
          </div>
        </section>

        <aside className="panel account-aside">
          <div className="eyebrow">Good to know</div>
          <h2>How Qbik handles data</h2>
          <ul className="fact-list">
            <li>Guest data is deleted after four hours without activity, measured in real time.</li>
            <li>Creating an account keeps the guest solves you already have.</li>
            <li>Signing into an existing account can import this browser's guest solves.</li>
            <li>There is no email on an account, so password resets are done from the server.</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
