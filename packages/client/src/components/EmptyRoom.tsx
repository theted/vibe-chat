/**
 * EmptyRoom - what an empty transcript says. Someone who can write gets a few
 * openers that go into the composer, unsent: every message sets off paid
 * replies, so sending stays their decision.
 */

import { ROOM_STARTERS } from "@/config/roomStarters";

interface EmptyRoomProps {
  /** Puts an opener in the composer; without it (a guest) none are offered */
  onStarterPick?: (starter: string) => void;
}

const EmptyRoom = ({ onStarterPick }: EmptyRoomProps) => (
  <div className="px-3 pt-[14vh] text-center sm:px-6">
    <p className="wordmark text-3xl sm:text-4xl">Nothing said yet.</p>
    <p className="mt-2 text-[15px] text-muted">
      {onStarterPick
        ? "Say hello, type @ to bring a model in, or start with one of these."
        : "Join to say the first word."}
    </p>
    {onStarterPick && (
      <ul
        aria-label="Conversation starters"
        className="mt-6 flex animate-fade-in flex-col items-center gap-2"
      >
        {ROOM_STARTERS.map((starter) => (
          <li key={starter}>
            <button
              type="button"
              onClick={() => onStarterPick(starter)}
              className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm text-fg transition-colors hover:bg-raised"
            >
              {starter}
            </button>
          </li>
        ))}
      </ul>
    )}
  </div>
);

export default EmptyRoom;
