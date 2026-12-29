/**
 * useRoomColours - the hue each model talks in, and the style that tints the
 * aura and composer edge in the colours of whoever spoke last. A private chat
 * glows in its members' voices before any of them has spoken.
 */

import { useMemo } from "react";
import { useRoomVoices } from "@/hooks/useRoomVoices";
import {
  getPrivateRoomHues,
  getRoomHues,
  roomHueStyle,
} from "@/utils/roomVoices";
import type { AiParticipant } from "@/config/aiParticipants";
import type { Message } from "@/types";

export const useRoomColours = (
  messages: Message[],
  aiParticipants: AiParticipant[],
  privateChatAis: AiParticipant[],
) => {
  const { hueFor } = useRoomVoices(messages, aiParticipants);

  const roomStyle = useMemo(() => {
    const privateHues = getPrivateRoomHues(privateChatAis, hueFor);
    return roomHueStyle(
      privateHues.length > 0
        ? privateHues
        : getRoomHues(messages, aiParticipants, hueFor),
    );
  }, [privateChatAis, messages, aiParticipants, hueFor]);

  return { hueFor, roomStyle };
};
