import { randomScrambleForEvent } from "cubing/scramble";
import { applyScramble } from "../shared/cube";
import type { ScrambleDto } from "../shared/types";

export class ScrambleService {
  private tail: Promise<unknown> = Promise.resolve();

  async take(): Promise<ScrambleDto> {
    const result = this.tail.then(async () => {
      const scramble = (await randomScrambleForEvent("333")).toString().trim();
      if (!scramble) throw new Error("Scramble generator returned an empty scramble");
      return { scramble, facelets: applyScramble(scramble) } satisfies ScrambleDto;
    });
    this.tail = result.catch(() => undefined);
    return result;
  }
}
