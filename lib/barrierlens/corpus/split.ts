import { createHash } from 'node:crypto';

/**
 * Split the corpus by site, not by element or page. Pages from one site share templates and
 * components, so a random split would put near-duplicates on both sides and inflate scores.
 *
 * - `train` is used to fit models, `test` to choose between them during development.
 * - `holdout` is looked at once, for the final reported numbers.
 *
 * The site key is the registrable domain, so en.wikipedia.org and www.wikipedia.org share a split.
 * The suffix list below covers the multi-part suffixes in the corpus; it is not the full Public
 * Suffix List.
 */
export type Split = 'train' | 'test' | 'holdout';

const MULTI_PART_SUFFIXES = new Set(['co.uk', 'gov.uk', 'org.uk', 'ac.uk', 'com.au', 'gov.au', 'org.au', 'co.in', 'gov.in', 'ac.in', 'co.jp', 'go.jp', 'co.nz', 'govt.nz', 'gc.ca']);

export function siteKey(url: string): string {
  const host = new URL(url).hostname.toLowerCase().replace(/\.$/, '');
  const labels = host.split('.');
  if (labels.length <= 2) return host;
  const lastTwo = labels.slice(-2).join('.');
  return MULTI_PART_SUFFIXES.has(lastTwo) ? labels.slice(-3).join('.') : lastTwo;
}

function rank(site: string): string {
  return createHash('sha256').update(`barrierlens-corpus:${site}`).digest('hex');
}

/**
 * Assign sites to splits: order by a hash of the site (deterministic, unrelated to the site's name),
 * then cut at 60% / 20% / 20%. Sites already in `frozen` keep their split, so adding a site later
 * never moves an existing one; new sites go to the split furthest below its target share.
 */
export function assignSplits(sites: string[], frozen: Record<string, Split> = {}): Record<string, Split> {
  const unique = [...new Set(sites)];
  const result: Record<string, Split> = {};
  const fresh = unique.filter((site) => !frozen[site]).sort((a, b) => rank(a).localeCompare(rank(b)));
  for (const site of unique) if (frozen[site]) result[site] = frozen[site];

  const target: Record<Split, number> = { train: 0.6, test: 0.2, holdout: 0.2 };
  if (Object.keys(result).length === 0) {
    const n = fresh.length;
    const trainEnd = Math.round(n * target.train);
    const testEnd = trainEnd + Math.round(n * target.test);
    fresh.forEach((site, i) => (result[site] = i < trainEnd ? 'train' : i < testEnd ? 'test' : 'holdout'));
    return result;
  }
  for (const site of fresh) {
    const total = Object.keys(result).length + 1;
    const counts = { train: 0, test: 0, holdout: 0 } as Record<Split, number>;
    for (const split of Object.values(result)) counts[split]++;
    const deficit = (split: Split) => target[split] * total - counts[split];
    result[site] = (['train', 'test', 'holdout'] as Split[]).reduce((best, split) => (deficit(split) > deficit(best) ? split : best));
  }
  return result;
}

export interface CorpusPage {
  url: string;
  kind?: string;
  kit?: string;
  /** Overrides the site key when several domains share one design system. */
  group?: string;
}

export function splitGroup(page: CorpusPage): string {
  return page.group ?? siteKey(page.url);
}
