// Open the AXI demo with current real simulation evidence before running this function.
async page => {
  const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
  await page.setViewportSize({width:1540,height:1000});
  await page.waitForSelector('[data-node="cdc"]');
  await page.locator('[data-nav="checks"]').click();
  await page.locator('[data-node="cdc"]').click();
  check((await page.locator('#inspector').innerText()).includes('memory_clock'),'Missing per-interface domains');
  check((await page.locator('#inspector').innerText()).includes('aw / w / b / ar / r'),'Missing channel groups');
  check((await page.locator('[data-boundary="cdc_transport"]').innerText()).includes('pass'),'Need a current CDC result');
  const originalY=await page.locator('#node-form input[name="y"]').inputValue();
  await page.locator('#node-form input[name="y"]').fill(String(Number(originalY)+20));
  await page.locator('#node-form button').click();
  await page.waitForFunction(()=>document.querySelector('#changes').textContent==='Layout changed');
  check(!(await page.locator('#boundaries').innerText()).includes('stale'),'Layout edit incorrectly invalidates evidence');
  await page.locator('#save').click();
  await page.waitForFunction(()=>document.querySelector('#save-state').textContent==='Saved locally');
  await page.reload();await page.waitForSelector('[data-node="cdc"]');
  check(!(await page.locator('#boundaries').innerText()).includes('stale'),'Saved layout invalidated evidence');
  await page.locator('[data-node="cdc"]').click();
  await page.locator('#node-form input[name="label"]').fill('Proposed bridge');
  await page.locator('#node-form button').click();
  await page.waitForFunction(()=>document.querySelector('#boundaries').textContent.includes('stale'));
  await page.locator('#activity-review').click();
  await page.locator('#discard').click();
  await page.locator('[data-nav="checks"]').click();
  await page.locator('[data-boundary="memory_system"]').click();
  await page.locator('#scope-run').click();
  await page.locator('#run-backend').selectOption('verilator');
  await page.locator('#run-test').click();
  await page.waitForFunction(()=>!document.querySelector('#cancel-run').disabled);
  await page.waitForTimeout(1000);
  await page.locator('#cancel-run').click();
  await page.waitForFunction(()=>document.querySelector('#message').textContent==='Verification cancelled: unknown',{}, {timeout:30000});
  await page.locator('#run-backend').selectOption('icarus');
  await page.locator('#run-test').click();
  await page.waitForFunction(()=>document.querySelector('#message').textContent==='Verification completed: pass',{}, {timeout:30000});
  const result=await page.evaluate(async()=>{
    const headers={'x-rtlcanvas-token':sessionStorage.getItem('rtlcanvas-token'),'x-rtlcanvas-project':new URLSearchParams(location.search).get('project')||''};
    const {evidence}=await(await fetch('/api/project',{headers})).json();
    const latest=evidence[0];const artifact=latest.artifacts.find(a=>a==='tool.log');
    const log=await fetch(`/api/artifact?run=${latest.id}&path=${artifact}`,{headers});
    return {status:log.status,hasLog:(await log.text()).length>0,wave:latest.artifacts.some(a=>/\.(vcd|fst)$/.test(a)),latest};
  });
  check(result.status===200&&result.hasLog&&result.wave,'Missing real run artifacts');
  check((await page.locator('[data-boundary="fifo_formal"]').innerText()).includes('not run'),'Formal status must not inherit simulation pass');
  await page.locator('[data-node="cdc"]').click();await page.locator('#node-form input[name="y"]').fill(originalY);await page.locator('#node-form button').click();await page.locator('#save').click();await page.waitForFunction(()=>document.querySelector('#save-state').textContent==='Saved locally');
  return {passed:true,checks:['domains and channels','layout-only evidence preservation','semantic edit staleness','GUI cancellation','GUI simulation','logs and waveform artifacts','formal remains not run']};
}
