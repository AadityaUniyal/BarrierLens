const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async()=>{
 fs.mkdirSync('test-results/implementation',{recursive:true});
 const browser=await chromium.launch({headless:true});
 try {
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  const page=await context.newPage();
  for(const path of ['/','/login']) {
   await page.goto('http://localhost:3100'+path,{waitUntil:'networkidle'});
   const result=await new AxeBuilder({page}).analyze();
   console.log(JSON.stringify({path,violations:result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length}))}));
   assert.equal(result.violations.filter(v=>['serious','critical'].includes(v.impact)).length,0);
  }
  await page.goto('http://localhost:3100/');
  await page.getByRole('button',{name:'Next step'}).click();
  await page.getByRole('button',{name:'Next step'}).click();
  await page.getByRole('button',{name:'Next step'}).click();
  assert.match(await page.locator('#demo-caption').innerText(),/Focus returned to Email/);
  await page.getByRole('button',{name:'Show correction'}).click();
  for(let i=0;i<3;i++)await page.getByRole('button',{name:'Next step'}).click();
  assert.match(await page.locator('#demo-caption').innerText(),/order summary/);
  await page.screenshot({path:'test-results/implementation/landing-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:'test-results/implementation/landing-mobile.png',fullPage:true});
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollBehavior),'auto');
  await page.goto('http://localhost:3100/dashboard');
  assert.ok(page.url().endsWith('/login'));
  for(const path of ['/api/runs/list','/api/audit/00000000-0000-0000-0000-000000000000','/api/audit/status/00000000-0000-0000-0000-000000000000']) {
   const response=await context.request.get('http://localhost:3100'+path);assert.equal(response.status(),401); console.log(path+': unauthorized as expected');
  }
  const missing=await page.goto('http://localhost:3100/scorecard/not-a-real-run');assert.equal(missing.status(),404);
  console.log('Public UI, demo, reduced motion, mobile reflow and anonymous access checks passed.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
