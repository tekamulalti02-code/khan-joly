/* Claude Artifact нұсқасы: сервердің орнын claude.ai деректер базасы (claude.use('db')) басады.
   server.js-тен кейін қосылады. База қолжетімсіз болса (Claude аккаунтынсыз), деректер осы браузерде ғана сақталады.
   FIREBASE баптауы берілсе (build.py --firebase), база – Firestore: кодты және рұқсатты сервер тексереді (firestore.rules).
   CODES – {логин: PBKDF2 хэш}, оны build.py қосады; кодтардың өзі файлға жазылмайды. */
{
  const LISTS = ['messages', 'grades', 'homework', 'votes'], KEY = 'm201cloud', state = Server.db;
  Object.assign(state, { votes: [] });
  const id = /^[\w-]{1,40}$/, day = /^\d{4}-\d\d-\d\d$/;
  // Ортақ базадан келген жазба тексерілмей бетке шықпайды
  const lesson = x => id.test(x.t) && Object.hasOwn(CLASSES, x.cls) && Object.hasOwn(CLASSES[x.cls].subjects, x.subject) && day.test(x.date);
  const valid = {
    messages: x => id.test(x.p) && id.test(x.t) && ['p', 't'].includes(x.from) && typeof x.text === 'string',
    grades: x => lesson(x) && id.test(x.s) && Number.isInteger(x.score) && x.score >= 1 && x.score <= 10,
    homework: x => lesson(x) && typeof x.text === 'string',
    votes: x => ['p', 't'].includes(x.role) && [x.found, x.speed, x.useful, x.feature].every(Number.isInteger),
  };
  const clean = (list, rows) => (Array.isArray(rows) ? rows : []).filter(x => x && id.test(x.id) && Number.isFinite(x.ts) && valid[list](x));
  const FB = typeof FIREBASE === 'undefined' ? null : FIREBASE, MAIL = '@mektep201.example';
  const plain = code => code.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  let auth = null, offs = [];
  let base = null, stored = {}, ready = {}; // stored – базада бар жазбалар, ready – базадан толық жауап келді
  const parse = s => { try { return JSON.parse(s) || {}; } catch { return {}; } };
  const saveLocal = () => local.set(KEY, JSON.stringify({ read: state.read, seen: state.seen, ...(base ? {} : Object.fromEntries(LISTS.map(l => [l, state[l]]))) }));
  const loadLocal = (d = parse(local.get(KEY))) => { state.read = d.read || {}; state.seen = d.seen || {}; if (!base) LISTS.forEach(l => { state[l] = clean(l, d[l]); }); };
  const remember = l => { stored[l] = new Map(state[l].map(x => [x.id, x])); };
  function goLocal() {
    if (FB) return toast(L('Сервермен байланыс үзілді. Бетті жаңартыңыз.', 'Связь с сервером прервалась. Обновите страницу.'));
    base = null; saveLocal();
    toast(L('Сынақ режимі: жазғаныңыз тек осы құрылғыда сақталады.', 'Пробный режим: записи хранятся только на этом устройстве.'));
  }
  async function save() {
    saveLocal();
    if (!base) return;
    const ops = [];
    for (const l of LISTS) {
      const now = new Map(state[l].map(x => [x.id, x]));
      for (const [k, x] of now) if (stored[l].get(k) !== x) ops.push(() => base.doc(`${l}/${k}`).set(x));
      for (const k of stored[l].keys()) if (!now.has(k)) ops.push(() => base.doc(`${l}/${k}`).delete());
      stored[l] = now;
    }
    for (const op of ops) try { await op(); } catch (e) {
      if (FB && !base) return; // шығып кетті
      if (FB && e?.code === 'permission-denied') { toast(L('Сервер қабылдамады. Хат тек 08:00–18:00 аралығында жіберіледі.', 'Сервер не принял запись. Сообщения отправляются только с 08:00 до 18:00.')); continue; }
      if (e?.code === 'unavailable') { await new Promise(r => setTimeout(r, 700)); try { await op(); continue; } catch { /* төменде айтамыз */ } }
      if (['invalid_argument', 'revoked', 'not_granted', 'capability_disabled'].includes(e?.code)) return base && goLocal();
      toast(L('Сақталмады. Интернетті тексеріп, қайталап көріңіз.', 'Не сохранилось. Проверьте интернет и попробуйте снова.'));
    }
  }
  const connect = async () => {
    const wait = new Promise(r => setTimeout(r, 10000, null));
    const [d, user] = await Promise.race([Promise.all([window.claude?.use('db'), window.claude?.use('user')]), wait.then(() => [])]);
    if (!d || await user?.can('data.write') === false) return loadLocal();
    base = d;
    await listen(l => d.collection(l).limit(1000), wait);
    loadLocal();
  };
  const listen = (query, wait) => Promise.race([wait, Promise.all(LISTS.map(l => new Promise(done => {
      stored[l] = new Map(); ready[l] = false;
      const next = snap => {
        const known = new Set(state.grades.map(g => g.id)), first = !ready[l];
        state[l] = clean(l, snap.docs.map(x => ({ ...x.data(), id: x.id })));
        remember(l);
        if (!snap.metadata.fromCache) { ready[l] = true; done(); }
        if (Server.user) { Server.pull(); dataChanged(first ? null : known); }
      }, fail = () => { done(); if (base) goLocal(); };
      offs.push(FB ? query(l).onSnapshot({ includeMetadataChanges: true }, next, fail) : query(l).onSnapshot(next, fail));
    })))]);

  /* ---------- Firebase ---------- */
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  async function firebaseStart() {
    for (const n of ['app', 'auth', 'firestore']) await script(`vendor/firebase-${n}-compat.js`);
    firebase.initializeApp(FB);
    auth = firebase.auth();
    if (FB.emulator) { auth.useEmulator('http://127.0.0.1:9099', { disableWarnings: true }); firebase.firestore().useEmulator('127.0.0.1', 8180); }
    await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION); // әр қойындыда бөлек кіруге болады
    return new Promise(r => { const off = auth.onAuthStateChanged(u => { off(); r(u); }); });
  }
  // Әр адам тек өзіне қатысты жазбаларды сұрайды, басқасын сервер бермейді
  async function openBase(u) {
    base = firebase.firestore(); loadLocal();
    const parent = u[0] === 'p', c = l => base.collection(l), mine = { messages: () => c('messages').where(parent ? 'p' : 't', '==', u), grades: () => parent ? c('grades').where('s', '==', `s${u.slice(1)}`) : c('grades').where('t', '==', u), homework: () => c('homework'), votes: () => u === 't1' ? c('votes') : c('votes').where('id', '==', u) };
    await listen(l => mine[l](), new Promise(r => setTimeout(r, 10000)));
  }
  function closeBase() {
    offs.forEach(f => f()); offs = []; base = null;
    LISTS.forEach(l => { state[l] = []; });
    auth.signOut().catch(() => {});
  }

  Object.defineProperty(Server, 'open', { get() { const h = kz().getUTCHours(); return h >= CHAT_HOURS.from && h < CHAT_HOURS.to; }, set() {} });
  const people = Object.keys(CODES).filter(k => k[0] === 'p').map(k => ({ id: k, role: 'parent', name: `Ата-ана ${k.slice(1)}`, studentId: `s${k.slice(1)}` }));
  state.users = people;
  const base6 = [84, 72, 80, 76, 82, 86, 90, 94]; // үлгі бағалар: әр оқушыда сәл өзгеше
  const pupils = people.map((u, i) => ({ id: u.studentId, name: `Оқушы ${u.id.slice(1)}`, cls: '6А', look: ['boy', 'girl', 'glasses'][i % 3], missed: [i % 4, i % 3], levels: base6.map((x, k) => x - 14 + (i * 7 + k * 11) % 20) }));

  Object.assign(Server, {
    journal: true, shared: !!FB,
    saved: save,
    pull() { this.last = this.view(); },
    view() {
      const u = this.key, vote = state.votes.find(v => v.id === u);
      return { id: u, open: this.open, student: pupils.find(s => u[0] === 'p' && s.id === `s${u.slice(1)}`), messages: state.messages, vote, stats: u === 't1' ? state.votes : null };
    },
    async api(action, data = {}) {
      if (action === 'login') {
        const failed = await this.ready;
        const code = plain(data.code);
        if (FB) {
          if (failed === 'offline') { this.ready = firebaseStart().catch(() => 'offline'); throw Error(L('Серверге қосыла алмадық. Интернетті тексеріп, қайталап көріңіз.', 'Нет связи с сервером. Проверьте интернет и попробуйте снова.')); }
          try { await auth.signInWithEmailAndPassword(data.login + MAIL, code); } catch (e) {
            if (e.code === 'auth/network-request-failed') throw Error(L('Интернет жоқ. Қосылып, қайталап көріңіз.', 'Нет интернета. Подключитесь и попробуйте снова.'));
            if (e.code === 'auth/too-many-requests') throw Error(L('Қате код тым көп енгізілді. Біраздан кейін қайталаңыз.', 'Слишком много неверных попыток. Попробуйте позже.'));
            throw Error(L('Логин немесе код қате. Қайта тексеріңіз.', 'Неверный логин или код. Проверьте ещё раз.'));
          }
          await openBase(data.login);
          return { key: data.login };
        }
        if (!Object.hasOwn(CODES, data.login) || await hash(code, `m201-${data.login}`) !== CODES[data.login]) throw Error(L('Логин немесе код қате. Қайта тексеріңіз.', 'Неверный логин или код. Проверьте ещё раз.'));
        return { key: data.login };
      }
      if (action === 'logout') return {};
      const u = this.key, ts = Date.now();
      if (!Object.hasOwn(CODES, u)) throw Error('қайта кіріңіз');
      if (action === 'send') { const p = u[0] === 'p'; change(d => { d.messages = [...d.messages, { id: uid(), p: p ? u : data.to, t: p ? data.to : u, from: u[0], text: data.body, ts }]; }); }
      if (action === 'vote') { const [found, speed, useful, feature] = data.answers; change(d => { d.votes = [...d.votes.filter(v => v.id !== u), { id: u, role: u[0], found, speed, useful, feature, ts }]; }); }
      return this.view();
    },
    exit() { this.seq++; if (FB) closeBase(); tab.del('key'); this.key = this.user = this.last = null; this.setStudents([]); resetView(); go('#/login'); },
    async start() {
      this.setStudents([]); render();
      if (FB) {
        this.ready = firebaseStart().catch(() => 'offline');
        const u = await this.ready, key = u?.email?.split('@')[0];
        if (this.user || !key || !Object.hasOwn(CODES, key)) return;
        this.key = key; await openBase(key); await this.sync(); render(); lastPage = location.hash.split('/')[1] || 'news';
        return;
      }
      this.ready = connect().catch(() => { base = null; loadLocal(); });
      const key = tab.get('key'); if (!key) return;
      await this.ready;
      if (this.user || !Object.hasOwn(CODES, key)) return;
      this.key = key; await this.sync(); render(); lastPage = location.hash.split('/')[1] || 'news';
    },
  });
  addEventListener('storage', e => {
    if (e.key !== KEY || base || FB) return;
    const known = new Set(state.grades.map(g => g.id));
    loadLocal(); if (Server.user) { Server.pull(); dataChanged(known); }
  });
}
