const WebSocket=require('ws');
(async()=>{
 const targets=await(await fetch('http://127.0.0.1:8085/json/list')).json();if(!targets.length)throw new Error('App runtime not ready');
 const ws=new WebSocket(targets[0].webSocketDebuggerUrl,{origin:'http://127.0.0.1:8085'});
 let next=1,poll,pulse;const timer=setTimeout(()=>{clearInterval(poll);clearInterval(pulse);ws.close();process.exit(1)},15000);
 if(process.argv[2]&&process.argv[3])pulse=setInterval(()=>require('node:child_process').execFile('adb',['-s','emulator-5554','emu','geo','fix',process.argv[3],process.argv[2]],()=>{}),1000);
 const send=expression=>ws.send(JSON.stringify({id:next++,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));
 ws.on('open',()=>send(`(()=>{const m=(suffix)=>__r(Array.from(__r.getModules()).find(([id,x])=>(x.verboseName||'').endsWith(suffix))[0]);const auth=m('src/api/firebaseClient.ts').auth;if(auth.currentUser?.uid!=='wvoFNVCDZCSOKYPTAJ0AE0CD8ru2')throw new Error('Wrong account');globalThis.__qaGPS={pending:true};m('node_modules/expo-location/build/Location.js').getCurrentPositionAsync({accuracy:4,mayShowUserSettingsDialog:false}).then(fix=>{globalThis.__qaGPS={fix,now:Date.now(),age:Date.now()-fix.timestamp}}).catch(e=>{globalThis.__qaGPS={error:e.message}});return {started:true}})()`));
 ws.on('message',raw=>{const x=JSON.parse(raw.toString());if(!x.id)return;if(x.result?.exceptionDetails){console.log('GPS read could not start');clearTimeout(timer);clearInterval(poll);clearInterval(pulse);ws.close();process.exit(1)}const value=x.result?.result?.value;if(value?.started){poll=setInterval(()=>send('globalThis.__qaGPS'),400)}else if(value&&!value.pending){console.log(JSON.stringify(value));clearTimeout(timer);clearInterval(poll);clearInterval(pulse);ws.close();process.exit(value.unavailable?1:0)}});
})().catch(e=>{console.log(e.message);process.exit(1)});

