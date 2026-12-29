/**
 * Deliberately rudimentary HTML -> text: regexes, no DOM. Good enough to
 * hand a model the readable gist of a page; not a general HTML parser.
 */

export type PageLink = { text: string; url: string };

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  copy: "©",
};

const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const codePoint =
        entity[1].toLowerCase() === "x"
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      return Number.isFinite(codePoint) && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });

/*
 * The page is untrusted and parsed on the server's event loop, so nothing
 * here may rescan the rest of it from every unclosed "<": 200 kB of those
 * took seconds, a full page minutes.
 */

/**
 * Replaces matches that end in `terminator`, only searching up to its last
 * occurrence: nothing after that can be a complete match.
 */
const replaceEndingIn = (
  terminator: string,
  html: string,
  pattern: RegExp,
  replacement: string,
): string => {
  const last = html.lastIndexOf(terminator);
  if (last === -1) return html;
  const end = last + terminator.length;
  return html.slice(0, end).replace(pattern, replacement) + html.slice(end);
};

const replaceTags = (html: string, pattern: RegExp, replacement: string) =>
  replaceEndingIn(">", html, pattern, replacement);

type Element = {
  start: number;
  end: number;
  openTag: string;
  inner: string;
};

/**
 * Each element from an opening match (group 1 is its name) to the first
 * closing tag of that name. A name with no closer left is looked up only once.
 * An opening tag that `isWanted` turns down is skipped, its content is not.
 */
function* findElements(
  html: string,
  opening: RegExp,
  isWanted: (openTag: string) => boolean = () => true,
): Generator<Element> {
  const unclosed = new Set<string>();
  let consumed = 0;
  for (const match of html.matchAll(opening)) {
    const name = match[1].toLowerCase();
    if (match.index < consumed || unclosed.has(name)) continue;
    if (!isWanted(match[0])) continue;
    const closing = new RegExp(`</${name}>`, "gi");
    closing.lastIndex = match.index + match[0].length;
    const close = closing.exec(html);
    if (!close) {
      unclosed.add(name);
      continue;
    }
    consumed = closing.lastIndex;
    yield {
      start: match.index,
      end: consumed,
      openTag: match[0],
      inner: html.slice(match.index + match[0].length, close.index),
    };
  }
}

/** Opening tags, matched only where they can still be followed by a ">". */
const findTaggedElements = (
  html: string,
  opening: RegExp,
  isWanted?: (openTag: string) => boolean,
) => findElements(html.slice(0, html.lastIndexOf(">") + 1), opening, isWanted);

const removeElements = (html: string, opening: RegExp): string => {
  let kept = "";
  let from = 0;
  for (const { start, end } of findElements(html, opening)) {
    kept += `${html.slice(from, start)} `;
    from = end;
  }
  return kept + html.slice(from);
};

const stripTags = (html: string): string =>
  decodeEntities(replaceTags(html, /<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

// Elements whose content is never readable text
const NON_CONTENT_OPENING =
  /<(script|style|noscript|svg|template|iframe|head)\b/gi;
// Closed ones only: a script may merely mention "<!--"
const COMMENT = /<!--[\s\S]*?-->/g;
const BLOCK_BOUNDARY =
  /<\/?(p|div|section|article|main|header|footer|li|tr|h[1-6]|pre|blockquote|table|ul|ol)\b[^>]*>|<br\s*\/?>/gi;

export const extractTitle = (html: string): string | null => {
  const [title] = findTaggedElements(html, /<(title)[^>]*>/gi);
  return title ? stripTags(title.inner) || null : null;
};

export const htmlToText = (html: string): string => {
  const content = removeElements(
    replaceEndingIn("-->", html, COMMENT, " "),
    NON_CONTENT_OPENING,
  );
  const lines = replaceTags(content, BLOCK_BOUNDARY, "\n");
  return decodeEntities(replaceTags(lines, /<[^>]+>/g, " "))
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
};

const getHref = (openTag: string): string | undefined =>
  openTag.match(/\shref\s*=\s*["']([^"']+)["']/i)?.[1];

export const extractLinks = (
  html: string,
  baseUrl: URL,
  limit: number,
): PageLink[] => {
  const links: PageLink[] = [];
  const seen = new Set<string>();

  // An <a> without a link is skipped, not read up to the next </a>: that one
  // may close a real link inside or after it
  const anchors = findTaggedElements(html, /<(a)\s[^>]*>/gi, (openTag) =>
    Boolean(getHref(openTag)),
  );
  for (const { openTag, inner } of anchors) {
    if (links.length >= limit) break;
    const href = getHref(openTag);
    if (!href) continue;
    let resolved: URL;
    try {
      resolved = new URL(decodeEntities(href), baseUrl);
    } catch {
      continue;
    }
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      continue;
    }
    resolved.hash = "";
    const text = stripTags(inner);
    if (!text || seen.has(resolved.href)) continue;
    seen.add(resolved.href);
    links.push({ text, url: resolved.href });
  }
  return links;
};
