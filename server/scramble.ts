import { randomScrambleForEvent } from "cubing/scramble";
import { applyScramble } from "../shared/cube";
import { PUZZLE_EVENTS } from "../shared/events";
import type { Puzzle, ScrambleDto } from "../shared/types";

export class ScrambleService {
  private tail: Promise<unknown> = Promise.resolve();

  async take(puzzle: Puzzle = "3x3"): Promise<ScrambleDto> {
    const result = this.tail.then(async () => {
      const event = PUZZLE_EVENTS[puzzle];
      const scramble = (await randomScrambleForEvent(event)).toString().trim();
      if (!scramble) throw new Error("Scramble generator returned an empty scramble");
      return {
        scramble,
        puzzle,
        facelets: puzzle === "3x3" ? applyScramble(scramble) : null,
      } satisfies ScrambleDto;
    });
    this.tail = result.catch(() => undefined);
    return result;
  }
}
