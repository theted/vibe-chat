/**
 * useSlashCommands Hook - runs /clear and /debug against the server. Both
 * answer with an event: ROOM_CLEARED empties the room for everyone in it
 * (the session store handles that one), LAST_PROMPT opens the prompt viewer
 * for whoever asked.
 */

import { useCallback, useEffect, useState } from "react";
import {
  SOCKET_EVENTS,
  type LastPromptPayload,
  type WirePromptRecord,
} from "@ai-chat/ai-configs";
import { useModal } from "@/hooks/useModal";
import { listen, type ChatSocket } from "@/services/SocketService";
import { formatCommandList, parseSlashCommand } from "@/utils/slashCommands";
import type { ShowToast } from "@/types";

interface UseSlashCommandsOptions {
  socket: ChatSocket;
  showToast: ShowToast;
}

/** What runCommand did with a draft. */
type CommandOutcome = "none" | "ran" | "rejected";

const NO_PROMPT_NOTICE =
  "No AI reply here has a prompt on record yet. Prompts live in server memory, so a restart forgets them.";

export const useSlashCommands = ({
  socket,
  showToast,
}: UseSlashCommandsOptions) => {
  const [lastPrompt, setLastPrompt] = useState<WirePromptRecord | null>(null);
  const promptViewer = useModal();
  const openPromptViewer = promptViewer.open;

  useEffect(
    () =>
      listen(socket, {
        [SOCKET_EVENTS.LAST_PROMPT]: (data) => {
          const { prompt } = data as LastPromptPayload;
          if (!prompt) {
            showToast(NO_PROMPT_NOTICE, "info");
            return;
          }
          setLastPrompt(prompt);
          openPromptViewer();
        },
      }),
    [socket, showToast, openPromptViewer],
  );

  /**
   * Run `content` if it's a slash command. Anything but "none" means it was
   * one and must not be posted as a message; "rejected" also means the
   * composer keeps it, so a typo can be fixed instead of retyped.
   */
  const runCommand = useCallback(
    (content: string): CommandOutcome => {
      const command = parseSlashCommand(content);
      if (!command) return "none";

      if (command.kind === "unknown") {
        showToast(
          `Unknown command /${command.name}. Try ${formatCommandList()}.`,
          "error",
        );
        return "rejected";
      }
      if (command.kind === "with-text") {
        showToast(
          `/${command.name} takes no text. Send it on its own.`,
          "error",
        );
        return "rejected";
      }
      socket.emit(
        command.name === "clear"
          ? SOCKET_EVENTS.CLEAR_ROOM
          : SOCKET_EVENTS.GET_LAST_PROMPT,
      );
      return "ran";
    },
    [socket, showToast],
  );

  return { runCommand, lastPrompt, promptViewer };
};
