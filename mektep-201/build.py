"""Сайтты бір ғана HTML файлға жинайды: python3 mektep-201/build.py ШЫҒЫС.html [--server | --cloud КОДТАР.json | --firebase БАПТАУ.json]
--server: chatgpt.site серверіне арналған нұсқа (portal.html).
--cloud: Claude Artifact нұсқасы. КОДТАР.json – {"p1": "код", …}; файлға тек хэштері түседі, оны репозиторийге қоспаңыз.
--firebase: Firestore сервері бар нұсқа. БАПТАУ.json – Firebase-тің firebaseConfig нысаны; қасында vendor/ папкасы тұруы керек."""
import base64, hashlib, json, pathlib, re, sys
d = pathlib.Path(__file__).parent
h = (d / 'index.html').read_text('utf-8')
h = h.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + (d / 'style.css').read_text('utf-8') + '</style>')
def code(f):
    s = (d / f).read_text('utf-8')
    if not {'--cloud', '--firebase'} & set(sys.argv): return s
    # cloud.js app.js ішіндегі көмекші функцияларды қолданады, сондықтан іске қосылар алдында қосылады
    if f == 'app.js':
        a = '\nif (server) server.start();'; assert s.count(a) == 1
        s = s.replace(a, '\n' + (d / 'cloud.js').read_text('utf-8') + a).replace("const hasJournal = !server || !!server.journal;", 'const hasJournal = true;')
    # Artifact мекенжайында тек қарапайым #атау жүреді: #/messages/t2 → #messages-t2
    return s.replace('#/messages/', '#messages-').replace('#/', '#').replace("location.hash.split('/')", "('/' + location.hash.slice(1).replace('-', '/')).split('/')")
if '--server' in sys.argv:
    h = h.replace('<script src="app.js">', '<script src="server.js"></script>\n<script src="app.js">')
if '--cloud' in sys.argv:
    codes = json.loads(pathlib.Path(sys.argv[sys.argv.index('--cloud') + 1]).read_text('utf-8'))
    norm = lambda c: ''.join(x for x in c.lower() if x.isalnum())
    hashes = {k: hashlib.pbkdf2_hmac('sha256', norm(c).encode(), f'm201-{k}'.encode(), 200000).hex() for k, c in codes.items()}
    h = h.replace('<script src="app.js">', '<script src="server.js"></script>\n<script>const CODES = ' + json.dumps(hashes) + ';</script>\n<script src="app.js">')
    h = h.replace(', viewport-fit=cover', '').replace('<meta name="description"', '<meta name="claude:search" content="Мектеп порталы: ата-ана баланың бағасын, кестесін, үй тапсырмасын көреді, мұғаліммен жазысады; мұғалім журнал толтырады. Көмекші-робот Зерек мектеп туралы сұрақтарға жауап береді. Қазақша және орысша, school parent portal, chatbot.">\n<meta name="description"')
if '--firebase' in sys.argv:
    conf = json.loads(pathlib.Path(sys.argv[sys.argv.index('--firebase') + 1]).read_text('utf-8'))
    users = {**{f'p{i}': '' for i in range(1, 26)}, **{f't{i}': '' for i in range(1, 9)}} # кодтар бетте жоқ, сервер тексереді
    h = h.replace('<script src="app.js">', f'<script src="server.js"></script>\n<script>const CODES = {json.dumps(users)}, FIREBASE = {json.dumps(conf)};</script>\n<script src="app.js">')
for f in ('data.js', 'bot.js', 'server.js', 'app.js'):
    h = h.replace(f'<script src="{f}"></script>', '<script>\n' + code(f) + '</script>')
for p in (d / 'img').glob('*.webp'):
    h = h.replace(f'img/{p.name}', 'data:image/webp;base64,' + base64.b64encode(p.read_bytes()).decode())
pathlib.Path(sys.argv[1]).write_text(h, 'utf-8')
