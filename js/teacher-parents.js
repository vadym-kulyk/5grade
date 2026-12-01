// 👪 «Для батьків»: яскравий звіт про одного учня — 3D-персонаж, досягнення, сильні сторони, прогрес за темами.
import { h, fmtDate, num, wordmark } from "./ui.js";
import { LEVELS_PER_TOPIC, TASKS_PER_LEVEL, HARD_ICON } from "./config.js";
import { SECTIONS, TOPICS, shortTitle } from "../content/index.js";
import { rankOf, topicPct, BADGES, diamondsOf } from "./game.js";

const DAY = 864e5;
const medal = (v) => (v === 100 ? "🥇" : v >= 80 ? "🥈" : v >= 60 ? "🥉" : v > 0 ? "🌱" : "");
const tone = (v) => (v >= 80 ? "good" : v >= 60 ? "ok" : v > 0 ? "start" : "none");
const durText = (sec) => { const m = Math.round(sec / 60); return m < 60 ? `${m} хв` : `${Math.floor(m / 60)} год ${m % 60} хв`; };
// 1 день · 2 дні · 5 днів
const pl = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return `${n} ${a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many}`; };
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

export function parentsView({ students, data, getId, setId, redraw }) {
  const st = students();
  let id = getId();
  if (!id || !data.users[id]) { id = st[0]?.[0]; setId(id); }
  if (!id) return h("p.card", "Учнів ще немає.");
  const u = data.users[id], p = data.progress[id] || {};
  const at = data.attempts.filter((a) => a.uid === id);
  const done = at.filter((a) => !a.unfinished);
  const rk = rankOf(u.xp);

  // ---- Підсумки ----
  const topics = TOPICS.filter((t) => t.ready);
  const pcts = topics.map((t) => ({ t, v: topicPct(p[t.id]) }));
  const started = pcts.filter((x) => x.v > 0);
  const full = pcts.filter((x) => x.v === 100);
  const answers = done.flatMap((a) => a.answers || []);
  const right = answers.filter((a) => a.ok).length;
  const acc = answers.length ? Math.round((right / answers.length) * 100) : 0;
  const levelsDone = Object.values(p).reduce((s, t) => s + Object.values(t?.levels || {}).filter((L) => (L?.best || 0) > 0).length, 0);
  const diamonds = diamondsOf(p);
  const hardTried = done.filter((a) => a.variant === "hard").length;
  const timeSec = at.reduce((s, a) => s + (a.durSec || 0), 0);
  const days = new Set(at.map((a) => dayKey(a.end))).size;
  const mon = {};
  done.filter((a) => a.type === "monitoring").forEach((a) => { const m = (mon[a.monitoringId] ||= { title: a.topicTitle, best: 0, n: 0 }); m.best = Math.max(m.best, a.pct); m.n++; });
  const monList = Object.values(mon).sort((a, b) => b.best - a.best);
  const badges = BADGES.filter((b) => u.badges?.[b.id]);

  // ---- Сильні сторони (лише позитив, із даних) ----
  const strengths = [];
  const best = [...started].sort((a, b) => b.v - a.v).slice(0, 3);
  if (best.length) strengths.push(["🏆", "Найкраще вдається", best.map((x) => `${shortTitle(x.t)} — ${x.v} %`).join(" · ")]);
  if (acc >= 70 && answers.length >= 20) strengths.push(["🎯", "Уважність", `${acc} % відповідей правильні (з ${num(answers.length)})`]);
  if (full.length) strengths.push(["💯", "Теми на відмінно", `на 100 % пройдено: ${pl(full.length, "тема", "теми", "тем")}`]);
  if (diamonds) strengths.push(["💎", "Не боїться складного", `складніші рівні на 10 з 10: ${diamonds}`]);
  else if (hardTried) strengths.push(["💎", "Пробує складніше", `спроб складніших рівнів: ${hardTried}`]);
  if ((u.streak?.best || 0) >= 3) strengths.push(["🔥", "Наполегливість", `навчання ${pl(u.streak.best, "день", "дні", "днів")} поспіль`]);
  if (days >= 5) strengths.push(["📅", "Регулярність", `днів із заняттями: ${days}`]);
  if (u.reviewFixed) strengths.push(["🛠️", "Працює над помилками", `виправлених помилок: ${u.reviewFixed}`]);
  if (monList.some((m) => m.best >= 80)) strengths.push(["📋", "Моніторингові роботи", monList.filter((m) => m.best >= 80).map((m) => `${short(m.title)} — ${m.best} %`).slice(0, 2).join(" · ")]);
  if (!strengths.length) strengths.push(["🌱", "Гарний старт", "дитина тільки починає — попереду багато цікавого!"]);
  const grow = started.filter((x) => x.v < 60).sort((a, b) => a.v - b.v).slice(0, 3);

  // ---- Календар активності: 10 тижнів ----
  const perDay = {};
  at.forEach((a) => { const k = dayKey(a.end); perDay[k] = (perDay[k] || 0) + (a.answers?.length || 0); });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const startDay = new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY - 9 * 7 * DAY); // понеділок 10 тижнів тому
  const cells = [];
  for (let t = startDay.getTime(); t <= today.getTime(); t += DAY) { const n = perDay[dayKey(t)] || 0; cells.push(h(`i.pr-cal__d.l${n === 0 ? 0 : n < 10 ? 1 : n < 25 ? 2 : n < 50 ? 3 : 4}`, { title: `${fmtDate(t)}: ${n} завдань`, style: { "--k": cells.length } })); }

  // ---- 3D-персонаж (three.js підвантажуємо лише тут) ----
  const av = h("div.pr-hero__av", h("div.pr-hero__avph", "🧑‍🎓"));
  import("./avatar.js").then((m) => av.isConnected !== false && m.avatarPreview(av, m.fullAvatar(u.avatar), { size: innerWidth < 700 ? 220 : 300 })).catch(() => {});

  const kpi = (ic, val, label, cls = "") => h(`div.pr-kpi${cls}`, h("span.pr-kpi__i", ic), h("b.pr-kpi__v", { "data-to": val }, "0"), h("span.pr-kpi__l", label));
  const root = h("article.pr",
    h("div.pr-tools.noprint",
      h("select.select", { onchange: (e) => { setId(e.target.value); redraw(); } }, st.map(([sid, x]) => h("option", { value: sid, selected: sid === id }, `${x.name} (${x.cls})`))),
      h("button.btn.btn--primary", { onclick: () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.().catch(() => {})) }, "🖥️ На весь екран"),
      h("button.btn", { onclick: () => print() }, "🖨️ Зберегти PDF")),
    // Шапка з персонажем
    h("header.pr-hero",
      h("div.pr-hero__bg", h("i"), h("i"), h("i")),
      av,
      h("div.pr-hero__who",
        h("div.pr-hero__kicker", "Українська мова · 5 клас · ", fmtDate(Date.now())),
        h("h1", u.name),
        h("div.pr-hero__cls", `Клас ${u.cls}`),
        h("div.pr-rank",
          h("span.pr-rank__i", rk.icon),
          h("div", h("b", rk.title), h("div.pr-rank__bar", h("i", { style: { "--w": `${rk.toNext}%` } })),
            h("small", rk.next ? `шлях до звання «${rk.next.title}»: ${rk.toNext} %` : "найвище звання!"))),
        h("div.pr-hero__coins", h("span", "🪙"), h("b", { "data-to": u.coins || 0 }, "0"), h("small", "монет зароблено навчанням")))),
    // Плитки
    h("section.pr-kpis",
      kpi("⭐", u.xp || 0, "досвіду", ".c1"), kpi("✅", right, "правильних відповідей", ".c2"), kpi("📚", levelsDone, `рівнів пройдено (з ${topics.length * LEVELS_PER_TOPIC})`, ".c3"),
      kpi("💯", full.length, "тем на 100 %", ".c4"), kpi(HARD_ICON, diamonds, "складніших рівнів на 10/10", ".c5"), kpi("📋", monList.length, "моніторингових робіт", ".c6"),
      kpi("🔥", u.streak?.best || 0, "рекорд: днів поспіль", ".c7"), h("div.pr-kpi.c8", h("span.pr-kpi__i", "⏱️"), h("b.pr-kpi__v", durText(timeSec)), h("span.pr-kpi__l", `навчання · ${pl(days, "день", "дні", "днів")}`))),
    // Сильні сторони
    h("section.pr-card.pr-strong", h("h2", "🌟 Сильні сторони"),
      h("div.pr-strong__grid", strengths.map(([ic, t, d], i) => h("div.pr-strong__it", { style: { "--i": i } }, h("span", ic), h("div", h("b", t), h("p", d)))))),
    // Активність
    h("section.pr-card", h("h2", "📅 Як часто дитина займається"),
      h("p.note", "Кожна клітинка — день (останні 10 тижнів). Що яскравіша, то більше завдань того дня."),
      h("div.pr-cal", h("div.pr-cal__w", ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"].map((d) => h("span", d))), h("div.pr-cal__g", cells)),
      h("div.pr-cal__legend", "менше ", [0, 1, 2, 3, 4].map((l) => h(`i.pr-cal__d.l${l}`)), " більше")),
    // Теми
    h("section.pr-card", h("h2", "📚 Прогрес за темами"),
      h("p.note", "🥇 100 % · 🥈 80 %+ · 🥉 60 %+ · 🌱 розпочато · 💎 — складніший рівень на 10 з 10"),
      SECTIONS.map((s) => {
        const all = pcts.filter((x) => x.t.s === s.id), list = all.filter((x) => x.v > 0), later = all.filter((x) => x.v === 0);
        if (!all.length) return null;
        return h("div.pr-sec", h("h3", { style: { "--c": s.color } }, s.title, h("small", ` · розпочато ${list.length} з ${all.length}`)),
          list.map(({ t, v }, i) => {
            const dm = Object.values(p[t.id]?.levels || {}).filter((L) => L?.bh === TASKS_PER_LEVEL).length;
            return h(`div.pr-topic.${tone(v)}`, { style: { "--i": i } },
              h("span.pr-topic__m", medal(v) || "·"), h("span.pr-topic__t", shortTitle(t)),
              h("div.pr-topic__bar", h("i", { style: { "--w": `${v}%` } })), h("b", `${v} %`), h("span.pr-topic__d", dm ? `${HARD_ICON}×${dm}` : ""));
          }),
          later.length ? h("p.pr-later", "⏳ Ще попереду: ", later.map((x) => shortTitle(x.t)).join(", ")) : null);
      })),
    // Моніторинги
    monList.length ? h("section.pr-card", h("h2", "📋 Моніторингові роботи"),
      h("div.pr-mon", monList.map((m) => h(`div.pr-mon__it.${tone(m.best)}`, h("b", `${m.best} %`), h("span", short(m.title)), h("small", `спроб: ${m.n}`))))) : null,
    // Значки
    h("section.pr-card", h("h2", `🏅 Значки: ${badges.length} з ${BADGES.length}`),
      badges.length ? h("div.pr-badges", badges.map((b, i) => h("div.pr-badge", { style: { "--i": i }, title: b.text }, h("span", b.icon), h("b", b.title)))) : h("p.note", "Перші значки вже близько!")),
    // Що підтягнути — м’яко
    grow.length ? h("section.pr-card.pr-grow", h("h2", "🌱 Що підтягнемо разом"),
      h("p", "Ці теми вже розпочато — трохи практики, і буде результат:"),
      h("ul", grow.map((x) => h("li", h("b", shortTitle(x.t)), ` — зараз ${x.v} %`)))) : null,
    h("footer.pr-foot", wordmark(), h("span", "Платформа «Дослівно» · звіт сформовано ", fmtDate(Date.now()))));

  // Лічильники «накручуються», смужки заповнюються — коли звіт на екрані
  requestAnimationFrame(() => {
    root.classList.add("on");
    root.querySelectorAll("[data-to]").forEach((el) => {
      const to = +el.dataset.to || 0, t0 = performance.now(), D = 1400;
      const step = (now) => { const k = Math.min(1, (now - t0) / D), e = 1 - (1 - k) ** 3; el.textContent = num(Math.round(to * e)); if (k < 1 && el.isConnected) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  });
  return root;
}

function short(title = "") { return title.replace(/^Моніторингова робота:\s*/, ""); }
