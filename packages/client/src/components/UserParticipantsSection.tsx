/**
 * UserParticipantsSection Component - people in the room, with a typing mark
 */

import Spinner from "./Spinner";
import { HUMAN_VOICE_HUE } from "@/config/voices";
import { getInitial } from "@/utils/formatters";
import type { Participant } from "@/types";

const HUMAN_HUES = [HUMAN_VOICE_HUE];

interface UserParticipantsSectionProps {
  participants: Participant[];
  isUserTyping: (username: string) => boolean;
}

const UserParticipantsSection = ({
  participants,
  isUserTyping,
}: UserParticipantsSectionProps) => {
  if (participants.length === 0) return null;

  return (
    <section>
      <h3 className="flex items-baseline justify-between px-5 pb-1.5 pt-4 font-display text-sm font-semibold text-fg">
        People
        <span className="font-sans text-xs font-normal tabular-nums text-faint">
          {participants.length}
        </span>
      </h3>
      <ul className="px-2">
        {participants.map((participant) => (
          <li
            key={participant.username}
            className="flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-raised font-display text-xs font-bold text-muted">
              {getInitial(participant.username)}
            </span>
            <span className="min-w-0 flex-1 truncate text-fg">
              {participant.username}
            </span>
            {isUserTyping(participant.username) && (
              <Spinner
                hues={HUMAN_HUES}
                label={`${participant.username} is typing`}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default UserParticipantsSection;
