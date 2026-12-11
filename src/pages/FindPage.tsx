import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useApp } from "../AppContext";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { CubeNet } from "../components/CubeNet";
import { EditableCubeNet } from "../components/EditableCubeNet";
import { SaveExampleDialog } from "../components/SaveExampleDialog";
import { useToast } from "../components/ToastProvider";
import { ArrowRightIcon, CloseIcon, Spinner, TrashIcon } from "../components/icons";
import { copyText } from "../lib/clipboard";
import {
  applyScramble,
  faceletStringToFacelets,
  faceletsToFaceletString,
  isSolvedFacelets,
  normalizeScramble,
  solvedFacelets,
} from "../../shared/cube";
import { formatDateTime } from "../../shared/time";
import type { Facelets, FaceName, SavedExampleDto } from "../../shared/types";
import { solverClient } from "../solver/client";

type InputMode = "draw" | "paste";
type PaletteChoice = FaceName | "erase";
type SolverState = "preparing" | "ready" | "error";
type ScrambleSource = "input" | "generated" | "saved";

interface FindResult {
  scramble: string;
  solution: string;
  solutionMoves: number;
  scrambleMoves: number;
  source: ScrambleSource;
}

const COLOR_ORDER: FaceName[] = ["U", "D", "F", "B", "R", "L"];
const COLOR_LABELS: Record<FaceName, string> = {
  U: "White",
  D: "Yellow",
  F: "Green",
  B: "Blue",
  R: "Red",
  L: "Orange",
};
const COLOR_KEYS: Record<FaceName, string> = {
  U: "white",
  D: "yellow",
  F: "green",
  B: "blue",
  R: "red",
  L: "orange",
};

function blankSchematic(): Facelets {
  const facelets = solvedFacelets();
  for (const face of COLOR_ORDER) {
    facelets[face] = facelets[face].map((color, index) => (index === 4 ? color : ""));
  }
  return facelets;
}

function countMoves(algorithm: string): number {
  return algorithm.trim() ? algorithm.trim().split(/\s+/).length : 0;
}

export function FindPage() {
  const { me } = useApp();
  const toast = useToast();

  const [facelets, setFacelets] = useState<Facelets>(() => blankSchematic());
  const [mode, setMode] = useState<InputMode>("draw");
  const [selectedColor, setSelectedColor] = useState<PaletteChoice>("F");
  const [pasteText, setPasteText] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [originalScramble, setOriginalScramble] = useState<string | null>(null);
  const [activeExampleName, setActiveExampleName] = useState<string | null>(null);
  const [result, setResult] = useState<FindResult | null>(null);
  const [solveError, setSolveError] = useState<string | null>(null);
  const [solving, setSolving] = useState(false);
  const [solverState, setSolverState] = useState<SolverState>("preparing");
  const [solverError, setSolverError] = useState<string | null>(null);
  const [examples, setExamples] = useState<SavedExampleDto[] | null>(null);
  const [examplesError, setExamplesError] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavedExampleDto | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const examplesRef = useRef<HTMLElement>(null);

  const prepareSolver = useCallback(() => {
    setSolverState("preparing");
    setSolverError(null);
    solverClient
      .warmup()
      .then(() => setSolverState("ready"))
      .catch((error) => {
        setSolverState("error");
        setSolverError(error instanceof Error ? error.message : "The solver could not start.");
      });
  }, []);

  const loadExamples = useCallback(async () => {
    setExamplesError(null);
    try {
      const response = await api.examples();
      setExamples(response.examples);
    } catch (error) {
      setExamplesError(error instanceof Error ? error.message : "Could not load saved examples.");
    }
  }, []);

  useEffect(() => {
    prepareSolver();
  }, [prepareSolver]);

  useEffect(() => {
    void loadExamples();
  }, [loadExamples]);

  const colorCounts = useMemo(() => {
    const counts: Record<FaceName, number> = { U: 0, D: 0, F: 0, B: 0, R: 0, L: 0 };
    for (const face of COLOR_ORDER) {
      for (const color of facelets[face]) {
        if (color in counts) counts[color as FaceName] += 1;
      }
    }
    return counts;
  }, [facelets]);

  const filledCount = useMemo(() => {
    let count = 0;
    for (const face of COLOR_ORDER) {
      for (let index = 0; index < 9; index += 1) {
        if (index !== 4 && facelets[face][index]) count += 1;
      }
    }
    return count;
  }, [facelets]);

  const resetDerivedState = () => {
    setOriginalScramble(null);
    setActiveExampleName(null);
    setResult(null);
    setSolveError(null);
  };

  const handlePaint = (face: FaceName, index: number) => {
    if (solving) return;
    setFacelets((current) => {
      const next = { ...current, [face]: current[face].slice() };
      next[face][index] = selectedColor === "erase" ? "" : selectedColor;
      return next;
    });
    resetDerivedState();
  };

  const handleClear = () => {
    setFacelets(blankSchematic());
    resetDerivedState();
    setPasteError(null);
  };

  const handleSolved = () => {
    setFacelets(solvedFacelets());
    resetDerivedState();
    setPasteError(null);
  };

  const handlePaste = (event: FormEvent) => {
    event.preventDefault();
    if (solving) return;
    const normalized = normalizeScramble(pasteText);
    if (normalized === null) {
      setPasteError("Use face turns like R, U', F2. Rotations and slice moves are not supported.");
      return;
    }
    if (!normalized) {
      setPasteError("Enter a scramble first.");
      return;
    }
    setPasteError(null);
    setPasteText(normalized);
    setFacelets(applyScramble(normalized));
    setOriginalScramble(normalized);
    setActiveExampleName(null);
    setResult(null);
    setSolveError(null);
  };

  const handleMode = (next: InputMode) => {
    setMode(next);
    setPasteError(null);
  };

  const handleSolve = async () => {
    if (solving) return;
    if (filledCount !== 48) {
      setSolveError("Paint all 48 stickers first. The six centres are already set.");
      return;
    }

    for (const color of COLOR_ORDER) {
      if (colorCounts[color] !== 9) {
        setSolveError(
          `${COLOR_LABELS[color]} appears ${colorCounts[color]} times; each colour needs 9 stickers including its centre.`,
        );
        return;
      }
    }

    if (isSolvedFacelets(facelets)) {
      setSolveError("This cube is already solved. Change at least one sticker.");
      return;
    }

    setSolving(true);
    setSolveError(null);
    setResult(null);

    try {
      if (solverState !== "ready") {
        await solverClient.warmup();
        setSolverState("ready");
      }
      const faceletString = faceletsToFaceletString(facelets);
      const solved = await solverClient.solve(faceletString);
      if (solved.alreadySolved) {
        setSolveError("This cube is already solved. Change at least one sticker.");
        return;
      }

      const source: ScrambleSource = activeExampleName
        ? "saved"
        : originalScramble
          ? "input"
          : "generated";
      const scramble = originalScramble ?? solved.scramble;
      setResult({
        scramble,
        solution: solved.solution,
        solutionMoves: solved.solutionMoves,
        scrambleMoves: source === "generated" ? solved.scrambleMoves : countMoves(scramble),
        source,
      });
    } catch (error) {
      setSolveError(error instanceof Error ? error.message : "The solver failed.");
      if (error instanceof Error && /took too long|support Web Workers|crashed/i.test(error.message)) {
        setSolverState("error");
        setSolverError(error.message);
      }
    } finally {
      setSolving(false);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    const copied = await copyText(text);
    toast.show(copied ? `${label} copied.` : "Could not copy to the clipboard.", copied ? "success" : "error");
  };

  const handleLoadExample = (example: SavedExampleDto) => {
    if (solving) return;
    const exampleFacelets = faceletStringToFacelets(faceletsToFaceletString(example.facelets));
    setFacelets(exampleFacelets);
    setOriginalScramble(example.scramble);
    setPasteText(example.scramble);
    setActiveExampleName(example.name);
    setResult({
      scramble: example.scramble,
      solution: example.solution,
      solutionMoves: countMoves(example.solution),
      scrambleMoves: countMoves(example.scramble),
      source: "saved",
    });
    setSolveError(null);
    setPasteError(null);
    setMode("draw");
    toast.show(`Loaded “${example.name}”.`, "success");
  };

  const handleSave = async (name: string) => {
    if (!result) return;
    setSaveBusy(true);
    setSaveError(null);
    try {
      const response = await api.saveExample({
        name: name.trim(),
        scramble: result.scramble,
        solution: result.solution,
        facelets: faceletsToFaceletString(facelets),
      });
      setExamples((current) => [response.example, ...(current ?? [])]);
      setSaveOpen(false);
      toast.show("Example saved.", "success");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save the example.");
    } finally {
      setSaveBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await api.deleteExample(deleteTarget.id);
      setExamples((current) => (current ?? []).filter((example) => example.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.show("Example deleted.", "success");
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Could not delete the example.", "error");
    } finally {
      setDeleteBusy(false);
    }
  };

  const scrambleBadge =
    result?.source === "generated"
      ? "state-equivalent"
      : result?.source === "saved"
        ? "saved"
        : "your input";

  return (
    <div className="page-shell find-page" data-page="find">
      <div className="page-topline">
        <div>
          <div className="eyebrow eyebrow--accent">Find</div>
          <h1>Find a scramble</h1>
          <p className="page-lead">
            Paint the six sides of the cube, or paste a scramble, then get a near-optimal solution
            and a scramble that recreates the exact state.
          </p>
        </div>
        <div className="page-top-actions">
          <button
            type="button"
            className="btn btn--outline"
            onClick={() => examplesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            Saved examples
            <span className="button-count">{examples?.length ?? 0}</span>
          </button>
          <Link to="/" className="btn btn--green">
            Back to timer
            <ArrowRightIcon />
          </Link>
        </div>
      </div>

      <div className="find-layout">
        <section className="panel find-editor">
          <div className="find-card-head">
            <div>
              <div className="eyebrow">Schematic</div>
              <h2>Draw what you see</h2>
            </div>
            <div className="schematic-progress">
              {filledCount}<span>/48</span>
            </div>
          </div>

          <div className="mode-tabs" role="tablist" aria-label="Schematic input mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "draw"}
              className={mode === "draw" ? "is-active" : ""}
              onClick={() => handleMode("draw")}
            >
              Draw state
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "paste"}
              className={mode === "paste" ? "is-active" : ""}
              onClick={() => handleMode("paste")}
            >
              Paste scramble
            </button>
          </div>

          {mode === "paste" ? (
            <form className="paste-form" onSubmit={handlePaste}>
              <label htmlFor="scramble-input">Scramble algorithm</label>
              <div className="paste-row">
                <input
                  id="scramble-input"
                  value={pasteText}
                  onChange={(event) => {
                    setPasteText(event.target.value);
                    setPasteError(null);
                  }}
                  placeholder="R U R' U' F2 D ..."
                  spellCheck={false}
                  autoComplete="off"
                  maxLength={240}
                  disabled={solving}
                />
                <button type="submit" className="btn btn--outline" disabled={solving}>
                  Load
                </button>
              </div>
              <p className="field-hint">
                Face turns only: U, D, L, R, F, B, with <code>'</code> or <code>2</code>. Loading a
                scramble fills the schematic and keeps the original sequence.
              </p>
              {pasteError ? <p className="form-error">{pasteError}</p> : null}
            </form>
          ) : null}

          <div className="schematic-area">
            <div className="schematic-main">
              <div className="schematic-stage">
                <EditableCubeNet facelets={facelets} onPaint={handlePaint} disabled={solving} />
              </div>
              <div className="schematic-footer">
                <span>
                  <span className="orientation-dot orientation-dot--green" /> green front
                  <span className="orientation-dot orientation-dot--white" /> white top
                </span>
                <span className="schematic-hint">Tap or drag to paint</span>
              </div>
            </div>

            <aside className="palette-panel">
              <div className="palette-heading">
                <div className="eyebrow">Colours</div>
                <span>{selectedColor === "erase" ? "Eraser" : COLOR_LABELS[selectedColor]}</span>
              </div>
              <div className="palette">
                {COLOR_ORDER.map((color) => (
                  <button
                    type="button"
                    key={color}
                    className={`palette-button${selectedColor === color ? " is-active" : ""}`}
                    aria-pressed={selectedColor === color}
                    onClick={() => setSelectedColor(color)}
                  >
                    <span className={`color-dot color-dot--${COLOR_KEYS[color]}`} />
                    <span className="palette-label">{COLOR_LABELS[color]}</span>
                    <span className={`palette-count${colorCounts[color] > 9 ? " is-over" : ""}`}>
                      {colorCounts[color]}/9
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  className={`palette-button palette-button--erase${selectedColor === "erase" ? " is-active" : ""}`}
                  aria-pressed={selectedColor === "erase"}
                  onClick={() => setSelectedColor("erase")}
                >
                  <span className="erase-mark">
                    <CloseIcon />
                  </span>
                  <span className="palette-label">Erase</span>
                </button>
              </div>
            </aside>
          </div>

          <div className="editor-actions">
            <div className="subtle-actions">
              <button type="button" className="text-button text-button--muted" onClick={handleClear} disabled={solving}>
                Clear
              </button>
              <button type="button" className="text-button text-button--muted" onClick={handleSolved} disabled={solving}>
                Solved
              </button>
            </div>
            <button
              type="button"
              className="btn btn--accent solve-button"
              onClick={() => void handleSolve()}
              disabled={solving}
            >
              {solving ? <Spinner small /> : null}
              {solving ? "Solving…" : "Find scramble"}
            </button>
          </div>
        </section>

        <aside className="find-side">
          <section className="panel solver-panel">
            <div className="solver-status">
              {solverState === "preparing" ? (
                <>
                  <Spinner small />
                  <span>Preparing solver…</span>
                </>
              ) : solverState === "ready" ? (
                <>
                  <span className="status-dot status-dot--ready" />
                  <span>Solver ready</span>
                </>
              ) : (
                <>
                  <span className="status-dot status-dot--error" />
                  <span>Solver unavailable</span>
                  <button type="button" className="text-button" onClick={prepareSolver}>
                    Retry
                  </button>
                </>
              )}
            </div>
            {solverError ? <p className="solver-error">{solverError}</p> : null}

            {solving ? (
              <div className="result-loading">
                <Spinner />
                <span>{solverState === "ready" ? "Searching for a short solution…" : "Preparing the solver…"}</span>
              </div>
            ) : solveError ? (
              <div className="result-error">
                <div className="eyebrow">Check the schematic</div>
                <p>{solveError}</p>
              </div>
            ) : result ? (
              <div className="result-content">
                <div className="result-header">
                  <div className="eyebrow">Results</div>
                  <span className="result-note">
                    {result.source === "generated"
                      ? "Inverse of the solution"
                      : result.source === "saved"
                        ? `Loaded from “${activeExampleName}”`
                        : "Original input sequence"}
                  </span>
                </div>

                <div className="algorithm-block algorithm-block--scramble">
                  <div className="algorithm-label">
                    <span>Scramble</span>
                    <span className="algorithm-badge">{scrambleBadge}</span>
                    <span className="algorithm-count">{result.scrambleMoves} moves</span>
                  </div>
                  <code>{result.scramble}</code>
                  <button
                    type="button"
                    className="copy-button"
                    onClick={() => void handleCopy(result.scramble, "Scramble")}
                  >
                    Copy
                  </button>
                </div>

                <div className="algorithm-block">
                  <div className="algorithm-label">
                    <span>Near-optimal solution</span>
                    <span className="algorithm-count">{result.solutionMoves} moves</span>
                  </div>
                  <code>{result.solution}</code>
                  <button
                    type="button"
                    className="copy-button"
                    onClick={() => void handleCopy(result.solution, "Solution")}
                  >
                    Copy
                  </button>
                </div>

                <div className="result-actions">
                  <button
                    type="button"
                    className="btn btn--accent"
                    onClick={() => {
                      setSaveError(null);
                      setSaveOpen(true);
                    }}
                  >
                    Save example
                  </button>
                </div>
              </div>
            ) : (
              <div className="result-empty">
                <div className="result-empty-mark">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <h2>Your solve appears here</h2>
                <p>Paint the state or paste a scramble. Then press Find scramble.</p>
              </div>
            )}
          </section>

          <section className="panel find-notes">
            <div className="eyebrow">How it works</div>
            <ul className="fact-list">
              <li>The solver finds one near-optimal sequence, usually 18–22 moves.</li>
              <li>A cube state has many possible scrambles. A generated scramble is the inverse of the solution, not necessarily the sequence you originally used.</li>
              <li>Paste mode keeps the exact original scramble when you have it.</li>
              <li>Centres are locked so the green-front, white-top orientation stays consistent.</li>
            </ul>
          </section>
        </aside>
      </div>

      <section ref={examplesRef} className="examples-section" aria-label="Saved examples">
        <div className="examples-heading">
          <div>
            <div className="eyebrow">Library</div>
            <h2>Saved examples</h2>
          </div>
          <span className="examples-count">{examples?.length ?? 0}</span>
        </div>
        {me?.kind === "guest" ? (
          <p className="examples-guest-note">
            You are a guest. Saved examples disappear after four hours of inactivity unless you
            <Link to="/register"> create an account</Link>.
          </p>
        ) : null}

        {examplesError ? (
          <div className="page-error page-error--compact">
            <p>{examplesError}</p>
            <button type="button" className="btn btn--outline" onClick={() => void loadExamples()}>
              Try again
            </button>
          </div>
        ) : examples === null ? (
          <div className="page-loading page-loading--compact">
            <Spinner small />
            <span>Loading examples…</span>
          </div>
        ) : examples.length === 0 ? (
          <div className="examples-empty">
            <p>No saved examples yet. Solve a schematic and save it for later.</p>
          </div>
        ) : (
          <div className="examples-grid">
            {examples.map((example) => (
              <article className="example-card" key={example.id}>
                <div className="example-net">
                  <CubeNet facelets={example.facelets} showCaption={false} />
                </div>
                <div className="example-body">
                  <div className="example-top">
                    <div>
                      <h3>{example.name}</h3>
                      <p>{formatDateTime(example.createdAt)}</p>
                    </div>
                    <button
                      type="button"
                      className="example-delete"
                      onClick={() => setDeleteTarget(example)}
                      aria-label={`Delete ${example.name}`}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                  <code className="example-scramble" title={example.scramble}>
                    {example.scramble}
                  </code>
                  <div className="example-actions">
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => handleLoadExample(example)}
                      disabled={solving}
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      className="text-button text-button--muted"
                      onClick={() => void handleCopy(example.scramble, "Scramble")}
                    >
                      Copy scramble
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <SaveExampleDialog
        open={saveOpen}
        defaultName=""
        busy={saveBusy}
        error={saveError}
        onSave={(name) => void handleSave(name)}
        onCancel={() => {
          if (!saveBusy) setSaveOpen(false);
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this example?"
        confirmLabel="Delete"
        danger
        busy={deleteBusy}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!deleteBusy) setDeleteTarget(null);
        }}
      >
        <p>
          <strong>{deleteTarget?.name}</strong> will be removed from your saved examples.
        </p>
        <p className="modal-hint">This cannot be undone.</p>
      </ConfirmDialog>
    </div>
  );
}
