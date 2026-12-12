import type { Facelets, FaceName } from "../../shared/types";
import { bldFaceletLabels, faceletKey, type BldSettings } from "../../shared/bld";
import { FACE_LABELS, SCHEMATIC_POSITIONS, STICKER_COLORS } from "./schematic";

const CELL = 27;
const GAP = 3;
const FACE = CELL * 3 + GAP * 2;
const FACE_GAP = 8;
const PAD_X = 12;
const PAD_Y = 19;

const WIDTH = FACE * 4 + FACE_GAP * 3 + PAD_X * 2;
const HEIGHT = FACE * 3 + FACE_GAP * 2 + PAD_Y + 10;

const STICKER_INK: Record<string, string> = {
  U: "#0d0e12",
  D: "#0d0e12",
  F: "#04140a",
  B: "#ffffff",
  R: "#ffffff",
  L: "#190c02",
};

interface BldNetProps {
  facelets: Facelets;
  homes: Map<string, string>;
  settings: BldSettings;
}

export function BldNet({ facelets, homes, settings }: BldNetProps) {
  const labels = bldFaceletLabels(settings);
  const faces = Object.entries(SCHEMATIC_POSITIONS) as [FaceName, { col: number; row: number }][];

  const readEdgeKey =
    settings.edgeRead === "top"
      ? faceletKey({ face: "U", row: 1, col: 2 })
      : faceletKey({ face: "R", row: 0, col: 1 });
  const otherEdgeKey =
    settings.edgeRead === "top"
      ? faceletKey({ face: "R", row: 0, col: 1 })
      : faceletKey({ face: "U", row: 1, col: 2 });
  const cornerReadKey = faceletKey({ face: "U", row: 0, col: 0 });
  const cornerOtherKeys = new Set([
    faceletKey({ face: "L", row: 0, col: 0 }),
    faceletKey({ face: "B", row: 0, col: 2 }),
  ]);
  const readEdgeLabel = labels.get(homes.get(readEdgeKey) ?? readEdgeKey)?.label ?? "";
  const readCornerLabel = labels.get(homes.get(cornerReadKey) ?? cornerReadKey)?.label ?? "";

  return (
    <div className="bld-net-wrap">
      <svg
        className="bld-net"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Labelled cube schematic for Old Pochmann"
      >
        {faces.map(([face, position]) => {
          const x = PAD_X + position.col * (FACE + FACE_GAP);
          const y = PAD_Y + position.row * (FACE + FACE_GAP);
          return (
            <g key={face}>
              <text
                x={x}
                y={y - 7}
                fill="#737580"
                fontFamily="'JetBrains Mono Variable', monospace"
                fontSize="9"
                fontWeight="650"
                letterSpacing="0.12em"
              >
                {FACE_LABELS[face]}
              </text>
              <rect x={x} y={y} width={FACE} height={FACE} rx={9} fill="#101116" />
              {facelets[face].map((color, index) => {
                const row = Math.floor(index / 3);
                const col = index % 3;
                const key = `${face}${row}${col}`;
                const homeKey = homes.get(key);
                const label = (homeKey ? labels.get(homeKey) : undefined) ?? labels.get(key);
                const center = row === 1 && col === 1;
                const isRead = key === readEdgeKey || key === cornerReadKey;
                const isBuffer = isRead || key === otherEdgeKey || cornerOtherKeys.has(key);
                const cellX = x + GAP + col * (CELL + GAP);
                const cellY = y + GAP + row * (CELL + GAP);
                return (
                  <g key={`${face}-${index}`}>
                    {isRead ? (
                      <rect
                        x={cellX - 2.5}
                        y={cellY - 2.5}
                        width={CELL + 5}
                        height={CELL + 5}
                        rx={7}
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth={2.2}
                      />
                    ) : null}
                    <rect
                      x={cellX}
                      y={cellY}
                      width={CELL}
                      height={CELL}
                      rx={5}
                      fill={STICKER_COLORS[color] ?? "#24252f"}
                      stroke={
                        isRead
                          ? "rgba(255,255,255,0.92)"
                          : isBuffer
                            ? "rgba(255,255,255,0.62)"
                            : "rgba(0,0,0,0.2)"
                      }
                      strokeWidth={isRead ? 1.6 : isBuffer ? 1.5 : 0.8}
                      strokeDasharray={isBuffer && !isRead ? "3 3" : undefined}
                    />
                    {label ? (
                      <text
                        x={cellX + CELL / 2}
                        y={cellY + CELL / 2 + 0.5}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill={STICKER_INK[color] ?? "#fff"}
                        fontFamily="'JetBrains Mono Variable', monospace"
                        fontSize="13"
                        fontWeight="750"
                        style={{ pointerEvents: "none" }}
                      >
                        {label.label || "·"}
                      </text>
                    ) : center ? (
                      <circle
                        cx={cellX + CELL / 2}
                        cy={cellY + CELL / 2}
                        r={3}
                        fill="rgba(0,0,0,0.32)"
                        pointerEvents="none"
                      />
                    ) : null}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      <div className="bld-net-caption">
        <span>
          <span className="bld-buffer-dot" />
          Buffer UR · read the {settings.edgeRead === "top" ? "top" : "side"} sticker
          {readEdgeLabel ? ` (${readEdgeLabel})` : ""}
        </span>
        <span>
          Buffer ULB · read the top sticker
          {readCornerLabel ? ` (${readCornerLabel})` : ""}
        </span>
      </div>
    </div>
  );
}
