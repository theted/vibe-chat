/**
 * @Chat's connection to the code-agent MCP server (packages/code-agent).
 * The tool list comes from the server, so new tools there reach @Chat
 * without changes here. A down server only costs @Chat those tools: it
 * answers without them and reconnects on a later question.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import type {
  AgentTool,
  ToolDefinition,
  ToolResult,
} from "../tools/agentTool.js";

export const CODE_AGENT_URL_ENV = "CODE_AGENT_URL";

// Don't hammer a server that is down; one question in this window skips it
const RECONNECT_BACKOFF_MS = 60_000;
const CODE_AGENT_TOOL_TIMEOUT_MS = 30_000;
// Shorter than the SDK's 60 s default, so a hung server doesn't stall @Chat
const CODE_AGENT_CONNECT_TIMEOUT_MS = 10_000;
const CLIENT_INFO = { name: "vibe-chat-assistant", version: "0.1.0" };

type McpTool = Awaited<ReturnType<Client["listTools"]>>["tools"][number];

const toDefinition = ({
  name,
  description,
  inputSchema,
}: McpTool): ToolDefinition => {
  const { $schema: _ignored, ...schema } = inputSchema as Record<
    string,
    unknown
  >;
  return {
    name,
    description: description ?? name,
    input_schema: schema as ToolDefinition["input_schema"],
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
  private tools: AgentTool[] | null = null;
  private connecting: Promise<AgentTool[]> | null = null;
  private lastFailureAt = Number.NEGATIVE_INFINITY;

  constructor(
    readonly url: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** The server's tools, connecting first if needed; none while it is unreachable. */
  async getTools(): Promise<AgentTool[]> {
    if (this.tools) return this.tools;
    if (this.now() - this.lastFailureAt < RECONNECT_BACKOFF_MS) return [];
    this.connecting ??= this.connect().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  private async connect(): Promise<AgentTool[]> {
    try {
      const client = new Client(CLIENT_INFO);
      await client.connect(
        new StreamableHTTPClientTransport(new URL(this.url)),
        { timeout: CODE_AGENT_CONNECT_TIMEOUT_MS },
      );
      const { tools } = await client.listTools(undefined, {
        timeout: CODE_AGENT_CONNECT_TIMEOUT_MS,
      });
      // Sorted by name: tools render first in the prompt, so a stable order
      // keeps the prompt-cache prefix
      const definitions = tools
        .map(toDefinition)
        .sort((a, b) => a.name.localeCompare(b.name));
      console.info(
        `[ChatAgent] Code agent connected: ${definitions.map(({ name }) => name).join(", ")}`,
      );
      this.tools = definitions.map((definition) => ({
        definition,
        run: (input) => this.call(client, definition.name, input),
      }));
      return this.tools;
    } catch (error) {
      this.lastFailureAt = this.now();
      console.warn(
        `[ChatAgent] Code agent at ${this.url} unreachable: ${(error as Error).message}`,
      );
      return [];
    }
  }

  private async call(
    client: Client,
    name: string,
    input: unknown,
  ): Promise<ToolResult> {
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
      this.tools = null;
      throw new Error(`code agent unavailable (${(error as Error).message})`);
    }
  }
}
