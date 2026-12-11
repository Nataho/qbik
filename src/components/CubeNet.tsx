import type { Facelets, FaceName } from "../../shared/types";

const CELL = 15;
const GAP = 2;
const FACE = CELL * 3 + GAP * 2;
const FACE_GAP = 4;
const PAD = 7;

const FACE_POSITIONS: Record<FaceName, { col: number; row: number }> = {
  U: { col: 1, row: 0 },
  L: { col: 0, row: 1 },
  F: { col: 1, row: 1 },
  R: { col: 2, row: 1 },
  B: { col: 3, row: 1 },
  D: { col: 1, row: 2 },
};

const COLOR: Record<string, string> = {
  U: "#f4f4ee",
  D: "#ffd500",
  F: "#00a651",
  R: "#d7263d",
  B: "#2f6fed",
  L: "#ff6a00",
};

const WIDTH = FACE * 4 + FACE_GAP * 3 + PAD * 2;
const HEIGHT = FACE * 3 + FACE_GAP * 2 + PAD * 2;

export function CubeNet({ facelets }: { facelets: Facelets }) {
  const faces = Object.entries(FACE_POSITIONS) as [FaceName, { col: number; row: number }][];

  return (
    <div className="net-wrap">
      <svg
        className="cube-net"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label="Scrambled cube net, green front and white top"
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
                    fill={COLOR[color] ?? "#444"}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
      <div className="net-caption">
        <span className="orientation-dot orientation-dot--green" />
        green front
        <span className="orientation-dot orientation-dot--white" />
        white top
      </div>
    </div>
  );
}
