import importlib.util, time, json
from pathlib import Path
root=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('qa_ui',root/'android-ui.py')
ui=importlib.util.module_from_spec(spec);spec.loader.exec_module(ui)
ui.adb('shell','settings','put','secure','location_mode','0')
time.sleep(1)
# Android 17 displays a system warning when the test toggles device location.
# Dismiss that setup warning before measuring the app's checkout action.
for label in ['Close','No thanks']:
    try: ui.tap(label)
    except RuntimeError: pass
start=time.monotonic()
ui.tap('Check out')
result={'checkoutCompleted':False,'settingsDialog':False}
for i in range(6):
    nodes=ui.nodes();texts=[n.get('text','') for n in nodes]
    if any('For a better experience' in text for text in texts):
        result['settingsDialog']=True;break
    if 'Check in' in texts:
        result['checkoutCompleted']=True;break
    time.sleep(1)
result['elapsedSeconds']=round(time.monotonic()-start,2)
ui.shot('android-gps-off-after-fix.png')
ui.adb('shell','settings','put','secure','location_mode','3')
(root/'gps-off-retest.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result))
if not result['checkoutCompleted'] or result['settingsDialog']:raise SystemExit(1)
