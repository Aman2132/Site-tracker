process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
const fs=require('node:fs'),path=require('node:path');
const req=require('node:module').createRequire(path.resolve(__dirname,'../../../site-tracker-admin/package.json'));
const {initializeApp}=req('firebase-admin/app');const {getFirestore}=req('firebase-admin/firestore');
initializeApp({projectId:'demo-site-tracker-qa'});const db=getFirestore();
(async()=>{
  const snap=await db.collection('events').where('personId','==','qa-worker').get();
  const events=snap.docs.map(d=>{const x=d.data();return {id:d.id,...x,at:x.at?.toMillis?.()??x.at}}).sort((a,b)=>a.occurredAt-b.occurredAt);
  fs.writeFileSync(path.join(__dirname,'android-attendance-events.json'),JSON.stringify(events.filter(e=>!e.id.startsWith('qa-')),null,2));
  console.log(JSON.stringify(events));process.exit(0);
})().catch(e=>{console.error(e.message);process.exit(1)});
