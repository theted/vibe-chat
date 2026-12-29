/**
 * TypingIndicator Component - one quiet line above the composer naming who
 * is writing, each model in its voice colour. It always holds its height so
 * the transcript doesn't jump.
 */

import { HUMAN_VOICE_HUE } from "@/config/voices";
import { useHueFor } from "@/context/VoiceContext";
import { normalizeAliasKey } from "@/utils/ai";
import { findTypingAiParticipant } from "@/utils/participants";
import { getModelVoiceKey, voiceStyle } from "@/utils/voice";
import Spinner from "./Spinner";
import type { TypingAI, TypingUser } from "@/types";
import type { AiParticipant } from "@/config/aiParticipants";

interface TypingIndicatorProps {
  typingUsers?: TypingUser[];
  typingAIs?: TypingAI[];
  /** Resolves typing models to their voice colour */
  aiParticipants?: AiParticipant[];
}

type TypingParticipant = TypingUser | TypingAI;

interface Typer {
  name: string;
  hue: number;
  isAI: boolean;
}

const getDisplayName = (participant: TypingParticipant): string =>
  participant.displayName || participant.name || "Someone";

const Name = ({ typer }: { typer: Typer }) => (
  <span
    className={`font-semibold ${typer.isAI ? "text-voice" : "text-fg"}`}
    style={voiceStyle(typer.hue)}
  >
    {typer.name}
  </span>
);

/** "Ada is typing", "Ada and Claude are typing", "Ada and 3 others are typing" */
const TypingLine = ({ typers }: { typers: Typer[] }) => {
  const [first, second] = typers;
  if (!second) {
    return (
      <>
        <Name typer={first} /> is typing
      </>
    );
  }
  return (
    <>
      <Name typer={first} /> and{" "}
      {typers.length === 2 ? (
        <Name typer={second} />
      ) : (
        `${typers.length - 1} others`
      )}{" "}
      are typing
    </>
  );
};

const TypingIndicator = ({
  typingUsers = [],
  typingAIs = [],
  aiParticipants = [],
}: TypingIndicatorProps) => {
  const hueFor = useHueFor();
  const people = typingUsers
    .filter((user) => !user.isLocal)
    .map(
      (user): Typer => ({
        name: getDisplayName(user),
        hue: HUMAN_VOICE_HUE,
        isAI: false,
      }),
    );
  const models = typingAIs.map((ai): Typer => {
    const participant = findTypingAiParticipant(ai, aiParticipants);
    const name = getDisplayName(ai);
    const voiceKey = participant
      ? getModelVoiceKey(participant)
      : normalizeAliasKey(ai.id || ai.alias || name);
    return { name, hue: hueFor(voiceKey), isAI: true };
  });
  const typers = [...people, ...models];
  // Models first: the bars should show the voices about to speak
  const hues = [...models, ...people].map(({ hue }) => hue);

  return (
    <div
      className="flex h-5 items-center gap-2 px-1 text-xs text-muted"
      aria-live="polite"
    >
      {typers.length > 0 && (
        <>
          <Spinner hues={hues} />
          <span className="truncate">
            <TypingLine typers={typers} />
          </span>
        </>
      )}
    </div>
  );
};

export default TypingIndicator;
