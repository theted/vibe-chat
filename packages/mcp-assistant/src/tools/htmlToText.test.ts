import { describe, expect, test } from "bun:test";

import { extractLinks, extractTitle, htmlToText } from "./htmlToText";

const PAGE = `<!doctype html>
<html><head><title>Docs &amp; Guides</title><style>body { color: red }</style></head>
<body>
  <script>alert("never shown")</script>
  <h1>Getting&nbsp;started</h1>
  <p>Install with <code>bun add chromadb</code> &#8212; then run it.</p>
  <!-- hidden comment -->
  <a href="/guide#intro">Guide</a>
  <a href="https://example.org/api">API <b>reference</b></a>
  <a href="/guide">Guide again</a>
  <a href="mailto:team@example.com">Mail</a>
</body></html>`;

describe("htmlToText", () => {
  test("keeps the page when a script only mentions an opening comment", () => {
    const html = '<script>const open = "<!--";</script><p>Still here</p>';

    expect(htmlToText(html)).toBe("Still here");
  });

  test("keeps readable text and drops scripts, styles and comments", () => {
    const text = htmlToText(PAGE);
    expect(text).toContain("Getting started");
    expect(text).toContain("Install with bun add chromadb — then run it.");
    expect(text).not.toContain("alert");
    expect(text).not.toContain("color: red");
    expect(text).not.toContain("hidden comment");
  });

  test("decodes the title", () => {
    expect(extractTitle(PAGE)).toBe("Docs & Guides");
  });
});

describe("extractLinks", () => {
  test("resolves relative links, drops fragments, duplicates and non-http", () => {
    const links = extractLinks(
      PAGE,
      new URL("https://docs.example.com/start"),
      10,
    );
    expect(links).toEqual([
      { text: "Guide", url: "https://docs.example.com/guide" },
      { text: "API reference", url: "https://example.org/api" },
    ]);
  });

  test("respects the limit", () => {
    expect(
      extractLinks(PAGE, new URL("https://docs.example.com/"), 1),
    ).toHaveLength(1);
  });

  test.each([
    ["an unclosed anchor", '<a name="top">Top <a href="/one">One</a>'],
    ["a custom element", '<a-card><a href="/one">One</a></a-card>'],
    ["a data-href", '<a data-href="/bad" href="/one">One</a>'],
  ])("finds the real link next to %s", (_case, html) => {
    expect(extractLinks(html, new URL("https://example.com"), 25)).toEqual([
      { text: "One", url: "https://example.com/one" },
    ]);
  });
});

// browse parses up to 2 MB on the server's event loop, so a page of unclosed
// tags must not make the parser rescan the rest of it from every "<"
describe("hostile pages", () => {
  const SIZE = 200_000;
  const MAX_PARSE_MS = 1_000;

  for (const unit of [
    "<",
    "<!--",
    "<script ",
    "<a ",
    "<a x>",
    "<title>",
    "a <p ",
  ]) {
    test(`parses a page of repeated ${JSON.stringify(unit)} quickly`, () => {
      const html = unit.repeat(Math.ceil(SIZE / unit.length));
      const startedAt = performance.now();
      htmlToText(html);
      extractTitle(html);
      extractLinks(html, new URL("https://example.com"), 25);
      expect(performance.now() - startedAt).toBeLessThan(MAX_PARSE_MS);
    }, 60_000);
  }
});
