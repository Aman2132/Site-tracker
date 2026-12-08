const fs=require('node:fs');
const path=require('node:path');
function fields(value){return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,typeof v==='number'?{doubleValue:v}:typeof v==='object'?{mapValue:{fields:fields(v)}}:{stringValue:v}]))}
(async()=>{
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=qa-emulator-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'qa-rules@example.test',password:'EmulatorOnly123!',returnSecureToken:true})});
  const auth=await response.json(); if(!auth.idToken) throw new Error('Local auth failed');
  const now=Date.now();
  const valid={text:'QA check-in',kind:'info',type:'checkin',personId:'qa-rules',siteId:'qa-site',at:now,occurredAt:now,location:{lat:27.7,lng:85.3,accuracy:8,capturedAt:now}};
  const cases=[['valid-own-location',valid,200],['invalid-latitude',{...valid,location:{...valid.location,lat:91}},403],['invalid-accuracy',{...valid,location:{...valid.location,accuracy:-1}},403],['spoof-other-person',{...valid,personId:'qa-worker'},403],['missing-action-time',Object.fromEntries(Object.entries(valid).filter(([k])=>k!=='occurredAt')),403],['gps-unavailable',Object.fromEntries(Object.entries(valid).filter(([k])=>k!=='location')),200],['legacy-event',{text:'Paused',kind:'warn',type:'pause',personId:'qa-rules',at:now},200]];
  const results=[];
  for(const [name,body,expected] of cases){const r=await fetch(`http://127.0.0.1:8080/v1/projects/demo-site-tracker-qa/databases/(default)/documents/events/rules-${now}-${name}`,{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:`Bearer ${auth.idToken}`},body:JSON.stringify({fields:fields(body)})});results.push({name,expected,status:r.status,pass:r.status===expected})}
  fs.writeFileSync(path.join(__dirname,'rules-results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results));
})().catch(e=>{console.error(e.message);process.exit(1)});
