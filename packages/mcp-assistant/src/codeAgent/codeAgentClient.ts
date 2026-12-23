/**
 * @Chat's connection to the code-agent MCP server (packages/code-agent).
 * The tool list comes from the server, so new tools there reach @Chat
 * without changes here. A down server only costs @Chat those tools: it
 * answers without them and reconnects on a later question.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export const CODE_AGENT_URL_ENV = "CODE_AGENT_URL";

// Don't hammer a server that is down; one question in this window skips it
const RECONNECT_BACKOFF_MS = 60_000;
const CODE_AGENT_TOOL_TIMEOUT_MS = 30_000;
// Shorter than the SDK's 60 s default, so a hung server doesn't stall @Chat
const CODE_AGENT_CONNECT_TIMEOUT_MS = 10_000;
const CLIENT_INFO = { name: "vibe-chat-assistant", version: "0.1.0" };

type BetaTool = Anthropic.Beta.BetaTool;

export type CodeAgentToolResult = { content: string; isError: boolean };

/** What one @Chat run gets: the tool definitions and a way to call them. */
export type CodeAgentToolset = {
  tools: BetaTool[];
  call: (name: string, input: unknown) => Promise<CodeAgentToolResult>;
};

type McpTool = Awaited<ReturnType<Client["listTools"]>>["tools"][number];

/**
 * MCP tool -> Anthropic tool. Sorted by name by the caller: tools render
 * first in the prompt, so a stable order keeps the prompt-cache prefix.
 */
export const toAnthropicTool = ({
  name,
  description,
  inputSchema,
}: McpTool): BetaTool => {
  const { $schema: _ignored, ...schema } = inputSchema as Record<
    string,
    unknown
  >;
  return {
    name,
    description: description ?? name,
    input_schema: schema as BetaTool["input_schema"],
  };
};

const textOf = (content: unknown): string =>
  Array.isArray(content)
    ? content
        .flatMap((block) =>
          block?.type === "text" ? [String(block.text)] : [],
        )
        .join("\n")
    : "";

export class CodeAgentClient {
  private toolset: CodeAgentToolset | null = null;
  private connecting: Promise<CodeAgentToolset | null> | null = null;
  private lastFailureAt = Number.NEGATIVE_INFINITY;

  constructor(
    readonly url: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** The toolset, connecting first if needed; null while the server is unreachable. */
  async getToolset(): Promise<CodeAgentToolset | null> {
    if (this.toolset) return this.toolset;
    if (this.now() - this.lastFailureAt < RECONNECT_BACKOFF_MS) return null;
    this.connecting ??= this.connect().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  private async connect(): Promise<CodeAgentToolset | null> {
    try {
      const client = new Client(CLIENT_INFO);
      await client.connect(
        new StreamableHTTPClientTransport(new URL(this.url)),
        { timeout: CODE_AGENT_CONNECT_TIMEOUT_MS },
      );
      const { tools } = await client.listTools(undefined, {
        timeout: CODE_AGENT_CONNECT_TIMEOUT_MS,
      });
      const definitions = tools
        .map(toAnthropicTool)
        .sort((a, b) => a.name.localeCompare(b.name));
      this.toolset = {
        tools: definitions,
        call: (name, input) => this.call(client, name, input),
      };
      console.info(
        `[ChatAgent] Code agent connected: ${definitions.map(({ name }) => name).join(", ")}`,
      );
      return this.toolset;
    } catch (error) {
      this.lastFailureAt = this.now();
      console.warn(
        `[ChatAgent] Code agent at ${this.url} unreachable: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private async call(
    client: Client,
    name: string,
    input: unknown,
  ): Promise<CodeAgentToolResult> {
    try {
      const result = await client.callTool(
        { name, arguments: (input ?? {}) as Record<string, unknown> },
        undefined,
        { timeout: CODE_AGENT_TOOL_TIMEOUT_MS },
      );
      return {
        content: textOf(result.content) || "(empty result)",
        isError: Boolean(result.isError),
      };
    } catch (error) {
      // Connection lost (container restarted): reconnect on the next question
      this.toolset = null;
      throw new Error(`code agent unavailable (${(error as Error).message})`);
    }
  }
}
