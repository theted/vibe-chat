/**
 * BackgroundConversationLoop - Self-scheduling timer that triggers AI-to-AI
 * background chatter while users are silent.
 *
 * While asleep or with no active AIs it idles on a short retry interval;
 * otherwise it waits a random background delay and, if the room is still
 * lively, triggers a round of background responses. Once the room has been
 * quiet past the silence timeout, it occasionally has a single AI reopen the
 * conversation instead of staying silent forever.
 */

import { REOPENING, TIMING } from "./constants.js";
import type { ResponseDelays } from "@/utils/orchestrator/responseScheduling.js";

type BackgroundLoopDeps = {
  delays: Pick<ResponseDelays, "minBackgroundDelay" | "maxBackgroundDelay">;
  isAsleep: () => boolean;
  hasActiveAIs: () => boolean;
  getLastAIMessageTime: () => number;
  triggerBackgroundResponses: () => void;
  triggerReopening: () => void;
};

export class BackgroundConversationLoop {
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly deps: BackgroundLoopDeps) {}

  get isRunning(): boolean {
    return this.timer !== null;
  }

  start(): void {
    // A second start would begin a second timer chain that stop() can't
    // reach, since `timer` only remembers the newest handle
    if (this.timer) return;
    this.scheduleNext();
  }

  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(): void {
    if (this.deps.isAsleep() || !this.deps.hasActiveAIs()) {
      this.timer = setTimeout(
        () => this.scheduleNext(),
        TIMING.SLEEP_RETRY_INTERVAL,
      );
      return;
    }

    const { minBackgroundDelay, maxBackgroundDelay } = this.deps.delays;
    // Floored so delays configured as 0 can't turn the loop into a spin
    const delay = Math.max(
      TIMING.MIN_BACKGROUND_TICK_MS,
      minBackgroundDelay +
        Math.random() * (maxBackgroundDelay - minBackgroundDelay),
    );
    this.timer = setTimeout(() => {
      this.tick();
      this.scheduleNext();
    }, delay);
  }

  private tick(): void {
    const silenceMs = Date.now() - this.deps.getLastAIMessageTime();
    if (silenceMs <= TIMING.SILENCE_TIMEOUT) {
      this.deps.triggerBackgroundResponses();
      return;
    }

    // Long silence: occasionally have one AI break the lull, unless the room
    // has been dead so long a reopening would feel random
    const shouldReopen =
      silenceMs < REOPENING.MAX_SILENCE_MS &&
      Math.random() < REOPENING.PROBABILITY_PER_TICK;
    if (shouldReopen) this.deps.triggerReopening();
  }
}
