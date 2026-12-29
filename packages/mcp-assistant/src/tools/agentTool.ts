/** What a client-side tool is: its definition for the model and the code behind it. */
import type Anthropic from "@anthropic-ai/sdk";

import type { CodeSnippet } from "../codeSearch.js";

export type ToolDefinition = Anthropic.Beta.BetaTool;

export type ToolResult = {
  content: string;
  isError: boolean;
  /** Code chunks the tool returned - later matched against the answer for source links */
  snippets?: CodeSnippet[];
};

export type AgentTool = {
  definition: ToolDefinition;
  run: (input: unknown) => Promise<ToolResult>;
};

export const succeed = (content: string): ToolResult => ({
  content,
  isError: false,
});

/** An expected failure: a result the model reads and recovers from. */
export const fail = (content: string): ToolResult => ({
  content,
  isError: true,
});

/** A strict tool definition: every property is required, nothing extra allowed. */
export const defineTool = ({
  name,
  description,
  properties,
}: {
  name: string;
  /** Says WHEN to call the tool, not just what it does: the main signal the model picks by */
  description: string;
  properties: Record<string, object>;
}): ToolDefinition => ({
  name,
  description,
  input_schema: {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  },
  strict: true,
});

const readField = (input: unknown, field: string): unknown =>
  (input as Record<string, unknown> | null | undefined)?.[field];

/** The trimmed string in `field`, or "" when it's missing or not a string. */
export const readString = (input: unknown, field: string): string => {
  const value = readField(input, field);
  return typeof value === "string" ? value.trim() : "";
};

/** The non-blank strings in the array in `field`. */
export const readStrings = (input: unknown, field: string): string[] => {
  const value = readField(input, field);
  return Array.isArray(value)
    ? value.filter(
        (item): item is string =>
          typeof item === "string" && item.trim() !== "",
      )
    : [];
};

/** The positive integer in `field`, or null for anything else. */
export const readPositiveInteger = (
  input: unknown,
  field: string,
): number | null => {
  const value = readField(input, field);
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
};
