const {spawn}=require('node:child_process');const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const env={...process.env,REACT_NATIVE_PACKAGER_HOSTNAME:'127.0.0.1',EXPO_PACKAGER_PROXY_URL:'http://127.0.0.1:8085'};
delete env.EXPO_NO_DOTENV;delete env.EXPO_PUBLIC_QA_EMULATORS;
const out=fs.openSync(path.join(__dirname,'metro.log'),'a');
const child=spawn(process.execPath,[path.join(root,'node_modules/expo/bin/cli'),'start','--dev-client','--host','lan','--port','8085','--max-workers','2'],{cwd:root,env,stdio:['ignore',out,out],windowsHide:true});
fs.writeFileSync(path.join(__dirname,'metro.pid'),String(child.pid));console.log('Live-config development server started: '+child.pid);child.on('exit',code=>process.exit(code??0));
