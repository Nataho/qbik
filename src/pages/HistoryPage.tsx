import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Spinner, ArrowRightIcon, CubeMark } from "../components/icons";
import { CategoryIcon, Cube3D } from "../components/SessionVisuals";
import { CATEGORY_LABELS, PUZZLE_LABELS } from "../../shared/events";
import { formatDateRange, formatStat } from "../../shared/time";
import type { PersonalBestDto, SessionSummaryDto } from "../../shared/types";

function personalMean(personalBest: PersonalBestDto) {
  if (personalBest.meanMs !== null) return personalBest.meanMs;
  return personalBest.dnfCount > 0 ? "dnf" : null;
}

export function HistoryPage() {
  const [sessions, setSessions] = useState<SessionSummaryDto[] | null>(null);
  const [personalBests, setPersonalBests] = useState<PersonalBestDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const visibleSessions = sessions?.filter((session) => session.solveCount > 0 || !session.isActive) ?? null;

  const load = useCallback(async () => {
    setError(null);
    try {
      const [sessionResult, bestResult] = await Promise.all([
        api.sessions(),
        api.personalBests(),
      ]);
      setSessions(sessionResult.sessions);
      setPersonalBests(bestResult.personalBests);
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

      {personalBests && personalBests.length > 0 ? (
        <section className="panel personal-bests" aria-label="Personal bests">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">All sessions</div>
              <h2>Personal bests</h2>
            </div>
          </div>
          <div className="pb-table">
            {personalBests.map((best) => (
              <div className="pb-row" key={`${best.category}-${best.puzzle}`}>
                <span className="pb-type">
                  <strong>{CATEGORY_LABELS[best.category]}</strong>
                  <span>{PUZZLE_LABELS[best.puzzle]}</span>
                </span>
                <span className="pb-value">
                  <span>PB</span>
                  <strong>{formatStat(best.bestMs)}</strong>
                </span>
                <span className="pb-value">
                  <span>Average</span>
                  <strong>{formatStat(personalMean(best))}</strong>
                </span>
                <span className="pb-count">{best.solveCount}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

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
                  <div className="history-session-setup">
                    <span className="history-session-tag">
                      <CategoryIcon category={session.category} size={15} />
                      {CATEGORY_LABELS[session.category]}
                    </span>
                    <span className="history-session-tag">
                      <Cube3D puzzle={session.puzzle} size="xs" spin={false} />
                      {PUZZLE_LABELS[session.puzzle]}
                    </span>
                  </div>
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

              {session.categories.length > 0 ? (
                <div className="history-categories">
                  <div className="history-categories-head">
                    <span>Category</span>
                    <span>Best</span>
                    <span>Ao5</span>
                    <span>Ao12</span>
                    <span>Avg</span>
                  </div>
                  {session.categories.map((entry) => (
                    <div
                      className="history-category-row"
                      key={`${entry.category}-${entry.puzzle}`}
                    >
                      <span className="history-category-type">
                        <strong>{CATEGORY_LABELS[entry.category]}</strong>
                        <span>
                          {PUZZLE_LABELS[entry.puzzle]} · {entry.solveCount}
                        </span>
                      </span>
                      <span>{formatStat(entry.bestMs)}</span>
                      <span>{formatStat(entry.bestAo5)}</span>
                      <span>{formatStat(entry.bestAo12)}</span>
                      <span>
                        {formatStat(entry.meanMs ?? (entry.dnfCount > 0 ? "dnf" : null))}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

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
