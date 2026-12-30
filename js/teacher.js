// Кабінет учителя: огляд, спроби, найдовші питання, звіт учня, налаштування.
import { h, mount, toast, pct, bar, ring, fmtDate, fmtTime, confirmBox, today, num, groupedBars, wordmark, gem, modal } from "./ui.js";
import { watchAuth, teacherLogin, teacherRegister, teacherResetPassword, logout, isTeacher, read, write, r, remove, errText, update, ref, db, runTransaction } from "./fb.js";
import { TEACHER_EMAIL, CLASSES, LEVELS_PER_TOPIC, TASKS_PER_LEVEL, HARD_ICON, halloweenOn, christmasOn, winterOn, newYearOn } from "./config.js";
import { SECTIONS, TOPICS, topicById, shortTitle, loadTopic, allTasks } from "../content/index.js";
import { rankOf, topicPct, BADGES, diamondsOf } from "./game.js";
import { taskLabel, rightAnswer } from "./quiz.js";
import { QUEST, questId } from "../content/quest/halloween.js";
import { QUEST as NYQ, questId as nyQuestId } from "../content/quest/newyear.js";
import { previewView, liveView, startTeacherLive, stageBar, boardView, monitoringView, awayFmt, awayDetail, openWork } from "./teacher-extra.js";
import { monWorks, MON_SECTION } from "../content/monitoring/index.js";
import { detailView, focusDetail } from "./teacher-detail.js";
import { parentsView } from "./teacher-parents.js";

let data = null;
let tab = "overview", cls = "all", studentId = null, topicId = null, parentId = null;
let stopAuth = null;

export function teacherApp() {
  stopAuth?.();
  stopAuth = watchAuth(async (u) => {
    if (location.hash !== "#/teacher") return;
    if (!isTeacher(u)) return loginView(u);
    mount(h("div.loading", "Завантаження даних класу…"));
    try { await load(); startTeacherLive(); draw(); } catch (e) { mount(h("main.page", h("p.err", errText(e)))); }
  });
}

function loginView(u) {
  const email = h("input.input", { type: "email", value: TEACHER_EMAIL, autocomplete: "username" });
  const pass = h("input.input", { type: "password", placeholder: "Пароль (щонайменше 6 символів)", autocomplete: "current-password" });
  const err = h("p.err");
  const doIt = async (fn) => { err.textContent = ""; try { await fn(email.value.trim(), pass.value); } catch (e) { err.textContent = errText(e); } };
  mount(h("main.login", h("div.login__box",
    wordmark(".wordmark--big"),
    h("h1", "Кабінет учителя"),
    u && !isTeacher(u) ? h("p.warnbox", "Зараз увійшов учень. Щоб відкрити кабінет, спершу вийди.", h("button.btn.btn--small", { onclick: () => logout() }, "Вийти")) : null,
    h("label.lbl", "Пошта"), email, h("label.lbl", "Пароль"), pass, err,
    h("div.row.gap", h("button.btn.btn--primary", { onclick: () => doIt(teacherLogin) }, "Увійти"),
      h("button.btn", { onclick: () => doIt(teacherRegister) }, "Перший вхід: створити пароль")),
    h("button.btn.btn--ghost.btn--small", { onclick: async () => {
      err.textContent = "";
      try { await teacherResetPassword(); toast(`Лист для зміни пароля надіслано на ${TEACHER_EMAIL}. Перевір також «Спам».`, "win", 7000); } catch (e) { err.textContent = /user-not-found/.test(e.code || "") ? "Кабінет учителя ще не створено — натисни «Перший вхід: створити пароль»." : errText(e); }
    } }, "Забули пароль?"),
    h("p.note", "Кабінет відкривається лише для пошти вчителя, вказаної в налаштуваннях сайту."),
    h("a.teacherlink", { href: "#/" }, "← На сторінку учнів"))));
  pass.addEventListener("keydown", (e) => e.key === "Enter" && doIt(teacherLogin));
}

async function load() {
  const [users, progress, attempts, settings, pins, reports] = await Promise.all(["users", "progress", "attempts", "settings", "pins", "reports"].map((p) => read(p).catch(() => null)));
  const list = [];
  for (const [uid, a] of Object.entries(attempts || {})) for (const [id, x] of Object.entries(a)) list.push({ ...x, uid, id });
  list.sort((a, b) => b.end - a.end);
  // Справжнє ім’я (вписує вчитель) замість нікнейму, який учень обрав сам — у всьому кабінеті
  for (const u of Object.values(users || {})) { u.nick = u.name; if (u.realName) u.name = u.realName; }
  // Видалені учні: ховаємо з усіх вкладок, але даємо відновити
  const deleted = {};
  for (const [id, u] of Object.entries(users || {})) if (u.deleted) { deleted[id] = u; delete users[id]; }
  const kept = list.filter((a) => !deleted[a.uid]);
  for (const a of kept) if (users?.[a.uid]) a.name = users[a.uid].name;
  data = { deleted, users: users || {}, progress: progress || {}, attempts: kept, settings: settings || {}, pins: pins || {}, reports: reports || {} };
}

const students = () => Object.entries(data.users).filter(([, u]) => cls === "all" || u.cls === cls).sort((a, b) => (a[1].cls + a[1].name).localeCompare(b[1].cls + b[1].name, "uk"));
const ready = () => TOPICS.filter((t) => t.ready);
const heat = (v) => `hsl(${Math.round(v * 1.1)}, 70%, ${v ? 88 - v * 0.25 : 96}%)`;

function draw() {
  const tabs = [["overview", "Огляд"], ["attempts", "Спроби"], ["topic", "Тема"], ["mon", "Моніторингові"], ["live", "Питання"], ["preview", "Завдання"], ["board", "Дошка"], ["slow", "Найдовші питання"], ["student", "Учень"], ["parents", "👪 Для батьків"], ["detail", "Детально"], ["reports", `⚑ Помилки${Object.keys(data.reports || {}).length ? ` (${Object.keys(data.reports).length})` : ""}`], ["settings", "Налаштування"]];
  mount(
    h("header.topbar.topbar--teacher",
      h("a.topbar__logo", { href: "#/teacher" }, wordmark()),
      h("nav.topbar__nav", tabs.map(([id, t]) => h(`a${tab === id ? ".on" : ""}`, { href: "#/teacher", onclick: (e) => { e.preventDefault(); tab = id; draw(); } }, t))),
      h("div.topbar__me",
        h("select.select", { onchange: (e) => { cls = e.target.value; draw(); } }, h("option", { value: "all" }, "Усі класи"), CLASSES.map((c) => h("option", { value: c, selected: c === cls }, c))),
        h("button.btn.btn--small", { onclick: async () => { await load(); draw(); toast("Оновлено"); } }, "↻"),
        h("button.btn.btn--small", { onclick: () => logout() }, "Вийти"))),
    stageBar(() => cls),
    h("main.page.page--wide", { overview, attempts: attemptsView, topic: topicView, mon: () => monitoringView({ students, data, redraw: () => draw(), openStudent: (id) => { studentId = id; tab = "student"; draw(); } }), live: () => liveView({ students, ready }), preview: () => previewView({ ready, getCls: () => cls }), board: () => boardView({ ready, getCls: () => cls }), slow, student: studentView, detail: () => detailView({ students, data, ready, redraw: draw }), parents: () => parentsView({ students, data, getId: () => parentId, setId: (x) => (parentId = x), redraw: () => draw() }), reports: reportsView, settings: settingsView }[tab]()));
}

// ---------- Огляд ----------
function overview() {
  const st = students();
  const ids = new Set(st.map(([id]) => id));
  const at = data.attempts.filter((a) => ids.has(a.uid));
  const week = at.filter((a) => a.end > Date.now() - 7 * 864e5);
  const avg = at.length ? Math.round(at.reduce((s, a) => s + a.pct, 0) / at.length) : 0;
  const flagged = at.filter((a) => a.flagged).length;
  const rt = ready();
  // середній % по темах
  const byTopic = rt.map((t) => ({ t, v: st.length ? Math.round(st.reduce((s, [id]) => s + topicPct(data.progress[id]?.[t.id]), 0) / st.length) : 0 }));
  return [
    h("div.kpis",
      kpi("👩‍🎓", st.length, "учнів"), kpi("🗂️", at.length, "спроб усього"), kpi("📅", week.length, "спроб за тиждень"),
      kpi("🎯", avg + "%", "середній результат"), kpi("⚡", flagged, "спроб із позначкою швидкості")),
    h("h2.sec__title", "Середній прогрес за темами"),
    groupedBars(SECTIONS.map((sec) => ({ title: `${sec.n}. ${sec.title}`, items: byTopic.filter(({ t }) => t.s === sec.id).map(({ t, v }) => ({ label: shortTitle(t), v })) }))),
    h("section.card", h("h2", "Теплова карта: учень × тема"),
      h("p.note", "Клітинка — відсоток теми. Натисни на ім’я — звіт учня, на клітинку — детально по рівнях цієї теми."),
      h("div.tablewrap", h("table.tbl.heat",
        h("thead", h("tr", h("th", "Учень"), h("th", "Клас"), h("th", "Звання"), rt.map((t) => h("th.rot", h("span", shortTitle(t)))), h("th", { title: "Діаманти: складніші рівні, пройдені на 10 з 10" }, HARD_ICON), h("th", "Спроб"), h("th", "⚡"), h("th", "Активність"))),
        h("tbody", st.map(([id, u]) => {
          const mine = at.filter((a) => a.uid === id);
          return h("tr",
            h("td", h("a", { href: "#/teacher", onclick: (e) => { e.preventDefault(); studentId = id; tab = "student"; draw(); } }, u.name), nickNote(u)),
            h("td", u.cls), h("td", `${rankOf(u.xp).icon} ${rankOf(u.xp).title}`),
            rt.map((t) => { const v = topicPct(data.progress[id]?.[t.id]); return h("td.mono.center.clk", { style: { background: heat(v) }, title: "Детально по рівнях", onclick: () => openDetail(id, t.id) }, v); }),
            h("td.mono.center", diamondsOf(data.progress[id]) || ""),
            h("td.mono.center", mine.length), h("td.mono.center", mine.filter((a) => a.flagged).length || ""),
            h("td.note", u.lastSeen ? `${fmtDate(u.lastSeen)} ${fmtTime(u.lastSeen)}` : "—"));
        }))))),
    activityChart(at),
  ];
}
const kpi = (ic, v, l) => h("div.kpi.card", h("span", ic), h("b", v), h("small", l));

function activityChart(at) {
  const days = [...Array(28)].map((_, i) => today(Date.now() - (27 - i) * 864e5));
  const cnt = Object.fromEntries(days.map((d) => [d, 0]));
  at.forEach((a) => { const d = today(a.end); if (d in cnt) cnt[d]++; });
  const max = Math.max(1, ...Object.values(cnt));
  return h("section.card", h("h2", "Активність за 4 тижні (спроб на день)"),
    h("div.cols", days.map((d) => h("div.cols__c", { title: `${fmtDate(d)}: ${cnt[d]}` }, h("div.cols__b", { style: { height: (cnt[d] / max) * 100 + "%" } }), h("small", d.slice(8))))));
}

// ---------- 💎 Складніший рівень окремим учням — як завдання із саморозвитку ----------
// settings/selfdev/{key} = { topic, level, uids: {uid: true}, deadline, at }
const sd = { topic: null, level: 1, deadline: "", uids: new Set() };
function selfdevCard(s, save) {
  const rt = ready();
  if (!sd.topic || !topicById[sd.topic]) sd.topic = rt[0]?.id;
  const st = students();
  const lvOf = (id, n) => data.progress[id]?.[sd.topic]?.levels?.[n];
  const tag = (id) => { const L = lvOf(id, sd.level); return L ? `звич. ${L.bn ?? (L.bh == null ? L.best : "—")} · ${HARD_ICON} ${L.bh ?? "—"}` : "не проходив"; };
  const readyIds = st.filter(([id]) => { const L = lvOf(id, sd.level); return L && (L.bn ?? L.best) >= TASKS_PER_LEVEL - 1 && L.bh !== TASKS_PER_LEVEL; }).map(([id]) => id);
  const list = Object.entries(s.selfdev || {}).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  const add = async () => {
    if (!sd.uids.size) return toast("Познач хоча б одного учня", "warn");
    const key = `${sd.topic}_${sd.level}_${Date.now().toString(36)}`, uids = [...sd.uids];
    sd.uids.clear();
    await save(`selfdev/${key}`, { topic: sd.topic, level: sd.level, uids: Object.fromEntries(uids.map((u) => [u, true])), deadline: sd.deadline || null, at: Date.now() },
      `${HARD_ICON} Задано учням: ${uids.length}`);
  };
  return h("section.card.selfdev",
    h("h2.gemtitle", gem(22), " Складніший рівень окремим учням"),
    h("p.note", "Задай складніший варіант рівня як завдання із саморозвитку лише тим, кому він по силі. Учні побачать його на головній у блоці «Завдання із саморозвитку». Виконано, коли учень набрав 10 з 10 (отримав діамант)."),
    h("div.filters",
      h("select.select", { onchange: (e) => { sd.topic = e.target.value; sd.uids.clear(); draw(); } }, rt.map((t) => h("option", { value: t.id, selected: t.id === sd.topic }, shortTitle(t)))),
      h("select.select", { onchange: (e) => { sd.level = +e.target.value; sd.uids.clear(); draw(); } }, Array.from({ length: LEVELS_PER_TOPIC }, (_, i) => h("option", { value: i + 1, selected: sd.level === i + 1 }, `Рівень ${i + 1}`))),
      h("label.note", "Дедлайн ", h("input.input.input--small", { type: "date", value: sd.deadline, onchange: (e) => (sd.deadline = e.target.value) })),
      h("button.btn.btn--small", { onclick: () => { readyIds.forEach((id) => sd.uids.add(id)); draw(); } }, `Позначити готових (${readyIds.length})`),
      h("button.btn.btn--small", { onclick: () => { sd.uids.clear(); draw(); } }, "Зняти позначки")),
    h("p.note", "«Готові» — мають 9–10 у звичайному варіанті цього рівня, але ще не отримали діамант."),
    h("div.selfdev__students", st.map(([id, u]) => h(`label.selfdev__st${readyIds.includes(id) ? ".ready" : ""}`,
      h("input", { type: "checkbox", checked: sd.uids.has(id), onchange: (e) => (e.target.checked ? sd.uids.add(id) : sd.uids.delete(id)) }),
      h("span", h("b", u.name), h("small.note", ` ${u.cls} · ${tag(id)}`))))),
    h("button.btn.btn--primary", { onclick: add }, gem(), " Задати складніший рівень позначеним учням"),
    list.length ? [h("h3.selfdev__h", "Задано"), h("div.tablewrap", h("table.tbl",
      h("thead", h("tr", ["Тема й рівень", "Учні (результат складнішого)", "Дедлайн", ""].map((c) => h("th", c)))),
      h("tbody", list.map(([key, x]) => h("tr",
        h("td", `${topicById[x.topic] ? shortTitle(topicById[x.topic]) : x.topic} · Р${x.level} ${HARD_ICON}`),
        h("td", Object.keys(x.uids || {}).filter((id) => data.users[id]).map((id) => { const v = data.progress[id]?.[x.topic]?.levels?.[x.level]?.bh; return h(`span.sdchip${v === TASKS_PER_LEVEL ? ".done" : ""}`, `${data.users[id].name}: ${v == null ? "—" : v === TASKS_PER_LEVEL ? `${HARD_ICON} 10` : v}`); })),
        h("td.note", x.deadline ? fmtDate(x.deadline) : "—"),
        h("td", h("button.btn.btn--small.btn--danger", { onclick: async () => { if (await confirmBox("Прибрати це завдання із саморозвитку?")) save(`selfdev/${key}`, null, "Прибрано"); } }, "Прибрати")))))))] : null);
}

// ---------- ⚑ Повідомлення учнів про помилки в завданнях ----------
function reportsView() {
  const ids = new Set(students().map(([id]) => id));
  const list = Object.entries(data.reports || {}).map(([key, x]) => ({ key, ...x })).filter((x) => cls === "all" || ids.has(x.uid)).sort((a, b) => b.at - a.at);
  const byTask = {};
  list.forEach((x) => (byTask[`${x.topic}~${x.id}`] ??= []).push(x));
  const close = async (keys) => {
    await update(ref(db), Object.fromEntries(keys.map((k) => [`reports/${k}`, null])));
    keys.forEach((k) => delete data.reports[k]); toast("Позначено як перевірене"); draw();
  };
  const show = async (x) => {
    let tk = null;
    try { tk = topicById[x.topic]?.ready ? allTasks(await loadTopic(x.topic)).find((t) => t.id === x.id) : null; } catch {}
    modal(h("div.report",
      h("h2", `Завдання ${x.id}${tk?.hard ? ` · ${HARD_ICON} складніший варіант` : ""}`),
      h("p.note", `${topicById[x.topic] ? shortTitle(topicById[x.topic]) : x.topic} · файл: content/${tk?.hard ? "hard" : "topics"}/${x.topic}.js`),
      tk ? [h("p", h("b", "Завдання: "), taskLabel(tk)), h("p", h("b", "Правильна відповідь у системі: "), rightAnswer(tk)), h("div.explain", { html: tk.explain || "" })]
        : h("p.warnbox", "Цього завдання вже немає в темі (його, мабуть, уже переписано)."),
      h("p.note", "Щоб виправити завдання, перешли його номер і коментар учня розробникові сайту.")), { wide: true });
  };
  if (!list.length) return h("section.card.center", h("div.result__big", "✅"), h("h2", "Повідомлень немає"),
    h("p.note", "Учні можуть натиснути «⚑ Помилка в завданні?» під будь-яким завданням. Їхні повідомлення з’являться тут."));
  return [
    h("section.card", h("h2", `⚑ Повідомлення про помилки в завданнях: ${list.length}`),
      h("p.note", "Згруповано за завданням: що більше учнів поскаржилося, то вище. Перевір завдання й натисни «Перевірено», щоб прибрати повідомлення."),
      h("div.tablewrap", h("table.tbl",
        h("thead", h("tr", ["Завдання", "Тема", "Учнів", "Що не так (учні)", "Відповідь учня", "Коли", ""].map((c) => h("th", c)))),
        h("tbody", Object.values(byTask).sort((a, b) => b.length - a.length || b[0].at - a[0].at).map((g) => {
          const x = g[0];
          return h("tr",
            h("td", h("b.mono", x.id), x.hard ? h("span.gemstat", " ", gem(14)) : null, h("div.note", x.q)),
            h("td", topicById[x.topic] ? shortTitle(topicById[x.topic]) : x.topic || "—"),
            h("td.mono.center", g.length),
            h("td", g.map((y) => h("div", h("b", `${y.name}${y.cls ? ` (${y.cls})` : ""}: `), y.kind, y.text ? ` — «${y.text}»` : ""))),
            h("td.note", g.map((y) => y.given).filter(Boolean).join(" · ") || "—"),
            h("td.note", `${fmtDate(x.at)} ${fmtTime(x.at)}`),
            h("td", h("div.row.gap", h("button.btn.btn--small", { onclick: () => show(x) }, "Переглянути"), h("button.btn.btn--small", { onclick: () => close(g.map((y) => y.key)) }, "✓ Перевірено"))));
        }))))),
  ];
}

// 💎 Звичайний і складніший варіанти рівнів теми: хто пробує, з яким результатом
function hardStats(rows, lv) {
  const stat = (n) => {
    const L = rows.map((x) => x.p.levels?.[n]).filter(Boolean);
    const nv = L.map((l) => l.bn ?? (l.bh == null ? l.best : null)).filter((v) => v != null), hv = L.map((l) => l.bh).filter((v) => v != null);
    const avg = (a) => (a.length ? num(Math.round((a.reduce((s, v) => s + v, 0) / a.length) * 10) / 10) : "—");
    return { n, nTried: nv.length, nAvg: avg(nv), hTried: hv.length, hAvg: avg(hv), gems: hv.filter((v) => v === TASKS_PER_LEVEL).length,
      ready: rows.filter((x) => { const l = x.p.levels?.[n]; return l && (l.bn ?? l.best) >= TASKS_PER_LEVEL - 1 && l.bh == null; }) };
  };
  const S = lv.map(stat);
  const onlyNormal = rows.filter((x) => Object.values(x.p.levels || {}).some((l) => l) && !Object.values(x.p.levels || {}).some((l) => l?.bh != null));
  return h("section.card", h("h2.gemtitle", gem(22), " Звичайний і складніший варіанти"),
    h("p.note", "Скільки учнів проходили кожен варіант і з яким середнім результатом. «Готові спробувати» — мають 9–10 у звичайному, але складніший ще не пробували: їм можна задати складніший рівень як завдання із саморозвитку (Налаштування)."),
    h("div.tablewrap", h("table.tbl",
      h("thead", h("tr", ["Рівень", "Звичайний: учнів", "сер.", `${HARD_ICON} Складніший: учнів`, "сер.", "Діамантів (10/10)", "Готові спробувати складніший"].map((c) => h("th", c)))),
      h("tbody", S.map((x) => h("tr", h("td.mono.center", `Р${x.n}`), h("td.mono.center", x.nTried || ""), h("td.mono.center", x.nAvg), h("td.mono.center", x.hTried || ""), h("td.mono.center", x.hAvg),
        h("td.mono.center", x.gems || ""), h("td.note", x.ready.map((r) => r.u.name).join(", ") || "—")))))),
    onlyNormal.length ? h("p.note", `Проходять лише звичайний варіант (жодного разу не пробували складніший): ${onlyNormal.map((x) => x.u.name).join(", ")}.`) : null);
}

// ---------- Спроби ----------
// ---------- Тема: результати всіх учнів ----------
function topicView() {
  const rt = ready();
  if (!topicId || !topicById[topicId]) topicId = rt[0]?.id;
  const st = students();
  const ids = new Set(st.map(([id]) => id));
  const at = data.attempts.filter((a) => ids.has(a.uid) && a.topic === topicId);
  const rows = st.map(([id, u]) => {
    const p = data.progress[id]?.[topicId] || {};
    const mine = at.filter((a) => a.uid === id);
    return { id, u, p, v: topicPct(p), mine, avgSec: mine.length ? Math.round((mine.reduce((s, a) => s + a.avgSec, 0) / mine.length) * 10) / 10 : null };
  }).sort((a, b) => b.v - a.v || a.u.name.localeCompare(b.u.name, "uk"));
  const started = rows.filter((x) => x.mine.length || x.v);
  const avg = st.length ? Math.round(rows.reduce((s, x) => s + x.v, 0) / st.length) : 0;
  // питання теми з найбільшою кількістю помилок
  const agg = {};
  at.forEach((a) => (a.answers || []).forEach((x) => { const g = agg[x.id] || (agg[x.id] = { q: x.q, n: 0, ok: 0 }); g.n++; g.ok += x.ok ? 1 : 0; }));
  const hard = Object.values(agg).filter((g) => g.ok < g.n).sort((a, b) => a.ok / a.n - b.ok / b.n || b.n - a.n).slice(0, 10);
  const lv = Array.from({ length: LEVELS_PER_TOPIC }, (_, i) => i + 1);
  return [
    h("div.filters.card",
      h("select.select", { onchange: (e) => { topicId = e.target.value; draw(); } }, rt.map((t) => h("option", { value: t.id, selected: t.id === topicId }, shortTitle(t)))),
      h("button.btn.btn--small", { onclick: () => csv(at) }, "⬇ CSV спроб теми")),
    h("div.kpis",
      kpi("📈", avg + "%", "середній % теми"), kpi("👩‍🎓", `${started.length}/${st.length}`, "почали тему"),
      kpi("💯", rows.filter((x) => x.v === 100).length, "на 100 %"), kpi("🗂️", at.length, "спроб"), kpi("⚡", at.filter((a) => a.flagged).length, "спроб із ⚡")),
    h("section.card", h("h2", `Результати учнів: ${shortTitle(topicById[topicId])}`),
      h("p.note", `Рівень — найкращий результат із ${TASKS_PER_LEVEL}. Натисни на ім’я — звіт учня, на рівень — кожна спроба й кожне завдання.`),
      h("div.tablewrap", h("table.tbl.heat",
        h("thead", h("tr", h("th", "Учень"), h("th", "Клас"), h("th", "% теми"), lv.map((n) => h("th", `Р${n}`)), h("th", "Спроб"), h("th", "⚡"), h("th", "Сер. на завдання"), h("th", "Остання спроба"))),
        h("tbody", rows.map(({ id, u, p, v, mine, avgSec }) => h("tr",
          h("td", h("a", { href: "#/teacher", onclick: (e) => { e.preventDefault(); studentId = id; tab = "student"; draw(); } }, u.name), nickNote(u)),
          h("td", u.cls), h("td.mono.center", { style: { background: heat(v) } }, v + "%"),
          lv.map((n) => { const L = p.levels?.[n]; return h("td.mono.center.clk", { title: "Найкраще · звичайний / складніший. Натисни — кожна спроба й кожне завдання рівня", onclick: () => openDetail(id, topicId, n), style: { background: L ? heat((L.best / TASKS_PER_LEVEL) * 100) : "" } },
            L ? [h("b", `${L.best}`), L.bh != null ? h("small.tvar", ` ${L.bn ?? "—"}/${HARD_ICON}${L.bh}`) : null] : "—"); }),
          h("td.mono.center", mine.length || ""), h("td.mono.center", mine.filter((a) => a.flagged).length || ""),
          h("td.mono", avgSec == null ? "—" : `${num(avgSec)} с`),
          h("td.note", mine[0] ? `${fmtDate(mine[0].end)} ${fmtTime(mine[0].end)}` : "—"))))))),
    hardStats(rows, lv),
    h("section.card", h("h2", "🧩 Де найчастіше помиляються"),
      hard.length ? h("div.tablewrap", h("table.tbl", h("thead", h("tr", ["Завдання", "Відповідей", "% правильних"].map((x) => h("th", x)))),
        h("tbody", hard.map((g) => h("tr", h("td", g.q), h("td.mono.center", g.n), h("td.mono.center", pct(g.ok, g.n) + "%"))))))
        : h("p.note", "Помилок у цій темі ще немає.")),
  ];
}

function attemptsView() {
  const f = { student: "", topic: "", type: "", flagged: false, away: false };
  const box = h("div");
  const st = students();
  const ids = new Set(st.map(([id]) => id));
  const sel = (key, opts) => h("select.select", { onchange: (e) => { f[key] = e.target.value; drawT(); } }, opts.map(([v, l]) => h("option", { value: v }, l)));
  function rows() {
    return data.attempts.filter((a) => ids.has(a.uid) && (!f.student || a.uid === f.student) && (!f.topic || a.topic === f.topic) && (!f.type || a.type === f.type) && (!f.flagged || a.flagged) && (!f.away || a.leaves));
  }
  function drawT() {
    const rs = rows();
    box.replaceChildren(h("p.note", `Знайдено спроб: ${rs.length}`), h("div.tablewrap", h("table.tbl",
      h("thead", h("tr", ["Дата", "Учень", "Клас", "Що", "Спроба №", "Результат", "Тривалість", "Сер. на завдання", "Швидких", "👀 Виходи", "Підказок", "Монети", ""].map((x) => h("th", x)))),
      h("tbody", rs.slice(0, 500).map((a) => h(`tr${a.flagged ? ".flag" : ""}`,
        h("td", `${fmtDate(a.end)} ${fmtTime(a.end)}`), h("td", a.name), h("td", a.cls),
        h("td", what(a)), h("td.mono.center", a.attemptNo),
        h("td", h("b", `${a.pct}%`), ` ${a.correct}/${a.total}`),
        h("td.mono", `${Math.floor(a.durSec / 60)}:${String(a.durSec % 60).padStart(2, "0")}`),
        h("td.mono", `${num(a.avgSec)} с`), h("td.center", a.fast ? `⚡ ${a.fast}` : ""),
        h("td.center.away", { title: awayDetail(a) }, a.leaves ? `👀 ${a.leaves} · ${awayFmt(a.awaySec)}` : ""), h("td.center", a.hints || ""), h("td.mono", a.coins), h("td", h("button.btn.btn--small", { onclick: () => openWork(a) }, "📄 Робота"))))))));
  }
  const view = [
    h("div.filters.card",
      sel("student", [["", "Усі учні"], ...st.map(([id, u]) => [id, `${u.name} (${u.cls})`])]),
      sel("topic", [["", "Усі теми"], ...ready().map((t) => [t.id, shortTitle(t)])]),
      sel("type", [["", "Усі типи"], ["level", "Рівні тем"], ["review", "Робота над помилками"], ["monitoring", "Моніторингові"]]),
      h("label.check", h("input", { type: "checkbox", onchange: (e) => { f.flagged = e.target.checked; drawT(); } }), " Лише ⚡ швидкі"),
      h("label.check", h("input", { type: "checkbox", onchange: (e) => { f.away = e.target.checked; drawT(); } }), " Лише 👀 з виходами"),
      h("button.btn.btn--small", { onclick: () => csv(rows()) }, "⬇ CSV")),
    h("p.note", "👀 — скільки разів учень виходив зі сторінки під час спроби (інша вкладка, застосунок, вимкнений екран) і скільки часу був поза нею. Наведи на значення, щоб побачити, на яких питаннях. Що саме він робив, сайт не бачить."),
    h("p.note", "Повна таблиця з фільтрами й графіками також оновлюється автоматично в Google Таблиці на твоєму Диску."),
    box];
  drawT();
  return view;
}
const what = (a) => (a.type === "level" ? `${shortTitle(topicById[a.topic] || { title: a.topicTitle })} · рівень ${a.level}` : a.topicTitle) + (a.unfinished ? ` · ⚠️ перервано (${a.answered ?? a.answers?.length ?? 0} з ${a.total})` : "");

function csv(rows) {
  const head = ["Дата", "Час", "Учень", "Клас", "Тип", "Тема", "Рівень", "Спроба", "Правильно", "Усього", "%", "Тривалість, с", "Сер. на завдання, с", "Швидких", "Позначка", "Підказок", "Монети", "Виходів зі сторінки", "Поза сторінкою, с"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((a) => [fmtDate(a.end), fmtTime(a.end), a.name, a.cls, a.type, a.topicTitle, a.level, a.attemptNo, a.correct, a.total, a.pct, a.durSec, a.avgSec, a.fast, a.flagged ? "⚡" : "", a.hints, a.coins, a.leaves || 0, a.awaySec || 0].map(esc).join(";"));
  const blob = new Blob(["﻿" + [head.map(esc).join(";"), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
  const a = h("a", { href: URL.createObjectURL(blob), download: `rezultaty-${today()}.csv` });
  document.body.append(a); a.click(); a.remove();
}

// ---------- Найдовші питання ----------
function slow() {
  const ids = new Set(students().map(([id]) => id));
  const agg = {};
  for (const a of data.attempts) {
    if (!ids.has(a.uid)) continue;
    for (const x of a.answers || []) {
      const k = `${x.topic}~${x.id}`;
      const g = (agg[k] ||= { topic: x.topic, q: x.q, n: 0, sec: 0, ok: 0, students: new Set() });
      g.n++; g.sec += Math.min(x.sec, 180); // довше — учень, мабуть, відійшов g.ok += x.ok ? 1 : 0; g.students.add(a.uid);
    }
  }
  const list = Object.values(agg).filter((g) => g.n >= 1).map((g) => ({ ...g, avg: Math.round((g.sec / g.n) * 10) / 10, okp: pct(g.ok, g.n) }));
  const byTime = [...list].sort((a, b) => b.avg - a.avg).slice(0, 30);
  const byHard = [...list].filter((g) => g.n >= 2).sort((a, b) => a.okp - b.okp).slice(0, 20);
  const maxAvg = Math.max(1, ...byTime.map((g) => g.avg));
  const table = (rows) => h("div.tablewrap", h("table.tbl",
    h("thead", h("tr", ["Тема", "Завдання", "Сер. час", "", "Відповідей", "Учнів", "Правильно"].map((x) => h("th", x)))),
    h("tbody", rows.map((g) => h("tr", h("td", shortTitle(topicById[g.topic] || { title: g.topic })), h("td", g.q), h("td.mono", `${num(g.avg)} с`), h("td", { style: { minWidth: "90px" } }, bar((g.avg / maxAvg) * 100, "var(--violet)")), h("td.mono.center", g.n), h("td.mono.center", g.students.size), h("td.mono", { style: { color: g.okp < 50 ? "var(--wrong)" : "" } }, g.okp + "%"))))));
  return [
    h("section.card", h("h2", "⏱️ Питання, над якими учні думали найдовше"), h("p.note", "Середній час відповіді на завдання (без пауз). Довгий час + низький відсоток правильних — сигнал, що тему треба пояснити ще раз."), table(byTime)),
    h("section.card", h("h2", "🧩 Найскладніші питання (найменше правильних)"), table(byHard)),
  ];
}

// ---------- Учень + звіт для друку ----------
function studentView() {
  const st = students();
  if (!studentId || !data.users[studentId]) studentId = st[0]?.[0];
  if (!studentId) return h("p.card", "Учнів ще немає.");
  const u = data.users[studentId];
  const p = data.progress[studentId] || {};
  const at = data.attempts.filter((a) => a.uid === studentId);
  const rk = rankOf(u.xp);
  const rt = ready();
  const pcts = rt.map((t) => ({ t, v: topicPct(p[t.id]) }));
  const avg = pcts.length ? Math.round(pcts.reduce((s, x) => s + x.v, 0) / pcts.length) : 0;
  const strong = pcts.filter((x) => x.v >= 80).map((x) => shortTitle(x.t));
  const weak = pcts.filter((x) => x.v < 60).map((x) => shortTitle(x.t));
  // помилки за темами — для рекомендацій
  const wrongBy = {};
  at.forEach((a) => (a.answers || []).forEach((x) => { if (!x.ok) wrongBy[x.topic] = (wrongBy[x.topic] || 0) + 1; }));
  const fastTotal = at.reduce((s, a) => s + (a.fast || 0), 0);
  const avgSec = at.length ? Math.round((at.reduce((s, a) => s + a.avgSec, 0) / at.length) * 10) / 10 : 0;

  return [
    h("div.filters.card.noprint",
      h("select.select", { onchange: (e) => { studentId = e.target.value; draw(); } }, st.map(([id, x]) => h("option", { value: id, selected: id === studentId }, `${x.name} (${x.cls})`))),
      h("button.btn.btn--primary", { onclick: () => print() }, "🖨️ Звіт у PDF"),
      h("button.btn", { onclick: () => openDetail(studentId) }, "🔬 Детально по темах і рівнях"),
      h("span.note", "У вікні друку обери «Зберегти як PDF».")),
    h("article.report",
      h("header.report__head",
        wordmark(),
        h("div", h("div.note", "Звіт про навчання · Українська мова, 5 клас"), h("h1", u.name), h("div", `Клас ${u.cls} · сформовано ${fmtDate(Date.now())}`)),
        h("div.report__rank", h("span", rk.icon), h("b", rk.title), h("small", `${u.xp || 0} досвіду`))),
      h("div.kpis",
        kpi("📈", avg + "%", "середній прогрес"), kpi("💯", pcts.filter((x) => x.v === 100).length, "тем на 100 %"),
        kpi("🗂️", at.length, "спроб"), kpi("⏱️", num(avgSec) + " с", "сер. час на завдання"), kpi("🔥", u.streak?.best || 0, "найдовша серія днів")),
      h("section", h("h2", "Прогрес за темами"), h("div.chart", pcts.map(({ t, v }) => h("div.chart__row", h("span", shortTitle(t)), bar(v, v >= 80 ? "var(--right)" : v >= 60 ? "var(--yellow)" : "var(--wrong)"), h("b.mono", v + "%"))))),
      h("section.report__two",
        h("div.card", h("h3", "💪 Сильні сторони"), strong.length ? h("ul", strong.map((x) => h("li", x))) : h("p.note", "Ще немає тем на 80 %+.")),
        h("div.card", h("h3", "🎯 Що повторити"), weak.length ? h("ul", weak.map((x) => h("li", x, wrongBy[topicByShort(x)] ? ` — помилок: ${wrongBy[topicByShort(x)]}` : ""))) : h("p.note", "Усі теми на 60 %+ 👏"))),
      fastTotal ? h("p.warnbox", `⚡ Занадто швидких відповідей: ${fastTotal}. Спроб із позначкою швидкості: ${at.filter((a) => a.flagged).length}.`) : null,
      at.some((a) => a.leaves) ? h("p.warnbox", `👀 Виходив(-ла) зі сторінки під час завдань: ${at.reduce((s, a) => s + (a.leaves || 0), 0)} раз(и) у ${at.filter((a) => a.leaves).length} спробах, разом ${awayFmt(at.reduce((s, a) => s + (a.awaySec || 0), 0))}.`) : null,
      h("section", h("h2", "Значки"), h("div.badges.badges--small", BADGES.filter((b) => u.badges?.[b.id]).map((b) => h("div.badgecard.got", h("span.badgecard__i", b.icon), h("b", b.title)))), !Object.keys(u.badges || {}).length && h("p.note", "Ще немає.")),
      h("section", h("h2", "Останні спроби"), h("div.tablewrap", h("table.tbl",
        h("thead", h("tr", ["Дата", "Що", "Результат", "Час", "Сер. на завдання", "⚡", "👀", ""].map((x) => h(x ? "th" : "th.noprint", x)))),
        h("tbody", at.slice(0, 25).map((a) => h("tr", h("td", fmtDate(a.end)), h("td", what(a)), h("td", `${a.pct}% (${a.correct}/${a.total})`), h("td.mono", `${Math.round(a.durSec / 60)} хв`), h("td.mono", `${num(a.avgSec)} с`), h("td", a.flagged ? "⚡" : ""), h("td", { title: awayDetail(a) }, a.leaves ? `${a.leaves} · ${awayFmt(a.awaySec)}` : ""), h("td.noprint", h("button.btn.btn--small", { onclick: () => openWork(a) }, "📄 Робота")))))))),
      h("footer.report__foot", "Дослівно · Українська мова 5 клас · за підручником А. Онатій, Т. Ткачук · Створено Вадимом Куликом")),
  ];
}
const openDetail = (uid, topic, level) => { focusDetail(uid, topic, level); tab = "detail"; draw(); scrollTo(0, 0); };
const topicByShort = (s) => ready().find((t) => shortTitle(t) === s)?.id;

// ---------- Налаштування ----------
// 🎃 Квест «Таємна кімната»: хто відкрив скрині, скидання
function questCard() {
  return h("section.card", h("h2", "🎃 Квест «Таємна кімната» (3D-школа)"),
    h("p.note", `Вхід — світний портал на правій стіні холу (лише коли ввімкнено Геловін). У кожного класу свій квест. ${QUEST.intro} Чарівне слово: «${QUEST.word.toUpperCase()}». Нагорода кожному учаснику: 150 🪙 і значок «Таємна кімната».`),
    CLASSES.map((cls) => questClassBox(cls)));
}
// 🎄 Новорічний квест «Зірка для ялинки»
function nyQuestCard() {
  return h("section.card", h("h2", "🎄 Новорічний квест «Зірка для ялинки» (3D-школа)"),
    h("p.note", `Ялинка стоїть у фонтані на площі перед школою (лише коли ввімкнено Новий рік). У кожного класу свій квест. ${NYQ.intro} Чарівне слово: «${NYQ.word.toUpperCase()}». Нагорода кожному учаснику: 200 🪙, 80 досвіду й значок «Зірка для ялинки».`),
    CLASSES.map((cls) => questClassBox(cls, NYQ, nyQuestId, "Подарунки", "Хуртовини")));
}
function questClassBox(cls, Q = QUEST, qid = questId, what = "Скрині", foes = "Боси Темряви") {
  const QUEST = Q, QID = qid(cls);
  const box = h("div", h("p.note", "Завантаження…"));
  const fill = async () => {
    const q = (await read(`quest/${QID}`)) || {}, S = q.stations || {}, D = q.bosses || {};
    box.replaceChildren(
      h("h3", `Клас ${cls}`),
      h("p", q.done ? `✅ Квест виконано: чарівне слово промовив(-ла) ${q.done.name} (${fmtDate(q.done.at)} ${fmtTime(q.done.at)}).` : `${what} відкрито: ${Object.keys(S).length} з 6.`),
      h("ul", QUEST.stations.map((st) => h("li", `${st.icon} ${st.name} (${st.topic}) — літера «${st.letter.toUpperCase()}»: `, S[st.id] ? h("b", S[st.id].name) : h("span.note", "ще не відкрито")))),
      h("p.note", `${foes}: ` + QUEST.bosses.map((b) => `${b.name} — ${Math.max(0, b.hp - (D[b.id]?.dmg || 0))}/${b.hp}`).join(" · ")),
      h("div.row.gap", h("button.btn.btn--small", { onclick: fill }, "↻ Оновити"),
        h("button.btn.btn--small", { onclick: async () => { if (await confirmBox(`Перезапустити квест для класу ${cls}? ${what} знову закриються, ${foes.toLowerCase()} відновлять сили, і клас зможе пройти квест заново (нагороду отримають ще раз).`)) { await remove(r(`quest/${QID}`)); toast(`Квест для ${cls} перезапущено`); fill(); } } }, `🔄 Перезапустити квест для ${cls}`)));
  };
  fill();
  return box;
}

// Видалення учня: знімаємо з входу, рейтингу й 3D-школи, позначаємо профіль видаленим
async function deleteStudent(id, u) {
  const who = u.nick && u.nick !== u.name ? `${u.name} (${u.nick})` : u.name;
  if (!(await confirmBox(`Видалити учня ${who}, клас ${u.cls}? Він зникне зі списку входу, рейтингу, кабінету й Google Таблиці, а якщо зараз на сайті — вийде з профілю. Відновити можна в цьому ж розділі.`, "Видалити"))) return;
  try {
    await update(ref(db), { [`users/${id}/deleted`]: Date.now(), [`roster/${u.cls}/${id}`]: null, [`public/${id}`]: null });
    toast(`Учня ${who} видалено`); await load(); draw();
  } catch (e) { toast(errText(e), "warn"); }
}
async function restoreStudent(id, u) {
  try {
    await update(ref(db), { [`users/${id}/deleted`]: null, [`roster/${u.cls}/${id}`]: { name: u.nick, login: u.login }, [`public/${id}`]: { name: u.nick, cls: u.cls, xp: u.xp || 0, avatar: u.avatar || null } });
    toast(`Учня ${u.name} відновлено`); await load(); draw();
  } catch (e) { toast(errText(e), "warn"); }
}
function deletedBox() {
  const list = Object.entries(data.deleted || {}).filter(([, u]) => cls === "all" || u.cls === cls);
  if (!list.length) return null;
  return h("details.deleted", h("summary", `Видалені учні (${list.length})`),
    h("div.tablewrap", h("table.tbl", h("thead", h("tr", ["Учень", "Нікнейм", "Клас", "Видалено", ""].map((x) => h("th", x)))),
      h("tbody", list.map(([id, u]) => h("tr", h("td", u.name), h("td", u.nick), h("td", u.cls), h("td.note", `${fmtDate(u.deleted)} ${fmtTime(u.deleted)}`),
        h("td", h("button.btn.btn--small", { onclick: () => restoreStudent(id, u) }, "Відновити"))))))));
}

const nickNote = (u) => (u.realName && u.nick !== u.name ? h("div.note", `нікнейм: ${u.nick}`) : null);

// Справжні імена: учень сам обирає нікнейм, а вчитель вписує, як його звати насправді
function namesCard() {
  const st = students();
  const rows = st.map(([id, u]) => {
    const inp = h("input.input.input--small", { value: u.realName || "", placeholder: "Прізвище та ім’я", maxlength: 60 });
    const save = async () => {
      const v = inp.value.trim().replace(/\s+/g, " ");
      try { await write(`users/${id}/realName`, v || null); toast(v ? `Збережено: ${v}` : "Справжнє ім’я прибрано"); await load(); draw(); } catch (e) { toast(errText(e), "warn"); }
    };
    inp.addEventListener("keydown", (e) => e.key === "Enter" && save());
    return h("tr", h("td", u.cls), h("td", u.nick), h("td", inp), h("td", h("button.btn.btn--small", { onclick: save }, "Зберегти")));
  });
  return h("section.card", h("h2", "Справжні імена учнів"),
    h("p.note", "Учні входять під нікнеймом, який обрали самі, і бачать саме його. У кабінеті, звітах і Google Таблиці показується справжнє ім’я, якщо ти його вписав."),
    st.length ? h("div.tablewrap", h("table.tbl", h("thead", h("tr", ["Клас", "Нікнейм", "Справжнє ім’я", ""].map((c) => h("th", c)))), h("tbody", rows))) : h("p.note", "Учнів ще немає."));
}

function settingsView() {
  const s = data.settings;
  const save = async (path, val, msg = "Збережено") => { try { await write(`settings/${path}`, val); await load(); draw(); toast(msg); } catch (e) { toast(errText(e), "warn"); } };
  const sw = (on, fn, label) => h("label.switch", h("input", { type: "checkbox", checked: on, onchange: (e) => fn(e.target.checked) }), h("span"), label);
  const st = students();
  return [
    h("section.card", h("h2", "💬 3D-школа і рейтинг"),
      sw(halloweenOn(s), (v) => save("halloween", v, v ? "🎃 Геловін у 3D-школі увімкнено" : "Геловін вимкнено"), "🎃 Геловін: прикраси в 3D-школі й вкладка геловінських речей у магазині (сам вмикається 15.10–10.11)"),
      sw(winterOn(s), (v) => save("winter", v, v ? "❄️ Зиму в 3D-школі увімкнено" : "Зиму вимкнено"), "❄️ Зима в 3D-школі: сніг, ялинки, олені, сніжки, замерзлі озера (сама вмикається 10.11–28.02)"),
      sw(christmasOn(s), (v) => save("christmas", v, v ? "🎄 Різдвяні речі в магазині увімкнено" : "Різдво вимкнено"), "🎄 Різдво: вкладка різдвяних речей у магазині, Грінч і сани Санти з оленями (саме вмикається 1.12–20.01)"),
      sw(newYearOn(s), (v) => save("newyear", v, v ? "🎆 Новий рік увімкнено" : "Новий рік вимкнено"), "🎆 Новий рік: привітання й подарунок 1000 🪙 на головній (кожен учень отримує один раз), новорічний квест у 3D-школі (сам вмикається 25.12–14.01)"),
      sw(s.chatEnabled === true, (v) => save("chatEnabled", v, v ? "Чат увімкнено" : "Чат вимкнено"), "Дозволити учням писати в чат у 3D-школі"),
      h("p.note", "Готові фрази й емоції працюють завжди. Вільний чат — лише коли ти дозволиш. Нецензурні слова автоматично замінюються на ***."),
      h("button.btn.btn--small", { onclick: async () => { if (await confirmBox("Очистити всю історію чату?")) { await remove(r("chat")); toast("Чат очищено"); } } }, "🧹 Очистити чат"),
      sw(s.leaderboard === true, (v) => save("leaderboard", v), "Показувати рейтинг класу (п’ятірка лідерів, інші бачать лише своє місце)")),
    namesCard(),
    nyQuestCard(),
    questCard(),
    h("section.card", h("h2", "📋 Моніторингові роботи"),
      h("p.note", "Відкрий роботу — учні побачать її на головній. Завдання беруться з усіх готових тем розділу (до 25 штук)."),
      sw(s.monitoring?.diag?.open === true, (v) => save("monitoring/diag/open", v), "Вхідна діагностика (з усіх готових тем)"),
      SECTIONS.map((x) => sw(s.monitoring?.[x.id]?.open === true, (v) => save(`monitoring/${x.id}/open`, v), `Розділ ${x.n}. ${x.title}`)),
      h("h3", "За темами (складні, без підказок)"),
      h("p.note", "Кожна робота закрита, доки ти її не відкриєш. Учні побачать її на головній і на сторінці теми. Переглянути завдання можна у вкладці «📖 Завдання»."),
      TOPICS.filter((t) => t.ready).flatMap((t) => monWorks(t.id).map((w) => sw(s.monitoring?.[`t_${w.id}`]?.open === true, (v) => save(`monitoring/t_${w.id}/open`, v), shortTitle(t) + (w.n > 1 ? ` · варіант ${w.n}` : "")))),
      h("h3", "З цілого розділу (складні, без підказок)"),
      h("p.note", "Окрема робота з усіх тем розділу. Відкривається для вибраних класів: учні побачать її на головній і на сторінках тем розділу."),
      MON_SECTION.map((w) => {
        const sec = SECTIONS.find((x) => x.id === w.s), cur = s.monitoring?.[`r_${w.id}`]?.cls || {};
        const set = (c, v) => { const cl = { ...cur, [c]: v || null }; const any = CLASSES.some((k) => cl[k]); return save(`monitoring/r_${w.id}`, any ? { open: true, cls: cl } : null); };
        return CLASSES.map((c) => sw(!!cur[c], (v) => set(c, v), `Розділ ${sec.n}. ${sec.title} — клас ${c}`));
      })),
    selfdevCard(s, save),
    h("section.card", h("h2", "📌 Теми: відкрити, закрити, задати як завдання із саморозвитку з дедлайном"),
      h("div.tablewrap", h("table.tbl",
        h("thead", h("tr", ["Тема", "Готова", "Відкрита", "Завдання із саморозвитку", "Дедлайн"].map((x) => h("th", x)))),
        h("tbody", TOPICS.map((t) => {
          const ts = s.topics?.[t.id] || {};
          return h("tr", h("td", shortTitle(t)), h("td.center", t.ready ? "✅" : "—"),
            h("td.center", h("input", { type: "checkbox", checked: !ts.closed, onchange: (e) => save(`topics/${t.id}/closed`, !e.target.checked) })),
            h("td.center", h("input", { type: "checkbox", checked: !!ts.assigned, onchange: (e) => save(`topics/${t.id}/assigned`, e.target.checked) })),
            h("td", h("input.input.input--small", { type: "date", value: ts.deadline || "", onchange: (e) => save(`topics/${t.id}/deadline`, e.target.value || null) })));
        }))))),
    h("section.card", h("h2", "Учні та PIN-коди"),
      h("p.note", "Якщо учень забув PIN, подивись його тут. Учень може змінити PIN у своєму профілі. «Видалити» прибирає учня зі входу, рейтингу, кабінету й Google Таблиці; його можна відновити нижче."),
      h("div.tablewrap", h("table.tbl",
        h("thead", h("tr", ["Учень", "Клас", "PIN", "Монети", ""].map((x) => h("th", x)))),
        h("tbody", st.map(([id, u]) => {
          const pinCell = h("td.mono", h("button.btn.btn--small", { onclick: () => pinCell.replaceChildren(data.pins[id] || "—") }, "показати"));
          const coinCell = h("td.mono", u.coins || 0);
          return h("tr", h("td", u.name), h("td", u.cls), pinCell, coinCell,
            h("td", h("div.row.gap", h("button.btn.btn--small", { onclick: () => giftCoins(id, u, coinCell) }, "🎁 Подарувати"),
              h("button.btn.btn--small.btn--danger", { onclick: () => deleteStudent(id, u) }, "Видалити"))));
        })))),
      deletedBox()),
  ];
}

// 🎁 Учитель дарує учневі монети (атомарно, щоб не загубити покупки учня в цю ж мить)
function giftCoins(id, u, cell) {
  const amount = h("input.input", { type: "number", min: 1, max: 1000, value: 50 });
  const note = h("input.input", { type: "text", maxlength: 60, placeholder: "За що? Наприклад: «За активність на уроці» (необов’язково)" });
  const close = modal(h("div",
    h("h2", `🎁 Монети для: ${u.name}`),
    h("p.note", "Учень побачить повідомлення про подарунок, щойно відкриє сайт."),
    h("label", h("b", "Скільки монет (1–1000)"), amount), h("label", h("b", "Підпис"), note),
    h("div.row.gap", h("button.btn.btn--primary", { onclick: send }, "Подарувати"), h("button.btn", { onclick: () => close() }, "Скасувати"))));
  async function send() {
    const n = Math.round(+amount.value);
    if (!(n >= 1 && n <= 1000)) return toast("Введи число від 1 до 1000", "warn");
    try {
      const res = await runTransaction(r(`users/${id}/coins`), (c) => (c || 0) + n);
      await update(r(`users/${id}`), { gift: { n, note: note.value.trim().slice(0, 60), at: Date.now() } });
      const now = res.snapshot.val();
      if (data.users[id]) data.users[id].coins = now;
      cell.textContent = now; close(); toast(`🎁 ${u.name}: +${n} 🪙 (тепер ${now})`, "win");
    } catch (e) { toast("Не вдалося подарувати: " + errText(e), "warn", 5000); }
  }
}
