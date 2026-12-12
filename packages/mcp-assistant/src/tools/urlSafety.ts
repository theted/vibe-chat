/**
 * SSRF guard for the browse tool. The server shares a Docker network with
 * Redis and Chroma and runs on EC2, so a model-chosen URL must never reach
 * private, loopback or link-local addresses (169.254.169.254 = instance
 * metadata). The checked address is also the one fetched (pinToAddress), so
 * DNS can't hand fetch() a different, private address after the check.
 */

import { lookup } from "dns/promises";
import { isIP } from "net";

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const BLOCKED_HOSTNAMES = new Set(["localhost", "metadata.google.internal"]);

// [network, prefix length] pairs
const BLOCKED_IPV4_RANGES: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local, incl. cloud metadata
  ["172.16.0.0", 12], // includes Docker bridge networks
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
];

const ipv4ToInt = (ip: string): number =>
  ip.split(".").reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;

const isBlockedIpv4 = (ip: string): boolean => {
  const value = ipv4ToInt(ip);
  return BLOCKED_IPV4_RANGES.some(([network, prefix]) => {
    const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
    return (value & mask) === (ipv4ToInt(network) & mask);
  });
};

const HEXTETS = 8;
const HEXTET_SIZE = 0x10000;

/**
 * The eight 16-bit groups of an IPv6 address, with "::" expanded and a
 * trailing dotted IPv4 (::ffff:1.2.3.4) folded into the last two groups.
 * Null when the address doesn't parse.
 */
const ipv6Hextets = (ip: string): number[] | null => {
  let address = ip;
  const dotted = address.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const value = ipv4ToInt(dotted[2]);
    address = `${dotted[1]}${(value >>> 16).toString(16)}:${(value & 0xffff).toString(16)}`;
  }
  const [head, tail, ...rest] = address.split("::");
  if (rest.length > 0) return null;
  const parse = (part: string) =>
    part ? part.split(":").map((group) => parseInt(group, 16)) : [];
  const front = parse(head);
  const back = tail === undefined ? [] : parse(tail);
  const missing = HEXTETS - front.length - back.length;
  if (tail === undefined ? missing !== 0 : missing < 1) return null;
  const groups = [...front, ...Array(missing).fill(0), ...back];
  return groups.every((group) => group >= 0 && group < HEXTET_SIZE)
    ? groups
    : null;
};

const hextetsToIpv4 = (high: number, low: number): string =>
  [high >>> 8, high & 0xff, low >>> 8, low & 0xff].join(".");

const isZero = (groups: number[]) => groups.every((group) => group === 0);

/**
 * The IPv4 address an IPv6 address carries, for the ranges whose traffic
 * ends up at that IPv4 address: IPv4-mapped (::ffff:0:0/96),
 * IPv4-compatible (::/96, which also covers :: and ::1), NAT64
 * (64:ff9b::/96) and 6to4 (2002::/16).
 */
const embeddedIpv4 = (groups: number[]): string | null => {
  const [g0, g1, , , , g5, g6, g7] = groups;
  if (isZero(groups.slice(0, 5)) && (g5 === 0xffff || g5 === 0)) {
    return hextetsToIpv4(g6, g7);
  }
  if (g0 === 0x64 && g1 === 0xff9b && isZero(groups.slice(2, 6))) {
    return hextetsToIpv4(g6, g7);
  }
  if (g0 === 0x2002) return hextetsToIpv4(groups[1], groups[2]);
  return null;
};

const isBlockedIpv6 = (ip: string): boolean => {
  const groups = ipv6Hextets(ip.toLowerCase());
  if (!groups) return true; // unparseable: don't guess

  const embedded = embeddedIpv4(groups);
  if (embedded) return isBlockedIpv4(embedded);

  const [g0, g1] = groups;
  return (
    (g0 & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (g0 & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (g0 & 0xff00) === 0xff00 || // multicast ff00::/8
    (g0 === 0x64 && g1 === 0xff9b) || // local-use NAT64 64:ff9b:1::/48
    (g0 === 0x2001 && g1 === 0) // Teredo 2001::/32 tunnels to IPv4
  );
};

export const isBlockedAddress = (ip: string): boolean =>
  isIP(ip) === 6 ? isBlockedIpv6(ip) : isBlockedIpv4(ip);

export class UnsafeUrlError extends Error {}

export type PublicTarget = {
  url: URL;
  /** Checked address to connect to, instead of letting fetch() resolve again */
  address: string;
};

const stripBrackets = (hostname: string): string =>
  hostname.replace(/^\[|\]$/g, "");

/** Throws UnsafeUrlError unless every address the host resolves to is public. */
export const resolvePublicTarget = async (
  rawUrl: string,
): Promise<PublicTarget> => {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UnsafeUrlError(`Not a valid absolute URL: ${rawUrl}`);
  }

  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new UnsafeUrlError(`Only http and https URLs can be browsed.`);
  }

  // URL keeps IPv6 literals bracketed: [::1]
  const hostname = stripBrackets(url.hostname).toLowerCase();
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith(".localhost")) {
    throw new UnsafeUrlError(`Refusing to browse internal host ${hostname}.`);
  }

  const addresses = isIP(hostname)
    ? [hostname]
    : (await lookup(hostname, { all: true })).map(({ address }) => address);

  if (addresses.length === 0 || addresses.some(isBlockedAddress)) {
    throw new UnsafeUrlError(
      `Refusing to browse ${hostname}: it resolves to a private or internal address.`,
    );
  }

  return { url, address: addresses[0] };
};

/**
 * A request that connects to the checked address but still speaks to the
 * original site: the URL carries the IP, Host names the site, and TLS keeps
 * the hostname for SNI and certificate verification. Without the pin, a
 * rebinding DNS server could answer the check with a public address and
 * fetch()'s own lookup with a private one.
 */
export const pinToAddress = ({ url, address }: PublicTarget) => {
  const pinned = new URL(url);
  pinned.hostname = isIP(address) === 6 ? `[${address}]` : address;
  const hostname = stripBrackets(url.hostname);
  const hasServerName = url.protocol === "https:" && !isIP(hostname);
  return {
    url: pinned.href,
    headers: { Host: url.host },
    // Bun's fetch() extension, verified to check the certificate against
    // serverName. Elsewhere it's ignored and the IP fails verification, so
    // HTTPS fails closed rather than unpinned.
    tls: hasServerName ? { serverName: hostname } : undefined,
  };
};
