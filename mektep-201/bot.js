/* Чат-көмекші: тек мектеп пен сабақ туралы сұрақтарға жауап береді, басқа тақырыптан бас тартады.
   Интернетсіз, кілт сөздер арқылы жұмыс істейді. */
const Bot = (() => {
  const D = typeof module !== 'undefined' ? require('./data.js')
    : { SCHOOL, CHAT_HOURS, TEACHERS, CLASSES, BELLS, STUDENTS, gradesOf, gradesByDay, BREAKS, HOLIDAYS, NEWS };

  // Қазақ әріптерінсіз жазылған сұрақ та түсінікті болуы үшін: «сабақ» = «сабак»
  const MAP = { қ: 'к', ғ: 'г', ң: 'н', ө: 'о', ұ: 'у', ү: 'у', ә: 'а', і: 'и', һ: 'х', ё: 'е' };
  const fold = s => s.toLowerCase().replace(/[қғңөұүәіһё]/g, c => MAP[c]).replace(/[^a-zа-я0-9]+/g, ' ').trim();

  // Кілт: сөздің басы; '=' – толық сөз; бос орны бар – тіркес
  const has = (q, key) => {
    const k = fold(key);
    if (key[0] === '=') return q.words.includes(k);
    return k.includes(' ') ? (' ' + q.text).includes(' ' + k) : q.words.some(w => w.startsWith(k));
  };
  const any = (q, keys) => keys.some(k => has(q, k));

  const MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
  const DAYS = ['жексенбі', 'дүйсенбі', 'сейсенбі', 'сәрсенбі', 'бейсенбі', 'жұма', 'сенбі'];
  const day = iso => `${+iso.slice(8)} ${MONTHS[+iso.slice(5, 7) - 1]}`;
  const range = x => x.to ? `${day(x.from)} – ${day(x.to)}` : day(x.from);
  const teacher = id => D.TEACHERS.find(t => t.id === id);
  const hours = `${String(D.CHAT_HOURS.from).padStart(2, '0')}:00–${D.CHAT_HOURS.to}:00`;
  const NEED_LOGIN = 'Бұл мәлімет ата-ана аккаунтымен кіргеннен кейін ғана көрінеді.';

  const REFUSAL = 'Мен тек мектеп пен сабақ туралы сұрақтарға жауап беремін. Мысалы, сабақ кестесі, баға, каникул, мереке немесе мұғалімдер туралы сұраңыз.';
  const OFFTOPIC = ['ауа рай', 'погод', 'футбол', 'кино', 'фильм', 'сериал', 'саясат', 'сайлау', 'президент', 'доллар', 'евро', 'валюта', 'крипто', 'биткоин', 'несие', 'кредит', 'рецепт', 'пісір', '=ән', '=әнді', 'әнші', 'музыка', 'анекдот', 'әзіл', 'көлік', 'машина', 'тикток', 'инстаграм', 'махаббат', 'жұлдыз жорамал', 'гороскоп', 'өлең', 'эссе', 'шығарма жаз', 'код жаз', 'аударып бер', 'есеп', 'шешіп', 'шығарып бер', 'реши', 'соғыс', 'дәрі', 'емде', 'астанасы'];
  const CLUBS = ['үйірме', 'секция', 'кружок', 'қосымша сабақ'];

  const field = (value, label) => value || `${label} сайтқа әлі енгізілмеген. Сынып жетекшісінен нақтылаңыз.`;

  function subjectIn(q, cls) {
    const names = cls ? Object.keys(D.CLASSES[cls].subjects) : [...new Set(Object.values(D.CLASSES).flatMap(c => Object.keys(c.subjects)))];
    const alias = { 'Қазақ тілі': ['қазақ тіл', 'казахск'], 'Математика': ['матем'], 'Алгебра': ['алгебр', 'матем'], 'Ағылшын тілі': ['ағылшын', 'английск'], 'Орыс тілі': ['орыс тіл', 'русск'], 'Қазақстан тарихы': ['тарих', 'истори'], 'Дене шынықтыру': ['дене', 'физкульт', 'физра'], 'Физика': ['физик'], 'Информатика': ['информат'], 'Биология': ['биолог'], 'Жаратылыстану': ['жаратылыс', 'естеств'] };
    return names.find(n => any(q, alias[n] || [n]));
  }

  function grades(q, ctx) {
    if (!ctx.student) return NEED_LOGIN;
    const s = subjectIn(q, ctx.student.cls);
    const list = D.gradesOf(ctx.student, 2);
    if (!s && any(q, ['бүгін', 'кеше', 'соңғы', 'қай күн', 'қашан'])) {
      const iso = k => new Date(ctx.now + 5 * 3600e3 - k * 864e5).toISOString().slice(0, 10);
      const days = D.gradesByDay(ctx.student, 2).filter(([d]) => d <= iso(0));
      const show = ([d, l]) => `${day(d)}: ${l.map(x => `${x.subject} ${x.score}/${x.max}`).join(', ')}`;
      const want = has(q, 'бүгін') ? iso(0) : has(q, 'кеше') ? iso(1) : null;
      const hit = days.find(([d]) => d === want);
      if (hit) return show(hit);
      return `${want ? `${day(want)} күні баға қойылмаған. ` : ''}Соңғы бағалар:\n${days.slice(0, 3).map(show).join('\n')}`;
    }
    if (s) {
      const g = list.find(x => x.subject === s);
      return `${ctx.student.name}, ${s}, 2-тоқсан: ${g.mark}.\n${g.daily.map(x => `${day(x.date)}: ${x.score}`).join('\n')}\n${g.bzhb.map(b => `${day(b.date)}: БЖБ ${b.score}/${b.max}`).join('\n')}\n${day(g.tzhb.date)}: ТЖБ ${g.tzhb.score}/${g.tzhb.max}`;
    }
    return `${ctx.student.name}, 2-тоқсан бағалары:\n${list.map(g => `${g.subject} – ${g.mark}`).join('\n')}\nТолығырақ «Үлгерім» бетінде.`;
  }

  function timetable(q, ctx) {
    if (!ctx.student) return NEED_LOGIN;
    const today = new Date(ctx.now + 5 * 3600e3);
    const stems = ['жексенбі', 'дүйсенбі', 'сейсенбі', 'сәрсенбі', 'бейсенбі', 'жұма', 'сенбі'];
    const named = stems.findIndex(d => has(q, d));
    const shift = has(q, 'ертең') || has(q, 'завтра') ? 1 : 0;
    const date = new Date(+today + shift * 864e5);
    const wd = named >= 0 ? named : date.getUTCDay();
    const iso = date.toISOString().slice(0, 10);
    const rest = named < 0 && [...D.BREAKS, ...D.HOLIDAYS].find(b => iso >= b.from && iso <= (b.to || b.from));
    const label = named >= 0 ? DAYS[wd] : `${shift ? 'Ертең' : 'Бүгін'}, ${DAYS[wd]}`;
    if (rest) return `${label}: сабақ жоқ, ${rest.name} (${range(rest)}).`;
    const list = D.CLASSES[ctx.student.cls].timetable[wd];
    if (!list) return `${label}: сабақ жоқ, демалыс күні.`;
    return `${ctx.student.cls} сыныбы, ${label}:\n${list.map((s, i) => `${i + 1}. ${D.BELLS[i]}  ${s}`).join('\n')}`;
  }

  function teachers(q, ctx) {
    const s = subjectIn(q, ctx.student && ctx.student.cls);
    if (!ctx.student) return NEED_LOGIN;
    const c = D.CLASSES[ctx.student.cls];
    if (s) return `${s} пәнінің мұғалімі – ${teacher(c.subjects[s]).name}. «Мұғалімдер» бетінен ${hours} аралығында жаза аласыз.`;
    return `${ctx.student.cls} сыныбының мұғалімдері:\n${Object.entries(c.subjects).map(([n, id]) => `${n} – ${teacher(id).name}`).join('\n')}\nСынып жетекшісі – ${teacher(c.lead).name}.`;
  }

  const lead = (q, ctx) => ctx.student
    ? `${ctx.student.cls} сыныбының жетекшісі – ${teacher(D.CLASSES[ctx.student.cls].lead).name}. «Мұғалімдер» бетінде тізімнің басында тұр.` : NEED_LOGIN;

  const upcoming = (list, ctx) => {
    const iso = new Date(ctx.now + 5 * 3600e3).toISOString().slice(0, 10);
    return list.filter(x => (x.to || x.from) >= iso);
  };
  const dates = (title, list) => ctx => {
    const l = upcoming(list, ctx).slice(0, 6);
    return l.length ? `${title}:\n${l.map(x => `${x.name}: ${range(x)}`).join('\n')}` : 'Алдағы күндер сайтқа әлі енгізілмеген.';
  };

  // Реті маңызды: нақтырақ тақырып жоғары тұрады
  const TOPICS = [
    [['құпиясөз', 'пароль', 'тіркел', 'бала коды', 'баланың коды', 'регистрац'], () => 'Тіркелу үшін телефон нөмірі, құпиясөз және баланың коды керек. Кодты сынып жетекшісі береді: сол арқылы ата-ана тек өз баласының бағасын көреді.'],
    [CLUBS, () => field(D.SCHOOL.clubs, 'Үйірмелер тізімі')],
    [['ауыр', 'келмей', 'келе алмай', 'қатыспа', 'анықтама', 'босат', 'справк', 'болеет'], () => `Бала сабаққа келе алмаса, сынып жетекшісіне ${hours} аралығында «Мұғалімдер» беті арқылы жазып, себебін айтыңыз.`],
    [['үй тапсырма', 'үй жұмыс', 'тапсырма', 'домашн', 'домашк'], (q, ctx) => { const s = subjectIn(q, ctx.student && ctx.student.cls); return `Үй тапсырмасын ${s ? `${s} пәнінің` : 'сол пәннің'} мұғалімінен нақтылаңыз: «Мұғалімдер» беті, ${hours}.`; }],
    [['емтихан', 'экзамен', 'аттестация'], () => 'Қорытынды аттестация: 9-сыныптарда 31 мамыр – 11 маусым, 11-сыныптарда 1–17 маусым 2027 жыл. Әр емтиханның нақты күнін мектептен сұраңыз.'],
    [['қоңырау', 'звонк', 'үзіліс', 'неше минут', 'сабақ нешеде', 'сабақ қашан баста', 'сабақ сағат нешеде'], () => `Қоңырау кестесі:\n${D.BELLS.map((b, i) => `${i + 1}-сабақ: ${b}`).join('\n')}`],
    [['каникул', 'демалыс', 'демала'], (q, ctx) => dates('Алдағы каникулдар', D.BREAKS)(ctx)],
    [['мереке', 'мейрам', 'праздник', 'наурыз', 'жаңа жыл', 'құрбан айт'], (q, ctx) => dates('Алдағы мерекелер', D.HOLIDAYS)(ctx)],
    [['кесте', 'расписан', 'қандай сабақ', 'қай сабақ', 'неше сабақ', 'сабақ бар ма', 'какие уроки'], timetable],
    [['жетекші', 'классн'], lead],
    [['жиналыс', 'собран'], () => 'Ата-аналар жиналысының күні мен уақытын сынып жетекшісі хабарлайды. Жаңалықтар бетін де қарап тұрыңыз.'],
    [['баға', 'үлгерім', 'оценк', 'бжб', 'тжб', 'сабағы қалай', 'қалай оқи', 'успеваем'], grades],
    [['директор', 'завуч'], () => field(D.SCHOOL.director, 'Мектеп директоры туралы мәлімет')],
    [['мекенжай', 'адрес', 'қайда орналас', 'мектеп қайда'], () => field(D.SCHOOL.address, 'Мектептің мекенжайы')],
    [['байланыс', 'хабарлас', 'жазуға бол', 'қалай жаз', 'хат жаз', 'хабарлама'], () => `Мұғалімдерге «Мұғалімдер» беті арқылы ${hours} аралығында жазуға болады. Басқа уақытта хат жіберу жабық.`],
    [['мұғалім', 'ұстаз', 'апай', 'ағай', 'учител'], teachers],
    [['мектептің телефон', 'мектеп телефон', 'телефон нөмір', 'телефоны қандай'], () => field(D.SCHOOL.phone, 'Мектептің телефоны')],
    [['форма', 'киім'], () => field(D.SCHOOL.uniform, 'Мектеп формасы туралы ереже')],
    [['асхана', 'тамақ', 'буфет', 'столов'], () => field(D.SCHOOL.canteen, 'Асхана туралы мәлімет')],
    [['қабылда', 'бірінші сынып', '1 сынып', 'құжат'], () => 'Мектепке қабылдау шарттары мен құжаттар тізімін мектеп әкімшілігінен нақтылаңыз.'],
    [['жаңалық', 'новост'], () => `Соңғы жаңалықтар:\n${D.NEWS.slice(0, 3).map(n => `${day(n.date)}: ${n.title}`).join('\n')}`],
    [['оқу жылы', 'тоқсан', 'четверт'], () => '2026–2027 оқу жылы 1 қыркүйектен 25 мамырға дейін. Тоқсандардың арасында күзгі, қысқы және көктемгі каникул бар.'],
  ];

  function reply(text, ctx) {
    const f = fold(text);
    const q = { text: f, words: f.split(' ') };
    if (!f) return REFUSAL;
    if (any(q, OFFTOPIC) && !any(q, CLUBS)) return REFUSAL;
    const topic = TOPICS.find(([keys]) => any(q, keys));
    if (topic) return topic[1](q, ctx);
    if (q.words.length <= 3 && subjectIn(q, ctx.student && ctx.student.cls)) return `${teachers(q, ctx)}${ctx.student ? '\n' + grades(q, ctx) : ''}`;
    if (q.words.length <= 4 && any(q, ['сәлем', 'салам', 'ассалау', 'қайырлы', 'привет', 'здравств'])) return 'Сәлеметсіз бе! Мектеп, сабақ, баға, каникул немесе мұғалімдер туралы сұраңыз.';
    if (q.words.length <= 4 && any(q, ['рахмет', 'рақмет', 'спасибо'])) return 'Оқасы жоқ! Тағы сұрағыңыз болса, жазыңыз.';
    if (any(q, ['сен кім', 'сіз кім', 'не істей ал', 'көмек'])) return `Мен ${D.SCHOOL.name} чат-көмекшісімін. Сабақ кестесі, қоңырау, баға, каникул, мереке және мұғалімдер туралы айтып бере аламын.`;
    if (q.words.length <= 3 && any(q, ['саба', 'мекте', 'урок', 'школ'])) return 'Нақтырақ сұраңыз: «Ертең қандай сабақ бар?», «Қоңырау кестесі», «Қысқы каникул қашан?»';
    return REFUSAL;
  }

  return { reply, REFUSAL };
})();
if (typeof module !== 'undefined') module.exports = Bot;
