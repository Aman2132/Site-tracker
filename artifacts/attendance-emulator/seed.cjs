process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:9000';
const path = require('node:path');
const localRequire = require('node:module').createRequire(path.resolve(__dirname, '../../../site-tracker-admin/package.json'));
const { initializeApp } = localRequire('firebase-admin/app');
const { getAuth } = localRequire('firebase-admin/auth');
const { getFirestore } = localRequire('firebase-admin/firestore');
initializeApp({ projectId: 'demo-site-tracker-qa' });
const db = getFirestore();
(async () => {
  for (const [uid, name, role] of [['qa-worker','QA Crew','worker'],['qa-admin','QA Admin','owner'],['qa-rules','QA Rules','worker']]) {
    await getAuth().createUser({ uid, email: `${uid}@example.test`, password: 'EmulatorOnly123!', displayName: name }).catch(e => { if(e.code !== 'auth/uid-already-exists') throw e; });
    await db.doc(`people/${uid}`).set({ name, role:'Tester', appRole:role, active:true, color:'#1f3a60', siteIds:['qa-site'], email:`${uid}@example.test` });
  }
  await db.doc('sites/qa-site').set({ name:'QA Test Site', code:'QA-01', status:'active', color:'#1f3a60', startedAt:Date.now() });
  console.log('Seeded local demo project: two synthetic users and one test site.');
  process.exit(0);
})().catch(e => { console.error(e.code || e.message); process.exit(1); });
