// Spire of Embers — UI. Renders engine state, handles input, persistence,
// achievements, run history and screenshot demo states (?shot=...).
import { CARDS, CARD, RELICS, RELIC, POTIONS, POTION, ENEMIES, CHARACTERS, EVENTS, ACTS, ASCENSIONS, MODIFIERS, ACHIEVEMENTS, KEYWORDS } from './data.js';
import * as E from './engine.js';
import { sfx, toggleSound, soundOn } from './audio.js';

const app = document.getElementById('app');
const $ = sel => app.querySelector(sel);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TYPE_NAME = { A: 'Attack', S: 'Skill', P: 'Power' };
const RAR_NAME = { B: 'Starter', C: 'Common', U: 'Uncommon', R: 'Rare', X: 'Special' };
const NODE_ICON = { combat: '⚔', elite: '☠', event: '?', shop: '◈', rest: '♨', treasure: '▣', boss: '♛' };
const NODE_NAME = { combat: 'Combat', elite: 'Elite', event: 'Event', shop: 'Shop', rest: 'Rest Site', treasure: 'Treasure', boss: 'Boss' };

let meta = loadMeta();
let G = null;              // current run
let ui = { screen: 'title', selectedCard: null, modal: null, tab: 'cards', setup: null, message: '' };

function loadMeta() {
  try { return JSON.parse(localStorage.getItem('soe-meta')) || {}; } catch { return {}; }
}
function saveMeta() { localStorage.setItem('soe-meta', JSON.stringify(meta)); }
meta.achievements = meta.achievements || {};
meta.history = meta.history || [];
meta.totals = meta.totals || { potions: 0, events: 0, spent: 0, cards: 0 };
meta.winsByChar = meta.winsByChar || {};
meta.bestAsc = meta.bestAsc || 0;

function unlock(id) {
  if (!meta.achievements[id]) {
    meta.achievements[id] = new Date().toISOString().slice(0, 10);
    const a = ACHIEVEMENTS.find(x => x[0] === id);
    if (a) ui.message = `🏆 Achievement unlocked: ${a[1]}`;
    saveMeta();
  }
}
function checkAchievements() {
  if (!G) return;
  const s = G.stats;
  if (s.kills > 0) unlock('firstBlood');
  if (s.elites > 0) unlock('eliteSlayer');
  if (s.bosses > 0) unlock('bossSlayer');
  if (G.gold >= 500) unlock('rich');
  if (G.relics.length >= 10) unlock('collector');
  if (G.deck.length >= 35) unlock('bigDeck');
  if (s.maxPoison >= 50) unlock('poison');
  if (s.maxStr >= 20) unlock('strength');
  if (s.maxBlock >= 100) unlock('block');
  if (meta.totals.potions >= 25) unlock('potions');
  if (meta.totals.events >= 20) unlock('events');
  if (meta.totals.spent >= 1000) unlock('shops');
  if (meta.totals.cards >= 1000) unlock('cards');
}
function saveRun() { if (G && !G.over) localStorage.setItem('soe-run', JSON.stringify(G)); }
function clearSave() { localStorage.removeItem('soe-run'); }
function rng() { const r = E.rngOf(G); return r; }
function commit(r) { E.saveRng(G, r); checkAchievements(); saveRun(); }

const charOf = () => CHARACTERS.find(c => c.id === G.char);
function cardHue(c) {
  const ch = CHARACTERS.find(x => x.id === c.char);
  return ch ? ch.hue : c.char === 'status' ? 0 : 45;
}
const CARD_GLYPH = { A: '⚔', S: '⛨', P: '✦' };
function cardHtml(inst, opts = {}) {
  const c = CARD[inst.id];
  const cost = c.tags.includes('xcost') ? 'X' : E.cardCost(inst);
  return `<button class="card rar-${c.rar} ${inst.up ? 'upgraded' : ''}" style="--hue:${cardHue(c)}"
    data-card="${inst.uid}" ${opts.disabled ? 'disabled' : ''} title="${esc(RAR_NAME[c.rar])} ${TYPE_NAME[c.type]}">
    <span class="cost">${c.tags.includes('unplayable') ? '—' : cost}</span>
    <span class="cname">${esc(c.name)}${inst.up ? '+' : ''}</span>
    <span class="art">${CARD_GLYPH[c.type]}</span>
    <span class="ctype">${TYPE_NAME[c.type]} · ${RAR_NAME[c.rar]}</span>
    <span class="ctext">${esc(E.describeCard(inst))}</span>
  </button>`;
}
function topbar() {
  if (!G) return '';
  const ch = charOf();
  const act = ACTS[Math.min(3, G.act - 1)];
  return `<div class="topbar">
    <span class="stat" style="color:hsl(${ch.hue},85%,70%)">${ch.glyph} <b>${esc(ch.name)}</b></span>
    <span class="stat">♥ ${G.hp}/${G.maxhp} <span class="hpbar"><i style="width:${Math.max(0, G.hp / G.maxhp * 100)}%"></i></span></span>
    <span class="stat gold">◈ ${G.gold} Gold</span>
    <span class="stat">Act ${G.act} · ${esc(act.name)} · Floor ${G.stats.floors + 1}</span>
    ${G.asc ? `<span class="stat red">Ascension ${G.asc}</span>` : ''}
    ${G.daily ? '<span class="stat blue">Daily Run</span>' : ''}
    <span class="spacer"></span>
    <span class="stat muted">Seed ${esc(G.seed)}</span>
    <button class="ghost" data-act="deck">Deck (${G.deck.length})</button>
    <button class="ghost" data-act="sound">${soundOn ? '🔊' : '🔇'}</button>
    <button class="ghost" data-act="help">?</button>
    <button class="ghost" data-act="quit">Abandon</button>
  </div>
  <div class="row" style="margin-bottom:10px">
    <span class="relic-row">${G.relics.map(id => `<span class="relic-chip" title="${esc(RELIC[id].text)}">◆ ${esc(RELIC[id].name)}</span>`).join('')}</span>
    <span class="spacer" style="flex:1"></span>
    ${G.potions.map((id, i) => `<button class="potion-chip" data-potion="${i}" title="${esc(POTION[id].text)}">⚗ ${esc(POTION[id].name)}</button>`).join('')}
    ${Array.from({ length: Math.max(0, G.potionSlots - G.potions.length) }).map(() => '<span class="potion-chip muted">⚗ empty</span>').join('')}
  </div>
  ${ui.message ? `<p class="panel" style="padding:8px 14px">${esc(ui.message)}</p>` : ''}`;
}

// ---------------- screens ----------------
function renderTitle() {
  const saved = localStorage.getItem('soe-run');
  app.innerHTML = `<div class="title-wrap">
    <div style="font-size:72px">♜</div>
    <h1 class="game-title">Spire of Embers</h1>
    <p class="subtitle">A roguelike deckbuilder — climb the burning tower, one hand of cards at a time.</p>
    <p class="muted">${CHARACTERS.length} characters · ${CARDS.length} cards · ${RELICS.length} relics · ${POTIONS.length} potions ·
    ${ENEMIES.filter(e => e.tier === 'normal').length} enemies · ${ENEMIES.filter(e => e.tier === 'elite').length} elites ·
    ${ENEMIES.filter(e => e.tier === 'boss').length} bosses · ${EVENTS.length} events · 3 acts · 15 ascensions · ${ACHIEVEMENTS.length} achievements</p>
    <div class="menu">
      ${saved ? '<button class="primary" data-act="continue">Continue Run</button>' : ''}
      <button class="${saved ? '' : 'primary'}" data-act="newrun">New Run</button>
      <button data-act="daily">Daily Run (${new Date().toISOString().slice(0, 10)})</button>
      <button data-act="compendium">Compendium</button>
      <button data-act="achievements">Achievements (${Object.keys(meta.achievements).length}/${ACHIEVEMENTS.length})</button>
      <button data-act="history">Run History</button>
      <button data-act="help">How to Play</button>
      <button data-act="sound">${soundOn ? '🔊 Sound: On' : '🔇 Sound: Off'}</button>
    </div>
    <p class="small muted">Keyboard: 1–9 play cards · E end turn · D view deck · Esc close. Progress saves automatically.</p>
  </div>`;
}
function renderSetup(daily = false) {
  const today = new Date().toISOString().slice(0, 10);
  ui.setup = ui.setup || { char: 'ember', asc: 0, seed: daily ? 'daily-' + today : String(Math.floor(Math.random() * 1e9)), mods: [], daily };
  const s = ui.setup;
  app.innerHTML = `<h1 class="center">${daily ? 'Daily Run' : 'Choose Your Climber'}</h1>
  <div class="grid chars">${CHARACTERS.map(ch => `
    <button class="char-card" style="--hue:${ch.hue};${s.char === ch.id ? 'box-shadow:0 0 0 3px #ffb35c' : ''}" data-char="${ch.id}">
      <div class="char-glyph">${ch.glyph}</div><h2>${esc(ch.name)}</h2>
      <p class="tagline">${esc(ch.tagline)}</p><p class="small">${esc(ch.mechanic)}</p>
      <p class="small">♥ ${ch.hp} HP · ⚡ ${ch.energy} Energy · Deck ${ch.deck.length} cards<br>
      Starting relic: <b>${esc(RELIC[ch.relic].name)}</b> — ${esc(RELIC[ch.relic].text)}<br>
      ${CARDS.filter(c => c.char === ch.id).length} unique cards ${meta.winsByChar[ch.id] ? '· ★ Won before' : ''}</p>
    </button>`).join('')}</div>
  <div class="panel" style="margin-top:16px">
    <div class="row">
      <label>Ascension <select id="asc">${[0, ...ASCENSIONS.map((_, i) => i + 1)].map(a =>
        `<option value="${a}" ${s.asc === a ? 'selected' : ''}>${a === 0 ? 'None' : ASCENSIONS[a - 1]}</option>`).join('')}</select></label>
      <label>Seed <input id="seed" value="${esc(s.seed)}" ${daily ? 'disabled' : ''} size="18"></label>
      <button class="ghost" data-act="randomseed" ${daily ? 'disabled' : ''}>🎲 Random</button>
    </div>
    <h3>Custom Modifiers</h3>
    <div class="row">${MODIFIERS.map(([id, name, desc]) => `
      <label class="relic-chip" title="${esc(desc)}"><input type="checkbox" data-mod="${id}" ${s.mods.includes(id) ? 'checked' : ''}> ${name}</label>`).join('')}</div>
    <p class="small muted" id="moddesc"></p>
    <div class="row" style="margin-top:12px">
      <button class="primary" data-act="start" style="font-size:19px">Begin the Climb ♜</button>
      <button data-act="title">Back</button>
    </div>
  </div>`;
}
function renderMap() {
  const reach = E.reachable(G).map(n => n.id);
  const W = 860, rowH = 64, H = G.map.length * rowH + 40;
  const pos = n => ({ x: (n.col + 0.5) / n.cols * W, y: H - 30 - n.row * rowH });
  let lines = '';
  for (const row of G.map) for (const n of row) for (const nid of n.next) {
    const t = E.nodeById(G, nid), a = pos(n), b = pos(t);
    lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${reach.includes(nid) && G.node === n.id ? '#ffb35c' : '#4a3560'}" stroke-width="2" stroke-dasharray="5 5"/>`;
  }
  const act = ACTS[Math.min(3, G.act - 1)];
  app.innerHTML = topbar() + `<h2 class="center">Act ${G.act}: ${esc(act.name)}</h2>
  <p class="center muted">${esc(act.desc)} Choose your path — ⚔ combat · ☠ elite · ? event · ◈ shop · ♨ rest · ▣ treasure · ♛ boss</p>
  <div class="map-wrap"><div class="map" style="width:${W}px;height:${H}px">
    <svg width="${W}" height="${H}">${lines}</svg>
    ${G.map.flat().map(n => { const p = pos(n); return `<button class="map-node ${n.type} ${n.done ? 'done' : ''} ${reach.includes(n.id) ? 'avail' : ''}"
      style="left:${p.x}px;top:${p.y}px" data-node="${n.id}" ${reach.includes(n.id) ? '' : 'disabled'}
      title="${NODE_NAME[n.type]} — Floor ${n.row + 1}">${NODE_ICON[n.type]}</button>`; }).join('')}
  </div></div>`;
}
function buffText(o, isPlayer) {
  const parts = [];
  if (o.block) parts.push(`<span class="block-badge">⛨ ${o.block}</span>`);
  if (o.str) parts.push(`Str ${o.str}`); if (o.dex) parts.push(`Dex ${o.dex}`);
  if (o.focus) parts.push(`Focus ${o.focus}`); if (o.vuln) parts.push(`<span class="red">Vuln ${o.vuln > 90 ? '∞' : o.vuln}</span>`);
  if (o.weak) parts.push(`<span class="blue">Weak ${o.weak}</span>`); if (o.frail) parts.push(`Frail ${o.frail}`);
  if (o.poison) parts.push(`<span class="green">☠ Poison ${o.poison}</span>`);
  if (o.thorns) parts.push(`Thorns ${o.thorns}`); if (o.artifact) parts.push(`Artifact ${o.artifact}`);
  if (o.regen) parts.push(`Regen ${o.regen}`); if (o.plated) parts.push(`Plated ${o.plated}`);
  if (o.metallicize) parts.push(`Metallicize ${o.metallicize}`); if (o.ritual) parts.push(`Ritual ${o.ritual}`);
  if (o.intangible) parts.push(`Intangible ${o.intangible}`);
  return parts.join(' · ');
}
function renderCombat() {
  const cb = G.combat, ch = charOf();
  const act = ACTS[Math.min(3, G.act - 1)];
  app.innerHTML = topbar() + `
  <div class="arena ${ui.shake ? 'shake' : ''}" style="--hue:${act.hue}">
    <div class="fighter player">
      <div class="body" style="color:hsl(${ch.hue},85%,68%)">${ch.glyph}</div>
      <b>${esc(ch.name.split(',')[0])}</b>
      <div>♥ ${G.hp}/${G.maxhp}</div><div class="buffs">${buffText(cb, true)}</div>
    </div>
    <div style="text-align:center"><div class="energy-orb">⚡${cb.energy}/${cb.maxEnergy}</div>
      <div class="small">Turn ${cb.turn}</div></div>
    ${cb.enemies.map((e, i) => `<div class="fighter enemy ${ui.selectedCard ? 'targetable' : ''}" data-enemy="${i}" style="--hue:${e.hue};${e.hp <= 0 ? 'opacity:.25;filter:grayscale(1)' : ''}">
      ${e.hp > 0 ? `<div class="intent ${/Buff/.test(E.intentText(G, e)) ? 'buff' : /Debuff/.test(E.intentText(G, e)) ? 'debuff' : ''}" title="Intent">${esc(E.intentText(G, e))}</div>` : '<div class="intent buff">Defeated</div>'}
      <div class="body">${e.glyph}</div><b>${esc(e.name)}</b>
      <div>♥ ${Math.max(0, e.hp)}/${e.maxhp} <span class="hpbar" style="width:110px"><i style="width:${Math.max(0, e.hp / e.maxhp * 100)}%"></i></span></div>
      <div class="buffs">${buffText(e)}</div>
    </div>`).join('')}
    ${cb.floaters.map((f, i) => `<span class="floater ${f.kind}" style="left:${f.target === 'you' ? 12 : 55 + i * 7}%;top:${34 + (i % 3) * 9}%">${esc(f.text)}</span>`).join('')}
  </div>
  <div class="row" style="justify-content:space-between;margin-top:10px">
    <span class="piles">
      <button class="pile-btn" data-act="pile-draw">Draw pile (${cb.drawPile.length})</button>
      <button class="pile-btn" data-act="pile-discard">Discard (${cb.discard.length})</button>
      <button class="pile-btn" data-act="pile-exhaust">Exhaust (${cb.exhaustPile.length})</button>
    </span>
    <span class="small muted">${ui.selectedCard ? 'Choose a target enemy…' : 'Click a card to play it (keys 1–9). Attacks target the first enemy unless you pick one.'}</span>
    <button class="primary" data-act="endturn" style="font-size:18px">End Turn (E)</button>
  </div>
  <div class="hand">${cb.hand.map(inst => cardHtml(inst, { disabled: !E.canPlay(G, inst) })).join('') || '<p class="muted">No cards in hand.</p>'}</div>
  ${cb.log.length ? `<div class="log">${cb.log.slice(-5).map(esc).join('<br>')}</div>` : ''}`;
  cb.floaters = [];
  ui.shake = false;
}

function renderReward() {
  const r = G.reward;
  app.innerHTML = topbar() + `<div class="panel center">
    <h1>Victory!</h1>
    <p>◈ +${r.gold} Gold ${r.potion ? `· ⚗ Gained ${esc(POTION[r.potion].name)}` : ''}
    ${r.relic ? `· ◆ Gained relic <b>${esc(RELIC[r.relic].name)}</b> — ${esc(RELIC[r.relic].text)}` : ''}</p>
    ${r.bossRelics ? `<h2>Choose a Boss Relic</h2><div class="row" style="justify-content:center">
      ${r.bossRelics.map(id => `<button class="choice-btn" style="width:290px" data-bossrelic="${id}"><b>◆ ${esc(RELIC[id].name)}</b><br><span class="small">${esc(RELIC[id].text)}</span></button>`).join('')}
      <button class="choice-btn" style="width:290px" data-bossrelic="">Skip relic</button></div>` : ''}
    <h2>Add a Card to Your Deck</h2>
    <div class="hand">${r.cards.map(id => cardHtml({ uid: 'rw-' + id, id, up: false })).join('')}</div>
    <button data-act="skipcard">Skip card</button>
  </div>`;
}
function renderShop() {
  const s = G.shop;
  app.innerHTML = topbar() + `<h1 class="center">◈ The Merchant</h1>
  <p class="center muted">"Everything must go. Especially you, eventually."</p>
  <h2>Cards</h2><div class="shop-grid">${s.cards.map((it, i) => `<div class="center">
    ${cardHtml({ uid: 'shop-' + i, id: it.id, up: false }, { disabled: it.sold || G.gold < it.price })}
    <div class="price">${it.sold ? 'Sold' : '◈ ' + it.price}</div></div>`).join('')}</div>
  <h2>Relics</h2><div class="row">${s.relics.map((it, i) => `<button data-shoprelic="${i}" ${it.sold || G.gold < it.price ? 'disabled' : ''}>
    ◆ <b>${esc(RELIC[it.id].name)}</b> <span class="price">◈ ${it.sold ? 'Sold' : it.price}</span><br><span class="small">${esc(RELIC[it.id].text)}</span></button>`).join('')}</div>
  <h2>Potions</h2><div class="row">${s.potions.map((it, i) => `<button data-shoppotion="${i}" ${it.sold || G.gold < it.price ? 'disabled' : ''}>
    ⚗ <b>${esc(POTION[it.id].name)}</b> <span class="price">◈ ${it.sold ? 'Sold' : it.price}</span><br><span class="small">${esc(POTION[it.id].text)}</span></button>`).join('')}</div>
  <h2>Services</h2><div class="row">
    <button data-act="shopremove" ${s.removed || G.gold < s.removePrice ? 'disabled' : ''}>Remove a card — ◈ ${s.removePrice}</button>
    <button class="primary" data-act="leaveshop">Leave Shop</button></div>`;
}
function renderRest() {
  const healAmt = Math.floor(G.maxhp * 0.3) + E.relicFx(G, 'restHealBonus');
  app.innerHTML = topbar() + `<div class="panel center"><div style="font-size:64px">♨</div>
  <h1>Rest Site</h1><p class="muted">The fire is warm. The Spire waits.</p>
  <div style="max-width:460px;margin:0 auto">
    <button class="choice-btn" data-act="rest-heal" ${E.hasRelic(G, 'coffeeDripper') ? 'disabled' : ''}>♥ Rest — heal ${healAmt} HP</button>
    <button class="choice-btn" data-act="rest-smith" ${E.hasRelic(G, 'fusionHammer') ? 'disabled' : ''}>⚒ Smith — upgrade a card</button>
    ${E.hasRelic(G, 'peacePipe') ? '<button class="choice-btn" data-act="rest-remove">☮ Toke — remove a card</button>' : ''}
    ${E.hasRelic(G, 'shovel') ? '<button class="choice-btn" data-act="rest-dig">⛏ Dig — gain a random relic</button>' : ''}
    <button class="choice-btn" data-act="rest-leave">Leave without resting</button>
  </div></div>`;
}
function renderEvent() {
  const ev = G.event;
  app.innerHTML = topbar() + `<div class="panel" style="max-width:720px;margin:0 auto">
  <h1 class="center">? ${esc(ev.name)}</h1><p style="font-size:17px;line-height:1.55">${esc(ev.text)}</p>
  ${ev.result ? `<p class="panel" style="background:rgba(255,179,92,.1)">${esc(ev.result)}</p>
    <button class="primary" data-act="event-continue">Continue</button>`
  : ev.choices.map((ch, i) => `<button class="choice-btn" data-eventchoice="${i}">${esc(ch[0])}</button>`).join('')}
  </div>`;
}
function renderTreasure() {
  app.innerHTML = topbar() + `<div class="panel center"><div style="font-size:72px">▣</div>
  <h1>Treasure!</h1><p>${esc(G.treasureText || '')}</p>
  <button class="primary" data-act="treasure-continue">Continue</button></div>`;
}
function renderEnd() {
  const s = G.stats, score = E.scoreRun(G);
  app.innerHTML = `<div class="title-wrap">
    <div style="font-size:76px">${G.victory ? '♛' : '☠'}</div>
    <h1 class="game-title" style="font-size:52px">${G.victory ? 'The Spire Falls Silent' : 'The Climb Ends'}</h1>
    <p class="subtitle">${G.victory ? 'You conquered the Spire of Embers.' : `Slain in Act ${G.act}, floor ${s.floors + 1}. The embers remember you.`}</p>
    <div class="panel" style="max-width:560px;margin:20px auto;text-align:left">
      <table>
      <tr><td>Character</td><td>${esc(charOf().name)}</td></tr>
      <tr><td>Seed / Ascension</td><td>${esc(G.seed)} / ${G.asc}</td></tr>
      <tr><td>Floors climbed</td><td>${s.floors}</td></tr>
      <tr><td>Enemies slain (elites / bosses)</td><td>${s.kills} (${s.elites} / ${s.bosses})</td></tr>
      <tr><td>Cards played · Damage dealt/taken</td><td>${s.cardsPlayed} · ${s.damageDealt}/${s.damageTaken}</td></tr>
      <tr><td>Deck size · Relics · Gold</td><td>${G.deck.length} · ${G.relics.length} · ${G.gold}</td></tr>
      <tr><td><b>Score</b></td><td><b>${score}</b></td></tr></table>
    </div>
    <div class="menu"><button class="primary" data-act="newrun">Climb Again</button>
    <button data-act="title">Title Screen</button></div></div>`;
}
function renderCompendium() {
  const tab = ui.tab;
  let body = '';
  if (tab === 'cards') {
    body = CHARACTERS.map(ch => `<h2 style="color:hsl(${ch.hue},85%,70%)">${ch.glyph} ${esc(ch.name)} (${CARDS.filter(c => c.char === ch.id).length})</h2>
      <div class="deck-grid">${CARDS.filter(c => c.char === ch.id).map(c => cardHtml({ uid: 'cp-' + c.id, id: c.id, up: false })).join('')}</div>`).join('')
      + `<h2>Colorless & Special (${CARDS.filter(c => c.char === 'any' || c.char === 'status').length})</h2>
      <div class="deck-grid">${CARDS.filter(c => c.char === 'any' || c.char === 'status').map(c => cardHtml({ uid: 'cp-' + c.id, id: c.id, up: false })).join('')}</div>`;
  } else if (tab === 'relics') {
    body = `<div class="ach-grid">${RELICS.map(r => `<div class="ach got"><b>◆ ${esc(r.name)}</b> <span class="muted small">${r.rar}</span><br><span class="small">${esc(r.text)}</span></div>`).join('')}</div>`;
  } else if (tab === 'potions') {
    body = `<div class="ach-grid">${POTIONS.map(p => `<div class="ach got"><b>⚗ ${esc(p.name)}</b> <span class="muted small">${p.rar}</span><br><span class="small">${esc(p.text)}</span></div>`).join('')}</div>`;
  } else if (tab === 'enemies') {
    body = ACTS.slice(0, 3).map(a => `<h2>Act ${a.n}: ${esc(a.name)}</h2><table>
      ${ENEMIES.filter(e => e.act === a.n).map(e => `<tr><td style="color:hsl(${e.hue},80%,65%);font-size:22px">${e.glyph}</td>
        <td><b>${esc(e.name)}</b></td><td>${e.tier}</td><td>♥ ~${e.hp}</td><td class="small muted">${e.moves.length} move patterns</td></tr>`).join('')}</table>`).join('')
      + `<h2>The Heart Below</h2><p>♥ ~800 — The Ember Heart awaits on Ascension 15 or after Act 3.</p>`;
  } else if (tab === 'events') {
    body = `<div class="ach-grid">${EVENTS.map(ev => `<div class="ach got"><b>? ${esc(ev.name)}</b><br><span class="small">${esc(ev.text)}</span></div>`).join('')}</div>`;
  }
  app.innerHTML = `<h1>Compendium</h1><div class="tabs">
    ${['cards','relics','potions','enemies','events'].map(t => `<button data-tab="${t}" class="${tab === t ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
    <button data-act="title">Back</button></div>${body}`;
}
function renderAchievements() {
  app.innerHTML = `<h1>Achievements (${Object.keys(meta.achievements).length}/${ACHIEVEMENTS.length})</h1>
  <div class="ach-grid">${ACHIEVEMENTS.map(([id, name, desc]) => `<div class="ach ${meta.achievements[id] ? 'got' : ''}">
    <b>${meta.achievements[id] ? '🏆' : '🔒'} ${esc(name)}</b><br><span class="small">${esc(desc)}</span>
    ${meta.achievements[id] ? `<br><span class="small muted">${meta.achievements[id]}</span>` : ''}</div>`).join('')}</div>
  <p><button data-act="title">Back</button></p>`;
}
function renderHistory() {
  app.innerHTML = `<h1>Run History</h1>${meta.history.length ? `<table>
    <tr><th>Date</th><th>Character</th><th>Result</th><th>Act/Floor</th><th>Asc</th><th>Score</th><th>Seed</th></tr>
    ${meta.history.slice().reverse().map(h => `<tr><td>${h.date}</td><td>${esc(h.char)}</td>
      <td>${h.victory ? '<span class="green">Victory</span>' : '<span class="red">Defeat</span>'}</td>
      <td>${h.act}/${h.floor}</td><td>${h.asc}</td><td>${h.score}</td><td class="small">${esc(h.seed)}</td></tr>`).join('')}
    </table>` : '<p class="muted">No finished runs yet. The Spire awaits.</p>'}
  <p><button data-act="title">Back</button></p>`;
}
function renderHelp() {
  app.innerHTML = `<div class="panel" style="max-width:820px;margin:0 auto">
  <h1>How to Play</h1>
  <p>Climb 3 acts of the Spire of Embers. Each act is a branching map of 15 floors ending in a boss.
  Win combats to draft cards, gain relics and potions, and forge a deck strong enough for the top.</p>
  <h2>Combat</h2><p>You draw 5 cards and gain 3 Energy each turn. Click a card to play it; Attacks hit the
  first enemy, or click a card then an enemy to choose a target. Enemy <b>intents</b> above their heads show
  what they will do next — Block before big hits, apply Weak/Vulnerable, stack Poison, and Exhaust wisely.
  Block disappears at the start of your turn unless a card or relic says otherwise.</p>
  <h2>Map nodes</h2><p>⚔ Combat · ☠ Elite (hard, drops a relic) · ? Event (choices with consequences) ·
  ◈ Shop (cards, relics, potions, card removal) · ♨ Rest (heal or upgrade) · ▣ Treasure · ♛ Boss (choose a boss relic).</p>
  <h2>Keywords</h2><table>${KEYWORDS.map(([k, v]) => `<tr><td><b>${k}</b></td><td>${v}</td></tr>`).join('')}</table>
  <h2>Meta</h2><p>15 Ascensions raise the difficulty; the Daily Run uses a shared date seed; Custom Modifiers
  bend the rules; achievements and run history persist between climbs. Runs save automatically — Continue from the title.</p>
  <h2>Keys</h2><p>1–9 play the nth card · E end turn · D view deck · Esc close dialogs.</p>
  <button class="primary" data-act="${G && !G.over ? 'backtogame' : 'title'}">Back</button></div>`;
}
function modalHtml() {
  if (!ui.modal) return '';
  const m = ui.modal;
  let inner = '';
  if (m.kind === 'cards') {
    inner = `<h2>${esc(m.title)}</h2><div class="deck-grid">${m.cards.map(inst =>
      cardHtml(inst, { disabled: m.pick && !m.canPick(inst) })).join('') || '<p class="muted">Empty.</p>'}</div>`;
  } else if (m.kind === 'confirm') {
    inner = `<h2>${esc(m.title)}</h2><p>${esc(m.text)}</p>
      <div class="row"><button class="primary" data-act="modal-yes">${esc(m.yes || 'Yes')}</button>
      <button data-act="modal-no">Cancel</button></div>`;
  }
  return `<div class="modal"><div class="modal-box">${inner}
    <p><button data-act="modal-close">Close (Esc)</button></p></div></div>`;
}
function render() {
  ui.message = ui.message || '';
  const s = ui.screen;
  if (s === 'title') renderTitle();
  else if (s === 'setup') renderSetup(ui.setup && ui.setup.daily);
  else if (s === 'map') renderMap();
  else if (s === 'combat') renderCombat();
  else if (s === 'reward') renderReward();
  else if (s === 'shop') renderShop();
  else if (s === 'rest') renderRest();
  else if (s === 'event') renderEvent();
  else if (s === 'treasure') renderTreasure();
  else if (s === 'end') renderEnd();
  else if (s === 'compendium') renderCompendium();
  else if (s === 'achievements') renderAchievements();
  else if (s === 'history') renderHistory();
  else if (s === 'help') renderHelp();
  if (ui.modal) app.insertAdjacentHTML('beforeend', modalHtml());
  document.getElementById('status').textContent = ui.message || s;
  ui.message = '';
}

// ---------------- flow ----------------
function startRun(setup) {
  G = E.newRun(setup);
  ui.screen = 'map'; ui.selectedCard = null;
  ui.message = `${charOf().name} begins the climb. Choose a path.`;
  saveRun(); render();
}
function finishRun(victory) {
  G.victory = victory; G.over = true;
  clearSave();
  meta.history.push({ date: new Date().toISOString().slice(0, 10), char: charOf().name,
    victory, act: G.act, floor: G.stats.floors + 1, asc: G.asc, score: E.scoreRun(G), seed: G.seed });
  if (victory) {
    meta.winsByChar[G.char] = (meta.winsByChar[G.char] || 0) + 1;
    meta.bestAsc = Math.max(meta.bestAsc, G.asc);
    unlock('victory');
    if (G.deck.length <= 10) unlock('smallDeck');
    if (G.asc >= 10) unlock('asc10');
    if (G.asc >= 15) unlock('asc15');
    if (Object.keys(meta.winsByChar).length >= 4) unlock('allChars');
    sfx.victory();
  } else sfx.defeat();
  if (G.daily) unlock('daily');
  saveMeta();
  ui.screen = 'end'; render();
}
function afterNode() {
  if (G.hp <= 0) return finishRun(false);
  if (G.pendingRemove > 0) {
    ui.modal = { kind: 'cards', title: `Remove ${G.pendingRemove} card(s) from your deck`, cards: G.deck, pick: 'remove', canPick: () => true };
    render(); return;
  }
  ui.screen = 'map'; saveRun(); render();
}
function enterNode(node) {
  const r = rng();
  if (G.node && E.hasRelic(G, 'wingBoots') && G.wingBootsLeft > 0) {
    const cur = E.nodeById(G, G.node);
    if (!cur.next.includes(node.id)) G.wingBootsLeft--;
  }
  G.node = node.id; node.done = true; G.stats.floors++;
  if (G.skipFloors > 0 && node.type === 'combat') G.skipFloors--;
  const type = node.type;
  if (type === 'combat' || type === 'elite' || type === 'boss') {
    E.startCombat(G, r, type === 'combat' ? 'normal' : type);
    ui.screen = 'combat'; sfx.turn();
  } else if (type === 'shop') { G.shop = E.makeShop(G, r); ui.screen = 'shop'; }
  else if (type === 'rest') ui.screen = 'rest';
  else if (type === 'event') { G.event = { ...r.pick(EVENTS), result: null, fight: null }; ui.screen = 'event'; }
  else if (type === 'treasure') {
    const relicId = E.gainRelic(G, r);
    let text = relicId ? `You found ◆ ${RELIC[relicId].name} — ${RELIC[relicId].text}` : 'You found 100 Gold.';
    if (E.hasRelic(G, 'matryoshka')) { const extra = E.gainRelic(G, r); if (extra) text += ` Matryoshka: also ◆ ${RELIC[extra].name}!`; }
    if (E.hasRelic(G, 'cursedKey')) { G.deck.push(E.mkCard('curseRegret')); text += ' The Cursed Key adds Regret to your deck.'; }
    G.treasureText = text; ui.screen = 'treasure'; sfx.gold();
  }
  commit(r); render();
}
function combatEnded() {
  const cb = G.combat, r = rng();
  if (G.hp <= 0) { commit(r); return finishRun(false); }
  if (cb.escaped) { ui.message = 'You escaped in a puff of smoke.'; commit(r); return afterNode(); }
  if (cb.type === 'elite' && cb.turn === 1) unlock('oneTurn');
  if (cb.type === 'boss' && !cb.tookDamage) unlock('flawless');
  if (cb.type === 'boss') {
    if (G.act === 1) unlock('act1');
    if (G.act === 2) unlock('act2');
    if (G.act >= 4) { unlock('heart'); commit(r); return finishRun(true); }
    if (G.act === 3) {
      if (G.asc >= 15 || G.mods.includes('endless')) {
        G.reward = E.combatReward(G, r); G.act = 4;
        G.map = [[{ id: '4-0-0', row: 0, col: 0, cols: 1, type: 'boss', next: [], done: false }]];
        G.node = null; ui.screen = 'reward'; commit(r); render(); return;
      }
      commit(r); return finishRun(true);
    }
  }
  G.reward = E.combatReward(G, r);
  if (cb.type === 'boss') {
    G.act++;
    G.map = E.genMap(G, r); G.node = null;
    ui.message = `Act ${G.act}: ${ACTS[G.act - 1].name}. The climb continues.`;
  }
  ui.screen = 'reward'; sfx.gold();
  commit(r); render();
}
function playSelected(uid, targetIdx = 0) {
  const r = rng();
  const before = G.hp;
  if (E.playCard(G, r, uid, targetIdx)) {
    const inst = G.combat.exhaustPile.concat(G.combat.discard).find(c => c.uid === uid);
    sfx[inst && CARD[inst.id].type === 'A' ? 'attack' : 'card']();
    if (G.hp < before) { ui.shake = true; sfx.hurt(); }
    ui.selectedCard = null;
    commit(r);
    if (G.combat.over) return combatEnded();
  }
  render();
}

// ---------------- input ----------------
app.addEventListener('click', ev => {
  const t = ev.target.closest('[data-act],[data-card],[data-node],[data-char],[data-enemy],[data-potion],[data-bossrelic],[data-shoprelic],[data-shoppotion],[data-eventchoice],[data-tab]');
  if (!t) return;
  const act = t.dataset.act;
  if (t.dataset.tab) { ui.tab = t.dataset.tab; render(); return; }
  if (t.dataset.char) { ui.setup.char = t.dataset.char; sfx.click(); render(); return; }
  if (t.dataset.node) { enterNode(E.nodeById(G, t.dataset.node)); return; }
  if (t.dataset.enemy !== undefined && ui.selectedCard) { playSelected(ui.selectedCard, Number(t.dataset.enemy)); return; }
  if (t.dataset.potion !== undefined && G && G.combat && ui.screen === 'combat') {
    const r = rng();
    if (E.usePotion(G, r, Number(t.dataset.potion), 0)) { meta.totals.potions++; sfx.potion(); commit(r); saveMeta(); if (G.combat.over) return combatEnded(); }
    render(); return;
  }
  if (t.dataset.bossrelic !== undefined) {
    const id = t.dataset.bossrelic;
    if (id) { const r = rng(); E.applyRelicPickup(G, r, id); commit(r); }
    G.reward.bossRelics = null; ui.message = id ? `Gained ◆ ${RELIC[id].name}.` : 'Relic skipped.';
    render(); return;
  }
  if (t.dataset.shoprelic !== undefined) {
    const it = G.shop.relics[Number(t.dataset.shoprelic)];
    if (!it.sold && G.gold >= it.price) {
      G.gold -= it.price; G.stats.goldSpent += it.price; meta.totals.spent += it.price; it.sold = true;
      const r = rng(); E.applyRelicPickup(G, r, it.id); commit(r); saveMeta(); sfx.gold();
    }
    render(); return;
  }
  if (t.dataset.shoppotion !== undefined) {
    const it = G.shop.potions[Number(t.dataset.shoppotion)];
    if (!it.sold && G.gold >= it.price && G.potions.length < G.potionSlots) {
      G.gold -= it.price; G.stats.goldSpent += it.price; meta.totals.spent += it.price; it.sold = true;
      G.potions.push(it.id); sfx.potion(); saveMeta(); saveRun();
    } else if (G.potions.length >= G.potionSlots) ui.message = 'Potion slots are full.';
    render(); return;
  }
  if (t.dataset.eventchoice !== undefined) {
    const r = rng();
    const res = E.applyEventChoice(G, r, G.event.choices[Number(t.dataset.eventchoice)]);
    meta.totals.events++; saveMeta();
    if (res.failed) { ui.message = res.result; commit(r); render(); return; }
    G.event.result = res.result; G.event.fight = res.fight;
    commit(r); render(); return;
  }
  if (t.dataset.card) {
    const uid = t.dataset.card;
    if (ui.modal && ui.modal.pick) return modalPick(uid);
    if (ui.screen === 'reward' && uid.startsWith('rw-')) {
      const id = uid.slice(3);
      G.deck.push(E.mkCard(id));
      ui.message = `Added ${CARD[id].name} to your deck.`;
      G.reward = null; sfx.card(); return afterNode();
    }
    if (ui.screen === 'shop' && uid.startsWith('shop-')) {
      const it = G.shop.cards[Number(uid.slice(5))];
      if (!it.sold && G.gold >= it.price) {
        G.gold -= it.price; G.stats.goldSpent += it.price; meta.totals.spent += it.price; it.sold = true;
        G.deck.push(E.mkCard(it.id)); sfx.gold(); saveMeta(); saveRun();
      }
      render(); return;
    }
    if (ui.screen === 'combat') {
      const inst = G.combat.hand.find(c => c.uid === Number(uid));
      if (!inst) return;
      const alive = E.alive(G.combat);
      const needsTarget = CARD[inst.id].type === 'A' || /poison:|vuln:|weak:/.test(CARD[inst.id].fx);
      if (needsTarget && alive.length > 1 && ui.selectedCard !== inst.uid) {
        ui.selectedCard = inst.uid; ui.message = `Target for ${CARD[inst.id].name}: click an enemy.`;
        render(); return;
      }
      playSelected(inst.uid, 0);
    }
    return;
  }
  if (!act) return;
  sfx.click();
  const r = G ? rng() : null;
  switch (act) {
    case 'title': ui.screen = 'title'; ui.setup = null; break;
    case 'newrun': ui.setup = null; ui.screen = 'setup'; renderSetup(false); return;
    case 'daily': ui.setup = null; ui.screen = 'setup'; renderSetup(true); return;
    case 'continue': {
      try { G = JSON.parse(localStorage.getItem('soe-run')); ui.screen = G.combat && !G.combat.over ? 'combat' : 'map'; }
      catch { ui.message = 'Save data was corrupted.'; }
      break;
    }
    case 'randomseed': ui.setup.seed = String(Math.floor(Math.random() * 1e9)); break;
    case 'start': {
      const s = ui.setup;
      s.asc = Number($('#asc').value);
      s.seed = $('#seed').value || s.seed;
      s.mods = [...app.querySelectorAll('[data-mod]:checked')].map(x => x.dataset.mod);
      startRun(s); return;
    }
    case 'compendium': ui.screen = 'compendium'; break;
    case 'achievements': ui.screen = 'achievements'; break;
    case 'history': ui.screen = 'history'; break;
    case 'help': ui.screen = 'help'; break;
    case 'backtogame': ui.screen = G.combat && !G.combat.over ? 'combat' : 'map'; break;
    case 'sound': toggleSound(); break;
    case 'quit': ui.modal = { kind: 'confirm', title: 'Abandon this run?', text: 'The run will end in defeat and be recorded in history.', yes: 'Abandon', onYes: () => finishRun(false) }; break;
    case 'deck': ui.modal = { kind: 'cards', title: `Your Deck (${G.deck.length})`, cards: [...G.deck].sort((a, b) => CARD[a.id].name.localeCompare(CARD[b.id].name)) }; break;
    case 'pile-draw': ui.modal = { kind: 'cards', title: 'Draw Pile (shuffled view)', cards: [...G.combat.drawPile].sort((a, b) => CARD[a.id].name.localeCompare(CARD[b.id].name)) }; break;
    case 'pile-discard': ui.modal = { kind: 'cards', title: 'Discard Pile', cards: G.combat.discard }; break;
    case 'pile-exhaust': ui.modal = { kind: 'cards', title: 'Exhaust Pile', cards: G.combat.exhaustPile }; break;
    case 'modal-close': case 'modal-no': ui.modal = null; break;
    case 'modal-yes': { const f = ui.modal.onYes; ui.modal = null; if (f) return f(); break; }
    case 'endturn': {
      const before = G.hp;
      E.endTurn(G, r);
      if (G.hp < before) { ui.shake = true; sfx.hurt(); } else sfx.turn();
      commit(r);
      if (G.combat.over) return combatEnded();
      break;
    }
    case 'skipcard': G.reward = null; return afterNode();
    case 'leaveshop': G.shop = null; return afterNode();
    case 'shopremove':
      ui.modal = { kind: 'cards', title: `Remove a card (◈ ${G.shop.removePrice})`, cards: G.deck, pick: 'shopremove', canPick: () => true };
      break;
    case 'rest-heal': E.heal(G, Math.floor(G.maxhp * 0.3) + E.relicFx(G, 'restHealBonus')); sfx.heal(); return afterNode();
    case 'rest-smith':
      ui.modal = { kind: 'cards', title: 'Smith: choose a card to upgrade', cards: G.deck, pick: 'smith', canPick: c => !c.up && CARD[c.id].rar !== 'X' };
      break;
    case 'rest-remove':
      ui.modal = { kind: 'cards', title: 'Toke: remove a card', cards: G.deck, pick: 'remove', canPick: () => true };
      break;
    case 'rest-dig': { const id = E.gainRelic(G, r); ui.message = id ? `You dug up ◆ ${RELIC[id].name}!` : 'You dug up 100 Gold.'; commit(r); return afterNode(); }
    case 'rest-leave': return afterNode();
    case 'event-continue': {
      const fight = G.event.fight; G.event = null;
      if (G.hp <= 0) return finishRun(false);
      if (fight) { E.startCombat(G, r, fight); ui.screen = 'combat'; commit(r); }
      else return afterNode();
      break;
    }
    case 'treasure-continue': return afterNode();
  }
  if (G && r) commit(r);
  render();
});
function modalPick(uid) {
  const pick = ui.modal.pick;
  const inst = G.deck.find(c => c.uid === Number(uid));
  if (!inst) return;
  if (pick === 'smith') { inst.up = true; ui.message = `Upgraded ${CARD[inst.id].name}+.`; ui.modal = null; sfx.heal(); return afterNode(); }
  if (pick === 'remove') {
    G.deck = G.deck.filter(c => c.uid !== inst.uid);
    ui.message = `Removed ${CARD[inst.id].name}.`;
    if (G.pendingRemove > 0) G.pendingRemove--;
    ui.modal = null;
    if (G.pendingRemove > 0) { ui.modal = { kind: 'cards', title: `Remove ${G.pendingRemove} more card(s)`, cards: G.deck, pick: 'remove', canPick: () => true }; render(); return; }
    return afterNode();
  }
  if (pick === 'shopremove') {
    if (G.gold < G.shop.removePrice) return;
    G.gold -= G.shop.removePrice; G.stats.goldSpent += G.shop.removePrice; meta.totals.spent += G.shop.removePrice;
    G.removeCount++; G.shop.removed = true;
    G.deck = G.deck.filter(c => c.uid !== inst.uid);
    ui.message = `Removed ${CARD[inst.id].name}.`; ui.modal = null; saveMeta(); saveRun(); render(); return;
  }
}
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') { ui.modal = null; ui.selectedCard = null; render(); return; }
  if (!G || ui.modal) return;
  if (ui.screen === 'combat') {
    if (ev.key >= '1' && ev.key <= '9') {
      const inst = G.combat.hand[Number(ev.key) - 1];
      if (inst && E.canPlay(G, inst)) playSelected(inst.uid, 0);
    } else if (ev.key.toLowerCase() === 'e') app.querySelector('[data-act="endturn"]')?.click();
    else if (ev.key.toLowerCase() === 'd') app.querySelector('[data-act="deck"]')?.click();
  }
});

// ---------------- boot / screenshot demo states ----------------
const params = new URLSearchParams(location.search);
function demoState(shot) {
  G = E.newRun({ char: 'ember', seed: params.get('seed') || 'embers-1', asc: 0, mods: [] });
  const r = rng();
  G.gold = 187; G.hp = 64;
  G.relics.push('anchor', 'vajra', 'lantern');
  G.potions.push('firePotion', 'blockPotion');
  G.deck.push(E.mkCard('cleave'), E.mkCard('inflame', true), E.mkCard('flamebarrier'), E.mkCard('offering'));
  if (shot === 'map') { G.node = G.map[0][1].id; G.map[0][1].done = true; G.stats.floors = 3; ui.screen = 'map'; }
  else if (shot === 'shop') { G.shop = E.makeShop(G, r); ui.screen = 'shop'; }
  else if (shot === 'reward') {
    E.startCombat(G, r, 'elite', ['gremlinNob']);
    G.reward = { gold: 32, cards: E.randomCardReward(G, r, 3), relic: 'bronzeScales', potion: 'strengthPotion', bossRelics: null };
    ui.screen = 'reward';
  } else { // combat (cover shot)
    E.startCombat(G, r, 'normal', ['cultist', 'jawWorm', 'acidSlime']);
    const cb = G.combat;
    cb.block = 12; cb.str = 2; cb.enemies[0].poison = 4; cb.enemies[1].vuln = 2;
    cb.hand = [E.mkCard('bash'), E.mkCard('cleave'), E.mkCard('flamebarrier'), E.mkCard('inflame', true), E.mkCard('offering')];
    ui.screen = 'combat';
  }
  commit(r);
}
if (params.get('shot')) {
  const shot = params.get('shot');
  if (shot === 'title') { ui.screen = 'title'; render(); }
  else { demoState(shot); render(); }
} else render();
