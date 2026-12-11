import { useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { Facelets, FaceName } from "../../shared/types";
import {
  CENTER_INDEX,
  FACE_LABELS,
  SCHEMATIC_POSITIONS,
  STICKER_COLORS,
} from "./schematic";

const CELL = 26;
const GAP = 3;
const FACE = CELL * 3 + GAP * 2;
const FACE_GAP = 7;
const PAD_X = 10;
const PAD_Y = 16;

const WIDTH = FACE * 4 + FACE_GAP * 3 + PAD_X * 2;
const HEIGHT = FACE * 3 + FACE_GAP * 2 + PAD_Y + 8;

interface EditableCubeNetProps {
  facelets: Facelets;
  onPaint(face: FaceName, index: number): void;
  disabled?: boolean;
}

function stickerAtPoint(x: number, y: number): { face: FaceName; index: number } | null {
  const element = document.elementFromPoint(x, y);
  const sticker = element?.closest<SVGRectElement>("[data-sticker-face]");
  if (!sticker) return null;
  const face = sticker.dataset.stickerFace as FaceName | undefined;
  const index = Number(sticker.dataset.stickerIndex);
  if (!face || !Number.isInteger(index)) return null;
  return { face, index };
}

export function EditableCubeNet({ facelets, onPaint, disabled = false }: EditableCubeNetProps) {
  const paintingRef = useRef(false);
  const lastPaintedRef = useRef<string | null>(null);
  const faces = Object.entries(SCHEMATIC_POSITIONS) as [FaceName, { col: number; row: number }][];

  const paint = (face: FaceName, index: number) => {
    if (disabled || index === CENTER_INDEX) return;
    const key = `${face}:${index}`;
    if (lastPaintedRef.current === key) return;
    lastPaintedRef.current = key;
    onPaint(face, index);
  };

  const paintFromPoint = (clientX: number, clientY: number) => {
    const sticker = stickerAtPoint(clientX, clientY);
    if (sticker) paint(sticker.face, sticker.index);
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    paintingRef.current = true;
    lastPaintedRef.current = null;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort.
    }
    paintFromPoint(event.clientX, event.clientY);
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!paintingRef.current) return;
    paintFromPoint(event.clientX, event.clientY);
  };

  const stopPainting = (event: ReactPointerEvent<SVGSVGElement>) => {
    paintingRef.current = false;
    lastPaintedRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort.
    }
  };

  const onKeyDown = (event: KeyboardEvent<SVGRectElement>, face: FaceName, index: number) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      paint(face, index);
    }
  };

  return (
    <svg
      className="editable-net"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="group"
      aria-label="Editable cube schematic. Select a colour and paint the stickers. Centres are fixed."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stopPainting}
      onPointerCancel={stopPainting}
      onContextMenu={(event) => event.preventDefault()}
    >
      {faces.map(([face, position]) => {
        const x = PAD_X + position.col * (FACE + FACE_GAP);
        const y = PAD_Y + position.row * (FACE + FACE_GAP);
        return (
          <g key={face}>
            <text
              x={x}
              y={y - 6}
              fill="#737580"
              fontFamily="'JetBrains Mono Variable', monospace"
              fontSize="8"
              fontWeight="600"
              letterSpacing="0.12em"
            >
              {FACE_LABELS[face]}
            </text>
            <rect x={x} y={y} width={FACE} height={FACE} rx={8} fill="#101116" />
            {facelets[face].map((color, index) => {
              const row = Math.floor(index / 3);
              const col = index % 3;
              const center = index === CENTER_INDEX;
              return (
                <g key={`${face}-${index}`}>
                  <rect
                    data-sticker-face={face}
                    data-sticker-index={index}
                    x={x + GAP + col * (CELL + GAP)}
                    y={y + GAP + row * (CELL + GAP)}
                    width={CELL}
                    height={CELL}
                    rx={4}
                    fill={STICKER_COLORS[color] ?? "#24252f"}
                    stroke={color ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.09)"}
                    strokeWidth={color ? 0.6 : 1}
                    className={center ? "schematic-sticker schematic-sticker--center" : "schematic-sticker"}
                    role={center ? undefined : "button"}
                    tabIndex={center || disabled ? undefined : 0}
                    aria-label={
                      center
                        ? `${FACE_LABELS[face]} centre, fixed`
                        : `Paint ${FACE_LABELS[face]} sticker ${index + 1}`
                    }
                    onKeyDown={(event) => onKeyDown(event, face, index)}
                  />
                  {center ? (
                    <circle
                      cx={x + GAP + (CELL + GAP) + CELL / 2}
                      cy={y + GAP + (CELL + GAP) + CELL / 2}
                      r={2.5}
                      fill="rgba(0,0,0,0.28)"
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
  );
}
