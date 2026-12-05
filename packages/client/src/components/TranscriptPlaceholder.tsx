/**
 * TranscriptPlaceholder - what an empty transcript shows: a spinner while the
 * room's history is on its way, then an invitation to start talking.
 */

import { getEmptyTranscriptHint } from "@/utils/privateChat";
import Spinner from "./Spinner";
import type { AiParticipant } from "@/config/aiParticipants";

// Both sit where the first messages will land
const PLACEHOLDER_CLASSES = "px-6 pt-[18vh] text-center";

interface TranscriptPlaceholderProps {
  isLoading: boolean;
  /** The private chat's models; empty in the main room */
  privateChatAis: AiParticipant[];
}

const TranscriptPlaceholder = ({
  isLoading,
  privateChatAis,
}: TranscriptPlaceholderProps) =>
  isLoading ? (
    // Faded in late, so history that comes quickly never flashes a spinner
    <div className={`${PLACEHOLDER_CLASSES} animate-fade-in-late`}>
      <Spinner size="lg" label="Loading messages" />
    </div>
  ) : (
    <div className={PLACEHOLDER_CLASSES}>
      <p className="wordmark text-3xl sm:text-4xl">Nothing said yet.</p>
      <p className="mt-2 text-[15px] text-muted">
        {getEmptyTranscriptHint(privateChatAis)}
      </p>
    </div>
  );

export default TranscriptPlaceholder;
