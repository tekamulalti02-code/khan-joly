/* Мектеп деректері. Нақты мәліметті осы файлда ауыстырыңыз.
   Мұғалімдер, оқушылар, бағалар, сабақ кестесі, қоңырау және мектеп жаңалықтары – ойдан алынған ҮЛГІ.
   Каникул, мереке және емтихан күндері – 2026–2027 оқу жылының жарияланған күндері. */

const SCHOOL = {
  name: '№201 мектеп',
  photo: 'img/school.webp', // мектептің нақты фотосын осы файлдың орнына қойыңыз
  photoIsSample: true, // нақты фото қойылған соң false деп өзгертіңіз
  // Бос қалғандары туралы чат-бот «әлі енгізілмеген» деп жауап береді.
  address: '', phone: '', director: '',
  uniform: '', canteen: '', clubs: '',
};

// Мұғалімдермен байланыс уақыты, Қазақстан уақыты бойынша (UTC+5)
const CHAT_HOURS = { from: 8, to: 18 };

const TEACHERS = [
  { id: 't1', name: 'Айгүл Сәрсенова', subject: 'Қазақ тілі', phone: '77000000101' },
  { id: 't2', name: 'Марат Жүнісов', subject: 'Математика', phone: '77000000102' },
  { id: 't3', name: 'Дина Қасымова', subject: 'Ағылшын тілі', phone: '77000000103' },
  { id: 't4', name: 'Елена Ким', subject: 'Орыс тілі', phone: '77000000104' },
  { id: 't5', name: 'Гүлнар Омарова', subject: 'Биология', phone: '77000000105' },
  { id: 't6', name: 'Бауыржан Тілеуов', subject: 'Қазақстан тарихы', phone: '77000000106' },
  { id: 't7', name: 'Санжар Әлиев', subject: 'Информатика', phone: '77000000107' },
  { id: 't8', name: 'Ерлан Мұқанов', subject: 'Дене шынықтыру', phone: '77000000108' },
  { id: 't9', name: 'Жанар Исаева', subject: 'Физика', phone: '77000000109' },
];

const CLASSES = {
  '6А': {
    lead: 't1',
    subjects: { 'Қазақ тілі': 't1', 'Математика': 't2', 'Ағылшын тілі': 't3', 'Орыс тілі': 't4', 'Жаратылыстану': 't5', 'Қазақстан тарихы': 't6', 'Информатика': 't7', 'Дене шынықтыру': 't8' },
    timetable: {
      1: ['Қазақ тілі', 'Математика', 'Ағылшын тілі', 'Қазақстан тарихы', 'Дене шынықтыру'],
      2: ['Математика', 'Орыс тілі', 'Жаратылыстану', 'Қазақ тілі', 'Информатика'],
      3: ['Ағылшын тілі', 'Математика', 'Қазақ тілі', 'Орыс тілі', 'Дене шынықтыру'],
      4: ['Жаратылыстану', 'Математика', 'Қазақстан тарихы', 'Қазақ тілі'],
      5: ['Математика', 'Қазақ тілі', 'Ағылшын тілі', 'Орыс тілі', 'Дене шынықтыру'],
    },
  },
  '8Ә': {
    lead: 't9',
    subjects: { 'Қазақ тілі': 't1', 'Алгебра': 't2', 'Физика': 't9', 'Биология': 't5', 'Ағылшын тілі': 't3', 'Орыс тілі': 't4', 'Қазақстан тарихы': 't6', 'Информатика': 't7', 'Дене шынықтыру': 't8' },
    timetable: {
      1: ['Алгебра', 'Физика', 'Қазақ тілі', 'Ағылшын тілі', 'Биология', 'Дене шынықтыру'],
      2: ['Орыс тілі', 'Алгебра', 'Қазақстан тарихы', 'Информатика', 'Қазақ тілі'],
      3: ['Физика', 'Биология', 'Ағылшын тілі', 'Алгебра', 'Дене шынықтыру'],
      4: ['Қазақ тілі', 'Орыс тілі', 'Алгебра', 'Физика', 'Қазақстан тарихы'],
      5: ['Ағылшын тілі', 'Алгебра', 'Биология', 'Қазақ тілі', 'Дене шынықтыру'],
    },
  },
};

const BELLS = ['08:00–08:45', '08:50–09:35', '09:45–10:30', '10:45–11:30', '11:35–12:20', '12:25–13:10'];

// code – ата-анаға сынып жетекшісі беретін код: ата-ана тек өз баласын көреді
// levels – үлгі бағаларды құруға арналған деңгей (0–100), сынып пәндерінің ретімен
const STUDENTS = [
  { id: 's1', look: 'boy', code: '201-4821', name: 'Әлихан Серікұлы', cls: '6А', missed: [2, 1], levels: [88, 72, 91, 80, 76, 86, 95, 97] },
  { id: 's2', look: 'girl', code: '201-7354', name: 'Аружан Болатқызы', cls: '8Ә', missed: [0, 3], levels: [94, 86, 78, 89, 92, 81, 87, 70, 95] },
  { id: 's3', look: 'glasses', code: '201-1690', name: 'Нұрали Ерланұлы', cls: '6А', missed: [4, 2], levels: [67, 58, 74, 82, 69, 71, 88, 93] },
];

const QUARTERS = { 1: ['2026-09-01', '2026-10-23'], 2: ['2026-11-02', '2026-12-23'] };
const DAYS_OFF = ['2026-12-16'];

// Пән сабақ кестесінде тұрған күндер (тоқсан ішінде)
function lessonDates(cls, subject, quarter) {
  const [from, to] = QUARTERS[quarter], out = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (CLASSES[cls].timetable[new Date(t).getUTCDay()]?.includes(subject) && !DAYS_OFF.includes(iso)) out.push(iso);
  }
  return out;
}

// ҮЛГІ журнал: әр балдың қойылған күні бар. Нақты жүйеде бұл серверден келеді.
function gradesOf(student, quarter) {
  const clamp = (n, a, b) => Math.max(a, Math.min(b, Math.round(n)));
  return Object.keys(CLASSES[student.cls].subjects).map((subject, i) => {
    const level = student.levels[i] + (quarter === 2 ? [3, -4, 2, 5, -2][i % 5] : 0);
    const dates = lessonDates(student.cls, subject, quarter), n = dates.length;
    // Соңғы сабақ – ТЖБ, тоқсанның ортасы мен соңына таман – БЖБ, қалғаны – күнделікті
    const b1 = Math.floor(n * 0.45), b2 = n - 2;
    const rest = dates.filter((_, k) => k !== b1 && k !== b2 && k !== n - 1);
    const count = Math.min(6, rest.length);
    const daily = [4, -9, 7, 0, -5, 10].slice(0, count).map((x, k) => ({
      date: rest[count > 1 ? Math.round(k * (rest.length - 1) / (count - 1)) : 0],
      score: clamp((level + x + (i * k) % 7 - 3) / 10, 1, 10),
    }));
    const bzhb = [[level + 4, 20, b1], [level - 6, 15, b2]].map(([p, max, k]) => ({ date: dates[k], score: clamp(p * max / 100, 0, max), max }));
    const tzhb = { date: dates[n - 1], score: clamp(level * 30 / 100, 0, 30), max: 30 };
    const mark = level >= 85 ? 5 : level >= 65 ? 4 : level >= 40 ? 3 : 2;
    return { subject, daily, bzhb, tzhb, mark };
  });
}

// Журналды күндерге бөледі: ең соңғы күн бірінші
function gradesByDay(student, quarter) {
  const days = {};
  for (const g of gradesOf(student, quarter)) {
    const add = (x, kind) => (days[x.date] ||= []).push({ subject: g.subject, kind, score: x.score, max: x.max || 10 });
    g.daily.forEach(x => add(x, 'Күнделікті')); g.bzhb.forEach(x => add(x, 'БЖБ')); add(g.tzhb, 'ТЖБ');
  }
  return Object.entries(days).sort(([a], [b]) => b.localeCompare(a));
}

const BREAKS = [
  { name: 'Күзгі каникул', from: '2026-10-26', to: '2026-11-01' },
  { name: 'Қысқы каникул', from: '2026-12-28', to: '2027-01-10' },
  { name: '1-сыныптардың қосымша каникулы', from: '2027-02-08', to: '2027-02-14' },
  { name: 'Көктемгі каникул', from: '2027-03-22', to: '2027-03-28' },
  { name: 'Жазғы каникул', from: '2027-05-26', to: '2027-08-31' },
];

const HOLIDAYS = [
  { name: 'Жаңа жыл', from: '2027-01-01', to: '2027-01-02' },
  { name: 'Рождество', from: '2027-01-07' },
  { name: 'Халықаралық әйелдер күні', from: '2027-03-08' },
  { name: 'Конституция күні', from: '2027-03-15' },
  { name: 'Наурыз мейрамы', from: '2027-03-21', to: '2027-03-23' },
  { name: 'Қазақстан халқының бірлігі мерекесі', from: '2027-05-01' },
  { name: 'Отан қорғаушы күні', from: '2027-05-07' },
  { name: 'Жеңіс күні', from: '2027-05-09' },
  { name: 'Құрбан айт (бірінші күні)', from: '2027-05-16' },
  { name: 'Астана күні', from: '2027-07-06' },
  { name: 'Республика күні', from: '2027-10-25' },
  { name: 'Тәуелсіздік күні', from: '2027-12-16' },
];

const NEWS_TYPES = { school: 'Мектеп', lesson: 'Сабақ', holiday: 'Мереке' };

const NEWS = [
  { type: 'holiday', date: '2026-12-25', img: 'img/newyear.webp', title: 'Қысқы каникул 28 желтоқсанда басталады', text: 'Оқушылар 28 желтоқсаннан 10 қаңтарға дейін демалады. Үшінші тоқсанның алғашқы сабағы – 11 қаңтар, дүйсенбі күні.' },
  { type: 'lesson', date: '2026-12-24', img: 'img/pencils.webp', title: 'Екінші тоқсанның бағалары шықты', text: 'Балаңыздың әр пән бойынша бағаларын «Үлгерім» бетінен көре аласыз. Баға туралы сұрағыңыз болса, пән мұғаліміне жазыңыз.' },
  { type: 'school', date: '2026-12-22', img: 'img/classroom.webp', title: 'Ата-аналар жиналысы қаңтарда өтеді', text: 'Жиналыста екінші тоқсанның қорытындысы мен үшінші тоқсанның жоспары талқыланады. Нақты күні мен уақытын сынып жетекшісі хабарлайды.' },
  { type: 'holiday', date: '2026-12-21', img: 'img/lights.webp', title: 'Жаңа жылдық ертеңгілікке дайындық', text: 'Әр сынып өз қойылымын дайындап жатыр. Баланың костюмі мен рөлі туралы сынып жетекшісінен сұраңыз.' },
  { type: 'lesson', date: '2026-12-18', img: 'img/library.webp', title: 'Каникулда оқитын кітаптар', text: 'Қазақ тілі мұғалімдері күніне кемінде 20 минут кітап оқуды ұсынады. Оқыған кітабы туралы бала үшінші тоқсанның бірінші аптасында әңгімелеп береді.' },
  { type: 'holiday', date: '2026-12-15', title: 'Тәуелсіздік күніне арналған сынып сағаты', text: '16 желтоқсан – Тәуелсіздік күні. Мереке қарсаңында барлық сыныптарда ел тарихына арналған сынып сағаттары өтті.' },
  { type: 'school', date: '2026-12-10', title: 'Таңғы сағат 8-ден кешкі 6-ға дейін байланыстамыз', text: 'Мұғалімдерге сайт арқылы 08:00 мен 18:00 аралығында жазуға болады. Басқа уақытта хат жіберу жабық, ал чат-көмекші тәулік бойы жұмыс істейді.' },
  { type: 'lesson', date: '2026-12-07', title: 'Информатика апталығы қорытындыланды', text: 'Оқушылар қарапайым ойындар мен анимациялар жасап, жұмыстарын сыныптастарына көрсетті.' },
];

// Үлгі фотолардың авторлары (CC BY 2.0)
const PHOTO_CREDITS = [
  [
    "Canadian Middle School and Texas Crown Performance Hall",
    "Barbara Brannon",
    "https://www.flickr.com/photos/barbarabrannon/9261438893"
  ],
  [
    "PC064760",
    "Dirty",
    "https://www.flickr.com/photos/94324380@N06/10267323505"
  ],
  [
    "Cambridge Public Library #4",
    "Ben Becker",
    "https://www.flickr.com/photos/brokentrinkets/2388343729"
  ],
  [
    "Christmas Tree Decorations",
    "Jason D' Great",
    "https://www.flickr.com/photos/jason_weemin/316135583"
  ],
  [
    "Merry Christmas and a Happy New Year!",
    "Gavin  Llewellyn",
    "https://www.flickr.com/photos/gavinjllewellyn/6606579663"
  ],
  [
    "Coloured pencils",
    "Alan Cleaver",
    "https://www.flickr.com/photos/alancleaver/2380333875"
  ]
];

// Байқап көруге арналған аккаунттар. Құпиясөзі ортақ: demo201
const DEMO_PASSWORD = 'demo201';
const DEMO_PARENT = { id: 'p1', role: 'parent', name: 'Серік Ахметов', phone: '77000000001', studentId: 's1', demo: true };

const DEMO_MESSAGES = [
  { id: 'm1', p: 'p1', t: 't1', from: 'p', ts: Date.UTC(2026, 11, 24, 4, 12), text: 'Сәлеметсіз бе! Ертеңгілікке Әлихан қандай киіммен келуі керек?' },
  { id: 'm2', p: 'p1', t: 't1', from: 't', ts: Date.UTC(2026, 11, 24, 4, 40), text: 'Сәлеметсіз бе! Ақ көйлек пен қара шалбар жеткілікті, қалпағын мектептен береміз.' },
  { id: 'm3', p: 'p1', t: 't2', from: 't', ts: Date.UTC(2026, 11, 24, 9, 5), text: 'Қайырлы күн! Әлихан бөлшектерді көбейту тақырыбын тағы бір қайталап шықса, жақсы болар еді.' },
];

if (typeof module !== 'undefined') module.exports = { SCHOOL, CHAT_HOURS, TEACHERS, CLASSES, BELLS, STUDENTS, gradesOf, gradesByDay, lessonDates, DAYS_OFF, BREAKS, HOLIDAYS, NEWS };
