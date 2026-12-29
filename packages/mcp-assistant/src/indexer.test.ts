import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import type { Collection } from "chromadb";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";

import { CodeIndexStore } from "./codeIndexStore";
import { createWorkspaceIndexer } from "./indexer";

const rootDir = mkdtempSync(path.join(tmpdir(), "indexer-"));
writeFileSync(path.join(rootDir, "a.md"), "alpha");

/** Stands in for Chroma and records what the build did to it, in order. */
const stubStore = () => {
  const calls: string[] = [];
  const collection = {
    add: async () => {
      calls.push("add");
    },
    modify: async () => {
      calls.push("modify");
    },
  } as Partial<Collection> as Collection;
  const spies = [
    spyOn(CodeIndexStore.prototype, "assertReachable").mockResolvedValue(),
    spyOn(CodeIndexStore.prototype, "delete").mockImplementation(async () => {
      calls.push("delete");
      return true;
    }),
    spyOn(CodeIndexStore.prototype, "findOrCreate").mockResolvedValue(
      collection,
    ),
  ];
  return { calls, restore: () => spies.forEach((spy) => spy.mockRestore()) };
};

let store: ReturnType<typeof stubStore>;

afterEach(() => store.restore());
afterAll(() => rmSync(rootDir, { recursive: true, force: true }));

describe("buildEmbeddingStore", () => {
  test("keeps the old index when embedding fails", async () => {
    store = stubStore();
    const indexer = createWorkspaceIndexer({
      rootDir,
      embedder: {
        id: "test/model",
        embed: async () => {
          throw new Error("quota exceeded");
        },
      },
    });

    await expect(indexer.buildEmbeddingStore()).rejects.toThrow(
      "quota exceeded",
    );
    expect(store.calls).toEqual([]);
  });

  test("replaces it once every chunk is embedded", async () => {
    store = stubStore();
    const indexer = createWorkspaceIndexer({
      rootDir,
      embedder: {
        id: "test/model",
        embed: async (texts) => texts.map(() => [1]),
      },
    });

    await indexer.buildEmbeddingStore();
    expect(store.calls).toEqual(["delete", "add", "modify"]);
  });
});
