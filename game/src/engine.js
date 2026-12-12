// Spire of Embers — game engine: seeded RNG, map generation, combat rules,
// effect interpreter, rewards, shops and meta progression. Pure logic; the UI
// in main.js renders state and forwards player actions here.
import { CARDS, CARD, RELICS, RELIC, POTIONS, POTION, ENEMIES, ENEMY, CHARACTERS, EVENTS } from './data.js';

export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i++) { h ^= String(str).charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export class RNG {
  constructor(seed) { this.s = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0 || 1; }
  next() { this.s = (this.s + 0x6D2B79F5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(n) { return Math.floor(this.next() * n); }
  range(a, b) { return a + this.int(b - a + 1); }
  pick(arr) { return arr[this.int(arr.length)]; }
  shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = this.int(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
  chance(p) { return this.next() < p; }
}
export const parseFx = s => !s ? [] : s.split(',').map(p => { const [k, v] = p.split(':'); return [k, Number(v)]; });
export const fxOf = (card, up) => parseFx(up && card.up ? card.up : card.fx);
export function cardCost(inst) {
  const c = CARD[inst.id]; let cost = c.cost;
  for (const [k, v] of fxOf(c, inst.up)) if (k === 'cost') cost = v;
  if (inst.tempCost !== undefined && inst.tempCost !== null) cost = inst.tempCost;
  return cost;
}
const FX_TEXT = {
  dmg: v => `Deal ${v} damage.`, hits: v => `Hit ${v} times.`, dmgAll: v => `Deal ${v} damage to ALL enemies.`,
  block: v => `Gain ${v} Block.`, draw: v => `Draw ${v} card${v > 1 ? 's' : ''}.`, energy: v => `Gain ${v} Energy.`,
  str: v => `Gain ${v} Strength.`, dex: v => `Gain ${v} Dexterity.`, focus: v => `${v >= 0 ? 'Gain' : 'Lose'} ${Math.abs(v)} Focus.`,
  vuln: v => v >= 99 ? 'Apply Vulnerable for the whole combat.' : `Apply ${v} Vulnerable.`,
  vulnAll: v => `Apply ${v} Vulnerable to ALL enemies.`, weak: v => `Apply ${v} Weak.`,
  weakAll: v => `Apply ${v} Weak to ALL enemies.`, poison: v => `Apply ${v} Poison.`,
  poisonAll: v => `Apply ${v} Poison to ALL enemies.`, poisonRand: v => `Apply ${v} Poison to a random enemy.`,
  heal: v => `Heal ${v} HP.`, gold: v => `Gain ${v} Gold.`, maxhp: v => `Gain ${v} Max HP.`,
  thorns: v => `Gain ${v} Thorns.`, regen: v => `Gain ${v} Regen.`, artifact: v => `Gain ${v} Artifact.`,
  plated: v => `Gain ${v} Plated Armor.`, ritual: v => `Gain ${v} Ritual.`, metallicize: v => `Gain ${v} Metallicize.`,
  shiv: v => `Add ${v} Shiv${v > 1 ? 's' : ''} to your hand.`, wound: () => 'Add a Wound to your discard pile.',
  burnCard: v => `Next turn, draw ${v} extra card${v > 1 ? 's' : ''}.`, surge: v => `Next turn, gain ${v} extra Energy.`,
  upgradeHand: v => v > 90 ? 'Upgrade ALL cards in your hand.' : `Upgrade ${v} card in your hand.`,
  exhaustDraw: () => 'Exhaust a random card in hand, draw 1.', discardDraw: () => 'Discard 1 card, draw 1.',
  loseHp: v => `Lose ${v} HP.`, doubleStr: () => 'Double your Strength.', doubleBlock: () => 'Double your Block.',
  dmgBlock: () => 'Deal damage equal to your Block.', dmgAllX: v => `Deal ${v} damage to ALL enemies X times.`,
  dmgX: v => `Deal ${v} damage X times.`, blockX: v => `Gain ${v} Block X times.`,
  maxhpKill: v => `If this kills, gain ${v} Max HP.`, goldKill: v => `If this kills, gain ${v} Gold.`,
  healPerHit: () => 'Heal HP equal to unblocked damage dealt.', barricade: () => 'Block is not removed at turn start.',
  demon: v => `At turn start, gain ${v} Strength.`, thornAura: v => `Whenever you gain Block, deal ${v} damage to a random enemy.`,
  doublePoison: () => 'Double an enemy\u2019s Poison.', venomAura: v => `At turn start, apply ${v} Poison to ALL enemies.`,
  retainBlock: () => 'Block is retained next turn.', corpseBomb: () => 'When an enemy dies, it deals its Max HP as damage to ALL enemies.',
  envenom: () => 'Attacks apply 1 Poison.', intangible: v => `Gain ${v} Intangible.`,
  copyNext: () => 'Your next card is played twice.', weakX: v => `Apply ${v} Weak X times.`,
  strDownX: () => 'Enemy loses Strength equal to X.', dmgPerAttack: v => `Deal ${v} damage for each Attack played this turn.`,
  gamble: () => 'Discard your hand, draw that many.', echo: () => 'The first card each turn is played twice.',
  creative: () => 'At turn start, add a random Power to hand.', storm: () => 'Playing a Power deals 8 damage to a random enemy.',
  randomPower: () => 'Add a random Power to hand, cost 0.', randomCard: v => `Add ${v} random card${v > 1 ? 's' : ''} to hand.`,
  randomCardX: v => `Add ${v} random upgraded cards to hand, X times.`, focusDecay: () => 'Lose 1 Focus each turn.',
  genetic: v => `This card\u2019s Block permanently increases by ${v}.`, blades: () => 'At turn start, add a Shiv to hand.',
  shivBonus: v => `Shivs deal ${v} extra damage.`, afterImage: v => `Playing a card grants ${v} Block.`,
  retainBonus: v => `Retain ${v} extra card each turn.`, drawTo: v => `Draw until you have ${v} cards in hand.`,
  energyIfWeak: v => `If enemy is Weak, gain ${v} Energy.`, drawIfWeak: v => `If enemy is Weak, draw ${v} card.`,
  discardAll: () => 'Discard all non-Attack cards in hand.', doubleDmgNext: () => 'Attacks deal double damage next turn.',
  shivPerDiscard: () => 'Discard your hand; add a Shiv for each card discarded.',
  copyHand: v => `Add ${v} copies of a random card in hand.`, panache: v => `Every 5 cards played, deal ${v} damage to ALL enemies.`,
  bomb: v => `In 3 turns, deal ${v} damage to ALL enemies.`, healPct: v => `Heal ${v}% of Max HP.`,
  strDecay: v => `Lose ${v} Strength next turn.`, dexDecay: v => `Lose ${v} Dexterity next turn.`,
  fillPotions: () => 'Fill empty potion slots.', fairy: () => 'Revive at 30% HP on death.',
  escape: () => 'Escape this combat.', drawDiscard: () => 'Return a discard to hand at cost 0.',
  sneckoTurn: () => 'Randomize hand costs this turn.', randomPlay: v => `Play top ${v} cards of draw pile.`,
  burnEnd: v => `At end of turn, take ${v} damage.`, loseEnergyEnd: () => 'At end of turn, lose 1 Energy.',
  pain: () => 'Whenever you play a card, lose 1 HP.', weakSelf: () => 'At end of turn, gain 1 Weak.',
  decay: v => `At end of turn, take ${v} damage.`, regret: () => 'At end of turn, lose 1 HP per card in hand.',
  none: () => 'Unplayable.', cost: () => '',
};
export function describeCard(inst) {
  const c = CARD[inst.id];
  const parts = fxOf(c, inst.up).map(([k, v]) => (FX_TEXT[k] ? FX_TEXT[k](v) : '')).filter(Boolean);
  const tags = c.tags.split(',').filter(Boolean).map(t => t[0].toUpperCase() + t.slice(1) + '.');
  if (c.tags.includes('finale')) parts.push('Can only be played if your draw pile is empty.');
  return [...parts, ...tags].join(' ');
}

let UID = 1;
export const mkCard = (id, up = false) => ({ uid: UID++, id, up });

export function newRun(opts) {
  const ch = CHARACTERS.find(c => c.id === opts.char);
  const rng = new RNG(opts.seed);
  const G = {
    version: 1, char: ch.id, seed: String(opts.seed), asc: opts.asc || 0, mods: opts.mods || [],
    daily: !!opts.daily, rngState: rng.s, act: 1, floor: 0, gold: 99,
    hp: ch.hp, maxhp: ch.hp, deck: ch.deck.map(id => mkCard(id)),
    relics: [ch.relic], potions: [], potionSlots: 3, map: null, node: null,
    visited: [], combat: null, screen: 'map', reward: null, shop: null, event: null,
    stats: { kills: 0, elites: 0, bosses: 0, cardsPlayed: 0, goldEarned: 0, damageDealt: 0,
      damageTaken: 0, potionsUsed: 0, eventsSeen: 0, goldSpent: 0, floors: 0, maxPoison: 0, maxStr: 0, maxBlock: 0 },
    permStr: 0, removeCount: 0, log: [], over: false, victory: false, score: 0, endlessLoop: 0,
  };
  if (G.mods.includes('hoarder')) G.gold = 300;
  if (G.mods.includes('glass')) { G.maxhp = Math.floor(G.maxhp / 2); G.hp = G.maxhp; }
  if (G.mods.includes('swift')) { G.maxhp = Math.floor(G.maxhp * 0.8); G.hp = G.maxhp; }
  if (G.mods.includes('minimalist')) G.deck = G.deck.slice(0, 5);
  if (G.asc >= 6) G.hp -= 10;
  if (G.asc >= 10) G.deck.push(mkCard(rng.pick(['cursePain','curseDoubt','curseDecay','curseRegret'])));
  if (G.asc >= 11) G.potionSlots = 2;
  if (G.asc >= 14) { G.maxhp = Math.floor(G.maxhp * 0.9); G.hp = Math.min(G.hp, G.maxhp); }
  if (G.mods.includes('cursed')) { G.deck.push(mkCard('cursePain'), mkCard('curseDoubt')); gainRelic(G, rng, 'rare'); }
  G.map = genMap(G, rng);
  G.rngState = rng.s;
  return G;
}
export function rngOf(G) { const r = new RNG(1); r.s = G.rngState >>> 0; return r; }
export function saveRng(G, r) { G.rngState = r.s; }
export const hasRelic = (G, id) => G.relics.includes(id);
export function relicFx(G, key) {
  let sum = 0;
  for (const id of G.relics) for (const [k, v] of parseFx(RELIC[id].fx)) if (k === key) sum += v;
  return sum;
}

// ---------- map ----------
export function genMap(G, rng) {
  const rows = 15, nodes = [];
  for (let r = 0; r < rows; r++) {
    const count = r === rows - 1 ? 1 : rng.range(3, 5);
    const row = [];
    for (let i = 0; i < count; i++) {
      let type = 'combat';
      const roll = rng.next();
      if (r === 0) type = 'combat';
      else if (r === rows - 1) type = 'boss';
      else if (r === rows - 2) type = 'rest';
      else if (r === 8) type = 'treasure';
      else if (roll < 0.42) type = 'combat';
      else if (roll < 0.58) type = 'event';
      else if (roll < 0.70) type = (G.asc >= 1 || rng.chance(0.7)) ? 'elite' : 'combat';
      else if (roll < 0.82) type = 'rest';
      else if (roll < 0.93) type = 'shop';
      else type = 'treasure';
      row.push({ id: `${G.act}-${r}-${i}`, row: r, col: i, cols: count, type, next: [], done: false });
    }
    nodes.push(row);
  }
  for (let r = 0; r < rows - 1; r++) {
    for (const n of nodes[r]) {
      const targets = nodes[r + 1];
      const center = Math.round((n.col / Math.max(1, n.cols - 1)) * (targets.length - 1));
      const opts = [...new Set([center, center - 1, center + 1].filter(i => i >= 0 && i < targets.length))];
      rng.shuffle(opts);
      n.next = opts.slice(0, rng.range(1, Math.min(2, opts.length))).map(i => targets[i].id);
    }
    // guarantee every next-row node is reachable
    for (const t of nodes[r + 1]) {
      if (!nodes[r].some(n => n.next.includes(t.id))) {
        const src = rng.pick(nodes[r]); if (!src.next.includes(t.id)) src.next.push(t.id);
      }
    }
  }
  return nodes;
}
export const nodeById = (G, id) => G.map.flat().find(n => n.id === id);
export function reachable(G) {
  if (!G.node) return G.map[0];
  const cur = nodeById(G, G.node);
  if (hasRelic(G, 'wingBoots') && G.wingBootsLeft > 0) {
    const nextRow = G.map[cur.row + 1] || [];
    return nextRow;
  }
  return (cur.next || []).map(id => nodeById(G, id)).filter(Boolean);
}

// ---------- rewards / economy ----------
export function randomCardReward(G, rng, count = 3) {
  const pool = CARDS.filter(c => (c.char === G.char || c.char === 'any') && ['C','U','R'].includes(c.rar));
  const out = [];
  const rareChance = 0.03 + (G.rewardRareBonus || 0);
  for (let i = 0; i < count; i++) {
    const roll = rng.next();
    const rar = roll < rareChance ? 'R' : roll < 0.40 ? 'U' : 'C';
    let cands = pool.filter(c => c.rar === rar && !out.includes(c.id));
    if (!cands.length) cands = pool;
    out.push(rng.pick(cands).id);
  }
  G.rewardRareBonus = Math.min(0.4, (G.rewardRareBonus || 0) + 0.01);
  if (out.some(id => CARD[id].rar === 'R')) G.rewardRareBonus = 0;
  return out;
}
export function gainRelic(G, rng, rar) {
  const owned = new Set(G.relics);
  let pool = RELICS.filter(r => !owned.has(r.id) && r.rar !== 'starter' && (rar ? r.rar === rar : r.rar !== 'boss'));
  if (!pool.length) pool = RELICS.filter(r => !owned.has(r.id) && r.rar !== 'starter');
  if (!pool.length) { G.gold += 100; return null; }
  const weights = { common: 50, uncommon: 33, rare: 17, boss: 100 };
  let total = pool.reduce((a, r) => a + (weights[r.rar] || 10), 0), roll = rng.next() * total, chosen = pool[0];
  for (const r of pool) { roll -= weights[r.rar] || 10; if (roll <= 0) { chosen = r; break; } }
  applyRelicPickup(G, rng, chosen.id);
  return chosen.id;
}
export function applyRelicPickup(G, rng, id) {
  G.relics.push(id);
  for (const [k, v] of parseFx(RELIC[id].fx)) {
    if (k === 'maxhp') { G.maxhp += v; G.hp += v; }
    if (k === 'goldOnPickup') G.gold += v;
    if (k === 'potionSlots') G.potionSlots += v;
    if (k === 'upgradeOnPickup') for (let i = 0; i < v; i++) upgradeRandom(G, rng);
    if (k === 'innateRandom') { const c = rng.pick(G.deck); c.innate = true; }
    if (k === 'removeOnPickup') G.pendingRemove = (G.pendingRemove || 0) + v;
    if (k === 'transformStarters') G.deck = G.deck.map(c => ['strike','defend'].includes(c.id) ? mkCard(randomCardReward(G, rng, 1)[0]) : c);
    if (k === 'transformUpgrade') for (let i = 0; i < v; i++) { const c = rng.pick(G.deck); c.id = randomCardReward(G, rng, 1)[0]; c.up = true; }
    if (k === 'tinyHouse') { G.gold += 50; G.maxhp += 5; G.hp += 5; upgradeRandom(G, rng); G.deck.push(mkCard(randomCardReward(G, rng, 1)[0])); gainPotion(G, rng); }
    if (k === 'wingBoots') G.wingBootsLeft = v;
  }
}
export function upgradeRandom(G, rng) {
  const cands = G.deck.filter(c => !c.up && CARD[c.id].rar !== 'X');
  if (cands.length) rng.pick(cands).up = true;
}
export function gainPotion(G, rng) {
  if (hasRelic(G, 'sozu') || G.potions.length >= G.potionSlots) return null;
  const id = rng.pick(POTIONS).id; G.potions.push(id); return id;
}
export function heal(G, n) { G.hp = Math.min(G.maxhp, G.hp + n); }
export function hurtPlayer(G, n, combat) {
  if (combat) {
    if (combat.intangible > 0 && n > 0) n = 1;
    if (hasRelic(G, 'torii') && n > 0 && n <= relicFx(G, 'torii')) n = 1;
    if (hasRelic(G, 'tungstenRod') && n > 0) n = Math.max(0, n - 1);
    if (hasRelic(G, 'fossilizedHelix') && !combat.helixUsed && n > 0) { combat.helixUsed = true; return 0; }
  }
  G.hp -= n; G.stats.damageTaken += Math.max(0, n);
  if (G.hp <= 0) {
    const fairy = G.potions.indexOf('fairyBottle');
    if (fairy >= 0) { G.potions.splice(fairy, 1); G.hp = Math.floor(G.maxhp * 0.3); return n; }
    if (hasRelic(G, 'lizardTail') && !G.lizardUsed) { G.lizardUsed = true; G.hp = Math.floor(G.maxhp * 0.5); return n; }
    G.hp = 0; G.over = true;
  }
  return n;
}

// ---------- combat ----------
export function encounterFor(G, rng, type) {
  const act = Math.min(3, G.act);
  const normals = ENEMIES.filter(e => e.act === act && e.tier === 'normal');
  const elites = ENEMIES.filter(e => e.act === act && e.tier === 'elite');
  const bosses = ENEMIES.filter(e => e.act === act && e.tier === 'boss');
  if (type === 'boss') {
    if (G.act >= 4) return ['heart'];
    const b = rng.pick(bosses).id;
    return b === 'donu' || b === 'deca' ? ['donu', 'deca'] : [b];
  }
  if (type === 'elite') {
    const e = rng.pick(elites).id;
    return e === 'sentries' ? ['sentries','sentries','sentries'] : e === 'slavers' ? ['slaverBlue','slaverRed','taskmaster'] : [e];
  }
  const n = rng.chance(0.35) ? rng.range(2, 3) : 1;
  const weak = normals.filter(e => e.hp <= 60);
  return Array.from({ length: n }, () => rng.pick(n > 1 && weak.length ? weak : normals).id);
}
export function startCombat(G, rng, type, fixed) {
  const ids = fixed || encounterFor(G, rng, type);
  const hpMul = 0.9 * (1 + (G.endlessLoop || 0) * 0.25) * (G.mods.includes('doubled') ? 1.5 : 1) * (G.mods.includes('scholar') ? 1.2 : 1);
  const enemies = ids.map(id => {
    const base = ENEMY[id];
    let hp = Math.round(base.hp * rng.range(92, 108) / 100 * hpMul);
    if (type === 'elite' && hasRelic(G, 'preservedInsect')) hp = Math.round(hp * 0.75);
    if (type === 'normal' && G.asc >= 7) hp = Math.round(hp * 1.1);
    if (type === 'elite' && G.asc >= 8) hp = Math.round(hp * 1.1);
    if (type === 'boss' && G.asc >= 9) hp = Math.round(hp * 1.1);
    return { id, name: base.name, glyph: base.glyph, hue: base.hue, hp, maxhp: hp, block: 0,
      str: relicFx(G, 'enemyStr'), weak: 0, vuln: 0, poison: 0, thorns: 0, artifact: 0,
      ritual: 0, moveIdx: rng.int(base.moves.length), intent: null, asleep: id === 'lagavulin', charged: false, escaped: false };
  });
  const ch = CHARACTERS.find(c => c.id === G.char);
  const cb = {
    type, enemies, turn: 0, energy: 0, maxEnergy: ch.energy + relicFx(G, 'startEnergyMax') + (G.mods.includes('swift') ? 1 : 0),
    block: 0, str: (G.permStr || 0), dex: 0, focus: 0, weak: 0, vuln: 0, frail: 0, poison: 0,
    thorns: 0, artifact: 0, regen: 0, plated: 0, metallicize: 0, ritual: 0, intangible: 0,
    drawPile: rng.shuffle(G.deck.map(c => ({ ...c }))), hand: [], discard: [], exhaustPile: [],
    cardsThisTurn: 0, attacksThisTurn: 0, skillsThisTurn: 0, totalCards: 0, attacksTotal: 0,
    powers: {}, nextDraw: 0, nextEnergy: 0, retainBlock: false, copyNext: 0, doubleDmg: 0,
    log: [], floaters: [], over: false, won: false, escaped: false, firstHitDone: false,
    helixUsed: false, bombTurns: -1, bombDmg: 0, strDecay: 0, dexDecay: 0, focusDecay: 0,
    shuffleCount: 0, tookDamage: false, startHp: G.hp,
  };
  // innate cards first
  const innate = cb.drawPile.filter(c => CARD[c.id].tags.includes('innate') || c.innate);
  cb.drawPile = cb.drawPile.filter(c => !innate.includes(c));
  cb.hand.push(...innate);
  G.combat = cb;
  // relic start-of-combat effects
  cb.block += relicFx(G, 'startBlock') + (G.mods.includes('iron') ? 15 : 0);
  cb.str += relicFx(G, 'startStr'); cb.dex += relicFx(G, 'startDex');
  cb.focus += relicFx(G, 'startFocus'); cb.thorns += relicFx(G, 'startThorns');
  cb.plated += relicFx(G, 'startPlated');
  if (hasRelic(G, 'redSkull') && G.hp <= G.maxhp / 2) cb.str += 3;
  cb.str += G.deck.filter(c => CARD[c.id].tags.includes('curse')).length * relicFx(G, 'curseStr');
  heal(G, relicFx(G, 'startHeal'));
  if (type === 'boss') heal(G, relicFx(G, 'bossHeal'));
  for (const e of enemies) {
    e.vuln += relicFx(G, 'startVulnAll'); e.poison += relicFx(G, 'startPoisonAll');
  }
  for (let i = 0; i < relicFx(G, 'startShiv'); i++) cb.hand.push(mkCard('shiv'));
  for (const e of enemies) rollIntent(G, rng, e);
  startTurn(G, rng, true);
  return cb;
}
export function rollIntent(G, rng, e) {
  const moves = ENEMY[e.id].moves;
  e.intent = moves[e.moveIdx % moves.length];
  e.moveIdx++;
  if (e.asleep) e.intent = 'sleep:1';
}
export function intentText(G, e) {
  if (hasRelic(G, 'runicDome')) return '?';
  if (e.asleep) return 'Sleeping';
  return parseFx(e.intent).map(([k, v]) => {
    if (k === 'atk') { const h = e.intent.includes('x') ? Number(e.intent.split('x')[1]) : 1; return `⚔ ${Math.max(0, v + e.str)}${h > 1 ? '×' + h : ''}`; }
    if (k === 'block') return `⛨ ${v}`; if (k.startsWith('debuff')) return '☠ Debuff';
    if (k.startsWith('buff') || k === 'ritual' || k === 'thorns') return '▲ Buff';
    if (k === 'heal' || k === 'healAlly') return '✚ Heal'; if (k === 'steal') return '◈ Steal';
    if (k === 'charge') return '… Charging'; if (k === 'addStatus') return '▤ Status';
    return '•';
  }).join(' ');
}
function drawCards(G, rng, n) {
  const cb = G.combat;
  for (let i = 0; i < n; i++) {
    if (cb.hand.length >= 10) break;
    if (!cb.drawPile.length) {
      if (!cb.discard.length) break;
      cb.drawPile = rng.shuffle(cb.discard.splice(0));
      cb.shuffleCount++;
      if (hasRelic(G, 'sundial') && cb.shuffleCount % 3 === 0) cb.energy += 2;
    }
    const c = cb.drawPile.pop();
    if (hasRelic(G, 'sneckoEye') || G.mods.includes('chaos')) c.tempCost = rng.range(0, 3);
    cb.hand.push(c);
  }
}
export function startTurn(G, rng, first = false) {
  const cb = G.combat;
  cb.turn++;
  if (!first) {
    // player poison / regen at turn start
    if (cb.poison > 0) { hurtPlayer(G, cb.poison, cb); cb.poison--; }
    if (cb.regen > 0) { heal(G, cb.regen); cb.regen--; }
    if (cb.strDecay) { cb.str -= cb.strDecay; cb.strDecay = 0; }
    if (cb.dexDecay) { cb.dex -= cb.dexDecay; cb.dexDecay = 0; }
    if (cb.focusDecay) cb.focus -= cb.focusDecay;
    if (cb.intangible > 0) cb.intangible--;
  }
  if (!cb.powers.barricade && !cb.retainBlock) {
    cb.block = hasRelic(G, 'calipers') ? Math.max(0, cb.block - 15) : 0;
  }
  cb.retainBlock = false;
  cb.energy = cb.maxEnergy + cb.nextEnergy + (first ? relicFx(G, 'startEnergy') : 0)
    + (first && (cb.type !== 'normal') ? relicFx(G, 'eliteBossEnergy') : 0);
  if (hasRelic(G, 'iceCream') && !first) cb.energy += cb.savedEnergy || 0;
  cb.nextEnergy = 0;
  cb.cardsThisTurn = 0; cb.attacksThisTurn = 0; cb.skillsThisTurn = 0;
  if (cb.powers.demon) cb.str += cb.powers.demon;
  if (cb.powers.venomAura) for (const e of alive(cb)) e.poison += cb.powers.venomAura;
  if (cb.powers.creative) { const p = rng.pick(CARDS.filter(c => c.type === 'P' && (c.char === G.char || c.char === 'any'))); const inst = mkCard(p.id); inst.tempCost = 0; cb.hand.push(inst); }
  if (cb.powers.blades) cb.hand.push(mkCard('shiv'));
  if (hasRelic(G, 'mercuryHourglass')) for (const e of alive(cb)) damageEnemy(G, rng, e, 3, false);
  if (hasRelic(G, 'happyFlower') && cb.turn % 3 === 0) cb.energy += 1;
  if (hasRelic(G, 'incenseBurner') && cb.turn % 6 === 0) cb.intangible += 1;
  if (cb.turn === 2) cb.block += relicFx(G, 'turn2Block');
  if (cb.turn === 3) cb.block += relicFx(G, 'turn3Block');
  if (cb.bombTurns > 0 && --cb.bombTurns === 0) for (const e of alive(cb)) damageEnemy(G, rng, e, cb.bombDmg, false);
  const drawN = 5 + cb.nextDraw + (hasRelic(G, 'sneckoEye') ? 2 : 0) + (G.mods.includes('scholar') ? 1 : 0) - (G.mods.includes('iron') ? 1 : 0)
    + (cb.pocketwatchDraw || 0);
  cb.nextDraw = 0; cb.pocketwatchDraw = 0;
  drawCards(G, rng, Math.max(0, drawN - (first ? cb.hand.length : 0)) + (first ? 0 : 0));
  if (first && hasRelic(G, 'gamblingChip')) { /* UI offers redraw; engine keeps hand */ }
  checkCombatEnd(G, rng);
}
export const alive = cb => cb.enemies.filter(e => e.hp > 0 && !e.escaped);
export function damageEnemy(G, rng, e, raw, isAttack = true, opts = {}) {
  const cb = G.combat;
  if (e.hp <= 0) return 0;
  let dmg = raw;
  if (isAttack) {
    dmg += cb.str;
    if (opts.shiv) dmg += cb.powers.shivBonus || 0;
    if (G.mods.includes('glass')) dmg += 3;
    if (cb.attacksTotal === 0) dmg += relicFx(G, 'firstAttackBonus');
    if (cb.doubleDmg > 0) dmg *= 2;
    if (opts.penNib) dmg *= 2;
    if (cb.weak > 0) dmg = Math.floor(dmg * 0.75);
    if (e.vuln > 0) dmg = Math.floor(dmg * 1.5);
  }
  dmg = Math.max(0, dmg);
  const blocked = Math.min(e.block, dmg);
  e.block -= blocked;
  const dealt = dmg - blocked;
  e.hp -= dealt;
  G.stats.damageDealt += dealt;
  cb.floaters.push({ target: e.name, text: dealt > 0 ? `-${dealt}` : 'Blocked', kind: 'dmg' });
  if (e.asleep && dealt > 0) { e.asleep = false; rollIntent(G, rng, e); }
  if (cb.powers.envenom && isAttack && dealt >= 0) e.poison += 1;
  if (e.hp <= 0) onEnemyDeath(G, rng, e, opts);
  return dealt;
}
function onEnemyDeath(G, rng, e, opts = {}) {
  const cb = G.combat;
  G.stats.kills++;
  if (cb.type === 'elite') G.stats.elites++;
  if (cb.type === 'boss') G.stats.bosses++;
  if (G.mods.includes('vampire')) heal(G, 2);
  if (opts.maxhpKill) { G.maxhp += opts.maxhpKill; G.hp += opts.maxhpKill; }
  if (opts.goldKill && !hasRelic(G, 'ectoplasm')) G.gold += opts.goldKill;
  if (cb.powers.corpseBomb) for (const o of alive(cb)) if (o !== e) damageEnemy(G, rng, o, e.maxhp, false);
  cb.log.push(`${e.name} is defeated!`);
}
export function checkCombatEnd(G, rng) {
  const cb = G.combat; if (!cb || cb.over) return;
  if (G.hp <= 0) { cb.over = true; cb.won = false; G.over = true; return; }
  if (alive(cb).length === 0) { cb.over = true; cb.won = true; }
}
export function canPlay(G, inst) {
  const cb = G.combat, c = CARD[inst.id];
  if (c.tags.includes('unplayable')) {
    if (c.tags.includes('curse') && hasRelic(G, 'blueCandle')) return cb.energy >= 1;
    return false;
  }
  if (c.tags.includes('finale') && cb.drawPile.length) return false;
  if (hasRelic(G, 'velvetChoker') && cb.cardsThisTurn >= 6) return false;
  return cardCost(inst) <= cb.energy;
}
export function playCard(G, rng, uid, targetIdx = 0) {
  const cb = G.combat;
  const idx = cb.hand.findIndex(c => c.uid === uid);
  if (idx < 0) return false;
  const inst = cb.hand[idx], c = CARD[inst.id];
  if (!canPlay(G, inst)) return false;
  const x = c.tags.includes('xcost') ? cb.energy : 0;
  cb.energy -= c.tags.includes('xcost') ? cb.energy : cardCost(inst);
  cb.hand.splice(idx, 1);
  cb.cardsThisTurn++; cb.totalCards++; G.stats.cardsPlayed++;
  if (c.type === 'A') { cb.attacksThisTurn++; cb.attacksTotal++; }
  if (c.type === 'S') cb.skillsThisTurn++;
  // pain curse
  if (cb.hand.some(h => h.id === 'cursePain') || cb.discard.some(h => h.id === 'cursePain')) hurtPlayer(G, 1, cb);
  let times = 1 + (cb.copyNext > 0 ? 1 : 0) + (cb.powers.echo && cb.cardsThisTurn === 1 ? 1 : 0)
    + (hasRelic(G, 'unsettlingLamp') && cb.totalCards === 1 ? 1 : 0);
  if (cb.copyNext > 0) cb.copyNext--;
  const target = alive(cb)[targetIdx] || alive(cb)[0];
  for (let t = 0; t < times; t++) applyCardFx(G, rng, inst, target, x);
  // after-play hooks
  if (cb.powers.afterImage) cb.block += cb.powers.afterImage;
  if (cb.powers.cuts && c.type === 'A') for (const e of alive(cb)) damageEnemy(G, rng, e, cb.powers.cuts, false);
  if (cb.powers.panache && cb.totalCards % 5 === 0) for (const e of alive(cb)) damageEnemy(G, rng, e, cb.powers.panache, false);
  if (c.type === 'P') {
    heal(G, relicFx(G, 'urn'));
    if (cb.powers.storm) { const e = rng.pick(alive(cb)); if (e) damageEnemy(G, rng, e, 8 + cb.focus, false); }
    if (hasRelic(G, 'mummifiedHand') && cb.hand.length) rng.pick(cb.hand).tempCost = 0;
  }
  if (hasRelic(G, 'inkBottle') && cb.totalCards % 10 === 0) drawCards(G, rng, 1);
  if (cb.attacksThisTurn > 0 && cb.attacksThisTurn % 3 === 0 && c.type === 'A') {
    cb.dex += relicFx(G, 'kunai'); cb.str += relicFx(G, 'shuriken'); cb.block += relicFx(G, 'fan');
  }
  if (cb.skillsThisTurn > 0 && cb.skillsThisTurn % 3 === 0 && c.type === 'S') {
    for (const e of alive(cb)) damageEnemy(G, rng, e, relicFx(G, 'letterOpener'), false);
  }
  if (c.tags.includes('exhaust') || c.type === 'P') {
    cb.exhaustPile.push(inst);
    if (hasRelic(G, 'deadBranch')) cb.hand.push(mkCard(randomCardReward(G, rng, 1)[0]));
  } else cb.discard.push(inst);
  G.stats.maxStr = Math.max(G.stats.maxStr, cb.str);
  G.stats.maxBlock = Math.max(G.stats.maxBlock, cb.block);
  for (const e of cb.enemies) G.stats.maxPoison = Math.max(G.stats.maxPoison, e.poison);
  checkCombatEnd(G, rng);
  return true;
}
function applyDebuff(G, e, kind, n) {
  if (e.artifact > 0) { e.artifact--; return; }
  e[kind] += n;
}
function applyCardFx(G, rng, inst, target, x) {
  const cb = G.combat, c = CARD[inst.id];
  const fx = fxOf(c, inst.up);
  const get = k => { const f = fx.find(([kk]) => kk === k); return f ? f[1] : 0; };
  const penNib = hasRelic(G, 'penNib') && cb.attacksTotal > 0 && cb.attacksTotal % 10 === 0;
  for (const [k, v] of fx) {
    switch (k) {
      case 'cost': case 'none': break;
      case 'dmg': { const hits = get('hits') || 1; for (let i = 0; i < hits; i++) if (target) damageEnemy(G, rng, target, v, true, { shiv: inst.id === 'shiv', penNib, maxhpKill: get('maxhpKill'), goldKill: get('goldKill') }); break; }
      case 'hits': break;
      case 'dmgAll': for (const e of [...alive(cb)]) { const dealt = damageEnemy(G, rng, e, v, true, { penNib }); if (get('healPerHit')) heal(G, dealt); } break;
      case 'dmgAllX': for (let i = 0; i < x; i++) for (const e of [...alive(cb)]) damageEnemy(G, rng, e, v, true); break;
      case 'dmgX': for (let i = 0; i < x; i++) if (target) damageEnemy(G, rng, target, v, true); break;
      case 'dmgBlock': if (target) damageEnemy(G, rng, target, cb.block - cb.str, true); break;
      case 'dmgPerAttack': if (target) damageEnemy(G, rng, target, v * Math.max(1, cb.attacksThisTurn - 1), true); break;
      case 'block': { const b = Math.max(0, v + cb.dex) * (cb.frail > 0 ? 0.75 : 1); cb.block += Math.floor(b); if (cb.powers.thornAura) { const e = rng.pick(alive(cb)); if (e) damageEnemy(G, rng, e, cb.powers.thornAura, false); } break; }
      case 'blockX': cb.block += v * x + cb.dex; break;
      case 'doubleBlock': cb.block *= 2; break;
      case 'draw': drawCards(G, rng, v); break;
      case 'drawTo': drawCards(G, rng, Math.max(0, v - cb.hand.length)); break;
      case 'energy': cb.energy += v; break;
      case 'str': cb.str += v; break; case 'dex': cb.dex += v; break; case 'focus': cb.focus += v; break;
      case 'doubleStr': cb.str *= 2; break;
      case 'vuln': if (target) applyDebuff(G, target, 'vuln', v); break;
      case 'vulnAll': for (const e of alive(cb)) applyDebuff(G, e, 'vuln', v); break;
      case 'weak': if (target) applyDebuff(G, target, 'weak', v); break;
      case 'weakAll': for (const e of alive(cb)) applyDebuff(G, e, 'weak', v); break;
      case 'weakX': if (target) applyDebuff(G, target, 'weak', v * x); break;
      case 'strDownX': if (target) target.str -= x; break;
      case 'poison': if (target) target.poison += v; break;
      case 'poisonAll': for (const e of alive(cb)) e.poison += v; break;
      case 'poisonRand': { const hits = get('hits') || 1; for (let i = 0; i < hits; i++) { const e = rng.pick(alive(cb)); if (e) e.poison += v; } break; }
      case 'doublePoison': if (target) target.poison *= 2; break;
      case 'heal': heal(G, v); break;
      case 'healPct': heal(G, Math.floor(G.maxhp * v / 100)); break;
      case 'gold': if (!hasRelic(G, 'ectoplasm')) G.gold += v; break;
      case 'maxhp': G.maxhp += v; G.hp += v; break;
      case 'thorns': cb.thorns += v; break; case 'regen': cb.regen += v; break;
      case 'artifact': cb.artifact += v; break; case 'plated': cb.plated += v; break;
      case 'ritual': cb.ritual += v; break; case 'metallicize': cb.metallicize += v; break;
      case 'shiv': for (let i = 0; i < v; i++) if (cb.hand.length < 10) cb.hand.push(mkCard('shiv')); break;
      case 'wound': cb.discard.push(mkCard('woundCard')); break;
      case 'burnCard': cb.nextDraw += v; break;
      case 'surge': cb.nextEnergy += v; break;
      case 'upgradeHand': { const cands = cb.hand.filter(h => !h.up); (v > 90 ? cands : cands.slice(0, v)).forEach(h => h.up = true); break; }
      case 'exhaustDraw': if (cb.hand.length) { const i = rng.int(cb.hand.length); cb.exhaustPile.push(cb.hand.splice(i, 1)[0]); drawCards(G, rng, 1); } break;
      case 'discardDraw': if (cb.hand.length) { const i = rng.int(cb.hand.length); discardCard(G, cb.hand.splice(i, 1)[0]); drawCards(G, rng, 1); } break;
      case 'loseHp': hurtPlayer(G, v, cb); break;
      case 'barricade': cb.powers.barricade = 1; break;
      case 'demon': cb.powers.demon = (cb.powers.demon || 0) + v; break;
      case 'thornAura': cb.powers.thornAura = (cb.powers.thornAura || 0) + v; break;
      case 'venomAura': cb.powers.venomAura = (cb.powers.venomAura || 0) + v; break;
      case 'retainBlock': cb.retainBlock = true; break;
      case 'corpseBomb': cb.powers.corpseBomb = 1; break;
      case 'envenom': cb.powers.envenom = 1; break;
      case 'intangible': cb.intangible += v; break;
      case 'copyNext': cb.copyNext += v; break;
      case 'gamble': { const n = cb.hand.length; cb.hand.splice(0).forEach(h => discardCard(G, h)); drawCards(G, rng, n); break; }
      case 'echo': cb.powers.echo = 1; break;
      case 'creative': cb.powers.creative = 1; break;
      case 'storm': cb.powers.storm = 1; break;
      case 'randomPower': { const p = rng.pick(CARDS.filter(cc => cc.type === 'P' && (cc.char === G.char || cc.char === 'any'))); const i2 = mkCard(p.id); i2.tempCost = 0; cb.hand.push(i2); break; }
      case 'randomCard': for (let i = 0; i < v; i++) cb.hand.push(mkCard(randomCardReward(G, rng, 1)[0])); break;
      case 'randomCardX': for (let i = 0; i < x * v; i++) cb.hand.push(mkCard(randomCardReward(G, rng, 1)[0], true)); break;
      case 'focusDecay': cb.focusDecay += v; break;
      case 'genetic': break;
      case 'blades': cb.powers.blades = 1; break;
      case 'shivBonus': cb.powers.shivBonus = (cb.powers.shivBonus || 0) + v; break;
      case 'afterImage': cb.powers.afterImage = (cb.powers.afterImage || 0) + v; break;
      case 'retainBonus': cb.powers.retainBonus = (cb.powers.retainBonus || 0) + v; break;
      case 'energyIfWeak': if (target && target.weak > 0) cb.energy += v; break;
      case 'drawIfWeak': if (target && target.weak > 0) drawCards(G, rng, v); break;
      case 'discardAll': { const keep = cb.hand.filter(h => CARD[h.id].type === 'A'); cb.hand.filter(h => CARD[h.id].type !== 'A').forEach(h => discardCard(G, h)); cb.hand = keep; break; }
      case 'doubleDmgNext': cb.doubleDmg = 2; break;
      case 'shivPerDiscard': { const n = cb.hand.length; cb.hand.splice(0).forEach(h => discardCard(G, h)); for (let i = 0; i < n; i++) cb.hand.push(mkCard('shiv')); break; }
      case 'copyHand': if (cb.hand.length) { const src = rng.pick(cb.hand); for (let i = 0; i < v; i++) cb.hand.push({ ...src, uid: UID++, tempCost: 0 }); } break;
      case 'cuts': cb.powers.cuts = (cb.powers.cuts || 0) + v; break;
      case 'panache': cb.powers.panache = (cb.powers.panache || 0) + v; break;
      case 'bomb': cb.bombTurns = 3; cb.bombDmg = v; break;
      case 'strDecay': cb.strDecay += v; break;
      case 'dexDecay': cb.dexDecay += v; break;
      case 'fillPotions': while (G.potions.length < G.potionSlots) if (!gainPotion(G, rng)) break; break;
      case 'fairy': case 'escape': break;
      case 'drawDiscard': if (cb.discard.length) { const i = rng.int(cb.discard.length); const c2 = cb.discard.splice(i, 1)[0]; c2.tempCost = 0; cb.hand.push(c2); } break;
      case 'sneckoTurn': cb.hand.forEach(h => h.tempCost = rng.range(0, 3)); break;
      case 'randomPlay': for (let i = 0; i < v; i++) { if (!cb.drawPile.length) break; const c2 = cb.drawPile.pop(); cb.hand.push(c2); c2.tempCost = 0; playCard(G, rng, c2.uid, 0); } break;
    }
  }
}
function discardCard(G, inst) {
  const cb = G.combat;
  cb.discard.push(inst);
  cb.block += relicFx(G, 'discardBlock');
  if (inst.id === 'reflex') drawCards(G, rngOf(G), inst.up ? 3 : 2);
  if (inst.id === 'tactician') cb.energy += inst.up ? 2 : 1;
}
export function endTurn(G, rng) {
  const cb = G.combat;
  // end-of-turn card effects
  for (const h of [...cb.hand]) {
    if (h.id === 'burnCard2') hurtPlayer(G, 2, cb);
    if (h.id === 'curseDecay') hurtPlayer(G, 2, cb);
    if (h.id === 'curseDoubt' && cb.artifact === 0) cb.weak += 1;
    if (h.id === 'curseRegret') hurtPlayer(G, cb.hand.length, cb);
    if (h.id === 'voidCard') cb.energy = Math.max(0, cb.energy - 1);
  }
  if (hasRelic(G, 'stoneCalendar') && cb.turn === 7) for (const e of alive(cb)) damageEnemy(G, rng, e, 52, false);
  cb.block += cb.metallicize + cb.plated;
  if (cb.ritual) cb.str += cb.ritual;
  if (hasRelic(G, 'pocketwatch') && cb.cardsThisTurn <= 3) cb.pocketwatchDraw = 3;
  cb.savedEnergy = cb.energy;
  const retainN = (cb.powers.retainBonus || 0) + (hasRelic(G, 'runicPyramid') ? 99 : 0);
  let retained = 0;
  const keep = [];
  for (const h of cb.hand) {
    const tags = CARD[h.id].tags;
    if (tags.includes('ethereal')) cb.exhaustPile.push(h);
    else if (tags.includes('retain') || retained < retainN) { keep.push(h); retained++; }
    else discardCard(G, h);
  }
  cb.hand = keep;
  if (cb.weak > 0) cb.weak--; if (cb.vuln > 0) cb.vuln--; if (cb.frail > 0) cb.frail--;
  checkCombatEnd(G, rng);
  if (cb.over) return;
  enemyTurn(G, rng);
  if (!cb.over) startTurn(G, rng);
}
function enemyTurn(G, rng) {
  const cb = G.combat;
  for (const e of alive(cb)) {
    if (e.poison > 0) { e.hp -= e.poison; cb.floaters.push({ target: e.name, text: `☠-${e.poison}`, kind: 'poison' }); e.poison--; if (e.hp <= 0) { onEnemyDeath(G, rng, e); continue; } }
    e.block = 0;
    if (e.asleep) { e.asleep = false; rollIntent(G, rng, e); continue; }
    const move = e.intent;
    for (const part of move.split(',')) {
      const [k, raw] = part.split(':');
      if (k === 'atk') {
        const [base, hitsS] = raw.split('x'); const hits = Number(hitsS || 1);
        for (let i = 0; i < hits; i++) {
          let dmg = Number(base) + e.str;
          if (cb.type === 'normal' && G.asc >= 2) dmg += 1;
          if (cb.type === 'elite' && G.asc >= 3) dmg += 1;
          if (cb.type === 'boss' && G.asc >= 4) dmg += 1;
          if (e.weak > 0) dmg = Math.floor(dmg * 0.75);
          if (cb.vuln > 0) dmg = Math.floor(dmg * 1.5);
          const blocked = Math.min(cb.block, dmg); cb.block -= blocked;
          const dealt = hurtPlayer(G, dmg - blocked, cb);
          if (dealt > 0) {
            cb.tookDamage = true;
            if (!cb.firstHitDone) { cb.firstHitDone = true; drawCards(G, rng, relicFx(G, 'firstHitDraw')); }
          }
          cb.floaters.push({ target: 'you', text: dealt > 0 ? `-${dealt}` : 'Blocked', kind: 'hurt' });
          if (cb.thorns > 0) damageEnemy(G, rng, e, cb.thorns, false);
          if (G.hp <= 0) break;
        }
      } else if (k === 'block') e.block += Number(raw);
      else if (k === 'buffStr') e.str += Number(raw);
      else if (k === 'buffStrAlly') for (const o of alive(cb)) o.str += Number(raw);
      else if (k === 'ritual') e.ritual += Number(raw);
      else if (k === 'thorns') e.thorns += Number(raw);
      else if (k === 'heal') e.hp = Math.min(e.maxhp, e.hp + Number(raw));
      else if (k === 'healAlly') { const o = alive(cb).sort((a, b) => a.hp - b.hp)[0]; if (o) o.hp = Math.min(o.maxhp, o.hp + Number(raw)); }
      else if (k === 'steal') G.gold = Math.max(0, G.gold - Number(raw));
      else if (k === 'addStatus') { const id = CARD[raw] ? raw : 'woundCard'; cb.discard.push(mkCard(id)); }
      else if (k.startsWith('debuff')) {
        const kind = k === 'debuffWeak' ? 'weak' : k === 'debuffVuln' ? 'vuln' : 'frail';
        if (kind === 'weak' && hasRelic(G, 'ginger')) continue;
        if (kind === 'frail' && hasRelic(G, 'turnip')) continue;
        if (cb.artifact > 0) { cb.artifact--; continue; }
        cb[kind] += Number(raw);
      }
      else if (k === 'escapeMove') e.escaped = true;
      else if (k === 'charge') e.charged = true;
      else if (k === 'sleep') e.asleep = false;
    }
    if (e.ritual) e.str += e.ritual;
    if (e.weak > 0) e.weak--;
    if (e.vuln > 0 && e.vuln < 90) e.vuln--;
    rollIntent(G, rng, e);
    if (G.hp <= 0) break;
  }
  if (cb.doubleDmg > 0) cb.doubleDmg--;
  checkCombatEnd(G, rng);
}
export function usePotion(G, rng, idx, targetIdx = 0) {
  const cb = G.combat;
  const id = G.potions[idx]; if (!id || !cb) return false;
  if (id === 'smokeBomb') {
    if (cb.type === 'boss') return false;
    G.potions.splice(idx, 1); cb.over = true; cb.escaped = true; cb.won = false; G.stats.potionsUsed++; return true;
  }
  G.potions.splice(idx, 1);
  G.stats.potionsUsed++;
  const mult = hasRelic(G, 'sacredBark') ? 2 : 1;
  const fake = { uid: -1, id: 'strike', up: false };
  const target = alive(cb)[targetIdx] || alive(cb)[0];
  for (let m = 0; m < mult; m++) {
    for (const [k, v] of parseFx(POTION[id].fx)) {
      const inst = { ...fake };
      // reuse card fx interpreter via a synthetic card entry
      const saved = CARD.strike;
      CARD.strike = { ...saved, fx: `${k}:${v}`, up: `${k}:${v}`, tags: '' };
      applyCardFx(G, rng, inst, target, 0);
      CARD.strike = saved;
    }
  }
  checkCombatEnd(G, rng);
  return true;
}
export function combatReward(G, rng) {
  const cb = G.combat;
  const type = cb.type;
  let gold = type === 'boss' ? rng.range(95, 105) : type === 'elite' ? rng.range(25, 35) : rng.range(10, 20);
  if (G.mods.includes('doubled')) gold *= 2;
  if (G.mods.includes('greedy')) gold *= 2;
  gold = Math.round(gold * (1 + relicFx(G, 'goldBonus') / 100));
  if (hasRelic(G, 'ectoplasm') || (type === 'boss' && G.asc >= 13)) gold = 0;
  G.gold += gold; G.stats.goldEarned += gold;
  const choices = G.mods.includes('greedy') ? 1 : Math.max(1, 3 + relicFx(G, 'extraCardReward') - relicFx(G, 'cardChoiceMinus'));
  const reward = { gold, cards: randomCardReward(G, rng, choices), relic: null, potion: null, bossRelics: null };
  if (type === 'elite' || type === 'boss') reward.relic = gainRelic(G, rng);
  if (type === 'boss' && G.act < 3) {
    reward.bossRelics = [];
    const pool = RELICS.filter(r => r.rar === 'boss' && !G.relics.includes(r.id));
    rng.shuffle(pool);
    reward.bossRelics = pool.slice(0, 3).map(r => r.id);
  }
  if (hasRelic(G, 'whiteBeast') || rng.chance(0.4)) reward.potion = gainPotion(G, rng);
  heal(G, relicFx(G, 'healAfter'));
  if (type === 'boss') heal(G, Math.floor(G.maxhp * (G.asc >= 5 ? 0.2 : 0.25)));
  if (hasRelic(G, 'meatOnBone') && G.hp <= G.maxhp / 2) heal(G, 12);
  if (type === 'boss' && G.asc >= 5) { /* reduced boss heal handled by healAfter only */ }
  return reward;
}
export function makeShop(G, rng) {
  const discount = 1 - relicFx(G, 'shopDiscount') / 100;
  const price = base => Math.round(base * discount * (G.mods.includes('hoarder') ? 2 : 1) * rng.range(90, 110) / 100);
  const cards = randomCardReward(G, rng, 5).map(id => ({ id, price: price(CARD[id].rar === 'R' ? 150 : CARD[id].rar === 'U' ? 75 : 50), sold: false }));
  const colorless = CARDS.filter(c => c.char === 'any' && ['U','R'].includes(c.rar));
  cards.push({ id: rng.pick(colorless).id, price: price(90), sold: false });
  const relics = [];
  for (let i = 0; i < 3; i++) {
    const pool = RELICS.filter(r => !G.relics.includes(r.id) && r.rar !== 'starter' && r.rar !== 'boss' && !relics.some(x => x.id === r.id));
    if (pool.length) { const r = rng.pick(pool); relics.push({ id: r.id, price: price(r.rar === 'rare' ? 300 : r.rar === 'uncommon' ? 200 : 150), sold: false }); }
  }
  const potions = Array.from({ length: 3 }, () => ({ id: rng.pick(POTIONS).id, price: price(50), sold: false }));
  return { cards, relics, potions, removePrice: hasRelic(G, 'smilingMask') ? 50 : 75 + G.removeCount * 25, removed: false };
}
export function applyEventChoice(G, rng, choice) {
  const [label, fx, text] = choice;
  let result = text, fight = null;
  for (const part of fx.split(',')) {
    const [k, raw] = part.split(':'); const v = Number(raw);
    if (k === 'heal') heal(G, v);
    else if (k === 'hurt') hurtPlayer(G, v, null);
    else if (k === 'gold') { G.gold += v; G.stats.goldEarned += v; }
    else if (k === 'payGold') { if (G.gold < v) return { result: 'Not enough Gold.', fight: null, failed: true }; G.gold -= v; G.stats.goldSpent += v; }
    else if (k === 'maxhp') { G.maxhp += v; G.hp += v; }
    else if (k === 'card') G.deck.push(mkCard(randomCardReward(G, rng, 1)[0]));
    else if (k === 'relic') gainRelic(G, rng);
    else if (k === 'potion') for (let i = 0; i < v; i++) gainPotion(G, rng);
    else if (k === 'curse') { G.deck.push(mkCard(raw)); G.maxhp += relicFx(G, 'curseMaxhp'); }
    else if (k === 'removeCurse') { const i = G.deck.findIndex(c => CARD[c.id].tags.includes('curse')); if (i >= 0) G.deck.splice(i, 1); }
    else if (k === 'upgradeRandom') for (let i = 0; i < v; i++) upgradeRandom(G, rng);
    else if (k === 'removeRandom') if (G.deck.length > 5) G.deck.splice(rng.int(G.deck.length), 1);
    else if (k === 'transformRandom') { const c = rng.pick(G.deck); c.id = randomCardReward(G, rng, 1)[0]; c.up = false; }
    else if (k === 'duplicateCard') G.deck.push({ ...rng.pick(G.deck), uid: UID++ });
    else if (k === 'gambleGold') { if (G.gold < v) return { result: 'Not enough Gold.', fight: null, failed: true }; G.gold -= v; if (rng.chance(0.5)) { G.gold += v * 2; result += ' You win double!'; } else result += ' The demons cackle. You lose.'; }
    else if (k === 'skipFloor') G.skipFloors = (G.skipFloors || 0) + 1;
    else if (k === 'strPerm') G.permStr = (G.permStr || 0) + v;
    else if (k === 'fight') fight = 'normal';
    else if (k === 'fightElite') fight = 'elite';
  }
  G.stats.eventsSeen++;
  return { result, fight };
}
export function scoreRun(G) {
  let s = G.stats.floors * 10 + G.stats.kills * 5 + G.stats.elites * 25 + G.stats.bosses * 100
    + G.relics.length * 15 + Math.floor(G.gold / 5) + G.asc * 50;
  if (G.victory) s += 500;
  if (G.hp === G.maxhp && G.victory) s += 100;
  return s;
}
export { CARDS, CARD, RELICS, RELIC, POTIONS, POTION, ENEMIES, ENEMY, CHARACTERS, EVENTS };
