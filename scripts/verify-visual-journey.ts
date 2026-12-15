import {chromium,Page} from 'playwright';
import {sql} from '../lib/supabase/db';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {processNextJob} from '../lib/barrierlens/worker/job-runner';
import AxeBuilder from '@axe-core/playwright';
async function showSignup(page:Page) {
 for(let attempt=0;attempt<5;attempt++) {
  if(await page.getByLabel('Name').isVisible().catch(()=>false)) return;
  await page.getByRole('button',{name:'New here? Create an account'}).click();
  if(await page.getByLabel('Name').waitFor({timeout:1500}).then(()=>true).catch(()=>false)) return;
 }
 throw new Error('Signup form did not become interactive');
}
(async()=>{
 const tag=randomUUID(), email=`visual-${tag}@example.invalid`, outsiderEmail=`outsider-${tag}@example.invalid`, password=`Bl!${randomUUID()}9`;
 let userId='', otherId='', browser;
 try {
  browser=await chromium.launch({headless:true});
  const ownerContext=await browser.newContext({viewport:{width:1440,height:960}});
  const page=await ownerContext.newPage();
  await page.goto('http://localhost:3000/login',{waitUntil:'domcontentloaded',timeout:60000});
  await showSignup(page);
  await page.getByLabel('Name').fill('Visual verification');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.getByRole('button',{name:/Create account/}).click();
  await page.waitForURL('**/dashboard',{waitUntil:'domcontentloaded',timeout:60000});
  const [account]=await sql`SELECT id FROM "user" WHERE email=${email}`;assert.ok(account);userId=account.id;
  console.log('PASS signup and dashboard');
  const cancelledRequest=await page.context().request.post('http://localhost:3000/api/audit/enqueue',
    {data:{targetUrl:'https://example.com',goal:'Cancellation event verification',maxSteps:4}});
  assert.equal(cancelledRequest.status(),200);
  const cancelledJobId=(await cancelledRequest.json()).jobId;
  const cancelResponse=await page.context().request.post('http://localhost:3000/api/audit/cancel',
    {data:{jobId:cancelledJobId}});
  assert.equal(cancelResponse.status(),200);
  const cancelledEventsResponse=await page.context().request.get(`http://localhost:3000/api/audit/events/${cancelledJobId}`,{timeout:90000});
  assert.equal(cancelledEventsResponse.status(),200);
  assert.deepEqual((await cancelledEventsResponse.json()).events.map((event:{type:string})=>event.type),['queued','cancelled']);
  console.log('PASS queued audit cancellation event');
  const keyResponse=await page.context().request.post('http://localhost:3000/api/integrations/api-keys',{data:{name:'Visual read-only key',scopes:['audits:read']}});
  assert.equal(keyResponse.status(),201);
  const createdKey=(await keyResponse.json()).key;
  const scopedWrite=await page.context().request.post('http://localhost:3000/api/findings/triage',{
    headers:{authorization:`Bearer ${createdKey.secretKey}`},data:{findingId:randomUUID(),label:'accepted'}
  });
  assert.equal(scopedWrite.status(),401,'read-only key must not inherit write access from session cookie');
  const revokeKey=await page.context().request.delete(`http://localhost:3000/api/integrations/api-keys?id=${createdKey.id}`);
  assert.equal(revokeKey.status(),200);
  await page.goto('http://localhost:3000/dashboard/settings',{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByLabel('Endpoint URL').fill('https://example.com/hook');
  await page.getByRole('button',{name:'Add webhook'}).click();
  await page.getByRole('heading',{name:'Save the signing secret.'}).waitFor();
  const [hook]=await sql`SELECT id,secret,active FROM webhooks WHERE user_id=${userId} AND url='https://example.com/hook'`;
  assert.ok(hook?.id && hook?.secret);
  const hookList=await page.context().request.get('http://localhost:3000/api/integrations/webhooks');
  assert.equal(hookList.status(),200);
  assert.equal((await hookList.text()).includes(hook.secret),false,'list must not reveal signing secret');
  assert.equal((await page.context().request.post('http://localhost:3000/api/integrations/webhooks',
    {data:{url:'https://example.com/hook',events:['audit.completed']}})).status(),409);
  assert.equal((await page.context().request.post('http://localhost:3000/api/integrations/webhooks',
    {data:{url:'http://127.0.0.1/hook',events:['audit.completed']}})).status(),400);
  await page.getByRole('button',{name:'Pause'}).click();
  await page.getByRole('button',{name:'Resume'}).waitFor();
  assert.equal((await sql`SELECT active FROM webhooks WHERE id=${hook.id}`)[0].active,false);
  await page.getByRole('button',{name:'Resume'}).click();
  await page.getByRole('button',{name:'Pause'}).waitFor();
  assert.equal((await sql`SELECT active FROM webhooks WHERE id=${hook.id}`)[0].active,true);
  console.log('PASS webhook setup and pause/resume');
  await page.goto('http://localhost:3000/dashboard/targets',{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByLabel('Name').fill('Visual staging target');
  await page.getByLabel('Website origin').fill('https://example.com');
  await page.getByRole('button',{name:'Save target'}).click();
  await page.getByRole('heading',{name:'Visual staging target'}).waitFor();
  const [target]=await sql`SELECT id,origin FROM websites WHERE user_id=${userId} AND name='Visual staging target'`;
  assert.equal(target.origin,'https://example.com'); assert.ok(target.id);
  await page.getByRole('button',{name:'Edit'}).click();
  await page.getByLabel('Target name').fill('Visual development target');
  await page.getByLabel('Environment').last().selectOption('development');
  await page.getByRole('button',{name:'Save changes'}).click();
  await page.getByRole('heading',{name:'Visual development target'}).waitFor();
  const [updatedTarget]=await sql`SELECT name,environment FROM websites WHERE id=${target.id} AND user_id=${userId}`;
  assert.equal(updatedTarget.environment,'development');
  await page.getByRole('link',{name:'Audit Visual development target'}).click();
  await page.waitForURL('**/dashboard/audits/new?url=*',{waitUntil:'domcontentloaded',timeout:60000});
  assert.equal(await page.getByLabel('Website URL').inputValue(),'https://example.com');
  console.log('PASS saved target prefills new audit');
  await page.getByLabel('What should a user be able to do?').fill('Reach the example domain heading using keyboard');
  await page.getByRole('checkbox').check();
  await page.getByRole('button',{name:/Run keyboard audit/}).click();
  await page.waitForURL('**/dashboard/jobs/*',{waitUntil:'domcontentloaded',timeout:60000});
  const jobId=new URL(page.url()).pathname.split('/').pop(); assert.ok(jobId);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{level:1,name:'Reach the example domain heading using keyboard'}).waitFor({timeout:30000});
  await page.getByText('example.com',{exact:true}).first().waitFor();
  // Live progress arrives over Server-Sent Events, not polling.
  await page.locator('[data-transport="stream"]').waitFor({timeout:20000});
  console.log('PASS job page streams progress over SSE');
  console.log('PASS queue request',jobId);
  const outcome=await processNextJob(jobId); assert.equal(outcome.status,'completed');
  const [finishedJob]=await sql`SELECT status,payload FROM jobs WHERE id=${jobId}`;
  assert.equal(finishedJob.status,'completed');
  assert.equal(finishedJob.payload.result_id,outcome.runId);
  const [saved]=await sql`SELECT payload,user_id FROM runs WHERE id=${outcome.runId}`;
  assert.equal(saved.user_id,userId);assert.equal(saved.payload.id,outcome.runId);
  assert.equal(saved.payload.websiteId,target.id);
  assert.equal(finishedJob.payload.progress.filter((event:{type:string})=>event.type==='step').length,saved.payload.steps.length);
  const progressResponse=await page.context().request.get(`http://localhost:3000/api/audit/status/${jobId}`);
  assert.equal(progressResponse.status(),200);
  const statusPayload=await progressResponse.json();
  assert.deepEqual(statusPayload.progress,finishedJob.payload.progress);
  assert.equal(statusPayload.progressCounts.steps,saved.payload.steps.length);
  assert.equal(statusPayload.progressCounts.findings,saved.payload.findings.length);
  const eventResponse=await page.context().request.get(`http://localhost:3000/api/audit/events/${jobId}`,{timeout:90000});
  assert.equal(eventResponse.status(),200);
  const eventPage=await eventResponse.json();
  assert.equal(eventPage.events[0].type,'queued');
  assert.equal(eventPage.events.at(-1).type,'completed');
  assert.equal(eventPage.events.filter((event:{type:string})=>event.type==='step').length,saved.payload.steps.length);
  assert.equal(eventPage.events.filter((event:{type:string})=>event.type==='finding').length,saved.payload.findings.length);
  const replay=await page.context().request.get(`http://localhost:3000/api/audit/events/${jobId}?after=${eventPage.events[0].seq}`,{timeout:90000});
  assert.equal(replay.status(),200);
  assert.equal((await replay.json()).events.length,eventPage.events.length-1);
  const [linked]=await sql`SELECT f.site_id,f.goal_text FROM runs r JOIN flows f ON f.id=r.flow_id WHERE r.id=${outcome.runId}`;
  assert.equal(linked.site_id,target.id);
  assert.equal(linked.goal_text,'Reach the example domain heading using keyboard');
  const ownerHistory=await page.context().request.get('http://localhost:3000/api/runs/list');
  assert.equal(ownerHistory.status(),200);
  const listedRun=(await ownerHistory.json()).runs.find((run:{id:string})=>run.id===outcome.runId);
  assert.equal(listedRun?.target_name,'Visual development target');
  assert.equal(listedRun?.target_environment,'development');
  const outbox=await sql`SELECT id FROM jobs WHERE type='dispatch_webhooks' AND payload->>'userId'=${userId} AND payload->'eventData'->>'runId'=${String(outcome.runId)}`;
  assert.equal(outbox.length,1);
  console.log('PASS completion event committed with run');
  console.log('PASS worker and database',JSON.stringify({steps:saved.payload.steps.length,findings:saved.payload.findings.length}));
  await page.waitForURL('**/dashboard/runs/*',{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('heading',{name:'Journey timeline'}).waitFor();
  assert.equal(await page.locator('.journey-steps li').count(),saved.payload.steps.length);
  console.log('PASS frontend reflects saved run');
  await page.getByRole('heading',{name:'Replay'}).waitFor();
  if(saved.payload.steps.length>1){
    await page.getByRole('button',{name:'Next step'}).click();
    assert.equal(await page.locator('.journey-steps li[aria-current="step"]').count(),1);
    assert.equal(await page.locator('.journey-steps > li').nth(1).getAttribute('aria-current'),'step');
  }
  console.log('PASS replay steps through the timeline');
  await page.getByRole('link',{name:'Compare'}).click();
  await page.waitForURL('**/dashboard/runs/*/compare',{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('heading',{name:'Compare runs'}).waitFor();
  await page.getByText('Nothing to compare yet').waitFor();
  console.log('PASS compare page handles a single run');
  await page.goBack({waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'Journey timeline'}).waitFor();
  const runPath=new URL(page.url()).pathname;
  for(const theme of ['light','dark']) {
    await page.evaluate(value=>localStorage.setItem('barrierlens-theme',value),theme);
    for(const path of ['/dashboard','/dashboard/runs','/dashboard/findings','/dashboard/targets','/dashboard/reports','/dashboard/settings','/dashboard/audits/new',runPath,`${runPath}/compare`]) {
      await page.goto(`http://localhost:3000${path}`,{waitUntil:'networkidle',timeout:60000});
      const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
      assert.deepEqual(violations.map(v=>`${v.id}: ${v.nodes.length}`),[],`axe ${theme} ${path}`);
    }
  }
  await page.evaluate(()=>localStorage.removeItem('barrierlens-theme'));
  await page.goto(`http://localhost:3000${runPath}`,{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('heading',{name:'Journey timeline'}).waitFor();
  console.log('PASS workspace axe (light and dark)');
  await page.screenshot({path:'test-results/implementation/studio-result-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:'test-results/implementation/studio-result-mobile.png',fullPage:true});
  await page.setViewportSize({width:1280,height:900});

  // Features that need real findings, on W3C's deliberately inaccessible demo page (published for evaluating
  // tools). Its navigation links call blur() on focus, so keyboard users can never reach them.
  const BAD='https://www.w3.org/WAI/demos/bad/before/home.html';
  const auditBad=async()=>{
    const queued=await page.context().request.post('http://localhost:3000/api/audit/enqueue',{data:{targetUrl:BAD,goal:'Reach the main navigation with the keyboard'}});
    assert.equal(queued.status(),200,`enqueue ${await queued.text()}`);
    const {jobId:badJob}=await queued.json();
    const result=await processNextJob(badJob); assert.equal(result.status,'completed',`external audit ${JSON.stringify(result)}`);
    return String(result.runId);
  };
  const firstBad=await auditBad();
  const badFindings=await sql`SELECT id,kind,evidence FROM findings WHERE run_id=${firstBad}`;
  const unreachableNav=badFindings.filter((f:{kind:string;evidence:{selector?:string}})=>f.kind==='unreachable_control'&&String(f.evidence?.selector||'').startsWith('#home'));
  assert.equal(unreachableNav.length,1,'the blur-on-focus Home link is reported as unreachable');
  assert.equal(badFindings.filter((f:{kind:string})=>f.kind==='keyboard_trap').length,0,'no trap on a page without one');
  console.log('PASS external page findings',JSON.stringify({findings:badFindings.length,unreachable:badFindings.filter((f:{kind:string})=>f.kind==='unreachable_control').length}));

  const triage=await page.context().request.post('http://localhost:3000/api/findings/triage',{data:{findingId:unreachableNav[0].id,label:'accepted'}});
  assert.equal(triage.status(),200,`triage ${await triage.text()}`);
  const reviews=await page.context().request.get(`http://localhost:3000/api/findings/triage?findingId=${unreachableNav[0].id}`);
  assert.equal(reviews.status(),200);
  assert.ok(JSON.stringify(await reviews.json()).includes('accepted'),'review is stored');
  console.log('PASS finding triage');

  const html=await page.context().request.get(`http://localhost:3000/api/audit/${firstBad}/export`);
  assert.equal(html.status(),200); assert.match(html.headers()['content-type'],/text\/html/);
  const htmlBody=await html.text();
  assert.match(htmlBody,/Not Evaluated/); assert.match(htmlBody,/does not certify/i);
  assert.doesNotMatch(htmlBody,/>Supports</,'never claims a criterion is supported');
  const json=await page.context().request.get(`http://localhost:3000/api/audit/${firstBad}/export?format=json`);
  assert.equal(json.status(),200);
  assert.ok(Array.isArray((await json.json()).tableEntries),'JSON report has the criteria table');
  console.log('PASS report export (HTML and JSON)');

  const secondBad=await auditBad();
  await page.goto(`http://localhost:3000/dashboard/runs/${secondBad}/compare?with=${firstBad}`,{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('heading',{name:'Compare runs'}).waitFor();
  assert.equal(await page.getByText('Nothing to compare yet').count(),0);
  await page.getByText('Still present').first().waitFor();
  await page.getByText('#home > a',{exact:true}).first().waitFor({timeout:30000}); // the persisting barrier, by element
  console.log('PASS compare two runs with findings');

  await page.goto('http://localhost:3000/dashboard/findings',{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByText('#home > a',{exact:true}).first().waitFor({timeout:30000});
  console.log('PASS findings page lists saved findings');
  const second=await browser.newContext({viewport:{width:1200,height:900}});
  const outsider=await second.newPage();
  await outsider.goto('http://localhost:3000/login',{waitUntil:'domcontentloaded',timeout:60000});
  await showSignup(outsider);
  await outsider.getByLabel('Name').fill('Other account');
  await outsider.getByLabel('Email address').fill(outsiderEmail);
  await outsider.getByLabel('Password',{exact:true}).fill(password);
  await outsider.getByRole('button',{name:/Create account/}).click();
  await outsider.waitForURL('**/dashboard',{waitUntil:'domcontentloaded',timeout:60000});
  const [other]=await sql`SELECT id FROM "user" WHERE email=${outsiderEmail}`;
  otherId=other.id;
  const ownerRun=String(outcome.runId);
  for(const path of [`/api/audit/${ownerRun}`,`/api/audit/${ownerRun}/export`,`/api/audit/status/${jobId}`,`/api/audit/events/${jobId}`]) {
    const response=await second.request.get(`http://localhost:3000${path}`);
    assert.equal(response.status(),404,`cross-user read ${path}`);
  }
  const history=await second.request.get('http://localhost:3000/api/runs/list');
  assert.equal(history.status(),200);
  assert.equal((await history.json()).runs.length,0);
  const otherTarget=await second.request.get(`http://localhost:3000/api/websites/${target.id}`);
  assert.equal(otherTarget.status(),404);
  const foreignHooks=await second.request.get('http://localhost:3000/api/integrations/webhooks');
  assert.equal((await foreignHooks.json()).webhooks.length,0);
  const foreignHookUpdate=await second.request.patch('http://localhost:3000/api/integrations/webhooks',{data:{id:hook.id,active:false}});
  assert.equal(foreignHookUpdate.status(),404);
  const foreignHookDelete=await second.request.delete(`http://localhost:3000/api/integrations/webhooks?id=${hook.id}`);
  assert.equal(foreignHookDelete.status(),404);
  const otherAudit=await second.request.post('http://localhost:3000/api/audit/enqueue',{data:{targetUrl:'https://example.com',goal:'Unauthorized target audit',websiteId:target.id}});
  assert.equal(otherAudit.status(),404);
  const review=await second.request.post('http://localhost:3000/api/findings/triage',{data:{findingId:randomUUID(),label:'accepted'}});
  assert.equal(review.status(),404);
  console.log('PASS two-user route isolation');
  await page.goto('http://localhost:3000/dashboard/settings',{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('button',{name:'Remove'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Remove webhook'}).click();
  await page.getByText('No webhooks configured.').waitFor();
  assert.equal((await sql`SELECT count(*)::int AS total FROM webhooks WHERE id=${hook.id}`)[0].total,0);
  console.log('PASS webhook removal');
  await sql`DELETE FROM "user" WHERE id=${other.id} AND email=${outsiderEmail}`;
  otherId='';
  await second.close();
 }catch(e){console.error('VISUAL_FLOW_ERROR',e);process.exitCode=1;}
 finally{await browser?.close();if(!otherId){const rows=await sql`SELECT id FROM "user" WHERE email=${outsiderEmail}`.catch(()=>[]);otherId=rows[0]?.id||'';}if(otherId)await sql`DELETE FROM "user" WHERE id=${otherId} AND email=${outsiderEmail}`;if(!userId){const rows=await sql`SELECT id FROM "user" WHERE email=${email}`.catch(()=>[]);userId=rows[0]?.id||'';}if(userId){await sql`DELETE FROM webhooks WHERE user_id=${userId}`;await sql`DELETE FROM runs WHERE user_id=${userId}`;await sql`DELETE FROM jobs WHERE payload->>'userId'=${userId}`;await sql`DELETE FROM websites WHERE user_id=${userId} AND name IN ('Visual staging target','Visual development target')`;await sql`DELETE FROM "user" WHERE id=${userId} AND email=${email}`;}await sql.end({timeout:1});}
})();
