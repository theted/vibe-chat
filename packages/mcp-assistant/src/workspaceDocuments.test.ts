import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";

import {
  buildWorkspaceDocuments,
  computeWorkspaceFingerprint,
} from "./workspaceDocuments";

const rootDir = mkdtempSync(path.join(tmpdir(), "workspace-docs-"));
writeFileSync(
  path.join(rootDir, "Button.tsx"),
  'import React from "react";\nexport const Button = () => <button />;\n',
);
writeFileSync(path.join(rootDir, "emoji.md"), `a${"😀".repeat(20)}`);
writeFileSync(path.join(rootDir, "ignored.png"), "not text");

afterAll(() => rmSync(rootDir, { recursive: true, force: true }));

const options = {
  chunkSize: 1800,
  chunkOverlap: 300,
  embedderId: "openai/text-embedding-3-small",
};

describe("buildWorkspaceDocuments", () => {
  test("stores the metadata the live index was built with", async () => {
    const { documents } = await buildWorkspaceDocuments(rootDir, options);
    expect(documents.map(({ metadata }) => metadata)).toEqual([
      {
        relativePath: "Button.tsx",
        startLine: 1,
        endLine: 3,
        componentName: "Button",
        fileType: ".tsx",
        isReactComponent: true,
      },
      { relativePath: "emoji.md", startLine: 1, endLine: 1, fileType: ".md" },
    ]);
  });

  test("never leaves half a surrogate pair at a chunk edge", async () => {
    const { documents } = await buildWorkspaceDocuments(rootDir, {
      ...options,
      chunkSize: 10,
      chunkOverlap: 0,
    });
    const encoded = JSON.stringify(documents);
    expect(encoded).toContain("\uFFFD");
    expect(encoded).not.toContain("\\ud83d");
  });
});

describe("computeWorkspaceFingerprint", () => {
  // A different hash for the same files makes production rebuild its index:
  // only change this value together with INDEX_FORMAT_VERSION
  test("is stable for the same files and options", async () => {
    const fingerprint = await computeWorkspaceFingerprint(rootDir, options);
    expect(fingerprint).toBe(
      "f453b0393fd0d38a8ba70e8a5ff944d029560b56ca905b765f08a34c356ba2e1",
    );
    expect((await buildWorkspaceDocuments(rootDir, options)).fingerprint).toBe(
      fingerprint,
    );
  });

  test("changes with the embedder and the chunking", async () => {
    const fingerprints = await Promise.all(
      [
        options,
        { ...options, embedderId: "mistral/codestral-embed" },
        { ...options, chunkSize: 1000 },
      ].map((variant) => computeWorkspaceFingerprint(rootDir, variant)),
    );
    expect(new Set(fingerprints).size).toBe(3);
  });
});
