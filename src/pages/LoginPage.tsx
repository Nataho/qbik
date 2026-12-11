import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useApp } from "../AppContext";
import { useToast } from "../components/ToastProvider";
import { ArrowRightIcon, CubeMark } from "../components/icons";

export function LoginPage() {
  const { me, currentSession, solves, reload } = useApp();
  const navigate = useNavigate();
  const toast = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [importGuestSolves, setImportGuestSolves] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (me?.kind === "user") {
    return <Navigate to="/account" replace />;
  }

  const guestSolves = solves.length || currentSession?.solveCount || 0;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await api.login({
        username,
        password,
        importGuestSolves: guestSolves > 0 && importGuestSolves,
      });
      navigate("/", { replace: true });
      await reload();
      toast.show(
        result.importedGuestSolves
          ? "Signed in. Your guest solves were added to a new history session."
          : "Signed in.",
        "success",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page" data-page="account">
      <div className="auth-card">
        <div className="auth-brand">
          <CubeMark size={34} />
          <span className="eyebrow">Welcome back</span>
        </div>
        <h1>Sign in to Qbik</h1>
        <p className="auth-lead">Pick up your sessions on any device.</p>

        <form onSubmit={(event) => void onSubmit(event)} className="auth-form">
          <label>
            <span>Username</span>
            <input
              name="username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
              autoFocus
            />
          </label>
          <label>
            <span>Password</span>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={importGuestSolves}
              onChange={(event) => setImportGuestSolves(event.target.checked)}
            />
            <span>
              {guestSolves > 0
                ? `Import my ${guestSolves} guest solve${guestSolves === 1 ? "" : "s"} as a history session`
                : "Import any guest solves as a history session"}
            </span>
          </label>

          {error ? <p className="form-error">{error}</p> : null}

          <button type="submit" className="btn btn--orange btn--wide" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            {!busy ? <ArrowRightIcon /> : null}
          </button>
        </form>

        <p className="auth-switch">
          New here? <Link to="/register">Create an account</Link>
        </p>
        <Link to="/" className="auth-back">
          Continue as guest
        </Link>
      </div>
    </div>
  );
}
