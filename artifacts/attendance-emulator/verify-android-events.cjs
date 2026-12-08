const fs=require('node:fs'),path=require('node:path');
const events=JSON.parse(fs.readFileSync(path.join(__dirname,'android-attendance-events.json'),'utf8'));
const ins=events.filter(e=>e.type==='checkin'),outs=events.filter(e=>e.type==='checkout');
const pause=events.find(e=>e.type==='pause');
const afterPause=outs.find(e=>e.occurredAt>pause.at);
const gpsOff=JSON.parse(fs.readFileSync(path.join(__dirname,'gps-off-retest.json'),'utf8'));
const near=(value,target)=>Math.abs(value-target)<0.00002;
const results=[
 {name:'GPS check-in at injected arrival position',pass:near(ins[0].location.lat,27.7172)&&near(ins[0].location.lng,85.3240)},
 {name:'GPS check-out at a different departure position',pass:near(outs[0].location.lat,27.7200)&&near(outs[0].location.lng,85.3300)},
 {name:'Check-out while sharing paused retains its own GPS record',pass:!!afterPause.location&&near(afterPause.location.lat,27.7300)&&near(afterPause.location.lng,85.3400)},
 {name:'GPS-off check-out completes without a location-settings dialog',pass:gpsOff.checkoutCompleted&&!gpsOff.settingsDialog&&!outs.at(-1).location},
 {name:'GPS records retain valid accuracy and fresh measurement times',pass:events.filter(e=>e.location).every(e=>e.location.accuracy>=0&&e.occurredAt-e.location.capturedAt>=0&&e.occurredAt-e.location.capturedAt<30000)},
 {name:'Four check-ins and four check-outs attributed to the test user',pass:ins.length===4&&outs.length===4&&events.every(e=>e.personId==='qa-worker')}
];
fs.writeFileSync(path.join(__dirname,'android-results.json'),JSON.stringify({results,checkins:ins.length,checkouts:outs.length,gpsSnapshots:events.filter(e=>e.location).length},null,2));
console.log(JSON.stringify(results));if(results.some(r=>!r.pass))process.exit(1);
