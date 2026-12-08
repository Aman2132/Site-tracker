const fs=require('node:fs'),path=require('node:path');
const adminRoot=path.resolve(__dirname,'../../../site-tracker-admin');
const req=require('node:module').createRequire(path.join(adminRoot,'package.json'));
req('@next/env').loadEnvConfig(adminRoot,false,{info(){},error(){}});
const {initializeApp,cert}=req('firebase-admin/app');const {getFirestore}=req('firebase-admin/firestore');
if(process.env.FIREBASE_ADMIN_PROJECT_ID!=='site-tracker-2b786')throw new Error('Unexpected project');
const credential=cert({projectId:process.env.FIREBASE_ADMIN_PROJECT_ID,clientEmail:process.env.FIREBASE_ADMIN_CLIENT_EMAIL,privateKey:process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g,'\n')});
initializeApp({credential});
(async()=>{
 const result={};
 try{const snap=await getFirestore().collection('events').where('personId','==','wvoFNVCDZCSOKYPTAJ0AE0CD8ru2').where('occurredAt','>=',Date.now()-7*86400000).orderBy('occurredAt','desc').get();result.queryReady=true;result.records=snap.size;}catch(e){result.queryReady=false;result.code=e.code;result.message=e.message?.split('You can create it here')[0]}
 const token=(await credential.getAccessToken()).access_token;
 const response=await fetch('https://firestore.googleapis.com/v1/projects/site-tracker-2b786/databases/(default)/collectionGroups/events/indexes',{headers:{Authorization:'Bearer '+token}});
 const body=await response.json();result.indexReadStatus=response.status;
 result.indexes=(body.indexes||[]).map(index=>({name:index.name,state:index.state,fields:index.fields}));
 if(process.argv.includes('--create-index')&&!result.queryReady){
   const created=await fetch('https://firestore.googleapis.com/v1/projects/site-tracker-2b786/databases/(default)/collectionGroups/events/indexes',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({queryScope:'COLLECTION',fields:[{fieldPath:'personId',order:'ASCENDING'},{fieldPath:'occurredAt',order:'DESCENDING'}]})});
   const operation=await created.json();
   result.createStatus=created.status;result.operation=operation.name;result.index=operation.metadata?.index;result.createError=operation.error?.status;
   if(operation.name)fs.writeFileSync(path.join(__dirname,'index-operation.json'),JSON.stringify({name:operation.name},null,2));
 }
 fs.writeFileSync(path.join(__dirname,'history-readiness.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify(result));process.exit(0);
})().catch(e=>{console.error(e.code||'Readiness check failed');process.exit(1)});
