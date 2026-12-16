import assert from 'node:assert/strict';
import test from 'node:test';
import { crawlDelay, isAllowed, parseRobots } from '../../lib/barrierlens/corpus/robots';
import { assignSplits, siteKey } from '../../lib/barrierlens/corpus/split';

const UA = 'Mozilla/5.0 BarrierLens-Corpus/1.0';

test('robots: the most specific user-agent group applies, else *', () => {
  const robots = parseRobots(['User-agent: *', 'Disallow: /', '', 'User-agent: barrierlens', 'Disallow: /private'].join('\n'));
  assert.equal(isAllowed(robots, UA, '/docs'), true);
  assert.equal(isAllowed(robots, UA, '/private/x'), false);
  assert.equal(isAllowed(robots, 'SomeOtherBot', '/docs'), false);
});

test('robots: longest match wins, and allow wins a tie', () => {
  const robots = parseRobots(['User-agent: *', 'Disallow: /docs', 'Allow: /docs/public', 'Allow: /same', 'Disallow: /same'].join('\n'));
  assert.equal(isAllowed(robots, UA, '/docs/secret'), false);
  assert.equal(isAllowed(robots, UA, '/docs/public/page'), true);
  assert.equal(isAllowed(robots, UA, '/same'), true);
});

test('robots: * and $ patterns, empty disallow, comments and missing groups', () => {
  const robots = parseRobots(['# comment', 'User-agent: *', 'Disallow: /*.pdf$', 'Disallow: /search?', 'Disallow:'].join('\n'));
  assert.equal(isAllowed(robots, UA, '/a/report.pdf'), false);
  assert.equal(isAllowed(robots, UA, '/a/report.pdf?x=1'), true);
  assert.equal(isAllowed(robots, UA, '/search?q=1'), false);
  assert.equal(isAllowed(robots, UA, '/searching'), true);
  assert.equal(isAllowed(parseRobots(''), UA, '/anything'), true);
});

test('robots: consecutive user-agent lines share a group; crawl-delay is read', () => {
  const robots = parseRobots(['User-agent: a', 'User-agent: *', 'Crawl-delay: 4', 'Disallow: /x'].join('\n'));
  assert.equal(isAllowed(robots, UA, '/x'), false);
  assert.equal(crawlDelay(robots, UA), 4);
});

test('site keys group subdomains and handle multi-part suffixes', () => {
  assert.equal(siteKey('https://en.wikipedia.org/wiki/A'), 'wikipedia.org');
  assert.equal(siteKey('https://www.wikipedia.org/'), 'wikipedia.org');
  assert.equal(siteKey('https://design-system.service.gov.uk/components/'), 'service.gov.uk');
  assert.equal(siteKey('https://example.com'), 'example.com');
});

test('splits are deterministic, near 60/20/20, and frozen sites never move', () => {
  const sites = Array.from({ length: 25 }, (_, i) => `site${i}.org`);
  const first = assignSplits(sites);
  assert.deepEqual(assignSplits([...sites].reverse()), first);
  const counts = { train: 0, test: 0, holdout: 0 };
  for (const split of Object.values(first)) counts[split]++;
  assert.deepEqual(counts, { train: 15, test: 5, holdout: 5 });

  const grown = assignSplits([...sites, 'new1.org', 'new2.org', 'new3.org'], first);
  for (const site of sites) assert.equal(grown[site], first[site]);
  assert.equal(Object.keys(grown).length, 28);
});
