// Кабінет учителя: перегляд будь-якого завдання і живі питання учням.
import { ECONOMY } from "./config.js";
import { h, toast, fmtTime, fmtDate, confirmBox, num, modal } from "./ui.js";
import { r, push, update, remove, onValue, set, runTransaction } from "./fb.js";
import { makeBoard, theoryBlock, setStrokes, paint, packPts } from "./board.js";
import { renderTask, kindLabel, taskLabel, rightAnswer } from "./quiz.js";
import { topicById, sectionById, shortTitle, loadTopic as loadTopicFull, allTasks } from "../content/index.js";
import { monWorks, monWork, MON_SECTION, secWork } from "../content/monitoring/index.js";

// Виходи зі сторінки під час спроби
export const awayFmt = (sec) => (sec >= 60 ? `${Math.floor(sec / 60)} хв ${sec % 60} с` : `${sec || 0} с`);
// 📄 Робота учня: кожне завдання спроби — відповідь учня, правильна відповідь, час
async function findTaskFull(topic, id) {
  const T = await loadTopicFull(topic).catch(() => null);
  const t = T && allTasks(T).find((x) => x.id === id);
  if (t) return t;
  for (const w of [...monWorks(topic), ...MON_SECTION]) {
    const m = await import(`../content/monitoring/${w.id}.js`).catch(() => null);
    const x = m?.default.tasks.find((y) => y.id === id);
    if (x) return x;
  }
  return null;
}
export async function openWork(a) {
  const ans = a.answers || [];
  const tasks = await Promise.all(ans.map((x) => (x.topic ? findTaskFull(x.topic, x.id) : null)));
  const title = a.type === "level" ? `${shortTitle(topicById[a.topic] || { title: a.topicTitle })} · рівень ${a.level}${a.variant === "hard" ? " · 💎 складніший" : ""}` : short(a.topicTitle);
  modal(h("div.work",
    h("h2", `${a.name} · ${a.cls}`),
    h("p", h("b", title), h("span.note", ` · ${fmtDate(a.end)} ${fmtTime(a.end)}${a.attemptNo ? ` · спроба № ${a.attemptNo}` : ""}`)),
    h("p", h("b.mono", `${a.pct}%`), ` — правильно ${a.correct} з ${a.total}`, a.unfinished ? h("span.note", ` · ⚠️ перервано: відповів(-ла) на ${ans.length}`) : null,
      a.durSec ? h("span.note", ` · ${Math.floor(a.durSec / 60)} хв ${a.durSec % 60} с`) : null),
    ans.length ? h("div.tablewrap", h("table.tbl.work__tbl",
      h("thead", h("tr", ["№", "Завдання", "Відповідь учня", "", "Правильна відповідь", "Час"].map((x) => h("th", x)))),
      h("tbody", ans.map((x, k) => { const t = tasks[k]; return h(`tr${x.ok ? "" : ".work__bad"}`,
        h("td.mono.center", k + 1),
        h("td", t ? taskLabel(t) : x.q),
        h("td", x.given ?? h("span.note", "—")),
        h("td.center", h(`span.ddot${x.ok ? ".ok" : ".bad"}`, x.ok ? "✓" : "✗")),
        h("td", t ? rightAnswer(t) : h("span.note", "—")),
        h("td.mono", `${num(Math.round((x.sec || 0) * 10) / 10)} с`, x.fast ? " ⚡" : "", x.hint ? " 💡" : "", x.leaves ? ` 👀${x.leaves}` : "")); })))) : h("p.note", "Учень ще не відповів на жодне завдання."),
    h("p.note", "⚡ — відповів(-ла) дуже швидко · 💡 — підказка · 👀 — виходив(-ла) зі сторінки")), { wide: true });
}
export const awayDetail = (a) => (a.answers || []).map((x, k) => (x.leaves ? `№${k + 1}: ${x.leaves}× · ${awayFmt(x.away || 0)}${x.ok ? " · правильно" : " · помилка"}` : null)).filter(Boolean).join("\n");

// ---------- 📖 Перегляд завдань ----------
const pv = { topic: null, i: 0 };
const topicCache = {};
// Тема разом із моніторинговою роботою (як шостий «рівень» для перегляду)
const loadTopic = async (id) => (topicCache[id] ??= await (async () => {
  const T = (await import(`../content/topics/${id}.js`)).default;
  const extra = [];
  for (const w of monWorks(id)) extra.push({ title: `📋 Моніторингова${w.n > 1 ? ` · варіант ${w.n}` : ""}`, tasks: (await import(`../content/monitoring/${w.id}.js`)).default.tasks, mon: w.n });
  for (const w of MON_SECTION.filter((x) => x.s === topicById[id]?.s)) extra.push({ title: "📋 Робота з розділу", tasks: (await import(`../content/monitoring/${w.id}.js`)).default.tasks.filter((x) => x.topic === id), mon: 1, sec: true });
  return { ...T, levels: [...T.levels, ...extra] };
})());

// ---------- 🎬 Урок: пауза для учнів і показ завдання на їхніх екранах ----------
export const stage = { v: null, bar: null, onShow: null, board: null, onBoard: null };
export const setStage = (patch) => update(r("settings/stage"), { ...patch, at: Date.now() }).catch((e) => toast("Не вдалося: " + e.message, "warn"));
const clsText = (c) => (!c || c === "all" ? "усіх класів" : `класу ${c}`);

// Панель угорі кабінету: видно на всіх вкладках
export function stageBar(getCls) {
  const bar = h("div.stagebar.noprint");
  const draw = () => {
    const v = stage.v || {}, on = !!(v.lock || v.show);
    bar.classList.toggle("on", on);
    bar.replaceChildren(...[
      h("b.stagebar__t", on ? `🎬 Урок іде · для ${clsText(v.cls)}` : "🎬 Урок"),
      h(`button.btn.btn--small${v.lock ? ".btn--primary" : ""}`, { title: "Учні бачать «Учитель пояснює» і не можуть нічого натискати", onclick: () => setStage(v.lock ? { lock: false } : { lock: true, cls: v.show ? v.cls : getCls() }) }, v.lock ? "▶ Зняти паузу" : "⏸ Пауза для учнів"),
      v.show ? [
        h("span.stagebar__on", "📺 На екранах: ", h("b", v.show.label)),
        v.show.kind === "theory" ? null : h("button.btn.btn--small", { onclick: () => setStage({ reveal: !v.reveal }) }, v.reveal ? "🙈 Сховати відповідь" : "👁 Показати відповідь учням"),
        h("button.btn.btn--small", { onclick: () => setStage({ show: null, reveal: false }) }, "✕ Завершити показ"),
      ] : h("span.note", "Показати завдання: «📖 Завдання» → «📺 Показати учням». Теорію з позначками: «🖍️ Дошка»."),
      on ? null : h("span.note", `(діятиме для ${clsText(getCls())} — клас обирається праворуч угорі)`)].flat().filter(Boolean));
  };
  stage.bar = draw;
  draw();
  return bar;
}

export function previewView({ ready, getCls }) {
  const rt = ready();
  if (!pv.topic || !topicById[pv.topic]) pv.topic = rt[0]?.id;
  const grid = h("div.pv__grid"), card = h("div.pv__card.card");
  const sel = h("select.select", { onchange: (e) => { pv.topic = e.target.value; pv.i = 0; draw(); } }, rt.map((t, k) => h("option", { value: t.id, selected: t.id === pv.topic }, `${k + 1}. ${shortTitle(t)}`)));
  const ti = () => rt.findIndex((t) => t.id === pv.topic);
  // Перехід на іншу тему: на її перше (end=false) або останнє (end=true) завдання
  const goTopic = (k, end = false) => { pv.topic = rt[k].id; pv.i = end ? 1e9 : 0; sel.value = pv.topic; draw(); };
  const found = h("div.pv__found");
  const q = h("input.input", { type: "search", placeholder: "🔍 Пошук у всіх темах: слово з завдання або код (напр. m306)", oninput: () => search(q.value) });
  let sq = 0;
  async function search(text) {
    const s = text.trim().toLowerCase(), my = ++sq;
    if (s.length < 2) return found.replaceChildren();
    found.replaceChildren(h("p.note", "Шукаю…"));
    const res = [];
    for (const t of rt) {
      const T = await loadTopic(t.id);
      if (my !== sq) return;
      let n = 0;
      for (const L of T.levels) for (const x of L.tasks) {
        const txt = (x.id + " " + (x.q || "") + " " + JSON.stringify(x.items || x.options || x.pairs || x.text || "")).replace(/<[^>]+>/g, "").toLowerCase();
        if (x.id.toLowerCase() === s || txt.includes(s)) res.push({ topic: t.id, i: n, id: x.id, q: (x.q || "").replace(/<[^>]+>/g, "").slice(0, 90), mon: L.mon });
        n++;
      }
    }
    res.sort((a, b) => (b.id.toLowerCase() === s) - (a.id.toLowerCase() === s));
    found.replaceChildren(res.length ? h("div.pv__res", h("p.note", `Знайдено: ${res.length}${res.length > 40 ? " (показано 40)" : ""}`),
      res.slice(0, 40).map((x) => h("button.pv__hit", { onclick: () => { pv.topic = x.topic; pv.i = x.i; sel.value = x.topic; q.value = ""; found.replaceChildren(); draw(); card.scrollIntoView({ block: "start" }); } },
        h("b", shortTitle(topicById[x.topic])), h("span.note", ` · №${x.i + 1}${x.mon ? " · моніторингова" : ""} · ${x.id}`), h("div", x.q || "…")))) : h("p.note", "Нічого не знайдено."));
  }

  async function draw() {
    card.replaceChildren(h("p.note", "Завантаження…"));
    const T = await loadTopic(pv.topic);
    const tasks = T.levels.flatMap((L, li) => L.tasks.map((t) => ({ ...t, topic: T.id, lv: li + 1, lvTitle: L.title })));
    pv.i = Math.max(0, Math.min(pv.i, tasks.length - 1));
    grid.replaceChildren(...T.levels.map((L, li) => h("div.pv__row",
      h("span.pv__lv", L.sec ? "Робота з розділу" : L.mon ? (L.mon > 1 ? `Моніторингова · варіант ${L.mon}` : "Моніторингова") : `Рівень ${li + 1}`, h("small", L.mon ? `${L.tasks.length} завдань` : L.title)),
      h("div.pv__nums", L.tasks.map((_, k) => { const n = T.levels.slice(0, li).reduce((s, x) => s + x.tasks.length, 0) + k; return h(`button.pv__n${n === pv.i ? ".on" : ""}`, { onclick: () => { pv.i = n; draw(); } }, n + 1); })))));
    const t = tasks[pv.i];
    const L = T.levels[t.lv - 1];
    const label = `${shortTitle(topicById[T.id])} · ${L.mon ? `моніторингова${L.mon > 1 ? ` (варіант ${L.mon})` : ""}` : `рівень ${t.lv}`} · завдання ${pv.i + 1 - T.levels.slice(0, t.lv - 1).reduce((n, x) => n + x.tasks.length, 0)} з ${L.tasks.length}`;
    const shown = () => stage.v?.show?.kind !== "theory" && stage.v?.show?.id === t.id && stage.v?.show?.topic === T.id;
    const showIt = () => setStage({ show: { topic: T.id, id: t.id, label }, reveal: false, ...(stage.v?.lock || stage.v?.show ? {} : { cls: getCls() }) });
    // Якщо вчитель уже показує завдання учням, гортання тут одразу змінює їхній екран
    if (pv.follow && stage.v?.show && !shown()) showIt();
    const view = renderTask(t);
    const out = h("div");
    let done = false;
    const finish = (show) => {
      if (done) return; done = true;
      if (show && shown()) setStage({ reveal: true });
      const ok = show ? null : view.check();
      view.reveal(show ? false : ok);
      out.replaceChildren(h(`div.verdict.verdict--${show || ok ? "ok" : "bad"}`,
        h("div.verdict__top", h("b", show ? "Правильна відповідь" : ok ? "Правильно" : "Помилка")),
        h("div.explain", { html: t.explain }),
        T.rules?.[t.rule] && h("p.note", "Правило: ", h("b", T.rules[t.rule].title))));
    };
    view.setOnPick?.(() => setTimeout(() => finish(false), 150));
    const showBtn = h("button.btn.btn--primary");
    const paintShow = () => {
      showBtn.textContent = shown() ? "📺 Учні бачать це завдання" : "📺 Показати учням";
      showBtn.onclick = () => { pv.follow = true; showIt(); toast(`Завдання на екранах ${clsText(stage.v?.lock || stage.v?.show ? stage.v.cls : getCls())} 📺`, "win"); };
      if (!stage.v?.show) pv.follow = false;
    };
    stage.onShow = paintShow; paintShow();
    card.replaceChildren(
      h("div.pv__meta", h("span.note", `${shortTitle(topicById[T.id])} · ${T.levels[t.lv - 1].mon ? `моніторингова робота${T.levels[t.lv - 1].mon > 1 ? `, варіант ${T.levels[t.lv - 1].mon}` : ""}` : `рівень ${t.lv} «${t.lvTitle}»`} · завдання ${pv.i + 1} з ${tasks.length} · ${t.id}`)),
      h("div.task__kind", kindLabel(t)), t.q && h("h2.task__q", { html: t.q }), view.el,
      h("div.task__actions",
        view.autoSubmit ? null : h("button.btn.btn--primary", { onclick: () => (view.ready() ? finish(false) : toast("Спершу дай відповідь або натисни «Показати відповідь»", "info")) }, "Перевірити"),
        h("button.btn", { onclick: () => finish(true) }, shown() ? "👁 Показати відповідь (і учням)" : "👁 Показати відповідь"),
        showBtn,
        h("button.btn", { title: "Для проєктора чи інтерактивної дошки", onclick: () => (document.fullscreenElement ? document.exitFullscreen() : card.requestFullscreen?.().catch(() => toast("Браузер не дозволив повний екран", "info"))) }, "🖥️ На весь екран")),
      out,
      h("div.row.gap.pv__nav",
        pv.i > 0 ? h("button.btn", { onclick: () => { pv.i--; draw(); } }, "← Попереднє")
          : h("button.btn", { disabled: ti() === 0, onclick: () => goTopic(ti() - 1, true) }, "← Попередня тема"),
        pv.i < tasks.length - 1 ? h("button.btn", { onclick: () => { pv.i++; draw(); } }, "Наступне →")
          : h("button.btn", { disabled: ti() === rt.length - 1, onclick: () => goTopic(ti() + 1) }, "Наступна тема →")));
  }
  draw();
  return [h("div.filters.card.pv__top",
      h("div.row.gap", h("button.btn.btn--small", { title: "Попередня тема", onclick: () => ti() > 0 && goTopic(ti() - 1) }, "◀"), sel, h("button.btn.btn--small", { title: "Наступна тема", onclick: () => ti() < rt.length - 1 && goTopic(ti() + 1) }, "▶")),
      q, found, h("span.note", "Обери тему або знайди завдання пошуком, далі натисни номер. Тут нічого не зараховується. «📺 Показати учням» — завдання з’явиться на екранах учнів; гортай далі — вони бачитимуть наступне.")),
    h("section.card", grid), card];
}

// ---------- 🎤 Живі питання ----------
const live = { data: {}, online: {}, started: false, refresh: null, sel: new Set(), topic: null };
const oralCache = {};
const loadOral = async (id) => { try { return (oralCache[id] ??= (await import(`../content/oral/${id}.js`)).default); } catch { return null; } };

export function startTeacherLive() {
  if (live.started) return;
  live.started = true;
  onValue(r("live"), (s) => { live.data = s.val() || {}; live.refresh?.(); });
  onValue(r("online"), (s) => { live.online = s.val() || {}; live.refresh?.(); });
  onValue(r("settings/stage"), (s) => { stage.v = s.val(); stage.bar?.(); stage.onShow?.(); });
  onValue(r("settings/board"), (s) => { stage.board = s.val(); stage.onBoard?.(); });
}

const PAGES = { "головна": "на головній", topic: "читає тему", level: "виконує завдання", review: "робота над помилками", monitoring: "моніторингова", shop: "у магазині", school: "у 3D-школі", profile: "у профілі", results: "дивиться результати" };
const isOnline = (uid) => live.online[uid] && Date.now() - (live.online[uid].at || 0) < 6 * 3600e3;

export function liveView({ students, ready }) {
  const st = students();
  const rt = ready();
  if (!live.topic) live.topic = rt[0]?.id;
  const who = h("div.lv__who"), lib = h("div.lv__lib"), feed = h("div.lv__feed");
  const custom = h("textarea.input", { rows: 2, maxlength: 300, placeholder: "Своє питання, напр.: Поясни, чому в слові «м’ята» пишемо апостроф." });

  async function send(q, topic = null, k = null) {
    if (!live.sel.size) return toast("Спершу обери учня (або кількох) зліва", "warn");
    const at = Date.now();
    await Promise.all([...live.sel].map((uid) => push(r(`live/${uid}`), { q, topic, k, at })));
    toast(`Надіслано: ${live.sel.size} учн.`, "win");
  }

  function drawWho() {
    const on = st.filter(([id]) => isOnline(id));
    who.replaceChildren(
      h("div.row.gap", h("b", `Онлайн: ${on.length} з ${st.length}`),
        h("button.btn.btn--small", { onclick: () => { on.forEach(([id]) => live.sel.add(id)); drawWho(); } }, "Обрати всіх онлайн"),
        h("button.btn.btn--small", { onclick: () => { live.sel.clear(); drawWho(); } }, "Зняти вибір")),
      ...st.map(([id, u]) => {
        const o = live.online[id];
        return h(`label.lv__st${live.sel.has(id) ? ".on" : ""}`,
          h("input", { type: "checkbox", checked: live.sel.has(id), onchange: (e) => { e.target.checked ? live.sel.add(id) : live.sel.delete(id); drawWho(); } }),
          h(`span.lv__dot${isOnline(id) ? ".on" : ""}`), h("b", u.name), h("span.note", ` ${u.cls}`),
          h("span.note.lv__page", isOnline(id) ? (PAGES[o.page] || o.page) + (o.away ? " · 🙈 не на сторінці" : "") : "не в мережі"));
      }));
  }

  async function drawLib() {
    const sel = h("select.select", { onchange: (e) => { live.topic = e.target.value; drawLib(); } }, rt.map((t) => h("option", { value: t.id, selected: t.id === live.topic }, shortTitle(t))));
    lib.replaceChildren(sel, h("p.note", "Завантаження…"));
    const qs = await loadOral(live.topic);
    lib.replaceChildren(sel, ...(qs ? qs.map((x, k) => h("div.lv__q",
      h("div", h("b", x.q), h("details", h("summary.note", "Ключ відповіді"), h("p.note", { html: x.a }))),
      h("button.btn.btn--primary.btn--small", { onclick: () => send(x.q, live.topic, k) }, "Надіслати"))) : [h("p.note", "Для цієї теми бібліотеки ще немає — напиши своє питання нижче.")]),
      h("div.lv__custom", custom, h("button.btn.btn--primary", { onclick: async () => { const q = custom.value.trim(); if (q.length < 5) return toast("Напиши питання", "info"); await send(q); custom.value = ""; } }, "Надіслати своє питання")));
  }

  async function drawFeed() {
    const names = Object.fromEntries(st);
    const items = [];
    for (const [uid, qs] of Object.entries(live.data)) if (names[uid]) for (const [id, x] of Object.entries(qs)) items.push({ uid, id, ...x });
    items.sort((a, b) => b.at - a.at);
    const keyOf = (x) => (x.topic && x.k != null ? oralCache[x.topic]?.[x.k]?.a : null);
    await Promise.all([...new Set(items.map((x) => x.topic).filter(Boolean))].map(loadOral));
    feed.replaceChildren(items.length ? h("div.tablewrap", h("table.tbl",
      h("thead", h("tr", ["Час", "Учень", "Питання", "Відповідь", "Оцінка", ""].map((c) => h("th", c)))),
      h("tbody", items.slice(0, 80).map((x) => h("tr",
        h("td.note", `${fmtDate(x.at)} ${fmtTime(x.at)}`), h("td", h("b", names[x.uid].name)),
        h("td", x.q, keyOf(x) && h("details", h("summary.note", "Ключ"), h("p.note", keyOf(x)))),
        h("td", !x.ans ? h("span.note", "⏳ чекаємо…") : x.ans.oral ? h("b", "🗣️ відповідатиме усно") : h("span.lv__ans", "✍️ ", x.ans.text)),
        h("td.lv__mark", x.ans ? [
          h(`button.btn.btn--small${x.mark === 1 ? ".btn--primary" : ""}`, { onclick: () => update(r(`live/${x.uid}/${x.id}`), { mark: 1 }) }, "✓"),
          h(`button.btn.btn--small${x.mark === 0 ? ".lv__bad" : ""}`, { onclick: () => update(r(`live/${x.uid}/${x.id}`), { mark: 0 }) }, "✗")] : null),
        h("td", h("button.btn.btn--small", { title: "Прибрати", onclick: async () => { if (await confirmBox("Прибрати це питання? Якщо учень ще не відповів, вікно в нього зникне.", "Прибрати")) remove(r(`live/${x.uid}/${x.id}`)); } }, "🗑")))))))
      : h("p.note", "Ще не надіслано жодного питання."));
  }

  live.refresh = () => { if (who.isConnected) { drawWho(); drawFeed(); } };
  drawWho(); drawLib(); drawFeed();
  return [
    h("div.lv",
      h("section.card", h("h2", "1. Кому"), h("p.note", "🟢 — учень зараз на сайті. Питання з’явиться на його екрані поверх будь-якої сторінки."), who),
      h("section.card", h("h2", "2. Питання за теорією"), lib)),
    h("section.card", h("h2", "3. Відповіді учнів"), h("p.note", "Оновлюється сама. ✓ — зараховано, ✗ — подумати ще; учень одразу бачить оцінку."), feed),
  ];
}

// ---------- 📋 Статистика моніторингових робіт ----------
let monSel = null;
const heatC = (v) => (v == null ? "" : `hsl(${Math.round(v * 1.1)}, 70%, ${88 - v * 0.25}%)`);
const short = (t = "") => t.replace(/^Моніторингова робота:\s*/, "");

// 🛠 Завдання, у яких була хибна правильна відповідь: учнів, що відповіли правильно, але отримали «помилку», перераховуємо
const FIXES = [
  { mid: "r_fonetyka", id: "mf29", right: ["1"], what: "«Скільки м’яких приголосних у слові «зелень»?» — правильно 1 (лише [н΄])" },
  { mid: "r_fonetyka", id: "mf17", right: ["коня", "немає коня", "нема коня"], what: "«Утвори форму: кінь — немає …» — зараховуємо «коня», «немає коня» і «нема коня»" },
];
// так само, як звіряє відповіді quiz.js
const normAns = (s) => String(s ?? "").toLowerCase().replace(/[ʼ'`´‘]/g, "’").replace(/[«»"„“”]/g, "").replace(/\s+/g, " ").replace(/[.!?]$/, "").trim();
function pendingFixes(at) {
  const out = [];
  for (const f of FIXES) for (const a of at) {
    if (a.monitoringId !== f.mid) continue;
    const i = (a.answers || []).findIndex((x) => x.id === f.id && !x.ok && f.right.includes(normAns(x.given)));
    if (i >= 0) out.push({ a, i, f });
  }
  return out;
}
async function applyFixes(list, redraw) {
  const upd = {}, gain = {};
  for (const { a, i } of list) {
    const x = a.answers[i], coins = x.fast ? 0 : ECONOMY.firstSolve, base = `attempts/${a.uid}/${a.id}`;
    const correct = (a.correct || 0) + 1, pct = a.total ? Math.round((correct / a.total) * 100) : 0;
    upd[`${base}/answers/${i}/ok`] = true; upd[`${base}/answers/${i}/coins`] = coins;
    upd[`${base}/correct`] = correct; upd[`${base}/pct`] = pct;
    if (!a.unfinished) { // незавершеній спробі монети нарахуються, коли учень її допише
      const xp = 10 + (correct === a.total ? 100 : 0);
      a.coins = (a.coins || 0) + coins; a.xp = (a.xp || 0) + xp; // у тій самій спробі може бути кілька виправлень
      upd[`${base}/coins`] = a.coins; upd[`${base}/xp`] = a.xp;
      const g = (gain[a.uid] ||= { coins: 0, xp: 0 }); g.coins += coins; g.xp += xp;
    }
    Object.assign(x, { ok: true, coins }); Object.assign(a, { correct, pct });
  }
  try { await update(r("/"), upd); }
  catch { return toast("Не вдалося записати: опублікуй нові правила бази (database.rules.json) у консолі Firebase і спробуй ще раз.", "warn", 9000); }
  for (const [uid, g] of Object.entries(gain)) {
    if (g.coins) await runTransaction(r(`users/${uid}/coins`), (c) => (c || 0) + g.coins);
    const xp = await runTransaction(r(`users/${uid}/xp`), (v) => (v || 0) + g.xp);
    await set(r(`public/${uid}/xp`), xp.snapshot.val());
  }
  toast(`✓ Зараховано відповідей: ${list.length}.${Object.keys(gain).length ? ` Монети додано: ${[...new Set(list.filter((x) => !x.a.unfinished).map((x) => x.a.name))].join(", ")}.` : ""}`, "win", 8000);
  redraw();
}

export function monitoringView({ students, data, openStudent, redraw }) {
  const st = students();
  const ids = new Set(st.map(([id]) => id));
  const at = data.attempts.filter((a) => a.type === "monitoring" && ids.has(a.uid));
  const works = {};
  for (const a of at) {
    const w = (works[a.monitoringId] ||= { id: a.monitoringId, title: short(a.topicTitle), list: [], by: {} });
    w.list.push(a);
    const s = (w.by[a.uid] ||= { best: 0, n: 0, last: null, sec: 0, fast: 0, leaves: 0, awaySec: 0, all: [] });
    s.all.push(a);
    s.best = Math.max(s.best, a.pct); s.n++; s.sec += a.avgSec || 0; s.fast += a.flagged ? 1 : 0; s.leaves += a.leaves || 0; s.awaySec += a.awaySec || 0;
    if (!s.last || a.end > s.last.end) s.last = a;
  }
  // відкриті, але ще не написані
  for (const [mid, m] of Object.entries(data.settings.monitoring || {})) {
    if (!m?.open || works[mid]) continue;
    const mw = mid.startsWith("t_") ? monWork(mid.slice(2)) : null;
    const t = mw ? topicById[mw.topic] : null;
    const sw = mid.startsWith("r_") ? secWork(mid.slice(2)) : null;
    works[mid] = { id: mid, title: t ? shortTitle(t) + (mw.n > 1 ? ` · варіант ${mw.n}` : "") : sw ? `Розділ: ${sectionById[sw.s].title}` : mid === "diag" ? "Вхідна діагностика" : mid, list: [], by: {} };
  }
  const W = Object.values(works).map((w) => {
    const bests = Object.values(w.by).map((s) => s.best);
    return { ...w, open: !!data.settings.monitoring?.[w.id]?.open, done: bests.length, avg: bests.length ? Math.round(bests.reduce((x, y) => x + y, 0) / bests.length) : null, lastAt: Math.max(0, ...w.list.map((a) => a.end)) };
  }).sort((a, b) => b.lastAt - a.lastAt || a.title.localeCompare(b.title, "uk"));
  if (!W.length) return h("section.card", h("h2", "📋 Моніторингові роботи"), h("p.note", "Ще немає відкритих або написаних робіт. Відкрий роботу в «⚙️ Налаштування» → «Моніторингові роботи»."));
  if (!monSel || !works[monSel]) monSel = W[0].id;
  const w = W.find((x) => x.id === monSel);

  // найважчі завдання вибраної роботи
  const agg = {};
  w.list.forEach((a) => (a.answers || []).forEach((x) => { const g = (agg[x.id] ||= { q: x.q, n: 0, ok: 0, sec: 0 }); g.n++; g.ok += x.ok ? 1 : 0; g.sec += Math.min(x.sec || 0, 180); }));
  const hard = Object.values(agg).sort((a, b) => a.ok / a.n - b.ok / b.n || b.n - a.n).slice(0, 10);
  const rows = st.map(([uid, u]) => ({ uid, u, s: w.by[uid] })).sort((a, b) => (b.s?.best ?? -1) - (a.s?.best ?? -1) || a.u.name.localeCompare(b.u.name, "uk"));
  const kpi = (ic, v, l) => h("div.kpi.card", h("span", ic), h("b", v), h("small", l));
  const pctCell = (v) => h("td.mono.center", { style: { background: heatC(v) } }, v == null ? "—" : v + "%");

  const fixes = pendingFixes(data.attempts.filter((a) => a.type === "monitoring")); // усі класи, не лише вибраний
  return [
    fixes.length ? h("section.card.warnbox", h("h2", "🛠 Виправлене завдання — треба перерахувати"),
      [...new Set(fixes.map((x) => x.f.what))].map((t) => h("p", t)),
      h("p.note", `Учні, які відповіли правильно, але отримали «помилку»: ${[...new Set(fixes.map((x) => x.a.name))].join(", ")} (відповідей: ${fixes.length}). Кожному додамо бал у результат роботи і ${ECONOMY.firstSolve} 🪙 за відповідь.`),
      h("button.btn.btn--primary", { onclick: (e) => { e.target.disabled = true; applyFixes(fixes, redraw); } }, "Перерахувати й додати бали")) : null,
    h("section.card", h("h2", "📋 Усі моніторингові роботи"),
      h("p.note", "Натисни на роботу, щоб побачити результати кожного учня й найважчі завдання. Відсоток — середнє з найкращих спроб учнів."),
      h("div.tablewrap", h("table.tbl.mon",
        h("thead", h("tr", ["Робота", "Статус", "Написали", "Середній %", "Спроб", "Остання спроба"].map((x) => h("th", x)))),
        h("tbody", W.map((x) => h(`tr.mon__row${x.id === monSel ? ".on" : ""}`, { onclick: () => { monSel = x.id; redraw(); } },
          h("td", h("b", x.title)), h("td", x.open ? h("span.tag.tag--on", "відкрита") : h("span.tag", "закрита")),
          h("td.mono.center", `${x.done}/${st.length}`), pctCell(x.avg), h("td.mono.center", x.list.length),
          h("td.note", x.lastAt ? `${fmtDate(x.lastAt)} ${fmtTime(x.lastAt)}` : "—"))))))),
    W.length > 1 ? h("section.card", h("h2", "Учень × робота (найкращий %)"),
      h("div.tablewrap", h("table.tbl.heat",
        h("thead", h("tr", h("th", "Учень"), W.map((x) => h("th.rot", h("span", x.title))))),
        h("tbody", st.map(([uid, u]) => h("tr", h("td", h("a", { href: "#/teacher", onclick: (e) => { e.preventDefault(); openStudent(uid); } }, u.name), h("span.note", ` ${u.cls}`)), W.map((x) => pctCell(x.by[uid]?.best)))))))) : null,
    h("h2.sec__title", `📋 ${w.title}`),
    h("div.kpis",
      kpi("👩‍🎓", `${w.done}/${st.length}`, "написали"), kpi("📈", w.avg == null ? "—" : w.avg + "%", "середній найкращий"),
      kpi("🏆", w.done ? Math.max(...Object.values(w.by).map((s) => s.best)) + "%" : "—", "найкращий"),
      kpi("🗂️", w.list.length, "спроб"), kpi("⚡", w.list.filter((a) => a.flagged).length, "спроб із ⚡"), kpi("👀", w.list.filter((a) => a.leaves).length, "спроб із виходами")),
    h("section.card", h("h2", "Результати учнів"),
      h("div.tablewrap", h("table.tbl",
        h("thead", h("tr", ["Учень", "Клас", "Найкращий", "Останній", "Кожна спроба", "Спроб", "Сер. на завдання", "⚡", "👀 Виходи", "Остання спроба"].map((x) => h("th", x)))),
        h("tbody", rows.map(({ uid, u, s }) => h(`tr${s ? "" : ".mon__none"}`,
          h("td", h("a", { href: "#/teacher", onclick: (e) => { e.preventDefault(); openStudent(uid); } }, u.name)), h("td", u.cls),
          s ? pctCell(s.best) : h("td.note", "не писав(-ла)"), s ? pctCell(s.last.pct) : h("td"),
          h("td", s ? h("div.tries", [...s.all].sort((x, y) => x.start - y.start).map((a, k) => h("button.try", {
            style: { background: heatC(a.pct) }, onclick: () => openWork(a),
            title: `Натисни, щоб переглянути роботу\nСпроба ${k + 1} · ${fmtDate(a.end)} ${fmtTime(a.end)}\n${a.correct} з ${a.total} правильно${a.unfinished ? ` · ⚠️ перервано (відповів(-ла) на ${a.answered ?? a.answers?.length ?? 0})` : ""}${a.flagged ? " · ⚡" : ""}`,
          }, `${a.pct}%${a.unfinished ? "⚠️" : ""}`))) : ""),
          h("td.mono.center", s?.n || ""), h("td.mono", s ? `${num(Math.round((s.sec / s.n) * 10) / 10)} с` : ""), h("td.center", s?.fast || ""),
          h("td.center", { title: s?.last ? awayDetail(s.last) : "" }, s?.leaves ? `${s.leaves} · ${awayFmt(s.awaySec)}` : ""),
          h("td.note", s ? `${fmtDate(s.last.end)} ${fmtTime(s.last.end)}` : ""))))))),
    h("section.card", h("h2", "🧩 Найважчі завдання"),
      hard.length ? h("div.hist", hard.map((g) => { const v = Math.round((g.ok / g.n) * 100); return h("div.hist__row",
        h("span.hist__pct.mono", { style: { background: heatC(v) } }, v + "%"),
        h("div.hist__main", h("b", g.q), h("span.note", `правильно ${g.ok} з ${g.n} · сер. час ${num(Math.round((g.sec / g.n) * 10) / 10)} с`)), h("span")); }))
        : h("p.note", "Цю роботу ще ніхто не писав.")),
  ];
}

// ---------- 🖍️ Дошка: теорія з позначками вчителя, видно на екранах учнів ----------
const bd = { topic: null, i: 0, tool: "pen", color: "#e2445c", follow: false };
const TOOLS = [["pen", "✏️ Ручка"], ["mark", "🖍️ Маркер"], ["line", "➖ Підкреслити"], ["oval", "⭕ Обвести"]];
const COLORS = ["#e2445c", "#1f6fd1", "#2f9e44", "#8a4fd6", "#1e1b26"];
const theoryCache = {};
const loadTheory = (id) => (theoryCache[id] ??= import(`../content/topics/${id}.js`).then((m) => m.default));

export function boardView({ ready, getCls }) {
  const rt = ready();
  if (!bd.topic || !topicById[bd.topic]) bd.topic = rt[0]?.id;
  const holder = h("div.bd__holder"), blocks = h("div.bd__blocks"), tools = h("div.bd__tools"), showBox = h("div.row.gap");
  let B = null, T = null, cur = null, lastSend = 0, mine = [];
  const key = () => `${bd.topic}~${bd.i}`;
  const showing = () => stage.v?.show?.kind === "theory" && stage.v.show.topic === bd.topic && stage.v.show.i === bd.i;
  const label = () => `${shortTitle(topicById[bd.topic])} · теорія: ${T?.theory[bd.i]?.title || ""}`.replace(/<[^>]+>/g, "");
  const showIt = () => setStage({ show: { kind: "theory", topic: bd.topic, i: bd.i, label: label() }, reveal: false, ...(stage.v?.lock || stage.v?.show ? {} : { cls: getCls() }) });
  const ink = () => (stage.board?.key === key() ? stage.board.strokes : {});

  const sel = h("select.select", { onchange: (e) => { bd.topic = e.target.value; bd.i = 0; draw(); } }, rt.map((t, k) => h("option", { value: t.id, selected: t.id === bd.topic }, `${k + 1}. ${shortTitle(t)}`)));

  function drawTools() {
    tools.replaceChildren(
      ...TOOLS.map(([id, l]) => h(`button.btn.btn--small${bd.tool === id ? ".btn--primary" : ""}`, { onclick: () => { bd.tool = id; drawTools(); } }, l)),
      h("span.bd__sep"),
      ...COLORS.map((c) => h(`button.bd__color${bd.color === c ? ".on" : ""}`, { style: { background: c }, title: "Колір", onclick: () => { bd.color = c; drawTools(); } })),
      h("span.bd__sep"),
      h("button.btn.btn--small", { title: "Прибрати останню позначку", onclick: () => { const k = mine.pop(); if (k) remove(r(`settings/board/strokes/${k}`)); } }, "↶ Скасувати"),
      h("button.btn.btn--small", { onclick: () => set(r("settings/board"), { key: key() }) }, "🧹 Стерти все"));
  }
  function drawShow() {
    showBox.replaceChildren(
      showing() ? h("button.btn.btn--primary", { onclick: () => { bd.follow = false; setStage({ show: null }); } }, "📺 Учні бачать цей блок · ✕ прибрати")
        : h("button.btn.btn--primary", { onclick: () => { bd.follow = true; showIt(); toast("Теорія на екранах учнів 📺", "win"); } }, "📺 Показати учням"),
      h("button.btn", { onclick: () => (document.fullscreenElement ? document.exitFullscreen() : holder.requestFullscreen?.().catch(() => {})) }, "🖥️ На весь екран"));
  }

  const pos = (e) => { const rc = B.canvas.getBoundingClientRect(); return [(e.clientX - rc.left) / B.scale, (e.clientY - rc.top) / B.scale]; };
  const send = () => { if (!cur) return; lastSend = Date.now(); set(r(`settings/board/strokes/${cur.id}`), { t: cur.t, c: cur.c, w: cur.w, at: cur.at, p: packPts(cur.pts) }).catch(() => {}); };
  async function down(e) {
    e.preventDefault(); B.canvas.setPointerCapture(e.pointerId);
    if (stage.board?.key !== key()) { await set(r("settings/board"), { key: key() }); mine = []; }
    const mark = bd.tool === "mark";
    cur = { id: push(r("settings/board/strokes")).key, t: bd.tool, c: mark ? "#f7c915" : bd.color, w: mark ? 20 : 4, at: Date.now(), pts: [pos(e)] };
  }
  function move(e) {
    if (!cur) return;
    const p = pos(e);
    if (cur.t === "line" || cur.t === "oval") cur.pts = [cur.pts[0], p];
    else { const q = cur.pts[cur.pts.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 2) return; cur.pts.push(p); }
    B.draft = { ...cur, p: cur.pts }; paint(B);
    if (Date.now() - lastSend > 150) send();
  }
  function up() { if (!cur) return; send(); mine.push(cur.id); cur = null; B.draft = null; paint(B); }

  // Куди вчитель прокрутив дошку — туди прокручується й у дітей
  let lastY = 0;
  const onScroll = () => {
    if (!B?.wrap.isConnected) return removeEventListener("scroll", onScroll, true);
    if (!showing() || Date.now() - lastY < 300) return;
    lastY = Date.now();
    const y = Math.max(0, -B.wrap.getBoundingClientRect().top + 90) / B.scale;
    update(r("settings/board"), { y: Math.round(y) }).catch(() => {});
  };
  addEventListener("scroll", onScroll, true);

  async function draw() {
    sel.value = bd.topic;
    holder.replaceChildren(h("p.note", "Завантаження…"));
    T = await loadTheory(bd.topic);
    bd.i = Math.min(bd.i, T.theory.length - 1);
    blocks.replaceChildren(...T.theory.map((b, k) => h(`button.chipbtn${k === bd.i ? ".on" : ""}`, { onclick: () => { bd.i = k; draw(); } }, `${k + 1}. `, h("span", { html: b.title }))));
    B?.dispose();
    B = makeBoard(theoryBlock(T.theory[bd.i]));
    B.canvas.classList.add("draw");
    B.canvas.addEventListener("pointerdown", down);
    B.canvas.addEventListener("pointermove", move);
    B.canvas.addEventListener("pointerup", up);
    B.canvas.addEventListener("pointercancel", up);
    holder.replaceChildren(B.wrap);
    setStrokes(B, ink());
    // Учні вже дивляться теорію — новий блок одразу й у них
    if (bd.follow && stage.v?.show?.kind === "theory" && !showing()) showIt();
    drawShow();
  }
  stage.onBoard = () => B && setStrokes(B, ink());
  stage.onShow = () => { if (!stage.v?.show) bd.follow = false; if (showBox.isConnected) drawShow(); };
  drawTools();
  draw();
  return [
    h("div.filters.card.bd__top",
      h("div.row.gap", h("button.btn.btn--small", { onclick: () => { const k = rt.findIndex((t) => t.id === bd.topic); if (k > 0) { bd.topic = rt[k - 1].id; bd.i = 0; draw(); } } }, "◀"), sel,
        h("button.btn.btn--small", { onclick: () => { const k = rt.findIndex((t) => t.id === bd.topic); if (k < rt.length - 1) { bd.topic = rt[k + 1].id; bd.i = 0; draw(); } } }, "▶")),
      blocks, showBox,
      h("span.note", "Малюй прямо на теорії мишкою, пальцем чи стилусом. Якщо блок показано учням, вони бачать позначки одразу й прокручують разом із тобою.")),
    h("div.card.bd__tools.sticky", tools),
    holder,
  ];
}
