const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(path.join(process.env.LOCALAPPDATA, 'npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright'));
const out = __dirname;
const assert=require('node:assert/strict');
const androidEvents=JSON.parse(fs.readFileSync(path.join(out,'android-attendance-events.json'),'utf8')).filter(e=>e.type==='checkin'||e.type==='checkout');
const expectedRows=androidEvents.length;
const expectedPins=androidEvents.filter(e=>e.location).length;
(async () => {
  const context = await chromium.launchPersistentContext(path.join(out,'browser-profile'), {
    channel:'chrome', headless:true, viewport:{width:1440,height:1100}, args:['--no-sandbox'],
  });
  const page = await context.newPage();
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:3005/crew/qa-worker',{timeout:60000,waitUntil:'domcontentloaded'});
  await page.waitForTimeout(3000);
  if(await page.getByRole('heading',{name:'Sign in',exact:true}).count()) {
    await page.locator('input[type=email]').fill('qa-admin@example.test');
    await page.locator('input[type=password]').fill('EmulatorOnly123!');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
  }
  await page.getByRole('heading',{name:'Check-in & check-out locations',exact:true}).waitFor({timeout:60000});
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Check-in & check-out locations',exact:true})});
  await page.waitForTimeout(2500);
  const today=await panel.innerText();
  const todayRows=await panel.locator('ul > li').count();
  const todayPins=await panel.getByText(/^(IN|OUT)$/).count();
  if(process.argv.includes('--assert')) { assert.equal(todayRows,expectedRows); assert.equal(todayPins,expectedPins); assert.match(today,/Location unavailable/); }
  await panel.screenshot({path:path.join(out,'dashboard-today.png')});
  await page.getByRole('tab',{name:'Last 7 days',exact:true}).click();
  await page.waitForTimeout(1500);
  const week=await panel.innerText();
  const weekRows=await panel.locator('ul > li').count();
  const weekPins=await panel.getByText(/^(IN|OUT)$/).count();
  if(process.argv.includes('--assert')) { assert.equal(weekRows,expectedRows+2); assert.equal(weekPins,expectedPins+2); }
  await panel.screenshot({path:path.join(out,'dashboard-week.png')});
  await panel.locator('li button:enabled').first().click();
  await panel.locator('.leaflet-popup-content').waitFor({timeout:5000});
  const popup=await panel.locator('.leaflet-popup-content').innerText();
  assert.match(popup,/GPS ±/);
  await page.waitForTimeout(700);
  await panel.screenshot({path:path.join(out,'dashboard-marker-popup.png')});
  await page.screenshot({path:path.join(out,'dashboard-full.png'),fullPage:true});
  await page.setViewportSize({width:390,height:1000});
  await page.waitForTimeout(500);
  await panel.screenshot({path:path.join(out,'dashboard-mobile.png')});
  const mobileOverflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);
  if(process.argv.includes('--assert')) assert.equal(mobileOverflow,false);
  const results={today,week,todayRows,todayPins,weekRows,weekPins,popup,mobileOverflow,errors};
  fs.writeFileSync(path.join(out,'dashboard-results.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify(results));
  await context.close();
})().catch(e=>{console.error(e.message);process.exit(1)});
