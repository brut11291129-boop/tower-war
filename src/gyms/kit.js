// Shared parts of the mechanic gyms (?gym=M01 …): tuning panel, key legend, overlay, restart, test handle.
// Not part of the game: only gyms import it. Keys (physical, e.code): R restart · Tab panel · O overlay ·
// T slow motion ×0.25 · 1/2 presets A/B · P save the panel values to .studioigor/captures/tuning/.
import { TUNE, RANGE } from '../data/tuning.js';
import { W } from '../view.js';

export const NAMES = 'ABCDEFGHIJKLMNOP'; // up to 16 towers
const LABEL = {
  sendShare: 'Доля отправки', speed: 'Скорость отряда, кл/с',
  swipeStart: 'Порог свайпа, клетки', swipeAngle: 'Допуск направления, °',
  growth: 'Скорость роста, ×', melt: 'Таяние сверх лимита, юн/с',
  assault: 'Штурм, обменов/с (0 — сразу)',
  build2: 'Стройка до ур. 2, с (0 — сразу)', build3: 'Стройка до ур. 3, с (0 — сразу)',
  relay: 'Эстафета: доля из башен по пути',
  dwarfSpeed: 'Шаг гномов, × скорости',
  fortRange: 'Вышка: радиус на ур. 1, клетки', fortStep: 'Вышка: + радиус за уровень',
  parScale: 'Время на звезду, × par', starLosses: 'Можно потерять башен',
  elfDmg: 'Залп: урон за эльфа', elfRange: 'Дальность стрел, клетки', elfPeriod: 'Залп раз в, с',
  nightTower: 'Ночь: свет башни, клетки', nightSquad: 'Ночь: факелы отряда, клетки', nightFall: 'Ночь: сумерки в начале, с',
  forestElf: 'Лес: шаг эльфов, ×', passSlow: 'Перевал: шаг воинов и эльфов, ×', bridgeOne: 'Мост: по одному отряду (1 — да)',
  snowDwarf: 'Метель: шаг гномов, ×', snowElf: 'Метель: дальность стрел эльфов, ×',snowOn: 'Метель метёт, с', snowOff: 'Ясно между метелями, с (0 — метель всегда)',
  heatDwarf: 'Зной: удар гнома, ×', heatElf: 'Зной: урон стрел эльфов, ×', heatOn: 'Зной длится, с', heatOff: 'Прохлада между зноем, с (0 — зной всегда)',
  volcanoEvery: 'Вулкан: извержение раз в, с', volcanoWarn: 'Вулкан: метка до камня, с', volcanoReach: 'Вулкан: достаёт башни, клетки (0 — вся карта)',
  volcanoStones: 'Вулкан: камней за раз, до', volcanoLeft: 'Вулкан: остаётся в башне',
  stormEvery: 'Гроза: молния раз в, с', stormJitter: 'Гроза: разброс промежутка, ± доля', stormWarn: 'Гроза: туча до удара, с', stormHit: 'Гроза: доля отряда за удар', stormBig: 'Гроза: бьёт самый большой отряд (1 — да)', aiStorm: 'ИИ читает небо (1 — да)',
  moonEvery: 'Луна: цикл, с', moonLen: 'Луна: кровавая длится, с', moonAtk: 'Луна: удар всех, ×',
};
const CSS = `
.gym-panel{position:fixed;right:12px;top:12px;z-index:50;width:250px;background:#efe3c6f2;border:2px solid #6e532d;border-radius:10px;padding:10px 12px;font:13px/1.3 "Alegreya Sans",system-ui,sans-serif;color:#2b2118;box-shadow:0 4px 14px #0006}
.gym-panel h3{margin:0 0 6px;font:700 15px "Alegreya Sans",sans-serif}
.gym-panel label{display:block;margin:7px 0 0}
.gym-panel label b{float:right}
.gym-panel input{width:100%;margin:2px 0 0}
.gym-panel .row{display:flex;gap:6px;margin-top:9px}
.gym-panel button{flex:1;font:700 12px "Alegreya Sans",sans-serif;padding:5px 4px;border:1px solid #6e532d;border-radius:6px;background:#f7efdb;cursor:pointer}
.gym-panel .note{margin-top:6px;font-size:11px;opacity:.75;min-height:14px}
.gym-keys{position:fixed;left:12px;bottom:12px;z-index:50;background:#1d1812e0;color:#f3e7c9;border-radius:8px;padding:7px 10px;font:12px/1.45 system-ui,sans-serif;pointer-events:none;white-space:pre}
.gym-keys b{color:#ffd27a}
.gym-over{position:fixed;left:12px;top:12px;z-index:50;background:#1d1812e0;color:#f3e7c9;border-radius:8px;padding:8px 10px;font:12px/1.45 ui-monospace,Consolas,monospace;pointer-events:none;white-space:pre;max-width:340px}
.gym-tag{position:absolute;transform:translate(-50%,-50%);font:800 11px system-ui,sans-serif;color:#fff;background:#000a;border-radius:6px;padding:0 4px;pointer-events:none;white-space:nowrap}
.gym-tag.t{background:#2b2118cc;color:#ffd27a;font-weight:600}
.gym-tag:empty{display:none}
.gym-gear{position:fixed;right:12px;bottom:12px;z-index:50;width:40px;height:40px;border-radius:20px;border:2px solid #6e532d;background:#efe3c6;font-size:20px;cursor:pointer}
.gym-toast{position:fixed;left:50%;top:40%;transform:translateX(-50%);z-index:60;background:#1d1812ee;color:#ffd27a;border-radius:10px;padding:10px 16px;font:700 15px system-ui,sans-serif;pointer-events:none}
@media (max-width:760px){
  .gym-panel{top:auto;bottom:64px;left:12px;right:12px;width:auto}
  .gym-over{font-size:10px;left:6px;top:56px;max-width:none}
  .gym-keys{font-size:10px;left:6px;bottom:8px;right:60px}
}
`;

// opts: id, title, level, knobs (TUNE keys for sliders), presets { Digit1: { name, v }, Digit2 },
// ai (true: the level's AI plays the enemies), ends (true: a finished fight shows the real result screen),
// frame(game, raw) every frame, overlay(game) → extra lines, tags(state) → [{ text(), at() }], dump() → extra data
export function makeGym(opts, { startLevel, view, field, labels }) {
  const TW = window.TW;
  const el = (tag, cls, parent = document.body) => { const e = document.createElement(tag); e.className = cls; parent.appendChild(e); return e; };
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
  document.getElementById('pauseBtn').style.visibility = 'hidden'; // the pause menu's buttons lead to campaign levels

  // ---- tuning panel: the game reads TUNE on every use, so a slider acts at once
  const panel = el('div', 'gym-panel' + (innerWidth <= 760 ? ' hidden' : '')); // on a phone it opens with ⚙
  el('h3', '', panel).textContent = opts.title;
  const inputs = {};
  for (const k of opts.knobs) {
    const [min, max, step] = RANGE[k], l = el('label', '', panel), inp = document.createElement('input');
    Object.assign(inp, { type: 'range', min, max, step, value: TUNE[k] });
    l.innerHTML = `${LABEL[k] || k} <b></b>`; l.appendChild(inp);
    inp.oninput = () => { TUNE[k] = Number(inp.value); refresh(); };
    inputs[k] = { inp, out: l.querySelector('b') };
  }
  const row = el('div', 'row', panel);
  for (const [code, p] of Object.entries(opts.presets)) {
    const b = el('button', '', row); b.textContent = code.slice(-1) + ': ' + p.name.split(' ')[0];
    b.title = p.name; b.onclick = () => preset(code);
  }
  const saveBtn = el('button', '', row); saveBtn.textContent = 'P: сохранить'; saveBtn.onclick = dump;
  const note = el('div', 'note', panel);
  function refresh() {
    for (const [k, { inp, out }] of Object.entries(inputs)) {
      inp.value = TUNE[k];
      out.textContent = k === 'sendShare' ? Math.round(TUNE[k] * 100) + ' %' : String(+TUNE[k].toFixed(2));
    }
  }
  function preset(code) { Object.assign(TUNE, opts.presets[code].v); refresh(); note.textContent = 'Пресет ' + opts.presets[code].name; }
  async function dump() {
    const body = JSON.stringify({ mechanic: opts.id, at: new Date().toISOString(), tune: { ...TUNE }, ...(opts.dump?.() || {}) }, null, 2);
    try {
      const r = await fetch('/__tuning?id=' + opts.id, { method: 'POST', body });
      note.textContent = r.ok ? 'Сохранено: ' + (await r.text()) : 'Не сохранилось (' + r.status + ')';
    } catch { note.textContent = 'Сервер не принял — значения в консоли'; }
    console.log(opts.id + ' tuning', body);
  }
  refresh();
  const gear = el('button', 'gym-gear'); gear.textContent = '⚙'; gear.title = 'Панель (Tab)';
  gear.onclick = () => panel.classList.toggle('hidden');

  el('div', 'gym-keys').innerHTML = '<b>R</b> заново  <b>Tab</b> панель  <b>O</b> замеры\n<b>T</b> замедление ×0,25  <b>1/2</b> пресеты A/B  <b>P</b> сохранить';

  // ---- overlay (O): fps + the gym's own lines and tags; tower letters always
  const over = el('div', 'gym-over hidden'), frames = [];
  let overlay = false, tags = [];
  function buildTags() {
    for (const t of tags) t.e.remove();
    tags = [];
    if (!overlay || !TW.game) return;
    const s = TW.game.state;
    const all = s.towers.map((t, i) => ({ text: () => NAMES[i], at: () => W(t.x - 0.62, t.z + 0.35, 0.3), cls: '' }))
      .concat((opts.tags?.(s) || []).map(x => ({ cls: 't', ...x })));
    for (const x of all) tags.push({ ...x, e: el('div', 'gym-tag ' + x.cls, labels) });
  }

  TW.onFrame = (game, raw) => {
    frames.push(raw * 1000); if (frames.length > 90) frames.shift();
    opts.frame?.(game, raw);
    // the gym never ends: a won scene starts over instead of the result screen (unless opts.ends)
    if (game.state.result && !opts.ends) {
      game.endAt = Infinity;
      if (!game.gymRestart) { game.gymRestart = true; toast('Враг взят — сцена заново'); setTimeout(restart, 1600); }
    }
    if (!overlay) return;
    for (const t of tags) {
      view.place(t.e, t.at());
      const txt = t.text(); if (t.e.textContent !== txt) t.e.textContent = txt;
    }
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length, worst = Math.max(...frames);
    over.textContent = [`fps ${(1000 / avg).toFixed(0)}  худший кадр ${worst.toFixed(0)} мс  ×${TW.timeScale}`, ...(opts.overlay?.(game) || [])].join('\n');
  };

  function toast(text) { const e = el('div', 'gym-toast'); e.textContent = text; setTimeout(() => e.remove(), 1500); }
  function restart() {
    startLevel(-1, opts.level, !!opts.ai);
    buildTags();
  }

  addEventListener('keydown', e => {
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyR': restart(); toast('Заново'); break;
      case 'Tab': e.preventDefault(); panel.classList.toggle('hidden'); break;
      case 'KeyO': overlay = !overlay; over.classList.toggle('hidden', !overlay); buildTags(); break;
      case 'KeyT': TW.timeScale = TW.timeScale === 1 ? 0.25 : 1; toast(TW.timeScale === 1 ? 'Скорость ×1' : 'Замедление ×0,25'); break;
      case 'Digit1': case 'Digit2': if (opts.presets[e.code]) { preset(e.code); toast('Пресет ' + opts.presets[e.code].name); } break;
      case 'KeyP': dump(); break;
      default: return;
    }
    if (e.target instanceof HTMLInputElement) e.target.blur(); // keys keep working after a slider was touched
  });

  // test handle for capture scripts: drags go through the real pointer handlers
  TW.gym = {
    drag(from, to, ms = 120) {
      const r = field.getBoundingClientRect(), a = view.towerScreen(from);
      const b = typeof to === 'number' ? view.towerScreen(to) : to;
      const ev = (type, p) => field.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, isPrimary: true, clientX: r.left + p.x, clientY: r.top + p.y }));
      ev('pointerdown', a);
      for (let i = 1; i <= 4; i++) ev('pointermove', { x: a.x + (b.x - a.x) * i / 4, y: a.y + (b.y - a.y) * i / 4 });
      return new Promise(res => setTimeout(() => { ev('pointerup', b); res(); }, ms));
    },
    // a short flick from a tower in a direction (screen px)
    swipe(from, dx, dy, ms = 90) { const a = view.towerScreen(from); return this.drag(from, { x: a.x + dx, y: a.y + dy }, ms); },
    // a tap on a tower (opens the upgrade bubble); upgrade(id) also presses the bubble
    tap(id) { return this.drag(id, view.towerScreen(id), 40); },
    async upgrade(id) { await this.tap(id); document.querySelector('.upg')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); },
  };

  return { restart, toast, el, refresh };
}
