const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '../..');
const admin = path.resolve(root, '../site-tracker-admin');
const target = process.argv[2];
const common = { ...process.env };
const config = {
  FIREBASE_API_KEY: 'qa-emulator-key',
  FIREBASE_AUTH_DOMAIN: 'demo-site-tracker-qa.firebaseapp.com',
  FIREBASE_PROJECT_ID: 'demo-site-tracker-qa',
  FIREBASE_MESSAGING_SENDER_ID: '123456789',
  FIREBASE_APP_ID: '1:123456789:web:qa',
  FIREBASE_DATABASE_URL: 'https://demo-site-tracker-qa-default-rtdb.firebaseio.com',
  GOOGLE_MAPS_API_KEY: '',
  QA_EMULATORS: '1',
};
for (const [key, value] of Object.entries(config)) common[(target === 'app' ? 'EXPO_PUBLIC_' : 'NEXT_PUBLIC_') + key] = value;
common.EXPO_NO_DOTENV = '1';
common.REACT_NATIVE_PACKAGER_HOSTNAME = '10.0.2.2';
common.EXPO_PACKAGER_PROXY_URL = 'http://10.0.2.2:8085';
common.EXPO_PUBLIC_PHOTO_UPLOAD_API_URL = 'http://10.0.2.2:3005';
const script = target === 'app' ? path.join(root, 'node_modules/expo/bin/cli') : path.join(admin, 'node_modules/next/dist/bin/next');
const args = target === 'app' ? ['start', '--dev-client', '--host', 'lan', '--port', '8085','--max-workers','2'] : ['dev', '--hostname', '127.0.0.1', '--port', '3005'];
const out = fs.openSync(path.join(__dirname, target + '-server.log'), 'a');
const child = spawn(process.execPath, [script, ...args], { cwd: target === 'app' ? root : admin, env: common, stdio: ['ignore', out, out], windowsHide: true });
fs.writeFileSync(path.join(__dirname, target + '-server.pid'), String(child.pid));
console.log(target + ' QA server PID ' + child.pid);
child.on('exit', code => process.exit(code ?? 0));
