/**
 * useMessageDelivery - the composer's side of message delivery (see
 * services/messageDelivery): sends, feeds the room's messages and histories
 * to the delivery tracker, and holds the message it hands back.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";
import { createMessageDelivery } from "@/services/messageDelivery";
import { listen, type ChatSocket } from "@/services/SocketService";
import { isHistoryOfCurrentRoom } from "./session/sessionState";
import type { SessionStore } from "./session/useSessionStore";
import type { Message, RejectedDraft, ShowToast } from "@/types";

interface UseMessageDeliveryOptions {
  socket: ChatSocket;
  store: SessionStore;
  showToast: ShowToast;
}

/**
 * The message the composer takes back. The composer clears on send, so a
 * message that didn't post (refused, or lost with the connection) is handed
 * back from here.
 */
const useRejectedDraft = () => {
  const [rejectedDraft, setRejectedDraft] = useState<RejectedDraft | null>(
    null,
  );
  // Several messages can come back in one go (a rejoin whose history holds
  // none of them), and React keeps only the last state set in a batch, so
  // hand-backs in the same tick share a stamp and are joined
  const tickStampRef = useRef<number | null>(null);
  const lastStampRef = useRef(0);

  const handBack = useCallback((content: string) => {
    if (tickStampRef.current === null) {
      lastStampRef.current = Math.max(Date.now(), lastStampRef.current + 1);
      tickStampRef.current = lastStampRef.current;
      queueMicrotask(() => {
        tickStampRef.current = null;
      });
    }
    const rejectedAt = tickStampRef.current;
    setRejectedDraft((previous) =>
      previous?.rejectedAt === rejectedAt
        ? { content: `${previous.content}\n${content}`, rejectedAt }
        : { content, rejectedAt },
    );
  }, []);

  // A composer that mounts again takes the draft back again, so one that has
  // been dealt with must not linger
  const clearDraft = useCallback(() => setRejectedDraft(null), []);

  return [rejectedDraft, handBack, clearDraft] as const;
};

export const useMessageDelivery = ({
  socket,
  store,
  showToast,
}: UseMessageDeliveryOptions) => {
  const [rejectedDraft, handBackDraft, clearDraft] = useRejectedDraft();
  const [delivery] = useState(() =>
    createMessageDelivery({
      emitWithAck: socket.emitWithAck,
      getSession: store.getState,
      onUndelivered: handBackDraft,
      showToast,
    }),
  );

  useEffect(() => {
    const stopListening = listen(socket, {
      // From whichever room: the user's own message, arriving after they
      // left its room for another, still shows that it was posted
      [SOCKET_EVENTS.NEW_MESSAGE]: (message) =>
        delivery.confirm(message as Message),
      // The history sent after a join settles sends whose ack was lost.
      // Not the guest preview a reconnect gets before the rejoin lands.
      [SOCKET_EVENTS.RECENT_MESSAGES]: (payload) => {
        const { roomId, messages } = (payload ?? {}) as {
          roomId?: string;
          messages?: Message[];
        };
        const session = store.getState();
        if (
          Array.isArray(messages) &&
          !session.isRejoining &&
          isHistoryOfCurrentRoom(session, roomId)
        ) {
          delivery.reconcile(messages);
        }
      },
    });
    return () => {
      stopListening();
      delivery.dispose();
    };
  }, [socket, store, delivery]);

  const sendMessage = useCallback(
    (content: string, replyToMessageId?: string) => {
      clearDraft();
      delivery.send(content, replyToMessageId);
    },
    [clearDraft, delivery],
  );

  /** On logout: nothing of this user's reaches the next one's composer. */
  const forgetMessages = useCallback(() => {
    clearDraft();
    delivery.forget();
  }, [clearDraft, delivery]);

  return {
    sendMessage,
    forgetMessages,
    rejectedDraft,
    handBackUnconfirmed: delivery.handBackUnconfirmed,
  };
};
