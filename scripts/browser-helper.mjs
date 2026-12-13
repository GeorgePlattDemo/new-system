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
async function enter(f,door,assisted) {
  await f.locator('#landing [data-go="'+door+'"]').click();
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
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
