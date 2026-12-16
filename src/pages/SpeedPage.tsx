import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useApp } from "../AppContext";
import { PenaltyBar } from "../components/PenaltyBar";
import { ScrambleCard } from "../components/ScrambleCard";
import { SessionSetupDialog } from "../components/SessionSetupDialog";
import { StatsPanel } from "../components/StatsPanel";
import { Timer } from "../components/Timer";
import { TimesPanel } from "../components/TimesPanel";
import { useToast } from "../components/ToastProvider";
import {
  CATEGORY_LABELS,
  DEFAULT_CATEGORY,
  DEFAULT_PUZZLE,
  PUZZLE_LABELS,
} from "../../shared/events";
import { computeStatsFor, effectiveMs } from "../../shared/stats";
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

  const category: SolveCategory = currentSession?.category ?? DEFAULT_CATEGORY;
  const puzzle: Puzzle = currentSession?.puzzle ?? DEFAULT_PUZZLE;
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
  const [pbCelebration, setPbCelebration] = useState(false);
  const [sessionSetupOpen, setSessionSetupOpen] = useState(false);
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
  }, [loadScramble, currentSession?.id]);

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

  const personalBest =
    personalBests?.find((best) => best.category === category && best.puzzle === puzzle) ?? null;

  const handleSolve = useCallback(
    (rawMs: number, scrambleText: string, penalty: Penalty) => {
      const finalMs = effectiveMs({ rawMs, penalty });
      const isNewPb =
        finalMs !== null &&
        personalBest?.bestMs !== null &&
        personalBest?.bestMs !== undefined &&
        finalMs < personalBest.bestMs;
      setPbCelebration(isNewPb);

      void loadScramble();
      setSaving(true);
      void api
        .createSolve({ scramble: scrambleText, rawMs, penalty })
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
    [addSolve, loadPersonalBests, loadScramble, personalBest, toast],
  );

  const handlePenalty = useCallback(
    (penalty: Penalty) => {
      if (!selected) return;
      const nextPenalty: Penalty = selected.penalty === penalty ? "none" : penalty;
      setPbCelebration(false);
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
      setPbCelebration(false);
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

  const confirmReset = useCallback(
    (nextCategory: SolveCategory, nextPuzzle: Puzzle) => {
      setResetBusy(true);
      void api
        .resetSession({ category: nextCategory, puzzle: nextPuzzle })
        .then(({ currentSession: nextSession, solves: nextSolves }) => {
          applySessionReset(nextSession, nextSolves);
          setSelectedId(null);
          setPbCelebration(false);
          setSessionSetupOpen(false);
          toast.show(
            `${nextSession.name} started · ${CATEGORY_LABELS[nextCategory]} ${PUZZLE_LABELS[nextPuzzle]}.`,
            "success",
          );
        })
        .catch((error) => {
          toast.show(error instanceof Error ? error.message : "Could not start a new session.", "error");
        })
        .finally(() => setResetBusy(false));
    },
    [applySessionReset, toast],
  );

  const solveCount = solves.length;
  const categoryStats = computeStatsFor(solves, category, puzzle);
  const categorySolveCount = solves.filter(
    (solve) => solve.category === category && solve.puzzle === puzzle,
  ).length;
  const inspectionEnabled =
    timerSettings.inspectionEnabled && category !== "blindfolded";
  const previousSessionName = currentSession?.name ?? "This session";

  return (
    <div className="speed-page" data-page="speed">
      <div className="speed-main">
        <Timer
          key={currentSession?.id ?? "session"}
          scramble={scramble?.scramble ?? null}
          disabled={!scramble || scrambleLoading || Boolean(scrambleError) || sessionSetupOpen}
          inspectionEnabled={inspectionEnabled}
          hideTimer={timerSettings.hideTimer}
          pbHighlight={pbCelebration}
          onSolve={handleSolve}
          onRunningChange={(next) => {
            setRunning(next);
            if (next) setPbCelebration(false);
          }}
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
            personalBests={personalBests}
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
            onNewSession={() => setSessionSetupOpen(true)}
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
        onReset={() => setSessionSetupOpen(true)}
        disabled={saving || running}
        running={running}
      />

      <SessionSetupDialog
        open={sessionSetupOpen}
        busy={resetBusy}
        initialCategory={category}
        initialPuzzle={puzzle}
        currentSessionName={previousSessionName}
        currentSolveCount={solveCount}
        onConfirm={confirmReset}
        onCancel={() => {
          if (!resetBusy) setSessionSetupOpen(false);
        }}
      />
    </div>
  );
}
