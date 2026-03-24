// =====================================================
//  REINOS MEDIEVAIS — Medieval Strategy Game
//  Vanilla JS, no dependencies
//  Classes: Game, Territory, City, Unit, AI
// =====================================================

/* ---- Constants ---- */
const GRID_SIZE = 7;

const TERRAIN_TYPES = ['plain', 'forest', 'mountain'];
const TERRAIN_EMOJI = { plain: '🌾', forest: '🌲', mountain: '⛰️' };

const TERRITORY_NAMES = [
  'Arvale','Brathel','Coldmere','Dunvast','Eldwick','Frostholm','Greyveil',
  'Halvorn','Ironfell','Jarwick','Kessthorn','Lyndmoor','Mirkwall','Norgate',
  'Oldenhave','Primrose','Questholm','Ravenmere','Stonfield','Taldra',
  'Uldvast','Varnmere','Westgate','Xelthorne','Yewdale','Zarwick','Duskfen',
  'Embervale','Falkrest','Glenholm','Hollowick','Iceford','Jadehaven',
  'Keldwick','Lunarbend','Mordfield','Nightfall','Osthaven','Pinecroft',
  'Quillmere','Rustwick','Silverfen','Thornfall','Umbergate','Veilshorn',
  'Windsong','Xylandor','Yellowfen','Zephyrholm',
];

const UNIT_STATS = {
  soldier: { name: 'Soldado', emoji: '🗡️', attack: 10, defense: 8,  cost: { gold: 20, food: 10 } },
  archer:  { name: 'Arqueiro', emoji: '🏹', attack: 12, defense: 5,  cost: { gold: 25, food: 8  } },
  knight:  { name: 'Cavaleiro', emoji: '🐴', attack: 20, defense: 15, cost: { gold: 50, food: 20 } },
};

const BUILDING_DEFS = {
  farm:     { name: 'Fazenda',  emoji: '🌾', cost: { wood: 50 },              effect: 'food+5'  },
  barracks: { name: 'Quartel',  emoji: '⚔️', cost: { stone: 60, gold: 40 },   effect: 'slots+1' },
  wall:     { name: 'Muralha',  emoji: '🧱', cost: { stone: 80 },              effect: 'def+20'  },
  market:   { name: 'Mercado',  emoji: '🏪', cost: { wood: 50, stone: 30 },    effect: 'gold+8'  },
};

const TITLES = [
  { min: 0,  label: 'Servo',  emoji: '👤' },
  { min: 1,  label: 'Barão',  emoji: '🎖️' },
  { min: 4,  label: 'Conde',  emoji: '🏅' },
  { min: 7,  label: 'Duque',  emoji: '🌟' },
  { min: 11, label: 'Rei',    emoji: '👑' },
];

const AI_CITIES = [
  { id: 'ai1', name: 'Imperador Maldrek',  color: 'ai1', startIdx: 6   },
  { id: 'ai2', name: 'Rainha Seraphine',   color: 'ai2', startIdx: 42  },
  { id: 'ai3', name: 'Lorde Granthorn',    color: 'ai3', startIdx: 48  },
];

/* ====================================================
   CLASS: Territory
   Represents one cell on the 7×7 grid
   ==================================================== */
class Territory {
  constructor(index, name, terrain) {
    this.index   = index;
    this.name    = name;
    this.terrain = terrain;        // 'plain' | 'forest' | 'mountain'
    this.owner   = 'neutral';      // 'player' | 'ai1' | 'ai2' | 'ai3' | 'neutral'
    this.isCapital = false;
    this.army    = 0;              // garrison strength at this territory
  }

  get row() { return Math.floor(this.index / GRID_SIZE); }
  get col() { return this.index % GRID_SIZE; }

  // Return adjacent territory indices (4-directional)
  getAdjacentIndices() {
    const adj = [];
    const { row, col } = this;
    if (row > 0)               adj.push((row - 1) * GRID_SIZE + col);
    if (row < GRID_SIZE - 1)   adj.push((row + 1) * GRID_SIZE + col);
    if (col > 0)               adj.push(row * GRID_SIZE + (col - 1));
    if (col < GRID_SIZE - 1)   adj.push(row * GRID_SIZE + (col + 1));
    return adj;
  }

  isAdjacentTo(other) {
    return this.getAdjacentIndices().includes(other.index);
  }
}

/* ====================================================
   CLASS: City
   Represents a faction's capital city
   ==================================================== */
class City {
  constructor(ownerKey, name, capitalTerritoryIndex) {
    this.ownerKey   = ownerKey;
    this.name       = name;
    this.capitalIdx = capitalTerritoryIndex;

    // Resources
    this.gold  = ownerKey === 'player' ? 100 : 80;
    this.food  = ownerKey === 'player' ? 80  : 60;
    this.wood  = ownerKey === 'player' ? 60  : 50;
    this.stone = ownerKey === 'player' ? 40  : 30;

    // Base production per turn
    this.baseGold  = 10;
    this.baseFood  = 8;
    this.baseWood  = 5;
    this.baseStone = 3;

    // Buildings built (each key appears once when built)
    this.buildings = [];

    // Army units
    this.soldiers = 0;
    this.archers  = 0;
    this.knights  = 0;

    // Defense bonus from wall
    this.defense  = 10;

    // Recruit slots (starts at 1, +1 per barracks)
    this.recruitSlots = 1;

    // Territories owned (indices)
    this.territories = [capitalTerritoryIndex];
  }

  // Total army power (weighted)
  get armyPower() {
    return this.soldiers * UNIT_STATS.soldier.attack +
           this.archers  * UNIT_STATS.archer.attack  +
           this.knights  * UNIT_STATS.knight.attack;
  }

  // Total garrison to distribute across attacked territories
  get totalUnits() {
    return this.soldiers + this.archers + this.knights;
  }

  // Production per turn including building bonuses
  get production() {
    let g = this.baseGold, f = this.baseFood, w = this.baseWood, s = this.baseStone;
    if (this.buildings.includes('market')) g += 8;
    if (this.buildings.includes('farm'))   f += 5;
    return { gold: g, food: f, wood: w, stone: s };
  }

  collectResources() {
    const p = this.production;
    this.gold  += p.gold;
    this.food  += p.food;
    this.wood  += p.wood;
    this.stone += p.stone;
  }

  hasBuilding(key) { return this.buildings.includes(key); }

  buildBuilding(key) {
    const def = BUILDING_DEFS[key];
    // Deduct costs
    if (def.cost.gold)  this.gold  -= def.cost.gold;
    if (def.cost.food)  this.food  -= def.cost.food;
    if (def.cost.wood)  this.wood  -= def.cost.wood;
    if (def.cost.stone) this.stone -= def.cost.stone;
    this.buildings.push(key);
    // Apply immediate effect
    if (key === 'barracks') this.recruitSlots += 1;
    if (key === 'wall')     this.defense += 20;
  }

  canAffordBuilding(key) {
    const c = BUILDING_DEFS[key].cost;
    return (!c.gold  || this.gold  >= c.gold)  &&
           (!c.food  || this.food  >= c.food)  &&
           (!c.wood  || this.wood  >= c.wood)  &&
           (!c.stone || this.stone >= c.stone);
  }

  canAffordUnit(type) {
    const c = UNIT_STATS[type].cost;
    return this.gold >= c.gold && this.food >= c.food;
  }

  recruitUnit(type) {
    const c = UNIT_STATS[type].cost;
    this.gold -= c.gold;
    this.food -= c.food;
    this[type + 's'] += 1;
  }
}

/* ====================================================
   CLASS: AI
   Controls enemy factions
   ==================================================== */
class AI {
  constructor(aiKey, city) {
    this.key  = aiKey;
    this.city = city;
  }

  // Decide and execute AI turn
  takeTurn(game) {
    const city = this.city;
    const logs = [];

    // 1. Collect resources (done by game.nextTurn already)
    // 2. Try to recruit if affordable — prefer soldiers for cheap expansion
    if (city.canAffordUnit('knight') && city.gold > 120) {
      city.recruitUnit('knight');
    } else if (city.canAffordUnit('archer') && city.gold > 80) {
      city.recruitUnit('archer');
    } else if (city.canAffordUnit('soldier')) {
      city.recruitUnit('soldier');
    }

    // 3. Try to build a farm if food is low
    if (city.food < 40 && !city.hasBuilding('farm') && city.canAffordBuilding('farm')) {
      city.buildBuilding('farm');
    }

    // 4. Expand to neutral territory or attack player
    const ownedTerritories = city.territories.map(i => game.territories[i]);
    let expanded = false;

    // Find all adjacent territories not owned by this AI
    const candidates = [];
    for (const t of ownedTerritories) {
      for (const adjIdx of t.getAdjacentIndices()) {
        const adj = game.territories[adjIdx];
        if (adj.owner !== this.key && !candidates.includes(adj)) {
          candidates.push(adj);
        }
      }
    }

    // Shuffle candidates for variety
    candidates.sort(() => Math.random() - 0.5);

    for (const target of candidates) {
      if (expanded) break;

      if (target.owner === 'neutral') {
        // Always take neutral if we have any army
        if (city.armyPower > 0) {
          const result = game.resolveAttack(this.key, target, city);
          if (result.success) {
            logs.push(`${city.name} conquistou ${target.name}!`);
            expanded = true;
          }
        }
      } else if (target.owner === 'player') {
        // Attack player only if AI army is significantly larger
        const playerCity = game.playerCity;
        const playerStrength = playerCity.armyPower + playerCity.defense;
        if (city.armyPower > playerStrength * 1.3 && Math.random() < 0.4) {
          const result = game.resolveAttack(this.key, target, city);
          if (result.success) {
            logs.push(`⚠️ ${city.name} atacou e tomou ${target.name}!`);
            expanded = true;
          }
        }
      }
    }

    return logs;
  }
}

/* ====================================================
   CLASS: Game
   Central game state and rendering controller
   ==================================================== */
class Game {
  constructor() {
    this.turn           = 1;
    this.selectedTerritory = null;
    this.enemiesDefeated   = 0;
    this.logEntries     = [];

    // Initialize territories
    this.territories = this._generateTerritories();

    // Player city at index 0 (top-left)
    this.playerCity = new City('player', 'Sua Cidade', 0);
    this.territories[0].owner     = 'player';
    this.territories[0].isCapital = true;

    // AI cities
    this.aiCities = {};
    this.ais      = [];
    for (const def of AI_CITIES) {
      const city = new City(def.id, def.name, def.startIdx);
      city.soldiers = 3; city.archers = 1; // give AI a head start
      this.territories[def.startIdx].owner     = def.id;
      this.territories[def.startIdx].isCapital = true;
      this.aiCities[def.id] = city;
      this.ais.push(new AI(def.id, city));
    }

    this._render();
    this.addLog('⚔️ A batalha pelos reinos começa!', 'info');
    this.addLog(`Você começa em ${this.territories[0].name}.`, 'info');
  }

  /* ---- Territory Generation ---- */
  _generateTerritories() {
    const total = GRID_SIZE * GRID_SIZE;
    const names = [...TERRITORY_NAMES].sort(() => Math.random() - 0.5);
    const terrains = TERRAIN_TYPES;
    const territories = [];
    for (let i = 0; i < total; i++) {
      const terrain = terrains[Math.floor(Math.random() * terrains.length)];
      territories.push(new Territory(i, names[i] || `Terra ${i}`, terrain));
    }
    return territories;
  }

  /* ---- Rendering ---- */
  _render() {
    this._renderMap();
    this._renderResources();
    this._renderArmy();
    this._renderBuildings();
    this._renderStats();
    this._renderTitle();
  }

  _renderMap() {
    const grid = document.getElementById('map-grid');
    grid.innerHTML = '';

    for (const t of this.territories) {
      const cell = document.createElement('div');
      cell.className = [
        'territory',
        `owner-${t.owner}`,
        `terrain-${t.terrain}`,
        t.isCapital ? 'is-capital' : '',
        this.selectedTerritory === t ? 'selected' : '',
      ].filter(Boolean).join(' ');

      // Highlight adjacent territories if one is selected
      if (this.selectedTerritory && t !== this.selectedTerritory) {
        const ownedByPlayer = this.selectedTerritory.owner === 'player';
        if (ownedByPlayer && t.owner !== 'player' && t.isAdjacentTo(this.selectedTerritory)) {
          cell.classList.add('adjacent-highlight');
        }
      }

      const armyText = t.army > 0 ? `⚔️${t.army}` : '';
      cell.innerHTML = `
        <span class="terr-emoji">${TERRAIN_EMOJI[t.terrain]}</span>
        <span class="terr-name">${t.name}</span>
        ${armyText ? `<span class="terr-army">${armyText}</span>` : ''}
      `;
      cell.title = `${t.name} (${t.terrain}) — ${this._ownerLabel(t.owner)}`;
      cell.addEventListener('click', () => this._selectTerritory(t));
      grid.appendChild(cell);
    }
  }

  _ownerLabel(owner) {
    if (owner === 'player') return 'Você';
    if (owner === 'neutral') return 'Neutro';
    const city = this.aiCities[owner];
    return city ? city.name : owner;
  }

  _renderResources() {
    const c = this.playerCity;
    document.getElementById('res-gold').textContent  = c.gold;
    document.getElementById('res-food').textContent  = c.food;
    document.getElementById('res-wood').textContent  = c.wood;
    document.getElementById('res-stone').textContent = c.stone;

    const p = c.production;
    document.getElementById('production-text').textContent =
      `Produção/turno: +${p.gold}💰 +${p.food}🌾 +${p.wood}🪵 +${p.stone}🪨`;
  }

  _renderArmy() {
    const c = this.playerCity;
    document.getElementById('unit-soldiers').textContent = c.soldiers;
    document.getElementById('unit-archers').textContent  = c.archers;
    document.getElementById('unit-knights').textContent  = c.knights;
    document.getElementById('army-power').textContent    = c.armyPower;
    document.getElementById('recruit-slots').textContent = c.recruitSlots;
  }

  _renderBuildings() {
    const c = this.playerCity;
    for (const [key, def] of Object.entries(BUILDING_DEFS)) {
      const btn = document.querySelector(`#b-${key} .btn-build`);
      if (!btn) continue;
      if (c.hasBuilding(key)) {
        btn.textContent = '✅ Construído';
        btn.classList.add('built');
        btn.disabled = true;
      } else {
        btn.disabled = !c.canAffordBuilding(key);
      }
    }
  }

  _renderStats() {
    document.getElementById('turn-counter').textContent = `Turno: ${this.turn}`;
    document.getElementById('territory-count').textContent = this.playerCity.territories.length;
    document.getElementById('enemies-defeated').textContent = this.enemiesDefeated;
  }

  _renderTitle() {
    const count = this.playerCity.territories.length;
    let title = TITLES[0];
    for (const t of TITLES) {
      if (count >= t.min) title = t;
    }
    document.getElementById('player-title').textContent = `${title.emoji} ${title.label}`;
  }

  /* ---- Territory Selection ---- */
  _selectTerritory(t) {
    if (this.selectedTerritory === t) {
      // Deselect
      this.selectedTerritory = null;
      document.getElementById('territory-panel').style.display = 'none';
    } else {
      this.selectedTerritory = t;
      this._showTerritoryPanel(t);
    }
    this._renderMap();
  }

  _showTerritoryPanel(t) {
    const panel = document.getElementById('territory-panel');
    panel.style.display = 'block';

    document.getElementById('sel-territory-name').textContent = `${TERRAIN_EMOJI[t.terrain]} ${t.name}`;

    const ownerLabel = this._ownerLabel(t.owner);
    const armyInfo = t.army > 0 ? `<br>Guarnição: ⚔️ ${t.army}` : '';
    document.getElementById('sel-territory-info').innerHTML =
      `Terreno: <b>${t.terrain}</b><br>
       Dono: <b>${ownerLabel}</b>
       ${t.isCapital ? '<br>🏰 Capital' : ''}
       ${armyInfo}`;

    const actions = document.getElementById('territory-actions');
    actions.innerHTML = '';

    const playerCity = this.playerCity;

    if (t.owner !== 'player') {
      // Check if any player territory is adjacent to this one
      const playerTerritories = playerCity.territories.map(i => this.territories[i]);
      const isReachable = playerTerritories.some(pt => pt.isAdjacentTo(t));

      const btn = document.createElement('button');
      btn.className = 'btn-attack';
      btn.textContent = `⚔️ Atacar ${t.name}`;
      btn.disabled = !isReachable || playerCity.armyPower === 0;

      if (!isReachable) btn.title = 'Não adjacente a seus territórios';
      else if (playerCity.armyPower === 0) btn.title = 'Seu exército está vazio';

      btn.addEventListener('click', () => this._attackTerritory(t));
      actions.appendChild(btn);
    } else {
      const info = document.createElement('p');
      info.style.cssText = 'font-size:0.7rem;color:var(--text-dim);margin-top:4px;';
      info.textContent = t.isCapital ? '🏰 Sua capital. Defenda-a!' : '✅ Território seu.';
      actions.appendChild(info);
    }
  }

  /* ---- Attack ---- */
  _attackTerritory(target) {
    const playerCity = this.playerCity;

    if (playerCity.armyPower === 0) {
      this.addLog('Você não tem exército para atacar!', 'danger');
      return;
    }

    const result = this.resolveAttack('player', target, playerCity);

    if (result.success) {
      this.addLog(`✅ Você conquistou ${target.name}!`, 'success');
    } else {
      this.addLog(`💀 Derrota em ${target.name}. Perdas: ${result.losses} unidades.`, 'danger');
    }

    this.selectedTerritory = null;
    document.getElementById('territory-panel').style.display = 'none';
    this._render();
    this._checkVictory();
  }

  /* ---- Combat Resolution ---- */
  // Generic attack: attacker (ownerKey) attacks target territory
  // attackerCity is the City object of the attacker
  resolveAttack(attackerKey, target, attackerCity) {
    const targetOwner = target.owner;
    let defenseCity = null;

    if (targetOwner === 'player') defenseCity = this.playerCity;
    else if (this.aiCities[targetOwner]) defenseCity = this.aiCities[targetOwner];

    // Calculate strengths
    const attackStrength = attackerCity.armyPower + Math.floor(Math.random() * 20);
    let defenseStrength  = target.army * 5;

    if (defenseCity) {
      defenseStrength += defenseCity.defense + Math.floor(Math.random() * 15);
    } else {
      // Neutral territory: small random defense
      defenseStrength += Math.floor(Math.random() * 20) + 5;
    }

    if (attackStrength > defenseStrength) {
      // Success — transfer territory
      const prevOwner = target.owner;
      target.owner = attackerKey;
      target.army  = Math.floor(attackerCity.armyPower / 10); // leave garrison

      // Update territory lists
      if (attackerKey === 'player') {
        this.playerCity.territories.push(target.index);
      } else {
        this.aiCities[attackerKey].territories.push(target.index);
      }

      // Remove from previous owner
      if (prevOwner === 'player') {
        this.playerCity.territories = this.playerCity.territories.filter(i => i !== target.index);
        // Lose some units
        const loss = Math.max(1, Math.floor(this.playerCity.totalUnits * 0.15));
        this._loseUnits(this.playerCity, loss);
      } else if (this.aiCities[prevOwner]) {
        this.aiCities[prevOwner].territories = this.aiCities[prevOwner].territories.filter(i => i !== target.index);
      }

      // Attacker loses some units in victory
      const attackLoss = Math.max(1, Math.floor(attackerCity.totalUnits * 0.1));
      this._loseUnits(attackerCity, attackLoss);

      return { success: true, losses: attackLoss };
    } else {
      // Failure — attacker loses units
      const loss = Math.max(1, Math.floor(attackerCity.totalUnits * 0.2));
      this._loseUnits(attackerCity, loss);
      return { success: false, losses: loss };
    }
  }

  // Remove `count` units from a city (priority: soldiers first, then archers, then knights)
  _loseUnits(city, count) {
    let remaining = count;
    while (remaining > 0 && city.totalUnits > 0) {
      if (city.soldiers > 0) { city.soldiers--; }
      else if (city.archers > 0) { city.archers--; }
      else if (city.knights > 0) { city.knights--; }
      remaining--;
    }
  }

  /* ---- Recruiting ---- */
  recruitUnit(type) {
    const city = this.playerCity;
    if (!city.canAffordUnit(type)) {
      this.addLog(`Recursos insuficientes para recrutar ${UNIT_STATS[type].name}.`, 'danger');
      return;
    }
    city.recruitUnit(type);
    this.addLog(`${UNIT_STATS[type].emoji} ${UNIT_STATS[type].name} recrutado.`, 'success');
    this._render();
  }

  /* ---- Building ---- */
  buildBuilding(key) {
    const city = this.playerCity;
    if (city.hasBuilding(key)) {
      this.addLog(`${BUILDING_DEFS[key].name} já foi construído.`, 'info');
      return;
    }
    if (!city.canAffordBuilding(key)) {
      this.addLog(`Recursos insuficientes para construir ${BUILDING_DEFS[key].name}.`, 'danger');
      return;
    }
    city.buildBuilding(key);
    this.addLog(`🔨 ${BUILDING_DEFS[key].name} construído!`, 'gold');
    this._render();
  }

  /* ---- Turn Processing ---- */
  nextTurn() {
    this.turn++;

    // 1. Player collects resources
    this.playerCity.collectResources();
    this.addLog(`--- Turno ${this.turn} ---`, 'info');
    const p = this.playerCity.production;
    this.addLog(`+${p.gold}💰 +${p.food}🌾 +${p.wood}🪵 +${p.stone}🪨`, 'gold');

    // 2. AI turns
    for (const ai of this.ais) {
      const city = ai.city;
      // Skip if AI was eliminated (no territories)
      if (city.territories.length === 0) continue;

      city.collectResources();
      const logs = ai.takeTurn(this);
      for (const log of logs) {
        this.addLog(log, log.includes('⚠️') ? 'danger' : 'info');
      }
    }

    // 3. Check if any AI capital fell → AI eliminated
    for (const aiDef of AI_CITIES) {
      const city = this.aiCities[aiDef.id];
      const capital = this.territories[city.capitalIdx];
      if (capital.owner !== aiDef.id && city.territories.length === 0) {
        const already = !this.ais.find(a => a.key === aiDef.id);
        if (!already) {
          // Remove AI
          this.ais = this.ais.filter(a => a.key !== aiDef.id);
          this.enemiesDefeated++;
          this.addLog(`🏆 ${city.name} foi derrotado!`, 'success');
        }
      }
    }

    // 4. Re-render
    this._render();
    this._checkVictory();
    this._checkDefeat();
  }

  /* ---- Victory / Defeat conditions ---- */
  _checkVictory() {
    // Win: all AI capitals captured
    const allDefeated = AI_CITIES.every(def => {
      const t = this.territories[def.startIdx];
      return t.owner === 'player';
    });

    if (allDefeated || this.playerCity.territories.length >= 35) {
      this._showModal(
        '👑 Vitória!',
        `Você unificou os reinos e se tornou Rei após ${this.turn} turnos! 🎉`
      );
    }
  }

  _checkDefeat() {
    // Lose: player capital is taken
    const capital = this.territories[0];
    if (capital.owner !== 'player') {
      this._showModal(
        '💀 Derrota',
        `Sua capital foi tomada no turno ${this.turn}. O reino caiu nas sombras...`
      );
    }
  }

  _showModal(title, text) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-text').textContent  = text;
    document.getElementById('game-modal').style.display = 'flex';
    document.getElementById('btn-next-turn').disabled  = true;
  }

  /* ---- Event Log ---- */
  addLog(message, type = '') {
    this.logEntries.unshift({ message, type });
    if (this.logEntries.length > 50) this.logEntries.pop();

    const logEl = document.getElementById('event-log');
    const entry = document.createElement('div');
    entry.className = `log-entry ${type ? 'log-' + type : ''}`;
    entry.textContent = message;

    logEl.insertBefore(entry, logEl.firstChild);
    // Keep log trimmed in DOM
    while (logEl.children.length > 30) {
      logEl.removeChild(logEl.lastChild);
    }
  }
}

/* ---- Bootstrap ---- */
// Expose game globally so HTML onclick handlers can reach it
let game;
window.addEventListener('DOMContentLoaded', () => {
  game = new Game();
});
