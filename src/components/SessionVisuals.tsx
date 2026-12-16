import type { CSSProperties } from "react";
import type { Puzzle, SolveCategory } from "../../shared/types";

export function CategoryIcon({
  category,
  size = 22,
}: {
  category: SolveCategory;
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (category === "speedsolve") {
    return (
      <svg {...common}>
        <path d="M13 2.5 5 13.2h5.8L9.8 21.5 19 10.6h-6L13 2.5Z" />
      </svg>
    );
  }
  if (category === "random") {
    return (
      <svg {...common}>
        <path d="M3 7h3.2c1.6 0 2.7.6 3.6 1.9l4.4 6.2c.9 1.3 2 1.9 3.6 1.9H21" />
        <path d="m18 4 3 3-3 3M3 17h3.2c1 0 1.8-.2 2.5-.8M14.3 8.9c.7-.8 1.7-1.9 3.4-1.9H21" />
        <path d="m18 14 3 3-3 3" />
      </svg>
    );
  }
  if (category === "one-hand") {
    return (
      <svg {...common}>
        <path d="M7.4 12.4V6.6a1.4 1.4 0 0 1 2.8 0v4.2" />
        <path d="M10.2 10.4V5.1a1.4 1.4 0 0 1 2.8 0v5.3" />
        <path d="M13 10.3V5.8a1.4 1.4 0 0 1 2.8 0v5.1" />
        <path d="M15.8 10.9V8.2a1.4 1.4 0 0 1 2.8 0v6.2c0 3.4-2.2 5.6-5.6 5.6h-1.1c-1.8 0-3.1-.8-4.1-2.2l-3.1-4.6a1.55 1.55 0 0 1 2.5-1.8l1.2 1.2" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M3 3l18 18" />
      <path d="M10.6 5.3A9.7 9.7 0 0 1 12 5.2c5 0 8.5 3.8 9.4 6.8-.4 1.1-1.1 2.4-2.1 3.5" />
      <path d="M6.2 7c-1.9 1.3-3.2 3.2-3.7 5 1 3 4.5 6.8 9.5 6.8 1.5 0 2.9-.4 4.1-1" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  );
}

const CUBE_SIZES = { xs: 24, sm: 40, md: 64, lg: 88 } as const;
export type Cube3DSize = keyof typeof CUBE_SIZES;

const CUBE_FACES = [
  { name: "front", color: "f" },
  { name: "back", color: "b" },
  { name: "right", color: "r" },
  { name: "left", color: "l" },
  { name: "top", color: "u" },
  { name: "bottom", color: "d" },
] as const;

export function Cube3D({
  puzzle,
  size = "md",
  spin = true,
}: {
  puzzle: Puzzle;
  size?: Cube3DSize;
  spin?: boolean;
}) {
  const n = Number.parseInt(puzzle[0] ?? "3", 10) || 3;
  const px = CUBE_SIZES[size];
  const style = {
    "--cube-px": `${px}px`,
    "--cube-n": n,
  } as CSSProperties;
  const stickers = Array.from({ length: n * n }, (_, index) => index);

  return (
    <span
      className={`cube3d cube3d--${size}${spin ? "" : " cube3d--still"}`}
      style={style}
      role="img"
      aria-label={`${puzzle} cube`}
    >
      <span className="cube3d-inner">
        {CUBE_FACES.map((face) => (
          <span
            key={face.name}
            className={`cube3d-face cube3d-face--${face.name} cube3d-face--${face.color}`}
          >
            {stickers.map((sticker) => (
              <span key={sticker} className="cube3d-sticker" />
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}
