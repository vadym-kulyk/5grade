// 🔥 Вежа-випробування: щосім хвилин нова. Секції збираються випадково, але з того самого «зерна»
// (номер семихвилинки), тож у всіх учнів однакова вежа й однаковий таймер без запису в базу.
// Червоні платформи — лава: торкнувся — назад на старт. Контрольних точок немає.
import * as THREE from "three";

export const TW = { x: -12, z: 136, r: 20 }; // центр і зона (тут не можна літати)
export const ROUND_MS = 7 * 60 * 1000;
export const TOWER_PRIZE = 100, TOWER_PRIZES_PER_DAY = 3;

// Посилення діють лише біля вежі й лише до кінця поточної вежі
export const BOOSTS = [
  { id: "shield", icon: "🛡️", name: "Щит від лави", price: 20, text: "Один раз урятує від лави — не повернешся на старт." },
  { id: "speed", icon: "⚡", name: "Швидкі черевики", price: 30, text: "Бігаєш на третину швидше." },
  { id: "jump", icon: "🦘", name: "Пружини", price: 40, text: "Стрибаєш помітно вище." },
  { id: "feather", icon: "🪶", name: "Пір’їнка", price: 40, text: "Падаєш повільніше — стрибки довші й м’якші." },
  { id: "double", icon: "👟", name: "Подвійний стрибок", price: 60, text: "У повітрі можна стрибнути ще раз." },
];

const R = 7; // радіус спіралі навколо стовпа
const SECTIONS = ["steps", "tiny", "beams", "lava", "move", "lift", "blink", "zig"];
const COLORS = ["#7cc4ff", "#a98cf0", "#ffd43b", "#e8edf3", "#6fd39a", "#f59ac8", "#9fb2c8", "#c3e86b"];

// Простий генератор випадкових чисел із зерном (у всіх однаковий)
function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function buildTower(scene, solids, labelSprite) {
  const mats = {};
  const M = (c, o) => (mats[c + (o ? "e" : "")] ||= new THREE.MeshLambertMaterial({ color: c, ...(o || {}) }));
  const lavaM = new THREE.MeshLambertMaterial({ color: "#ff3b1f", emissive: "#a01800" });

  // Постійне: стартовий майданчик, табличка, крамничка посилень
  const sx = TW.x, sz = TW.z + 11;
  const startMesh = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 5), M("#ffffff")); startMesh.position.set(sx, 0.1, sz); scene.add(startMesh);
  const start = { x0: sx - 3, x1: sx + 3, z0: sz - 2.5, z1: sz + 2.5, b: -0.2, t: 0.35, tw: true, start: true };
  solids.push(start);
  const sign = labelSprite("🔥 Вежа-випробування: щосім хвилин нова!", "#ff6b3d"); sign.position.set(sx, 6, sz + 3); sign.scale.multiplyScalar(0.85); scene.add(sign);
  const shopPos = { x: sx + 6.5, z: sz + 2 };
  const stall = new THREE.Group();
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 1.2), M("#b8743a")); counter.position.y = 0.55; stall.add(counter);
  for (const dx of [-1.1, 1.1]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.4), M("#5e6372")); pole.position.set(dx, 1.2, -0.4); stall.add(pole); }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.15, 1.6), M("#ff6b3d")); roof.position.set(0, 2.45, -0.2); stall.add(roof);
  stall.position.set(shopPos.x, 0, shopPos.z); stall.rotation.y = -0.4; scene.add(stall);
  solids.push({ x0: shopPos.x - 1.2, x1: shopPos.x + 1.2, z0: shopPos.z - 0.7, z1: shopPos.z + 0.7, b: 0, t: 1.1 });
  const shopSign = labelSprite("🛒 Посилення", "#ff6b3d"); shopSign.position.set(shopPos.x, 3.4, shopPos.z); shopSign.scale.multiplyScalar(0.6); scene.add(shopSign);

  // Змінне: усе, що перебудовується щосім хвилин
  let group = null, plats = [], mine = [], seed = -1, top = null, pillar = null, gift = null, fin = null;
  const geos = [];
  function clear() {
    if (group) scene.remove(group);
    fin?.material.map?.dispose(); fin?.material.dispose();
    geos.forEach((g) => g.dispose()); geos.length = 0;
    for (const s of mine) { const i = solids.indexOf(s); if (i >= 0) solids.splice(i, 1); }
    mine = []; plats = [];
  }
  const box = (w, h, d, m) => { const g = new THREE.BoxGeometry(w, h, d); geos.push(g); return new THREE.Mesh(g, m); };
  function add(x, y, z, w, d, color, o = {}) {
    const g = new THREE.Group();
    const body = box(w, 0.45, d, o.lava ? lavaM : M(color)); body.position.y = -0.225; g.add(body);
    if (!o.lava) { const cap = box(w * 0.94, 0.05, d * 0.94, M("#ffffff")); cap.position.y = 0.025; g.add(cap); }
    g.position.set(x, y, z); group.add(g);
    const s = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, b: y - 0.45, t: y, dx: 0, dz: 0, tw: true, lava: !!o.lava };
    solids.push(s); mine.push(s);
    const p = { g, s, x, y, z, w, d, kind: o.kind || "still", ...o };
    plats.push(p); return p;
  }

  function build(sd) {
    clear();
    seed = sd;
    group = new THREE.Group(); scene.add(group);
    const rnd = rng(sd);
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    // 6 секцій без повторів підряд
    const order = [];
    while (order.length < 6) { const s = pick(SECTIONS); if (s !== order[order.length - 1]) order.push(s); }
    let a = Math.PI / 2, y = 0.35;
    const at = (ang, rr = R) => [TW.x + Math.cos(ang) * rr, TW.z + Math.sin(ang) * rr];
    order.forEach((kind, k) => {
      const col = COLORS[SECTIONS.indexOf(kind)];
      for (let i = 0; i < 7; i++) {
        if (kind === "steps") { a += 0.42; y += 0.75; const [x, z] = at(a); add(x, y, z, 2.4, 2.4, col); }
        else if (kind === "tiny") { a += 0.4; y += 0.6; const [x, z] = at(a); add(x, y, z, 1.3, 1.3, col); }
        else if (kind === "zig") { a += 0.4; y += 0.65; const [x, z] = at(a, i % 2 ? R + 1.6 : R - 1.4); add(x, y, z, 1.8, 1.8, col); }
        else if (kind === "beams") {
          a += 0.5; y += 0.6; const [x, z] = at(a);
          const alongZ = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)); // дошка вздовж дотичної
          add(x, y, z, alongZ ? 0.8 : 3, alongZ ? 3 : 0.8, col);
        }
        else if (kind === "lava") {
          // між платформами — лава трохи нижче: не дострибнув — на старт
          const [lx, lz] = at(a + 0.32); add(lx, y + 0.2, lz, 1.5, 1.5, col, { lava: true });
          a += 0.64; y += 0.7; const [x, z] = at(a); add(x, y, z, 2.2, 2.2, col);
        }
        else if (kind === "move") { a += 0.45; y += 0.65; const [x, z] = at(a); add(x, y, z, 2.2, 2.2, col, { kind: "move", amp: 1.5, per: 3.4, ph: rnd() * 6, a }); }
        else if (kind === "lift") { a += 0.42; y += 0.75; const [x, z] = at(a); add(x, y, z, 2.2, 2.2, col, { kind: "lift", amp: 0.8, per: 3, ph: rnd() * 6 }); }
        else if (kind === "blink") { a += 0.42; y += 0.65; const [x, z] = at(a); add(x, y, z, 2.4, 2.4, col, { kind: "blink", ph: rnd() * 4 }); }
      }
      // Перепочинок між секціями
      a += 0.42; y += 0.6; const [x, z] = at(a); add(x, y, z, 3.2, 3.2, k === 5 ? "#ffffff" : col);
    });
    // Вершина з подарунком
    a += 0.42; y += 0.7;
    const [tx, tz] = at(a, R - 0.5);
    top = add(tx, y, tz, 4.5, 4.5, "#ffd43b", { top: true });
    gift = new THREE.Group();
    gift.add(box(1.1, 0.9, 1.1, M("#d9342b"))); gift.add(box(1.15, 0.92, 0.22, M("#ffd43b"))); gift.add(box(0.22, 0.92, 1.15, M("#ffd43b")));
    gift.position.set(0, 0.45, 0); top.g.add(gift);
    fin = labelSprite(`🏁 Фініш! +${TOWER_PRIZE} 🪙`, "#ff6b3d"); fin.position.set(0, 3.4, 0); fin.scale.multiplyScalar(0.7); top.g.add(fin);
    // Стовп у центрі (вищий за вершину, щоб на нього не залізти)
    const H = y + 4;
    pillar = box(3.6, H, 3.6, M(COLORS[Math.floor(rnd() * COLORS.length)])); pillar.position.set(TW.x, H / 2, TW.z); group.add(pillar);
    const ps = { x0: TW.x - 1.8, x1: TW.x + 1.8, z0: TW.z - 1.8, z1: TW.z + 1.8, b: 0, t: H };
    solids.push(ps); mine.push(ps);
  }

  // now — спільний час (мс); повертає true, коли вежа змінилася
  function tick(t, now) {
    const sd = Math.floor(now / ROUND_MS);
    let changed = false;
    if (sd !== seed) { changed = seed !== -1; build(sd); }
    for (const p of plats) {
      const s = p.s;
      let x = p.x, y = p.y, z = p.z;
      if (p.kind === "move") { const k = Math.sin((t / p.per) * Math.PI * 2 + p.ph) * p.amp; x += -Math.sin(p.a) * k; z += Math.cos(p.a) * k; }
      else if (p.kind === "lift") y += Math.sin((t / p.per) * Math.PI * 2 + p.ph) * p.amp;
      else if (p.kind === "blink") {
        const ph = (t + p.ph) % 4, on = ph < 2.6;
        p.g.visible = on && !(ph > 2 && Math.floor(t * 8) % 2); // блимає перед зникненням
        s.t = on ? p.y : -99; s.b = on ? p.y - 0.45 : -100;
        continue;
      } else continue;
      s.dx = x - (s.x0 + s.x1) / 2; s.dz = z - (s.z0 + s.z1) / 2;
      s.x0 = x - p.w / 2; s.x1 = x + p.w / 2; s.z0 = z - p.d / 2; s.z1 = z + p.d / 2; s.t = y; s.b = y - 0.45;
      p.g.position.set(x, y, z);
    }
    lavaM.emissiveIntensity = 0.7 + Math.sin(t * 4) * 0.3;
    if (gift) gift.rotation.y = t;
    return changed;
  }
  const zone = (x, z) => Math.hypot(x - TW.x, z - TW.z) < TW.r;
  return {
    tick, zone, start, shopPos,
    get top() { return top?.s; }, get seed() { return seed; },
    startPos: [sx, 0.4, sz],
    left: (now) => ROUND_MS - (now % ROUND_MS),
  };
}
