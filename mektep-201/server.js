/* Серверлі нұсқа (chatgpt.site): аккаунттар, хаттар мен сауалнама /api/portal арқылы сақталады.
   Бұл файл тек «build.py --server» жинағанда қосылады; онсыз сайт браузер жадымен жұмыс істейді. */
const Server = {
  key: null, user: null, last: null, open: false, sending: false, seq: 0,
  db: { users: Array.from({ length: 25 }, (_, i) => ({ id: `p${i + 1}`, role: 'parent', name: `Ата-ана ${i + 1}`, studentId: `s${i + 1}` })), messages: [], read: {}, grades: [], homework: [], seen: {} },

  async api(action, data = {}) {
    // Файл сайттан тыс ашылса, сервер жоқ: браузердің түсініксіз қатесінің орнына не істеу керегін айтамыз
    if (!/^https?:$/.test(location.protocol)) throw Error(L('Бұл – жүктелген файл, мұнда сервер жоқ. Кодпен кіру үшін сайттың сілтемесін ашыңыз.', 'Это скачанный файл, сервера здесь нет. Чтобы войти с кодом, откройте ссылку сайта.'));
    const r = await fetch('/api/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, key: this.key, ...data }) });
    const out = await r.json().catch(() => ({ error: L('Сервер жауап бермеді. Сайттың сілтемесін ашып, қайталап көріңіз.', 'Сервер не ответил. Откройте ссылку сайта и попробуйте снова.') }));
    if (out.error) throw Error(out.error);
    return out;
  },
  async sync(action = 'read', data = {}) {
    const n = ++this.seq, res = await this.api(action, data);
    if (n !== this.seq) return;
    const people = [...this.db.users, ...TEACHERS.slice(0, 8).map(t => ({ ...t, role: 'teacher' }))];
    this.user = people.find(u => u.id === res.id);
    this.setStudents(res.student ? [res.student] : this.db.users.map((u, k) => ({ id: u.studentId, name: `Оқушы ${k + 1}`, cls: '6А' })));
    this.open = res.open;
    const changed = this.last?.messages.at(-1)?.id !== res.messages.at(-1)?.id;
    this.db.messages = res.messages; this.last = res;
    if (changed) refresh();
    updateHours();
  },
  setStudents(list) { STUDENTS.splice(0, STUDENTS.length, ...list); },
  exit() {
    this.api('logout').catch(() => {});
    this.seq++; tab.del('key');
    this.key = this.user = this.last = null; this.db.messages = []; this.db.read = {}; this.setStudents([]);
    resetView(); go('#/login');
  },
  async start() {
    this.setStudents([]);
    this.key = tab.get('key');
    if (this.key) try { await this.sync(); } catch { tab.del('key'); this.key = null; }
    render(); lastPage = this.user ? location.hash.split('/')[1] || 'news' : 'login';
    setInterval(async () => {
      if (!this.user || this.sending || document.visibilityState !== 'visible' || !location.hash.includes('messages')) return;
      try { await this.sync(); } catch (e) {
        if (e.message.includes('қайта кіріңіз')) this.exit();
        else if ($('.hours')) $('.hours').textContent = L('Байланыс үзілді. Қайта қосылуда…', 'Связь прервалась. Подключаемся…');
      }
    }, 4000);
  },
  async send(form, to) {
    const ta = form.elements.text, body = ta.value.trim();
    if (!body || !this.open || this.sending) return;
    this.sending = true; ta.readOnly = true;
    try { await this.sync('send', { body, to }); ta.value = ''; refresh(); } catch (e) { toast(e.message); } finally { this.sending = false; ta.readOnly = false; ta.focus(); }
  },

  authForm() {
    return `<h2>${L('Жеке кабинет', 'Личный кабинет')}</h2><p>${L('Ата-ана мен мұғалімге арналған оқу порталы', 'Учебный портал для родителей и учителей')}</p>
      <form id="auth"><label>Логин<input name="login" required autocomplete="username" autocapitalize="none" placeholder="${L('Мысалы, p1 немесе t1', 'Например, p1 или t1')}"></label>
        <label>${L('Жеке код', 'Личный код')}<input type="password" name="code" required autocomplete="current-password" placeholder="${L('Жоба жетекшісі берген код', 'Код от руководителя проекта')}"></label>
        <p role="alert" class="error"></p><button class="btn primary">${L('Кіру', 'Войти')}</button></form>
      <div class="demo"><p><b>${L('Кестені кодсыз тексеру', 'Посмотреть расписание без кода')}</b></p><div class="demo-row"><button class="btn" data-class="6А">${L('6А сыныбы', '6А класс')}</button><button class="btn" data-class="8Ә">${L('8Ә сыныбы', '8Ә класс')}</button></div>
        <p class="note">${L('Тек оқу үлгісі. Нақты бала туралы мәлімет енгізбеңіз. Кодпен жіберген хат пен сауалнама жауабы серверде сақталады.', 'Только учебный пример. Не вводите сведения о реальном ребёнке. Сообщения и ответы на опрос, отправленные с кодом, хранятся на сервере.')}${this.journal && !this.shared ? L(' Claude аккаунтынсыз ашсаңыз, олар тек осы құрылғыда қалады.', ' Без аккаунта Claude они остаются только на этом устройстве.') : ''}</p></div>`;
  },
  bindAuth() {
    $$('[data-class]').forEach(b => b.onclick = () => { botLog = null; openBot(b.dataset.class); });
    $('#auth').onsubmit = async e => {
      e.preventDefault();
      const f = e.currentTarget, btn = $('button', f); btn.disabled = true; $('.error', f).textContent = '';
      try {
        this.key = (await this.api('login', { login: f.elements.login.value.trim().toLowerCase(), code: f.elements.code.value.trim() })).key;
        tab.set('key', this.key); await this.sync(); resetView(); go('#/news');
      } catch (err) { $('.error', f).textContent = err.message; btn.disabled = false; }
    };
  },

  survey() {
    const FIELDS = ['found', 'speed', 'useful', 'feature'], last = this.last;
    const questions = [
      [L('Кестені көмексіз таптыңыз ба?', 'Нашли расписание без подсказки?'), L('Иә', 'Да'), L('Жоқ', 'Нет')],
      [L('Қанша уақыт кетті?', 'Сколько времени ушло?'), L('30 секундқа дейін', 'До 30 секунд'), L('31–60 секунд', '31–60 секунд'), L('Бір минуттан көп', 'Больше минуты'), L('Таба алмадым', 'Не нашёл(ла)')],
      [L('Ботты қайта қолданар ма едіңіз?', 'Воспользуетесь ботом ещё раз?'), L('Иә', 'Да'), L('Жоқ', 'Нет'), L('Әлі шешпедім', 'Пока не решил(а)')],
      [L('Қай мүмкіндік маңызды?', 'Какая функция важнее?'), L('Кесте', 'Расписание'), L('Үлгерім', 'Оценки'), L('Хат алмасу', 'Переписка'), L('Жаңалықтар', 'Новости')],
    ];
    const chosen = last.vote ? FIELDS.map(k => last.vote[k]) : [];
    const stats = last.stats ? ['p', 't'].map(r => { const rows = last.stats.filter(x => x.role === r); return `<h2 class="page-title">${r === 'p' ? L('Ата-аналар', 'Родители') : L('Мұғалімдер', 'Учителя')} (${rows.length})</h2>${questions.map(([q, ...opts], i) => `<p><b>${q}</b><br>${opts.map((o, j) => `${o}: ${rows.filter(x => x[FIELDS[i]] === j).length}`).join(', ')}</p>`).join('')}`; }).join('') : '';
    shell(this.user, 'survey', `<h1>${L('Кері байланыс', 'Обратная связь')}</h1><p>${L('Қатысу ерікті. Жауап оқу аккаунтымен сақталады. Қайта жібергенде бұрынғы жауап ауысады.', 'Участие добровольное. Ответ сохраняется с учебным аккаунтом. Повторная отправка заменит прежний ответ.')}</p>
      <form id="vote">${questions.map(([q, ...opts], i) => `<fieldset><legend>${q}</legend>${opts.map((v, j) => `<label><input type="radio" name="q${i}" required value="${j}" ${chosen[i] === j ? 'checked' : ''}> ${v}</label>`).join('')}</fieldset>`).join('')}<button class="btn primary">${L('Жауапты сақтау', 'Сохранить ответ')}</button> <span role="status">${chosen.length ? L('Жауап сақталды.', 'Ответ сохранён.') : ''}</span></form>${stats}`);
    $('#vote').onsubmit = async e => {
      e.preventDefault(); const a = new FormData(e.currentTarget);
      try { await this.sync('vote', { answers: [0, 1, 2, 3].map(i => +a.get(`q${i}`)) }); this.survey(); } catch (err) { $('[role=status]').textContent = err.message; }
    };
  },
};
