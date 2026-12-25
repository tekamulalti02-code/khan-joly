/* Ата-аналар порталы. Деректер осы браузердің жадында сақталады (прототип). */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app'), botEl = $('#bot');
const server = typeof Server === 'undefined' ? null : Server; // server.js қосылса – серверлі нұсқа
const hasJournal = !server || !!server.journal; // chatgpt.site серверінде журнал жоқ

/* ---------- Сақтау ---------- */
const memory = {};
const storage = kind => ({
  get(k) { try { return window[kind].getItem(k); } catch { return memory[kind + k] ?? null; } },
  set(k, v) { try { window[kind].setItem(k, v); } catch { memory[kind + k] = v; } },
  del(k) { try { window[kind].removeItem(k); } catch { delete memory[kind + k]; } },
});
const local = storage('localStorage');
const tab = storage('sessionStorage'); // әр қойындыда бөлек кіруге болады

function db() {
  if (server) return server.db;
  let saved = {};
  try { saved = JSON.parse(local.get('mektep201')) || {}; } catch { /* бүлінген дерек: қайта құрамыз */ }
  return { users: [DEMO_PARENT], messages: DEMO_MESSAGES, read: {}, grades: DEMO_GRADES, homework: [], seen: {}, ...saved };
}
function change(fn) { if (server) { fn(server.db); server.saved?.(); return; } const d = db(); fn(d); local.set('mektep201', JSON.stringify(d)); }

/* ---------- Тіл ---------- */
let lang = local.get('m201lang') === 'ru' ? 'ru' : 'kk';
const L = (kk, ru) => lang === 'ru' ? ru : kk;
const tr = s => lang === 'ru' ? RU[s] || s : s; // data.js деректерінің аудармасы
const langButton = () => `<button class="lang" data-lang aria-label="${L('Русский язык', 'Қазақ тілі')}">${L('Рус', 'Қаз')}</button>`;
function switchLang() {
  lang = L('ru', 'kk'); local.set('m201lang', lang);
  botLog = null; const open = !botEl.hidden; render(); if (open) openBot(me() ? null : sampleClass); else $('[data-lang]').focus();
}

/* ---------- Пайдаланушы ---------- */
const teacherUser = t => ({ id: t.id, role: 'teacher', name: t.name, phone: t.phone, demo: true });
const allUsers = () => [...db().users, ...TEACHERS.map(teacherUser)];
const me = () => server ? server.user : allUsers().find(u => u.id === tab.get('m201user'));
const studentOf = u => STUDENTS.find(s => s.id === u?.studentId);
const teacherById = id => TEACHERS.find(t => t.id === id);

function normPhone(v) {
  let d = v.replace(/\D/g, '');
  if (d.length === 10) d = '7' + d;
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  return /^7\d{10}$/.test(d) ? d : null;
}
async function hash(password, salt) {
  const e = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', e.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode(salt), iterations: 200000 }, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);


/* ---------- Уақыт (Қазақстан, UTC+5) ---------- */
const kz = (ts = Date.now()) => new Date(ts + 5 * 3600e3);
const isOpen = () => { if (server) return server.open; const h = kz().getUTCHours(); return h >= CHAT_HOURS.from && h < CHAT_HOURS.to; };
const MON = { kk: ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'], ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'] };
const MON_TITLE = { kk: MON.kk.map(m => m[0].toUpperCase() + m.slice(1)), ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'] };
const WD = { kk: ['жексенбі', 'дүйсенбі', 'сейсенбі', 'сәрсенбі', 'бейсенбі', 'жұма', 'сенбі'], ru: ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'] };
const WD2 = { kk: ['Жс', 'Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб'], ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'] };
const wdOf = iso => new Date(iso).getUTCDay();
const weekday = iso => WD[lang][wdOf(iso)];
const month = iso => MON[lang][+iso.slice(5, 7) - 1];
const dayText = iso => `${+iso.slice(8, 10)} ${month(iso)}`;
const rangeText = x => x.to ? `${x.from.slice(0, 7) === x.to.slice(0, 7) ? +x.from.slice(8) : dayText(x.from)} – ${dayText(x.to)}` : dayText(x.from);
const short = iso => `${iso.slice(8)}.${iso.slice(5, 7)}`;
const isoOf = ts => kz(ts).toISOString().slice(0, 10);
const todayIso = () => isoOf(Date.now());
const clock = ts => kz(ts).toISOString().slice(11, 16);
const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many;

/* ---------- Кіру және тіркелу ---------- */
function renderAuth(mode) {
  const reg = mode === 'register';
  app.innerHTML = `
  <main class="auth">
    <section class="auth-side"><img src="${SCHOOL.photo}" alt="">
      ${langButton()}
      <p class="auth-school">${L('мектеп', 'школа')}</p>
      <p class="auth-num" aria-hidden="true">201</p>
      <h1>${L('Балаңыздың мектептегі күні бір жерде', 'Школьный день ребёнка в одном месте')}</h1>
      <p>${L('Жаңалықтар, бағалар, үй тапсырмасы және мұғалімдермен байланыс.', 'Новости, оценки, домашние задания и связь с учителями.')}</p>
      <button class="btn ghost-light" data-bot>${L('Зерекке сұрақ қою', 'Спросить Зерека')}</button>
      <img class="auth-bot" src="img/zerek.webp" alt="">
    </section>
    <section class="auth-main">${server ? server.authForm() : `
      <div class="seg" role="group" aria-label="${L('Кіру немесе тіркелу', 'Вход или регистрация')}">
        <a href="#/login" ${reg ? '' : 'aria-current="page"'}>${L('Кіру', 'Вход')}</a>
        <a href="#/register" ${reg ? 'aria-current="page"' : ''}>${L('Тіркелу', 'Регистрация')}</a>
      </div>
      <form id="auth" novalidate>
        ${reg ? `<label>${L('Аты-жөніңіз', 'Имя и фамилия')}<input name="name" autocomplete="name" maxlength="60"></label>` : ''}
        <label>${L('Телефон нөмірі', 'Номер телефона')}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 7XX XXX XX XX" maxlength="20"></label>
        ${reg ? `<label>${L('Баланың коды', 'Код ребёнка')}<input name="code" placeholder="201-0000" autocomplete="off" maxlength="12"><small>${L('Кодты сынып жетекшісі береді', 'Код выдаёт классный руководитель')}</small></label>` : ''}
        <label>${L('Құпиясөз', 'Пароль')}<input name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" maxlength="100">${reg ? `<small>${L('Кемінде 6 таңба', 'Не меньше 6 символов')}</small>` : ''}</label>
        <p class="error" role="alert"></p>
        <button class="btn primary">${reg ? L('Тіркелу', 'Зарегистрироваться') : L('Кіру', 'Войти')}</button>
      </form>
      <div class="demo">
        <p><b>${L('Сайтты байқап көру', 'Попробовать сайт')}</b></p>
        ${reg ? `<p>${L('Бос кодтар', 'Свободные коды')}: ${STUDENTS.slice(1).map(s => `<button class="link" data-code="${s.code}">${s.code}</button> (${esc(s.name)}, ${s.cls})`).join(', ')}. ${L('Бұл – прототип, басқа жерде қолданатын құпиясөзіңізді жазбаңыз.', 'Это прототип: не вводите пароль, которым пользуетесь в других местах.')}</p>`
      : `<div class="demo-row"><button class="btn" data-demo="p1">${L('Ата-ана болып кіру', 'Войти как родитель')}</button><button class="btn" data-demo="t2">${L('Мұғалім болып кіру', 'Войти как учитель')}</button></div>`}
      </div>`}
    </section>
  </main>`;

  if (server) return server.bindAuth();
  const form = $('#auth'), err = $('.error', form);
  const fail = (msg, field) => { err.textContent = msg; form.elements[field]?.focus(); };
  form.onsubmit = async e => {
    e.preventDefault();
    err.textContent = '';
    const v = Object.fromEntries(new FormData(form));
    const phone = normPhone(v.phone);
    if (reg && v.name.trim().length < 2) return fail(L('Аты-жөніңізді жазыңыз.', 'Укажите имя и фамилию.'), 'name');
    if (!phone) return fail(L('Телефон нөмірін толық жазыңыз, мысалы +7 701 234 56 78.', 'Введите номер полностью, например +7 701 234 56 78.'), 'phone');
    const existing = allUsers().find(u => u.phone === phone);
    if (reg) {
      const student = STUDENTS.find(s => s.code.replace(/\D/g, '') === v.code.replace(/\D/g, ''));
      if (!student) return fail(L('Мұндай код табылмады. Сынып жетекшісі берген кодты тексеріңіз.', 'Такой код не найден. Проверьте код, который выдал классный руководитель.'), 'code');
      if (v.password.length < 6) return fail(L('Құпиясөз кемінде 6 таңбадан тұруы керек.', 'Пароль должен быть не короче 6 символов.'), 'password');
      if (existing) return fail(L('Бұл нөмір тіркелген. «Кіру» бөліміне өтіңіз.', 'Этот номер уже зарегистрирован. Перейдите во «Вход».'), 'phone');
      const btn = $('button', form); btn.disabled = true;
      try {
        const u = { id: 'p' + uid(), role: 'parent', name: v.name.trim(), phone, studentId: student.id };
        u.hash = await hash(v.password, u.id);
        change(d => d.users.push(u));
        enter(u.id);
      } catch { btn.disabled = false; fail(L('Тіркелу үшін сайтты https:// немесе localhost арқылы ашыңыз.', 'Для регистрации откройте сайт через https:// или localhost.')); }
    } else {
      let ok = false;
      try { ok = existing && (existing.demo ? v.password === DEMO_PASSWORD : await hash(v.password, existing.id) === existing.hash); } catch { /* ok = false */ }
      if (!ok) return fail(L('Телефон немесе құпиясөз қате.', 'Неверный телефон или пароль.'), 'password');
      enter(existing.id);
    }
  };
  $$('[data-demo]').forEach(b => b.onclick = () => enter(b.dataset.demo));
  $$('[data-code]').forEach(b => b.onclick = () => { form.elements.code.value = b.dataset.code; });
}
function resetView() { botLog = null; botEl.hidden = true; quarter = weekStart = shownDay = calMonth = null; gradeView = 'subject'; }
function enter(id) { tab.set('m201user', id); resetView(); go('#/news'); }
function go(h) { if (location.hash === h) navigate(); else location.hash = h; }

/* ---------- Қаңқа ---------- */
const ICON = {
  news: '<path d="M4 5h12v14H6a2 2 0 0 1-2-2zM16 9h4v8a2 2 0 0 1-4 0M7 9h6M7 12.5h6M7 16h4"/>',
  grades: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  journal: '<path d="M5 4h11l3 3v13H5zM8.5 12.5l2.5 2.5 4.5-5"/>',
  timetable: '<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V8M15.5 3.5V8"/>',
  messages: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

function shell(user, page, body) {
  const st = studentOf(user), n = unread(user), parent = user.role === 'parent', news = parent ? newGrades(user).length : 0;
  const link = (id, label, ic = id) => `<a href="#/${id}" ${page === id || (ic === 'timetable' && ['calendar', 'club-page'].includes(page)) ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span>${id === 'messages' ? `<b class="count" ${n ? '' : 'hidden'}>${n}</b>` : ''}</a>`;
  document.documentElement.lang = lang;
  document.title = L('№201 мектеп: ата-аналар порталы', 'Школа №201: портал для родителей');
  app.innerHTML = `
  <header class="top">
    <a class="logo" href="#/news"><b>201</b> ${L('мектеп', 'школа')}</a>
    <nav aria-label="${L('Негізгі бөлімдер', 'Основные разделы')}">
      ${link('news', L('Жаңалықтар', 'Новости'))}
      ${parent ? link('grades', L('Үлгерім', 'Оценки')) : !hasJournal ? '' : link('journal', 'Журнал')}
      ${parent ? link('timetable', L('Кесте', 'Расписание')) : link('calendar', L('Күнтізбе', 'Календарь'), 'timetable')}
      ${link('messages', parent ? L('Мұғалімдер', 'Учителя') : L('Ата-аналар', 'Родители'))}
      <button data-bot><img src="img/zerek-face.webp" alt=""><span>Зерек</span></button>
    </nav>
    <div class="who"><span><b>${esc(user.name)}</b><small>${st ? `${esc(st.name)}, ${st.cls}` : esc(tr(teacherById(user.id).subject))}</small></span>
      ${parent && hasJournal ? `<button class="bell" data-bell aria-expanded="false" aria-label="${L('Хабарландырулар', 'Уведомления')}">${icon('bell')}<b class="count" ${news ? '' : 'hidden'}>${news}</b></button>` : ''}
      ${langButton()}<button class="link" id="logout">${L('Шығу', 'Выйти')}</button></div>
    <div class="notices" id="notices" hidden></div>
  </header>
  <main class="page ${page}">${body}</main>`;
  $('#logout').onclick = () => { if (server) return server.exit(); tab.del('m201user'); resetView(); go('#/login'); };
}

/* ---------- Жаңа баға туралы хабарландыру ---------- */
const myGrades = u => db().grades.filter(g => g.s === u.studentId).sort((a, b) => b.ts - a.ts);
const newGrades = u => { const seen = db().seen[u.id] || 0; return myGrades(u).filter(g => g.ts > seen); };
function toggleNotices(show = $('#notices').hidden) {
  const user = me(), box = $('#notices'), bell = $('[data-bell]');
  if (!box || !bell) return;
  box.hidden = !show; bell.setAttribute('aria-expanded', show);
  if (!show) return;
  const fresh = new Set(newGrades(user).map(g => g.id)), list = myGrades(user).slice(0, 10);
  box.innerHTML = `<h2>${L('Жаңа бағалар', 'Новые оценки')}</h2>${list.map(g => `<a href="#/grades" class="${fresh.has(g.id) ? 'fresh' : ''}"><b class="${low(g.score, 10)}">${g.score}<small>/10</small></b><span>${esc(tr(g.subject))}<small>${dayText(g.date)}, ${esc(teacherById(g.t)?.name || '')}</small></span></a>`).join('') || `<p class="empty">${L('Мұғалім жаңа баға қойғанда осында шығады.', 'Когда учитель поставит оценку, она появится здесь.')}</p>`}`;
  if (fresh.size) change(d => { d.seen[user.id] = Math.max(...list.map(g => g.ts)); });
  $('.count', bell).hidden = true;
}
let toastTimer;
function toast(text) {
  $('.toast')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="toast" role="status">${esc(text)}</div>`);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('.toast')?.remove(), 6000);
}

/* ---------- Жаңалықтар ---------- */
let newsFilter = 'all';
function renderNews(user) {
  const today = todayIso();
  const next = HOLIDAYS.find(h => h.from >= today);
  const left = next && Math.round((Date.parse(next.from) - Date.parse(today)) / 864e5);
  const brk = BREAKS.find(b => b.to >= today);
  const list = NEWS.filter(n => newsFilter === 'all' || n.type === newsFilter);
  shell(user, 'news', `
    <section class="hero"><img src="${SCHOOL.photo}" alt=""><div><p>${tr(SCHOOL.name)}</p><h1>${L('Сәлеметсіз бе', 'Здравствуйте')}, ${esc(user.name)}!</h1>
      ${user.role === 'parent' ? `<a class="btn sun" href="#/grades">${L('Баламның бағалары', 'Оценки ребёнка')}</a>` : !hasJournal ? `<a class="btn sun" href="#/messages">${L('Ата-аналардың хаттары', 'Сообщения родителей')}</a>` : `<a class="btn sun" href="#/journal">${L('Журналды ашу', 'Открыть журнал')}</a>`}</div>
      <button class="hero-bot" data-bot aria-label="${L('Көмекші Зерекпен сөйлесу', 'Поговорить с помощником Зереком')}"><span>${L('Сұрағыңыз бар ма?', 'Есть вопрос?')}</span><img src="img/zerek.webp" alt=""></button>${SCHOOL.photoCredit ? `<span class="sample">Фото: ${esc(SCHOOL.photoCredit)}</span>` : ''}</section>
    <h2 class="page-title">${L('Жаңалықтар', 'Новости')}</h2>
    <div class="news-grid">
      <section>
        <div class="filters" role="group" aria-label="${L('Тақырып бойынша сүзу', 'Фильтр по теме')}">
          ${[['all', L('Барлығы', 'Все')], ...Object.entries(NEWS_TYPES).map(([k, l]) => [k, tr(l)])].map(([k, l]) => `<button data-f="${k}" aria-pressed="${newsFilter === k}">${l}</button>`).join('')}
        </div>
        ${list.map((n, i) => `<article class="news-item ${i ? '' : 'lead'}">${n.img ? `<img src="${n.img}" alt="" ${i ? 'loading="lazy"' : ''}>` : ''}
          <div><p class="meta"><span class="tag ${n.type}">${tr(NEWS_TYPES[n.type])}</span><time datetime="${n.date}">${dayText(n.date)}</time></p>
          <h2>${esc(tr(n.title))}</h2><p>${esc(tr(n.text))}</p></div></article>`).join('')}
      </section>
      <aside class="side">
        ${next ? `<div class="holiday"><p>${L('Келесі мереке', 'Следующий праздник')}</p><h2>${esc(tr(next.name))}</h2><p class="big">${left ? `${left} ${L('күн', plural(left, 'день', 'дня', 'дней'))}` : L('Бүгін!', 'Сегодня!')}</p><p>${left ? L(`${dayText(next.from)} күніне дейін`, `до ${dayText(next.from)}`) : dayText(next.from)}</p></div>` : ''}
        ${brk ? `<div class="panel"><h3>${esc(tr(brk.name))}</h3><p>${rangeText(brk)}</p><a href="#/calendar">${L('Күнтізбені ашу', 'Открыть календарь')}</a></div>` : ''}
        <div class="panel"><h3>${L('Үйірмелер', 'Кружки')}</h3><p>${CLUBS.slice(0, 4).map(c => esc(tr(c.name))).join(', ')}…</p><a href="#/clubs">${L('Күні мен уақыты', 'Дни и время')}</a></div>
        ${server ? `<div class="panel"><h3>${L('Кері байланыс', 'Обратная связь')}</h3><p>${L('Төрт қысқа сұрақ', 'Четыре коротких вопроса')}</p><a href="#/survey">${L('Пікір қалдыру', 'Оставить отзыв')}</a></div>` : ''}
        <div class="panel"><h3>${L('Қоңырау кестесі', 'Расписание звонков')}</h3><ol class="bells">${BELLS.map(b => `<li>${b}</li>`).join('')}</ol></div>
      </aside>
    </div>
    ${SCHOOL.address ? `<p class="note"><b>${tr(SCHOOL.name)}</b>: ${esc(tr(SCHOOL.address))}</p>` : ''}
    <p class="note">${L('Прототип: мектеп жаңалықтары, қоңырау кестесі, бағалар, есімдер мен фотолар үлгі ретінде берілген.', 'Прототип: новости школы, расписание звонков, оценки, имена и фотографии приведены для примера.')}</p>
    <details class="note"><summary>${L('Фотолардың авторлары', 'Авторы фотографий')}</summary><p><a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>, ${L('өлшемі кішірейтілген', 'размер уменьшен')}:</p><ul>${PHOTO_CREDITS.map(([t, who, url]) => `<li><a href="${esc(url)}">${esc(t)}</a>, ${esc(who)}</li>`).join('')}</ul></details>`);
  $$('[data-f]').forEach(b => b.onclick = () => { newsFilter = b.dataset.f; renderNews(user); $(`[data-f="${newsFilter}"]`).focus(); });
}

/* ---------- Үлгерім ---------- */
let quarter = null, gradeView = 'subject';
const low = (score, max) => score / max < 0.6 ? 'low' : '';
const chip = (x, kind) => `<span class="score ${low(x.score, x.max || 10)}" title="${kind}, ${dayText(x.date)}, ${weekday(x.date)}"><b>${x.score}${x.max ? `<small>/${x.max}</small>` : ''}</b><time datetime="${x.date}">${short(x.date)}</time></span>`;
const seg = (attr, now, items, label) => `<div class="seg" role="group" aria-label="${label}">${items.map(([k, l]) => `<button data-${attr}="${k}" aria-pressed="${now == k}">${l}</button>`).join('')}</div>`;

function gradesBySubject(st, rows) {
  const cls = CLASSES[st.cls], daily = L('Күнделікті', 'Текущие');
  const cell = (label, html) => `<td data-l="${label}" class="${html ? '' : 'none'}"><span class="scores">${html}</span></td>`;
  return `<table>
      <thead><tr><th scope="col">${L('Пән', 'Предмет')}</th><th scope="col">${L('Күнделікті балл және күні', 'Текущие баллы и дата')}</th><th scope="col">${tr('БЖБ')}</th><th scope="col">${tr('ТЖБ')}</th><th scope="col">${L('Тоқсан', 'Четверть')}</th></tr></thead>
      <tbody>${rows.map(r => `<tr>
        <th scope="row">${esc(tr(r.subject))}<a href="#/messages/${cls.subjects[r.subject]}">${esc(teacherById(cls.subjects[r.subject]).name)}</a></th>
        ${cell(daily, r.daily.map(d => chip(d, daily)).join(''))}
        ${cell(tr('БЖБ'), r.bzhb.map(b => chip(b, tr('БЖБ'))).join('')).replace('class="', 'class="exam ')}${cell(tr('ТЖБ'), r.tzhb ? chip(r.tzhb, tr('ТЖБ')) : '').replace('class="', 'class="exam ')}
        <td class="mark-cell"><b class="mark m${r.mark ?? 0}">${r.mark ?? '–'}</b></td></tr>`).join('')}</tbody>
    </table>`;
}
function gradesDiary(st, extra) {
  const days = gradesByDay(st, quarter, extra);
  return days.length ? `<div class="diary">${days.map(([d, list]) => `<section>
    <h2><b>${+d.slice(8)}</b> ${month(d)}<small>${weekday(d)}</small></h2>
    <ul>${list.map(x => `<li><span>${esc(tr(x.subject))}${x.kind ? ` <em>${tr(x.kind)}</em>` : ''}</span><b class="${low(x.score, x.max)}">${x.score}<small>/${x.max}</small></b></li>`).join('')}</ul></section>`).join('')}</div>`
    : `<p class="empty">${L('Бұл тоқсанда баға әлі қойылмаған.', 'В этой четверти оценок пока нет.')}</p>`;
}
function renderGrades(user) {
  const now = quarterAt(todayIso());
  quarter ||= now;
  const st = studentOf(user), extra = db().grades, rows = gradesOf(st, quarter, extra), cls = CLASSES[st.cls], photo = photoOf(st);
  const marks = rows.filter(r => r.mark).map(r => r.mark);
  const avg = marks.length ? (marks.reduce((a, m) => a + m, 0) / marks.length).toFixed(1).replace('.', ',') : '–';
  shell(user, 'grades', `
    <div class="pupil">${face(st)}
      <div><h1>${esc(st.name)}</h1><p>${L(`${st.cls} сыныбы, жетекшісі`, `${st.cls} класс, руководитель`)} ${esc(teacherById(cls.lead).name)}</p>
        <p class="photo-actions"><label class="link">${photo ? L('Фотоны ауыстыру', 'Заменить фото') : L('Баланың фотосын қосу', 'Добавить фото ребёнка')}<input type="file" id="photo" accept="image/*"></label>${photo ? `<button class="link" id="photo-del">${L('Өшіру', 'Удалить')}</button>` : ''}</p><p class="error" role="alert"></p></div>
      <dl class="sum"><div><dt>${L('Орташа баға', 'Средняя оценка')}</dt><dd>${avg}</dd></div><div><dt>${L('«5» алған пәндері', 'Предметы на «5»')}</dt><dd>${marks.filter(m => m === 5).length}<small> / ${rows.length}</small></dd></div><div><dt>${L('Босатқан сабағы', 'Пропуски уроков')}</dt><dd>${st.missed?.[quarter - 1] ?? '–'}</dd></div></dl>
    </div>
    <div class="switches">${seg('v', gradeView, [['subject', L('Пән бойынша', 'По предметам')], ['day', L('Күн бойынша', 'По дням')]], L('Көрініс', 'Вид'))}${seg('q', quarter, [1, 2, 3, 4].filter(q => q <= Math.max(2, now)).map(q => [q, L(`${q}-тоқсан`, `${q} четверть`)]), L('Тоқсан', 'Четверть'))}</div>
    ${gradeView === 'day' ? gradesDiary(st, extra) : gradesBySubject(st, rows)}
    <p class="note">${L('Балдың астында қойылған күні тұр. Күнделікті балл 10 балдық шкаламен, тоқсандық баға 5 балдық шкаламен қойылады. БЖБ – бөлім бойынша, ТЖБ – тоқсан бойынша жиынтық бағалау.', 'Под баллом указана дата. Текущие баллы ставятся по 10-балльной шкале, четвертная оценка – по 5-балльной. СОР – суммативное оценивание за раздел, СОЧ – за четверть.')}</p>`);
  $$('[data-q]').forEach(b => b.onclick = () => { quarter = +b.dataset.q; renderGrades(user); $(`[data-q="${quarter}"]`).focus(); });
  $$('[data-v]').forEach(b => b.onclick = () => { gradeView = b.dataset.v; renderGrades(user); $(`[data-v="${gradeView}"]`).focus(); });
  $('#photo').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try { local.set(photoKey(st), await squarePhoto(file)); renderGrades(user); }
    catch { $('.pupil .error').textContent = L('Бұл файлды ашу мүмкін болмады. JPG немесе PNG фото таңдаңыз.', 'Не удалось открыть файл. Выберите фото JPG или PNG.'); }
  };
  if (photo) $('#photo-del').onclick = () => { local.del(photoKey(st)); renderGrades(user); };
}

/* ---------- Оқушының фотосы: тек осы браузерде сақталады ---------- */
const photoKey = st => `mektep201photo:${st.id}`;
const photoOf = st => { const p = local.get(photoKey(st)); return p?.startsWith('data:image/jpeg;base64,') ? p : null; };
const face = st => { const p = photoOf(st); return p ? `<img class="face" src="${esc(p)}" alt="${esc(st.name)}">` : `<span class="face" aria-hidden="true">${avatar(st)}</span>`; };
function squarePhoto(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onerror = () => { URL.revokeObjectURL(url); no(new Error('image')); };
    im.onload = () => {
      const s = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas');
      c.width = c.height = 320;
      c.getContext('2d').drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 3, s, s, 0, 0, 320, 320);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.85));
    };
    im.src = url;
  });
}
// Фото қойылғанша тұратын салынған сурет
function avatar(st) {
  const girl = st.look === 'girl';
  return `<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#f5b82e"/>
    ${girl ? '<path d="M27 45c0-34 46-34 46 0v34H27z" fill="#2b1d18"/>' : ''}
    <path d="M14 100c2-22 18-28 36-28s34 6 36 28z" fill="#17364d"/><path d="M39 71l11 14 11-14z" fill="#fff"/><path d="M43 60h14v13l-7 6-7-6z" fill="#dba57c"/>
    <ellipse cx="50" cy="45" rx="19" ry="22" fill="#edbd94"/>
    <path d="${girl ? 'M30 44c0-30 40-30 40 0-8-3-13-8-16-14-4 7-13 12-24 14z' : 'M30 42c-3-29 43-29 40 0-3-7-6-11-10-13-8 4-20 4-25 3-3 3-4 6-5 10z'}" fill="#2b1d18"/>
    <g fill="#2b1d18"><circle cx="42" cy="47" r="2.1"/><circle cx="58" cy="47" r="2.1"/></g><path d="M43 56q7 6 14 0" fill="none" stroke="#a3573f" stroke-width="2" stroke-linecap="round"/>
    ${st.look === 'glasses' ? '<g fill="none" stroke="#17364d" stroke-width="1.8"><circle cx="42" cy="47" r="6"/><circle cx="58" cy="47" r="6"/><path d="M48 47h4"/></g>' : ''}</svg>`;
}


/* ---------- Сабақ кестесі және үй тапсырмасы ---------- */
let weekStart = null, shownDay = null;
const mondayOf = iso => addDays(iso, -((wdOf(iso) + 6) % 7));
const planTabs = (page, user) => `<div class="seg" role="group" aria-label="${L('Бөлім', 'Раздел')}">${[...(user.role === 'parent' ? [['timetable', L('Сабақтар', 'Уроки')]] : []), ['clubs', L('Үйірмелер', 'Кружки')], ['calendar', L('Күнтізбе', 'Календарь')]].map(([k, l]) => `<a href="#/${k}" ${page === k ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</div>`;

function renderTimetable(user) {
  const { cls } = studentOf(user), today = todayIso(), hw = db().homework;
  if (!weekStart) { // келесі сабақ күні бар апта
    shownDay = lessonDays(cls, null, today, addDays(today, 120))[0] || today;
    weekStart = mondayOf(shownDay);
  }
  const days = [0, 1, 2, 3, 4].map(n => addDays(weekStart, n));
  if (!days.includes(shownDay)) shownDay = days[0];
  shell(user, 'timetable', `
    <div class="page-head"><h1>${L(`${cls} сыныбының кестесі`, `Расписание ${cls} класса`)}</h1>${planTabs('timetable', user)}</div>
    <div class="pager"><button class="btn" data-w="-7" aria-label="${L('Алдыңғы апта', 'Предыдущая неделя')}">←</button><h2>${rangeText({ from: days[0], to: days[4] })}</h2><button class="btn" data-w="7" aria-label="${L('Келесі апта', 'Следующая неделя')}">→</button></div>
    <div class="day-tabs" role="group" aria-label="${L('Апта күні', 'День недели')}">${days.map(d => `<button data-d="${d}" aria-pressed="${d === shownDay}">${WD2[lang][wdOf(d)]}<small>${+d.slice(8)}</small></button>`).join('')}</div>
    <div class="week">${days.map(d => {
    const off = dayOff(d), list = lessonsOn(cls, d);
    return `<section class="${d === shownDay ? 'shown' : ''} ${d === today ? 'today' : ''}"><h2><b>${+d.slice(8)}</b> ${month(d)}<small>${d === today ? L('бүгін', 'сегодня') : weekday(d)}</small></h2>
      ${list.length ? `<ol>${list.map((s, i) => { const h = homeworkOf(cls, s, d, hw, lang === 'ru'); return `<li><time>${BELLS[i].replace('–', '<br>')}</time><div><b>${esc(tr(s))}</b>${h ? `<p>${esc(h)}</p>` : ''}</div></li>`; }).join('')}</ol>` : `<p class="empty">${off ? esc(tr(off.name)) : L('Сабақ жоқ', 'Уроков нет')}</p>`}</section>`;
  }).join('')}</div>
    <p class="note">${L('Пәннің астында сол сабаққа дайындайтын үй тапсырмасы тұр. Кесте мен тапсырмалар үлгі ретінде берілген.', 'Под предметом указано домашнее задание к этому уроку. Расписание и задания приведены для примера.')}${!hasJournal ? '' : L(' Мұғалім журналда жазғаны осында бірден шығады.', ' То, что учитель запишет в журнале, сразу появится здесь.')}</p>`);
  $$('[data-w]').forEach(b => b.onclick = () => { const n = +b.dataset.w; weekStart = addDays(weekStart, n); shownDay = addDays(shownDay, n); renderTimetable(user); $(`[data-w="${n}"]`).focus(); });
  $$('[data-d]').forEach(b => b.onclick = () => { shownDay = b.dataset.d; renderTimetable(user); $(`[data-d="${shownDay}"]`).focus(); });
}

/* ---------- Үйірмелер ---------- */
let clubDay = 'all';
function renderClubs(user) {
  const wd = wdOf(todayIso()), list = CLUBS.filter(c => clubDay === 'all' || c.times.some(([d]) => d === +clubDay));
  shell(user, 'club-page', `
    <div class="page-head"><h1>${L('Мектеп үйірмелері', 'Школьные кружки')}</h1>${planTabs('clubs', user)}</div>
    <div class="filters" role="group" aria-label="${L('Күн бойынша сүзу', 'Фильтр по дню')}">${[['all', L('Барлығы', 'Все')], ...[1, 2, 3, 4, 5, 6].map(d => [d, WD2[lang][d]])].map(([k, l]) => `<button data-c="${k}" aria-pressed="${clubDay == k}">${l}</button>`).join('')}</div>
    <div class="clubs">${list.map(c => `<article><h2>${esc(tr(c.name))}</h2><p>${esc(tr(c.about))}</p>
      <ul>${c.times.map(([d, t]) => `<li class="${d === wd ? 'on' : ''}"><span>${WD[lang][d]}</span><b>${t}</b></li>`).join('')}</ul>
      <p>${esc(tr(c.place))}, ${c.grades} ${L('сыныптар', 'классы')}</p></article>`).join('')}</div>
    <p class="note">${L('Сары түспен бүгінгі апта күні белгіленген. Каникул мен мереке күндері үйірме болмайды. Тізім үлгі ретінде берілген.', 'Жёлтым отмечен сегодняшний день недели. В каникулы и праздники кружков нет. Список приведён для примера.')}</p>`);
  $$('[data-c]').forEach(b => b.onclick = () => { clubDay = b.dataset.c; renderClubs(user); $(`[data-c="${clubDay}"]`).focus(); });
}

/* ---------- Күнтізбе ---------- */
let calMonth = null;
function renderCalendar(user) {
  const today = todayIso(); calMonth ||= today.slice(0, 7);
  const first = `${calMonth}-01`, next = addDays(first, 32).slice(0, 7), last = addDays(`${next}-01`, -1), prev = addDays(first, -1).slice(0, 7);
  const items = [...HOLIDAYS.map(x => ({ ...x, k: 'holiday' })), ...BREAKS.map(x => ({ ...x, k: 'break' })), ...EVENTS.map(x => ({ ...x, k: 'event' }))]
    .filter(x => x.from <= last && (x.to || x.from) >= first).sort((a, b) => a.from.localeCompare(b.from));
  const on = d => items.filter(x => d >= x.from && d <= (x.to || x.from));
  const kinds = { holiday: L('Мереке', 'Праздник'), break: 'Каникул' + L('', 'ы'), event: L('Іс-шара', 'Событие') };
  let cells = '';
  for (let d = mondayOf(first); d <= last || wdOf(d) !== 1; d = addDays(d, 1)) {
    const l = d.startsWith(calMonth) ? on(d) : [];
    cells += `<div class="cell ${d.startsWith(calMonth) ? '' : 'out'} ${d === today ? 'today' : ''} ${l.some(x => x.k === 'break') ? 'rest' : ''}"><b>${+d.slice(8)}</b>${l.filter(x => x.k !== 'break').map(x => `<span class="${x.k}">${esc(tr(x.name))}</span>`).join('')}</div>`;
  }
  shell(user, 'calendar', `
    <div class="page-head"><h1>${L('Мектеп күнтізбесі', 'Школьный календарь')}</h1>${planTabs('calendar', user)}</div>
    <div class="pager"><button class="btn" data-m="${prev}" ${calMonth <= '2026-09' ? 'disabled' : ''} aria-label="${L('Алдыңғы ай', 'Предыдущий месяц')}">←</button><h2>${MON_TITLE[lang][+calMonth.slice(5) - 1]} ${calMonth.slice(0, 4)}</h2><button class="btn" data-m="${next}" ${calMonth >= '2027-12' ? 'disabled' : ''} aria-label="${L('Келесі ай', 'Следующий месяц')}">→</button></div>
    <div class="cal" aria-hidden="true">${[1, 2, 3, 4, 5, 6, 0].map(n => `<div class="wd">${WD2[lang][n]}</div>`).join('')}${cells}</div>
    <ul class="agenda">${items.map(x => `<li><time datetime="${x.from}">${rangeText(x)}</time><b>${esc(tr(x.name))}</b><span class="kind ${x.k}">${kinds[x.k]}</span>${x.sample ? `<small>${L('үлгі', 'пример')}</small>` : ''}</li>`).join('') || `<li class="empty">${L('Бұл айда мереке де, іс-шара да жоқ.', 'В этом месяце праздников и событий нет.')}</li>`}</ul>`);
  $$('[data-m]').forEach(b => b.onclick = () => { const back = b.dataset.m < calMonth; calMonth = b.dataset.m; renderCalendar(user); $$('[data-m]')[back ? 0 : 1].focus(); });
}

/* ---------- Мұғалімнің журналы ---------- */
function renderJournal(user, focus) {
  const combos = Object.entries(CLASSES).flatMap(([cls, c]) => Object.entries(c.subjects).filter(([, t]) => t === user.id).map(([subject]) => ({ cls, subject })));
  const opts = (list, val = x => x, text = x => x) => list.map(x => `<option value="${esc(val(x))}">${esc(text(x))}</option>`).join('');
  const comboOpts = combos.map((c, i) => `<option value="${i}">${c.cls}, ${esc(tr(c.subject))}</option>`).join('');
  const dateLabel = d => `${dayText(d)}, ${weekday(d)}`, today = todayIso(), d = db();
  const mine = [...d.grades.map(g => ({ ...g, list: 'grades' })), ...d.homework.map(h => ({ ...h, list: 'homework' }))].filter(x => x.t === user.id).sort((a, b) => b.ts - a.ts).slice(0, 15);
  shell(user, 'journal', `
    <h1>Журнал</h1>
    <div class="forms">
      <form id="g"><h2>${L('Баға қою', 'Поставить оценку')}</h2>
        <label>${L('Сынып, пән', 'Класс, предмет')}<select name="combo">${comboOpts}</select></label>
        <label>${L('Оқушы', 'Ученик')}<select name="s"></select></label>
        <div class="two"><label>${L('Сабақ күні', 'Дата урока')}<select name="date"></select></label><label>${L('Балл', 'Балл')}<select name="score">${opts([10, 9, 8, 7, 6, 5, 4, 3, 2, 1])}</select></label></div>
        <button class="btn primary">${L('Қою', 'Поставить')}</button></form>
      <form id="h"><h2>${L('Үй тапсырмасын жазу', 'Записать домашнее задание')}</h2>
        <label>${L('Сынып, пән', 'Класс, предмет')}<select name="combo">${comboOpts}</select></label>
        <label>${L('Қай сабаққа', 'К какому уроку')}<select name="date"></select></label>
        <label>${L('Тапсырма', 'Задание')}<textarea name="text" rows="2" maxlength="300" required></textarea></label>
        <button class="btn primary">${L('Сақтау', 'Сохранить')}</button></form>
    </div>
    <h2 class="page-title">${L('Соңғы жазбаларым', 'Мои последние записи')}</h2>
    <ul class="agenda">${mine.map(x => `<li><time>${dayText(x.date)}</time><b>${x.list === 'grades' ? `${esc(STUDENTS.find(s => s.id === x.s)?.name || '')}: ${x.score}/10` : esc(x.text)}</b><span>${x.cls}, ${esc(tr(x.subject))}</span><button class="link" data-del="${esc(x.id)}" data-list="${x.list}">${L('Өшіру', 'Удалить')}</button></li>`).join('') || `<li class="empty">${L('Әзірге жазба жоқ.', 'Записей пока нет.')}</li>`}</ul>`);
  const g = $('#g'), h = $('#h');
  const fillG = () => { const c = combos[g.combo.value]; g.s.innerHTML = opts(STUDENTS.filter(s => s.cls === c.cls), s => s.id, s => s.name); g.date.innerHTML = opts(lessonDays(c.cls, c.subject, addDays(today, -45), today).slice(-8).reverse(), x => x, dateLabel); $('button', g).disabled = !g.date.value || !g.s.value; };
  const fillH = () => { const c = combos[h.combo.value]; h.date.innerHTML = opts(lessonDays(c.cls, c.subject, addDays(today, 1), addDays(today, 60)).slice(0, 8), x => x, dateLabel); $('button', h).disabled = !h.date.value; };
  g.combo.onchange = fillG; h.combo.onchange = fillH;
  // Сақтағаннан кейін сынып пен күн сол қалпында қалады
  if (focus) { const f = $(`#${focus.id}`); f.combo.value = focus.combo; }
  fillG(); fillH();
  if (focus) { const f = $(`#${focus.id}`); f.date.value = focus.date; if (focus.s) f.s.value = focus.s; $('button', f).focus(); }
  g.onsubmit = e => {
    e.preventDefault(); const c = combos[g.combo.value], v = { id: 'g', combo: g.combo.value, date: g.date.value, s: g.s.value };
    change(d => d.grades.push({ id: uid(), t: user.id, s: v.s, ...c, date: v.date, score: +g.score.value, ts: Date.now() }));
    renderJournal(user, v); toast(L('Баға қойылды, ата-анаға хабарландыру барады.', 'Оценка поставлена, родитель увидит уведомление.'));
  };
  h.onsubmit = e => {
    e.preventDefault(); const text = h.text.value.trim(); if (!text) return h.text.focus();
    const v = { id: 'h', combo: h.combo.value, date: h.date.value };
    change(d => d.homework.push({ id: uid(), t: user.id, ...combos[v.combo], date: v.date, text, ts: Date.now() }));
    renderJournal(user, v); toast(L('Үй тапсырмасы сақталды.', 'Домашнее задание сохранено.'));
  };
  $$('[data-del]').forEach(b => b.onclick = () => { change(d => { d[b.dataset.list] = d[b.dataset.list].filter(x => x.id !== b.dataset.del); }); renderJournal(user); });
}

/* ---------- Мұғалімдермен байланыс ---------- */
function contacts(user) {
  if (user.role === 'parent') {
    const c = CLASSES[studentOf(user).cls], by = new Map([[c.lead, []]]);
    for (const [s, t] of Object.entries(c.subjects)) by.set(t, [...(by.get(t) || []), s]);
    return [...by].map(([t, subs]) => ({ id: t, p: user.id, t, name: teacherById(t).name, sub: subs.map(tr).join(', '), lead: t === c.lead }));
  }
  return db().users.filter(u => { const c = CLASSES[studentOf(u)?.cls]; return c && (c.lead === user.id || Object.values(c.subjects).includes(user.id)); })
    .map(u => ({ id: u.id, p: u.id, t: user.id, name: u.name, sub: `${studentOf(u).name}, ${studentOf(u).cls}`, lead: false }));
}
const side = u => u.role === 'parent' ? 'p' : 't';
const thread = c => db().messages.filter(m => m.p === c.p && m.t === c.t).sort((a, b) => a.ts - b.ts);
const readKey = (u, c) => `${u.id}:${c.id}`;
const unreadIn = (u, c, d = db()) => d.messages.filter(m => m.p === c.p && m.t === c.t && m.from !== side(u) && m.ts > (d.read[readKey(u, c)] || 0)).length;
const unread = u => contacts(u).reduce((a, c) => a + unreadIn(u, c), 0);

function contactList(user, active) {
  return contacts(user).map(c => {
    const last = thread(c).at(-1), n = unreadIn(user, c);
    return `<a href="#/messages/${c.id}" class="${c.lead ? 'is-lead' : ''}" ${active === c.id ? 'aria-current="true"' : ''}>
      <span class="ava" aria-hidden="true">${esc(c.name.split(' ').map(x => x[0]).join('').slice(0, 2))}</span>
      <span class="ct"><b>${esc(c.name)}</b><small>${c.lead ? `<em>${L('Сынып жетекшісі', 'Классный руководитель')}</em> ` : ''}${esc(c.sub)}</small>${last ? `<small class="last">${esc(last.text)}</small>` : ''}</span>
      ${n ? `<b class="count">${n}</b>` : ''}</a>`;
  }).join('') || `<p class="empty">${L('Тіркелген ата-ана әзірге жоқ.', 'Зарегистрированных родителей пока нет.')}</p>`;
}
function messageList(user, c) {
  let prev = '';
  return thread(c).map(m => {
    const d = isoOf(m.ts), sep = d !== prev ? `<p class="date">${dayText(d)}</p>` : ''; prev = d;
    return `${sep}<div class="msg ${m.from === side(user) ? 'mine' : ''}"><p>${esc(m.text)}</p><time>${clock(m.ts)}</time></div>`;
  }).join('') || `<p class="empty">${L('Әзірге хат жоқ. Бірінші болып жазыңыз.', 'Сообщений пока нет. Напишите первым.')}</p>`;
}
function markRead(user, c) { if (unreadIn(user, c)) change(d => { d.read[readKey(user, c)] = Math.max(...d.messages.filter(m => m.p === c.p && m.t === c.t).map(m => m.ts)); }); }

function renderMessages(user, id) {
  const c = contacts(user).find(x => x.id === id);
  if (c) markRead(user, c);
  shell(user, 'messages', `
    <div class="chat ${c ? 'has-thread' : ''}">
      <section class="contacts"><h1>${user.role === 'parent' ? L('Мұғалімдер', 'Учителя') : L('Ата-аналар', 'Родители')}</h1><p class="hours"></p><div id="contacts">${contactList(user, id)}</div></section>
      <section class="thread">${c ? `
        <header><a class="back" href="#/messages" aria-label="${L('Тізімге қайту', 'Назад к списку')}">←</a><div><h2>${esc(c.name)}</h2><small>${c.lead ? L('Сынып жетекшісі, ', 'Классный руководитель, ') : ''}${esc(c.sub)}</small></div></header>
        <div id="msgs" aria-live="polite">${messageList(user, c)}</div>
        <form id="send"><p class="closed">${L('Хат жіберу 08:00–18:00 аралығында ашық.', 'Отправка открыта с 08:00 до 18:00.')}</p>
          <textarea name="text" rows="1" maxlength="1000" aria-label="${L('Хат мәтіні', 'Текст сообщения')}" placeholder="${L('Хат жазыңыз', 'Напишите сообщение')}"></textarea><button class="btn primary">${L('Жіберу', 'Отправить')}</button></form>`
      : `<p class="empty">${L(`Жазысу үшін тізімнен ${user.role === 'parent' ? 'мұғалімді' : 'ата-ананы'} таңдаңыз.`, `Выберите ${user.role === 'parent' ? 'учителя' : 'родителя'} из списка.`)}</p>`}</section>
    </div>`);
  updateHours();
  if (!c) return;
  const box = $('#msgs'), form = $('#send'), ta = form.elements.text;
  box.scrollTop = box.scrollHeight;
  form.onsubmit = e => {
    e.preventDefault();
    if (server) return server.send(form, c.id);
    updateHours();
    const text = ta.value.trim();
    if (!text || !isOpen()) return;
    change(d => d.messages.push({ id: uid(), p: c.p, t: c.t, from: side(user), text, ts: Date.now() }));
    ta.value = '';
    refresh(); ta.focus();
  };
  ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); form.requestSubmit(); } };
}
function updateHours() {
  const open = isOpen(), h = $('.hours'), f = $('#send');
  if (h) { h.textContent = open ? L('Қазір байланыс ашық, 18:00-ге дейін', 'Связь открыта до 18:00') : L('Қазір байланыс жабық. 08:00–18:00 аралығында жазыңыз', 'Связь закрыта. Пишите с 08:00 до 18:00'); h.classList.toggle('open', open); }
  if (f) { f.classList.toggle('off', !open); f.elements.text.disabled = !open; $('button', f).disabled = !open; }
}
// Жаңа хат келгенде жазып жатқан мәтінге тимей, тек тізімдерді жаңартады
function refresh() {
  const user = me(); if (!user) return;
  const [, page, id] = location.hash.split('/');
  if (page === 'messages' && $('#contacts')) {
    const c = contacts(user).find(x => x.id === id);
    if (c && $('#msgs')) { markRead(user, c); $('#msgs').innerHTML = messageList(user, c); $('#msgs').scrollTop = 1e9; }
    $('#contacts').innerHTML = contactList(user, id);
  }
  const n = unread(user), b = $('nav .count');
  if (b) { b.textContent = n; b.hidden = !n; }
}

/* ---------- Чат-көмекші ---------- */
let botLog = null;
let sampleClass = null; // кірмей-ақ кестесін қарап отырған сынып
function openBot(sample = null) {
  sampleClass = sample;
  botLog ||= [{ from: 'b', text: L('Сәлеметсіз бе! Менің атым Зерек, мен мектептің көмекші-роботымын. Мектеп пен сабақ туралы сұраңыз.', 'Здравствуйте! Меня зовут Зерек, я школьный робот-помощник. Спросите о школе и уроках.') }];
  const tips = sample ? L(['Дүйсенбі қандай сабақ бар?', 'Жұма қандай сабақ бар?', 'Сынып жетекшісі кім?', 'Қандай үйірмелер бар?'], ['Какие уроки в понедельник?', 'Какие уроки в пятницу?', 'Кто классный руководитель?', 'Какие есть кружки?']) : me()?.role === 'parent' 
    ? L(['Ертең қандай сабақ бар?', 'Үй тапсырмасы қандай?', 'Баламның бағасы қандай?', 'Каникул қашан?'], ['Какие уроки завтра?', 'Что задали на дом?', 'Какие оценки у ребёнка?', 'Когда каникулы?'])
    : L(['Каникул қашан?', 'Қоңырау кестесі', 'Қалай тіркелемін?', 'Келесі мереке қашан?'], ['Когда каникулы?', 'Расписание звонков', 'Как зарегистрироваться?', 'Когда следующий праздник?']);
  botEl.hidden = false;
  botEl.innerHTML = `<header><img src="img/zerek-face.webp" alt=""><div><h2>Зерек</h2><small>${L('Мектептің көмекші-роботы', 'Школьный робот-помощник')}</small></div><button class="x" aria-label="${L('Жабу', 'Закрыть')}">×</button></header>
    <div class="log" aria-live="polite"></div>
    <div class="tips">${tips.map(t => `<button>${t}</button>`).join('')}</div>
    <form><input name="q" aria-label="${L('Сұрағыңыз', 'Ваш вопрос')}" placeholder="${L('Мектеп туралы сұраңыз', 'Спросите о школе')}" autocomplete="off" maxlength="300"><button class="btn primary">${L('Сұрау', 'Спросить')}</button></form>`;
  const log = $('.log', botEl), form = $('form', botEl);
  const draw = () => { log.innerHTML = botLog.map(m => `<div class="msg ${m.from === 'u' ? 'mine' : 'bot-msg'}">${m.typing ? '<p class="typing" aria-hidden="true"><i></i><i></i><i></i></p>' : `<p>${esc(m.text)}</p>`}</div>`).join(''); log.scrollTop = 1e9; };
  const student = () => sampleClass ? { cls: sampleClass, preview: true, name: sampleClass, levels: Array(9).fill(80) } : studentOf(me());
  const ask = q => { const wait = { from: 'b', typing: true }, text = Bot.reply(q, { server: !!server, student: student(), now: Date.now(), lang, grades: db().grades, homework: db().homework }); botLog.push({ from: 'u', text: q }, wait); draw(); setTimeout(() => { wait.typing = false; wait.text = text; if (log.isConnected) draw(); }, calm() ? 0 : 550); };
  form.onsubmit = e => { e.preventDefault(); const q = form.elements.q.value.trim(); if (q) { form.reset(); ask(q); } };
  botEl.querySelectorAll('.tips button').forEach(b => b.onclick = () => ask(b.textContent));
  $('.x', botEl).onclick = closeBot;
  draw(); form.elements.q.focus();
}
function closeBot() { botEl.hidden = true; $('[data-bot]')?.focus(); }


/* ---------- Беттер ауысқандағы анимация ---------- */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ORDER = ['news', 'grades', 'journal', 'timetable', 'clubs', 'calendar', 'messages', 'survey'];
const RISE = '.hero, .news-item, .side > *, .pupil, .switches, .page-head, .pager, tbody tr, .diary section, .week section, .clubs article, .cal, .agenda li, .forms form, #contacts a, #vote fieldset';
let lastPage = null;
// Ескі беттің көшірмесі шығып бара жатады, жаңа бет бірден жұмысқа дайын болады
function ghost(el, cls) {
  const r = el.getBoundingClientRect(), box = document.createElement('div'), copy = el.cloneNode(true);
  box.className = `ghost ${cls}`; box.setAttribute('aria-hidden', 'true'); box.inert = true;
  [copy, ...$$('.enter, .swap, .rise', copy)].forEach(x => x.classList.remove('enter', 'swap', 'rise'));
  Object.assign(copy.style, { position: 'absolute', top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, margin: 0 });
  box.append(copy); document.body.append(box);
  setTimeout(() => box.remove(), cls === 'hold' ? 500 : 420);
  return box;
}
function navigate() {
  const page = me() ? location.hash.split('/')[1] || 'news' : 'login';
  const old = $('main', app), doorway = lastPage && (page === 'login') !== (lastPage === 'login'), same = page === lastPage;
  const dir = ORDER.indexOf(page) >= ORDER.indexOf(lastPage) ? 1 : -1;
  lastPage = page;
  if (calm() || !old || page === 'login' && !doorway) { render(); return scrollTo(0, 0); }
  $$('.ghost, .curtain').forEach(x => x.remove());
  if (doorway) { // кіргенде және шыққанда мектеп қасбетінің жолақтары өтеді
    ghost(app, 'hold');
    document.body.insertAdjacentHTML('beforeend', `<div class="curtain" aria-hidden="true">${'<i></i>'.repeat(9)}</div>`);
    setTimeout(() => $('.curtain')?.remove(), 1250);
  } else if (!same) ghost(old, 'leave').style.setProperty('--dir', dir);
  render(); scrollTo(0, 0);
  const main = $('main', app);
  main.style.setProperty('--dir', dir);
  main.classList.add(same ? 'swap' : 'enter');
  if (!same) $$(RISE, main).slice(0, 18).forEach((x, i) => { x.classList.add('rise'); x.style.setProperty('--i', i); });
  setTimeout(() => { main.classList.remove('enter', 'swap'); $$('.rise', main).forEach(x => x.classList.remove('rise')); }, doorway ? 1900 : 1400);
}

/* ---------- Бағыттау ---------- */
function render() {
  const user = me(), [, page, id] = location.hash.split('/');
  if (!user) return renderAuth(page);
  if (page === 'survey' && server) return server.survey();
  const parent = user.role === 'parent';
  if (page === 'grades' && parent) renderGrades(user);
  else if (page === 'timetable' && parent) renderTimetable(user);
  else if (page === 'journal' && !parent) renderJournal(user);
  else if (page === 'clubs') renderClubs(user);
  else if (page === 'calendar') renderCalendar(user);
  else if (page === 'messages') renderMessages(user, id);
  else renderNews(user);
}
addEventListener('hashchange', () => { if (innerWidth < 900) botEl.hidden = true; navigate(); });
// Басқа қойындыда не базада дерек өзгергенде; known – бұрын белгілі бағалар (null – алғашқы жүктеу)
function dataChanged(known) {
  const user = me(); if (!user) return;
  refresh();
  if (user.role !== 'parent') return;
  const added = known && myGrades(user).find(g => !known.has(g.id));
  if (added) toast(`${L('Жаңа баға', 'Новая оценка')}: ${tr(added.subject)}, ${added.score}/10`);
  const page = location.hash.split('/')[1];
  if (page === 'grades' || page === 'timetable') { const y = scrollY; render(); scrollTo(0, y); }
  const n = newGrades(user).length, b = $('.bell .count'); if (b) { b.textContent = n; b.hidden = !n; }
}
addEventListener('storage', e => {
  if (e.key !== 'mektep201') return;
  let old = []; try { old = JSON.parse(e.oldValue)?.grades || DEMO_GRADES; } catch { /* бос */ }
  dataChanged(new Set(old.map(g => g.id)));
});
document.addEventListener('click', e => {
  if (e.target.closest('[data-bot]')) { if (sampleClass) botLog = null; botEl.hidden || sampleClass ? openBot() : closeBot(); }
  else if (e.target.closest('[data-lang]')) switchLang();
  if (e.target.closest('[data-bell]')) toggleNotices();
  else if ($('#notices') && !$('#notices').hidden && (!e.target.closest('#notices') || e.target.closest('#notices a'))) toggleNotices(false);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if ($('#notices') && !$('#notices').hidden) { toggleNotices(false); $('[data-bell]').focus(); } else if (!botEl.hidden) closeBot();
});
setInterval(updateHours, 10000);
if (server) server.start(); else render();
lastPage = me() ? location.hash.split('/')[1] || 'news' : 'login';
