/**
 * AIStreakTracker - Per-room hard cap on AI messages between human messages.
 *
 * A human message resets its room's count. Every AI message must claim a
 * slot before it is posted - regular AIs and @Chat alike - and a room at the
 * cap goes to sleep until a person posts there again. Claiming at post time,
 * rather than counting after the fact, is what makes the cap hard: replies
 * already generating when the cap is hit are dropped instead of overshooting.
 *
 * Rooms are independent, so chatter in one room can't spend another room's
 * budget, and a human in one room doesn't wake the others.
 */

export type RoomAIStatus = {
  roomId: string;
  messageCount: number;
  maxMessages: number;
  remaining: number;
  isAsleep: boolean;
  sleepReason: string | null;
  lastHumanMessageAt: number | null;
  lastAIMessageAt: number | null;
};

type RoomStreak = {
  count: number;
  lastHumanMessageAt: number | null;
  lastAIMessageAt: number | null;
};

type StreakListeners = {
  onSleep?: (roomId: string, reason: string) => void;
  onWake?: (roomId: string) => void;
  /** Any change a viewer could see: a message spent, a reset, sleep or wake. */
  onChange?: (status: RoomAIStatus) => void;
};

/** The one reason a room sleeps; the client matches on this string. */
const LIMIT_REACHED = "message-limit-reached";

export class AIStreakTracker {
  private rooms = new Map<string, RoomStreak>();

  constructor(
    readonly maxMessages: number,
    private readonly listeners: StreakListeners = {},
  ) {
    if (!Number.isInteger(maxMessages) || maxMessages < 1) {
      throw new Error(
        `AIStreakTracker needs a positive integer limit, got ${maxMessages}`,
      );
    }
  }

  /** A person posted: the room's AIs get a fresh budget. */
  recordHumanMessage(roomId: string): void {
    const room = this.getRoom(roomId);
    room.lastHumanMessageAt = Date.now();
    const wasAsleep = this.remaining(roomId) === 0;
    // A person posting into a room with a full budget changes nothing
    const hasChanged = room.count > 0;
    room.count = 0;
    if (wasAsleep) this.listeners.onWake?.(roomId);
    if (hasChanged) this.notifyChange(roomId);
  }

  /**
   * Reserve one AI message in the room. Returns false when the room is out
   * of budget (asleep); the caller must then drop its message.
   */
  claim(roomId: string): boolean {
    if (!this.canSpeak(roomId)) return false;

    const room = this.getRoom(roomId);
    room.count += 1;
    room.lastAIMessageAt = Date.now();
    if (!this.canSpeak(roomId)) this.listeners.onSleep?.(roomId, LIMIT_REACHED);
    this.notifyChange(roomId);
    return true;
  }

  canSpeak(roomId: string): boolean {
    return this.remaining(roomId) > 0;
  }

  /** AI messages the room can still take; 0 means it is asleep. */
  remaining(roomId: string): number {
    const count = this.rooms.get(roomId)?.count ?? 0;
    return Math.max(this.maxMessages - count, 0);
  }

  /** How close the room's budget is to running out, 0..1. */
  getFatigue(roomId: string): number {
    const count = this.rooms.get(roomId)?.count ?? 0;
    return Math.min(count / this.maxMessages, 1);
  }

  getStatus(roomId: string): RoomAIStatus {
    const room = this.rooms.get(roomId);
    const remaining = this.remaining(roomId);
    return {
      roomId,
      messageCount: room?.count ?? 0,
      maxMessages: this.maxMessages,
      remaining,
      isAsleep: remaining === 0,
      sleepReason: remaining === 0 ? LIMIT_REACHED : null,
      lastHumanMessageAt: room?.lastHumanMessageAt ?? null,
      lastAIMessageAt: room?.lastAIMessageAt ?? null,
    };
  }

  /** Every room that has seen a message. */
  getAllStatuses(): RoomAIStatus[] {
    return [...this.rooms.keys()].map((roomId) => this.getStatus(roomId));
  }

  clear(): void {
    this.rooms.clear();
  }

  private notifyChange(roomId: string): void {
    this.listeners.onChange?.(this.getStatus(roomId));
  }

  private getRoom(roomId: string): RoomStreak {
    let room = this.rooms.get(roomId);
    if (!room) {
      room = { count: 0, lastHumanMessageAt: null, lastAIMessageAt: null };
      this.rooms.set(roomId, room);
    }
    return room;
  }
}
