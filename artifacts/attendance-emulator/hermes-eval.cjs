const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const targets=await (await fetch('http://127.0.0.1:8085/json/list')).json();
 if(!targets.length)throw new Error('No Hermes target');
 const WebSocket=require('ws');
 const socket=new WebSocket(targets[0].webSocketDebuggerUrl,{origin:'http://10.0.2.2:8085'});
 const expression=fs.readFileSync(path.join(__dirname,'expression.js'),'utf8');
 const timer=setTimeout(()=>{socket.close();process.exit(1)},15000);
 socket.addEventListener('open',()=>socket.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}})));
 socket.addEventListener('message',e=>{const result=JSON.parse(e.data);if(result.id===1){console.log(JSON.stringify(result.result));clearTimeout(timer);socket.close()}});
})().catch(e=>{console.error(e.message);process.exit(1)});
