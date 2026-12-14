import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useApp } from "../AppContext";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PenaltyBar } from "../components/PenaltyBar";
import { ScrambleCard } from "../components/ScrambleCard";
import { StatsPanel } from "../components/StatsPanel";
import { Timer } from "../components/Timer";
import { TimesPanel } from "../components/TimesPanel";
import { useToast } from "../components/ToastProvider";
import { DEFAULT_CATEGORY, DEFAULT_PUZZLE } from "../../shared/events";
import { computeStatsFor } from "../../shared/stats";
import type {
  Penalty,
  PersonalBestDto,
  Puzzle,
  ScrambleDto,
  SolveCategory,
  TimerSettingsDto,
} from "../../shared/types";

export function SpeedPage() {
  const {
    currentSession,
    solves,
    addSolve,
    updateSolve,
    removeSolve,
    applySessionReset,
  } = useApp();
  const toast = useToast();

  const lastSolve = solves.length > 0 ? solves[solves.length - 1]! : null;
  const [category, setCategory] = useState<SolveCategory>(
    () => lastSolve?.category ?? DEFAULT_CATEGORY,
  );
  const [puzzle, setPuzzle] = useState<Puzzle>(() => lastSolve?.puzzle ?? DEFAULT_PUZZLE);
  const [scramble, setScramble] = useState<ScrambleDto | null>(null);
  const [scrambleLoading, setScrambleLoading] = useState(true);
  const [scrambleError, setScrambleError] = useState<string | null>(null);
  const [personalBests, setPersonalBests] = useState<PersonalBestDto[] | null>(null);
  const [timerSettings, setTimerSettings] = useState<TimerSettingsDto>({
    inspectionEnabled: true,
    hideTimer: false,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const scrambleRequest = useRef(0);

  const loadScramble = useCallback(async () => {
    const requestId = ++scrambleRequest.current;
    setScramble(null);
    setScrambleLoading(true);
    setScrambleError(null);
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
  }, [puzzle]);

  const loadPersonalBests = useCallback(async () => {
    try {
      const response = await api.personalBests();
      setPersonalBests(response.personalBests);
    } catch {
      // The session stats still work if the personal-best query is unavailable.
    }
  }, []);

  const loadTimerSettings = useCallback(async () => {
    try {
      const response = await api.timerSettings();
      setTimerSettings(response.settings);
    } catch {
      // The timer still works with the defaults.
    }
  }, []);

  useEffect(() => {
    void loadScramble();
  }, [loadScramble]);

  useEffect(() => {
    void loadPersonalBests();
  }, [loadPersonalBests]);

  useEffect(() => {
    void loadTimerSettings();
  }, [loadTimerSettings]);

  const updateTimerSettings = useCallback(
    (next: TimerSettingsDto) => {
      const previous = timerSettings;
      setTimerSettings(next);
      void api
        .saveTimerSettings(next)
        .then(({ settings }) => setTimerSettings(settings))
        .catch((error) => {
          setTimerSettings(previous);
          toast.show(
            error instanceof Error ? error.message : "Could not save the timer settings.",
            "error",
          );
        });
    },
    [timerSettings, toast],
  );

  useEffect(() => {
    if (selectedId && solves.some((solve) => solve.id === selectedId)) return;
    setSelectedId(solves.length > 0 ? solves[solves.length - 1]!.id : null);
  }, [solves, selectedId]);

  const selectedIndex = selectedId
    ? solves.findIndex((solve) => solve.id === selectedId) + 1
    : null;
  const selected = selectedId
    ? (solves.find((solve) => solve.id === selectedId) ?? null)
    : null;

  const handleSolve = useCallback(
    (rawMs: number, scrambleText: string, penalty: Penalty) => {
      const solvePuzzle = scramble?.puzzle ?? puzzle;
      void loadScramble();
      setSaving(true);
      void api
        .createSolve({ scramble: scrambleText, rawMs, category, puzzle: solvePuzzle, penalty })
        .then(({ solve }) => {
          addSolve(solve);
          setSelectedId(solve.id);
          void loadPersonalBests();
        })
        .catch((error) => {
          toast.show(
            error instanceof Error ? error.message : "Could not save that solve.",
            "error",
          );
        })
        .finally(() => setSaving(false));
    },
    [addSolve, category, loadPersonalBests, loadScramble, puzzle, scramble, toast],
  );

  const handlePenalty = useCallback(
    (penalty: Penalty) => {
      if (!selected) return;
      const nextPenalty: Penalty = selected.penalty === penalty ? "none" : penalty;
      void api
        .updatePenalty(selected.id, nextPenalty)
        .then(({ solve }) => {
          updateSolve(solve);
          void loadPersonalBests();
        })
        .catch((error) => {
          toast.show(error instanceof Error ? error.message : "Could not update that solve.", "error");
        });
    },
    [loadPersonalBests, selected, toast, updateSolve],
  );

  const handleDelete = useCallback(
    (id: string) => {
      void api
        .deleteSolve(id)
        .then(() => {
          removeSolve(id);
          void loadPersonalBests();
        })
        .catch((error) => {
          toast.show(error instanceof Error ? error.message : "Could not delete that solve.", "error");
        });
    },
    [loadPersonalBests, removeSolve, toast],
  );

  const confirmReset = useCallback(() => {
    setResetBusy(true);
    void api
      .resetSession()
      .then(({ currentSession: nextSession, solves: nextSolves }) => {
        applySessionReset(nextSession, nextSolves);
        setSelectedId(null);
        setCategory(DEFAULT_CATEGORY);
        setPuzzle(DEFAULT_PUZZLE);
        setResetOpen(false);
        toast.show(`${nextSession.name} started. The previous session is in History.`, "success");
      })
      .catch((error) => {
        toast.show(error instanceof Error ? error.message : "Could not start a new session.", "error");
      })
      .finally(() => setResetBusy(false));
  }, [applySessionReset, toast]);

  const solveCount = solves.length;
  const categoryStats = computeStatsFor(solves, category, puzzle);
  const categorySolveCount = solves.filter(
    (solve) => solve.category === category && solve.puzzle === puzzle,
  ).length;
  const personalBest =
    personalBests?.find((best) => best.category === category && best.puzzle === puzzle) ?? null;
  const inspectionEnabled =
    timerSettings.inspectionEnabled && category !== "blindfolded";
  const previousSessionName = currentSession?.name ?? "This session";

  return (
    <div className="speed-page" data-page="speed">
      <div className="speed-main">
        <Timer
          key={currentSession?.id ?? "session"}
          scramble={scramble?.scramble ?? null}
          disabled={!scramble || scrambleLoading || Boolean(scrambleError) || resetOpen}
          inspectionEnabled={inspectionEnabled}
          hideTimer={timerSettings.hideTimer}
          onSolve={handleSolve}
          onRunningChange={setRunning}
        >
          <ScrambleCard
            scramble={scramble}
            loading={scrambleLoading}
            error={scrambleError}
            onRetry={() => void loadScramble()}
          />
        </Timer>

        <div className="speed-lower">
          <TimesPanel
            session={currentSession}
            solves={solves}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onDelete={handleDelete}
            disabled={running}
          />
          <StatsPanel
            stats={categoryStats}
            solveCount={categorySolveCount}
            category={category}
            puzzle={puzzle}
            personalBest={personalBest}
            onCategoryChange={setCategory}
            onPuzzleChange={setPuzzle}
            inspectionEnabled={timerSettings.inspectionEnabled}
            hideTimer={timerSettings.hideTimer}
            onInspectionChange={(inspectionEnabled) =>
              updateTimerSettings({ ...timerSettings, inspectionEnabled })
            }
            onHideTimerChange={(hideTimer) =>
              updateTimerSettings({ ...timerSettings, hideTimer })
            }
            disabled={running || saving || resetBusy}
          />
        </div>
      </div>

      <PenaltyBar
        selected={selected}
        selectedIndex={selectedIndex}
        onPenalty={handlePenalty}
        onReset={() => setResetOpen(true)}
        disabled={saving || running}
        running={running}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Start a new session?"
        confirmLabel="Start new session"
        busy={resetBusy}
        onConfirm={confirmReset}
        onCancel={() => {
          if (!resetBusy) setResetOpen(false);
        }}
      >
        <p>
          <strong>{previousSessionName}</strong> and its {solveCount} solve
          {solveCount === 1 ? "" : "s"} will stay in History. The timer and stats will start fresh.
        </p>
        <p className="modal-hint">Nothing is deleted.</p>
      </ConfirmDialog>
    </div>
  );
}
