import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Spinner, ArrowRightIcon, CubeMark } from "../components/icons";
import { formatDateRange, formatStat } from "../../shared/time";
import type { SessionSummaryDto } from "../../shared/types";

export function HistoryPage() {
  const [sessions, setSessions] = useState<SessionSummaryDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const visibleSessions = sessions?.filter((session) => session.solveCount > 0 || !session.isActive) ?? null;

  const load = useCallback(async () => {
    setError(null);
    try {
      const result = await api.sessions();
      setSessions(result.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your history.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="page-shell history-page" data-page="history">
      <div className="page-topline">
        <div>
          <div className="eyebrow eyebrow--accent">Archive</div>
          <h1>Session history</h1>
          <p className="page-lead">
            Every reset starts a new session and keeps the old one here. The 3D solve replays come next.
          </p>
        </div>
        <Link to="/" className="btn btn--green">
          Back to timer
          <ArrowRightIcon />
        </Link>
      </div>

      {error ? (
        <div className="page-error">
          <p>{error}</p>
          <button type="button" className="btn btn--outline" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : visibleSessions === null ? (
        <div className="page-loading">
          <Spinner />
          <span>Loading sessions…</span>
        </div>
      ) : visibleSessions.length === 0 ? (
        <div className="page-empty">
          <CubeMark size={42} />
          <h2>No sessions yet</h2>
          <p>Finish a session, press Reset session, and it will appear here.</p>
          <Link to="/" className="btn btn--green">
            Start solving
            <ArrowRightIcon />
          </Link>
        </div>
      ) : (
        <div className="history-grid">
          {visibleSessions.map((session) => (
            <article
              key={session.id}
              className={`history-card${session.isActive ? " is-current" : ""}`}
            >
              <div className="history-card-top">
                <div>
                  <div className="history-card-kicker">
                    {session.isActive ? <span className="current-badge">Current</span> : "Archived"}
                  </div>
                  <h2>{session.name}</h2>
                  <p>{formatDateRange(session.startedAt, session.endedAt)}</p>
                </div>
                <span className="history-count">{session.solveCount}</span>
              </div>

              <div className="history-stats">
                <div>
                  <span>Best</span>
                  <strong>{formatStat(session.bestMs)}</strong>
                </div>
                <div>
                  <span>Average</span>
                  <strong>
                    {formatStat(
                      session.meanMs === null && session.dnfCount > 0 ? "dnf" : session.meanMs,
                    )}
                  </strong>
                </div>
                <div>
                  <span>DNFs</span>
                  <strong className={session.dnfCount > 0 ? "is-dnf" : ""}>
                    {session.dnfCount}
                  </strong>
                </div>
              </div>

              <div className="history-card-footer">
                <span>{session.solveCount === 1 ? "1 solve" : `${session.solveCount} solves`}</span>
                <span className="history-soon">3D replay soon</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
