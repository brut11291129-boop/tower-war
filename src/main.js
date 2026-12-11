// Screens, input (swipe / tap), game loop and saved progress.
import { createGame, step, sendTo, route, upgrade, upgradeCost, buildTime, starsFor, starGoals, parOf, lossesOf, otherEnd, total } from './core.js';
import { createAI, aiStep } from './ai.js';
import { LEVELS, CHAPTERS, HAND } from './levels.js';
import { View, W } from './view.js';
import { loadKit } from './models.js';
import { LOOKDEV } from './lookdev.js';
import { TUNE, ATTRACT } from './data/tuning.js';
import { unlockAudio, loadSounds, setVolume, setMusicVolume, suspendAudio, setQuiet, SFX } from './sfx.js';
import { playMusic, duckMusic, musicWanted } from './music.js';
import { SAVE_KEY, parseSave, saveText } from './save.js';
import { CREDITS } from './data/credits.js';
import { initPwa, reloadIfSafe, version } from './pwa.js';

const $ = id => document.getElementById(id);
// a map's weather on its button and title (M17–M19; the blood moon replaces the night's moon)
const WX_ICON = { snow: '❄', drought: '☀', storm: '⛈' };
const wxIcon = l => (WX_ICON[l.weather] || '') + (l.volcano ? '🌋' : '');
const field = $('field'), labels = $('labels');
let save = parseSave(localStorage.getItem(SAVE_KEY), Object.fromEntries(LEVELS.filter(l => l.hand).map(l => [l.hand, l.id])));
const persist = () => { try { localStorage.setItem(SAVE_KEY, saveText(save)); } catch { /* private mode: play on without saving */ } };
setVolume(save.settings.sfx); setMusicVolume(save.settings.music);

const view = new View(field, labels);
let game = null; // { level, state, ai, paused, ended, time }

// ---------- screens ----------
// music follows the screen: the forest with quiet music under the menu screens, the battle track in the fight
// (quieter under the pause and the result); settings and credits keep whatever plays
const SCREENS = ['menu', 'levels', 'pause', 'result', 'settings', 'credits', 'chapter'];
function show(name) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
  if (name === 'menu') dropBack(); else armBack();
  if (name === 'menu' || name === 'levels') reloadIfSafe(safeToReload);
  if (name === 'menu') { menuLabel(); if (!game?.attract) startAttract(); }
  if (name === 'settings' || name === 'credits') return;
  const fight = name === null || name === 'pause' || name === 'result';
  playMusic(fight ? 'battle' : 'menu');
  duckMusic(name === 'pause' || name === 'result');
}
// the browser starts audio only after a gesture: the first touch anywhere starts the sounds and the music
document.addEventListener('pointerdown', () => { unlockAudio(); loadSounds(); playMusic(musicWanted()); }, { capture: true });
document.addEventListener('click', e => { if (e.target.closest('button')) SFX.ui(); });

// playtest switch: ?all=1 opens every map on this device until ?all=0
const ALL_KEY = 'towerwar.all', allParam = new URLSearchParams(location.search).get('all');
if (allParam === '1') localStorage.setItem(ALL_KEY, '1'); else if (allParam === '0') localStorage.removeItem(ALL_KEY);
const allOpen = localStorage.getItem(ALL_KEY) === '1';
// open: the first map, a map after one with stars, or one that has stars itself (stars carried over from older saves)
const unlocked = i => allOpen || i === 0 || (save.stars[LEVELS[i - 1].id] || 0) > 0 || (save.stars[LEVELS[i].id] || 0) > 0;
function firstOpenLevel() {
  const i = LEVELS.findIndex((l, k) => unlocked(k) && !save.stars[l.id]);
  return i < 0 ? LEVELS.length - 1 : i;
}
// 15–35 maps a chapter: chapter tabs on top, the chapter's maps as small numbered tiles; opens on the current map
let levelsCh = null;
const node = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
function renderLevels(c = levelsCh ?? LEVELS[firstOpenLevel()].ch) {
  levelsCh = c;
  const list = $('levelList'), cur = firstOpenLevel(); list.innerHTML = '';
  const tabs = node('div', 'tabs');
  CHAPTERS.forEach((ch, k) => {
    const first = LEVELS.findIndex(l => l.ch === k);
    if (first < 0) return;
    const t = node('button', 'tab' + (k === c ? ' on' : '') + (unlocked(first) ? '' : ' locked'), unlocked(first) ? k + 1 : '🔒');
    if (unlocked(first)) t.onclick = () => { renderLevels(k); list.parentElement.scrollTop = 0; };
    tabs.appendChild(t);
  });
  list.appendChild(tabs);
  const lv = LEVELS.filter(l => l.ch === c), got = lv.reduce((n, l) => n + (save.stars[l.id] || 0), 0);
  list.appendChild(node('div', 'chapter', `<span>${CHAPTERS[c].name}</span><i>★ ${got}/${lv.length * 3}</i><small>${CHAPTERS[c].intro}</small>`));
  const grid = node('div', 'grid');
  let here = null;
  LEVELS.forEach((l, i) => {
    if (l.ch !== c) return;
    const open = unlocked(i), st = save.stars[l.id] || 0;
    const b = node('button', 'lv' + (open ? '' : ' locked') + (i === cur ? ' cur' : '') + (l.night ? ' night' : '') + (l.moon ? ' moon' : ''), `<b>${l.id.split('-')[1]}</b><em>${open ? '★'.repeat(st) + '☆'.repeat(3 - st) : ''}</em>`);
    b.title = l.name;
    if (wxIcon(l)) b.dataset.wx = wxIcon(l);
    if (open) b.onclick = () => startLevel(i);
    if (i === cur) here = b;
    grid.appendChild(b);
  });
  list.appendChild(grid);
  if (here) requestAnimationFrame(() => here.scrollIntoView({ block: 'center' }));
}
// «Играть» on a fresh save; then «Продолжить» with the level it leads to (the first open level without stars)
function menuLabel() {
  const i = firstOpenLevel(), any = Object.keys(save.stars).length > 0;
  $('playBtn').innerHTML = any ? `Продолжить<small>${LEVELS[i].id} · ${LEVELS[i].name}</small>` : 'Играть';
}
$('playBtn').onclick = () => startLevel(firstOpenLevel());
$('levelsBtn').onclick = () => { levelsCh = null; renderLevels(); show('levels'); };
$('levelsBack').onclick = () => show('menu');
function pause() { if (game && !game.paused && !game.ended) { game.paused = true; closeUpgrade(); drag = null; view.highlight(null); show('pause'); } }
$('pauseBtn').onclick = pause;
$('resumeBtn').onclick = () => { game.paused = false; show(null); };
$('restartBtn').onclick = $('againBtn').onclick = () => startLevel(game.index, game.level, game.aiOn); // a gym restarts as a gym
$('toLevels1').onclick = $('toLevels2').onclick = () => { levelsCh = game?.level?.ch ?? null; game = null; renderLevels(); show('levels'); };
// «Дальше» after the last level of a chapter opens the chapter's end screen first
$('nextBtn').onclick = () => {
  const i = game.index, next = LEVELS[i + 1];
  if (!next || next.ch !== LEVELS[i].ch) showChapter(LEVELS[i].ch); else startLevel(i + 1);
};
// the app goes to the background (phone call, home button, another tab): the fight pauses, all sound stops
document.addEventListener('visibilitychange', () => {
  suspendAudio(document.hidden);
  if (document.hidden && game?.index >= 0) pause();
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !game || game.ended || game.attract) return;
  if (game.paused && !$('pause').classList.contains('hidden')) $('resumeBtn').click(); else pause();
});
document.addEventListener('gesturestart', e => e.preventDefault()); // iPhone: no pinch zoom over the game

// ---------- the phone's «back» (Android button or gesture): one step back inside the game; on the menu it leaves ----------
// While any screen but the menu is open, one extra history entry stands in front of the game: «back» takes it,
// the game steps back a screen and puts it back. Works in the APK (@capacitor/app goes back in the WebView) and the web app.
let guard = false, dropping = false;
const atMenu = () => !$('menu').classList.contains('hidden');
const safeToReload = () => atMenu() || !$('levels').classList.contains('hidden'); // a new build loads here, never in a fight
function armBack() { if (!guard && !atMenu()) { history.pushState({ tw: 1 }, ''); guard = true; } }
function dropBack() { if (guard) { guard = false; dropping = true; history.back(); } }
const BACK = { pause: 'resumeBtn', settings: 'setBack', credits: 'creditsBack', levels: 'levelsBack', result: 'toLevels2', chapter: 'chMenu' };
window.addEventListener('popstate', () => {
  if (dropping) { dropping = false; return; }
  if (!guard) return;
  guard = false;
  if (bubble) closeUpgrade();
  else if (game && !game.attract && !game.paused && !game.ended) pause();
  else { const open = SCREENS.find(s => s !== 'menu' && !$(s).classList.contains('hidden')); if (open) $(BACK[open]).click(); }
  armBack();
});

// ---------- settings (from the menu or the pause), credits ----------
let setFrom = 'menu', creditsFrom = 'settings', resetArmed = 0;
function openSettings(from) {
  setFrom = from; resetArmed = 0;
  $('resetBtn').classList.remove('confirm'); $('resetBtn').textContent = 'Сбросить прогресс';
  for (const [k, id] of [['music', 'volMusic'], ['sfx', 'volSfx']]) { $(id).value = save.settings[k]; $(id + 'Txt').textContent = Math.round(save.settings[k] * 100); }
  $('verTxt').textContent = 'Версия ' + version;
  show('settings');
}
$('setBtn1').onclick = () => openSettings('menu');
$('setBtn2').onclick = () => openSettings('pause');
$('setBack').onclick = () => show(setFrom);
$('volMusic').oninput = e => { save.settings.music = +e.target.value; setMusicVolume(save.settings.music); $('volMusicTxt').textContent = Math.round(save.settings.music * 100); };
$('volSfx').oninput = e => { save.settings.sfx = +e.target.value; setVolume(save.settings.sfx); $('volSfxTxt').textContent = Math.round(save.settings.sfx * 100); };
$('volMusic').onchange = $('volSfx').onchange = persist;
$('volSfx').addEventListener('change', () => SFX.full()); // a sample of the new loudness
// two taps: the first one asks, the second (within 4 s) wipes the stars; volumes stay
$('resetBtn').onclick = () => {
  const now = performance.now();
  if (now - resetArmed > 4000) { resetArmed = now; $('resetBtn').classList.add('confirm'); $('resetBtn').textContent = 'Точно? Все звёзды пропадут'; return; }
  save.stars = {}; persist(); resetArmed = 0;
  $('resetBtn').classList.remove('confirm'); $('resetBtn').textContent = 'Прогресс сброшен';
};
function openCredits(from) {
  creditsFrom = from;
  $('creditsList').innerHTML = CREDITS.map(([role, who]) => `<div><b>${role}</b>${who}</div>`).join('');
  show('credits');
}
$('creditsBtn').onclick = () => openCredits('settings');
$('chCredits').onclick = () => openCredits('chapter');
$('creditsBack').onclick = () => show(creditsFrom);

// ---------- the end of a chapter: its stars, what comes next; after the last chapter — «to be continued» ----------
function showChapter(c) {
  const ch = CHAPTERS[c], lv = LEVELS.filter(l => l.ch === c), got = lv.reduce((n, l) => n + (save.stars[l.id] || 0), 0);
  const next = CHAPTERS[c + 1], first = LEVELS.findIndex(l => l.ch === c + 1);
  $('chNum').textContent = `Глава ${c + 1} пройдена`;
  $('chTitle').textContent = ch.name.replace(/^Глава \d+\.\s*/, '');
  $('chStars').innerHTML = `★ ${got} <small>из ${lv.length * 3}</small>`;
  $('chNext').innerHTML = next && first >= 0 ? `Продолжение следует…<br><b>${next.name}</b><br>${next.intro}` : 'Продолжение следует…<br>Новые главы — скоро.';
  $('chGo').classList.toggle('hidden', !(next && first >= 0));
  $('chGo').onclick = () => startLevel(first);
  show('chapter');
  SFX.chapter();
}
$('chMenu').onclick = () => { game = null; show('menu'); };

// ---------- level ----------
const NIGHT_HINT = '🌙 Ночь: видно только у твоих башен и отрядов. Пошли пару бойцов на разведку — враг в темноте тебя тоже не видит.';
function startLevel(index, level = LEVELS[index], ai = true) {
  const state = createGame(level);
  // one AI per enemy faction; level.ai is a difficulty for all of them or { e: 'easy', e2: 'normal' }
  const ais = !ai ? [] : state.owners.filter(o => o !== state.player)
    .map(o => createAI(o, typeof level.ai === 'string' ? level.ai : level.ai[o] || 'easy', (Math.random() * 1e9) | 0));
  game = { index, level, state, ais, aiOn: ai, paused: false, ended: false, time: 0, acc: 0 };
  view.load(state, level);
  $('phone').classList.remove('attract'); setQuiet(false);
  $('lvlName').textContent = (level.moon ? '🌕 ' : level.night ? '🌙 ' : '') + (wxIcon(level) ? wxIcon(level) + ' ' : '') + (index < 0 ? level.name : `${level.id} · ${level.name}`);
  for (const k in starState) delete starState[k];
  game.starsLate = !!level.starsHint;
  $('sbar').classList.toggle('late', game.starsLate); $('sbar').classList.remove('reveal');
  starHud();
  const hint = $('hint');
  const text = level.hint || (level.night ? NIGHT_HINT : '');
  hint.textContent = text; hint.classList.toggle('hidden', !text); hint.style.opacity = 1;
  game.hintUntil = 9;
  closeUpgrade(); showNoPath(-1);
  show(null);
  window.TW.game = game;
}

// ---------- title: bots fight on a real map behind the menu (no sound, no input, no HUD) ----------
let attractN = 0;
function startAttract() {
  const id = ATTRACT.maps[attractN++ % ATTRACT.maps.length], level = HAND.find(l => l.id === id) || LEVELS.find(l => l.id === id);
  const state = createGame(level);
  const ais = state.owners.map(o => createAI(o, ATTRACT.ai, (Math.random() * 1e9) | 0));
  game = { index: -2, level, state, ais, aiOn: true, paused: false, ended: false, time: 0, acc: 0, attract: true };
  view.load(state, level);
  closeUpgrade(); showNoPath(-1); $('hint').classList.add('hidden');
  $('phone').classList.add('attract'); setQuiet(true);
  window.TW.game = game;
}

// M10: the stars on screen during the fight. The time star counts down to par and burns out after it; the tower
// star cracks at the first own tower lost and burns out past lossesOf(level). Gyms without a par show a plain clock.
const starState = {};
function setStar(id, state) {
  if (starState[id] === state) return;
  const el = $(id), first = !(id in starState);
  starState[id] = state;
  el.classList.remove('warn', 'crack', 'gone', 'won');
  if (state) el.classList.add(state);
  if (!first && (state === 'gone' || state === 'crack')) { el.classList.remove('hitfx'); void el.offsetWidth; el.classList.add('hitfx'); }
}
function starHud() {
  const s = game.state, plain = !TUNE.starHud || game.level.par >= 999, left = parOf(game.level) - s.time;
  $('sbar').classList.toggle('plain', plain);
  $('time').textContent = plain || left < 0 ? fmt(s.time) : fmt(Math.ceil(left));
  if (plain) return;
  setStar('stWin', s.result === 'win' ? 'won' : '');
  setStar('stFast', left < 0 ? 'gone' : left <= 10 ? 'warn' : '');
  const may = lossesOf(game.level);
  setStar('stSafe', s.lost > may ? 'gone' : s.lost ? 'crack' : '');
  $('lossTxt').textContent = `${s.lost}/${may}`;
}

// first level: the stars come in only after the first capture, so the opening has one idea — the swipe
function revealStars() {
  game.starsLate = false; game.hintHold = true;
  $('sbar').classList.remove('late'); $('sbar').classList.add('reveal');
  const hint = $('hint');
  hint.textContent = game.level.starsHint; hint.classList.remove('hidden'); hint.style.opacity = 1;
  game.hintUntil = game.time + 6;
}

function endLevel() {
  const s = game.state, win = s.result === 'win', level = game.level;
  game.ended = true;
  const stars = starsFor(s, level), g = starGoals(s, level), best = save.stars[level.id] || 0;
  const record = win && game.index >= 0 && stars > best; // gyms never write the save
  if (record) { save.stars[level.id] = stars; persist(); }
  if (win) SFX.win(); else SFX.lose();
  $('resTitle').textContent = win ? 'Победа!' : 'Поражение';
  // the earned stars pop in one by one, each in step with its goal line below
  const at = i => `animation-delay:${(0.35 + i * 0.45).toFixed(2)}s`;
  $('resStars').innerHTML = [0, 1, 2].map(i => `<i class="${i < stars ? 'on' : 'off'}" style="${at(i)}">★</i>`).join('');
  const goals = [
    ['Победа', '', g.win],
    [`Быстрее ${fmt(parOf(level))}`, fmt(s.time), g.fast],
    [`Потеряно башен ≤ ${lossesOf(level)}`, String(s.lost), g.safe],
  ];
  $('resGoals').innerHTML = !win ? '' : goals.map(([text, val, ok], i) =>
    `<div class="goal ${ok ? 'ok' : 'no'}" style="${at(i)}"><b>★</b><span>${text}</span><em>${val}</em><i>${ok ? '✓' : '✗'}</i></div>`).join('');
  $('resText').innerHTML = !win ? 'Все твои башни захвачены. Попробуй другой порядок атак.'
    : record && best ? `<span class="record" style="${at(3)}">Новый рекорд: ${'★'.repeat(stars)} (было ${'★'.repeat(best)})</span>`
    : stars < 3 ? `<span class="record" style="${at(3)}">Переиграй за ${'★'.repeat(3)}</span>` : '';
  $('nextBtn').classList.toggle('hidden', !win || game.index < 0);
  $('toLevels2').classList.toggle('hidden', game.index < 0);
  show('result');
}
const fmt = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// ---------- input: swipe along a road sends half, tap opens the upgrade button ----------
let drag = null, bubble = null;
const local = e => { const r = field.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

field.addEventListener('pointerdown', e => {
  unlockAudio(); loadSounds();
  if (!game || game.paused || game.ended) return;
  if (bubble && e.target === bubble.el) return;
  closeUpgrade();
  const p = local(e), id = view.towerAt(p.x, p.y);
  if (id < 0 || game.state.towers[id].owner !== game.state.player) return;
  drag = { tower: id, x0: p.x, y0: p.y, road: null, moved: 0 };
  try { field.setPointerCapture(e.pointerId); } catch { /* a synthetic event from a gym script */ }
});
field.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = local(e), dx = p.x - drag.x0, dy = p.y - drag.y0, len = Math.hypot(dx, dy);
  drag.moved = Math.max(drag.moved, len);
  drag.target = len > view.cellPx * TUNE.swipeStart ? pickTarget(drag.tower, p, dx, dy) : null;
  view.highlight(drag.target && drag.target.path);
  showNoPath(drag.target?.none ? drag.target.id : -1);
});
field.addEventListener('pointerup', () => {
  if (!drag) return;
  const d = drag; drag = null; view.highlight(null);
  if (d.target?.none) { // M05: no way there through own towers — nothing leaves
    game.state.events.push({ type: 'nopath', from: d.tower, tower: d.target.id });
    setTimeout(() => { if (!drag) showNoPath(-1); }, 700);
  } else if (d.target) {
    // the opening hint fades soon after the first send; the star hint stays its full time
    if (sendTo(game.state, d.tower, d.target.id, game.state.player) && !game.hintHold) game.hintUntil = Math.min(game.hintUntil, game.time + 1.5);
  } else if (d.moved < view.cellPx * Math.min(0.3, TUNE.swipeStart)) openUpgrade(d.tower);
});
field.addEventListener('pointercancel', () => { drag = null; view.highlight(null); showNoPath(-1); });

// Target of a swipe: the tower under the finger (any distance, reached through own towers; with no
// such way it is marked «нет пути» and nothing is sent), otherwise the neighbour whose road points
// closest to the swipe direction.
function pickTarget(tid, p, dx, dy) {
  const s = game.state, t = s.towers[tid], a = view.towerScreen(tid), me = s.player;
  const over = view.towerAt(p.x, p.y);
  if (over >= 0 && over !== tid) {
    const path = route(s, tid, over, me);
    return path ? { id: over, path } : { id: over, path: null, none: true };
  }
  let best = null, bestAng = TUNE.swipeAngle * Math.PI / 180;
  for (const r of t.roads) {
    const o = otherEnd(s.roads[r], tid), b = view.towerScreen(o);
    const ang = Math.abs(Math.atan2(dx * (b.y - a.y) - dy * (b.x - a.x), dx * (b.x - a.x) + dy * (b.y - a.y)));
    if (ang < bestAng) { bestAng = ang; best = { id: o, path: [r] }; }
  }
  return best;
}

function openUpgrade(tid) {
  const s = game.state, t = s.towers[tid];
  const el = document.createElement('div');
  const cost = upgradeCost(s, t);
  el.className = 'upg' + (t.lvl >= 3 || t.build || total(t.units) < cost ? ' no' : '');
  const time = buildTime(t.lvl);
  el.textContent = t.lvl >= 3 ? 'Макс. уровень' : t.build ? 'Строится…' : `▲ Ур. ${t.lvl + 1} за ${cost}` + (time > 0 ? ` · ${+time.toFixed(1)} с` : '');
  labels.appendChild(el);
  bubble = { el, tid, until: game.time + 5 };
  el.addEventListener('pointerdown', e => {
    e.stopPropagation();
    if (upgrade(game.state, tid, game.state.player)) closeUpgrade();
  });
}
function closeUpgrade() { if (bubble) { bubble.el.remove(); bubble = null; } }

// «нет пути» over a tower the swipe can't reach (-1 hides it)
const noPath = Object.assign(document.createElement('div'), { className: 'nopath hidden', textContent: 'нет пути' });
function showNoPath(id) {
  if (!noPath.isConnected) labels.appendChild(noPath); // view.load() empties the labels layer
  noPath.classList.toggle('hidden', id < 0);
  if (id >= 0) { // above the tower's badge (it stands at top + 0.12)
    const t = game.state.towers[id];
    view.place(noPath, W(t.x, t.z, view.towers[id].mesh.userData.top + 0.12));
    noPath.style.marginTop = -(view.towers[id].el.offsetHeight + 4) + 'px';
  }
}

// ---------- loop ----------
const DT = 1 / 60;
let last = performance.now(), clock = 0;
function frame(now) {
  const raw = Math.min((now - last) / 1000, 0.1), dt = raw * window.TW.timeScale; last = now; clock += dt;
  if (game && !game.paused && !game.ended) {
    game.acc += dt;
    while (game.acc >= DT) {
      game.acc -= DT; game.time += DT;
      for (const ai of game.ais) aiStep(game.state, ai, DT);
      step(game.state, DT);
    }
    if (game.attract) { // the title battle: on a result or after maxTime, the next map
      if ((game.state.result || game.time > ATTRACT.maxTime) && !game.endAt) game.endAt = game.time + ATTRACT.next;
      if (game.endAt && game.time >= game.endAt) startAttract();
    } else {
      if (game.starsLate && game.state.events.some(e => e.type === 'capture' && e.to === game.state.player)) revealStars();
      starHud();
      if (game.time > game.hintUntil) $('hint').style.opacity = 0;
      if (game.state.result && !game.endAt) game.endAt = game.time + 1.2;
      if (game.endAt && game.time >= game.endAt) endLevel();
    }
    if (bubble) {
      const t = game.state.towers[bubble.tid];
      if (t.owner !== game.state.player || game.time > bubble.until) closeUpgrade();
      else view.place(bubble.el, W(t.x, t.z, view.towers[bubble.tid].mesh.userData.top + 0.55));
    }
  }
  if (game) {
    view.sync(game.state, game.paused || game.ended ? 0 : dt, clock);
    window.TW.onFrame?.(game, raw);
    game.state.events.length = 0;
  } else SFX.beds(false, false); // the level list or the menu: the weather falls silent
  view.render();
  requestAnimationFrame(frame);
}

// debugging handle; gyms hook onFrame (sees the frame's events) and timeScale (slow motion)
window.TW = { view, LEVELS, startLevel, sendTo, game: null, ready: false, timeScale: 1, onFrame: null };
await loadKit();
const params = new URLSearchParams(location.search);
if (params.get('scene') === 'lookdev') {
  startLevel(-1, LOOKDEV, false);
  for (const [a, b, o] of LOOKDEV.sends) sendTo(game.state, a, b, o);
  for (let t = 0; t < LOOKDEV.warmup; t += DT) step(game.state, DT);
  game.state.events.length = 0;
} else if (params.get('gym')) {
  const gym = await import(`./gyms/${params.get('gym').toLowerCase()}.js`);
  gym.start({ startLevel, view, field, labels });
} else if (params.get('level')) { // one map straight away (playtests, the level board): a campaign id or a hand-map id
  const id = params.get('level'), i = LEVELS.findIndex(l => l.id === id);
  const hand = i < 0 && HAND.find(l => l.id === id);
  if (i >= 0) startLevel(i); else if (hand) startLevel(-1, hand); else show('menu');
} else show('menu');
initPwa(safeToReload);
requestAnimationFrame(now => { last = now; frame(now); window.TW.ready = true; });
