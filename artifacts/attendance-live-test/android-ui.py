import sys, subprocess, time, re, xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding='utf-8')
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def adb(*args):
    return subprocess.run(['adb','-s','emulator-5554',*args],check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE).stdout
def nodes():
    adb('shell','uiautomator','dump','/sdcard/qa-window.xml')
    adb('pull','/sdcard/qa-window.xml',str(ROOT/'window.xml'))
    return list(ET.parse(ROOT/'window.xml').iter('node'))
def tap(label, exact=True):
    for n in nodes():
        values=[n.get('text',''),n.get('content-desc','')]
        if any(v==label if exact else label.lower() in v.lower() for v in values):
            x1,y1,x2,y2=map(int,re.findall(r'\d+',n.get('bounds')))
            adb('shell','input','tap',str((x1+x2)//2),str((y1+y2)//2))
            print('Tapped',label);return
    raise RuntimeError('UI element not found: '+label)
def shot(name):
    (ROOT/name).write_bytes(adb('exec-out','screencap','-p'))
def show():
    for n in nodes():
        if n.get('text') or n.get('content-desc'): print(n.get('text','')[:160],n.get('content-desc',''),n.get('bounds'))
def waittap(label):
    for attempt in range(8):
        try:tap(label);return
        except RuntimeError:time.sleep(1)
    raise RuntimeError('Timed out waiting for '+label)
if __name__=='__main__':
    if sys.argv[1]=='show':show()
    elif sys.argv[1]=='tap':tap(sys.argv[2],len(sys.argv)<4)
    elif sys.argv[1]=='shot':shot(sys.argv[2])
    elif sys.argv[1]=='waittap':waittap(sys.argv[2])
    elif sys.argv[1]=='waitfor':
        found=False
        for attempt in range(10):
            if any(n.get('text')==sys.argv[2] or n.get('content-desc')==sys.argv[2] for n in nodes()):
                found=True; print('Visible:',sys.argv[2]); break
            time.sleep(1)
        if not found: raise SystemExit('Timed out waiting for '+sys.argv[2])
