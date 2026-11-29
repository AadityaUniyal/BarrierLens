import { chromium } from 'playwright';
import path from 'path';

const ARTIFACT_DIR = path.resolve('C:/Users/HP/.gemini/antigravity/brain/227992c8-c0ed-4efb-8a24-3e17376f98dc');

async function capture() {
  console.log('Launching Chromium...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  });

  const page = await context.newPage();

  // 1. Landing Page Hero
  console.log('Navigating to http://localhost:3000...');
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const heroPath = path.join(ARTIFACT_DIR, 'landing_hero.png');
  await page.screenshot({ path: heroPath });
  console.log('Saved:', heroPath);

  // 2. Landing Page Stacking Cards
  await page.evaluate(() => window.scrollTo(0, 850));
  await page.waitForTimeout(600);
  const cardsPath = path.join(ARTIFACT_DIR, 'landing_cards.png');
  await page.screenshot({ path: cardsPath });
  console.log('Saved:', cardsPath);

  // 3. Dashboard Overview
  console.log('Navigating to http://localhost:3000/dashboard...');
  await page.goto('http://localhost:3000/dashboard', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const dashPath = path.join(ARTIFACT_DIR, 'dashboard_overview.png');
  await page.screenshot({ path: dashPath });
  console.log('Saved:', dashPath);

  // 4. Traversal Studio
  console.log('Navigating to http://localhost:3000/dashboard/studio...');
  await page.goto('http://localhost:3000/dashboard/studio', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const studioPath = path.join(ARTIFACT_DIR, 'traversal_studio.png');
  await page.screenshot({ path: studioPath });
  console.log('Saved:', studioPath);

  // 5. Issues Master-Detail
  console.log('Navigating to http://localhost:3000/dashboard/issues...');
  await page.goto('http://localhost:3000/dashboard/issues', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const issuesPath = path.join(ARTIFACT_DIR, 'issues_triage.png');
  await page.screenshot({ path: issuesPath });
  console.log('Saved:', issuesPath);

  await browser.close();
  console.log('All screenshots captured successfully.');
}

capture().catch((err) => {
  console.error('Capture error:', err);
  process.exit(1);
});
