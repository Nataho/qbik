import { useEffect, useRef, useState } from "react";
import { CATEGORY_LABELS, PUZZLES, PUZZLE_LABELS, SOLVE_CATEGORIES } from "../../shared/events";
import type { Puzzle, SolveCategory } from "../../shared/types";
import { CategoryIcon, Cube3D } from "./SessionVisuals";

type View = "summary" | "category" | "cube";

interface SessionSetupDialogProps {
  open: boolean;
  busy?: boolean;
  initialCategory: SolveCategory;
  initialPuzzle: Puzzle;
  currentSessionName?: string;
  currentSolveCount?: number;
  onConfirm(category: SolveCategory, puzzle: Puzzle): void;
  onCancel(): void;
}

export function SessionSetupDialog({
  open,
  busy = false,
  initialCategory,
  initialPuzzle,
  currentSessionName,
  currentSolveCount = 0,
  onConfirm,
  onCancel,
}: SessionSetupDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>("summary");
  const [category, setCategory] = useState<SolveCategory>(initialCategory);
  const [puzzle, setPuzzle] = useState<Puzzle>(initialPuzzle);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) {
      dialog.close();
      // Do not leave focus on the button that opened the dialog; Space belongs to the timer.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setCategory(initialCategory);
    setPuzzle(initialPuzzle);
    setView("summary");
  }, [open, initialCategory, initialPuzzle]);

  const heading =
    view === "summary"
      ? "Set up this session"
      : view === "category"
        ? "Choose a category"
        : "Choose a cube";
  const eyebrow = view === "summary" ? "New session" : view === "category" ? "Category" : "Cube";

  return (
    <dialog
      ref={dialogRef}
      className="modal session-setup-modal"
      aria-label="Session setup"
      onCancel={(event) => {
        event.preventDefault();
        if (busy) return;
        if (view !== "summary") setView("summary");
        else onCancel();
      }}
      onClick={(event) => {
        if (event.target !== dialogRef.current || busy) return;
        if (view !== "summary") setView("summary");
        else onCancel();
      }}
    >
      <div className="modal-card session-setup-card">
        <div className="modal-top session-setup-top">
          <div>
            <div className="eyebrow">{eyebrow}</div>
            <h2>{heading}</h2>
          </div>
          {view !== "summary" ? (
            <button type="button" className="text-button" onClick={() => setView("summary")}>
              Back
            </button>
          ) : null}
        </div>

        <div className="modal-body">
          {view === "summary" ? (
            <>
              <p className="session-setup-lead">
                Choose the category and cube for this session. They stay fixed until you switch
                sessions.
              </p>
              <div className="session-setup-tiles">
                <button
                  type="button"
                  className="session-setup-tile"
                  onClick={() => setView("category")}
                >
                  <span className="session-setup-tile-label">Category</span>
                  <span className="session-setup-tile-value">
                    <CategoryIcon category={category} size={38} />
                    <strong>{CATEGORY_LABELS[category]}</strong>
                  </span>
                  <span className="session-setup-tile-edit">Change</span>
                </button>
                <button
                  type="button"
                  className="session-setup-tile"
                  onClick={() => setView("cube")}
                >
                  <span className="session-setup-tile-label">Cube</span>
                  <span className="session-setup-tile-value">
                    <Cube3D puzzle={puzzle} size="md" />
                    <strong>{PUZZLE_LABELS[puzzle]}</strong>
                  </span>
                  <span className="session-setup-tile-edit">Change</span>
                </button>
              </div>
              {currentSessionName ? (
                <p className="modal-hint session-setup-note">
                  {currentSolveCount > 0
                    ? `${currentSessionName} will pause with its ${currentSolveCount} ${
                        currentSolveCount === 1 ? "solve" : "solves"
                      }. You can continue it later.`
                    : `${currentSessionName} is empty, so its setup will be replaced.`}
                </p>
              ) : null}
            </>
          ) : view === "category" ? (
            <div className="session-picker session-picker--categories">
              {SOLVE_CATEGORIES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`session-picker-option${option === category ? " is-selected" : ""}`}
                  aria-pressed={option === category}
                  onClick={() => {
                    setCategory(option);
                    setView("summary");
                  }}
                >
                  <CategoryIcon category={option} size={30} />
                  <strong>{CATEGORY_LABELS[option]}</strong>
                </button>
              ))}
            </div>
          ) : (
            <div className="session-picker session-picker--cubes">
              {PUZZLES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`session-picker-option session-picker-option--cube${
                    option === puzzle ? " is-selected" : ""
                  }`}
                  aria-pressed={option === puzzle}
                  onClick={() => {
                    setPuzzle(option);
                    setView("summary");
                  }}
                >
                  <Cube3D puzzle={option} size="md" />
                  <strong>{PUZZLE_LABELS[option]}</strong>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="modal-actions">
          {view === "summary" ? (
            <>
              <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={busy}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--accent"
                onClick={() => onConfirm(category, puzzle)}
                disabled={busy}
              >
                {busy ? "Starting…" : "Start session"}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--ghost" onClick={() => setView("summary")}>
              Back
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
