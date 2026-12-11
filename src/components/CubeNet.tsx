import type { Facelets, FaceName } from "../../shared/types";
import { SCHEMATIC_POSITIONS, STICKER_COLORS } from "./schematic";

const CELL = 15;
const GAP = 2;
const FACE = CELL * 3 + GAP * 2;
const FACE_GAP = 4;
const PAD = 7;

const WIDTH = FACE * 4 + FACE_GAP * 3 + PAD * 2;
const HEIGHT = FACE * 3 + FACE_GAP * 2 + PAD * 2;

interface CubeNetProps {
  facelets: Facelets;
  className?: string;
  showCaption?: boolean;
}

export function CubeNet({ facelets, className = "", showCaption = true }: CubeNetProps) {
  const faces = Object.entries(SCHEMATIC_POSITIONS) as [FaceName, { col: number; row: number }][];

  return (
    <div className={`net-wrap ${className}`.trim()}>
      <svg
        className="cube-net"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label="Cube schematic, green front and white top"
      >
        {faces.map(([face, position]) => {
          const x = PAD + position.col * (FACE + FACE_GAP);
          const y = PAD + position.row * (FACE + FACE_GAP);
          return (
            <g key={face}>
              <rect x={x} y={y} width={FACE} height={FACE} rx={5} fill="#101116" />
              {facelets[face].map((color, index) => {
                const row = Math.floor(index / 3);
                const col = index % 3;
                return (
                  <rect
                    key={`${face}-${index}`}
                    x={x + GAP + col * (CELL + GAP)}
                    y={y + GAP + row * (CELL + GAP)}
                    width={CELL}
                    height={CELL}
                    rx={2.5}
                    fill={STICKER_COLORS[color] ?? "#252630"}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
      {showCaption ? (
        <div className="net-caption">
          <span className="orientation-dot orientation-dot--green" />
          green front
          <span className="orientation-dot orientation-dot--white" />
          white top
        </div>
      ) : null}
    </div>
  );
}
