/**
 * A conversation in which the participants take turns in a fixed order, until
 * the turns run out, time is up or a model call fails.
 */

import { DEFAULT_CONVERSATION_CONFIG } from "@ai-chat/core";
import type {
  ConversationEntry,
  InternalResponder,
  Participant,
} from "@/types/cli.js";
import { getErrorMessage } from "@/utils/errors.js";
import {
  createEntry,
  createOpening,
  postEntry,
  requestReply,
} from "./replies.js";
import { buildMessages } from "./transcript.js";
import { buildTurnPrompt } from "./turnPrompt.js";

const MIN_PARTICIPANTS = 2;

export class RoundRobinConversation {
  /** Everything said so far, oldest first. */
  readonly entries: ConversationEntry[] = [];

  constructor(
    private readonly participants: Participant[],
    private readonly responders: InternalResponder[],
  ) {}

  /** Opens with the user's message and runs until `maxTurns`. */
  async start(openingMessage: string, maxTurns: number): Promise<void> {
    if (this.participants.length < MIN_PARTICIPANTS) {
      throw new Error(
        "At least two participants are required for a conversation",
      );
    }

    console.log("Starting conversation...");
    console.log(
      `Participants: ${this.participants.map(({ name }) => name).join(", ")}`,
    );
    await this.say(createEntry("user", openingMessage));
    await this.takeTurns(0, maxTurns);
  }

  /** Picks a saved conversation up and adds `additionalTurns`. */
  async resume(
    savedEntries: ConversationEntry[],
    topic: string,
    additionalTurns: number,
  ): Promise<void> {
    if (savedEntries.length === 0) {
      throw new Error("Conversation file contains no messages to continue.");
    }

    const entries = savedEntries.map((entry) => this.withSpeaker(entry));
    const previousTurns = entries.filter(({ speaker }) => speaker).length;
    if (previousTurns === entries.length) {
      this.entries.push(createOpening(topic, entries));
    }
    this.entries.push(...entries);

    console.log(
      `Loaded ${previousTurns} previous turns. Continuing for ${additionalTurns} more.`,
    );
    await this.takeTurns(previousTurns, previousTurns + additionalTurns);
  }

  /** Links a saved reply to the participant whose name it carries. */
  private withSpeaker(entry: ConversationEntry): ConversationEntry {
    if (entry.role === "user") return entry;
    const speaker = this.participants.find(({ name }) => name === entry.from);
    if (!speaker) {
      console.warn(
        `Warning: could not match participant for "${entry.from}". Treating as user message.`,
      );
    }
    return { ...entry, speaker };
  }

  private async takeTurns(firstTurn: number, maxTurns: number): Promise<void> {
    const deadline = Date.now() + DEFAULT_CONVERSATION_CONFIG.timeoutMs;

    for (let turn = firstTurn; turn < maxTurns; turn++) {
      if (Date.now() > deadline) {
        console.log("Conversation timed out");
        return;
      }
      try {
        await this.takeTurn(turn, maxTurns);
      } catch (error) {
        console.error(`Error in conversation: ${getErrorMessage(error)}`);
        return;
      }
    }
    console.log(`Conversation reached maximum turns (${maxTurns})`);
  }

  private async takeTurn(turn: number, maxTurns: number): Promise<void> {
    const speaker = this.participants[turn % this.participants.length];
    const systemPrompt = buildTurnPrompt({
      self: speaker,
      participants: this.participants,
      entries: this.entries,
      turn,
      maxTurns,
    });
    const reply = await requestReply(
      speaker,
      buildMessages(systemPrompt, speaker, this.participants, this.entries),
    );

    if (!reply.trim()) {
      console.log(
        `Participant ${speaker.name} provided empty response, skipping turn`,
      );
      return;
    }
    await this.say({
      ...createEntry("assistant", reply, speaker.name),
      speaker,
    });
  }

  /** Adds a message and lets the internal responders react to it. */
  private async say(entry: ConversationEntry): Promise<void> {
    await this.post(entry);

    for (const responder of this.responders) {
      try {
        if (!responder.shouldHandle(entry)) continue;
        const answer = await responder.handleMessage(entry);
        if (answer) {
          await this.post(createEntry("assistant", answer, responder.name));
        }
      } catch (error) {
        console.error(
          `Internal responder "${responder.name}" failed: ${getErrorMessage(error)}`,
        );
      }
    }
  }

  private async post(entry: ConversationEntry): Promise<void> {
    this.entries.push(entry);
    await postEntry(entry);
  }
}
