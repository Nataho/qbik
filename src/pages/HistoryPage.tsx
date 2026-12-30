import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useApp } from "../AppContext";
import { ArrowRightIcon, CubeMark, Spinner } from "../components/icons";
import { CategoryIcon, Cube3D } from "../components/SessionVisuals";
import { SessionDetailDialog } from "../components/SessionDetailDialog";
import { AVERAGE_LABELS, CATEGORY_LABELS, PUZZLE_LABELS } from "../../shared/events";
import { formatDate, formatDateRange, formatStat } from "../../shared/time";
import type { Penalty, PersonalBestDto, Puzzle, SessionSummaryDto, SolveCategory, SolveDto } from "../../shared/types";

interface SessionEvent {
  category: SolveCategory;
  puzzle: Puzzle;
}

function personalMean(personalBest: PersonalBestDto) {
  if (personalBest.meanMs !== null) return personalBest.meanMs;
  return personalBest.dnfCount > 0 ? "dnf" : null;
}

function eventName({ category, puzzle }: SessionEvent): string {
  const dimension = puzzle[0];
  const cube = `${dimension}x${dimension}x${dimension}`;
  const suffix =
    category === "speedsolve"
      ? ""
      : category === "one-hand"
        ? " OH"
        : category === "blindfolded"
          ? " BLD"
          : " Random";
  return `${cube}${suffix}`;
}

export function HistoryPage() {
  const { applySession } = useApp();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<SessionSummaryDto[] | null>(null);
  const [personalBests, setPersonalBests] = useState<PersonalBestDto[] | null>(null);
  const [cubeNames, setCubeNames] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<SessionEvent | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [sessionSolves, setSessionSolves] = useState<SolveDto[]>([]);
  const [selectedSolveId, setSelectedSolveId] = useState<string | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionBusy, setSessionBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [sessionResult, bestResult, cubeResult] = await Promise.all([
        api.sessions(),
        api.personalBests(),
        api.cubeNames(),
      ]);
      setSessions(sessionResult.sessions);
      setPersonalBests(bestResult.personalBests);
      setCubeNames(cubeResult.cubeNames);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your sessions.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selectedSessionId) return;
    let active = true;
    setSessionLoading(true);
    setSessionSolves([]);
    setSelectedSolveId(null);
    void api
      .session(selectedSessionId)
      .then(({ solves }) => {
        if (!active) return;
        setSessionSolves(solves);
        setSelectedSolveId(null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load that session.");
          setSelectedSessionId(null);
        }
      })
      .finally(() => {
        if (active) setSessionLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSessionId]);

  const events = useMemo(() => {
    const groups = new Map<string, SessionEvent>();
    for (const session of sessions ?? []) {
      const key = `${session.category}|${session.puzzle}`;
      groups.set(key, { category: session.category, puzzle: session.puzzle });
    }
    return [...groups.values()].sort(
      (a, b) =>
        eventName(a).localeCompare(eventName(b), undefined, { numeric: true }) ||
        CATEGORY_LABELS[a.category].localeCompare(CATEGORY_LABELS[b.category]),
    );
  }, [sessions]);

  const eventSessions =
    sessions?.filter(
      (session) =>
        selectedEvent &&
        session.category === selectedEvent.category &&
        session.puzzle === selectedEvent.puzzle,
    ) ?? [];
  const selectedSession =
    sessions?.find((session) => session.id === selectedSessionId) ?? null;

  const updateSessionCube = useCallback(
    async (cubeName: string) => {
      if (!selectedSessionId) return;
      try {
        const response = await api.setSessionCube(selectedSessionId, cubeName);
        setSessions((current) =>
          current?.map((session) =>
            session.id === response.session.id ? response.session : session,
          ) ?? current,
        );
        setCubeNames(response.cubeNames);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save that cube.");
        throw err;
      }
    },
    [selectedSessionId],
  );

  const updateSessionPenalty = useCallback(
    async (solveId: string, penalty: Penalty) => {
      if (!selectedSessionId) return;
      try {
        await api.updatePenalty(solveId, penalty);
        const [detail, best] = await Promise.all([
          api.session(selectedSessionId),
          api.personalBests(),
        ]);
        setSessionSolves(detail.solves);
        setSessions((current) =>
          current?.map((session) => (session.id === detail.session.id ? detail.session : session)) ??
          current,
        );
        setPersonalBests(best.personalBests);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update that solve.");
        throw err;
      }
    },
    [selectedSessionId],
  );

  const continueSession = useCallback(
    async (sessionId: string) => {
      setSessionBusy(true);
      try {
        const { currentSession, solves } = await api.continueSession(sessionId);
        applySession(currentSession, solves);
        navigate("/");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not continue that session.");
        await load();
      } finally {
        setSessionBusy(false);
      }
    },
    [applySession, load, navigate],
  );

  return (
    <div className="page-shell history-page" data-page="history">
      <div className="page-topline">
        <div>
          <div className="eyebrow eyebrow--accent">Sessions</div>
          <h1>{selectedEvent ? eventName(selectedEvent) : "Choose an event"}</h1>
          <p className="page-lead">
            {selectedEvent
              ? "Pick a session to review or continue."
              : "Browse your sessions by cube and solving style."}
          </p>
        </div>
        <Link to="/" className="btn btn--green">
          Back to timer
          <ArrowRightIcon />
        </Link>
      </div>

      {selectedEvent ? (
        <div className="session-list-view">
          <button type="button" className="text-button session-back" onClick={() => setSelectedEvent(null)}>
            ← All events
          </button>
          {error ? (
            <div className="page-error">
              <p>{error}</p>
              <button type="button" className="btn btn--outline" onClick={() => void load()}>
                Try again
              </button>
            </div>
          ) : null}
          {eventSessions.length ? (
            <div className="session-list">
              {eventSessions.map((session) => (
                <article className="session-list-row" key={session.id}>
                  <button
                    type="button"
                    className="session-list-main"
                    onClick={() => setSelectedSessionId(session.id)}
                  >
                    <span className={`session-list-status session-list-status--${session.status}`}>
                      {session.status}
                    </span>
                    <span className="session-list-copy">
                      <strong>{session.name}</strong>
                      <small>
                        {AVERAGE_LABELS[session.averageType]} ·{" "}
                        {session.status === "paused"
                          ? `Started ${formatDate(session.startedAt)} · Paused`
                          : formatDateRange(session.startedAt, session.endedAt)}
                        {session.cubeName ? ` · ${session.cubeName}` : ""}
                      </small>
                    </span>
                    <span className="session-list-count">
                      {session.solveCount} {session.solveCount === 1 ? "solve" : "solves"}
                    </span>
                    <span className="session-list-stat">
                      <small>Best</small>
                      <strong>{formatStat(session.bestMs)}</strong>
                    </span>
                    <span className="session-list-stat">
                      <small>Average</small>
                      <strong>{formatStat(session.meanMs ?? (session.dnfCount ? "dnf" : null))}</strong>
                    </span>
                  </button>
                  {session.status === "paused" ? (
                    <button
                      type="button"
                      className="text-button session-continue"
                      disabled={sessionBusy}
                      onClick={() => void continueSession(session.id)}
                    >
                      {sessionBusy ? "Continuing…" : "Continue"}
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          ) : (
            <div className="page-empty">
              <p>No sessions for this event yet.</p>
            </div>
          )}
        </div>
      ) : error ? (
        <div className="page-error">
          <p>{error}</p>
          <button type="button" className="btn btn--outline" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : sessions === null ? (
        <div className="page-loading">
          <Spinner />
          <span>Loading sessions…</span>
        </div>
      ) : events.length === 0 ? (
        <div className="page-empty">
          <CubeMark size={42} />
          <h2>No sessions yet</h2>
          <p>Start a session on the timer page. It will appear here.</p>
          <Link to="/" className="btn btn--green">
            Start solving
            <ArrowRightIcon />
          </Link>
        </div>
      ) : (
        <div className="event-gallery">
          {events.map((event) => {
            const count =
              sessions?.filter(
                (session) =>
                  session.category === event.category && session.puzzle === event.puzzle,
              ).length ?? 0;
            return (
              <button
                type="button"
                key={`${event.category}-${event.puzzle}`}
                className="event-card"
                onClick={() => setSelectedEvent(event)}
              >
                <Cube3D puzzle={event.puzzle} size="lg" />
                <span className="event-card-category">
                  <CategoryIcon category={event.category} size={18} />
                  {CATEGORY_LABELS[event.category]}
                </span>
                <strong>{eventName(event)}</strong>
                <small>{count} {count === 1 ? "session" : "sessions"}</small>
              </button>
            );
          })}
        </div>
      )}

      {personalBests && personalBests.length > 0 ? (
        <section className="personal-bests" aria-label="Personal bests">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">Across sessions</div>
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
                <span className="pb-value">
                  <span>AO5</span>
                  <strong>{formatStat(best.bestAo5)}</strong>
                </span>
                <span className="pb-value">
                  <span>AO12</span>
                  <strong>{formatStat(best.bestAo12)}</strong>
                </span>
                <span className="pb-count">{best.solveCount}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <SessionDetailDialog
        open={selectedSessionId !== null}
        session={selectedSession}
        solves={sessionSolves}
        selectedId={selectedSolveId}
        loading={sessionLoading}
        busy={sessionBusy}
        cubeNames={cubeNames}
        onSelect={setSelectedSolveId}
        onPenalty={updateSessionPenalty}
        onCubeChange={updateSessionCube}
        onContinue={() => {
          if (selectedSessionId) void continueSession(selectedSessionId);
        }}
        onClose={() => setSelectedSessionId(null)}
      />
    </div>
  );
}
