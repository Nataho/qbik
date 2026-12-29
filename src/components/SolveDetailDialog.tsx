import { useEffect, useRef, useState } from "react";
import { CATEGORY_LABELS, PUZZLE_LABELS } from "../../shared/events";
import { formatDateTime, formatSolve } from "../../shared/time";
import type { Penalty, SolveDto } from "../../shared/types";
import type { SolveHighlight } from "../../shared/highlights";

interface SolveDetailDialogProps {
  open: boolean;
  solve: SolveDto | null;
  highlight?: SolveHighlight;
  index: number | null;
  onClose(): void;
  onPenalty(penalty: Penalty): void;
  onDelete(id: string): Promise<boolean>;
}

export function SolveDetailDialog({
  open,
  solve,
  highlight,
  index,
  onClose,
  onPenalty,
  onDelete,
}: SolveDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) {
      dialog.close();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
  }, [open]);

  useEffect(() => {
    if (open) setConfirmDelete(false);
  }, [open, solve?.id]);

  if (!solve) return null;
  const isPlus2 = solve.penalty === "plus2";
  const isDnf = solve.penalty === "dnf";

  const deleteSolve = async () => {
    if (!confirmDelete || busy) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    try {
      if (await onDelete(solve.id)) onClose();
      else setConfirmDelete(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal solve-detail-modal"
      aria-label={`Solve ${index ?? ""} details`}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && !busy) onClose();
      }}
    >
      <div className="modal-card solve-detail-card">
        <div className="solve-detail-head">
          <div>
            <div className="eyebrow">Solve {index ?? "—"}</div>
            <h2
              className={`solve-detail-time solve-time--${solve.penalty}${
                highlight === "pb"
                  ? " solve-time--pb"
                  : highlight === "session-best"
                    ? " solve-time--session-best"
                    : ""
              }`}
            >
              {formatSolve(solve)}
            </h2>
          </div>
          <button type="button" className="text-button text-button--muted" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="solve-detail-meta">
          <span>{formatDateTime(solve.createdAt)}</span>
          <span>{CATEGORY_LABELS[solve.category]}</span>
          <span>{PUZZLE_LABELS[solve.puzzle]}</span>
        </div>

        <section className="solve-detail-scramble">
          <div className="eyebrow">Scramble</div>
          <p>{solve.scramble}</p>
        </section>

        <div className="solve-detail-actions">
          <button
            type="button"
            className={`solve-penalty solve-penalty--plus2${isPlus2 ? " is-active" : ""}`}
            aria-pressed={isPlus2}
            disabled={busy}
            onClick={() => {
              setConfirmDelete(false);
              onPenalty(isPlus2 ? "none" : "plus2");
            }}
          >
            +2
          </button>
          <button
            type="button"
            className={`solve-penalty solve-penalty--dnf${isDnf ? " is-active" : ""}`}
            aria-pressed={isDnf}
            disabled={busy}
            onClick={() => {
              setConfirmDelete(false);
              onPenalty(isDnf ? "none" : "dnf");
            }}
          >
            DNF
          </button>
          <button
            type="button"
            className={`text-button solve-delete-action${confirmDelete ? " is-confirming" : ""}`}
            disabled={busy}
            onClick={() => void deleteSolve()}
          >
            {busy ? "Deleting…" : confirmDelete ? "Confirm delete" : "Delete solve"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
