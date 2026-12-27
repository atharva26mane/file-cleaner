import os, re, subprocess, time, xml.etree.ElementTree as X
P = 'com.badshah.filecleaner'
os.makedirs('shots', exist_ok=True)
def sh(c): return subprocess.run(['adb', 'shell', c], capture_output=True, text=True).stdout
n = 0
def shot(name):
    global n; n += 1
    open('/tmp/s.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
    subprocess.run(['convert', '/tmp/s.png', '-resize', '320x', '-quality', '70', f'shots/{n:02d}-{name}.jpg'])
def nodes():
    sh('uiautomator dump /data/local/tmp/u.xml'); t = sh('cat /data/local/tmp/u.xml')
    try: return [(x.get('text') or x.get('content-desc') or '', list(map(int, re.findall(r'\d+', x.get('bounds'))))) for x in X.fromstring(t).iter('node')]
    except X.ParseError: return []
def die(why):
    shot('failed'); print([t for t, _ in nodes() if t]); print(sh('logcat -d -t 500 *:E')[-6000:]); raise SystemExit('FAILED ' + why)
def find(text, wait=25):
    end = time.time() + wait
    while time.time() < end:
        for t, b in nodes():
            if text in t: return b
        time.sleep(1)
    die('not on screen: ' + text)
def tap(text):
    a, b, c, d = find(text); sh(f'input tap {(a+c)//2} {(b+d)//2}'); time.sleep(1.2)
def ok(what, cond):
    if not cond: die(what)
    print('ok  ' + what, flush=True)
def there(p): return sh(f'ls "{p}" 2>/dev/null').strip() != ''
S = '/sdcard/Pictures/Screenshots'
for d in (S, '/sdcard/DCIM/Camera', '/sdcard/Download'): sh(f'mkdir -p {d}')
for i, c in enumerate(['red', 'orange', 'gold', 'green', 'teal', 'blue', 'purple']):
    f = f'/tmp/shot{i}.png'
    subprocess.run(['convert', '-size', f'{700+i*10}x1200', f'gradient:{c}-white', '-pointsize', '120', '-gravity', 'center', '-annotate', '0', f'shot {i}', f], check=True)
    for to in (f'{S}/shot{i}.png', f'/sdcard/DCIM/Camera/cam{i}.png'): subprocess.run(['adb', 'push', f, to], check=True, capture_output=True)
stream = b'BT /F1 60 Tf 120 400 Td (My PDF) Tj ET'
objs = [b'<</Type/Catalog/Pages 2 0 R>>', b'<</Type/Pages/Kids[3 0 R]/Count 1>>', b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', b'<</Length %d>>stream\n%s\nendstream' % (len(stream), stream), b'<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
pdf = b'%PDF-1.4\n'; at = []
for i, o in enumerate(objs): at.append(len(pdf)); pdf += b'%d 0 obj%s endobj\n' % (i + 1, o)
x = len(pdf); pdf += b'xref\n0 6\n0000000000 65535 f \n' + b''.join(b'%010d 00000 n \n' % a for a in at) + b'trailer<</Size 6/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF\n' % x
for name in ('notes', 'My_Aadhaar', 'marksheet', 'bill', 'report'):
    open('/tmp/a.pdf', 'wb').write(pdf + b'%' + name.encode() + b'\n')
    subprocess.run(['adb', 'push', '/tmp/a.pdf', f'/sdcard/Download/{name}.pdf'], check=True, capture_output=True)
for a in ('file-cleaner', 'file-cleaner-updater'): subprocess.run(['adb', 'install', '-r', f'out/{a}.apk'], check=True)
sh('logcat -c'); sh(f'monkey -p {P} 1'); find('Allow access', 60); shot('ask')
tap('Allow access'); time.sleep(2); shot('settings')
sh(f'appops set {P} MANAGE_EXTERNAL_STORAGE allow'); sh(f'am force-stop {P}'); sh(f'monkey -p {P} 1')
find('Folder 1 of', 60); time.sleep(2); shot('setup')
total = int(next(re.search(r'Folder 1 of (\d+)', t).group(1) for t, _ in nodes() if t.startswith('Folder 1 of')))
for _ in range(total):
    names = [t for t, _ in nodes()]
    tap('Keep all' if 'Camera' in names else 'Clean'); time.sleep(1)
find('What do you want'); time.sleep(3); shot('home')
tap('Exact copies'); time.sleep(2); shot('copies')
ok('copies listed are the 7 in Screenshots', any('Move 7 files' in t for t, _ in nodes()))
ok('photo previews show', not any(t == 'PNG' for t, _ in nodes()))
tap('Move 7 files'); time.sleep(3)
ok('screenshots moved out, camera untouched', not there(S + '/shot0.png') and there('/sdcard/DCIM/Camera/cam0.png'))
find('What do you want'); shot('home2'); tap('Start swiping'); time.sleep(2.5); shot('swipe')
ok('PDF preview shows', not any(t == 'PDF' for t, _ in nodes()))
ok('Aadhaar and marksheet are not offered', any('3 left' in t for t, _ in nodes()))
def top(): return next(t[:-4] for t, _ in nodes() if t.endswith('.pdf') and not t.startswith('Open'))
w, h = map(int, re.findall(r'(\d+)x(\d+)', sh('wm size'))[-1])
def swipe(d): sh(f'input swipe {w//2} {h//2} {w//2 + d*w//3} {h//2} 250'); time.sleep(1.5)
def dl(p): return there(f'/sdcard/Download/{p}.pdf')
a = top(); swipe(-1); ok(f'left deletes ({a})', not dl(a))
b = top(); swipe(1); ok(f'right keeps ({b})', dl(b) and a != b)
tap('Undo'); tap('Undo'); ok('undo twice brings it back', dl(a) and top() == a)
def flick(d): sh(f'input swipe {w//2} {h//2} {w//2 + d*w//4} {h//2} 70'); time.sleep(1.5)
for r in range(4):
    flick(-1); ok(f'fast flick left {r + 1}', not dl(a)); tap('Undo'); ok('undo', dl(a) and top() == a)
flick(1); ok('fast flick right', dl(a) and top() != a); tap('Undo')
sh(f'input swipe {w//2} {h//2} {w//2 - 60} {h//2} 600'); time.sleep(1.5); ok('a small nudge does nothing', dl(a) and top() == a)
swipe(-1); sh('input keyevent 4'); time.sleep(4); find('Kept safe'); tap('To Delete'); time.sleep(3); shot('bin')
tap('for good'); time.sleep(1); shot('confirm')
q = [z for t, z in nodes() if t.upper() == 'DELETE'][-1]; sh(f'input tap {(q[0]+q[2])//2} {(q[1]+q[3])//2}'); time.sleep(3); shot('emptied')
ok('To Delete is really empty', sh('ls "/sdcard/File Cleaner/To Delete"').strip() == '')
ok('protected files are still there', dl('My_Aadhaar') and dl('marksheet') and there('/sdcard/DCIM/Camera/cam6.png'))
sh('input keyevent 4'); time.sleep(3); tap('Kept safe'); time.sleep(1); shot('folders'); sh('input keyevent 4'); time.sleep(4)
sh(f'input swipe {w//2} {h//2} {w//2} {h//6} 300'); time.sleep(1); tap('Check for update'); time.sleep(5); shot('updater')
print('all phone checks passed')
