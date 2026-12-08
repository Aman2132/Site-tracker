process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
const path=require('node:path');const req=require('node:module').createRequire(path.resolve(__dirname,'../../../site-tracker-admin/package.json'));
const {initializeApp}=req('firebase-admin/app');const {getFirestore}=req('firebase-admin/firestore');initializeApp({projectId:'demo-site-tracker-qa'});const db=getFirestore();
(async()=>{
 const now=Date.now();const day=86400000;
 for(const [id,type,time,lat,lng] of [['qa-history-in','checkin',now-2*day,27.71,85.31],['qa-history-out','checkout',now-2*day+3600000,27.715,85.315],['qa-outside-range','checkin',now-8*day,27.72,85.32]]){
  await db.doc(`events/${id}`).set({text:'Synthetic filter fixture',kind:'info',type,personId:'qa-worker',siteId:'qa-site',at:time,occurredAt:time,location:{lat,lng,accuracy:8,capturedAt:time}});
 }
 console.log('Added 2 historical map fixtures and 1 outside-range fixture to local emulator only.');process.exit(0);
})().catch(e=>{console.error(e.message);process.exit(1)});
