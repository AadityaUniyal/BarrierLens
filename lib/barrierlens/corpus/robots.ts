/**
 * robots.txt matching as specified in RFC 9309, for the corpus crawler.
 *
 * - The group for the most specific matching user agent applies; otherwise the `*` group; otherwise
 *   everything is allowed. Groups with the same user agent are merged.
 * - Within a group the longest matching rule wins; on a tie, `allow` wins.
 * - `*` matches any run of characters and a trailing `$` anchors the end of the path.
 */
export interface RobotsRule {
  allow: boolean;
  pattern: string;
}

export interface RobotsGroups {
  groups: Map<string, RobotsRule[]>;
  crawlDelaySeconds: Map<string, number>;
}

export function parseRobots(text: string): RobotsGroups {
  const groups = new Map<string, RobotsRule[]>();
  const crawlDelaySeconds = new Map<string, number>();
  let agents: string[] = [];
  let lastWasAgent = false;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (key === 'user-agent') {
      // Consecutive user-agent lines share one group; a user-agent after rules starts a new one.
      if (!lastWasAgent) agents = [];
      const agent = value.toLowerCase();
      agents.push(agent);
      if (!groups.has(agent)) groups.set(agent, []);
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!agents.length) continue;
    if (key === 'allow' || key === 'disallow') {
      // An empty disallow means "allow everything" and adds no rule.
      if (!value) continue;
      for (const agent of agents) groups.get(agent)!.push({ allow: key === 'allow', pattern: value });
    } else if (key === 'crawl-delay') {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0) for (const agent of agents) crawlDelaySeconds.set(agent, seconds);
    }
  }
  return { groups, crawlDelaySeconds };
}

/** The group key that applies to `userAgent`: the longest group name it contains, else `*`. */
function groupFor(robots: RobotsGroups, userAgent: string): string | null {
  const ua = userAgent.toLowerCase();
  let best: string | null = null;
  for (const agent of robots.groups.keys()) {
    if (agent !== '*' && ua.includes(agent) && (!best || agent.length > best.length)) best = agent;
  }
  if (best) return best;
  return robots.groups.has('*') ? '*' : null;
}

function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const regex = body
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${regex}${anchored ? '$' : ''}`).test(path);
}

export function isAllowed(robots: RobotsGroups, userAgent: string, pathWithQuery: string): boolean {
  const group = groupFor(robots, userAgent);
  if (!group) return true;
  let best: RobotsRule | null = null;
  for (const rule of robots.groups.get(group)!) {
    if (!matches(rule.pattern, pathWithQuery)) continue;
    if (!best || rule.pattern.length > best.pattern.length || (rule.pattern.length === best.pattern.length && rule.allow)) best = rule;
  }
  return best ? best.allow : true;
}

export function crawlDelay(robots: RobotsGroups, userAgent: string): number | undefined {
  const group = groupFor(robots, userAgent);
  return group ? robots.crawlDelaySeconds.get(group) : undefined;
}
