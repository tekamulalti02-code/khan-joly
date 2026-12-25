/* Claude Artifact нұсқасы: сервердің орнын claude.ai деректер базасы (claude.use('db')) басады.
   server.js-тен кейін қосылады. База қолжетімсіз болса (Claude аккаунтынсыз), деректер осы браузерде ғана сақталады.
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
  let base = null, stored = {}, ready = {}; // stored – базада бар жазбалар, ready – базадан толық жауап келді
  const parse = s => { try { return JSON.parse(s) || {}; } catch { return {}; } };
  const saveLocal = () => local.set(KEY, JSON.stringify({ read: state.read, seen: state.seen, ...(base ? {} : Object.fromEntries(LISTS.map(l => [l, state[l]]))) }));
  const loadLocal = (d = parse(local.get(KEY))) => { state.read = d.read || {}; state.seen = d.seen || {}; if (!base) LISTS.forEach(l => { state[l] = clean(l, d[l]); }); };
  const remember = l => { stored[l] = new Map(state[l].map(x => [x.id, x])); };
  function goLocal() {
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
    await Promise.race([wait, Promise.all(LISTS.map(l => new Promise(done => {
      stored[l] = new Map();
      d.collection(l).limit(1000).onSnapshot(snap => {
        const known = new Set(state.grades.map(g => g.id)), first = !ready[l];
        state[l] = clean(l, snap.docs.map(x => ({ ...x.data(), id: x.id })));
        remember(l);
        if (!snap.metadata.fromCache) { ready[l] = true; done(); }
        if (Server.user) { Server.pull(); dataChanged(first ? null : known); }
      }, () => { done(); if (base) goLocal(); });
    })))]);
    loadLocal();
  };

  Object.defineProperty(Server, 'open', { get() { const h = kz().getUTCHours(); return h >= CHAT_HOURS.from && h < CHAT_HOURS.to; }, set() {} });
  const people = Object.keys(CODES).filter(k => k[0] === 'p').map(k => ({ id: k, role: 'parent', name: `Ата-ана ${k.slice(1)}`, studentId: `s${k.slice(1)}` }));
  state.users = people;
  const base6 = [84, 72, 80, 76, 82, 86, 90, 94]; // үлгі бағалар: әр оқушыда сәл өзгеше
  const pupils = people.map((u, i) => ({ id: u.studentId, name: `Оқушы ${u.id.slice(1)}`, cls: '6А', look: ['boy', 'girl', 'glasses'][i % 3], missed: [i % 4, i % 3], levels: base6.map((x, k) => x - 14 + (i * 7 + k * 11) % 20) }));

  Object.assign(Server, {
    journal: true,
    saved: save,
    pull() { this.last = this.view(); },
    view() {
      const u = this.key, vote = state.votes.find(v => v.id === u);
      return { id: u, open: this.open, student: pupils.find(s => u[0] === 'p' && s.id === `s${u.slice(1)}`), messages: state.messages, vote, stats: u === 't1' ? state.votes : null };
    },
    async api(action, data = {}) {
      if (action === 'login') {
        await this.ready;
        const code = data.code.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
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
    exit() { this.seq++; tab.del('key'); this.key = this.user = this.last = null; this.setStudents([]); resetView(); go('#/login'); },
    async start() {
      this.setStudents([]); render();
      this.ready = connect().catch(() => { base = null; loadLocal(); });
      const key = tab.get('key'); if (!key) return;
      await this.ready;
      if (this.user || !Object.hasOwn(CODES, key)) return;
      this.key = key; await this.sync(); render(); lastPage = location.hash.split('/')[1] || 'news';
    },
  });
  addEventListener('storage', e => {
    if (e.key !== KEY || base) return;
    const known = new Set(state.grades.map(g => g.id));
    loadLocal(); if (Server.user) { Server.pull(); dataChanged(known); }
  });
}
