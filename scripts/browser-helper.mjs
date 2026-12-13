import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base = process.env.STB_BROWSER_BASE || 'http://127.0.0.1:8180';
const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,args:['--disable-gpu','--no-sandbox','--disable-dev-shm-usage']});
const errors = [];
async function open(width,url=base) {
  const p = await browser.newPage({deviceScaleFactor:width===390?2:1,hasTouch:width===390,viewport:{width,height:844}});
  p.setDefaultTimeout(10000);
  const intake = [];
  p.on('request', r=>{if(r.url().includes('/api/intake')) intake.push(r.method())});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);
  const f = p.frameLocator('#stb-current').frameLocator('#stb-current');
  await f.locator('html[data-canonical-journey-version]').waitFor();
  await p.waitForLoadState('networkidle');
  return {p,f,intake};
}
const guide = '[data-stb-helper]';
const introductions = {
  "new-user": "STB Helper can help you turn your idea into a project, understand your options and identify the information you need.",
  "returning": "STB Helper can help you review your project, understand its controls and explore your options.",
  "professional": "STB Helper can assist with part requirements, material options, supported processing capabilities and Store responses."
};
async function enter(f,door,assisted) {
  await f.locator('#landing [data-go="'+door+'"]').click();
  const intro = f.locator('#'+door+' .door-preview p:has(+ button[data-door-forward])');
  await intro.waitFor({state:'visible'});
  assert.deepEqual(await intro.locator('span').allInnerTexts(), [
    introductions[door],
    'Optional advisory assistance. You remain in control. Live AI is disabled in this demonstration.'
  ]);
  await f.getByRole('button',{name:assisted?'Use STB Helper':'Continue on my own',exact:true}).click();
  await f.locator('#projects.on').waitFor();
  if(assisted) await f.locator("#projects "+guide).waitFor();
  assert.equal(await f.locator('#projects '+guide).count(),+assisted);
}
try {
  for (const width of [390,1366]) {
    let landing,library;
    if(process.env.STB_BEFORE) {
      const {p,f}=await open(width,process.env.STB_BEFORE);
      landing=await p.screenshot({animations:'disabled',fullPage:true});
      await f.locator('#landing [data-go=new-user]').click();
      await f.locator('#new-user [data-canonical-go=projects]').click();
      await f.locator('#projects.on').waitFor();
      library=await p.screenshot({animations:'disabled',fullPage:true});
      await p.close();
    }
    for(const door of ['new-user','returning','professional']) for(const assisted of [false,true]){
      const {p,f,intake}=await open(width);
      if(landing) assert.ok((await p.screenshot({animations:'disabled',fullPage:true})).equals(landing),'landing pixels '+width);
      await enter(f,door,assisted);
      if(!assisted && library) assert.ok((await p.screenshot({animations:'disabled',fullPage:true})).equals(library),'Home pixels '+width);
      if(assisted) {
        await f.locator(guide+' summary').click();
        await f.locator(guide+' input').fill('unavailable xyz');
        await f.locator(guide+' input').press('Enter');
        await f.locator(guide+' [role=status]').filter({hasText:'cannot answer'}).waitFor();
        await f.locator(guide+' input').press('Escape');
        assert.equal(await f.locator(guide+'[open]').count(),0);
      }
      await f.locator('#projects [data-start-own-artifact]').click();
      const board=f.frameLocator('#start-own-proof-frame');
      await board.locator('#stb-intent-next').click();
      await board.locator('#stb-price-total').filter({hasText:'$8.62'}).waitFor();
      if(assisted){
        const panel=f.locator(guide);
        await panel.locator('summary').click();
        const output=panel.getByRole('status');
        await panel.getByText('Store answer',{exact:true}).click();
        await output.filter({hasText:'$8.62'}).waitFor();
        await board.locator('[data-length="18"]').click();
        await board.locator('#stb-price-total').filter({hasText:'$9.13'}).waitFor();
        await output.filter({hasText:'$9.13'}).waitFor();
        assert.ok(!(await output.innerText()).includes('$8.62'));
        await board.locator('#stb-confirm-store').click();
        await f.locator('#proof-store.on').waitFor();
        await panel.locator('summary').click();
        await panel.getByText('Turn off Helper').click();
        await f.getByText('Enable STB Helper',{exact:true}).click();
        assert.ok(await panel.locator('input').isVisible());
        await panel.getByText('Store answer',{exact:true}).click();
        await output.filter({hasText:'$9.13'}).waitFor();
        await f.locator('.recovery-nav [data-job-exit="project-library"]').click();
        await f.locator('#projects.on').waitFor();
        for(const [tile,frame] of [['[data-go=alcove-capture]'],['[data-go=window-parts]'],['[data-outdoor-build-artifact]','#outdoor-bench-leg-frame'],['[data-window-seat-artifact]','#window-seat-frame']]){
          await f.locator('#projects .tile'+tile).click();
          const current=(frame?f.frameLocator(frame):f).locator(guide);
          await current.locator('summary').click();
          await current.getByText('Store answer',{exact:true}).click();
          assert.ok(!(await current.getByRole('status').innerText()).includes('$9.13'));
          await f.locator('.recovery-nav [data-job-exit="project-library"]').click();
        }
      }
      if(!assisted) {
        assert.equal(await f.locator(guide).count(),0);
        await f.getByText('Enable STB Helper',{exact:true}).click();
        await f.locator(guide).getByText('Store answer',{exact:true}).click();
        await f.locator(guide).getByRole('status').filter({hasText:'$8.62'}).waitFor();
        await f.locator(guide).getByText('Turn off Helper').click();
        assert.equal(await f.locator(guide).count(),0);
        await board.locator('#stb-price-total').filter({hasText:'$8.62'}).waitFor();
      }
      assert.deepEqual(intake,[]);
      console.log(width,door,assisted?'assisted':'manual','PASS');
      await p.close();
    }
  }
  await exerciseGuideProvider();
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }

// Synthetic provider only. Actual frame, admission, HTTP and Store results.
async function exerciseGuideProvider() {
  const {createServer} = await import('node:http');
  const {spawn} = await import('node:child_process');
  const {once} = await import('node:events');
  const listen = async server => {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    return server.address().port;
  };
  const calls = [];
  let behavior = 'valid', release;
  const fixture = createServer(async (req,res)=>{
    let raw = '';
    for await(const chunk of req) raw += chunk;
    const payload = JSON.parse(raw);
    calls.push({payload,auth:!!req.headers.authorization});
    if (behavior === 'slow') await new Promise(resolve=>{ release = resolve; });
    const text = JSON.stringify({evidence:behavior==='invalid'?['inventedPrice']:['store','comparison','limits'],clarify:'none'});
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]}));
  });
  const port = await listen(fixture);
  const socket = createServer(), appPort = await listen(socket);
  await new Promise(resolve=>socket.close(resolve));
  const url = 'http://127.0.0.1:'+appPort;
  const app = spawn(process.execPath,['.output/server/index.mjs'],{env:{
    PATH:process.env.PATH,HOST:'127.0.0.1',PORT:String(appPort),NODE_ENV:'production',
    STORE_ZERO_ORIGIN:process.env.STORE_ZERO_ORIGIN || 'http://127.0.0.1:8091',
    STB_INTAKE_FIXTURE_PORT:String(port)
  }});
  try {
    for(let i=0;i<80;i++){
      if(await fetch(url+'/healthz').then(r=>r.ok).catch(()=>false)) break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    const {p,f}=await open(390,url);
    const receipts=[];
    p.on('response',r=>{ if(r.url().endsWith('/api/store-zero/job')) receipts.push(r.json()); });
    await enter(f,'professional',true);
    await f.locator('#projects [data-start-own-artifact]').click();
    const board=f.frameLocator('#start-own-proof-frame');
    await board.locator('#stb-intent-next').click();
    await board.locator('#stb-price-total').filter({hasText:'$8.62'}).waitFor();
    await board.locator('[data-length="18"]').click();
    await board.locator('#stb-price-total').filter({hasText:'$9.13'}).waitFor();
    const [a,b]=(await Promise.all(receipts)).filter(x=>x.projectId==='start-own').slice(-2);
    assert.notEqual(a.requestId,b.requestId);
    assert.notEqual(a.evaluationReceipt.receiptHash,b.evaluationReceipt.receiptHash);
    assert.notEqual(a.evaluationReceipt.demandHash,b.evaluationReceipt.demandHash);
    const panel=f.locator(guide), output=panel.getByRole('status');
    await panel.locator('summary').click();
    await panel.locator('input').fill('Why did the price change? Can the spots be counterbores?');
    const ask=async()=>{
      await panel.locator('[data-check]').click();
      await panel.locator('[data-send]').waitFor();
      assert.match(await panel.locator('[data-preview]').innerText(),/Previous 16 in.*8\.62.*18 in.*9\.13/);
      await panel.locator('[data-send]').click();
    };
    assert.equal(calls.length,0);
    await ask();
    await output.filter({hasText:/Simulation.*8\.62.*9\.13.*counterbore/}).waitFor();
    const {payload,auth}=calls[0];
    assert.equal(auth,false);
    assert.equal(payload.model,"gpt-6-luna");
    assert.equal(payload.reasoning.effort,"none");
    assert.equal(payload.store,false);
    assert.equal(payload.text.format.strict,true);
    assert.deepEqual(payload.tools,[]);
    const sent=JSON.parse(payload.input);
    assert.equal(sent.door,'professional');
    assert.equal(sent.registration.physicalAuthority,false);
    assert.ok(!payload.input.includes(a.evaluationReceipt.receiptHash));
    behavior='invalid';
    await ask();
    await output.filter({hasText:'No verified AI response'}).waitFor();
    behavior='slow';
    await ask();
    for(let i=0;!release && i<50;i++) await p.waitForTimeout(50);
    assert.ok(release);
    await board.locator('[data-length="16"]').click();
    await output.filter({hasText:'changed'}).waitFor();
    release();
    await board.locator('#stb-price-total').filter({hasText:'$8.62'}).waitFor();
    assert.ok(!(await output.innerText()).includes('$9.13'));
    await panel.getByText('Store answer',{exact:true}).click();
    await output.filter({hasText:'$8.62'}).waitFor();
    assert.equal(calls.length,3);
    await p.close();
    console.log('PASS synthetic guide, distinct real receipts, comparison, malformed selection, late answer, local recovery');
  } finally {
    release?.(); app.kill(); fixture.closeAllConnections(); fixture.close();
  }
}
