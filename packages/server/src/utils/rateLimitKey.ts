/**
 * The key a client is rate limited under: IPv6 by its /64, the block a
 * network usually hands one client, and IPv4 (mapped or not) by address.
 */

const IPV6_GROUPS = 8;
const IPV6_PREFIX_GROUPS = 4;

const expandIpv6 = (address: string): string[] => {
  const [head, tail] = address.split("::");
  const headGroups = head ? head.split(":") : [];
  if (tail === undefined) return headGroups;
  const tailGroups = tail ? tail.split(":") : [];
  const missing = IPV6_GROUPS - headGroups.length - tailGroups.length;
  return [
    ...headGroups,
    ...Array<string>(Math.max(missing, 0)).fill("0"),
    ...tailGroups,
  ];
};

export const toRateLimitKey = (ip: string | null): string | null => {
  if (!ip) return ip;
  const address = ip.trim().toLowerCase().replace(/%.*$/, "");
  // "::ffff:203.0.113.7" and "203.0.113.7" are the same client
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address);
  if (mapped) return mapped[1];
  if (!address.includes(":")) return address;

  const prefix = expandIpv6(address)
    .slice(0, IPV6_PREFIX_GROUPS)
    .map((group) => Number.parseInt(group, 16).toString(16));
  return `${prefix.join(":")}::/64`;
};
