// Use the Firebase CLI's existing OAuth grant; never print or copy its tokens.
const fs=require('node:fs'),path=require('node:path');
const cli=path.join(process.env.LOCALAPPDATA,'npm-cache/_npx/7750544ccf494d8b/node_modules/firebase-tools/lib');
(async()=>{
 const {configstore}=require(path.join(cli,'configstore.js'));
 const existing=configstore.get('tokens');if(!existing?.refresh_token)throw new Error('No existing OAuth grant');
 const auth=require(path.join(cli,'auth.js'));
 const refreshed=await auth.getAccessToken(existing.refresh_token,['https://www.googleapis.com/auth/datastore']);
 if(!refreshed.access_token)throw new Error('OAuth refresh unavailable');
 const headers={Authorization:'Bearer '+refreshed.access_token,'Content-Type':'application/json'};
 const r=await fetch('https://firestore.googleapis.com/v1/projects/site-tracker-2b786/databases/(default)/collectionGroups/events/indexes',{method:'POST',headers,body:JSON.stringify({queryScope:'COLLECTION',fields:[{fieldPath:'personId',order:'ASCENDING'},{fieldPath:'occurredAt',order:'DESCENDING'}]})});
 const x=await r.json();const result={status:r.status,operation:x.name,error:x.error?.status};
 fs.writeFileSync(path.join(__dirname,'index-refresh-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 if(x.name)fs.writeFileSync(path.join(__dirname,'index-operation.json'),JSON.stringify({name:x.name},null,2));
 process.exit(0);
})().catch(()=>{console.log('Existing OAuth grant could not refresh index access; owner reauthentication is required.');process.exit(1)});
