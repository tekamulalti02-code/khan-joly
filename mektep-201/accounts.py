"""Firebase-те p1–p25, t1–t8 аккаунттарын ашады: python3 mektep-201/accounts.py БАПТАУ.json КОДТАР.json
КОДТАР.json ({"p1": "код", …}) репозиторийге қосылмайды."""
import json, sys, urllib.error, urllib.request
conf, codes = (json.load(open(p, encoding='utf-8')) for p in sys.argv[1:3])
for login, code in codes.items():
    body = {'email': f'{login}@mektep201.example', 'password': ''.join(c for c in code.lower() if c.isalnum()), 'returnSecureToken': False}
    req = urllib.request.Request(f"https://identitytoolkit.googleapis.com/v1/accounts:signUp?key={conf['apiKey']}", json.dumps(body).encode(), {'Content-Type': 'application/json'})
    try: urllib.request.urlopen(req); print(login, 'ашылды')
    except urllib.error.HTTPError as e: print(login, json.load(e)['error']['message'])
