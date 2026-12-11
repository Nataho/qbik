import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useApp } from "../AppContext";
import { useToast } from "../components/ToastProvider";
import { ArrowRightIcon, CubeMark } from "../components/icons";

export function RegisterPage() {
  const { me, currentSession, solves, reload } = useApp();
  const navigate = useNavigate();
  const toast = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (me?.kind === "user") {
    return <Navigate to="/account" replace />;
  }

  const guestSolves = solves.length || currentSession?.solveCount || 0;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await api.register({ username, password });
      navigate("/", { replace: true });
      await reload();
      toast.show("Account created. Your guest solves came with you.", "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create your account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page" data-page="account">
      <div className="auth-card">
        <div className="auth-brand">
          <CubeMark size={34} />
          <span className="eyebrow">Create account</span>
        </div>
        <h1>Keep your times</h1>
        <p className="auth-lead">Your current guest session is promoted, not replaced.</p>

        <form onSubmit={(event) => void onSubmit(event)} className="auth-form">
          <label>
            <span>Username</span>
            <input
              name="username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              pattern="[A-Za-z0-9_\-]{3,20}"
              title="3–20 characters, letters, numbers, underscores or dashes"
              required
              autoFocus
            />
          </label>
          <label>
            <span>Password</span>
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
            />
          </label>
          <label>
            <span>Confirm password</span>
            <input
              name="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              minLength={8}
              required
            />
          </label>

          <p className="form-note">
            {guestSolves > 0
              ? `Your ${guestSolves} guest solve${guestSolves === 1 ? "" : "s"} will move into this account.`
              : "Any guest sessions you already have will stay with this account."}
          </p>

          {error ? <p className="form-error">{error}</p> : null}

          <button type="submit" className="btn btn--orange btn--wide" disabled={busy}>
            {busy ? "Creating account…" : "Create account"}
            {!busy ? <ArrowRightIcon /> : null}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
        <Link to="/" className="auth-back">
          Continue as guest
        </Link>
      </div>
    </div>
  );
}
