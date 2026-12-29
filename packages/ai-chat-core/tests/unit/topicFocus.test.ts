/**
 * Recency focus (issue #326): every prompt tells a model to stay on the
 * current topic and treat older messages and the digest as background, both
 * in the system prompt and in the turn note at the end.
 */

import { describe, expect, it } from "bun:test";
import type { AIRegistry } from "@/orchestrator/AIRegistry.js";
import { ContextManager } from "@/orchestrator/ContextManager.js";
import { ResponseGenerator } from "@/orchestrator/ResponseGenerator.js";
import { TRANSCRIPT } from "@/orchestrator/constants.js";
import type { IAIService, Message } from "@/types/index.js";
import type {
  ContextMessage,
  InteractionStrategy,
  InteractionStrategyDecision,
} from "@/types/orchestrator.js";
import type { OrchestratorAIService } from "@/utils/orchestrator/aiLookup.js";
import { createEnhancedSystemPrompt } from "@/utils/orchestrator/promptBuilder.js";
import { buildTurnInstruction } from "@/utils/orchestrator/turnInstruction.js";
import { buildTranscript } from "@/utils/orchestrator/transcript.js";

const FOCUS_GUIDELINE = "Stay on the current topic";
const BACKGROUND_GUIDELINE =
  "Older messages are background, not threads to revive";
const DIGEST_FRAMING =
  "This is background: raise a line only when it clearly matters to the current topic";
const DIGEST_LINE =
  "[2026-11-27 09:30] Ada: ring buffers and undefined behaviour";

const claude = {
  id: "anthropic_claude",
  name: "Claude",
  displayName: "Claude",
  alias: "claude",
  normalizedAlias: "claude",
};
const aiServices = new Map([[claude.id, claude]]);

const question: ContextMessage = {
  id: "q1",
  senderType: "user",
  sender: "Ada",
  displayName: "Ada",
  alias: "Ada",
  normalizedAlias: "ada",
  content: "Any more SELinux gotchas?",
};

const strategyOf = (
  type: InteractionStrategy,
  overrides: Partial<InteractionStrategyDecision> = {},
): InteractionStrategyDecision => ({
  type,
  weight: 1,
  shouldMention: false,
  targetAI: null,
  mentionHandle: null,
  mentionsCurrentAI: false,
  energy: "normal",
  windingDown: false,
  ...overrides,
});

describe("system prompt topic focus", () => {
  for (const isUserResponse of [true, false]) {
    const kind = isUserResponse ? "user" : "background";

    it(`tells a ${kind} reply to stay on the current topic, without a digest`, () => {
      const prompt = createEnhancedSystemPrompt(
        claude,
        [question],
        isUserResponse,
        aiServices,
      );

      expect(prompt).toContain(FOCUS_GUIDELINE);
      expect(prompt).toContain(BACKGROUND_GUIDELINE);
      expect(prompt).not.toContain(DIGEST_FRAMING);
    });

    it(`frames the digest as background for a ${kind} reply`, () => {
      const prompt = createEnhancedSystemPrompt(
        claude,
        [question],
        isUserResponse,
        aiServices,
        { conversationDigest: DIGEST_LINE },
      );

      expect(prompt).toContain(FOCUS_GUIDELINE);
      expect(prompt).toContain(BACKGROUND_GUIDELINE);
      // The framing sits right above the lines it describes
      expect(prompt).toContain(
        `${DIGEST_FRAMING}, and don't quote it verbatim:\n${DIGEST_LINE}`,
      );
    });
  }
});

describe("turn note topic focus", () => {
  const reactive: InteractionStrategy[] = [
    "agree-expand",
    "challenge",
    "redirect",
    "question",
    "direct",
  ];

  for (const type of reactive) {
    it(`reminds a "${type}" reply to stay on the current topic`, () => {
      const note = buildTurnInstruction(strategyOf(type), claude, question);

      expect(note).toContain(TRANSCRIPT.FOCUS_REMINDER);
    });
  }

  it("keeps the reminder when answering an @mention or winding down", () => {
    const mention = { ...question, mentionsNormalized: ["claude"] };

    expect(
      buildTurnInstruction(
        strategyOf("direct", { mentionsCurrentAI: true }),
        claude,
        mention,
      ),
    ).toContain(TRANSCRIPT.FOCUS_REMINDER);
    expect(
      buildTurnInstruction(
        strategyOf("agree-expand", { windingDown: true }),
        claude,
        question,
      ),
    ).toContain(TRANSCRIPT.FOCUS_REMINDER);
  });

  it("drops the reminder when reopening a quiet room on an earlier thread", () => {
    const note = buildTurnInstruction(strategyOf("reopen"), claude, null);

    expect(note).toContain("pick up a loose thread from earlier");
    expect(note).not.toContain(TRANSCRIPT.FOCUS_REMINDER);
  });

  it("lands at the very end of the prompt, just before the current time", () => {
    const note = buildTurnInstruction(strategyOf("direct"), claude, question);
    const transcript = buildTranscript(claude, [question], note);

    expect(transcript.at(-1)?.content).toContain(
      `${TRANSCRIPT.FOCUS_REMINDER} ${TRANSCRIPT.NO_LABEL_REMINDER}\nCurrent time: `,
    );
  });
});

describe("ResponseGenerator prompt focus", () => {
  // Window of 2, so the first of three messages falls into the digest
  const promptFor = async (isUserResponse: boolean): Promise<Message[]> => {
    const prompts: Message[][] = [];
    const service = {
      generateResponse: async (messages: Message[]) => {
        prompts.push(messages);
        return "Sure.";
      },
      getModel: () => "test-model",
    } as unknown as IAIService;
    const ai: OrchestratorAIService = { ...claude, isActive: true, service };
    const contextManager = new ContextManager(2);
    ["Ring buffers first.", "Now containers.", "Any SELinux gotchas?"].forEach(
      (content, index) =>
        contextManager.addMessage({
          id: `m${index}`,
          senderType: "user",
          sender: "Ada",
          displayName: "Ada",
          content,
          roomId: "default",
        }),
    );

    const generator = new ResponseGenerator({
      registry: { services: new Map([[ai.id, ai]]) } as unknown as AIRegistry,
      contextManager,
      emit: () => undefined,
      enqueueMessage: () => undefined,
      recordPrompt: () => undefined,
      onResponseComplete: () => undefined,
      canSpeak: () => true,
      claimTurn: () => true,
      getFatigue: () => 0,
      isDirectOnly: () => false,
      isPrivateGroup: () => false,
      getRoomAIs: () => [ai],
      getChatAssistantInfo: () => ({ available: false }),
      isVerbose: () => false,
    });

    await generator.generate(claude.id, "default", isUserResponse);
    expect(prompts).toHaveLength(1);
    return prompts[0];
  };

  for (const isUserResponse of [true, false]) {
    it(`sends the focus guidance with a ${isUserResponse ? "user" : "background"} reply`, async () => {
      const messages = await promptFor(isUserResponse);
      const [system] = messages;

      expect(system.role).toBe("system");
      expect(system.content).toContain(FOCUS_GUIDELINE);
      expect(system.content).toContain(DIGEST_FRAMING);
      expect(system.content).toContain("Ada: Ring buffers first.");
      expect(messages.at(-1)?.content).toContain(TRANSCRIPT.FOCUS_REMINDER);
    });
  }
});
