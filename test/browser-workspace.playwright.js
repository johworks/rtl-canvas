// Run on an AXI project in the simulation shell. Uses real retained evidence and
// performs one real Icarus run; no accepted graph or view changes are made.
async page => {
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  await page.setViewportSize({width:1540,height:1000});
  await page.reload();
  await page.waitForSelector('[data-select-id="cdc"]');
  check(await page.locator('#drawer-body').isHidden(),'Drawer must start closed');
  check(await page.locator('#nav-library').isHidden(),'Library must not crowd the default navigator');
  await page.locator('[data-select-id="cdc"]').click();
  const label=page.locator('#node-form input[name="label"]');
  const original=await label.inputValue();
  await label.fill('Unsubmitted contract discussion');
  const transform=await page.locator('[data-node="cdc"]').getAttribute('transform');
  for(const tab of ['runs','review','diagnostics']) {
    await page.locator('#activity-'+tab).click();
    check(await page.locator('#drawer-'+tab).isVisible(),'Drawer panel not visible');
    check(await label.inputValue()==='Unsubmitted contract discussion','Drawer replaced form draft');
    check(await page.locator('[data-node="cdc"]').getAttribute('transform')===transform,'Drawer mutated layout');
  }
  await page.locator('#drawer-resize').focus();
  const height=await page.locator('#drawer-body').evaluate(el=>el.clientHeight);
  await page.keyboard.press('ArrowUp');
  check(await page.locator('#drawer-body').evaluate(el=>el.clientHeight)>height,'Keyboard resizing failed');
  await page.keyboard.press('Escape');
  check(await page.locator('#drawer-body').isHidden(),'Escape failed to close drawer');
  check(await page.locator('#activity-diagnostics').evaluate(el=>el===document.activeElement),'Close did not restore focus');
  await page.locator('[data-select-id="memory"]').click();
  await page.locator('[data-select-id="cdc"]').click();
  check(await label.inputValue()==='Unsubmitted contract discussion','Selection round trip lost form draft');
  await page.locator('#connect-toggle').click();
  await page.locator('#from').selectOption('master.m_axi');
  await page.locator('#activity-runs').click();
  await page.locator('#close-drawer').click();
  check(await page.locator('#from').inputValue()==='master.m_axi','Drawer reset connection draft');
  await page.locator('#connect-close').click();
  check(await label.inputValue()==='Unsubmitted contract discussion','Connect mode lost inspector draft');
  await label.fill(original);

  await page.locator('[data-nav="checks"]').click();
  await page.locator('[data-boundary="memory_system"]').click();
  await page.locator('#scope-history').click();
  check(await page.locator('#history-filter').inputValue()==='memory_system','Scope history filter missing');
  const scopes=await page.locator('#evidence summary strong').allTextContents();
  check(scopes.length>0&&scopes.every(s=>s==='memory_system'),'History includes unrelated scopes');
  await page.locator('#history-filter').selectOption('');
  check((await page.locator('#evidence .run-result').count())>scopes.length,'All-history filter failed');
  await page.locator('#close-drawer').click();
  await page.locator('[data-boundary="fifo_formal"]').click();
  await page.locator('#scope-history').click();
  check(await page.locator('#run-test').isDisabled(),'Formal history must not run an unrelated simulation');
  check((await page.locator('#evidence').innerText()).includes('No recorded runs'),'Missing empty history state');
  await page.locator('#close-drawer').click();

  // A form draft must survive real verification completion, even with the drawer closed.
  await page.locator('[data-boundary="memory_system"]').click();
  await page.locator('#scope-run').click();
  await page.locator('#run-backend').selectOption('icarus');
  await page.locator('[data-nav="design"]').click();
  await page.locator('[data-select-id="cdc"]').click();
  await label.fill('Keep this while checking');
  await page.locator('#run-test').click();
  await page.locator('#close-drawer').click();
  await page.waitForFunction(()=>document.querySelector('#message').textContent==='Verification completed: pass',{}, {timeout:30000});
  check(await page.locator('#drawer-body').isHidden(),'Completion reopened closed drawer');
  check(await label.inputValue()==='Keep this while checking','Run completion lost form draft');
  check(await page.locator('[data-node="cdc"]').getAttribute('class').then(s=>s.includes('selected')),'Completion lost selection');
  await label.fill(original);

  for(const width of [760,390]) {
    await page.setViewportSize({width,height:900});
    await page.locator('#toggle-navigator').click();
    await page.locator('[data-nav="design"]').click();
    await page.locator('[data-select-id="cdc"]').click();
    check(await page.locator('#inspector-panel').isVisible(),'Navigator selection should open narrow inspector');
    check(await page.locator('#navigator').isHidden(),'Narrow panels overlap');
    await label.fill('Narrow draft');
    await page.locator('#toggle-navigator').click();
    check(await page.locator('#inspector-panel').isHidden(),'Panel toggle did not hide inspector');
    await page.locator('#toggle-inspector').click();
    check(await label.inputValue()==='Narrow draft','Narrow panel toggle lost draft');
    await label.fill(original);
    await page.locator('#toggle-inspector').click();
    await page.locator('#activity-runs').click();
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Narrow layout overflows horizontally');
    check(await page.locator('#save').isVisible(),'Save action unavailable on narrow layout');
    await page.locator('#close-drawer').click();
  }
  await page.setViewportSize({width:1540,height:1000});
  await page.locator('#fit').click();
  return {passed:true,checks:['closed-by-default drawer','selection and form preservation','keyboard resize/escape','connection draft preservation','boundary/all/history filters','formal no-run state','real Icarus run while closed','completion preserves editing','760px and 390px navigation']};
}
