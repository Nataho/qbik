import type { ScrambleDto } from "../../shared/types";
import { Spinner } from "./icons";
import { CubeNet } from "./CubeNet";

interface ScrambleCardProps {
  scramble: ScrambleDto | null;
  loading: boolean;
  error: string | null;
  onRetry(): void;
}

export function ScrambleCard({ scramble, loading, error, onRetry }: ScrambleCardProps) {
  return (
    <section className="scramble-card" aria-label="Current scramble">
      <div className="scramble-copy">
        <div className="eyebrow">
          Scramble
          {scramble ? <span className="scramble-puzzle">{scramble.puzzle}</span> : null}
          <span className="eyebrow-line" />
        </div>
        {loading ? (
          <div className="scramble-loading">
            <Spinner small />
            <span>Building an official scramble…</span>
          </div>
        ) : error ? (
          <div className="scramble-error">
            <span>{error}</span>
            <button type="button" className="text-button" onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : (
          <p className="scramble-text">{scramble?.scramble}</p>
        )}
      </div>
      <div className="scramble-net">
        {scramble?.facelets ? (
          <CubeNet facelets={scramble.facelets} />
        ) : (
          <div
            className={`net-placeholder${scramble ? " net-placeholder--puzzle" : ""}`}
            aria-hidden="true"
          >
            {scramble ? <span className="net-placeholder-puzzle">{scramble.puzzle}</span> : null}
          </div>
        )}
      </div>
    </section>
  );
}
