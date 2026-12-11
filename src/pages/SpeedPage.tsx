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
import type { Penalty, ScrambleDto } from "../../shared/types";

export function SpeedPage() {
  const {
    currentSession,
    solves,
    stats,
    addSolve,
    updateSolve,
    removeSolve,
    applySessionReset,
  } = useApp();
  const toast = useToast();

  const [scramble, setScramble] = useState<ScrambleDto | null>(null);
  const [scrambleLoading, setScrambleLoading] = useState(true);
  const [scrambleError, setScrambleError] = useState<string | null>(null);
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
      const next = await api.scramble();
      if (requestId === scrambleRequest.current) setScramble(next);
    } catch (error) {
      if (requestId === scrambleRequest.current) {
        setScrambleError(error instanceof Error ? error.message : "Could not generate a scramble.");
      }
    } finally {
      if (requestId === scrambleRequest.current) setScrambleLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadScramble();
  }, [loadScramble]);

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
    (rawMs: number, scrambleText: string) => {
      void loadScramble();
      setSaving(true);
      void api
        .createSolve({ scramble: scrambleText, rawMs })
        .then(({ solve }) => {
          addSolve(solve);
          setSelectedId(solve.id);
        })
        .catch((error) => {
          toast.show(
            error instanceof Error ? error.message : "Could not save that solve.",
            "error",
          );
        })
        .finally(() => setSaving(false));
    },
    [addSolve, loadScramble, toast],
  );

  const handlePenalty = useCallback(
    (penalty: Penalty) => {
      if (!selected) return;
      const nextPenalty: Penalty = selected.penalty === penalty ? "none" : penalty;
      void api
        .updatePenalty(selected.id, nextPenalty)
        .then(({ solve }) => updateSolve(solve))
        .catch((error) => {
          toast.show(error instanceof Error ? error.message : "Could not update that solve.", "error");
        });
    },
    [selected, toast, updateSolve],
  );

  const handleDelete = useCallback(
    (id: string) => {
      void api
        .deleteSolve(id)
        .then(() => removeSolve(id))
        .catch((error) => {
          toast.show(error instanceof Error ? error.message : "Could not delete that solve.", "error");
        });
    },
    [removeSolve, toast],
  );

  const confirmReset = useCallback(() => {
    setResetBusy(true);
    void api
      .resetSession()
      .then(({ currentSession: nextSession, solves: nextSolves }) => {
        applySessionReset(nextSession, nextSolves);
        setSelectedId(null);
        setResetOpen(false);
        toast.show(`${nextSession.name} started. The previous session is in History.`, "success");
      })
      .catch((error) => {
        toast.show(error instanceof Error ? error.message : "Could not start a new session.", "error");
      })
      .finally(() => setResetBusy(false));
  }, [applySessionReset, toast]);

  const solveCount = solves.length;
  const previousSessionName = currentSession?.name ?? "This session";

  return (
    <div className="speed-page" data-page="speed">
      <div className="speed-main">
        <Timer
          key={currentSession?.id ?? "session"}
          scramble={scramble?.scramble ?? null}
          disabled={!scramble || scrambleLoading || Boolean(scrambleError) || resetOpen}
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
          <StatsPanel stats={stats} solveCount={solveCount} />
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
