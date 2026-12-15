import assert from 'node:assert/strict';
import {DomainCrawler} from '../lib/barrierlens/crawler/domain-crawler';

async function main() {
  const crawler = new DomainCrawler();
  await assert.rejects(crawler.crawlDomain('http://127.0.0.1/private'), /blocked|private/i);

  const originalFetch = globalThis.fetch;
  const requested: string[] = [];
  try {
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requested.push(url);
      assert.equal(init?.redirect, 'manual');
      return new Response(null, {status: 302, headers: {location: 'http://127.0.0.1/private'}});
    };
    const profile = await crawler.crawlDomain('https://example.com', 2);
    assert.ok(requested.length > 0);
    assert.ok(requested.every((url) => new URL(url).hostname === 'example.com'));
    assert.equal(profile.routes[0].statusCode, 0);
    console.log('PASS crawler rejects private entry and redirect without fetching private destination');

    requested.length = 0;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      requested.push(String(input));
      assert.equal(init?.redirect, 'manual');
      return new Response(null, {status: 302, headers: {location: 'https://other.example.org/elsewhere'}});
    };
    await crawler.crawlDomain('https://example.com', 2);
    assert.ok(requested.every((url) => new URL(url).hostname === 'example.com'));
    console.log('PASS crawler refuses cross-origin redirect');
  } finally {
    globalThis.fetch = originalFetch;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
