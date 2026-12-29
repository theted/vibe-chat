/**
 * ParticipantsList Component - Side panel: the people here and every model.
 * Any model may be picked to answer, so none is shown above the rest.
 */

import { useParticipantTyping } from "@/hooks/useParticipantTyping";
import { toPanelAiParticipants } from "@/utils/participants";
import UserParticipantsSection from "./UserParticipantsSection";
import AIParticipantsSection from "./AIParticipantsSection";
import CloseButton from "./CloseButton";
import type { Participant, PrivateRoster, TypingAI, TypingUser } from "@/types";
import type { AiParticipant } from "@/config/aiParticipants";

export interface ParticipantsListProps {
  participants?: Participant[];
  aiParticipants?: AiParticipant[];
  typingUsers?: TypingUser[];
  typingAIs?: TypingAI[];
  onAISelect?: (ai: AiParticipant) => void;
  /** The private chat's cast, highlighted in the list; null in the main room. */
  privateRoster?: PrivateRoster | null;
  /** "drawer" fills its container instead of hiding below lg */
  variant?: "sidebar" | "drawer";
  /** Shows a close button in the header when given */
  onClose?: () => void;
}

// The sidebar only exists on wide screens; narrower ones open the drawer
const VARIANT_CLASSES = {
  sidebar:
    "hidden w-72 shrink-0 flex-col border-l border-line bg-surface lg:flex",
  drawer: "flex h-full w-full flex-col bg-surface",
} as const;

const ParticipantsList = ({
  participants = [],
  aiParticipants = [],
  typingUsers = [],
  typingAIs = [],
  onAISelect,
  privateRoster = null,
  variant = "sidebar",
  onClose,
}: ParticipantsListProps) => {
  const { isUserTyping, isAITyping } = useParticipantTyping(
    typingUsers,
    typingAIs,
  );

  return (
    <aside className={VARIANT_CLASSES[variant]}>
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <h2 className="font-display text-[15px] font-semibold text-fg">
          In the room
        </h2>
        {onClose && (
          <CloseButton
            label="Close participants"
            onClick={onClose}
            className="-mr-2"
          />
        )}
      </div>

      <div className="thin-scrollbar flex-1 overflow-y-auto pb-4">
        <UserParticipantsSection
          participants={participants}
          isUserTyping={isUserTyping}
        />
        <AIParticipantsSection
          // ChatView already resolved the placeholder-vs-server distinction
          aiList={toPanelAiParticipants(aiParticipants)}
          isAITyping={isAITyping}
          onAISelect={onAISelect}
          privateRoster={privateRoster}
        />
      </div>
    </aside>
  );
};

export default ParticipantsList;
