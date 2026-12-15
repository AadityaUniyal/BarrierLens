import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {sql} from '../lib/supabase/db';
import {GET as list,POST as create} from '../app/api/websites/route';
import {GET as get,PATCH as patch,DELETE as remove} from '../app/api/websites/[id]/route';

async function main() {
  const owner=`target-owner-${randomUUID()}`, outsider=`target-outsider-${randomUUID()}`;
  const keys=[randomUUID(),randomUUID()],tokens=[`bl_live_${randomUUID()}`,`bl_live_${randomUUID()}`];
  let targetId='', secondId='';
  try {
    for(let i=0;i<2;i++) await sql`INSERT INTO api_keys(id,user_id,name,key_hash,prefix,scopes)
      VALUES(${keys[i]},${i ? outsider : owner},'Disposable target test',${createHash('sha256').update(tokens[i]).digest('hex')},${tokens[i].slice(0,12)},${['audits:read','audits:write']})`;
    const request=(token:string,method='GET',body?:object)=>new Request('http://localhost/api/websites',{
      method,headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:body?JSON.stringify(body):undefined,
    });
    const detail=(token:string,method='GET',body?:object)=>new Request(`http://localhost/api/websites/${targetId}`,{
      method,headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:body?JSON.stringify(body):undefined,
    });
    const input={name:'Disposable staging target',origin:'https://example.com/path',environment:'staging'};
    const created=await create(request(tokens[0],'POST',input));
    assert.equal(created.status,201,await created.clone().text());
    const target=(await created.json()).target; targetId=target.id;
    assert.equal(target.origin,'https://example.com');
    assert.equal(target.verified_at,null);
    assert.equal((await create(request(tokens[0],'POST',input))).status,409);
    assert.equal((await get(detail(tokens[1]),{params:Promise.resolve({id:targetId})})).status,404);
    assert.equal((await patch(detail(tokens[1],'PATCH',{name:'Stolen',environment:'production'}),{params:Promise.resolve({id:targetId})})).status,404);
    const listed=await list(request(tokens[0]));
    assert.equal((await listed.json()).targets.some((row:{id:string})=>row.id===targetId),true);
    const changed=await patch(detail(tokens[0],'PATCH',{name:'Updated staging',environment:'staging'}),{params:Promise.resolve({id:targetId})});
    assert.equal(changed.status,200);
    assert.equal((await changed.json()).target.name,'Updated staging');
    const second=await create(request(tokens[0],'POST',{...input,environment:'production'}));
    assert.equal(second.status,201);
    secondId=(await second.json()).target.id;
    const collision=await patch(detail(tokens[0],'PATCH',{name:'Collision',environment:'production'}),{params:Promise.resolve({id:targetId})});
    assert.equal(collision.status,409);
    assert.equal((await remove(detail(tokens[1],'DELETE'),{params:Promise.resolve({id:targetId})})).status,404);
    assert.equal((await remove(detail(tokens[0],'DELETE'),{params:Promise.resolve({id:targetId})})).status,200);
    targetId='';
    await sql`DELETE FROM websites WHERE id=${secondId} AND user_id=${owner}`; secondId='';
    console.log('PASS saved target lifecycle, normalization, duplicate protection, and owner isolation');
  } finally {
    if(targetId) await sql`DELETE FROM websites WHERE id=${targetId} AND user_id=${owner}`.catch(()=>{});
    if(secondId) await sql`DELETE FROM websites WHERE id=${secondId} AND user_id=${owner}`.catch(()=>{});
    await sql`DELETE FROM api_keys WHERE id IN (${keys[0]},${keys[1]})`.catch(()=>{});
    await sql.end({timeout:1});
  }
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Target verification failed');process.exitCode=1});
