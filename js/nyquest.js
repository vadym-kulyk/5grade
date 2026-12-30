// 🎄 Новорічний квест «Зірка для ялинки» на подвір’ї 3D-школи: спільний квест класу.
// Ялинка стоїть у фонтані на центральній площі. 6 подарунків розкидано світом (один — на вершині великої гірки):
// кожен — 3 завдання поспіль без помилок, нагорода — літера. Три снігові боси Хуртовини розвіюються сніжками.
// Із шести літер клас складає чарівне слово й промовляє його біля ялинки — на ній засвічується зірка й салют.
import * as THREE from "three";
import { h, toast, modal, shuffle } from "./ui.js";
import { r, ref, db, onValue, off, set, update, runTransaction, errText } from "./fb.js";
import { renderTask, kindLabel } from "./quiz.js";
import { state, awardBadges } from "./store.js";
import { QUEST, questId } from "../content/quest/newyear.js";

const T = { x: 0, z: 58, y: 0.7 }; // ялинка в чаші фонтану
const REWARD = { coins: 200, xp: 80 };
const ONE_PER = 120000; // другий подарунок тому самому учневі — через 2 хв
const GIFT_COLORS = ["#e63946", "#2a9d8f", "#f4a261", "#8e5cf0", "#2f80ed", "#ff6fae"];

const tex = (w, hh, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = hh; draw(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const label = (lines, { w = 512, hgt = 128, bg = "rgba(16,40,72,.85)", fg = "#e8f4ff", font = "bold 40px Fixel Text, sans-serif", k = 1 } = {}) => {
  const t = tex(w, hgt, (g) => { g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, hgt - 8, 28); g.fill(); g.fillStyle = fg; g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; [].concat(lines).forEach((l, i, a) => g.fillText(l, w / 2, hgt / 2 + (i - (a.length - 1) / 2) * 46)); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set((w / 200) * k, (hgt / 200) * k, 1); return s;
};
const ballLetter = (ch, col) => { const t = tex(128, 128, (g) => { g.fillStyle = col; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill(); g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.arc(44, 42, 16, 0, Math.PI * 2); g.fill(); g.fillStyle = "#fff"; g.font = "900 70px Fixel Display, Fixel Text, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(ch, 64, 70); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(1.1, 1.1, 1); return s; };

export function setupNyQuest({ scene, uid }) {
  const QID = questId(state.user?.cls); // свій квест у кожного класу
  const L = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const B = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
  const anim = [];

  // ---------- Ялинка класу ----------
  const tree = new THREE.Group(); tree.position.set(T.x, T.y, T.z); scene.add(tree);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.2, 10), L("#6b4426")); trunk.position.y = 0.6; tree.add(trunk);
  const green = L("#1f7a3a");
  [[2.9, 3, 1.1], [2.4, 2.8, 2.7], [1.9, 2.6, 4.2], [1.4, 2.3, 5.6], [0.9, 2, 6.9]].forEach(([rad, hh, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(rad, hh, 14), green); c.position.y = y + hh / 2 - 0.4; tree.add(c); });
  // Гірлянда: спіраль вогників (світиться, коли Хуртовину розвіяно)
  const lampGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const lamps = Array.from({ length: 56 }, (_, k) => {
    const f = k / 56, y = 1.1 + f * 7, rad = 2.85 * (1 - f * 0.85) + 0.1, a = f * Math.PI * 9;
    const m = new THREE.Mesh(lampGeo, B("#4a5560")); m.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad); tree.add(m);
    return { m, col: new THREE.Color(["#ff4d4d", "#ffd54a", "#4dd2ff", "#7dff7a", "#ff7ae0"][k % 5]), ph: k * 0.7 };
  });
  // Зірка на верхівці
  const starShape = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? 0.32 : 0.75; (k ? starShape.lineTo : starShape.moveTo).call(starShape, Math.cos(a) * rr, Math.sin(a) * rr); }
  const starM = B("#6d6a5a");
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.18, bevelEnabled: false }), starM);
  star.position.set(0, 9.2, -0.09); tree.add(star);
  const starLight = new THREE.PointLight(0xffd54a, 0, 30, 1.2); starLight.position.set(T.x, T.y + 9.2, T.z); scene.add(starLight);
  const treeTitle = label(["🎄 Ялинка класу", "тут промовляють чарівне слово"], { w: 600, hgt: 140, k: 1.1 }); treeTitle.position.set(T.x, T.y + 11.2, T.z); scene.add(treeTitle);
  // Літери-кульки на ялинці (з’являються, коли відкрито подарунок)
  const balls = QUEST.stations.map((st, i) => {
    const a = (i / 6) * Math.PI * 2 + 0.4, y = 2 + (i % 3) * 1.8, rad = 2.6 - (i % 3) * 0.55;
    const s = ballLetter(st.letter.toUpperCase(), GIFT_COLORS[i]); s.position.set(T.x + Math.cos(a) * rad, T.y + y, T.z + Math.sin(a) * rad); s.visible = false; scene.add(s); return s;
  });
  anim.push((t) => { star.rotation.y = t * 0.8; });

  // ---------- Подарунки по світу ----------
  const gifts = QUEST.stations.map((st, i) => {
    const gy = st.y || 0, col = GIFT_COLORS[i];
    const g = new THREE.Group();
    const boxM = L(col), ribM = L("#ffe08a", { emissive: "#3a2a00" });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1, 0.8, 1), boxM); base.position.y = 0.4; g.add(base);
    for (const [w, d] of [[0.16, 1.02], [1.02, 0.16]]) { const rb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.82, d), ribM); rb.position.y = 0.4; g.add(rb); }
    const lid = new THREE.Group(); lid.position.y = 0.8; g.add(lid);
    const lidM = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 1.12), boxM); lidM.position.y = 0.11; lid.add(lidM);
    for (const a of [0.7, -0.7]) { const bow = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.06, 6, 12), ribM); bow.position.set(a * 0.25, 0.33, 0); bow.rotation.y = Math.PI / 2; bow.rotation.x = a; lid.add(bow); }
    g.position.set(st.x, gy, st.z); scene.add(g);
    // Промінь світла над подарунком — видно здалеку
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 40, 8, 1, true), B(col, { transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(st.x, gy + 20, st.z); scene.add(beam);
    const name = label([`${st.icon} ${st.name}`, st.topic], { w: 640, hgt: 140, k: 0.95 }); name.position.set(st.x, gy + 2, st.z); scene.add(name);
    const letter = ballLetter(st.letter.toUpperCase(), col); letter.position.set(st.x, gy + 3, st.z); letter.visible = false; scene.add(letter);
    return { st, gy, lid, name, letter, beam, solved: null };
  });
  anim.push((t) => gifts.forEach((c, i) => {
    if (c.solved) { c.letter.position.y = c.gy + 3 + Math.sin(t * 2 + i) * 0.12; c.lid.position.y += (1.5 - c.lid.position.y) * 0.08; c.lid.rotation.z += (0.5 - c.lid.rotation.z) * 0.08; }
    else c.beam.material.opacity = 0.2 + Math.sin(t * 2 + i) * 0.08;
  }));

  // ---------- Снігові боси Хуртовини ----------
  const hpBar = (name, left, max) => tex(512, 120, (g) => {
    g.fillStyle = "rgba(10,24,44,.85)"; g.beginPath(); g.roundRect(4, 4, 504, 112, 24); g.fill();
    g.fillStyle = "#cfe8ff"; g.font = "bold 34px Fixel Text, sans-serif"; g.textAlign = "center"; g.fillText(left > 0 ? name : `${name} — розвіяна!`, 256, 46);
    g.fillStyle = "#24405e"; g.fillRect(40, 70, 432, 26); g.fillStyle = left > 0 ? "#4dc3ff" : "#ffd54a"; g.fillRect(40, 70, 432 * Math.max(0, left) / max, 26);
    g.fillStyle = "#fff"; g.font = "bold 22px Fixel Text, sans-serif"; g.fillText(`${Math.max(0, left)} / ${max}`, 256, 91);
  });
  const cloudM = new THREE.MeshLambertMaterial({ color: "#dfefff", emissive: "#203a55" });
  const flashM = new THREE.MeshBasicMaterial({ color: "#fff6c9" });
  const bosses = QUEST.bosses.map((b, i) => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 18, 12), cloudM); g.add(core);
    const puffs = Array.from({ length: 7 }, (_, k) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.45 + (k % 3) * 0.12, 10, 8), cloudM); g.add(m); return m; });
    for (const x of [-0.3, 0.3]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8).scale(1.4, 0.7, 0.5), B("#173a7a")); e.position.set(x, 0.15, 0.86); g.add(e); }
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.05), B("#173a7a")); brow.position.set(0, 0.36, 0.86); g.add(brow);
    const bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpBar(b.name, b.hp, b.hp), transparent: true, depthWrite: false })); bar.scale.set(2.6, 0.6, 1); bar.position.y = 1.7; g.add(bar);
    const bx = T.x + b.dx, bz = T.z + b.dz;
    g.position.set(bx, b.y, bz); g.scale.setScalar(1.3); scene.add(g);
    return { ...b, x: bx, z: bz, g, core, puffs, bar, left: b.hp, hit: 0, ph: i * 2.1 };
  });
  anim.push((t) => bosses.forEach((b) => {
    if (b.left <= 0) { b.g.visible = b.hit > 0; if (b.hit > 0) { b.hit -= 0.03; b.g.scale.setScalar(1.3 + (1 - b.hit) * 2.5); } return; }
    b.g.position.set(b.x + Math.cos(t * 0.35 + b.ph) * 3, b.y + Math.sin(t * 1.3 + b.ph) * 0.35, b.z + Math.sin(t * 0.35 + b.ph) * 2.2);
    b.g.rotation.y = Math.sin(t * 0.7 + b.ph) * 0.5;
    b.puffs.forEach((m, k) => { const a = t * (0.8 + k * 0.07) + k; m.position.set(Math.cos(a) * 0.85, Math.sin(a * 1.3) * 0.45, Math.sin(a) * 0.85); });
    if (b.hit > 0) { b.hit -= 0.06; b.core.material = b.hit > 0 ? flashM : cloudM; }
  }));
  const bossesDown = () => bosses.every((b) => b.left <= 0);

  // Влучання сніжкою: true — сніжка зникає. Урон рахуємо лише для власних сніжок.
  function snowHit(x, y, z, owner) {
    for (const b of bosses) {
      if (b.left <= 0) continue;
      if (b.g.position.distanceTo(new THREE.Vector3(x, y, z)) > 1.6) continue;
      b.hit = 1;
      if (owner === uid) {
        runTransaction(r(`quest/${QID}/bosses/${b.id}/dmg`), (v) => ((v || 0) >= b.hp ? undefined : (v || 0) + 1))
          .then(() => set(r(`quest/${QID}/players/${uid}`), true))
          .catch((e) => toast(/permission/i.test(e?.message || e?.code || "") ? "База ще не готова до квесту: учитель має опублікувати нові правила бази даних." : errText(e), "warn", 6000));
      }
      return true;
    }
    return false;
  }

  // ---------- Салют, коли квест виконано ----------
  const sparkGeo = new THREE.SphereGeometry(0.12, 6, 4);
  const sparks = [];
  let fwT = 0;
  function firework(t) {
    if (t < fwT) return; fwT = t + 1.1;
    const c = new THREE.Vector3(T.x + (Math.random() - 0.5) * 16, 16 + Math.random() * 6, T.z + (Math.random() - 0.5) * 16);
    const m = B(["#ff4d4d", "#ffd54a", "#4dd2ff", "#7dff7a", "#ff7ae0"][(Math.random() * 5) | 0]);
    for (let k = 0; k < 28; k++) {
      const s = new THREE.Mesh(sparkGeo, m); s.position.copy(c); scene.add(s);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(6 + Math.random() * 2);
      sparks.push({ s, v, life: 1.4 });
    }
  }
  let lastT = 0;
  anim.push((t) => {
    const dt = Math.min(0.05, t - lastT); lastT = t;
    for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.v.y -= 4 * dt; p.s.position.addScaledVector(p.v, dt); p.life -= dt; p.s.scale.setScalar(Math.max(0.1, p.life)); if (p.life <= 0) { scene.remove(p.s); sparks.splice(i, 1); } }
    if (qs.done) firework(t);
    const on = bossesDown();
    lamps.forEach((l) => { if (on) l.m.material.color.copy(l.col).multiplyScalar(0.6 + 0.4 * Math.max(0, Math.sin(t * 3 + l.ph))); });
  });

  // ---------- Стан квесту (спільний для всього класу) ----------
  let qs = {};
  const qRef = r(`quest/${QID}`);
  const panel = h("div.qpanel.qpanel--ny");
  let mini = matchMedia("(max-width: 700px)").matches;
  try { const v = localStorage.getItem("qpanelMini"); if (v !== null) mini = v === "1"; } catch {}
  const toggleMini = () => { mini = !mini; try { localStorage.setItem("qpanelMini", mini ? "1" : "0"); } catch {} drawPanel(); };
  onValue(qRef, (s) => { qs = s.val() || {}; sync(); });

  function sync() {
    const S = qs.stations || {};
    gifts.forEach((c, i) => {
      const was = c.solved; c.solved = S[c.st.id] || null;
      c.letter.visible = !!c.solved; balls[i].visible = !!c.solved; c.beam.visible = !c.solved;
      if (!c.solved) { c.lid.position.y = 0.8; c.lid.rotation.z = 0; }
      if (!!c.solved !== !!was) {
        scene.remove(c.name);
        c.name = c.solved ? label([`${c.st.icon} Літера «${c.st.letter.toUpperCase()}»`, `відкрив(-ла): ${c.solved.name}`], { w: 640, hgt: 140, k: 0.95 }) : label([`${c.st.icon} ${c.st.name}`, c.st.topic], { w: 640, hgt: 140, k: 0.95 });
        c.name.position.set(c.st.x, c.gy + 2, c.st.z); scene.add(c.name);
      }
    });
    bosses.forEach((b) => {
      const left = b.hp - (qs.bosses?.[b.id]?.dmg || 0);
      if (left !== b.left) { if (left <= 0 && b.left > 0) { b.hit = 1; toast(`✨ ${b.name} розвіяна!`, "win", 3500); } b.left = left; b.bar.material.map = hpBar(b.name, left, b.hp); b.bar.material.needsUpdate = true; }
    });
    if (!bossesDown()) lamps.forEach((l) => l.m.material.color.set("#4a5560"));
    starM.color.set(qs.done ? "#ffd54a" : "#6d6a5a"); starLight.intensity = qs.done ? 6 : 0;
    drawPanel();
    claim();
  }

  function drawPanel() {
    const S = qs.stations || {}, n = Object.keys(S).length;
    panel.classList.toggle("min", mini);
    const head = h("button.qpanel__head", { onclick: toggleMini, title: mini ? "Показати квест" : "Сховати квест" },
      h("b", "🎄 Новорічний квест"), h("span.mono", qs.done ? "✅ виконано" : `🎁 ${n}/6 · 🌨️ ${bosses.filter((b) => b.left > 0).length}`), h("span.qpanel__tg", mini ? "▸ показати" : "▾ сховати"));
    if (mini) return panel.replaceChildren(head);
    panel.replaceChildren(
      head,
      qs.done ? h("p.qpanel__win", `🎉 Чарівне слово «${QUEST.word.toUpperCase()}» промовив(-ла) ${qs.done.name}! Зірка засяяла, кожен учасник отримав +${REWARD.coins} 🪙.`)
        : h("p.note", n < 6 ? "Шукай подарунки за кольоровими променями світла. Кожен відкриває свій подарунок: 3 завдання поспіль без помилки. Скажіть одне одному, яку літеру отримали!" : !bossesDown() ? "Усі літери зібрано! Тепер розвійте Хуртовину сніжками (кнопка ❄️ або Q) біля ялинки на площі з фонтаном." : "Хуртовину розвіяно! Підійдіть до ялинки й промовте чарівне слово."),
      h("div.qpanel__bosses", bosses.map((b) => h(`div.qboss${b.left <= 0 ? ".off" : ""}`, h("span", b.left > 0 ? `🌨️ ${b.name}` : `✨ ${b.name}`), h("i", h("em", { style: { width: `${(Math.max(0, b.left) / b.hp) * 100}%` } })), h("small.mono", `${Math.max(0, b.left)}/${b.hp}`)))),
      h("div.qpanel__letters", QUEST.stations.map((st) => { const s = S[st.id]; return h(`div.qletter${s ? ".on" : ""}`, { title: st.name }, h("span", st.icon), h("b", s ? st.letter.toUpperCase() : "?"), h("small", s ? s.name : st.topic)); })));
  }

  // Нагорода всім, хто відкрив подарунок, влучив у Хуртовину або промовив слово
  let claiming = false;
  async function claim() {
    const u = state.user;
    if (!qs.done || !qs.players?.[uid] || !u || claiming) return;
    const key = `${QID}_${qs.done.at}`;
    if (u.quests?.[key]) return;
    claiming = true;
    try {
      const xp = (u.xp || 0) + REWARD.xp;
      await update(ref(db), { [`users/${uid}/coins`]: (u.coins || 0) + REWARD.coins, [`users/${uid}/xp`]: xp, [`users/${uid}/quests/${key}`]: Date.now(), [`public/${uid}/xp`]: xp });
      modal(h("div.center", h("div.result__big", "🌟"), h("h2", "Квест виконано!"), h("p", `Клас разом промовив чарівне слово «${QUEST.word.toUpperCase()}», і на ялинці засяяла зірка. Твоя нагорода: +${REWARD.coins} 🪙 і +${REWARD.xp} досвіду.`)));
      setTimeout(() => awardBadges({ nyQuest: true }), 400);
    } catch (e) { toast(errText(e), "warn"); }
    claiming = false;
  }

  // ---------- Подарунок: 3 завдання поспіль без помилок ----------
  function openGift(c) {
    if (c.solved) return toast(`${c.st.icon} Цей подарунок уже відкрив(-ла) ${c.solved.name}. Літера — «${c.st.letter.toUpperCase()}».`, "info", 3500);
    const mine = Object.values(qs.stations || {}).filter((x) => x.uid === uid);
    const wait = mine.length ? ONE_PER - (Date.now() - Math.max(...mine.map((x) => x.at))) : 0;
    if (wait > 0) return toast(`Ти вже відкрив(-ла) подарунок! Дай шанс однокласникам 🙂 Якщо вас менше шести — можна ще один через ${Math.ceil(wait / 1000)} с.`, "warn", 5000);
    const body = h("div.qst");
    const close = modal(body, { wide: true });
    let tasks = shuffle(c.st.tasks).slice(0, 3), i = 0;
    const step = () => {
      if (i >= tasks.length) return win();
      const t = tasks[i], v = renderTask(t), out = h("div");
      let done = false;
      const check = () => {
        if (done) return; if (!v.ready()) return toast("Спершу дай відповідь 🙂", "info");
        done = true; const ok = v.check(); v.reveal(ok);
        if (ok) { out.replaceChildren(h("div.verdict.verdict--ok", h("b", "Правильно! ✨"))); setTimeout(() => { i++; step(); }, 900); return; }
        let left = 10;
        const again = h("button.btn.btn--primary", { disabled: true, onclick: () => { tasks = shuffle(c.st.tasks).slice(0, 3); i = 0; step(); } }, `Спробувати знову (${left})`);
        const tm = setInterval(() => { left--; again.textContent = left > 0 ? `Спробувати знову (${left})` : "Спробувати знову"; if (left <= 0) { clearInterval(tm); again.disabled = false; } }, 1000);
        out.replaceChildren(h("div.verdict.verdict--bad", h("b", "Ой! Хуртовина знову зав’язала стрічку на подарунку."), h("div.explain", { html: t.explain }), h("p.note", "Завдання будуть інші. Перечитай правило й спробуй ще раз!")), again);
      };
      v.setOnPick?.(() => setTimeout(check, 180));
      body.replaceChildren(...[
        h("div.qst__head", h("b", `${c.st.icon} ${c.st.name}`), h("span.note", `${c.st.topic} · завдання ${i + 1} з 3`)),
        h("div.task__kind", kindLabel(t)), t.q && h("h2.task__q", { html: t.q }), v.el,
        !v.autoSubmit && h("div.task__actions", h("button.btn.btn--primary", { onclick: check }, "Перевірити")), out].filter(Boolean));
    };
    const win = async () => {
      try {
        await set(r(`quest/${QID}/stations/${c.st.id}`), { uid, name: state.user.name, at: Date.now() });
        await set(r(`quest/${QID}/players/${uid}`), true);
        body.replaceChildren(h("div.center", h("div.result__big", c.st.icon), h("h2", "Подарунок відкрито!"), h("div.qbig", c.st.letter.toUpperCase()), h("p", "Це твоя літера чарівного слова — вона вже висить на ялинці класу. Скажи її команді! Коли всі шість подарунків відкриються, а Хуртовину буде розвіяно, складіть слово й промовте його біля ялинки."), h("button.btn.btn--primary", { onclick: close }, "Ура!")));
      } catch (e) {
        const perm = /permission/i.test(e?.message || e?.code || "") && !qs.stations?.[c.st.id];
        body.replaceChildren(h("p", perm ? "База ще не готова до квесту: учитель має опублікувати нові правила бази даних. Спробуй трохи згодом!" : "Цей подарунок щойно відкрив інший учень. Спробуй інший!"), h("button.btn", { onclick: close }, "Гаразд"));
      }
    };
    step();
  }

  // ---------- Ялинка: фінальне слово ----------
  function openTree() {
    const S = qs.stations || {}, n = Object.keys(S).length;
    if (qs.done) return toast(`🌟 Зірка вже сяє! Чарівне слово — «${QUEST.word.toUpperCase()}». Квест виконано!`, "win", 3500);
    if (n < 6 || !bossesDown()) return modal(h("div.center", h("div.result__big", "🎄"), h("h2", "Ялинка ще не світиться"), h("p", QUEST.intro), h("p", h("b", `Відкрито подарунків: ${n} з 6. Розвіяно Хуртовин: ${bosses.filter((b) => b.left <= 0).length} з ${bosses.length}.`))));
    const inp = h("input.input", { placeholder: "Чарівне слово…", maxlength: 20, autocomplete: "off" });
    const err = h("p.err");
    const close = modal(h("div.center.qst",
      h("div.result__big", "🌟"), h("h2", "Промов чарівне слово"),
      h("p", "Ось літери з подарунків (у слові вони стоять в іншому порядку):"),
      h("div.qbig", QUEST.stations.map((st) => st.letter.toUpperCase()).join(" ")),
      h("p.note", `Підказка: ${QUEST.hint}`),
      inp, err,
      h("button.btn.btn--primary", { onclick: async () => {
        if (inp.value.trim().toLowerCase() !== QUEST.word) { err.textContent = "Ялинка ледь блимнула… але зірка не засвітилася. Порадьтеся разом і спробуйте ще!"; return; }
        try { await set(r(`quest/${QID}/players/${uid}`), true); await set(r(`quest/${QID}/done`), { uid, name: state.user.name, at: Date.now() }); close(); toast("🌟 Зірка засяяла! З Новим роком!", "win", 5000); } catch (e) { err.textContent = errText(e); }
      } }, "🌟 Промовити")));
    inp.focus();
  }

  return {
    panel,
    snowHit,
    interacts(me) {
      const list = [
        { x: T.x, z: T.z, r: 5.5, label: "🎄 Ялинка класу", sub: qs.done ? "Квест виконано! З Новим роком!" : Object.keys(qs.stations || {}).length === 6 && bossesDown() ? "Натисни E — промовити чарівне слово" : "Натисни E — що тут?", act: openTree },
        ...gifts.map((c) => ({ x: c.st.x, z: c.st.z, y: c.gy, r: 2.6, label: `${c.st.icon} ${c.st.name}`, sub: c.solved ? `Відкрито: ${c.solved.name}` : "Натисни E — відкрити подарунок", act: () => openGift(c) })),
      ];
      let best = null, bd = 1e9;
      for (const it of list) { const d = Math.hypot(it.x - me.x, it.z - me.z); if (Math.abs(me.y - (it.y || 0)) < 2.2 && d < it.r && d < bd) { best = it; bd = d; } }
      return best;
    },
    tick(t) { anim.forEach((f) => f(t)); },
    dispose() { off(qRef); },
  };
}
