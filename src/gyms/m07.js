// Gym M07 «стрелки дорог» (?gym=M07): elves shoot enemy squads within TUNE.elfRange on the move, the first volley
// as soon as one comes; arrows do not pierce tower walls. Twin red waves of 10 warriors strike A (warriors) and
// B (elves) at once: met on the road, the warriors trade one for one, the elves strike first and keep more.
// C is a neutral 10: elves storm it like warriors. Preset B: arrows hit towers too (as before M07).
import { TUNE } from '../data/tuning.js';
import { total, sendTo, squadSpeed, otherEnd } from '../core.js';
import { makeGym, NAMES } from './kit.js';

const GYM = {
  id: 'M07', name: 'Гим M07 · стрелки дорог', ai: 'easy', par: 999,
  hint: 'Эльфы бьют вражеские отряды в радиусе 3, башни за стенами им не пробить. Каждые 14 с волны по 10⚔ идут на A и B. Встреть обе: воинами из A, эльфами из B, и сравни, сколько осталось. Клавиша 2 — стрелы и по башням, «как было».',
  towers: [
    { x: 1.8, z: 12.6, o: 'p', u: 24 },                        // A: warriors
    { x: 7.2, z: 12.6, o: 'p', type: 'elf', u: { elf: 24 } },  // B: elves
    { x: 4.5, z: 9.6, o: 'n', u: 10 },                         // C: neutral, a tower to storm
    { x: 1.8, z: 6.2, o: 'e', lvl: 2, u: 24 },                 // D: red, sends the waves on A
    { x: 7.2, z: 6.2, o: 'e', lvl: 2, u: 24 },                 // E: red, sends the waves on B
    { x: 4.5, z: 3.4, o: 'e', u: 14 },                         // F: red rear
  ],
  roads: [[0, 3], [1, 4], [0, 2], [1, 2], [2, 3], [2, 4], [3, 5], [4, 5]],
};
const WAVE = { first: 6, every: 14, size: 10, lanes: [[3, 0], [4, 1]] }; // [from, to]: D → A, E → B
const ICONS = u => [['war', '⚔'], ['elf', '➶'], ['dwarf', '⛨']].filter(([k]) => u[k]).map(([k, i]) => u[k] + i).join(' ');

export function start(ctx) {
  const log = [], mine = new Map(), waves = new Map(); // squad id → what it was at the start
  let next = WAVE.first, gym = null, volleys = 0, arrowKills = 0;
  const add = line => { log.push(line); if (log.length > 30) log.shift(); };
  const end = (s, sq) => { let id = sq.to; for (const r of sq.path || []) id = otherEnd(s.roads[r], id); return id; };

  gym = makeGym({
    id: 'M07', title: 'M07 · стрелки дорог', level: GYM,
    knobs: ['elfDmg', 'elfRange', 'elfPeriod'],
    presets: {
      Digit1: { name: 'A — стрелки дорог', v: { elfTowers: 0 } },
      Digit2: { name: 'B — как было (и по башням)', v: { elfTowers: 1 } },
    },
    frame(game) {
      const s = game.state;
      if (s.time < 0.1) { log.length = 0; mine.clear(); waves.clear(); next = WAVE.first; volleys = 0; arrowKills = 0; } // restarted
      if (s.time >= next) { // twin waves: each red tower strikes its lane while the lane's end is the player's
        next = s.time + WAVE.every;
        const sent = [];
        for (const [from, to] of WAVE.lanes) {
          if (s.towers[from].owner !== 'e' || s.towers[to].owner !== s.player) continue;
          const sq = sendTo(s, from, to, 'e');
          if (!sq) continue;
          sq.units = { war: WAVE.size, elf: 0, dwarf: 0 };
          waves.set(sq.id, { to, road: sq.road, size: WAVE.size, arrows: 0, gate: false });
          sent.push(NAMES[to]);
        }
        if (sent.length) {
          const t = s.roads[waves.values().next().value?.road ?? 0].len / squadSpeed(s, 'e', { war: 1, elf: 0, dwarf: 0 });
          gym.toast(`Волны по ${WAVE.size}⚔ на ${sent.join(' и ')}! У ворот через ${t.toFixed(1)} с`);
          add(`волны по ${WAVE.size}⚔ → ${sent.join(', ')}`);
        }
      }
      for (const ev of s.events) {
        if (ev.type === 'send') {
          const sq = s.squads.find(q => q.id === ev.squad);
          if (!sq || sq.owner !== s.player) continue;
          mine.set(sq.id, { units: ICONS(sq.units), road: sq.road });
          add(`${NAMES[sq.from]} → ${NAMES[end(s, sq)]}: ${ICONS(sq.units)}`);
        } else if (ev.type === 'arrow' && ev.fort === undefined && ev.owner === s.player) {
          volleys++; arrowKills += ev.killed;
          const w = waves.get(ev.target);
          if (w) w.arrows += ev.killed;
          if (ev.tower !== undefined) add(`  стрелы по башне ${NAMES[ev.tower]}: −${ev.killed}`);
        } else if (ev.type === 'capture') {
          add(`${NAMES[ev.tower]} взята: ${ev.from} → ${ev.to}`);
        }
      }
      // a wave is over: met on the road or done at the gate
      for (const [id, w] of waves) {
        const q = s.squads.find(x => x.id === id);
        if (q) { w.gate = q.storm !== undefined; continue; }
        waves.delete(id);
        if (w.gate) { add(`  волна дошла до ${NAMES[w.to]}` + (s.towers[w.to].owner === s.player ? ', башня устояла' : ' — башня пала')); continue; }
        const ours = s.squads.filter(x => x.owner === s.player && x.road === w.road && mine.has(x.id));
        const met = ours.length ? ours.map(x => `${mine.get(x.id).units} → осталось ${total(x.units)}`).join('; ') : 'наш отряд погиб тоже';
        add(`  встреча у ${NAMES[w.to]}: ${met}` + (w.arrows ? ` (стрелы −${w.arrows})` : ''));
      }
      for (const id of mine.keys()) if (!s.squads.some(q => q.id === id)) mine.delete(id);
    },
    overlay: game => {
      const s = game.state;
      return [
        `залп: ${TUNE.elfDmg} за эльфа, раз в ${TUNE.elfPeriod} с, радиус ${TUNE.elfRange} кл`,
        `по башням: ${TUNE.elfTowers ? 'да (пресет B, как было)' : 'нет — за стенами'}`,
        `наших залпов ${volleys}, убито стрелами ${arrowKills}`,
        `волны через ${Math.max(0, next - s.time).toFixed(0)} с`,
        'журнал:', ...log.slice(-9).reverse().map(l => '  ' + l),
      ];
    },
    dump: () => ({ log, volleys, arrowKills }),
  }, ctx);
  gym.restart();
}
