import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useApp } from "../AppContext";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PairPadsDialog } from "../components/PairPadsDialog";
import { ScrambleCard } from "../components/ScrambleCard";
import { SessionDetailDialog } from "../components/SessionDetailDialog";
import { SessionSetupDialog } from "../components/SessionSetupDialog";
import { SolveDetailDialog } from "../components/SolveDetailDialog";
import { StatsPanel } from "../components/StatsPanel";
import { Timer } from "../components/Timer";
import { TimesPanel } from "../components/TimesPanel";
import { useToast } from "../components/ToastProvider";
import { CubeMark } from "../components/icons";
import { usePadDisplay } from "../lib/usePadDisplay";
import {
  AVERAGE_LABELS,
  CATEGORY_LABELS,
  DEFAULT_CATEGORY,
  DEFAULT_PUZZLE,
  PUZZLE_LABELS,
} from "../../shared/events";
import { computeSolveHighlights } from "../../shared/highlights";
import { computeStatsFor, effectiveMs, trimmedAverage } from "../../shared/stats";
import type {
  AverageType,
  Penalty,
  PersonalBestDto,
  Puzzle,
  RecordDelta,
  ScrambleDto,
  SessionSummaryDto,
  SolveCategory,
  SolveDto,
  TimerSettingsDto,
} from "../../shared/types";

export function SpeedPage() {
  const {
    currentSession,
    solves,
    addSolve,
    updateSolve,
    removeSolve,
    applySession,
    timerSettings,
    updateTimerSettings,
  } = useApp();
  const toast = useToast();

  const category: SolveCategory = currentSession?.category ?? DEFAULT_CATEGORY;
  const puzzle: Puzzle = currentSession?.puzzle ?? DEFAULT_PUZZLE;
  const averageType: AverageType = currentSession?.averageType ?? "ao5";
  const [scramble, setScramble] = useState<ScrambleDto | null>(null);
  const [scrambleLoading, setScrambleLoading] = useState(false);
  const [scrambleError, setScrambleError] = useState<string | null>(null);
  const [personalBests, setPersonalBests] = useState<PersonalBestDto[] | null>(null);
  const [personalBestsReady, setPersonalBestsReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [finishedSession, setFinishedSession] = useState<SessionSummaryDto | null>(null);
  const [finishedSolves, setFinishedSolves] = useState<SolveDto[]>([]);
  const [finishedSelectedId, setFinishedSelectedId] = useState<string | null>(null);
  const [cubeNames, setCubeNames] = useState<string[]>([]);
  const [pairPadsOpen, setPairPadsOpen] = useState(false);
  const {
    room: padRoom,
    snapshot: padSnapshot,
    creating: padCreating,
    error: padError,
    createRoom: createPadRoom,
    disconnect: disconnectPads,
    sendPhase: sendPadPhase,
  } = usePadDisplay();
  const padMode = padRoom !== null;
  const padConnectedCount =
    Number(padSnapshot.connected.left) + Number(padSnapshot.connected.right);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [pbCelebration, setPbCelebration] = useState(false);
  const [recordDeltas, setRecordDeltas] = useState<RecordDelta[]>([]);
  const [sessionSetupOpen, setSessionSetupOpen] = useState(() => !currentSession);
  const [endSessionOpen, setEndSessionOpen] = useState(false);
  const [sessionBusy, setSessionBusy] = useState(false);
  const scrambleRequest = useRef(0);

  const loadScramble = useCallback(async () => {
    const requestId = ++scrambleRequest.current;
    setScramble(null);
    setScrambleError(null);
    if (!currentSession) {
      setScrambleLoading(false);
      return;
    }
    setScrambleLoading(true);
    try {
      const next = await api.scramble(puzzle);
      if (requestId === scrambleRequest.current) setScramble(next);
    } catch (error) {
      if (requestId === scrambleRequest.current) {
        setScrambleError(error instanceof Error ? error.message : "Could not generate a scramble.");
      }
    } finally {
      if (requestId === scrambleRequest.current) setScrambleLoading(false);
    }
  }, [currentSession?.id, puzzle]);

  const loadPersonalBests = useCallback(async () => {
    try {
      const response = await api.personalBests();
      setPersonalBests(response.personalBests);
    } catch {
      // Session stats still work if the all-time query is unavailable.
    } finally {
      setPersonalBestsReady(true);
    }
  }, []);

  useEffect(() => {
    void loadScramble();
  }, [loadScramble]);

  useEffect(() => {
    if (!finishedSession) return;
    let active = true;
    void api
      .cubeNames()
      .then(({ cubeNames: names }) => {
        if (active) setCubeNames(names);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [finishedSession?.id]);

  useEffect(() => {
    void loadPersonalBests();
  }, [loadPersonalBests]);

  const changeTimerSettings = useCallback(
    (next: TimerSettingsDto) => {
      void updateTimerSettings(next).catch((error) => {
        toast.show(
          error instanceof Error ? error.message : "Could not save the timer settings.",
          "error",
        );
      });
    },
    [toast, updateTimerSettings],
  );

  useEffect(() => {
    if (selectedId && solves.some((solve) => solve.id === selectedId)) return;
    setSelectedId(null);
  }, [solves, selectedId]);

  const selectedIndex = selectedId
    ? solves.findIndex((solve) => solve.id === selectedId) + 1
    : null;
  const selected = selectedId
    ? (solves.find((solve) => solve.id === selectedId) ?? null)
    : null;
  const solveHighlights = useMemo(
    () => computeSolveHighlights(solves, personalBests),
    [solves, personalBests],
  );
  const personalBest =
    personalBests?.find((best) => best.category === category && best.puzzle === puzzle) ?? null;
  const pbInSession =
    currentSession !== null &&
    personalBest?.bestMs != null &&
    solves.some((solve) => effectiveMs(solve) === personalBest.bestMs);

  const showFinishedSession = useCallback(
    (session: SessionSummaryDto, endedSolves: SolveDto[], message?: string) => {
      applySession(null, []);
      setSelectedId(null);
      setPbCelebration(false);
      setEndSessionOpen(false);
      setFinishedSession(session);
      setFinishedSolves(endedSolves);
      setFinishedSelectedId(null);
      toast.show(message ?? `${session.name} ended and saved to History.`, "success");
    },
    [applySession, toast],
  );

  const endActiveSession = useCallback(
    (message?: string) => {
      setSessionBusy(true);
      return api
        .endSession()
        .then(({ session, solves: endedSolves }) => {
          showFinishedSession(session, endedSolves, message);
        })
        .catch((error) => {
          toast.show(error instanceof Error ? error.message : "Could not end the session.", "error");
        })
        .finally(() => setSessionBusy(false));
    },
    [showFinishedSession, toast],
  );

  const handleSolve = useCallback(
    (rawMs: number, scrambleText: string, penalty: Penalty) => {
      const finalMs = effectiveMs({ rawMs, penalty });
      const pbDeltaMs =
        finalMs !== null && personalBest?.bestMs != null && finalMs < personalBest.bestMs
          ? personalBest.bestMs - finalMs
          : null;
      const pendingSolve: SolveDto = {
        id: "pending",
        sessionId: currentSession?.id ?? "",
        scramble: scrambleText,
        rawMs,
        penalty,
        category,
        puzzle,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const newAverage = trimmedAverage(
        [...solves, pendingSolve],
        averageType === "ao5" ? 5 : 12,
      );
      const previousAverage = personalBest
        ? averageType === "ao5"
          ? personalBest.bestAo5
          : personalBest.bestAo12
        : null;
      const aoDeltaMs =
        typeof newAverage === "number" &&
        typeof previousAverage === "number" &&
        newAverage < previousAverage
          ? previousAverage - newAverage
          : null;
      const deltas: RecordDelta[] = [];
      if (pbDeltaMs !== null) deltas.push({ label: "PB", deltaMs: pbDeltaMs });
      if (aoDeltaMs !== null) {
        const label = averageType === "ao5" ? "AO5" : "AO12";
        deltas.push({ label, deltaMs: aoDeltaMs });
      }
      setRecordDeltas(deltas);
      setPbCelebration(pbDeltaMs !== null);
      void loadScramble();
      setSaving(true);
      void api
        .createSolve({ scramble: scrambleText, rawMs, penalty })
        .then(({ solve }) => {
          addSolve(solve);
          void loadPersonalBests();
          const target = averageType === "ao5" ? 5 : 12;
          if (solves.length + 1 === target) {
            void endActiveSession(
              `${AVERAGE_LABELS[averageType]} complete · ${currentSession?.name ?? "Session"} ended and saved.`,
            );
          }
        })
        .catch((error) => {
          toast.show(
            error instanceof Error ? error.message : "Could not save that solve.",
            "error",
          );
        })
        .finally(() => setSaving(false));
    },
    [
      addSolve,
      averageType,
      category,
      currentSession?.id,
      currentSession?.name,
      endActiveSession,
      loadPersonalBests,
      loadScramble,
      personalBest,
      puzzle,
      solves,
      toast,
    ],
  );

  const handlePenalty = useCallback(
    (penalty: Penalty) => {
      if (!selected) return;
      const nextPenalty: Penalty = selected.penalty === penalty ? "none" : penalty;
      setPbCelebration(false);
      setRecordDeltas([]);
      void api
        .updatePenalty(selected.id, nextPenalty)
        .then(({ solve }) => {
          updateSolve(solve);
          void loadPersonalBests();
        })
        .catch((error) => {
          toast.show(
            error instanceof Error ? error.message : "Could not update that solve.",
            "error",
          );
        });
    },
    [loadPersonalBests, selected, toast, updateSolve],
  );

  const handleDelete = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        await api.deleteSolve(id);
        removeSolve(id);
        setSelectedId(null);
        setPbCelebration(false);
        setRecordDeltas([]);
        void loadPersonalBests();
        return true;
      } catch (error) {
        toast.show(error instanceof Error ? error.message : "Could not delete that solve.", "error");
        return false;
      }
    },
    [loadPersonalBests, removeSolve, toast],
  );

  const startSession = useCallback(
    (nextCategory: SolveCategory, nextPuzzle: Puzzle, nextAverageType: AverageType) => {
      setSessionBusy(true);
      void api
        .resetSession({ category: nextCategory, puzzle: nextPuzzle, averageType: nextAverageType })
        .then(({ currentSession: nextSession, solves: nextSolves }) => {
          applySession(nextSession, nextSolves);
          setSelectedId(null);
          setPbCelebration(false);
          setRecordDeltas([]);
          setSessionSetupOpen(false);
          toast.show(
            `${nextSession.name} started · ${CATEGORY_LABELS[nextCategory]} ${PUZZLE_LABELS[nextPuzzle]} ${AVERAGE_LABELS[nextAverageType]}.`,
            "success",
          );
        })
        .catch((error) => {
          toast.show(error instanceof Error ? error.message : "Could not start a session.", "error");
        })
        .finally(() => setSessionBusy(false));
    },
    [applySession, toast],
  );

  const endSession = useCallback(() => {
    void endActiveSession();
  }, [endActiveSession]);

  const updateFinishedCube = useCallback(
    async (cubeName: string) => {
      if (!finishedSession) return;
      try {
        const response = await api.setSessionCube(finishedSession.id, cubeName);
        setFinishedSession(response.session);
        setCubeNames(response.cubeNames);
      } catch (error) {
        toast.show(
          error instanceof Error ? error.message : "Could not save that cube.",
          "error",
        );
        throw error;
      }
    },
    [finishedSession, toast],
  );

  const updateFinishedPenalty = useCallback(
    async (solveId: string, penalty: Penalty) => {
      if (!finishedSession) return;
      try {
        await api.updatePenalty(solveId, penalty);
        setRecordDeltas([]);
        const detail = await api.session(finishedSession.id);
        setFinishedSession(detail.session);
        setFinishedSolves(detail.solves);
        void loadPersonalBests();
      } catch (error) {
        toast.show(
          error instanceof Error ? error.message : "Could not update that solve.",
          "error",
        );
        throw error;
      }
    },
    [finishedSession, loadPersonalBests, toast],
  );

  const solveCount = solves.length;
  const categoryStats = computeStatsFor(solves, category, puzzle);
  const categorySolveCount = solves.filter(
    (solve) => solve.category === category && solve.puzzle === puzzle,
  ).length;
  const inspectionEnabled =
    timerSettings.inspectionEnabled &&
    category !== "blindfolded" &&
    !(padMode && padConnectedCount === 2);

  const openPhonePads = useCallback(() => {
    setPairPadsOpen(true);
    if (!padRoom) void createPadRoom();
  }, [createPadRoom, padRoom]);

  useEffect(() => {
    if (padRoom) return;
    setPairPadsOpen(false);
  }, [padRoom]);

  return (
    <div className={`speed-page${running ? " speed-page--focus" : ""}`} data-page="speed">
      <div className="speed-main">
        {currentSession ? (
          <Timer
            key={currentSession.id}
            scramble={scramble?.scramble ?? null}
            disabled={
              !scramble ||
              scrambleLoading ||
              Boolean(scrambleError) ||
              sessionSetupOpen ||
              sessionBusy ||
              !personalBestsReady
            }
            inspectionEnabled={inspectionEnabled}
            hideTimer={timerSettings.hideTimer}
            pbHighlight={pbCelebration}
            recordDeltas={recordDeltas}
            padMode={padMode}
            padLeftDown={padSnapshot.leftDown}
            padRightDown={padSnapshot.rightDown}
            padLeftConnected={padSnapshot.connected.left}
            padRightConnected={padSnapshot.connected.right}
            onPadPhaseChange={sendPadPhase}
            onSolve={handleSolve}
            onRunningChange={(next) => {
              setRunning(next);
              if (next) {
                setPbCelebration(false);
                setRecordDeltas([]);
              }
            }}
          />
        ) : (
          <div className="speed-no-session">
            <CubeMark size={42} />
            <h1>Ready when you are</h1>
            <p>Start a session, or continue a paused one from Sessions.</p>
            <button type="button" className="btn btn--accent" onClick={() => setSessionSetupOpen(true)}>
              Start a session
            </button>
            <Link to="/history" className="text-button">
              Browse sessions
            </Link>
          </div>
        )}

        <div className="speed-lower">
          <TimesPanel
            session={currentSession}
            solves={solves}
            personalBests={personalBests}
            selectedId={selectedId}
            onSelect={setSelectedId}
            disabled={running}
          />
          <StatsPanel
            stats={categoryStats}
            solveCount={categorySolveCount}
            category={category}
            puzzle={puzzle}
            averageType={averageType}
            session={currentSession}
            personalBest={personalBest}
            pbInSession={pbInSession}
            onNewSession={() => setSessionSetupOpen(true)}
            onEndSession={() => setEndSessionOpen(true)}
            onPhonePads={openPhonePads}
            padMode={padMode}
            padConnectedCount={padConnectedCount}
            inspectionEnabled={timerSettings.inspectionEnabled}
            hideTimer={timerSettings.hideTimer}
            animationsEnabled={timerSettings.animationsEnabled}
            onInspectionChange={(enabled) =>
              changeTimerSettings({ ...timerSettings, inspectionEnabled: enabled })
            }
            onHideTimerChange={(hidden) =>
              changeTimerSettings({ ...timerSettings, hideTimer: hidden })
            }
            onAnimationsChange={(enabled) =>
              changeTimerSettings({ ...timerSettings, animationsEnabled: enabled })
            }
            disabled={running || saving || sessionBusy}
          />
        </div>

        {currentSession ? (
          <div className="speed-scramble">
            <ScrambleCard
              scramble={scramble}
              loading={scrambleLoading}
              error={scrambleError}
              onRetry={() => void loadScramble()}
            />
          </div>
        ) : null}
      </div>

      <SolveDetailDialog
        open={selectedId !== null}
        solve={selected}
        highlight={selected ? solveHighlights[selected.id] : undefined}
        index={selectedIndex}
        onClose={() => setSelectedId(null)}
        onPenalty={handlePenalty}
        onDelete={handleDelete}
      />

      <PairPadsDialog
        open={pairPadsOpen}
        room={padRoom}
        snapshot={padSnapshot}
        creating={padCreating}
        error={padError}
        onCreate={() => void createPadRoom()}
        onDisconnect={() => {
          void disconnectPads();
          setPairPadsOpen(false);
        }}
        onClose={() => setPairPadsOpen(false)}
      />

      <SessionSetupDialog
        open={sessionSetupOpen}
        busy={sessionBusy}
        initialCategory={category}
        initialPuzzle={puzzle}
        initialAverageType={averageType}
        currentSessionName={currentSession?.name}
        currentSolveCount={solveCount}
        onConfirm={startSession}
        onCancel={() => {
          if (!sessionBusy) setSessionSetupOpen(false);
        }}
      />

      <SessionDetailDialog
        open={finishedSession !== null}
        session={finishedSession}
        solves={finishedSolves}
        selectedId={finishedSelectedId}
        loading={false}
        busy={false}
        recordDeltas={recordDeltas}
        cubeNames={cubeNames}
        onSelect={setFinishedSelectedId}
        onContinue={() => {}}
        onPenalty={updateFinishedPenalty}
        onCubeChange={updateFinishedCube}
        onClose={() => {
          const preset = finishedSession;
          setFinishedSession(null);
          setRecordDeltas([]);
          if (preset) startSession(preset.category, preset.puzzle, preset.averageType);
        }}
      />

      <ConfirmDialog
        open={endSessionOpen}
        title="End this session?"
        confirmLabel="End session"
        busy={sessionBusy}
        onConfirm={endSession}
        onCancel={() => {
          if (!sessionBusy) setEndSessionOpen(false);
        }}
      >
        <p>
          <strong>{currentSession?.name}</strong> will be closed and kept in Sessions. You can no
          longer add or edit solves in an ended session.
        </p>
      </ConfirmDialog>
    </div>
  );
}
