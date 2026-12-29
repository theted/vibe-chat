import { describe, it, expect } from "vitest";
import { AI_EMOJI_LOOKUP, AI_MENTION_MAPPINGS } from "@ai-chat/ai-configs";
import { DEFAULT_AI_PARTICIPANTS } from "@/config/aiParticipants";
import { SERVER_URL } from "./chat.ts";

const resolveParticipantEmoji = (alias: string): string => {
  const participant = DEFAULT_AI_PARTICIPANTS.find(
    (entry) => entry.alias === alias,
  );
  if (!participant) {
    throw new Error(`Missing AI participant alias: ${alias}`);
  }
  return participant.emoji;
};

describe("chat constants", () => {
  describe("SERVER_URL", () => {
    it("defaults to the local server", () => {
      expect(new URL(SERVER_URL).origin).toBe("http://localhost:3001");
    });
  });

  describe("AI_EMOJI_LOOKUP", () => {
    it("should contain entries for major AI providers", () => {
      const requiredProviders = [
        "claude",
        "gpt",
        "openai",
        "gemini",
        "grok",
        "mistral",
        "cohere",
        "perplexity",
        "qwen",
      ];
      requiredProviders.forEach((provider) => {
        expect(AI_EMOJI_LOOKUP).toHaveProperty(provider);
      });
    });

    // Derive expected emojis from the canonical mapping so these tests
    // survive flagship model updates without manual edits.
    it.each([
      ["claude", "claude"],
      ["anthropic", "claude"],
      ["gpt", "gpt"],
      ["openai", "gpt"],
      ["gpt4", "gpt4"],
      ["grok", "grok"],
      ["xai", "grok"],
      ["gemini", "gemini"],
      ["google", "gemini"],
      ["bard", "gemini"],
      ["kimi", "kimi"],
      ["moonshot", "kimi"],
      ["perplexity", "perplexity"],
      ["qwen", "qwen"],
    ])("shows %s with the emoji of the model @%s reaches", (key, alias) => {
      expect(AI_EMOJI_LOOKUP[key]).toBe(
        resolveParticipantEmoji(AI_MENTION_MAPPINGS[alias]),
      );
    });

    it("should map Cohere variants to anchor emoji", () => {
      expect(AI_EMOJI_LOOKUP.cohere).toBe("⚓");
      expect(AI_EMOJI_LOOKUP.command).toBe("⚓");
      // `commandr` is Command R itself, like `command-r`
      expect(AI_EMOJI_LOOKUP.commandr).toBe(AI_EMOJI_LOOKUP["command-r"]);
    });

    it("should map Mistral to tornado emoji", () => {
      expect(AI_EMOJI_LOOKUP.mistral).toBe("🌪️");
    });

    it("should map Z.AI variants to brightness emoji", () => {
      expect(AI_EMOJI_LOOKUP.zai).toBe("🔆");
      expect(AI_EMOJI_LOOKUP.z).toBe("🔆");
      expect(AI_EMOJI_LOOKUP["z.ai"]).toBe("🔆");
    });
  });

  describe("AI_MENTION_MAPPINGS", () => {
    it("should contain bare provider aliases for major AI providers", () => {
      const requiredAliases = [
        "claude",
        "gpt",
        "grok",
        "gemini",
        "cohere",
        "mistral",
        "perplexity",
        "qwen",
      ];
      requiredAliases.forEach((alias) => {
        expect(AI_MENTION_MAPPINGS).toHaveProperty(alias);
      });
    });

    it("should map provider aliases to active participant aliases", () => {
      // Flagship mappings must always point at a currently active participant —
      // this is the invariant that catches stale model updates.
      const activeAliases = DEFAULT_AI_PARTICIPANTS.filter(
        (participant) => participant.status === "active",
      ).map((participant) => participant.alias);

      [
        "claude",
        "anthropic",
        "gpt",
        "openai",
        "grok",
        "xai",
        "gemini",
        "google",
      ].forEach((alias) => {
        expect(activeAliases).toContain(AI_MENTION_MAPPINGS[alias]);
      });
    });

    it("should keep provider alias pairs in sync", () => {
      expect(AI_MENTION_MAPPINGS.anthropic).toBe(AI_MENTION_MAPPINGS.claude);
      expect(AI_MENTION_MAPPINGS.openai).toBe(AI_MENTION_MAPPINGS.gpt);
      expect(AI_MENTION_MAPPINGS.chatgpt).toBe(AI_MENTION_MAPPINGS.gpt);
      expect(AI_MENTION_MAPPINGS.xai).toBe(AI_MENTION_MAPPINGS.grok);
      expect(AI_MENTION_MAPPINGS.google).toBe(AI_MENTION_MAPPINGS.gemini);
      expect(AI_MENTION_MAPPINGS.bard).toBe(AI_MENTION_MAPPINGS.gemini);
      // GPT-4o is parked ahead of its 2027-01-14 shutdown
      expect(AI_MENTION_MAPPINGS.gpt4).toBe("gpt-6-luna");
      expect(AI_MENTION_MAPPINGS["gpt-4"]).toBe("gpt-6-luna");
    });

    it("should map Cohere aliases to cohere", () => {
      expect(AI_MENTION_MAPPINGS.command).toBe("cohere");
      expect(AI_MENTION_MAPPINGS.commandr).toBe("command-r");
      expect(AI_MENTION_MAPPINGS.cohere).toBe("cohere");
    });

    it("should map Mistral correctly", () => {
      expect(AI_MENTION_MAPPINGS.mistral).toBe("mistral");
    });

    it("should map Z.AI aliases to z.ai", () => {
      expect(AI_MENTION_MAPPINGS["z.ai"]).toBe("z.ai");
      expect(AI_MENTION_MAPPINGS.z).toBe("z.ai");
      expect(AI_MENTION_MAPPINGS.zai).toBe("z.ai");
    });

    it("should have all lowercase keys", () => {
      Object.keys(AI_MENTION_MAPPINGS).forEach((key) => {
        expect(key).toBe(key.toLowerCase());
      });
    });
  });

  describe("constants integration", () => {
    it("should have corresponding emoji for each mention mapping", () => {
      const uniqueMappings = [...new Set(Object.values(AI_MENTION_MAPPINGS))];
      uniqueMappings.forEach((mapping) => {
        const normalized = mapping.toLowerCase().replace(/[^a-z0-9]/g, "");
        const hasCorrespondingEmoji = Object.keys(AI_EMOJI_LOOKUP).some(
          (emojiKey) => {
            const normalizedKey = emojiKey
              .toLowerCase()
              .replace(/[^a-z0-9]/g, "");
            return (
              normalized.includes(normalizedKey) ||
              normalizedKey.includes(normalized)
            );
          },
        );
        expect(hasCorrespondingEmoji).toBe(true);
      });
    });

    it("should not have empty or null values", () => {
      Object.values(AI_EMOJI_LOOKUP).forEach((value) => {
        expect(value).toBeTruthy();
      });
      Object.values(AI_MENTION_MAPPINGS).forEach((value) => {
        expect(value).toBeTruthy();
      });
    });
  });
});
