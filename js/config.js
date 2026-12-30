// Налаштування сайту. Тут усе, що вчитель може захотіти змінити.

export const firebaseConfig = {
  apiKey: "AIzaSyBTYbZJB7Za_6YFDawFQT0Nl9FRRIOWNd4",
  authDomain: "grade-2addb.firebaseapp.com",
  databaseURL: "https://grade-2addb-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "grade-2addb",
  storageBucket: "grade-2addb.firebasestorage.app",
  messagingSenderId: "48670937817",
  appId: "1:48670937817:web:03f62de6dc1398d7cb64c8",
};

// Пошта вчителя: лише цей обліковий запис бачить результати й налаштування.
// Те саме значення стоїть у database.rules.json.
export const TEACHER_EMAIL = "badim1aaa@gmail.com";

export const CLASSES = ["5S", "5L"];

// Технічний домен для логінів учнів (пошта не потрібна й нікуди не надсилається).
export const STUDENT_DOMAIN = "ukr5.local";

export const ECONOMY = {
  warmup: 20,          // ☀️ розминка дня (раз на день)
  firstSolve: 15,      // правильна відповідь на завдання, яке учень бачить уперше
  solve: 10,           // правильна відповідь на завдання, яке раніше не вдавалося
  repeatSolve: 2,      // повторне розв’язання вже зарахованого завдання
  levelPerfect: 50,    // 10 з 10 на рівні
  topicPerfect: 200,   // уся тема на 100 % (один раз)
  hintPrice: 400,      // підказка — дуже дорога
  streakPerDay: 20,    // щоденна серія: 20 × днів (до 7)
  reviewSolve: 5,      // правильна відповідь у «Роботі над помилками»
  diamond: 100,        // 💎 перший раз 10 з 10 у складнішому варіанті рівня
};

export const XP = { solve: 10, badge: 50, monitoringPerfect: 100 };

// Захист від «проклацування»
export const SPEED = {
  minSec: 1.5,          // відповідь швидше за 1,5 с вважаємо поспіхом
  maxMinSec: 1.5,       // однаково для всіх завдань, незалежно від довжини
  charsPerSec: 28,      // швидкість читання (з запасом, щоб не заважати швидким учням)
  pauseAfter: 3,        // стільки занадто швидких відповідей поспіль → пауза
  pauseSec: 15,
};

export const LEVELS_PER_TOPIC = 5;
export const TASKS_PER_LEVEL = 10;

// 🎃 Геловін: автоматично з 15 жовтня до 10 листопада; учитель може ввімкнути/вимкнути вручну (settings/halloween)
export const hwSeason = (d = new Date()) => (d.getMonth() === 9 && d.getDate() >= 15) || (d.getMonth() === 10 && d.getDate() <= 10);
export const halloweenOn = (settings) => settings?.halloween ?? hwSeason();
// 🎄 Різдво: автоматично з 1 грудня до 20 січня; учитель може ввімкнути/вимкнути вручну (settings/christmas)
export const xmSeason = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 20);
export const christmasOn = (settings) => settings?.christmas ?? xmSeason();
// 🎆 Новий рік: автоматично з 25 грудня до 14 січня; учитель може ввімкнути/вимкнути вручну (settings/newyear)
export const nySeason = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 25) || (d.getMonth() === 0 && d.getDate() <= 14);
export const newYearOn = (settings) => settings?.newyear ?? nySeason();
// Рік, який зустрічаємо: у грудні — наступний
export const nyYear = (d = new Date()) => d.getFullYear() + (d.getMonth() === 11 ? 1 : 0);
// ❄️ Зима в 3D-школі: сніг, ялинки, сніжки, замерзлі озера — автоматично з 10 листопада до кінця лютого
export const winterSeason = (d = new Date()) => (d.getMonth() === 10 && d.getDate() >= 10) || d.getMonth() === 11 || d.getMonth() <= 1;
export const winterOn = (settings) => settings?.winter ?? winterSeason();

// Позначка складнішого варіанта рівня (кнопка, назва рівня, історія спроб у вчителя)
export const HARD_ICON = "💎";
