/* Ата-аналар порталы. Деректер осы браузердің жадында сақталады (прототип). */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app'), botEl = $('#bot');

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
  try { const d = JSON.parse(local.get('mektep201')); if (d) return d; } catch { /* бүлінген дерек: қайта құрамыз */ }
  return { users: [DEMO_PARENT], messages: DEMO_MESSAGES, read: {} };
}
function change(fn) { const d = db(); fn(d); local.set('mektep201', JSON.stringify(d)); }

/* ---------- Пайдаланушы ---------- */
const teacherUser = t => ({ id: t.id, role: 'teacher', name: t.name, phone: t.phone, demo: true });
const allUsers = () => [...db().users, ...TEACHERS.map(teacherUser)];
const me = () => allUsers().find(u => u.id === tab.get('m201user'));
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
const isOpen = () => { const h = kz().getUTCHours(); return h >= CHAT_HOURS.from && h < CHAT_HOURS.to; };
const MON = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
const dayText = iso => `${+iso.slice(8, 10)} ${MON[+iso.slice(5, 7) - 1]}`;
const isoOf = ts => kz(ts).toISOString().slice(0, 10);
const clock = ts => kz(ts).toISOString().slice(11, 16);

/* ---------- Кіру және тіркелу ---------- */
function renderAuth(mode) {
  const reg = mode === 'register';
  app.innerHTML = `
  <main class="auth">
    <section class="auth-side"><img src="${SCHOOL.photo}" alt="">
      <p class="auth-school">мектеп</p>
      <p class="auth-num" aria-hidden="true">201</p>
      <h1>Балаңыздың мектептегі күні бір жерде</h1>
      <p>Жаңалықтар, бағалар және мұғалімдермен байланыс.</p>
      <button class="btn ghost-light" data-bot>Көмекшіден сұрау</button>
    </section>
    <section class="auth-main">
      <div class="seg" role="group" aria-label="Кіру немесе тіркелу">
        <a href="#/login" ${reg ? '' : 'aria-current="page"'}>Кіру</a>
        <a href="#/register" ${reg ? 'aria-current="page"' : ''}>Тіркелу</a>
      </div>
      <form id="auth" novalidate>
        ${reg ? `<label>Аты-жөніңіз<input name="name" autocomplete="name" maxlength="60"></label>` : ''}
        <label>Телефон нөмірі<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 7XX XXX XX XX" maxlength="20"></label>
        ${reg ? `<label>Баланың коды<input name="code" placeholder="201-0000" autocomplete="off" maxlength="12"><small>Кодты сынып жетекшісі береді</small></label>` : ''}
        <label>Құпиясөз<input name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" maxlength="100">${reg ? '<small>Кемінде 6 таңба</small>' : ''}</label>
        <p class="error" role="alert"></p>
        <button class="btn primary">${reg ? 'Тіркелу' : 'Кіру'}</button>
      </form>
      <div class="demo">
        <p><b>Сайтты байқап көру</b></p>
        ${reg ? `<p>Бос кодтар: ${STUDENTS.slice(1).map(s => `<button class="link" data-code="${s.code}">${s.code}</button> (${esc(s.name)}, ${s.cls})`).join(', ')}. Бұл – прототип, басқа жерде қолданатын құпиясөзіңізді жазбаңыз.</p>`
      : `<div class="demo-row"><button class="btn" data-demo="p1">Ата-ана болып кіру</button><button class="btn" data-demo="t1">Мұғалім болып кіру</button></div>`}
      </div>
    </section>
  </main>`;

  const form = $('#auth'), err = $('.error', form);
  const fail = (msg, field) => { err.textContent = msg; form.elements[field]?.focus(); };
  form.onsubmit = async e => {
    e.preventDefault();
    err.textContent = '';
    const v = Object.fromEntries(new FormData(form));
    const phone = normPhone(v.phone);
    if (reg && v.name.trim().length < 2) return fail('Аты-жөніңізді жазыңыз.', 'name');
    if (!phone) return fail('Телефон нөмірін толық жазыңыз, мысалы +7 701 234 56 78.', 'phone');
    const existing = allUsers().find(u => u.phone === phone);
    if (reg) {
      const student = STUDENTS.find(s => s.code.replace(/\D/g, '') === v.code.replace(/\D/g, ''));
      if (!student) return fail('Мұндай код табылмады. Сынып жетекшісі берген кодты тексеріңіз.', 'code');
      if (v.password.length < 6) return fail('Құпиясөз кемінде 6 таңбадан тұруы керек.', 'password');
      if (existing) return fail('Бұл нөмір тіркелген. «Кіру» бөліміне өтіңіз.', 'phone');
      const btn = $('button', form); btn.disabled = true;
      try {
        const u = { id: 'p' + uid(), role: 'parent', name: v.name.trim(), phone, studentId: student.id };
        u.hash = await hash(v.password, u.id);
        change(d => d.users.push(u));
        enter(u.id);
      } catch { btn.disabled = false; fail('Тіркелу үшін сайтты https:// немесе localhost арқылы ашыңыз.'); }
    } else {
      let ok = false;
      try { ok = existing && (existing.demo ? v.password === DEMO_PASSWORD : await hash(v.password, existing.id) === existing.hash); } catch { /* ok = false */ }
      if (!ok) return fail('Телефон немесе құпиясөз қате.', 'password');
      enter(existing.id);
    }
  };
  app.querySelectorAll('[data-demo]').forEach(b => b.onclick = () => enter(b.dataset.demo));
  app.querySelectorAll('[data-code]').forEach(b => b.onclick = () => { form.elements.code.value = b.dataset.code; });
}
function enter(id) { tab.set('m201user', id); botLog = null; botEl.hidden = true; go('#/news'); }
function go(h) { if (location.hash === h) render(); else location.hash = h; }

/* ---------- Қаңқа ---------- */
const ICON = {
  news: '<path d="M4 5h12v14H6a2 2 0 0 1-2-2zM16 9h4v8a2 2 0 0 1-4 0M7 9h6M7 12.5h6M7 16h4"/>',
  grades: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  messages: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  bot: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.6v.1"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

function shell(user, page, body) {
  const st = studentOf(user), n = unread(user);
  const link = (id, label) => `<a href="#/${id}" ${page === id ? 'aria-current="page"' : ''}>${icon(id)}<span>${label}</span>${id === 'messages' ? `<b class="count" ${n ? '' : 'hidden'}>${n}</b>` : ''}</a>`;
  app.innerHTML = `
  <header class="top">
    <a class="logo" href="#/news"><b>201</b> мектеп</a>
    <nav aria-label="Негізгі бөлімдер">
      ${link('news', 'Жаңалықтар')}
      ${user.role === 'parent' ? link('grades', 'Үлгерім') : ''}
      ${link('messages', user.role === 'parent' ? 'Мұғалімдер' : 'Ата-аналар')}
      <button data-bot>${icon('bot')}<span>Көмекші</span></button>
    </nav>
    <div class="who"><span><b>${esc(user.name)}</b><small>${st ? `${esc(st.name)}, ${st.cls}` : esc(teacherById(user.id).subject)}</small></span><button class="link" id="logout">Шығу</button></div>
  </header>
  <main class="page ${page}">${body}</main>`;
  $('#logout').onclick = () => { tab.del('m201user'); botLog = null; botEl.hidden = true; go('#/login'); };
}

/* ---------- 1-бет: жаңалықтар ---------- */
let newsFilter = 'all';
function renderNews(user) {
  const today = isoOf(Date.now());
  const next = HOLIDAYS.find(h => h.from >= today);
  const left = next && Math.round((Date.parse(next.from) - Date.parse(today)) / 864e5);
  const brk = BREAKS.find(b => b.to >= today);
  const list = NEWS.filter(n => newsFilter === 'all' || n.type === newsFilter);
  shell(user, 'news', `
    <section class="hero"><img src="${SCHOOL.photo}" alt=""><div><p>${SCHOOL.name}</p><h1>Сәлеметсіз бе, ${esc(user.name)}!</h1>
      ${user.role === 'parent' ? '<a class="btn sun" href="#/grades">Баламның бағалары</a>' : '<a class="btn sun" href="#/messages">Ата-аналардың хаттары</a>'}</div>${SCHOOL.photoIsSample ? '<span class="sample">Үлгі фото</span>' : ''}</section>
    <h2 class="page-title">Жаңалықтар</h2>
    <div class="news-grid">
      <section>
        <div class="filters" role="group" aria-label="Тақырып бойынша сүзу">
          ${[['all', 'Барлығы'], ...Object.entries(NEWS_TYPES)].map(([k, l]) => `<button data-f="${k}" aria-pressed="${newsFilter === k}">${l}</button>`).join('')}
        </div>
        ${list.map((n, i) => `<article class="news-item ${i ? '' : 'lead'}">${n.img ? `<img src="${n.img}" alt="" ${i ? 'loading="lazy"' : ''}>` : ''}
          <div><p class="meta"><span class="tag ${n.type}">${NEWS_TYPES[n.type]}</span><time datetime="${n.date}">${dayText(n.date)}</time></p>
          <h2>${esc(n.title)}</h2><p>${esc(n.text)}</p></div></article>`).join('')}
      </section>
      <aside class="side">
        ${next ? `<div class="holiday"><p>Келесі мереке</p><h2>${esc(next.name)}</h2><p class="big">${left ? `${left} күн` : 'Бүгін!'}</p><p>${dayText(next.from)}${left ? ' күніне дейін' : ''}</p></div>` : ''}
        ${brk ? `<div class="panel"><h3>${esc(brk.name)}</h3><p>${dayText(brk.from)} – ${dayText(brk.to)}</p></div>` : ''}
        <div class="panel"><h3>Қоңырау кестесі</h3><ol class="bells">${BELLS.map(b => `<li>${b}</li>`).join('')}</ol></div>
      </aside>
    </div>
    <p class="note">Прототип: мектеп жаңалықтары, қоңырау кестесі, бағалар, есімдер мен фотолар үлгі ретінде берілген.</p>
    <details class="note"><summary>Фотолардың авторлары</summary><p>Барлығы <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>, өлшемі кішірейтілген:</p><ul>${PHOTO_CREDITS.map(([t, who, url]) => `<li><a href="${esc(url)}">${esc(t || 'Атауы жоқ')}</a>, ${esc(who)}</li>`).join('')}</ul></details>`);
  app.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { newsFilter = b.dataset.f; renderNews(user); $(`[data-f="${newsFilter}"]`).focus(); });
}

/* ---------- 2-бет: үлгерім ---------- */
let quarter = 2, gradeView = 'subject';
const WD = ['жексенбі', 'дүйсенбі', 'сейсенбі', 'сәрсенбі', 'бейсенбі', 'жұма', 'сенбі'];
const weekday = iso => WD[new Date(iso).getUTCDay()];
const short = iso => `${iso.slice(8)}.${iso.slice(5, 7)}`;
const low = (score, max) => score / max < 0.6 ? 'low' : '';
const chip = (x, kind) => `<span class="score ${low(x.score, x.max || 10)}" title="${kind}, ${dayText(x.date)}, ${weekday(x.date)}"><b>${x.score}${x.max ? `<small>/${x.max}</small>` : ''}</b><time datetime="${x.date}">${short(x.date)}</time></span>`;

function gradesBySubject(st) {
  const cls = CLASSES[st.cls];
  return `<table>
      <thead><tr><th scope="col">Пән</th><th scope="col">Күнделікті балл және күні</th><th scope="col">БЖБ</th><th scope="col">ТЖБ</th><th scope="col">Тоқсан</th></tr></thead>
      <tbody>${gradesOf(st, quarter).map(r => `<tr>
        <th scope="row">${esc(r.subject)}<a href="#/messages/${cls.subjects[r.subject]}">${esc(teacherById(cls.subjects[r.subject]).name)}</a></th>
        <td data-l="Күнделікті"><span class="scores">${r.daily.map(d => chip(d, 'Күнделікті')).join('')}</span></td>
        <td data-l="БЖБ"><span class="scores">${r.bzhb.map(b => chip(b, 'БЖБ')).join('')}</span></td>
        <td data-l="ТЖБ"><span class="scores">${chip(r.tzhb, 'ТЖБ')}</span></td>
        <td class="mark-cell"><b class="mark m${r.mark}">${r.mark}</b></td></tr>`).join('')}</tbody>
    </table>`;
}
function gradesDiary(st) {
  return `<div class="diary">${gradesByDay(st, quarter).map(([d, list]) => `<section>
    <h2><b>${+d.slice(8)}</b> ${MON[+d.slice(5, 7) - 1]}<small>${weekday(d)}</small></h2>
    <ul>${list.map(x => `<li><span>${esc(x.subject)}${x.kind === 'Күнделікті' ? '' : ` <em>${x.kind}</em>`}</span><b class="${low(x.score, x.max)}">${x.score}<small>/${x.max}</small></b></li>`).join('')}</ul></section>`).join('')}</div>`;
}
function renderGrades(user) {
  const st = studentOf(user), rows = gradesOf(st, quarter), cls = CLASSES[st.cls], photo = photoOf(st);
  const avg = (rows.reduce((a, r) => a + r.mark, 0) / rows.length).toFixed(1).replace('.', ',');
  const seg = (attr, now, items, label) => `<div class="seg" role="group" aria-label="${label}">${items.map(([k, l]) => `<button data-${attr}="${k}" aria-pressed="${now == k}">${l}</button>`).join('')}</div>`;
  shell(user, 'grades', `
    <div class="pupil">${face(st)}
      <div><h1>${esc(st.name)}</h1><p>${st.cls} сыныбы, жетекшісі ${esc(teacherById(cls.lead).name)}</p>
        <p class="photo-actions"><label class="link">${photo ? 'Фотоны ауыстыру' : 'Баланың фотосын қосу'}<input type="file" id="photo" accept="image/*"></label>${photo ? '<button class="link" id="photo-del">Өшіру</button>' : ''}</p><p class="error" role="alert"></p></div>
      <dl class="sum"><div><dt>Орташа баға</dt><dd>${avg}</dd></div><div><dt>«5» алған пәндері</dt><dd>${rows.filter(r => r.mark === 5).length}<small> / ${rows.length}</small></dd></div><div><dt>Босатқан сабағы</dt><dd>${st.missed[quarter - 1]}</dd></div></dl>
    </div>
    <div class="switches">${seg('v', gradeView, [['subject', 'Пән бойынша'], ['day', 'Күн бойынша']], 'Көрініс')}${seg('q', quarter, [[1, '1-тоқсан'], [2, '2-тоқсан']], 'Тоқсан')}</div>
    ${gradeView === 'day' ? gradesDiary(st) : gradesBySubject(st)}
    <p class="note">Балдың астында қойылған күні тұр. Күнделікті балл 10 балдық шкаламен, тоқсандық баға 5 балдық шкаламен қойылады. БЖБ – бөлім бойынша, ТЖБ – тоқсан бойынша жиынтық бағалау.</p>`);
  app.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { quarter = +b.dataset.q; renderGrades(user); $(`[data-q="${quarter}"]`).focus(); });
  app.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { gradeView = b.dataset.v; renderGrades(user); $(`[data-v="${gradeView}"]`).focus(); });
  $('#photo').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try { local.set(photoKey(st), await squarePhoto(file)); renderGrades(user); }
    catch { $('.pupil .error').textContent = 'Бұл файлды ашу мүмкін болмады. JPG немесе PNG фото таңдаңыз.'; }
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

/* ---------- 3-бет: мұғалімдермен байланыс ---------- */
function contacts(user) {
  if (user.role === 'parent') {
    const c = CLASSES[studentOf(user).cls], by = new Map([[c.lead, []]]);
    for (const [s, t] of Object.entries(c.subjects)) by.set(t, [...(by.get(t) || []), s]);
    return [...by].map(([t, subs]) => ({ id: t, p: user.id, t, name: teacherById(t).name, sub: subs.join(', '), lead: t === c.lead }));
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
      <span class="ct"><b>${esc(c.name)}</b><small>${c.lead ? '<em>Сынып жетекшісі</em> ' : ''}${esc(c.sub)}</small>${last ? `<small class="last">${esc(last.text)}</small>` : ''}</span>
      ${n ? `<b class="count">${n}</b>` : ''}</a>`;
  }).join('') || '<p class="empty">Тіркелген ата-ана әзірге жоқ.</p>';
}
function messageList(user, c) {
  let prev = '';
  return thread(c).map(m => {
    const d = isoOf(m.ts), sep = d !== prev ? `<p class="date">${dayText(d)}</p>` : ''; prev = d;
    return `${sep}<div class="msg ${m.from === side(user) ? 'mine' : ''}"><p>${esc(m.text)}</p><time>${clock(m.ts)}</time></div>`;
  }).join('') || '<p class="empty">Әзірге хат жоқ. Бірінші болып жазыңыз.</p>';
}
function markRead(user, c) { if (unreadIn(user, c)) change(d => { d.read[readKey(user, c)] = Math.max(...d.messages.filter(m => m.p === c.p && m.t === c.t).map(m => m.ts)); }); }

function renderMessages(user, id) {
  const c = contacts(user).find(x => x.id === id);
  if (c) markRead(user, c);
  shell(user, 'messages', `
    <div class="chat ${c ? 'has-thread' : ''}">
      <section class="contacts"><h1>${user.role === 'parent' ? 'Мұғалімдер' : 'Ата-аналар'}</h1><p class="hours"></p><div id="contacts">${contactList(user, id)}</div></section>
      <section class="thread">${c ? `
        <header><a class="back" href="#/messages" aria-label="Тізімге қайту">←</a><div><h2>${esc(c.name)}</h2><small>${c.lead ? 'Сынып жетекшісі, ' : ''}${esc(c.sub)}</small></div></header>
        <div id="msgs" aria-live="polite">${messageList(user, c)}</div>
        <form id="send"><p class="closed">Хат жіберу 08:00–18:00 аралығында ашық.</p>
          <textarea name="text" rows="1" maxlength="1000" aria-label="Хат мәтіні" placeholder="Хат жазыңыз"></textarea><button class="btn primary">Жіберу</button></form>`
      : `<p class="empty">Жазысу үшін тізімнен ${user.role === 'parent' ? 'мұғалімді' : 'ата-ананы'} таңдаңыз.</p>`}</section>
    </div>`);
  updateHours();
  if (!c) return;
  const box = $('#msgs'), form = $('#send'), ta = form.elements.text;
  box.scrollTop = box.scrollHeight;
  form.onsubmit = e => {
    e.preventDefault();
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
  if (h) { h.textContent = open ? 'Қазір байланыс ашық, 18:00-ге дейін' : 'Қазір байланыс жабық. 08:00–18:00 аралығында жазыңыз'; h.classList.toggle('open', open); }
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
const BOT_TIPS = ['Ертең қандай сабақ бар?', 'Каникул қашан?', 'Баламның бағасы қандай?', 'Сынып жетекшісі кім?'];
function openBot() {
  botLog ||= [{ from: 'b', text: 'Сәлеметсіз бе! Мен мектеп көмекшісімін. Мектеп пен сабақ туралы сұраңыз.' }];
  const tips = me()?.role === 'parent' ? BOT_TIPS : ['Каникул қашан?', 'Қоңырау кестесі', 'Қалай тіркелемін?', 'Келесі мереке қашан?'];
  botEl.hidden = false;
  botEl.innerHTML = `<header><h2>Чат-көмекші</h2><button class="x" aria-label="Жабу">×</button></header>
    <div class="log" aria-live="polite"></div>
    <div class="tips">${tips.map(t => `<button>${t}</button>`).join('')}</div>
    <form><input name="q" aria-label="Сұрағыңыз" placeholder="Мектеп туралы сұраңыз" autocomplete="off" maxlength="300"><button class="btn primary">Сұрау</button></form>`;
  const log = $('.log', botEl), form = $('form', botEl);
  const draw = () => { log.innerHTML = botLog.map(m => `<div class="msg ${m.from === 'u' ? 'mine' : ''}"><p>${esc(m.text)}</p></div>`).join(''); log.scrollTop = 1e9; };
  const ask = q => { botLog.push({ from: 'u', text: q }, { from: 'b', text: Bot.reply(q, { student: studentOf(me()), now: Date.now() }) }); draw(); };
  form.onsubmit = e => { e.preventDefault(); const q = form.elements.q.value.trim(); if (q) { form.reset(); ask(q); } };
  botEl.querySelectorAll('.tips button').forEach(b => b.onclick = () => ask(b.textContent));
  $('.x', botEl).onclick = closeBot;
  draw(); form.elements.q.focus();
}
function closeBot() { botEl.hidden = true; $('[data-bot]')?.focus(); }

/* ---------- Бағыттау ---------- */
function render() {
  const user = me(), [, page, id] = location.hash.split('/');
  if (!user) return renderAuth(page);
  if (page === 'grades' && user.role === 'parent') renderGrades(user);
  else if (page === 'messages') renderMessages(user, id);
  else renderNews(user);
}
addEventListener('hashchange', () => { if (innerWidth < 900) botEl.hidden = true; render(); scrollTo(0, 0); });
addEventListener('storage', refresh);
document.addEventListener('click', e => { if (e.target.closest('[data-bot]')) botEl.hidden ? openBot() : closeBot(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !botEl.hidden) closeBot(); });
setInterval(updateHours, 10000);
render();
