import {
  CORNER_DEFAULT_POSITIONS,
  EDGE_DEFAULT_POSITIONS,
  faceletKey,
  type BldPieceType,
} from "../../shared/bld";
import type { FaceName } from "../../shared/types";
import { SCHEMATIC_FACE_ORDER } from "./schematic";

const EDGE_POSITION_NAMES = ["top", "right", "bottom", "left"] as const;
const EDGE_POSITION_SHORT = ["top", "right", "bottom", "left"] as const;
const CORNER_POSITION_NAMES = [
  "top-left",
  "top-right",
  "bottom-right",
  "bottom-left",
] as const;
const CORNER_POSITION_SHORT = ["TL", "TR", "BR", "BL"] as const;

interface BldSchemeEditorProps {
  type: BldPieceType;
  labels: string;
  onChange(labels: string): void;
  disabled?: boolean;
}

export function BldSchemeEditor({ type, labels, onChange, disabled = false }: BldSchemeEditorProps) {
  const positions = type === "edge" ? EDGE_DEFAULT_POSITIONS : CORNER_DEFAULT_POSITIONS;
  const names = type === "edge" ? EDGE_POSITION_NAMES : CORNER_POSITION_NAMES;
  const shortNames = type === "edge" ? EDGE_POSITION_SHORT : CORNER_POSITION_SHORT;
  const padded = labels.padEnd(24, " ").slice(0, 24);
  const counts = new Map<string, number>();
  for (const char of padded) {
    if (char !== " ") counts.set(char, (counts.get(char) ?? 0) + 1);
  }

  const setAt = (index: number, value: string) => {
    const next = padded.split("");
    next[index] = value || " ";
    onChange(next.join(""));
  };

  return (
    <div className={`bld-scheme bld-scheme--${type}`}>
      <div className="bld-scheme-header">
        <span className="bld-scheme-corner" />
        {shortNames.map((name) => (
          <span className="bld-scheme-pos" key={name}>
            {name}
          </span>
        ))}
      </div>
      {SCHEMATIC_FACE_ORDER.map((face: FaceName) => {
        const cells = positions
          .map((position, index) => ({ position, index }))
          .filter(({ position }) => position.face === face);
        return (
          <div className="bld-scheme-row" key={face}>
            <div className="bld-scheme-face">{face}</div>
            {cells.map(({ position, index }, cellIndex) => {
              const value = padded[index]!;
              const empty = value === " ";
              const duplicate = !empty && (counts.get(value) ?? 0) > 1;
              const defaultLetter = String.fromCharCode(65 + index);
              const positionName = names[cellIndex] ?? "sticker";
              return (
                <label
                  className={`bld-scheme-cell${empty ? " is-empty" : ""}${duplicate ? " is-duplicate" : ""}`}
                  key={faceletKey(position)}
                  title={`${face} ${positionName} · default ${defaultLetter}`}
                >
                  <span className="bld-scheme-default">{defaultLetter}</span>
                  <input
                    value={empty ? "" : value}
                    onChange={(event) => {
                      const next = event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z]/g, "")
                        .slice(-1);
                      setAt(index, next);
                    }}
                    maxLength={1}
                    spellCheck={false}
                    autoComplete="off"
                    disabled={disabled}
                    onFocus={(event) => event.currentTarget.select()}
                    aria-label={`${face} ${positionName} sticker label, default ${defaultLetter}`}
                  />
                </label>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
