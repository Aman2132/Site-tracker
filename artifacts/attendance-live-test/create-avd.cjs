const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const base=path.join(os.homedir(),'.android/avd');const name='SiteTracker_QA_API34';const dir=path.join(base,name+'.avd');
if(fs.existsSync(dir)||fs.existsSync(path.join(base,name+'.ini')))throw new Error('QA emulator name already exists; not overwriting');
fs.mkdirSync(dir);
const image=path.join(process.env.LOCALAPPDATA,'Android/Sdk/system-images/android-34/google_apis/x86_64/');
const config={'avd.ini.encoding':'UTF-8',AvdId:name,'avd.ini.displayname':'Site Tracker QA Android 14','image.sysdir.1':image,'tag.id':'google_apis','tag.display':'Google APIs','abi.type':'x86_64','hw.cpu.arch':'x86_64','hw.cpu.ncore':'2','hw.ramSize':'2048','hw.lcd.width':'1080','hw.lcd.height':'2400','hw.lcd.density':'420','hw.device.name':'pixel_6a','hw.device.manufacturer':'Google','hw.gpu.enabled':'yes','hw.gpu.mode':'auto','disk.dataPartition.size':'4G','showDeviceFrame':'no','PlayStore.enabled':'false','hw.keyboard':'yes','hw.gps':'yes','hw.initialOrientation':'Portrait','fastboot.forceColdBoot':'yes'};
fs.writeFileSync(path.join(dir,'config.ini'),Object.entries(config).map(([k,v])=>k+'='+v).join('\n')+'\n');
fs.writeFileSync(path.join(base,name+'.ini'),'avd.ini.encoding=UTF-8\npath='+dir+'\npath.rel=avd\\'+name+'.avd\ntarget=android-34\n',{flag:'wx'});
console.log('Created isolated Android 14 AVD '+name);
