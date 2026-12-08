const readline=require('node:readline'),WebSocket=require('ws');
console.log('Ready for credentials; input is not echoed or written to disk.');
if(process.stdin.isTTY)process.stdin.setRawMode(true);
readline.createInterface({input:process.stdin,terminal:false}).once('line',async line=>{try{
 const input=JSON.parse(line);const targets=await(await fetch('http://127.0.0.1:8085/json/list')).json();if(!targets.length)throw new Error('App runtime is not ready');
 const socket=new WebSocket(targets[0].webSocketDebuggerUrl,{origin:'http://127.0.0.1:8085'});
 const expression=`(()=>{const m=(suffix)=>__r(Array.from(__r.getModules()).find(([id,x])=>(x.verboseName||'').endsWith(suffix))[0]);const client=m('src/api/firebaseClient.ts');if(client.firestore.app.options.projectId!=='site-tracker-2b786')throw new Error('Wrong Firebase project');return m('src/services/authService.ts').signIn(${JSON.stringify(input.email)},${JSON.stringify(input.password)}).then(user=>({uid:user.uid}))})()`;
 const timer=setTimeout(()=>{socket.close();console.log('Sign-in timed out');process.exit(1)},45000);
 socket.on('open',()=>socket.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}})));
 socket.on('message',raw=>{const x=JSON.parse(raw.toString());if(x.id!==1)return;clearTimeout(timer);socket.close();if(x.result?.exceptionDetails){console.log('App sign-in failed');process.exit(1)}console.log(JSON.stringify(x.result?.result?.value));process.exit(0)});
 }catch(e){console.log(e.message);process.exit(1)}});
