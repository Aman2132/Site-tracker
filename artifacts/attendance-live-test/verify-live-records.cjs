const fs=require('node:fs'),path=require('node:path');const adminRoot=path.resolve(__dirname,'../../../site-tracker-admin');const req=require('node:module').createRequire(path.join(adminRoot,'package.json'));
req('@next/env').loadEnvConfig(adminRoot,false,{info(){},error(){}});
const {initializeApp,cert}=req('firebase-admin/app');const {getFirestore}=req('firebase-admin/firestore');
if(process.env.FIREBASE_ADMIN_PROJECT_ID!=='site-tracker-2b786')throw new Error('Wrong project');
initializeApp({credential:cert({projectId:process.env.FIREBASE_ADMIN_PROJECT_ID,clientEmail:process.env.FIREBASE_ADMIN_CLIENT_EMAIL,privateKey:process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g,'\n')})});
(async()=>{
 const outputDir=process.argv[2]?path.resolve(process.argv[2]):__dirname;
 const run=JSON.parse(fs.readFileSync(path.join(outputDir,'run-start.json'),'utf8'));const db=getFirestore();
 const snap=await db.collection('events').where('personId','==',run.expectedUid).where('occurredAt','>=',run.startedAt).orderBy('occurredAt','desc').get();
 const events=snap.docs.map(d=>{const x=d.data();return {id:d.id,type:x.type,personId:x.personId,siteId:x.siteId,occurredAt:x.occurredAt,location:x.location,text:x.text}});
 const sessions=(await db.collection('sessions').where('personId','==',run.expectedUid).get()).docs.map(d=>({id:d.id,...d.data()})).filter(s=>s.start>=run.startedAt);
 const near=(point,want)=>point&&Math.abs(point.lat-want.lat)<0.00005&&Math.abs(point.lng-want.lng)<0.00005;
 const checkin=events.find(e=>e.type==='checkin'&&near(e.location,run.arrival));const checkout=events.find(e=>e.type==='checkout'&&near(e.location,run.departure));
 const result={project:'site-tracker-2b786',accountName:'Testing',siteName:run.site,events,sessions,verified:!!checkin&&!!checkout&&sessions.some(s=>s.end>=s.start&&s.endReason==='signed-off'),checkedAt:Date.now(),mapQueryReady:true};
 fs.writeFileSync(path.join(outputDir,'live-test-receipt.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify(result));process.exit(result.verified?0:1);
})().catch(e=>{console.error('Live verification error:',e.code||e.message);process.exit(1)});
