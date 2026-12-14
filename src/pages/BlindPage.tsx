import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useApp } from "../AppContext";
import { BldNet } from "../components/BldNet";
import { BldSchemeEditor } from "../components/BldSchemeEditor";
import { Timer } from "../components/Timer";
import { useToast } from "../components/ToastProvider";
import { ArrowRightIcon, Spinner } from "../components/icons";
import { copyText } from "../lib/clipboard";
import {
  bldFaceletLabels,
  bldFacelets,
  DEFAULT_BLD_LABELS,
  DEFAULT_BLD_SETTINGS,
  faceletKey,
  validateBldSettings,
  type BldEdgeRead,
  type BldEvaluation,
  type BldMode,
  type BldPieceType,
  type BldSettings,
  type BldSideResult,
} from "../../shared/bld";
import { solvedFacelets } from "../../shared/cube";
import type { FaceName, Facelets, SavedExampleDto } from "../../shared/types";

const FACE_ORDER: FaceName[] = ["U", "D", "F", "B", "R", "L"];
const COLOR_NAMES: Record<FaceName, string> = {
  U: "White",
  D: "Yellow",
  F: "Green",
  B: "Blue",
  R: "Red",
  L: "Orange",
};
const OPPOSITE: Record<FaceName, FaceName> = {
  U: "D",
  D: "U",
  F: "B",
  B: "F",
  R: "L",
  L: "R",
};
const MODES: { value: BldMode; label: string }[] = [
  { value: "full", label: "Full solve" },
  { value: "edges", label: "Edges" },
  { value: "corners", label: "Corners" },
];

function sanitizeMemo(value: string): string {
  return value.toUpperCase().replace(/[^A-Z\s]/g, "");
}

function ensurePartner(face: FaceName, partner: FaceName): FaceName {
  if (partner !== face && OPPOSITE[face] !== partner) return partner;
  return FACE_ORDER.find((candidate) => candidate !== face && OPPOSITE[face] !== candidate)!;
}

function modeLabel(mode: BldMode): string {
  return mode === "full" ? "Full solve" : mode === "edges" ? "Edges only" : "Corners only";
}

function modeTarget(mode: BldMode): string {
  return mode === "full" ? "cube" : mode === "edges" ? "edges" : "corners";
}

interface SideFeedbackProps {
  side: BldPieceType;
  result: BldSideResult;
  mode: BldMode;
}

function SideFeedback({ side, result, mode }: SideFeedbackProps) {
  const active =
    mode === "full" ||
    (mode === "edges" && side === "edge") ||
    (mode === "corners" && side === "corner");
  if (!active) return null;

  const title = side === "edge" ? "Edges" : "Corners";
  const badIndex = result.invalidIndex ?? result.mismatchIndex ?? result.letters.length;
  const nextTarget = result.continuation[0] ?? null;
  const note =
    result.errorKind === "invalid"
      ? `Target ${badIndex + 1} is not a legal ${side} target.${nextTarget ? ` Next target: ${nextTarget}.` : ""}`
      : result.errorKind === "extra"
        ? "This set is already solved; the extra targets are unnecessary."
        : result.errorKind === "incomplete"
          ? `The memo stops here.${nextTarget ? ` Next target: ${nextTarget}.` : ""}`
          : result.errorKind === "break"
            ? `The buffer cycle is complete. Break into an unsolved piece.${nextTarget ? ` One valid continuation starts with ${nextTarget}.` : ""}`
            : `The first difference is at target ${badIndex + 1}.${nextTarget ? ` Next target: ${nextTarget}.` : ""}`;

  return (
    <div className={`bld-side${result.pass ? " is-pass" : " is-fail"}`}>
      <div className="bld-side-head">
        <div className="bld-side-title">
          <span className={`bld-side-dot bld-side-dot--${side}`} />
          <h3>{title}</h3>
        </div>
        <span className={`bld-side-badge${result.pass ? " is-good" : " is-bad"}`}>
          {result.pass ? "Solved" : "Not solved"}
        </span>
      </div>

      <div className="bld-letter-strip" aria-label={`${title} targets you entered`}>
        {result.letters.length === 0 ? (
          <span className="bld-letter-empty">No targets</span>
        ) : (
          result.letters.map((letter, index) => {
            const bad = !result.pass && index >= badIndex;
            return (
              <span
                key={`${letter}-${index}`}
                className={`bld-letter${bad ? " is-bad" : " is-good"}${
                  !result.pass && index === badIndex ? " is-first" : ""
                }`}
              >
                {letter}
              </span>
            );
          })
        )}
      </div>

      {result.pass ? (
        <p className="bld-side-note">
          {result.reference.length === 0
            ? "This set was already solved."
            : `That sequence solves the ${title.toLowerCase()}.`}
        </p>
      ) : (
        <>
          <div className="bld-reference">
            <div className="bld-reference-head">
              <span>Expected continuation</span>
              <span>{result.continuation.length} targets</span>
            </div>
            <div className="bld-letter-strip bld-letter-strip--reference">
              {result.continuation.length === 0 ? (
                <span className="bld-letter-empty">Already solved</span>
              ) : (
                result.continuation.map((letter, index) => (
                  <span
                    key={`next-${letter}-${index}`}
                    className={`bld-letter is-expected${index === 0 ? " is-next" : ""}`}
                  >
                    {letter}
                  </span>
                ))
              )}
            </div>
          </div>
          <p className="bld-side-note bld-side-note--error">{note}</p>
        </>
      )}
    </div>
  );
}

interface ParityFeedbackProps {
  evaluation: BldEvaluation;
  settings: BldSettings;
}

function ParityFeedback({ evaluation, settings }: ParityFeedbackProps) {
  if (evaluation.mode !== "full") return null;
  if (!settings.parityEnabled) {
    return (
      <div className="bld-parity-row is-muted">
        <span className="bld-parity-label">Parity</span>
        <span>Handled automatically for this account. Nothing to press.</span>
      </div>
    );
  }

  const { pass, expected, pressed } = evaluation.parity;
  return (
    <div className={`bld-parity-row${pass ? " is-good" : " is-bad"}`}>
      <span className="bld-parity-label">Parity</span>
      <span>
        {pass
          ? expected
            ? "Pressed at the right time. Correct."
            : "Not needed and not pressed. Correct."
          : expected
            ? pressed
              ? "Pressed, but the rest of the solve is not finished."
              : "This scramble needs parity. Press the Parity button."
            : "This scramble does not need parity. Leave the Parity button off."}
      </span>
    </div>
  );
}

interface ResultPanelProps {
  evaluation: BldEvaluation;
  settings: BldSettings;
}

function ResultPanel({ evaluation, settings }: ResultPanelProps) {
  const sidesSolved =
    evaluation.mode === "edges"
      ? evaluation.edge.pass
      : evaluation.mode === "corners"
        ? evaluation.corner.pass
        : evaluation.edge.pass && evaluation.corner.pass;
  const parityOnly = !evaluation.pass && evaluation.mode === "full" && sidesSolved;
  const title = evaluation.pass
    ? evaluation.mode === "full"
      ? "Edges and corners solved."
      : evaluation.mode === "edges"
        ? "Edges solved."
        : "Corners solved."
    : parityOnly
      ? "Parity is the last step."
      : "Not solved yet.";

  return (
    <div className={`bld-result${evaluation.pass ? " is-pass" : " is-fail"}`} aria-live="polite">
      <div className="bld-result-head">
        <div>
          <div className="eyebrow">{evaluation.pass ? "Pass" : "Review"}</div>
          <h2>{title}</h2>
        </div>
        <span className="bld-result-mode">{modeLabel(evaluation.mode)}</span>
      </div>

      <div className="bld-result-body">
        <SideFeedback side="edge" result={evaluation.edge} mode={evaluation.mode} />
        <SideFeedback side="corner" result={evaluation.corner} mode={evaluation.mode} />
      </div>

      <ParityFeedback evaluation={evaluation} settings={settings} />

      {evaluation.pass ? (
        <p className="bld-result-note">
          Nothing was recorded. Change the scramble or memo to keep practising.
        </p>
      ) : evaluation.edge.errorKind || evaluation.corner.errorKind ? (
        <p className="bld-result-note">
          Red marks the first target that breaks this memo. Amber, when shown, gives the next
          targets from your valid prefix. Any other order that actually solves the{" "}
          {modeTarget(evaluation.mode)} also passes.
        </p>
      ) : (
        <p className="bld-result-note">
          The edge and corner memos are complete. Check the parity step above.
        </p>
      )}
    </div>
  );
}

export function BlindPage() {
  const { me } = useApp();
  const toast = useToast();

  const [settings, setSettings] = useState<BldSettings>({ ...DEFAULT_BLD_SETTINGS });
  const [savedSettings, setSavedSettings] = useState<BldSettings>({ ...DEFAULT_BLD_SETTINGS });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [schemeTab, setSchemeTab] = useState<BldPieceType>("edge");

  const [scramble, setScramble] = useState("");
  const [scrambleLoading, setScrambleLoading] = useState(false);
  const [scrambleError, setScrambleError] = useState<string | null>(null);
  const [examples, setExamples] = useState<SavedExampleDto[] | null>(null);
  const [examplesError, setExamplesError] = useState<string | null>(null);
  const [exampleId, setExampleId] = useState("");

  const [mode, setMode] = useState<BldMode>("full");
  const [edgeInput, setEdgeInput] = useState("");
  const [cornerInput, setCornerInput] = useState("");
  const [parityPressed, setParityPressed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<BldEvaluation | null>(null);
  const [hideTimer, setHideTimer] = useState(false);

  const startedRef = useRef(false);

  const validation = useMemo(() => validateBldSettings(settings), [settings]);
  const settingsValid = validation === null;
  const dirty = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings],
  );

  const facelets: Facelets = useMemo(() => {
    if (!scramble) return solvedFacelets();
    try {
      return bldFacelets(scramble, settings);
    } catch {
      return solvedFacelets();
    }
  }, [scramble, settings]);

  const labels = useMemo(() => bldFaceletLabels(settings), [settings]);
  const edgeReadPosition =
    settings.edgeRead === "top"
      ? { face: "U" as FaceName, row: 1, col: 2 }
      : { face: "R" as FaceName, row: 0, col: 1 };
  const edgeReadInfo = labels.get(faceletKey(edgeReadPosition));
  const selectedExample = examples?.find((example) => example.id === exampleId) ?? null;

  const clearResult = useCallback(() => {
    setEvaluation(null);
    setCheckError(null);
  }, []);

  const loadSettings = useCallback(async () => {
    setSettingsError(null);
    try {
      const response = await api.bldSettings();
      const loaded = validateBldSettings(response.settings)
        ? { ...DEFAULT_BLD_SETTINGS }
        : response.settings;
      setSettings(loaded);
      setSavedSettings(loaded);
      setSettingsLoaded(true);
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "Could not load blindfold settings.");
    }
  }, []);

  const loadTimerSettings = useCallback(async () => {
    try {
      const response = await api.timerSettings();
      setHideTimer(response.settings.hideTimer);
    } catch {
      // The practice timer still works with the default visible digits.
    }
  }, []);

  const loadExamples = useCallback(async () => {
    setExamplesError(null);
    try {
      const response = await api.examples();
      setExamples(response.examples);
    } catch (error) {
      setExamplesError(error instanceof Error ? error.message : "Could not load saved scrambles.");
    }
  }, []);

  const loadNewScramble = useCallback(async () => {
    setScrambleLoading(true);
    setScrambleError(null);
    try {
      const response = await api.scramble();
      setScramble(response.scramble);
      setExampleId("");
      setParityPressed(false);
      setEdgeInput("");
      setCornerInput("");
      clearResult();
    } catch (error) {
      setScrambleError(error instanceof Error ? error.message : "Could not load a scramble.");
    } finally {
      setScrambleLoading(false);
    }
  }, [clearResult]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void loadSettings();
    void loadExamples();
    void loadTimerSettings();
    void loadNewScramble();
  }, [loadExamples, loadNewScramble, loadSettings, loadTimerSettings]);

  const handleExampleChange = (id: string) => {
    if (!id) return;
    const example = examples?.find((candidate) => candidate.id === id);
    if (!example) return;
    setExampleId(id);
    setScramble(example.scramble);
    setParityPressed(false);
    setEdgeInput("");
    setCornerInput("");
    clearResult();
  };

  const handleMode = (next: BldMode) => {
    setMode(next);
    if (next !== "full") setParityPressed(false);
    clearResult();
  };

  const handleFront = (front: FaceName) => {
    setSettings((current) => ({ ...current, front, top: ensurePartner(front, current.top) }));
    setSettingsError(null);
    clearResult();
  };

  const handleTop = (top: FaceName) => {
    setSettings((current) => ({ ...current, top, front: ensurePartner(top, current.front) }));
    setSettingsError(null);
    clearResult();
  };

  const handleEdgeRead = (edgeRead: BldEdgeRead) => {
    setSettings((current) => ({ ...current, edgeRead }));
    setSettingsError(null);
    clearResult();
  };

  const setEdgeLabels = (edgeLabels: string) => {
    setSettings((current) => ({ ...current, edgeLabels }));
    setSettingsError(null);
    clearResult();
  };

  const setCornerLabels = (cornerLabels: string) => {
    setSettings((current) => ({ ...current, cornerLabels }));
    setSettingsError(null);
    clearResult();
  };

  const handleResetScheme = (type: BldPieceType) => {
    if (type === "edge") {
      setEdgeLabels(DEFAULT_BLD_LABELS);
    } else {
      setCornerLabels(DEFAULT_BLD_LABELS);
    }
    toast.show(`${type === "edge" ? "Edge" : "Corner"} labels reset to A–X.`, "info");
  };

  const saveSettings = useCallback(async (): Promise<BldSettings | null> => {
    if (validation) {
      setSettingsError(validation);
      return null;
    }
    setSettingsBusy(true);
    setSettingsError(null);
    try {
      const response = await api.saveBldSettings(settings);
      setSettings(response.settings);
      setSavedSettings(response.settings);
      return response.settings;
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "Could not save the settings.");
      return null;
    } finally {
      setSettingsBusy(false);
    }
  }, [settings, validation]);

  const handleSaveSettings = async () => {
    const saved = await saveSettings();
    if (saved) toast.show("Blindfold settings saved.", "success");
  };

  const handleCheck = async () => {
    if (!scramble || checking || !settingsLoaded) return;
    if (validation) {
      setSettingsError(validation);
      return;
    }

    setChecking(true);
    setCheckError(null);
    setEvaluation(null);
    try {
      let active = savedSettings;
      if (dirty) {
        const saved = await saveSettings();
        if (!saved) return;
        active = saved;
      }
      const response = await api.evaluateBld({
        scramble,
        mode,
        edgeInput,
        cornerInput,
        parityPressed: mode === "full" && active.parityEnabled ? parityPressed : false,
      });
      setEvaluation(response.evaluation);
      if (response.evaluation.pass) {
        toast.show(
          mode === "full" ? "Full solve verified." : mode === "edges" ? "Edges verified." : "Corners verified.",
          "success",
        );
      }
    } catch (error) {
      setCheckError(error instanceof Error ? error.message : "Could not check that memo.");
    } finally {
      setChecking(false);
    }
  };

  const handleTimerStop = useCallback(() => {
    // Practice only: stopping keeps the scramble and does not record a solve.
  }, []);

  const handleCopyScramble = async () => {
    if (!scramble) return;
    const copied = await copyText(scramble);
    toast.show(
      copied ? "Scramble copied." : "Could not copy to the clipboard.",
      copied ? "success" : "error",
    );
  };

  const checkLabel =
    mode === "full" ? "Check full solve" : mode === "edges" ? "Check edges" : "Check corners";

  return (
    <div className="page-shell blind-page" data-page="blind">
      <div className="page-topline">
        <div>
          <div className="eyebrow eyebrow--accent">Blind</div>
          <h1>Old Pochmann trainer</h1>
          <p className="page-lead">
            Type the target letters you would memorise. Qbik applies each Old Pochmann shot to the
            scramble and checks whether the edges, corners, or whole cube come out solved.
          </p>
        </div>
        <div className="page-top-actions">
          <Link to="/find" className="btn btn--outline">
            Saved scrambles
          </Link>
          <Link to="/" className="btn btn--green">
            Back to timer
            <ArrowRightIcon />
          </Link>
        </div>
      </div>

      <div className="bld-layout">
        <section className="panel bld-practice">
          <div className="bld-scramble-head">
            <div>
              <div className="eyebrow">Scramble</div>
              <h2>{selectedExample ? selectedExample.name : "Official scramble"}</h2>
            </div>
            <div className="bld-scramble-actions">
              <select
                value={exampleId}
                onChange={(event) => handleExampleChange(event.target.value)}
                disabled={examples === null || scrambleLoading || checking}
                aria-label="Choose a saved scramble"
              >
                <option value="" disabled={exampleId !== ""}>
                  {examples === null ? "Loading scrambles…" : `Saved scrambles (${examples.length})`}
                </option>
                {(examples ?? []).map((example) => (
                  <option value={example.id} key={example.id}>
                    {example.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => void loadNewScramble()}
                disabled={scrambleLoading || checking}
              >
                {scrambleLoading ? <Spinner small /> : null}
                New scramble
              </button>
            </div>
          </div>
          {examplesError ? (
            <p className="bld-inline-error">
              {examplesError}{" "}
              <button type="button" className="text-button" onClick={() => void loadExamples()}>
                Retry
              </button>
            </p>
          ) : null}

          <div className="bld-scramble-line">
            <code>{scramble || (scrambleLoading ? "Loading scramble…" : "No scramble loaded.")}</code>
            <button
              type="button"
              className="copy-button"
              onClick={() => void handleCopyScramble()}
              disabled={!scramble}
            >
              Copy
            </button>
          </div>
          {scrambleError ? (
            <p className="form-error">
              {scrambleError}{" "}
              <button type="button" className="text-button" onClick={() => void loadNewScramble()}>
                Try again
              </button>
            </p>
          ) : null}

          <div className="bld-net-stage">
            <BldNet facelets={facelets} settings={settings} />
          </div>
          <p className="bld-orientation-note">
            The scramble is written for green front / white top. Scramble normally, then hold the
            cube with <strong>{COLOR_NAMES[settings.front].toLowerCase()} front</strong> and{" "}
            <strong>{COLOR_NAMES[settings.top].toLowerCase()} top</strong> for the letters above.
          </p>

          <div className="bld-mode-row">
            <div className="bld-mode-tabs" role="tablist" aria-label="What to check">
              {MODES.map((option) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === option.value}
                  key={option.value}
                  className={mode === option.value ? "is-active" : ""}
                  onClick={() => handleMode(option.value)}
                  disabled={checking}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <span className="bld-mode-hint">{modeLabel(mode)}</span>
          </div>

          <div className={`bld-memo-grid${mode === "full" ? "" : " bld-memo-grid--single"}`}>
            {mode === "full" || mode === "edges" ? (
              <label className="bld-memo-field" htmlFor="bld-edge-input">
                <span className="bld-memo-label">
                  <span className="bld-memo-dot bld-memo-dot--edge" />
                  Edge targets
                </span>
                <input
                  id="bld-edge-input"
                  className="bld-memo-input"
                  value={edgeInput}
                  onChange={(event) => {
                    setEdgeInput(sanitizeMemo(event.target.value));
                    clearResult();
                  }}
                  placeholder="GR DW IN"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={500}
                  disabled={checking}
                />
                <span className="field-hint">Spaces are grouping. Qbik reads every letter as one target.</span>
              </label>
            ) : null}

            {mode === "full" || mode === "corners" ? (
              <label className="bld-memo-field" htmlFor="bld-corner-input">
                <span className="bld-memo-label">
                  <span className="bld-memo-dot bld-memo-dot--corner" />
                  Corner targets
                </span>
                <input
                  id="bld-corner-input"
                  className="bld-memo-input"
                  value={cornerInput}
                  onChange={(event) => {
                    setCornerInput(sanitizeMemo(event.target.value));
                    clearResult();
                  }}
                  placeholder="BQ MP"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={500}
                  disabled={checking}
                />
                <span className="field-hint">Use the corner scheme, not the edge scheme.</span>
              </label>
            ) : null}
          </div>

          <div className="bld-check-row">
            {mode === "full" && settings.parityEnabled ? (
              <button
                type="button"
                className={`bld-parity-toggle${parityPressed ? " is-active" : ""}`}
                aria-pressed={parityPressed}
                title="Press after the edges when the edge memo has an odd number of targets."
                disabled={checking}
                onClick={() => {
                  setParityPressed((current) => !current);
                  clearResult();
                }}
              >
                <span className="bld-parity-mark" />
                Parity
              </button>
            ) : (
              <span className="bld-parity-hint">
                {mode === "full"
                  ? "Parity is handled automatically for this account."
                  : "Parity is only checked in full solve."}
              </span>
            )}
            <button
              type="button"
              className="btn btn--accent bld-check-button"
              onClick={() => void handleCheck()}
              disabled={checking || !scramble || !settingsLoaded || !settingsValid}
            >
              {checking ? <Spinner small /> : null}
              {checking ? "Checking…" : checkLabel}
            </button>
          </div>
          {!settingsLoaded ? (
            <p className="field-hint bld-check-hint">
              Your scheme is still loading. If it does not appear, retry from Setup.
            </p>
          ) : !settingsValid ? (
            <p className="field-hint bld-check-hint">Fix the letter scheme in Setup before checking.</p>
          ) : null}
          {checkError ? <p className="form-error">{checkError}</p> : null}

          {evaluation ? (
            <ResultPanel evaluation={evaluation} settings={settings} />
          ) : (
            <div className="bld-result-empty">
              <div className="eyebrow">Result</div>
              <p>
                {mode === "full"
                  ? "Full solve checks edges, parity, and corners."
                  : mode === "edges"
                    ? "Edges mode ignores the corners."
                    : "Corners mode ignores the edges and parity."}
              </p>
            </div>
          )}
        </section>

        <aside className="bld-side">
          <section className="panel bld-settings">
            <div className="bld-settings-head">
              <div>
                <div className="eyebrow">Setup</div>
                <h2>Your scheme</h2>
              </div>
              <span className={`bld-save-state${dirty ? " is-dirty" : ""}`}>
                {!settingsLoaded ? "Loading" : dirty ? "Unsaved" : "Saved"}
              </span>
            </div>

            {settingsError ? (
              <p className="form-error">
                {settingsError}{" "}
                {!settingsLoaded ? (
                  <button type="button" className="text-button" onClick={() => void loadSettings()}>
                    Retry
                  </button>
                ) : null}
              </p>
            ) : null}
            {validation ? <p className="form-error">{validation}</p> : null}

            <div className="bld-field-row">
              <label className="bld-field">
                <span>Front colour</span>
                <select
                  value={settings.front}
                  onChange={(event) => handleFront(event.target.value as FaceName)}
                  disabled={!settingsLoaded || settingsBusy || checking}
                >
                  {FACE_ORDER.map((face) => (
                    <option key={face} value={face}>
                      {COLOR_NAMES[face]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="bld-field">
                <span>Top colour</span>
                <select
                  value={settings.top}
                  onChange={(event) => handleTop(event.target.value as FaceName)}
                  disabled={!settingsLoaded || settingsBusy || checking}
                >
                  {FACE_ORDER.map((face) => (
                    <option key={face} value={face}>
                      {COLOR_NAMES[face]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="field-hint">Different colours, and not opposite. Changing one adjusts the other if needed.</p>

            <div className="bld-setting-block">
              <div className="bld-setting-label">Edge buffer reading</div>
              <div className="bld-segment" role="group" aria-label="Edge buffer sticker">
                <button
                  type="button"
                  className={settings.edgeRead === "top" ? "is-active" : ""}
                  aria-pressed={settings.edgeRead === "top"}
                  onClick={() => handleEdgeRead("top")}
                  disabled={!settingsLoaded || settingsBusy || checking}
                >
                  Top sticker
                </button>
                <button
                  type="button"
                  className={settings.edgeRead === "side" ? "is-active" : ""}
                  aria-pressed={settings.edgeRead === "side"}
                  onClick={() => handleEdgeRead("side")}
                  disabled={!settingsLoaded || settingsBusy || checking}
                >
                  Side sticker
                </button>
              </div>
              <p className="field-hint">
                Start on the buffer's {settings.edgeRead === "top" ? "U sticker" : "R sticker"}.
                Scheme label for that position: default {edgeReadInfo?.defaultLetter ?? "?"}, now{" "}
                <strong>{edgeReadInfo?.label || "·"}</strong>. The net shows the scheme letter for
                each position.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.parityEnabled}
              className={`bld-switch${settings.parityEnabled ? " is-on" : ""}`}
              onClick={() => {
                setSettings((current) => ({ ...current, parityEnabled: !current.parityEnabled }));
                setParityPressed(false);
                setSettingsError(null);
                clearResult();
              }}
              disabled={!settingsLoaded || settingsBusy || checking}
            >
              <span className="bld-switch-track" aria-hidden>
                <span className="bld-switch-thumb" />
              </span>
              <span className="bld-switch-text">
                <strong>Parity button</strong>
                <small>Show the parity button in full solve.</small>
              </span>
            </button>

            <div className="bld-scheme-head">
              <div>
                <div className="eyebrow">Letters</div>
                <h3>Sticker labels</h3>
              </div>
              <div className="bld-scheme-tabs">
                <button
                  type="button"
                  className={schemeTab === "edge" ? "is-active" : ""}
                  aria-pressed={schemeTab === "edge"}
                  onClick={() => setSchemeTab("edge")}
                >
                  Edges
                </button>
                <button
                  type="button"
                  className={schemeTab === "corner" ? "is-active" : ""}
                  aria-pressed={schemeTab === "corner"}
                  onClick={() => setSchemeTab("corner")}
                >
                  Corners
                </button>
              </div>
            </div>
            <BldSchemeEditor
              type={schemeTab}
              labels={schemeTab === "edge" ? settings.edgeLabels : settings.cornerLabels}
              onChange={schemeTab === "edge" ? setEdgeLabels : setCornerLabels}
              disabled={!settingsLoaded || settingsBusy || checking}
            />
            <div className="bld-scheme-footer">
              <span className="field-hint">Small letter = built-in position.</span>
              <button
                type="button"
                className="text-button text-button--muted"
                onClick={() => handleResetScheme(schemeTab)}
                disabled={!settingsLoaded || settingsBusy || checking}
              >
                Reset to A–X
              </button>
            </div>

            <button
              type="button"
              className="btn btn--accent btn--wide bld-save-button"
              onClick={() => void handleSaveSettings()}
              disabled={!settingsLoaded || !settingsValid || !dirty || settingsBusy || checking}
            >
              {settingsBusy ? <Spinner small /> : null}
              {settingsBusy ? "Saving…" : dirty ? "Save settings" : "Settings saved"}
            </button>

            {me?.kind === "guest" ? (
              <p className="bld-guest-note">
                You are a guest. These settings disappear after four hours of inactivity unless you{" "}
                <Link to="/register">create an account</Link>.
              </p>
            ) : null}
          </section>

          <section className="panel bld-notes">
            <div className="eyebrow">How it works</div>
            <h2>Old Pochmann only</h2>
            <ul className="fact-list">
              <li>Edges use the UR buffer and the T-perm. Corners use the ULB buffer and the modified Y-perm.</li>
              <li>Each letter is one shot. Spaces, line breaks, and grouping do not change the sequence.</li>
              <li>Flipped edges and twisted corners appear as the usual extra targets.</li>
              <li>Full solve checks edges, the parity button, and corners. Edges and Corners modes check only that set.</li>
              <li>Any valid target order or cycle break passes. On a miss, red shows the first target that leaves your valid prefix, and amber shows the next targets from that prefix.</li>
            </ul>
          </section>
        </aside>
      </div>

      <section className="panel bld-timer" aria-label="Blind practice timer">
        <div className="bld-timer-head">
          <div>
            <div className="eyebrow">Practice timer</div>
            <h2>Time a blind attempt</h2>
          </div>
          <span className="bld-timer-hint">
            No inspection · nothing is saved · stopping keeps this scramble
          </span>
        </div>
        <div className="bld-scramble-line bld-timer-scramble">
          <code>{scramble || (scrambleLoading ? "Loading scramble…" : "No scramble loaded.")}</code>
          <button
            type="button"
            className="copy-button"
            onClick={() => void handleCopyScramble()}
            disabled={!scramble}
          >
            Copy
          </button>
        </div>
        <Timer
          key={scramble}
          scramble={scramble || null}
          disabled={!scramble}
          inspectionEnabled={false}
          hideTimer={hideTimer}
          onSolve={handleTimerStop}
        />
      </section>
    </div>
  );
}
