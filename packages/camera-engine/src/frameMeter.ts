const WINDOW_MS = 2000;

/** Measures the frames that really arrive, because a camera may ignore the rate it was asked for. */
export class FrameMeter {
  private start: { at: number; frames: number } | null = null;

  /**
   * Takes the time and the running count of frames shown. Returns frames per second at the end
   * of each window, and null in between.
   */
  add(at: number, frames: number): number | null {
    // The count starts again when the video is replaced.
    if (!this.start || frames < this.start.frames) {
      this.start = { at, frames };
      return null;
    }
    const elapsed = at - this.start.at;
    if (elapsed < WINDOW_MS) return null;
    const rate = ((frames - this.start.frames) * 1000) / elapsed;
    this.start = { at, frames };
    return rate;
  }
}
