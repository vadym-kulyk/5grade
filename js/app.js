// Головний модуль: маршрути та сторінки учня.
import { h, $, mount, toast, modal, shuffle, pct, ring, bar, gem, fmtDate, fmtTime, today, num, groupedBars, wordmark } from "./ui.js";
import { watchAuth, logout, studentLogin, studentRegister, changePin, isTeacher, read, write, errText, r, runTransaction } from "./fb.js";
import { CLASSES, ECONOMY, LEVELS_PER_TOPIC, TASKS_PER_LEVEL, HARD_ICON, halloweenOn, christmasOn, newYearOn, nyYear } from "./config.js";
import { state, onChange, bindStudent, unbind, saveSession, liveAttempt, resumable, loadAttempts, buyItem, owns, saveAvatar, savePreset, awardBadges, settleAvatar } from "./store.js";
import { RANKS, rankOf, BADGES, badgeById, topicPct, overall, diamondsOf } from "./game.js";
import { SECTIONS, TOPICS, topicById, sectionById, shortTitle, loadTopic, allTasks, BOOK } from "../content/index.js";
import { runQuiz } from "./quiz.js";
import { CATEGORIES, ITEMS, itemById, fullAvatar, isFree, avatarPreview } from "./avatar.js";
import { startLive, stopLive } from "./live.js";
import { startStage } from "./stage.js";
import { monWorks, monWork, MON_SECTION, secWork } from "../content/monitoring/index.js";
const loadMon = async (id) => (await import(`../content/monitoring/${id}.js`)).default;
// відкриті вчителем роботи теми (варіант 1, 2…)
const openWorks = (topic) => monWorks(topic).filter((w) => state.settings?.monitoring?.[`t_${w.id}`]?.open === true);
// роботи з розділу, відкриті для класу цього учня
const openSecWorks = (sid) => MON_SECTION.filter((w) => w.s === sid && state.settings?.monitoring?.[`r_${w.id}`]?.cls?.[state.user?.cls]);
const monFor = (topicId) => {
  const t = topicById[topicId], mon = state.settings?.monitoring || {};
  return [
    ...openWorks(topicId).map((w) => ({ href: `#/monitoring/t_${w.id}`, title: w.n > 1 ? `Моніторингова робота з теми, варіант ${w.n}` : "Моніторингова робота з теми", note: "Складні завдання без підказок" })),
    ...openSecWorks(t.s).map((w) => ({ href: `#/monitoring/r_${w.id}`, title: `Моніторингова робота з розділу «${sectionById[w.s].title}»`, note: "Складні завдання з усіх тем розділу, без підказок" })),
    ...(mon[t.s]?.open ? [{ href: `#/monitoring/${t.s}`, title: `Моніторингова робота з розділу «${sectionById[t.s].title}»`, note: "Завдання з усіх тем розділу" }] : []),
    ...(mon.diag?.open ? [{ href: "#/monitoring/diag", title: "Вхідна діагностика", note: "Завдання з усіх тем курсу" }] : []),
  ];
};
const workTitle = (w) => shortTitle(topicById[w.topic]) + (w.n > 1 ? ` · варіант ${w.n}` : "");

const go = (hash) => (location.hash = hash);

// ---------- Маршрутизатор ----------
const routes = [
  [/^#\/?$/, () => home()],
  [/^#\/topic\/(\w+)$/, (id) => topicPage(id)],
  [/^#\/play\/(\w+)\/(\d)(\/h)?$/, (id, lv, h) => playLevel(id, +lv, !!h)],
  [/^#\/review$/, () => review()],
  [/^#\/warmup$/, () => warmup()],
  [/^#\/monitoring\/(\w+)$/, (id) => monitoring(id)],
  [/^#\/shop$/, () => shop()],
  [/^#\/profile$/, () => profile()],
  [/^#\/school$/, () => import("./world.js").then((m) => m.openWorld(state))],
  [/^#\/teacher$/, () => import("./teacher.js").then((m) => m.teacherApp())],
];

let authUser = undefined;
function route() {
  const hash = location.hash || "#/";
  document.body.classList.toggle("in-world", hash === "#/school");
  if (hash === "#/teacher") return import("./teacher.js").then((m) => m.teacherApp());
  if (authUser === undefined) return mount(h("div.loading", "Завантаження…"));
  if (!authUser || isTeacher(authUser)) return loginPage();
  if (!state.user) return mount(h("div.loading", "Завантаження профілю…"));
  for (const [re, fn] of routes) { const m = hash.match(re); if (m) return fn(...m.slice(1)); }
  go("#/");
}
addEventListener("hashchange", route);

watchAuth(async (u) => {
  authUser = u;
  if (u && !isTeacher(u)) {
    route();
    await bindStudent(u.uid);
    if (state.user) startLive(u.uid, state.user);
    startStage();
  } else { stopLive(); unbind(); }
  route();
});

// Разове виправлення неоплачених речей (баг магазину до 22.10)
let settling = false;
onChange(async () => {
  if (settling || !state.user || state.user.shopFixed || state.teacher) return;
  settling = true;
  const res = await settleAvatar(itemById, isFree, fullAvatar).catch(() => null);
  if (res) toast(`Ми полагодили магазин 🛠️ ${res.kept.length ? `За речі на твоєму персонажі списано ${res.paid} 🪙 — тепер вони твої.` : ""}${res.removed.length ? ` Не вистачило монет на: ${res.removed.join(", ")} — це знято з персонажа.` : ""}`, "info", 9000);
  settling = false;
});

// Оновлюємо шапку (монети, звання), коли змінюються дані
onChange(() => { const t = $("#topbar"); if (t && state.user) t.replaceWith(topbar()); });
// 🎁 Подарунок від учителя: показуємо один раз
onChange(() => {
  const g = state.user?.gift; if (!g?.at || state.teacher) return;
  let seen = 0; try { seen = +localStorage.getItem(`gift-${state.uid}`) || 0; } catch {}
  if (g.at <= seen) return;
  try { localStorage.setItem(`gift-${state.uid}`, g.at); } catch {}
  toast(`🎁 Учитель подарував тобі ${g.n} 🪙${g.note ? ` — «${g.note}»` : ""}!`, "win", 7000);
});
// Учитель видалив профіль — виходимо
onChange(() => { if (state.user?.deleted && !state.teacher) { toast("Цей профіль видалив учитель. Звернися до нього, якщо це помилка.", "warn", 8000); logout(); go("#/"); } });

// Лінійні іконки меню (як намальовані ручкою)
const ICON = {
  topics: '<path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5z"/>',
  school: '<path d="M3 20h18M5 20V9l7-5 7 5v11"/><path d="M10 20v-5h4v5"/>',
  avatar: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-6 7-6s6.2 2.4 7 6"/>',
  progress: '<path d="M4 19h16"/><path d="M7 16v-4M12 16V8M17 16v-7"/>',
  review: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4.5h-4.5"/><path d="M8.5 12.5l2.3 2.3 4.7-4.8"/>',
};
const icon = (k) => h("span.ic", { html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>` });
const navLink = (href, k, label, count = 0) => { const cur = (location.hash || "#/").split("/")[1] || ""; const on = href.split("/")[1] === cur || (href === "#/" && (cur === "" || cur === "topic")); return h("a", { href, "aria-current": on ? "page" : null }, icon(k), h("span", label), count ? h("b.navcount", { title: "Завдань для повторення" }, count) : null); };

// ---------- Спільні елементи ----------
function topbar() {
  const u = state.user;
  const rk = rankOf(u.xp);
  return h("header#topbar.topbar",
    h("a.topbar__logo", { href: "#/" }, wordmark()),
    h("nav.topbar__nav",
      navLink("#/", "topics", "Теми"),
      navLink("#/review", "review", "Помилки", Object.values(state.mistakes || {}).filter((m) => m.due <= Date.now()).length),
      navLink("#/school", "school", "Школа"),
      navLink("#/shop", "avatar", "Персонаж"),
      navLink("#/profile", "progress", "Прогрес")),
    h("div.topbar__me",
      h("span.coinpill", { title: "Монети" }, "🪙 ", h("b", u.coins || 0)),
      h("span.rankpill", { title: `Звання: ${rk.title}` }, rk.icon, h("span", rk.title)),
      (u.streak?.last === today() || u.streak?.last === today(Date.now() - 864e5)) && u.streak?.count > 1 ? h("span.streakpill", { title: "Днів поспіль" }, "🔥", u.streak.count) : null));
}
const page = (...kids) => mount(topbar(), h("main.page", ...kids));
const marks = () => [h("img.mg-mark.mg-mark--top-right", { src: "assets/mark-green-wave.png", alt: "" }), h("img.mg-mark.mg-mark--bottom-left", { src: "assets/mark-purple-spiral.png", alt: "" })];
const topicOpen = (id) => !state.settings?.topics?.[id]?.closed;

// ---------- Вхід ----------
function loginPage() {
  let cls = CLASSES[0];
  const tabs = h("div.seg");
  const list = h("div.namegrid");
  const area = h("div");

  async function drawNames() {
    tabs.replaceChildren(...CLASSES.map((c) => h(`button.seg__b${c === cls ? ".on" : ""}`, { onclick: () => { cls = c; drawNames(); } }, c)));
    list.replaceChildren(h("p.note", "Завантаження списку…"));
    let roster = {};
    try { roster = (await read(`roster/${cls}`)) || {}; } catch (e) { list.replaceChildren(h("p.err", errText(e))); return; }
    const names = Object.entries(roster).sort((a, b) => a[1].name.localeCompare(b[1].name, "uk"));
    list.replaceChildren(
      ...names.map(([uid, s], i) => h("button.namebtn", { onclick: () => pinStep(s), style: { "--i": i } }, h(`span.namebtn__av.av${[...s.name].reduce((a, ch) => a + ch.codePointAt(0), 0) % 6}`, s.name[0]), s.name)),
      h("button.namebtn.namebtn--new", { onclick: registerStep }, h("span.namebtn__av", "+"), "Я тут уперше"));
  }

  function pinStep(s) {
    const pin = pinInput();
    const err = h("p.err");
    const submit = async () => {
      if (pin.value.length !== 4) return (err.textContent = "PIN — це 4 цифри.");
      try { await studentLogin(s.login, pin.value); go("#/"); } catch (e) { err.textContent = errText(e); pin.value = ""; pin.focus(); }
    };
    pin.addEventListener("keydown", (e) => e.key === "Enter" && submit());
    area.replaceChildren(h("div.card.center",
      h("h2", `Привіт, ${s.name}!`), h("p", "Введи свій PIN-код"), pin, err,
      h("div.row.gap.center", h("button.btn", { onclick: () => area.replaceChildren() }, "Назад"), h("button.btn.btn--primary", { onclick: submit }, "Увійти")),
      h("p.note", "Забув(-ла) PIN? Підійди до вчителя — тобі підкажуть.")));
    pin.focus();
    area.scrollIntoView({ behavior: "smooth" });
  }

  function registerStep() {
    const name = h("input.input", { placeholder: "Ім’я та перша літера прізвища, напр. Оля К.", maxlength: 30 });
    const pin = pinInput(), pin2 = pinInput("Повтори PIN");
    const err = h("p.err");
    const submit = async () => {
      const n = name.value.trim().replace(/\s+/g, " ");
      if (n.length < 2) return (err.textContent = "Напиши своє ім’я.");
      if (pin.value.length !== 4) return (err.textContent = "PIN — це 4 цифри.");
      if (pin.value !== pin2.value) return (err.textContent = "PIN-коди не збігаються.");
      err.textContent = "Створюю профіль…";
      try { await studentRegister({ name: n, cls, pin: pin.value }); toast("Профіль створено! Ласкаво просимо 🎉", "win"); go("#/shop"); } catch (e) { err.textContent = errText(e); }
    };
    area.replaceChildren(h("div.card",
      h("h2", `Новий учень · ${cls}`),
      h("label.lbl", "Як тебе звати?"), name,
      h("label.lbl", "Придумай PIN із 4 цифр і запам’ятай його"), h("div.row.gap", pin, pin2), err,
      h("div.row.gap", h("button.btn", { onclick: () => area.replaceChildren() }, "Назад"), h("button.btn.btn--primary", { onclick: submit }, "Створити профіль"))));
    name.focus();
    area.scrollIntoView({ behavior: "smooth" });
  }

  mount(h("main.login",
    heroIntro(),
    h("div.login__box#login",
      h("h2.login__title", "Увійди в свій клас"),
      h("div.login__panel",
        h("p.login__step", "Твій клас"), tabs,
        h("p.login__step", "Знайди своє ім’я"), list, area),
      h("div.login__qr", h("img", { src: "assets/qr.png", alt: "QR-код", width: 150, height: 150 }), h("p.note", "Щоб відкрити на телефоні, наведи камеру на код")),
      h("a.teacherlink", { href: "#/teacher" }, "Вхід для вчителя"))));
  drawNames();
}
// ✨ Привітання: світні плями, літери в кількох шарах глибини (рух за курсором), назва «пишеться», слова перегортаються
function heroIntro() {
  const LETTERS = "АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ";
  const rnd = (a, b) => a + Math.random() * (b - a);
  const letters = h("div.intro__letters", Array.from({ length: 26 }, (_, i) => {
    const z = [0.35, 0.65, 1][i % 3]; // шар глибини: далекі — дрібніші, бліді й повільніші
    return h("span.intro__l", { style: { "--x": `${rnd(2, 96)}%`, "--y": `${rnd(4, 92)}%`, "--z": z, "--d": `${rnd(-12, 0)}s`, "--t": `${rnd(10, 18) / z}s`, "--r": `${rnd(-30, 30)}deg` } }, LETTERS[Math.floor(Math.random() * LETTERS.length)]);
  }));
  const word = "Дослівно";
  const title = h("h1.intro__title", { "aria-label": word }, [...word].map((ch, i) => h("span.intro__ch", { style: { "--i": i }, "aria-hidden": "true" }, ch)),
    h("span.intro__line", { "aria-hidden": "true", html: '<svg viewBox="0 0 300 24" preserveAspectRatio="none"><path d="M4 16 C 60 4, 120 22, 180 10 S 270 6, 296 14" /></svg>' }));
  const words = ["звуки", "слова", "речення", "тексти"];
  const ticker = h("p.intro__tick", "Вивчаємо ", h("span.intro__slot", h("span.intro__reel", [...words, words[0]].map((w) => h("span", w)))));
  const chips = h("div.intro__chips", [["📚", "Теорія за підручником"], ["⚡", "Миттєва перевірка"], ["🏫", "3D-школа для класу"], ["💎", "Складніші рівні"]]
    .map(([ic, t], i) => h("span.intro__chip", { style: { "--i": i } }, h("b", ic), t)));
  const hero = h("section.intro",
    h("div.intro__mesh", h("i"), h("i"), h("i"), h("i")),
    letters,
    h("div.intro__in",
      h("p.intro__kicker", "Українська мова · 5 клас"),
      title, ticker, chips,
      h("a.intro__cta", { href: "#login", onclick: (e) => { e.preventDefault(); document.getElementById("login")?.scrollIntoView({ behavior: "smooth" }); } }, "Увійти", h("span", "↓"))),
    h("div.intro__scroll", { "aria-hidden": "true" }, h("i")));
  // паралакс: літери й плями зсуваються за курсором/пальцем — далекі менше, близькі більше
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    hero.style.setProperty("--mx", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    hero.style.setProperty("--my", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  });
  return hero;
}
function pinInput(ph = "PIN") {
  const i = h("input.input.input--pin", { type: "password", inputmode: "numeric", maxlength: 4, placeholder: ph, autocomplete: "off" });
  i.addEventListener("input", () => (i.value = i.value.replace(/\D/g, "").slice(0, 4)));
  return i;
}

// ---------- Головна ----------
function home() {
  const u = state.user, p = state.progress || {};
  const o = overall(p);
  const rk = rankOf(u.xp);
  const assigned = TOPICS.filter((t) => state.settings?.topics?.[t.id]?.assigned && t.ready);
  // 💎 Складніші рівні, які вчитель задав саме цьому учневі (завдання із саморозвитку)
  const myHard = Object.values(state.settings?.selfdev || {}).filter((x) => x?.uids?.[state.uid] && topicById[x.topic]?.ready)
    .sort((a, b) => (a.deadline || "9").localeCompare(b.deadline || "9"));

  const avBox = h("div.hero__av");
  page(
    h("section.hero.card",
      avBox,
      h("div.hero__info",
        h("h1", `Привіт, ${u.name}!`),
        h("div.rankline", h("span.rankbig", rk.icon), h("div",
          h("b", rk.title), h("div.note", rk.next ? `До звання «${rk.next.title}»: ${rk.next.xp - (u.xp || 0)} досвіду` : "Найвище звання!"),
          bar(rk.toNext, "var(--violet)"))),
        h("div.stats",
          stat("🪙", u.coins || 0, "монет"), stat("⭐", u.xp || 0, "досвіду"),
          stat("🔥", u.streak?.count || 0, "днів поспіль"), stat("💯", `${o.done}/${o.ready}`, "тем на 100 %"), h("div.stat.stat--gem", h("b.gemstat", gem(20), diamondsOf(p)), h("small", "діамантів")))),
      h("div.hero__ring", ring(o.avg, 120, 12), h("div.note", "середній прогрес"))),

    newYearOn(state.settings) && nyCard(),
    warmCard(),
    assigned.length || myHard.length ? h("section.card.assign",
      h("h2", "Завдання із саморозвитку"),
      h("div.assign__list",
        assigned.map((t) => {
          const d = state.settings.topics[t.id].deadline;
          const tp = topicPct(p[t.id]);
          const late = d && d < today() && tp < 100;
          return h("a.assign__item", { href: `#/topic/${t.id}` }, h("b", shortTitle(t)), d && h(`span.${late ? "late" : "note"}`, `до ${fmtDate(d)}`), h("span.mono", tp + "%"), bar(tp));
        }),
        myHard.map((x) => {
          const v = p[x.topic]?.levels?.[x.level]?.bh || 0, done = v === TASKS_PER_LEVEL;
          const late = x.deadline && x.deadline < today() && !done;
          return h("a.assign__item.assign__item--hard", { href: `#/play/${x.topic}/${x.level}/h` },
            h("b", gem(16), ` ${shortTitle(topicById[x.topic])} · рівень ${x.level}, складніший`),
            x.deadline && h(`span.${late ? "late" : "note"}`, `до ${fmtDate(x.deadline)}`), h("span.mono", done ? "💎 10/10" : `${v}/${TASKS_PER_LEVEL}`), bar(v * 10, done ? "var(--right)" : "var(--lime)"));
        }))) : null,

    ...SECTIONS.map((s) => {
      const ts = TOPICS.filter((t) => t.s === s.id);
      return h("section.sec",
        h("h2.sec__title", h("span.sec__n", { style: { background: s.color } }, s.n), s.title),
        openSecWorks(s.id).map((w) => h("a.card.quick__item.quick__item--mon.topicmon", { href: `#/monitoring/r_${w.id}` }, h("b", "📋 Моніторингова робота з розділу"), h("span.note", "Відкрив учитель. Складні завдання з усіх тем розділу, без підказок"))),
        h("div.topics", ts.map((t) => topicCard(t, p[t.id]))));
    }),
    leaderboardBlock());
  avatarPreview(avBox, u.avatar, { size: 200 });
  const dm = diamondsOf(p);
  if (dmSynced !== dm) { dmSynced = dm; write(`public/${state.uid}/diamonds`, dm).catch(() => {}); }
}
let dmSynced = null;
const days = (n) => (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "дні" : n % 10 === 1 && n % 100 !== 11 ? "день" : "днів");
const stat = (ic, v, l) => h("div.stat", h("b", v), h("small", l));

function topicCard(t, pr) {
  const v = topicPct(pr);
  if (!t.ready) return h("div.tcard.tcard--soon", h("div.tcard__t", shortTitle(t)), h("div.note", `Уроки ${t.lessons}, незабаром`));
  if (!topicOpen(t.id)) return h("div.tcard.tcard--locked", h("div.tcard__t", shortTitle(t)), h("div.note", "🔒 Відкриє вчитель"));
  return h(`a.tcard${v === 100 ? ".tcard--done" : ""}`, { href: `#/topic/${t.id}` },
    h("div.tcard__t", shortTitle(t)),
    monFor(t.id).length ? h("span.tcard__mon", "Відкрита моніторингова робота") : null,
    h("div.tcard__b", ring(v, 54, 7, v === 100 ? "var(--right)" : "var(--lime)"), h("div.note", `Уроки ${t.lessons}`, h("br"), v === 100 ? "Опановано" : `${LEVELS_PER_TOPIC} рівнів`)));
}

function leaderboardBlock() {
  if (!state.settings?.leaderboard) return null;
  const box = h("section.card.leader", h("h2", `🏆 Рейтинг класу ${state.user.cls}`), h("p.note", "Завантаження…"));
  read("public").then((all) => {
    const list = Object.entries(all || {}).filter(([, s]) => s.cls === state.user.cls).sort((a, b) => (b[1].xp || 0) - (a[1].xp || 0));
    const me = list.findIndex(([uid]) => uid === state.uid);
    box.replaceChildren(...[h("h2", `🏆 Рейтинг класу ${state.user.cls}`),
      h("ol.leader__list", list.slice(0, 5).map(([uid, s], i) => h(`li${uid === state.uid ? ".me" : ""}`, h("span.leader__n", ["🥇", "🥈", "🥉", "4", "5"][i]), h("b", s.name), h("span.note", rankOf(s.xp).title), h("span.mono", `${s.xp || 0} ⭐`)))),
      me >= 5 ? h("p", `Твоє місце: ${me + 1}. Кожне правильне завдання наближає тебе до п’ятірки лідерів!`) : null,
      h("p.note", "Рейтинг рахує досвід: 10 ⭐ за кожне нове розв’язане завдання й 50 ⭐ за кожен значок."),
      ...diamondTop(list)].filter(Boolean));
  }).catch(() => box.remove());
  return box;
}

// 💎 Діамантові учні класу: хто найбільше складніших рівнів пройшов на 10 з 10
function diamondTop(list) {
  const dl = list.filter(([, s]) => (s.diamonds || 0) > 0).sort((a, b) => b[1].diamonds - a[1].diamonds);
  if (!dl.length) return [];
  const me = dl.findIndex(([uid]) => uid === state.uid);
  return [h("h3.gemtitle", gem(20), " Діамантові учні"),
    h("ol.leader__list", dl.slice(0, 5).map(([uid, s], i) => h(`li${uid === state.uid ? ".me" : ""}`, h("span.leader__n", i + 1), h("b", s.name), h("span"), h("span.mono.gemstat", gem(15), s.diamonds)))),
    me >= 5 ? h("p", `Твоє місце серед діамантових: ${me + 1}.`) : null,
    h("p.note", "Діамант — складніший варіант рівня, пройдений на 10 з 10.")];
}

// ---------- Сторінка теми ----------
async function topicPage(id) {
  const t = topicById[id];
  if (!t?.ready || !topicOpen(id)) return go("#/");
  page(h("div.loading", "Завантаження теми…"));
  const T = await loadTopic(id);
  const pr = state.progress?.[id] || {};
  const v = topicPct(pr);
  const mistakesHere = Object.values(state.mistakes || {}).filter((m) => m.topic === id);

  const theory = h("section.theory", T.theory.map((b, i) => h("article.rule.card", { id: `rule-${b.id || i}` },
    h("div.rule__text", h("h3", b.title), h("div", { html: b.html })),
    b.figure && h("figure.rule__fig", { html: b.figure }))));

  const levels = h("div.levels", T.levels.map((L, i) => {
    const n = i + 1, st = pr.levels?.[n];
    // два варіанти: звичайний і складніший; у залік іде найкращий результат з обох.
    // Кожен варіант має свою лінію прогресу — навпроти своєї кнопки.
    const col = (v) => (v === TASKS_PER_LEVEL ? "var(--right)" : "var(--lime)");
    const info = (...more) => h("div.lvl__info", h("b", L.title), h("div.note", st ? `Найкраще: ${st.best}/${TASKS_PER_LEVEL} · спроб: ${st.attempts}` : "Ще не пройдено"), ...more);
    if (!L.hard) return h("div.lvl.card",
      h("div.lvl__n", n), info(bar(((st?.best || 0) / TASKS_PER_LEVEL) * 100, col(st?.best))),
      h("button.btn.btn--primary", { onclick: () => go(`#/play/${id}/${n}`) }, st ? "Ще раз" : "Почати"));
    const bn = st?.bn ?? (st && !st.bh ? st.best : null), bh = st?.bh ?? null;
    const row = (label, v, btn, hard) => h("div.lvl__row", h(`span.note${hard ? ".lvl__hardlbl" : ""}`, hard ? gem(15) : null, `${label}: ${v ?? "—"}/${TASKS_PER_LEVEL}`), bar(((v || 0) / TASKS_PER_LEVEL) * 100, col(v)), btn);
    return h("div.lvl.lvl--two.card",
      h("div.lvl__n", n), info(),
      h("div.lvl__rows",
        row("Звичайний", bn, h("button.btn.btn--primary", { onclick: () => go(`#/play/${id}/${n}`) }, "Звичайний")),
        row("Складніший", bh, h(`button.btn.lvl__hard${(bn || 0) >= TASKS_PER_LEVEL - 1 && (bh || 0) < TASKS_PER_LEVEL ? ".lvl__hard--hint" : ""}`, { onclick: () => go(`#/play/${id}/${n}/h`), title: "Готовий до складнішого? За 10 з 10 — діамант" }, gem(), "Складніший"), true)));
  }));

  page(
    h("a.back", { href: "#/" }, "← До тем"),
    h("section.topichead.card",
      h("div", h("div.note", `${sectionById[t.s].title}, уроки ${t.lessons}`), h("h1", t.title), T.intro && h("p.lead", T.intro), h("p.note", `За підручником: ${t.book || BOOK}`)),
      ring(v, 110, 12, v === 100 ? "var(--right)" : "var(--lime)")),
    ...monFor(id).map((m) => h("a.card.quick__item.quick__item--mon.topicmon", { href: m.href }, h("b", m.title), h("span.note", `Відкрив учитель. ${m.note}`))),
    h("h2.sec__title", "Теорія"),
    theory,
    h("h2.sec__title", "Рівні"),
    h("p.note", `У кожному рівні 10 завдань. Відсоток теми рахується з найкращих результатів усіх рівнів. Перший правильний розв’язок: +${ECONOMY.firstSolve} 🪙, 10 з 10: +${ECONOMY.levelPerfect} 🪙, тема на 100 %: +${ECONOMY.topicPerfect} 🪙.`),
    levels,
    mistakesHere.length ? h("section.card.recs", h("h3", "Що повторити"), recsFromTasks(T, mistakesHere.map((m) => m.id)), h("a.btn", { href: "#/review" }, "До роботи над помилками")) : null);
}

// Рекомендації: за правилами, у яких були помилки
function recsFromTasks(T, wrongIds) {
  const all = allTasks(T);
  const count = {};
  wrongIds.forEach((id) => { const tk = all.find((x) => x.id === id); if (tk?.rule) count[tk.rule] = (count[tk.rule] || 0) + 1; });
  const tags = Object.entries(count).sort((a, b) => b[1] - a[1]);
  if (!tags.length) return h("p", "Помилок немає — так тримати!");
  return h("ul.recs__list", tags.map(([tag, n]) => {
    const rule = T.rules[tag] || { title: tag, text: "" };
    return h("li", h("b", rule.title), h("span.badge", `помилок: ${n}`), h("div", { html: rule.text }),
      rule.block != null && h("a.note", { href: `#/topic/${T.id}`, onclick: () => setTimeout(() => document.getElementById(`rule-${rule.block}`)?.scrollIntoView({ behavior: "smooth" }), 300) }, "Перечитати в теорії"));
  }));
}

// ---------- Проходження рівня ----------
async function playLevel(id, n, hard = false) {
  const t = topicById[id];
  if (!t?.ready || !topicOpen(id)) return go("#/");
  const T = await loadTopic(id);
  const L = T.levels[n - 1];
  if (!L || (hard && !L.hard)) return go(`#/topic/${id}`);
  const pool = (hard ? L.hard : L.tasks).map((x) => ({ ...x, topic: id }));
  const slot = `${id}_${n}_${hard ? "h" : "n"}`;
  const old = await resumable(slot);
  const back = old && old.rec.order.map((tid) => pool.find((x) => x.id === tid));
  const go_on = back && back.every(Boolean); // продовжуємо, якщо завдання рівня не змінилися
  const tasks = go_on ? back : shuffle(pool);
  const live = { type: "level", topic: id, level: n, hard, planned: tasks.length, slot, order: tasks.map((x) => x.id), ...(go_on ? { key: old.key, attemptNo: old.rec.attemptNo } : {}) };
  runQuiz({
    title: shortTitle(t), subtitle: `Рівень ${n}: ${L.title}${hard ? ` · ${HARD_ICON} складніший` : ""}`, type: "level", rules: T.rules, theory: loadTopic,
    tasks, resume: go_on ? { answers: old.rec.answers, start: old.rec.start } : null,
    exit: () => go(`#/topic/${id}`),
    onAnswer: (answers, start) => liveAttempt(Object.assign(live, { answers, start })),
    onFinish: async (answers, start) => {
      mount(h("div.loading", "Зберігаю результат…"));
      let res;
      try { res = await saveSession(Object.assign(live, { answers, start })); } catch (e) { toast(errText(e), "warn", 6000); return go(`#/topic/${id}`); }
      // 💎 Після 9–10 зі 10 у звичайному варіанті пропонуємо складніший (якщо його ще не пройдено на 10 з 10)
      const bh = state.progress?.[id]?.levels?.[n]?.bh || 0;
      const tryHard = !hard && L.hard && res.correct >= TASKS_PER_LEVEL - 1 && bh < TASKS_PER_LEVEL ? `#/play/${id}/${n}/h` : null;
      resultPage(res, T, { again: `#/play/${id}/${n}${hard ? "/h" : ""}`, next: n < T.levels.length ? `#/play/${id}/${n + 1}` : null, back: `#/topic/${id}`, tryHard });
    },
  });
}

function resultPage(res, T, links) {
  const p = res.pct;
  const wrong = res.answers.filter((a) => !a.ok);
  const mood = p === 100 ? ["🏆", "Бездоганно!"] : p >= 80 ? ["🌟", "Дуже добре!"] : p >= 60 ? ["👍", "Непогано!"] : ["💪", "Є над чим попрацювати"];
  page(
    h("section.result.card",
      h("div.result__big", mood[0]), h("h1", mood[1]),
      h("div.result__score", ring(p, 130, 12, p >= 80 ? "var(--right)" : p >= 60 ? "var(--yellow)" : "var(--wrong)"), h("div", h("b.mono", `${res.correct} / ${res.total}`), h("div.note", "правильних відповідей"))),
      h("div.stats",
        stat("🪙", `+${res.coins}`, "монет"), stat("⭐", `+${res.xp}`, "досвіду"),
        stat("⏱️", `${Math.floor(res.durSec / 60)}:${String(res.durSec % 60).padStart(2, "0")}`, "час"),
        stat("🐢", `${num(res.avgSec)} с`, "на завдання")),
      res.streakBonus ? h("p.win", res.streak > 1 ? `🔥 ${res.streak} ${days(res.streak)} поспіль! Бонус +${res.streakBonus} 🪙` : `🔥 Перший день серії! Бонус +${res.streakBonus} 🪙. Приходь завтра — бонус зросте.`) : null,
      res.topicNowPerfect ? h("p.win", `💯 Тему опановано на 100 %! Бонус +${ECONOMY.topicPerfect} 🪙`) : null,
      res.newDiamond ? h("p.win.gemwin", gem(22), ` Новий діамант! +${ECONOMY.diamond} 🪙 · у тебе діамантів: ${res.diamonds}`) : null,
      res.leaves ? h("p.warnbox", `👀 Ти виходив(-ла) зі сторінки ${res.leaves} раз(и), разом ${res.awaySec} с. Учитель це бачить. Наступного разу не відволікайся 🙂`) : null,
      res.fast ? h("p.warnbox", `⚡ ${res.fast} відповідей були занадто швидкими. За них не нараховано монет і досвіду, а вчитель бачить позначку швидкості. Читай кожне завдання уважно!`) : null),
    links.tryHard ? h("section.card.tryhard",
      h("div.tryhard__gem", gem(44)),
      h("div.tryhard__txt", h("h2", "Готовий до складнішого?"), h("p", "У тебе чудовий результат. Спробуй складніший варіант цього рівня: за 10 з 10 отримаєш ", h("b", "діамант"), ` і +${ECONOMY.diamond} 🪙.`)),
      h("a.btn.lvl__hard.btn--big", { href: links.tryHard }, gem(), "Спробувати складніший")) : null,
    T && h("section.card.recs",
      h("h2", "🔎 Рекомендації"),
      wrong.length ? [h("p", "Зверни увагу на ці правила:"), recsFromTasks(T, wrong.map((a) => a.id)),
        h("p.note", "Завдання з помилками потраплять у «Роботу над помилками»: повтори їх завтра.")]
        : h("p", "Помилок немає! Спробуй наступний рівень або допоможи однокласнику 🙂"),
      res.hints ? h("p.note", `Ти купив(-ла) підказок: ${res.hints}. Наступного разу спершу перечитай теорію — це безкоштовно 😉`) : null),
    h("div.row.gap.center",
      links.back && h("a.btn", { href: links.back }, "До теми"),
      links.again && h("a.btn", { href: links.again }, "Пройти ще раз"),
      links.next && h("a.btn.btn--primary", { href: links.next }, "Наступний рівень →")));
}

// ---------- Робота над помилками ----------
// ☀️ Розминка дня: 5 завдань — помилки до повторення, слабші теми й одне з засвоєної теми
// 🎆 Новий рік: привітання на головній і разовий подарунок — 1000 🪙 кожному учневі
const NY_GIFT = 1000;
function nyCard() {
  setTimeout(nyGift, 300);
  return h("section.card.nycard",
    h("div.nycard__garland", Array.from({ length: 18 }, () => h("i"))),
    h("h2", `🎆 З Новим ${nyYear()} роком!`),
    h("p", "Новорічний квест «Зірка для ялинки» чекає в 3D-школі. Хуртовина Помилок погасила ялинку класу на площі з фонтаном і розкидала світом 6 подарунків. Знайди свій подарунок за кольоровим променем світла, розвій Хуртовину сніжками й допоможи класу запалити зірку!"),
    h("a.btn.btn--primary", { href: "#/school" }, "🎄 До квесту в 3D-школі"));
}
let nyBusy = false;
async function nyGift() {
  const key = `ny${nyYear()}`;
  if (nyBusy || !state.uid || state.user?.gifts?.[key]) return;
  nyBusy = true;
  try {
    // Спершу позначка «подарунок отримано» (лише один раз, навіть якщо відкрито кілька вкладок), потім монети
    const res = await runTransaction(r(`users/${state.uid}/gifts/${key}`), (v) => (v ? undefined : Date.now()));
    if (!res.committed) return;
    await runTransaction(r(`users/${state.uid}/coins`), (c) => (c || 0) + NY_GIFT);
    modal(h("div.center.nygift",
      h("div.result__big", "🎁"),
      h("h2", `З Новим ${nyYear()} роком, ${state.user.name}!`),
      h("p", "Ви чудово попрацювали цього півріччя: розгадали звуки й букви, приборкали наголоси й чергування. Хай новий рік буде щедрим на відкриття, дружбу й усмішки, а українська мова стане вашою суперсилою!"),
      h("p.nygift__sum", `+${NY_GIFT} 🪙`),
      h("p", "Це новорічний подарунок для тебе. Витрачай із радістю!"),
      h("p.note", "З найкращими побажаннями — твій учитель української мови 🎄")));
  } catch (e) { toast(errText(e), "warn"); }
  finally { nyBusy = false; }
}

function warmCard() {
  const w = state.user.warm || {}, done = w.last === today();
  const streak = w.last === today() || w.last === today(Date.now() - 864e5) ? w.streak || 0 : 0;
  return h(`section.card.warm${done ? ".warm--done" : ""}`,
    h("div.warm__sun", done ? "✅" : "☀️"),
    h("div.warm__txt",
      h("h2", done ? "Розминку на сьогодні зроблено!" : "Розминка дня"),
      h("p.note", done ? `Серія розминок: ${streak} ${streak === 1 ? "день" : streak >= 2 && streak <= 4 ? "дні" : "днів"}. Повертайся завтра 🙂`
        : `5 завдань на 5 хвилин: повторення помилок і тем, які ще підтягуємо. +${ECONOMY.warmup} 🪙${streak ? ` · серія: ${streak}` : ""}`)),
    done ? null : h("a.btn.btn--primary.btn--big", { href: "#/warmup" }, "Почати"));
}
async function warmup() {
  page(h("div.loading", "Готую розминку…"));
  const p = state.progress || {}, picked = [], used = new Set(), rules = {};
  const cache = {};
  const T = async (id) => (cache[id] ||= await loadTopic(id));
  const add = (tk, topic) => { const k = `${topic}~${tk.id}`; if (tk && !used.has(k)) { used.add(k); picked.push({ ...tk, topic }); return true; } return false; };
  const randomFrom = async (topic, onlyWeak) => {
    const t = await T(topic); Object.assign(rules, t.rules);
    const levels = t.levels.map((L, i) => ({ L, n: i + 1 })).filter(({ n }) => !onlyWeak || (p[topic]?.levels?.[n]?.best || 0) < TASKS_PER_LEVEL);
    const pool = shuffle((levels.length ? levels : t.levels.map((L) => ({ L }))).flatMap(({ L }) => L.tasks));
    for (const tk of pool) if (add(tk, topic)) return true;
    return false;
  };
  // 1) до 2 помилок, яким пора на повторення (або найближчих)
  const ms = Object.values(state.mistakes || {}).filter((m) => topicById[m.topic]?.ready).sort((a, b) => a.due - b.due);
  for (const m of ms) {
    if (picked.length >= 2) break;
    const tk = allTasks(await T(m.topic)).find((x) => x.id === m.id);
    if (tk) { Object.assign(rules, (await T(m.topic)).rules); add(tk, m.topic); }
  }
  const ready = TOPICS.filter((t) => t.ready && topicOpen(t.id));
  const weak = shuffle(ready.filter((t) => { const v = topicPct(p[t.id]); return v > 0 && v < 80; }));
  const strong = shuffle(ready.filter((t) => topicPct(p[t.id]) >= 80));
  // 2) слабші теми, 3) одна засвоєна — щоб не забувалось
  for (const t of weak) { if (picked.length >= 4) break; await randomFrom(t.id, true); }
  for (const t of strong) { if (await randomFrom(t.id, false)) break; }
  // 4) добираємо з розпочатих (або перших відкритих) тем
  const rest = shuffle(ready.filter((t) => topicPct(p[t.id]) > 0));
  for (const t of [...rest, ...ready]) { if (picked.length >= 5) break; await randomFrom(t.id, false); }
  const tasks = picked.slice(0, 5);
  if (!tasks.length) return page(h("a.back", { href: "#/" }, "← На головну"), h("section.card.center", h("h1", "Розминка поки недоступна"), h("p", "Учитель ще не відкрив жодної теми.")));
  const slot = `warm_${today()}`, old = await resumable(slot);
  // продовження: відновлюємо ті самі завдання за збереженим порядком
  let list = tasks, go_on = false;
  if (old) {
    const all = await Promise.all(old.rec.order.map(async (k) => { const [tp, id] = k.split("~"); const tk = topicById[tp]?.ready ? allTasks(await T(tp)).find((x) => x.id === id) : null; if (tk) Object.assign(rules, (await T(tp)).rules); return tk && { ...tk, topic: tp }; }));
    if (all.every(Boolean)) { list = all; go_on = true; }
  }
  const live = { type: "warmup", title: "Розминка дня", planned: list.length, slot, order: list.map((x) => `${x.topic}~${x.id}`), ...(go_on ? { key: old.key, attemptNo: old.rec.attemptNo } : {}) };
  runQuiz({
    title: "☀️ Розминка дня", subtitle: `${list.length} завдань`, type: "warmup", rules, tasks: list, theory: loadTopic,
    resume: go_on ? { answers: old.rec.answers, start: old.rec.start } : null,
    exit: () => go("#/"),
    onAnswer: (answers, start) => liveAttempt(Object.assign(live, { answers, start })),
    onFinish: async (answers, start) => {
      mount(h("div.loading", "Зберігаю…"));
      const res = await saveSession(Object.assign(live, { answers, start }));
      if (res.warm) toast(`☀️ Розминку зроблено! +${ECONOMY.warmup} 🪙 · серія: ${res.warm}`, "win", 5000);
      resultPage(res, null, { back: "#/" });
    },
  });
}

async function review() {
  const due = Object.values(state.mistakes || {}).filter((m) => m.due <= Date.now()).slice(0, 15);
  // Завдання, якого вже немає в темі (його переписали), просто прибираємо зі списку повторення
  const tasks = [];
  const rules = {};
  for (const m of due) {
    let tk = null;
    if (topicById[m.topic]?.ready) {
      const T = await loadTopic(m.topic);
      Object.assign(rules, T.rules);
      tk = allTasks(T).find((x) => x.id === m.id);
      for (const w of monWorks(m.topic)) { if (tk) break; tk = (await loadMon(w.id)).tasks.find((x) => x.id === m.id); }
    }
    if (tk) tasks.push({ ...tk, topic: m.topic });
    else await write(`mistakes/${state.uid}/${m.topic}~${m.id}`, null).catch(() => {});
  }
  if (!tasks.length) {
    const next = Object.values(state.mistakes || {}).sort((a, b) => a.due - b.due)[0];
    return page(h("a.back", { href: "#/" }, "← На головну"), h("section.card.center",
      h("div.result__big", "🎉"), h("h1", "Зараз нічого повторювати"),
      h("p", next ? `Наступне повторення: ${fmtDate(next.due)} о ${fmtTime(next.due)}.` : "У тебе немає помилок, які треба повторити."),
      h("p.note", "Як це працює: завдання з помилкою повертається через день. Якщо розв’язуєш правильно — ще раз через тиждень. Двічі правильно — завдання засвоєно!")));
  }
  runQuiz({
    title: "Робота над помилками", subtitle: `${tasks.length} завдань`, type: "review", rules, tasks: shuffle(tasks), theory: loadTopic,
    exit: () => go("#/"),
    onFinish: async (answers, start) => {
      mount(h("div.loading", "Зберігаю…"));
      const res = await saveSession({ type: "review", title: "Робота над помилками", start, answers });
      resultPage(res, null, { back: "#/" });
    },
  });
}

// ---------- Моніторингові роботи ----------
async function monitoring(sid) {
  const mon = state.settings?.monitoring?.[sid];
  if (sid.startsWith("r_")) return sectionWork(sid.slice(2));
  if (!mon?.open) return go("#/");
  if (sid.startsWith("t_")) return topicMonitoring(sid.slice(2));
  const isDiag = sid === "diag";
  const topics = TOPICS.filter((t) => t.ready && (isDiag || t.s === sid));
  if (!topics.length) return page(h("a.back", { href: "#/" }, "← На головну"), h("p.card", "У цьому розділі ще немає готових тем."));
  const per = isDiag ? 3 : Math.max(2, Math.ceil(25 / topics.length));
  const tasks = [], rules = {};
  for (const t of topics) {
    const T = await loadTopic(t.id);
    Object.assign(rules, T.rules);
    // беремо завдання з усіх рівнів рівномірно
    const pool = shuffle(T.levels.flatMap((L, li) => L.tasks.map((x) => ({ ...x, topic: t.id, li }))));
    tasks.push(...pool.slice(0, per));
  }
  const title = isDiag ? "Вхідна діагностика" : `Моніторингова робота: ${sectionById[sid].title}`;
  page(h("a.back", { href: "#/" }, "← На головну"), h("section.card.center",
    h("div.result__big", "📋"), h("h1", title),
    h("p", `${tasks.length} завдань із тем: ${topics.map(shortTitle).join(", ")}.`),
    h("p.note", "Підказки працюють, але коштують дорого. Результат побачить учитель. Пройти можна кілька разів — зберігаються всі спроби."),
    h("p.warnbox", "👀 Не виходь зі сторінки, доки пишеш роботу: учитель бачить, скільки разів і на скільки ти перемикався на інші вкладки чи застосунки."),
    h("button.btn.btn--primary.btn--big", { onclick: start }, "Почати")));
  if (state.user?.open?.[`mon_${sid}`]) start(); // незавершену роботу продовжуємо одразу
  async function start() {
    const slot = `mon_${sid}`, old = await resumable(slot);
    const back = old && old.rec.order.map((tid) => tasks.find((x) => x.id === tid));
    const go_on = back && back.every(Boolean);
    const list = go_on ? back : shuffle(tasks).slice(0, isDiag ? 30 : 25);
    const live = { type: "monitoring", monitoringId: sid, title, planned: list.length, slot, order: list.map((x) => x.id), ...(go_on ? { key: old.key, attemptNo: old.rec.attemptNo } : {}) };
    runQuiz({
      title, type: "monitoring", rules, tasks: list, resume: go_on ? { answers: old.rec.answers, start: old.rec.start } : null,
      exit: () => go("#/"),
      onAnswer: (answers, st) => liveAttempt(Object.assign(live, { answers, start: st })),
      onFinish: async (answers, st) => {
        mount(h("div.loading", "Зберігаю…"));
        const res = await saveSession(Object.assign(live, { answers, start: st }));
        resultPage(res, null, { back: "#/" });
      },
    });
  }
}

// Моніторингова робота однієї теми: окремі складні завдання, без підказок
async function topicMonitoring(wid) {
  const w = monWork(wid);
  const id = w?.topic, t = topicById[id];
  if (!t?.ready || !openWorks(id).some((x) => x.id === wid)) return go("#/");
  page(h("div.loading", "Завантаження…"));
  const [T, M] = await Promise.all([loadTopic(id), loadMon(wid)]);
  const tasks = M.tasks.map((x) => ({ ...x, topic: id }));
  const title = `Моніторингова робота: ${workTitle(w)}`;
  page(h("a.back", { href: `#/topic/${id}` }, "← До теми"), h("section.card.center",
    h("div.result__big", "📋"), h("h1", title),
    h("p", M.intro || `${tasks.length} завдань.`),
    h("p.note", "Підказок немає. Результат побачить учитель. Пройти можна кілька разів — зберігаються всі спроби."),
    h("p.warnbox", "👀 Не виходь зі сторінки, доки пишеш роботу: учитель бачить, скільки разів і на скільки ти перемикався на інші вкладки чи застосунки."),
    h("button.btn.btn--primary.btn--big", { onclick: start }, "Почати")));
  if (state.user?.open?.[`mon_t_${wid}`]) start(); // незавершену роботу продовжуємо одразу
  async function start() {
    const slot = `mon_t_${wid}`, old = await resumable(slot);
    const back = old && old.rec.order.map((tid) => tasks.find((x) => x.id === tid));
    const go_on = back && back.every(Boolean);
    const list = go_on ? back : shuffle(tasks);
    const live = { type: "monitoring", monitoringId: `t_${wid}`, topic: id, title, planned: list.length, slot, order: list.map((x) => x.id), ...(go_on ? { key: old.key, attemptNo: old.rec.attemptNo } : {}) };
    runQuiz({
      title, type: "monitoring", rules: T.rules, tasks: list, noHints: true, resume: go_on ? { answers: old.rec.answers, start: old.rec.start } : null,
      exit: () => go(`#/topic/${id}`),
      onAnswer: (answers, st) => liveAttempt(Object.assign(live, { answers, start: st })),
      onFinish: async (answers, st) => {
        mount(h("div.loading", "Зберігаю…"));
        const res = await saveSession(Object.assign(live, { answers, start: st }));
        resultPage(res, null, { back: `#/topic/${id}` });
      },
    });
  }
}

// Моніторингова робота з розділу: окремий файл, завдання з усіх тем, без підказок, лише для відкритих класів
async function sectionWork(wid) {
  const w = secWork(wid);
  if (!w || !openSecWorks(w.s).includes(w)) return go("#/");
  page(h("div.loading", "Завантаження…"));
  const M = await loadMon(wid);
  const rules = {};
  for (const tid of new Set(M.tasks.map((x) => x.topic))) Object.assign(rules, (await loadTopic(tid)).rules);
  const tasks = M.tasks, title = `Моніторингова робота: ${sectionById[w.s].title}`;
  page(h("a.back", { href: "#/" }, "← На головну"), h("section.card.center",
    h("div.result__big", "📋"), h("h1", title),
    h("p", M.intro || `${tasks.length} завдань.`),
    h("p.note", "Підказок немає. Результат побачить учитель. Пройти можна кілька разів — зберігаються всі спроби."),
    h("p.warnbox", "👀 Не виходь зі сторінки, доки пишеш роботу: учитель бачить, скільки разів і на скільки ти перемикався на інші вкладки чи застосунки."),
    h("button.btn.btn--primary.btn--big", { onclick: start }, "Почати")));
  if (state.user?.open?.[`mon_r_${wid}`]) start(); // незавершену роботу продовжуємо одразу
  async function start() {
    const slot = `mon_r_${wid}`, old = await resumable(slot);
    const back = old && old.rec.order.map((tid) => tasks.find((x) => x.id === tid));
    const go_on = back && back.every(Boolean);
    const list = go_on ? back : shuffle(tasks);
    const live = { type: "monitoring", monitoringId: `r_${wid}`, title, planned: list.length, slot, order: list.map((x) => x.id), ...(go_on ? { key: old.key, attemptNo: old.rec.attemptNo } : {}) };
    runQuiz({
      title, type: "monitoring", rules, tasks: list, noHints: true, resume: go_on ? { answers: old.rec.answers, start: old.rec.start } : null,
      exit: () => go("#/"),
      onAnswer: (answers, st) => liveAttempt(Object.assign(live, { answers, start: st })),
      onFinish: async (answers, st) => {
        mount(h("div.loading", "Зберігаю…"));
        const res = await saveSession(Object.assign(live, { answers, start: st }));
        resultPage(res, null, { back: "#/" });
      },
    });
  }
}

// ---------- Персонаж і магазин ----------
function shop() {
  const u = state.user;
  const HW = halloweenOn(state.settings), XM = christmasOn(state.settings);
  let cat = XM ? "xm" : HW ? "hw" : "top";
  let draft = fullAvatar(u.avatar);
  // Улюбленці: до трьох — pet (перший) + pets (решта)
  const MAXPETS = 3;
  const petsOf = (d) => [d.pet, ...(Array.isArray(d.pets) ? d.pets : [])].filter((id, i, a) => id && id !== "pet.none" && a.indexOf(id) === i);
  const setPets = (d, list) => { d.pet = list[0] || "pet.none"; d.pets = list.slice(1); };
  // Різдвяні речі видно, коли ввімкнено Різдво (або якщо річ уже твоя)
  const visible = (i) => !i.xm || XM || owns(i.id);
  const prev = h("div.shop__prev");
  const grid = h("div.shop__grid");
  const tabs = h("div.shop__tabs");
  const rkLevel = rankOf(u.xp).level;
  const info = h("p.note");
  const slots = h("div.slots");
  // Слоти образів: зберегти поточний образ і швидко перевдягнутися
  function drawSlots() {
    const P = state.user.presets || {};
    slots.replaceChildren(h("b.slots__t", "👗 Мої образи"), ...[0, 1, 2].map((i) => h("div.slot",
      h("button.btn.btn--small.slot__use", { disabled: !P[i], title: P[i] ? "Вдягти цей образ" : "Слот порожній", onclick: () => usePreset(i) }, P[i] ? `👕 ${i + 1}` : `○ ${i + 1}`),
      h("button.btn.btn--small", { title: "Записати сюди поточний образ", onclick: () => storePreset(i) }, "💾"))));
  }
  async function storePreset(i) {
    const [clean, dropped] = wearable(draft);
    await savePreset(i, clean);
    toast(dropped ? `Образ ${i + 1} збережено без некуплених речей` : `Образ ${i + 1} збережено ✨`, "win");
    drawSlots();
  }
  async function usePreset(i) {
    const P = state.user.presets || {};
    if (!P[i]) return;
    draft = fullAvatar(P[i]); view.set(draft);
    if (!(await save())) toast(`Вдягнено образ ${i + 1} ✨`, "win");
    draw();
  }
  // Зберігаємо лише куплені або безкоштовні речі; примірене без оплати повертаємо назад
  const wearable = (d, bought) => {
    const ok = (id) => { const it = itemById[id]; return !it || isFree(it) || id === bought || owns(id); };
    const saved = fullAvatar(state.user.avatar);
    const out = { ...d }; let dropped = 0;
    for (const c of Object.keys(out)) if (c !== "pets" && !ok(out[c])) { out[c] = ok(saved[c]) ? saved[c] : fullAvatar({})[c]; dropped++; }
    const pets = petsOf(d), okPets = pets.filter(ok);
    dropped += pets.length - okPets.length - (ok(d.pet) ? 0 : 1);
    setPets(out, okPets);
    return [out, dropped];
  };
  async function save(bought) {
    const [clean, dropped] = wearable(draft, bought);
    await saveAvatar(clean);
    if (dropped) { draft = clean; view.set(draft); toast("Збережено лише куплені речі. Приміряне без оплати знято 🙂", "info", 3500); }
    return dropped;
  }
  page(h("section.shop",
    h("div.shop__left.card", prev,
      h("div.shop__ctl",
        h("div.note.center.shop__hint", "Покрути персонажа пальцем або мишкою"),
        h("button.btn.btn--primary", { onclick: async () => { if (!(await save())) toast("Образ збережено ✨", "win"); draw(); } }, "Зберегти образ"),
        h("button.btn", { onclick: async () => { await save(); location.hash = "#/school"; } }, "🏫 У 3D-школу"),
        slots, info)),
    h("div.shop__right", tabs, grid)));
  const small = innerWidth < 820;
  const view = avatarPreview(prev, draft, { size: small ? 150 : Math.min(320, innerWidth - 64) });
  // на телефоні персонаж закріплений під шапкою — щоб бачити, що приміряєш
  document.documentElement.style.setProperty("--tbh", ($("#topbar")?.offsetHeight || 0) + "px");

  function draw() {
    const owned = state.user.owned || {};
    info.textContent = `Монет: ${state.user.coins || 0} 🪙. Речей: ${Object.keys(owned).length}. Деякі речі відкриваються лише з певним званням.`;
    const T = [XM && { id: "xm", icon: "🎄", title: "Різдво" }, { id: "hw", icon: "🎃", title: "Геловін" },
      ...CATEGORIES.filter((c) => c.id !== "ride" || XM || owns("ride.sleigh"))].filter(Boolean);
    tabs.replaceChildren(...T.map((c) => h(`button.chipbtn${c.id === cat ? ".on" : ""}`, { onclick: () => { cat = c.id; draw(); } }, c.icon, " ", c.title)));
    const pets = petsOf(draft);
    const note = cat === "sled" ? h("p.note.shop__tip", "🛷 На цих санчатах ти з’їжджатимеш із гірки в 3D-школі взимку.") : cat === "xm" || cat === "ride" ? h("p.note.shop__tip", "🛷 Вдягни шапку й костюм Санти, купи обох оленів (Комету й Рудольфа) та сани — і літай у 3D-школі на санях з оленями! 🦌🦌") : null;
    if (cat === "pet") info.textContent += ` Улюбленців можна взяти до ${MAXPETS}: натисни, щоб додати або прибрати.`;
    grid.replaceChildren(...[note, ...ITEMS.filter((i) => (cat === "hw" ? i.hw : cat === "xm" ? i.xm : i.cat === cat && visible(i))).map((it) => {
      const own = isFree(it) || owns(it.id);
      const locked = it.rank > rkLevel;
      const on = it.cat === "pet" ? (it.id === "pet.none" ? !pets.length : pets.includes(it.id)) : draft[it.cat] === it.id;
      const swatch = it.data.color && !["rainbow", "halloween", "snow"].includes(it.data.color) ? h("span.swatch", { style: { background: it.data.color } }) : null;
      return h(`button.item${on ? ".on" : ""}${own ? ".own" : ""}${locked ? ".locked" : ""}`, { onclick: () => pick(it, own, locked) },
        swatch, h("b", it.name),
        h("span.item__p", own ? (on ? "✓ одягнено" : "твоє") : it.tame ? "🐾 приручи в лісі" : locked ? `🔒 ${RANKS[it.rank - 1].title}` : `${it.price} 🪙`));
    })].filter(Boolean));
    drawSlots();
  }
  // Улюбленця додаємо до компанії (до трьох) або прибираємо; «Без улюбленця» — прибрати всіх
  function wear(it) {
    if (it.cat !== "pet") { draft[it.cat] = it.id; return true; }
    if (it.id === "pet.none") { setPets(draft, []); return true; }
    const list = petsOf(draft);
    if (list.includes(it.id)) { setPets(draft, list.filter((x) => x !== it.id)); return true; }
    if (list.length >= MAXPETS) { toast(`Можна взяти до ${MAXPETS} улюбленців. Спершу прибери когось 🙂`, "warn"); return false; }
    setPets(draft, [...list, it.id]); return true;
  }
  async function pick(it, own, locked) {
    if (!own) {
      if (it.tame) return toast("🐾 Цього звіра не купиш — його можна лише приручити в лісі 3D-школи. Знайди його й натисни E!", "info", 5000);
      if (locked) return toast(`Ця річ відкривається зі званням «${RANKS[it.rank - 1].title}»`, "warn");
      if (!(it.cat === "pet" && petsOf(draft).includes(it.id))) { if (!wear(it)) return; view.set(draft); } // примірка
      if ((state.user.coins || 0) < it.price) { draw(); return toast(`Примірка 👀 Потрібно ${it.price} 🪙, у тебе ${state.user.coins || 0}.`, "info", 3000); }
      const close = modal(h("div.center", h("h2", it.name), h("p", `Купити за ${it.price} 🪙?`),
        h("div.row.gap.center", h("button.btn.btn--primary", { onclick: async () => { close(); if (await buyItem(it)) { toast(`Куплено! −${it.price} 🪙`, "win"); await save(it.id); } draw(); } }, "Купити"),
          h("button.btn", { onclick: () => { close(); draw(); } }, "Лише приміряти"))));
      return;
    }
    if (wear(it)) view.set(draft);
    draw();
  }
  draw();
}

// ---------- Профіль і прогрес ----------
async function profile() {
  const u = state.user, p = state.progress || {};
  const rk = rankOf(u.xp);
  const o = overall(p);
  const attemptsBox = h("div.card", h("p.note", "Завантаження історії…"));
  const monBox = h("div");
  const pin1 = pinInput("Новий PIN"), pin2 = pinInput("Ще раз");
  const ready = TOPICS.filter((t) => t.ready);
  const groups = SECTIONS.map((sec) => ({ title: `${sec.n}. ${sec.title}`, items: ready.filter((t) => t.s === sec.id).map((t) => ({ label: shortTitle(t), v: topicPct(p[t.id]), href: `#/topic/${t.id}` })) }));
  const got = BADGES.filter((b) => u.badges?.[b.id]), notYet = BADGES.filter((b) => !u.badges?.[b.id]);
  const badge = (b, on) => h(`div.badgecard${on ? ".got" : ""}`, h("span.badgecard__i", b.icon), h("b", b.title), h("small", b.text));

  page(
    h("section.card.profhead",
      h("div.profhead__who", h("span.rankbig", rk.icon), h("div", h("h1", u.name), h("p.note", `Клас ${u.cls}, ${rk.title.toLowerCase()}`))),
      h("button.btn.btn--small", { onclick: () => { logout(); go("#/"); } }, "Вийти")),
    h("div.stats.stats--profile",
      stat("📈", o.avg + "%", "середній прогрес"), stat("💯", `${o.done}/${o.ready}`, "тем на 100 %"),
      stat("⭐", u.xp || 0, "досвіду"), stat("🪙", u.coins || 0, "монет"), stat("🔥", u.streak?.best || 0, "найдовша серія"), stat("🏅", `${got.length}/${BADGES.length}`, "значків"), h("div.stat", h("b.gemstat", gem(20), diamondsOf(state.progress)), h("small", "діамантів"))),
    h("section.card.rankcard",
      h("div.rankcard__top", h("b", `${rk.icon} ${rk.title}`), h("span.note", rk.next ? `до «${rk.next.title}»: ${rk.next.xp - (u.xp || 0)} ⭐` : "Найвище звання!")),
      bar(rk.toNext, "var(--violet)"),
      h("details", h("summary.note", "Усі звання"), h("div.ranks", RANKS.map((r, i) => h(`div.rankstep${i < rk.level ? ".got" : ""}${i === rk.level - 1 ? ".cur" : ""}`, h("span", r.icon), h("b", r.title), h("small", `${r.xp} ⭐`)))))),
    h("h2.sec__title", "Прогрес за темами"),
    groupedBars(groups),
    monBox,
    h("h2.sec__title", `Значки: ${got.length} з ${BADGES.length}`),
    got.length ? h("div.badges", got.map((b) => badge(b, true))) : h("p.note", "Ще немає значків — пройди перший рівень!"),
    notYet.length ? h("details.card", h("summary", `Ще не отримані (${notYet.length})`), h("div.badges", notYet.map((b) => badge(b, false)))) : null,
    h("h2.sec__title", "Історія спроб"),
    attemptsBox,
    h("h2.sec__title", "Змінити PIN"),
    h("div.card.row.gap", pin1, pin2, h("button.btn", { onclick: async () => {
      if (pin1.value.length !== 4 || pin1.value !== pin2.value) return toast("PIN-коди мають бути з 4 цифр і збігатися", "warn");
      try { await changePin(state.uid, pin1.value); toast("PIN змінено", "win"); } catch (e) { toast(errText(e) + " Вийди й увійди знову, потім зміни PIN.", "warn", 5000); }
    } }, "Зберегти")));

  const at = Object.values(await loadAttempts()).sort((a, b) => b.end - a.end);
  // Моніторингові: найкращий результат кожної роботи
  const mon = {};
  at.filter((a) => a.type === "monitoring").forEach((a) => { const m = (mon[a.monitoringId] ||= { title: a.topicTitle, best: 0, n: 0, last: a }); m.best = Math.max(m.best, a.pct); m.n++; });
  if (Object.keys(mon).length) monBox.replaceChildren(h("h2.sec__title", "Моніторингові роботи"),
    h("div.gbars__grid.card", Object.values(mon).map((m) => h("div.gtile", h("span.gtile__l", m.title.replace("Моніторингова робота: ", "")), h("b.gtile__v.mono", m.best + "%"), bar(m.best, m.best >= 80 ? "var(--right)" : m.best >= 60 ? "var(--yellow)" : "var(--wrong)"), h("small.gtile__s", `спроб: ${m.n}`)))));
  const what = (a) => a.type === "level" ? `${shortTitle(topicById[a.topic] || { title: a.topicTitle })}, рівень ${a.level}` : a.topicTitle;
  attemptsBox.replaceChildren(at.length ? h("div.hist", at.slice(0, 50).map((a) => h("div.hist__row",
    h("span.hist__pct.mono", { style: { background: a.pct >= 80 ? "#e3f1cf" : a.pct >= 60 ? "#fdf2c8" : "#fbe3df" } }, a.pct + "%"),
    h("div.hist__main", h("b", what(a)), h("span.note", `${fmtDate(a.end)} ${fmtTime(a.end)} · ${a.correct}/${a.total} · ${Math.max(1, Math.round(a.durSec / 60))} хв${a.flagged ? " · ⚡" : ""}${a.unfinished ? ` · ⚠️ перервано на ${a.answered ?? 0}-му завданні` : ""}`)),
    h("span.hist__coins.mono", `+${a.coins} 🪙`)))) : h("p.note", "Ще немає спроб."));
}

route();
