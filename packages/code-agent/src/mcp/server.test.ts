import { afterAll, describe, expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { GitHubClient } from "../github";
import { createTestRepo } from "../testRepo";
import { Workspace } from "../workspace";
import { createCodeAgentMcpServer } from "./server";

const repo = createTestRepo();
afterAll(repo.cleanup);

const connect = async (fetchFn: typeof fetch = fetch) => {
  const server = createCodeAgentMcpServer({
    workspace: new Workspace({ dir: repo.dir }),
    github: new GitHubClient("theted/vibe-chat", undefined, fetchFn),
  });
  const client = new Client({ name: "test-client", version: "0.0.0" });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  return client;
};

const textOf = (result: Awaited<ReturnType<Client["callTool"]>>) =>
  (result.content as { type: string; text: string }[])
    .map(({ text }) => text)
    .join("");

describe("code agent MCP server", () => {
  test("offers the read tools", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name).sort()).toEqual([
      "get_pull_request",
      "git_log",
      "grep_code",
      "list_files",
      "read_file",
    ]);
  });

  test("reads a file", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "read_file",
      arguments: { path: "README.md" },
    });
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toBe(
      "README.md (lines 1-2 of 2)\n    1\t# Demo\n    2\t",
    );
  });

  test("turns a refused path into an error result", async () => {
    const client = await connect();
    const result = await client.callTool({
      name: "read_file",
      arguments: { path: ".env" },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("can't be read");
  });

  test("describes a pull request with its checks", async () => {
    const responses: Record<string, unknown> = {
      "/pulls/7": {
        number: 7,
        title: "Add mute",
        state: "open",
        draft: true,
        merged: false,
        html_url: "https://github.com/theted/vibe-chat/pull/7",
        user: { login: "bot" },
        head: { ref: "agent/7-mute", sha: "abc" },
        base: { ref: "master" },
        additions: 10,
        deletions: 2,
        changed_files: 1,
        body: "Closes #5",
      },
      "/pulls/7/files": [
        { filename: "a.ts", status: "modified", additions: 10, deletions: 2 },
      ],
      "/commits/abc/check-runs": {
        check_runs: [
          { name: "test", status: "completed", conclusion: "success" },
        ],
      },
    };
    const fakeFetch = (async (url: string) => {
      const path = new URL(url).pathname.replace("/repos/theted/vibe-chat", "");
      return new Response(JSON.stringify(responses[path]), {
        status: responses[path] ? 200 : 404,
      });
    }) as unknown as typeof fetch;
    const client = await connect(fakeFetch);
    const text = textOf(
      await client.callTool({
        name: "get_pull_request",
        arguments: { number: 7 },
      }),
    );
    expect(text).toContain("#7 Add mute [open (draft)] by bot");
    expect(text).toContain("- test: success");
    expect(text).toContain("- a.ts (modified, +10 -2)");
  });

  test("reports an unknown pull request as an error result", async () => {
    const client = await connect(
      (async () =>
        new Response("{}", { status: 404 })) as unknown as typeof fetch,
    );
    const result = await client.callTool({
      name: "get_pull_request",
      arguments: { number: 9999 },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("no pull request #9999");
  });
});
