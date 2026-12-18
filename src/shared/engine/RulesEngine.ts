import { withOfficialNumberSpiral } from './citiesKnightsSetup';
import { applyCitiesKnightsAction, automaticCKChoice, citiesKnightsBotActions, cityCost, initializeCitiesKnights, isRobberUnlocked, queueAqueduct, produceCitiesKnightsResources } from './CitiesAndKnights';
import { hasCitiesKnights, COMMODITIES, BRANCH_META, safeHandLimit, CK_CONFLICTING_SCENARIOS } from '../citiesKnightsConfig';
import { BARBARIANS_SCENARIOS, EXPLORERS_PIRATES_SCENARIOS, createCatanEventsDeck, hasBarbarians, hasExplorersPirates } from '../expansionsConfig';
import {
  applyBarbariansAction,
  barbariansBotActions,
  calculateBarbariansPlayerVP,
  initializeBarbarians,
  onBarbariansBuildingPlaced,
  onBarbariansDiceProduction,
  onBarbariansSetupSettlementPlaced,
  onBarbariansTurnStart,
  resolveBarbarianAttackBattles,
} from './BarbariansEngine';
import {
  applyExplorersPiratesAction,
  calculateExplorersPiratesPlayerVP,
  explorersPiratesBotActions,
  initializeExplorersPirates,
  onExplorersPiratesDiceProduction,
  onExplorersPiratesTurnStart,
} from './ExplorersPiratesEngine';
import type { CardBundle, RuleContext } from '../citiesKnightsTypes';
import { parseRoomCreationOptions, ROOM_PRESETS } from '../roomPresets';
import { getRoomPlayerLimit, SEAFARERS_PLAYER_LIMITS } from '../seafarersConfig';
import { shuffled } from './seafarersSetup';
import {
  ALL_RESOURCES,
  ALL_TRADE_CARDS,
  AVATAR_LIST,
  BOT_AVATAR_LIST,
  BUILDING_COSTS,
  countTotalResources,
  createEmptyResources,
  DEFAULT_GAME_CONFIG,
  PLAYER_COLORS,
  RESOURCE_META,
  SEAFARERS_SCENARIOS,
  TERRAIN_META,
  getWonderStageCost,
  WONDERS_CATALOG,
} from '../constants';
import {
  BoardState,
  DevCard,
  DevCardType,
  DiscardAnimationEvent,
  Edge,
  GameAction,
  GameConfig,
  GameLogEntry,
  GamePhase,
  GameState,
  Hex,
  PlayerColor,
  PlayerState,
  PortInfo,
  PortType,
  ResourceFlightEvent,
  ResourceType,
  TradeCardType,
  TerrainType,
  TradeOffer,
  WonderId,
} from '../types';
import {
  buildTopologyFromHexes,
  computeDockCenter,
  DEFAULT_HEX_SIZE,
  enforceDesertInCenterRule,
  generateBoard,
} from './HexGrid';
import { updateLongestRoadAward } from './LongestRoad';
import { evaluateBotTradeOffer, executeBotStep, pickBestSettlementVertex } from './BotEngine';
import { pickRandomFamousBotName } from '../famousBotNames';
import { recordHexRoll, recordHexYield } from './hexStatsHelper';

const VP_CARD_TITLES = [
  'Ayuntamiento',
  'Biblioteca',
  'Mercado',
  'Universidad de Catan',
  'Gran Catedral',
];

function createDevDeck(isExpansion56: boolean = false, random: () => number = Math.random): DevCard[] {
  const specs: Array<{ type: DevCardType; title: string; count: number }> = [
    { type: 'KNIGHT', title: 'Caballero', count: isExpansion56 ? 20 : 14 },
    { type: 'VICTORY_POINT', title: 'Punto de Victoria', count: 5 },
    { type: 'ROAD_BUILDING', title: 'Construcción de Carreteras', count: isExpansion56 ? 3 : 2 },
    { type: 'YEAR_OF_PLENTY', title: 'Año de la Abundancia (Invento)', count: isExpansion56 ? 3 : 2 },
    { type: 'MONOPOLY', title: 'Monopolio', count: isExpansion56 ? 3 : 2 },
  ];

  const deck: DevCard[] = [];
  let vpIdx = 0;
  let counter = 1;

  for (const spec of specs) {
    for (let i = 0; i < spec.count; i++) {
      const title =
        spec.type === 'VICTORY_POINT'
          ? VP_CARD_TITLES[vpIdx++ % VP_CARD_TITLES.length]
          : spec.title;
      deck.push({
        id: `DEV_${counter++}_${spec.type}`,
        type: spec.type,
        title,
        boughtAtTurn: -1,
        played: false,
      });
    }
  }

  // Shuffle deck
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return deck;
}

export function createInitialGameState(
  roomCode: string,
  hostPlayer: { id: string; name: string; color: PlayerColor; avatar: string }
): GameState {
  const config: GameConfig = { ...DEFAULT_GAME_CONFIG };
  const board = generateBoard(
    config.boardMode,
    config.preventAdjacentRedNumbers,
    DEFAULT_HEX_SIZE,
    config.desertInCenter
  );

  const host: PlayerState = {
    id: hostPlayer.id,
    name: hostPlayer.name || 'Anfitrión',
    color: hostPlayer.color || 'RED',
    avatar: hostPlayer.avatar || 'I',
    isHost: true,
    isBot: false,
    connected: true,
    status: 'ACTIVE',
    resources: createEmptyResources(),
    devCards: [],
    knightsPlayed: 0,
    longestRoadLength: 0,
    longestRoadEdgeIds: [],
    settlementsLeft: 5,
    citiesLeft: 4,
    roadsLeft: 15,
    shipsLeft: 15,
    hasMovedShipThisTurn: false,
    discoveryVictoryPoints: 0,
    publicVictoryPoints: 0,
    totalVictoryPoints: 0,
    mustDiscardCount: 0,
  };

  return {
    roomCode,
    createdAt: Date.now(),
    phase: 'LOBBY',
    config,
    board,
    players: [host],
    turn: {
      turnNumber: 0,
      activePlayerId: host.id,
      setupStepIndex: 0,
      setupOrder: [],
      lastPlacedSetupSettlementId: null,
      diceRoll: null,
      hasRolledDice: false,
      devCardPlayedThisTurn: false,
      infrastructureBuiltThisTurn: 0,
      tradesAndBurnsThisTurn: 0,
      hasTradedThisTurn: false,
      hasSpentOrBuiltThisTurn: false,
      freeRoadsRemaining: 0,
      turnDeadlineMs: null,
      botStatusMessage: null,
      botProposedTradeThisTurn: false,
    },
    bank: { WOOD: 19, BRICK: 19, SHEEP: 19, WHEAT: 19, ORE: 19 },
    devDeck: createDevDeck(false),
    longestRoadPlayerId: null,
    largestArmyPlayerId: null,
    activeTradeOffers: [],
    robberStealCandidates: [],
    winnerId: null,
    logs: [
      {
        id: `LOG_${Date.now()}`,
        timestamp: Date.now(),
        message: `Sala ${roomCode} creada por ${host.name}. Configura las reglas y el tablero antes de iniciar.`,
        type: 'SYSTEM',
        playerId: host.id,
      },
    ],
  };
}

/** Creates the requested game atomically, before the first ROOM_JOINED is sent. */
export function createConfiguredGameState(
  roomCode: string,
  host: Parameters<typeof createInitialGameState>[1],
  rawOptions?: unknown
): GameState {
  const options = parseRoomCreationOptions(rawOptions);
  const preset = ROOM_PRESETS[options.preset];
  let state = createInitialGameState(roomCode, host);
  const apply = (action: GameAction) => {
    const result = applyGameAction(state, host.id, action);
    if (result.error) throw new Error(result.error);
    state = result.state;
  };
  apply({ type: 'UPDATE_CONFIG', config: { ...preset.config, citiesKnightsVoluntaryDefense: options.voluntaryDefense ?? false } });
  if (options.playWithBots) {
    apply({ type: 'START_WITH_BOTS', playerCount: options.playerCount ?? preset.players[0], difficulty: options.botDifficulty || 'MEDIUM' });
  }
  return state;
}

export function addLog(
  state: GameState,
  message: string,
  type: GameLogEntry['type'] = 'INFO',
  playerId?: string
): void {
  state.logSequence = (state.logSequence || 0) + 1;
  state.logs.unshift({
    id: `LOG_${state.actionTimestamp ?? state.createdAt}_${state.logSequence}`,
    timestamp: state.actionTimestamp ?? Date.now(),
    message,
    type,
    playerId,
  });
  if (state.logs.length > 80) {
    state.logs.length = 80;
  }
}

export function hasResources(
  hand: CardBundle,
  cost: CardBundle
): boolean {
  if (Object.keys(cost).some(r => !ALL_TRADE_CARDS.includes(r as TradeCardType))) return false;
  for (const r of ALL_TRADE_CARDS) {
    if (!Number.isInteger(cost[r] ?? 0) || (cost[r] || 0) < 0 || (hand[r] || 0) < (cost[r] || 0)) return false;
  }
  return true;
}

export function deductResources(
  hand: CardBundle,
  bank: CardBundle,
  cost: CardBundle
): void {
  for (const r of ALL_TRADE_CARDS) {
    const amt = cost[r] || 0;
    if (!amt) continue;
    hand[r] = (hand[r] || 0) - amt;
    bank[r] = (bank[r] || 0) + amt;
  }
}

/**
 * Recalculates publicVictoryPoints and totalVictoryPoints for all players,
 * and checks if any player has reached victoryPointsTarget on their turn.
 */
export function recalculateVictoryPoints(state: GameState): void {
  for (const p of state.players) {
    let publicVP = 0;

    for (const v of Object.values(state.board.vertices)) {
      if (v.playerId === p.id) {
        if (v.building === 'SETTLEMENT') publicVP += 1;
        else if (v.building === 'CITY') publicVP += 2;
      }
    }

    if (state.longestRoadPlayerId === p.id) {
      publicVP += 2;
    }
    if (state.largestArmyPlayerId === p.id) {
      publicVP += 2;
    }
    if (p.discoveryVictoryPoints) {
      publicVP += p.discoveryVictoryPoints;
    }
    if (p.clothBales) {
      // Navegantes Escenario 6: Telas para Catán (2 fardos de tela = 1 Punto de Victoria)
      publicVP += Math.floor(p.clothBales / 2);
    }

    if (p.citiesKnights) {
      publicVP += p.citiesKnights.defenderPoints + p.citiesKnights.progressPoints;
      publicVP += Object.values(state.board.vertices).filter(v => v.playerId === p.id && v.metropolis && v.building === 'CITY').length * 2;
      if (state.board.merchant?.playerId === p.id) publicVP++;
    }
    if (p.barbarians) {
      const mbVP = calculateBarbariansPlayerVP(state, p);
      publicVP += mbVP.extraPublicVP - mbVP.conqueredBuildingPenalty;
    }
    if (p.explorersPirates) {
      publicVP += calculateExplorersPiratesPlayerVP(state, p);
    }
    const hiddenVP = p.devCards.filter((c) => c.type === 'VICTORY_POINT').length;

    p.publicVictoryPoints = publicVP;
    p.totalVictoryPoints = publicVP + hiddenVP;
  }

  // Official Victory Conditions (adapted per Navegantes / Mercaderes y Bárbaros / Piratas y Exploradores scenario)
  if (state.phase !== 'LOBBY' && state.phase !== 'GAME_OVER' && state.phase !== 'SPECIAL_BUILD_PHASE' && !state.citiesKnights?.specialBuild && !state.citiesKnights?.choices.length && !state.citiesKnights?.pendingDice) {
    const activePlayer = state.players.find((p) => p.id === state.turn.activePlayerId);
    const activeOldBootPenalty = activePlayer?.barbarians?.hasOldBoot ? 1 : 0;
    const effectiveTargetVP = state.config.victoryPointsTarget + activeOldBootPenalty;

    // Escenario 8: Las maravillas catanas — Victoria instantánea al completar Fase 4
    if (state.config.seafarersScenario === 'WONDERS_OF_CATAN' && activePlayer) {
      if ((activePlayer.wonderStage || 0) >= 4) {
        state.winnerId = activePlayer.id;
        state.phase = 'GAME_OVER';
        state.turn.turnDeadlineMs = null;
        addLog(
          state,
          `¡MARAVILLA COMPLETADA! ${activePlayer.name} ha terminado las 4 fases de su Maravilla legendaria y se alza con la victoria.`,
          'AWARD',
          activePlayer.id
        );
        return;
      }
    }

    // Escenario 7: Las islas de los piratas — Requiere 10 PV Y conquistar la fortaleza pirata
    if (state.config.seafarersScenario === 'THE_PIRATE_ISLANDS' && activePlayer) {
      if (
        activePlayer.totalVictoryPoints >= effectiveTargetVP &&
        activePlayer.conqueredPirateFortress
      ) {
        state.winnerId = activePlayer.id;
        state.phase = 'GAME_OVER';
        state.turn.turnDeadlineMs = null;
        addLog(
          state,
          `¡VICTORIA CORSARIA! ${activePlayer.name} alcanzó ${activePlayer.totalVictoryPoints} PV y liberó su fortaleza pirata.`,
          'AWARD',
          activePlayer.id
        );
        return;
      }
    } else if (
      activePlayer &&
      activePlayer.totalVictoryPoints >= effectiveTargetVP
    ) {
      state.winnerId = activePlayer.id;
      state.phase = 'GAME_OVER';
      state.turn.turnDeadlineMs = null;
      addLog(
        state,
        `¡${activePlayer.name} ha alcanzado ${activePlayer.totalVictoryPoints} Puntos de Victoria y gana la partida!`,
        'AWARD',
        activePlayer.id
      );
      return;
    }

    // Escenario 6: Telas para Catán — Si se agota la tela en 3 poblados indígenas, gana quien tenga más PV
    if (state.config.seafarersScenario === 'CLOTH_FOR_CATAN' && state.board.nativeVillages) {
      const depletedCount = Object.values(state.board.nativeVillages).filter(
        (v) => v.clothRemaining <= 0
      ).length;
      if (depletedCount >= 3) {
        const sorted = [...state.players].sort((a, b) => b.totalVictoryPoints - a.totalVictoryPoints);
        const topWinner = sorted[0];
        state.winnerId = topWinner.id;
        state.phase = 'GAME_OVER';
        state.turn.turnDeadlineMs = null;
        addLog(
          state,
          `¡Comercio concluido! Las telas de 3 poblados indígenas se han agotado. ¡${topWinner.name} gana con ${topWinner.totalVictoryPoints} PV!`,
          'AWARD',
          topWinner.id
        );
      }
    }
  }
}

export function updateLargestArmyAward(state: GameState): void {
  if (
    hasCitiesKnights(state.config) ||
    hasExplorersPirates(state.config) ||
    (hasBarbarians(state.config) &&
      ['BARBARIAN_ATTACK', 'TRADERS_AND_BARBARIANS'].includes(state.config.barbariansScenario || ''))
  ) {
    state.largestArmyPlayerId = null;
    return;
  }
  let currentHolder = state.players.find((p) => p.id === state.largestArmyPlayerId) || null;
  let currentMax = currentHolder ? currentHolder.knightsPlayed : 2; // Minimum 3 knights required

  for (const p of state.players) {
    if (p.knightsPlayed >= 3 && p.knightsPlayed > currentMax) {
      currentMax = p.knightsPlayed;
      currentHolder = p;
    }
  }

  const newHolderId = currentHolder && currentHolder.knightsPlayed >= 3 ? currentHolder.id : null;
  if (newHolderId !== state.largestArmyPlayerId) {
    state.largestArmyPlayerId = newHolderId;
    if (newHolderId) {
      const winner = state.players.find((p) => p.id === newHolderId);
      if (winner) {
        addLog(
          state,
          `${winner.name} obtiene el Gran Ejército de Caballería (${winner.knightsPlayed} caballeros, +2 PV).`,
          'AWARD',
          winner.id
        );
      }
    }
  }
}

/**
 * Computes the best trade ratio (2:1, 3:1, or 4:1) for each resource for a player based on their ports.
 */
export function getPlayerBankTradeRatios(
  state: GameState,
  playerId: string
): Record<TradeCardType, 2 | 3 | 4> {
  const baseRatio: 3 | 4 = hasExplorersPirates(state.config) ? 3 : 4;
  const ratios: Record<TradeCardType, 2 | 3 | 4> = {
    PAPER: 4, CLOTH: 4, COIN: 4,
    WOOD: baseRatio,
    BRICK: baseRatio,
    SHEEP: baseRatio,
    WHEAT: baseRatio,
    ORE: baseRatio,
  };

  for (const v of Object.values(state.board.vertices)) {
    if (v.playerId === playerId && v.building !== null && v.port) {
      if (state.barbarians?.conqueredVertexIds.includes(v.id)) continue;
      if (v.port.type === 'GENERIC') {
        for (const r of ALL_TRADE_CARDS) {
          if (ratios[r] > 3) ratios[r] = 3;
        }
      } else {
        ratios[v.port.type] = 2;
      }
    }
  }

  if (hasCitiesKnights(state.config)) {
    const p = state.players.find(p => p.id === playerId);
    if ((p?.citiesKnights?.improvements.TRADE || 0) >= 3) for (const r of COMMODITIES) ratios[r] = 2;
    const m = state.board.merchant;
    if (m?.playerId === playerId) ratios[state.board.hexes[m.hexId].terrain as ResourceType] = 2;
    if (state.turn.activePlayerId === playerId) for (const r of state.citiesKnights?.turnEffects?.fleet || []) ratios[r] = 2;
  }
  return ratios;
}

/**
 * Checks whether a player is allowed to trade or burn cards with the bank/ports right now,
 * respecting strict WAITING_FOR_DICE and the 3 levels of `turnActionRestriction`.
 */
export function canTradeThisTurn(
  state: GameState,
  playerId: string
): { allowed: boolean; reason?: string } {
  if (state.phase === 'WAITING_FOR_DICE' || !state.turn.hasRolledDice) {
    return {
      allowed: false,
      reason: 'Primero debes lanzar los dados obligatoriamente antes de comerciar o quemar cartas.',
    };
  }
  if (state.phase !== 'MAIN_PHASE') {
    return {
      allowed: false,
      reason: 'Solo puedes comerciar o quemar cartas en la fase principal de tu turno.',
    };
  }
  if (state.turn.activePlayerId !== playerId) {
    return { allowed: false, reason: 'No es tu turno.' };
  }

  const level = state.config.turnActionRestriction || 'LEVEL_1_FREE';

  // Nivel 3 (Estricto) o regla exclusiva: O solo Construyes, O solo Quemas/Comercias
  if (
    (level === 'LEVEL_3_STRICT' || state.config.exclusiveTradeOrSpend) &&
    state.turn.hasSpentOrBuiltThisTurn
  ) {
    return {
      allowed: false,
      reason:
        'Nivel 3 (Estricto): Ya has construido o comprado desarrollo en este turno; Quemar Cartas y Comerciar está bloqueado.',
    };
  }

  // Nivel 2 (Limitado): Límite de Comerciar O Quemar 1 sola vez por turno
  if (level === 'LEVEL_2_LIMITED' && (state.turn.tradesAndBurnsThisTurn || 0) >= 1) {
    return {
      allowed: false,
      reason:
        'Nivel 2 (Limitado): Solo puedes Comerciar o Quemar Cartas 1 sola vez por turno.',
    };
  }

  return { allowed: true };
}

/**
 * Checks whether a player can build infrastructure or buy a Dev Card,
 * respecting strict WAITING_FOR_DICE and the 3 levels of `turnActionRestriction`.
 */
export function canSpendOrBuildThisTurn(
  state: GameState,
  playerId: string,
  isInfrastructure: boolean
): { allowed: boolean; reason?: string } {
  if (state.phase === 'WAITING_FOR_DICE' || !state.turn.hasRolledDice) {
    return {
      allowed: false,
      reason: 'Primero debes lanzar los dados obligatoriamente antes de construir.',
    };
  }
  if (state.phase !== 'MAIN_PHASE' && state.phase !== 'SPECIAL_BUILD_PHASE') {
    return { allowed: false, reason: 'Solo puedes construir en la fase principal de tu turno.' };
  }
  if (state.turn.activePlayerId !== playerId) {
    return { allowed: false, reason: 'No es tu turno.' };
  }

  const level = state.config.turnActionRestriction || 'LEVEL_1_FREE';

  // Nivel 3 (Estricto) o regla exclusiva: O solo Construyes, O solo Quemas/Comercias
  if (
    (level === 'LEVEL_3_STRICT' || state.config.exclusiveTradeOrSpend) &&
    (state.turn.hasTradedThisTurn || (state.turn.tradesAndBurnsThisTurn || 0) > 0)
  ) {
    return {
      allowed: false,
      reason:
        'Nivel 3 (Estricto): Ya has Quemado Cartas o Comerciado en este turno; la ruta de Construcción está bloqueada.',
    };
  }

  // Nivel 2 (Limitado) o límite de infraestructura: máximo 1 unidad de infraestructura por turno
  if (
    isInfrastructure &&
    (level === 'LEVEL_2_LIMITED' || state.config.maxInfrastructurePerTurn === 1) &&
    state.turn.infrastructureBuiltThisTurn >= 1
  ) {
    return {
      allowed: false,
      reason:
        'Nivel 2 (Limitado): Solo puedes construir 1 unidad de infraestructura por turno.',
    };
  }

  return { allowed: true };
}

/**
 * Validates whether `playerId` can build a Settlement at `vertexId`.
 * Except during initial setup (SETUP_SETTLEMENT_1 / SETUP_SETTLEMENT_2 / SETUP_SETTLEMENT_3),
 * a player CANNOT place a settlement on an empty vertex unless it is connected
 * to at least one of their own roads or ships.
 */
export function canBuildSettlement(
  state: GameState,
  playerId: string,
  vertexId: string,
  ignoreResources: boolean = false
): { allowed: boolean; reason?: string } {
  if (state.turn.activePlayerId !== playerId) {
    return { allowed: false, reason: 'No es tu turno.' };
  }

  const isSetup =
    state.phase === 'SETUP_SETTLEMENT_1' ||
    state.phase === 'SETUP_SETTLEMENT_2' ||
    state.phase === 'SETUP_SETTLEMENT_3';
  const isMain = state.phase === 'MAIN_PHASE' || state.phase === 'SPECIAL_BUILD_PHASE';

  if (!isSetup && !isMain) {
    return { allowed: false, reason: 'Fase inválida para colocar un poblado.' };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.settlementsLeft <= 0) {
    return { allowed: false, reason: 'No te quedan piezas de poblado disponibles.' };
  }

  const v = state.board.vertices[vertexId];
  if (!v || !v.isLand || v.building !== null || v.knight) {
    return { allowed: false, reason: 'Intersección inválida u ocupada.' };
  }

  if (isSetup && state.board.wonderMarkers?.forbiddenSetupVertexIds.includes(vertexId)) {
    return { allowed: false, reason: 'Esta intersección está reservada por los marcadores de las maravillas durante la fundación.' };
  }

  // Reglas de Piratas y Exploradores para poblados / ciudad portuaria inicial
  if (state.explorersPirates) {
    if (isSetup) {
      const startSet = new Set(state.explorersPirates.startingIslandHexIds);
      if (!v.hexIds.some((hid) => startSet.has(hid))) {
        return { allowed: false, reason: 'En la fase de fundación solo puedes colocar en la isla inicial.' };
      }
      if (state.phase === 'SETUP_SETTLEMENT_1' && !v.isCoastal) {
        return { allowed: false, reason: 'Tu primera pieza en Piratas y Exploradores es una Ciudad Portuaria y debe situarse en la costa de la isla inicial.' };
      }
    }
    if (v.hexIds.some((hid) => state.board.hexes[hid]?.terrain === 'FOG')) {
      return { allowed: false, reason: 'No se pueden fundar poblados en encrucijadas que limiten con hexágonos inexplorados.' };
    }
    if (v.hexIds.some((hid) => state.explorersPirates!.pirateLairs[hid] && !state.explorersPirates!.pirateLairs[hid].conquered)) {
      return { allowed: false, reason: 'No puedes construir en un hexágono ocupado por una Guarida de Piratas sin conquistar.' };
    }
    if (state.explorersPirates.councilHexId && v.hexIds.includes(state.explorersPirates.councilHexId)) {
      return { allowed: false, reason: 'No se pueden construir poblados en el hexágono del Consejo de Catán.' };
    }
  }

  // Reglas de Mercaderes y Bárbaros (El ataque de los bárbaros: hexágonos de costa conquistados)
  if (state.barbarians?.scenario === 'BARBARIAN_ATTACK' && state.barbarians.conqueredHexIds.length > 0) {
    const conqueredSet = new Set(state.barbarians.conqueredHexIds);
    if (v.hexIds.some((hid) => conqueredSet.has(hid))) {
      return { allowed: false, reason: 'No puedes construir en las encrucijadas de un hexágono de costa conquistado por los bárbaros.' };
    }
  }

  // 1. Regla oficial de islotes inhabitables (El Pueblo Perdido, Telas para Catán, Islas Piratas)
  if (state.board.uninhabitableHexIds && state.board.uninhabitableHexIds.length > 0) {
    const uninhabitableSet = new Set(state.board.uninhabitableHexIds);
    const landHexesOfVertex = v.hexIds.filter((hId) => {
      const h = state.board.hexes[hId];
      return h && h.terrain !== 'SEA' && h.terrain !== 'FOG';
    });
    if (
      landHexesOfVertex.length > 0 &&
      landHexesOfVertex.every((hId) => uninhabitableSet.has(hId))
    ) {
      return {
        allowed: false,
        reason: 'Según las reglas oficiales de este escenario, no está permitido fundar poblados en este islote.',
      };
    }
  }

  // 2. Regla oficial de preparación inicial en Navegantes: solo en las Islas Principales / Conocidas
  if (isSetup && state.board.mainIslandHexIds && state.board.mainIslandHexIds.length > 0) {
    const mainSet = new Set(state.board.mainIslandHexIds);
    if (!v.hexIds.some((hId) => mainSet.has(hId))) {
      return {
        allowed: false,
        reason: 'Durante la fase inicial solo puedes fundar poblados en las islas principales.',
      };
    }
  }

  // 3. En Las Seis Islas (5-6 jugadores), los 2 poblados iniciales deben fundarse en islas distintas
  if (
    isSetup &&
    state.phase === 'SETUP_SETTLEMENT_2' &&
    state.config.seafarersScenario === 'THE_FOUR_ISLANDS' &&
    state.players.length >= 5 &&
    player.homeIslandIds &&
    player.homeIslandIds.length > 0
  ) {
    const vTerritories = v.hexIds
      .map((hId) => state.board.foreignTerritoryMap?.[hId])
      .filter((t): t is string => Boolean(t));
    if (vTerritories.some((t) => player.homeIslandIds!.includes(t))) {
      return {
        allowed: false,
        reason: 'En Las Seis Islas (5-6 jugadores), no puedes fundar tus 2 poblados iniciales en la misma isla.',
      };
    }
  }

  if (isMain && !ignoreResources) {
    const check = canSpendOrBuildThisTurn(state, playerId, true);
    if (!check.allowed) return check;
    if (!hasResources(player.resources, BUILDING_COSTS.SETTLEMENT)) {
      return {
        allowed: false,
        reason: 'No tienes los recursos necesarios (1 Madera, 1 Arcilla, 1 Oveja, 1 Trigo).',
      };
    }
  }

  // Strictly verify connection to at least one road or ship owned by `playerId`
  const connectedToOwnRoadOrShip = Object.values(state.board.edges).some(
    (edge) =>
      (edge.building === 'ROAD' || edge.building === 'SHIP') &&
      edge.playerId === playerId &&
      (edge.vertexIds[0] === vertexId || edge.vertexIds[1] === vertexId)
  );

  // CRITICAL RULE: Except in initial setup, a settlement MUST connect to one of the player's own roads or ships!
  if (!isSetup && !connectedToOwnRoadOrShip) {
    return {
      allowed: false,
      reason: 'Solo puedes construir un poblado en un vértice conectado a una de tus propias carreteras o barcos.',
    };
  }

  // Check minimum settlement distance rule using all edges incident to `vertexId`
  const neighborVertexIds = new Set<string>(v.adjacentVertexIds);
  for (const edge of Object.values(state.board.edges)) {
    if (edge.vertexIds[0] === vertexId) neighborVertexIds.add(edge.vertexIds[1]);
    if (edge.vertexIds[1] === vertexId) neighborVertexIds.add(edge.vertexIds[0]);
  }

  const hasAdjacentBuilding = Array.from(neighborVertexIds).some((adjId) => {
    const adj = state.board.vertices[adjId];
    return Boolean(adj && adj.building !== null);
  });

  if (hasAdjacentBuilding) {
    if (state.config.minSettlementDistance === 2) {
      return {
        allowed: false,
        reason: 'Regla de distancia: no puedes construir a menos de 2 caminos de otro poblado o ciudad.',
      };
    } else if (!connectedToOwnRoadOrShip) {
      return {
        allowed: false,
        reason: 'Con distancia mínima de 1 arista debes conectar mediante carretera o barco propio.',
      };
    }
  }

  if (isSetup) {
    const hasSetupRoadOrShip = v.adjacentEdgeIds.some((eid) => {
      const e = state.board.edges[eid];
      if (!e || e.building !== null) return false;
      if (e.isLand) {
        if (state.barbarians?.scenario === 'RIVERS_OF_CATAN' && state.barbarians.bridgeSiteEdgeIds.includes(e.id)) {
          return false;
        }
        if (state.barbarians?.scenario === 'TRADERS_AND_BARBARIANS') {
          const forbiddenSea = Object.values(state.barbarians.destinationHexes).some((d) =>
            d.forbiddenSeaEdgeIds.includes(e.id)
          );
          if (forbiddenSea) return false;
        }
        if (state.explorersPirates) {
          if (e.hexIds.some((hid) => state.board.hexes[hid]?.terrain === 'FOG')) return false;
        }
        return true;
      }
      return state.config.expansionModule === 'SEAFARERS' && (!e.isLand || e.isCoastal);
    });
    if (!hasSetupRoadOrShip) {
      return {
        allowed: false,
        reason: 'Esta intersección no dispone de ningún camino válido para colocar tu carretera inicial.',
      };
    }
  }

  return { allowed: true };
}

/**
 * Returns all valid vertex IDs where `playerId` can currently place a new Settlement.
 * Used both by the UI for real-time pulsing highlights and by the Server for authoritative validation.
 */
export function getValidSettlementVertices(
  state: GameState,
  playerId: string
): string[] {
  const validIds: string[] = [];
  for (const v of Object.values(state.board.vertices)) {
    if (canBuildSettlement(state, playerId, v.id).allowed) {
      validIds.push(v.id);
    }
  }
  return validIds;
}

/**
 * Returns all potential vertex IDs connected to playerId's road network that satisfy
 * the distance rule, regardless of whether the player currently holds the resources.
 */
export function getPotentialSettlementVertices(
  state: GameState,
  playerId: string
): string[] {
  const validIds: string[] = [];
  for (const v of Object.values(state.board.vertices)) {
    if (canBuildSettlement(state, playerId, v.id, true).allowed) {
      validIds.push(v.id);
    }
  }
  return validIds;
}

/**
 * Returns all valid edge IDs where `playerId` can currently place a Road.
 */
export function getValidRoadEdges(state: GameState, playerId: string): string[] {
  if (state.turn.activePlayerId !== playerId) return [];

  const isSetup =
    state.phase === 'SETUP_ROAD_1' ||
    state.phase === 'SETUP_ROAD_2' ||
    state.phase === 'SETUP_ROAD_3';
  const isFreeDev = state.phase === 'ROAD_BUILDING_DEV';
  const isMain = state.phase === 'MAIN_PHASE' || state.phase === 'SPECIAL_BUILD_PHASE';

  if (!isSetup && !isFreeDev && !isMain) return [];

  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.roadsLeft <= 0) return [];
  // Variante Eventos en Catán (Terremoto): hay que reparar la carretera dañada antes de construir una nueva
  if (!isSetup && (player.barbarians?.damagedRoadEdgeIds?.length || 0) > 0) return [];

  const isForbiddenRoadEdge = (e: Edge): boolean => {
    if (state.barbarians?.scenario === 'RIVERS_OF_CATAN' && state.barbarians.bridgeSiteEdgeIds.includes(e.id)) {
      return true; // Los lugares de puente requieren construir un Puente, no una carretera
    }
    if (state.barbarians?.scenario === 'BARBARIAN_ATTACK' && state.barbarians.conqueredHexIds.length > 0) {
      if (e.hexIds.some((hid) => state.barbarians!.conqueredHexIds.includes(hid))) return true;
    }
    if (state.barbarians?.scenario === 'TRADERS_AND_BARBARIANS') {
      const forbiddenSea = Object.values(state.barbarians.destinationHexes).some((d) =>
        d.forbiddenSeaEdgeIds.includes(e.id)
      );
      if (forbiddenSea) return true;
    }
    if (state.explorersPirates) {
      if (e.hexIds.some((hid) => state.board.hexes[hid]?.terrain === 'FOG')) return true;
      if (e.hexIds.some((hid) => state.explorersPirates!.pirateLairs[hid] && !state.explorersPirates!.pirateLairs[hid].conquered)) return true;
    }
    return false;
  };

  if (isSetup) {
    const lastVertexId = state.turn.lastPlacedSetupSettlementId;
    if (!lastVertexId) return [];
    const lastVertex = state.board.vertices[lastVertexId];
    if (!lastVertex) return [];
    return lastVertex.adjacentEdgeIds.filter((eId) => {
      const edge = state.board.edges[eId];
      return edge && edge.isLand && edge.building === null && !isForbiddenRoadEdge(edge);
    });
  }

  if (isMain) {
    const check = canSpendOrBuildThisTurn(state, playerId, true);
    if (!check.allowed) return [];
    if (!hasResources(player.resources, BUILDING_COSTS.ROAD)) return [];
  }

  if (isFreeDev && state.turn.freeRoadsRemaining <= 0) {
    return [];
  }

  const validEdgeIds: string[] = [];

  for (const edge of Object.values(state.board.edges)) {
    if (!edge.isLand || edge.building !== null || isForbiddenRoadEdge(edge)) continue;

    // Must connect to at least one vertex that either:
    // a) has a building owned by playerId, OR
    // b) has an adjacent road owned by playerId AND is not blocked by an opponent's building
    const connects = edge.vertexIds.some((vId) => {
      const v = state.board.vertices[vId];
      if (!v) return false;
      if (v.playerId === playerId && v.building !== null) return true;
      if (v.knight && v.knight.playerId !== playerId || v.playerId !== null && v.playerId !== playerId && v.building !== null) {
        return false; // Blocked by opponent's settlement/city
      }
      return v.adjacentEdgeIds.some((adjEdgeId) => {
        if (adjEdgeId === edge.id) return false;
        const adjEdge = state.board.edges[adjEdgeId];
        return adjEdge && adjEdge.playerId === playerId && adjEdge.building === 'ROAD';
      });
    });

    if (connects) {
      validEdgeIds.push(edge.id);
    }
  }

  return validEdgeIds;
}

/**
 * Validates whether `playerId` can build a Ship on `edgeId`.
 */
export function canBuildShip(
  state: GameState,
  playerId: string,
  edgeId: string,
  ignoreResources: boolean = false
): { allowed: boolean; reason?: string } {
  const isSetup =
    state.phase === 'SETUP_ROAD_1' ||
    state.phase === 'SETUP_ROAD_2' ||
    state.phase === 'SETUP_ROAD_3';
  const isMain = state.phase === 'MAIN_PHASE' || state.phase === 'SPECIAL_BUILD_PHASE';
  const isRoadBuilding = state.phase === 'ROAD_BUILDING_DEV';

  if (!isSetup && !isMain && !isRoadBuilding) {
    return { allowed: false, reason: 'Fase inválida para construir un barco.' };
  }

  if (state.phase === 'SETUP_ROAD_1' && state.config.seafarersSetupShipRule === 'ROUND_2_ONLY') {
    return { allowed: false, reason: 'En esta sala los barcos solo se permiten en la segunda ronda de preparación.' };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player || (player.shipsLeft ?? 15) <= 0) {
    return { allowed: false, reason: 'No te quedan barcos disponibles (límite de 15).' };
  }

  const edge = state.board.edges[edgeId];
  if (!edge || edge.building !== null) {
    return { allowed: false, reason: 'Camino marítimo no válido u ocupado.' };
  }

  // Ship must be on sea or coastal edge (cannot be built on pure inland land-land edge)
  const isWaterOrCoastal = !edge.isLand || edge.isCoastal;
  if (!isWaterOrCoastal) {
    return { allowed: false, reason: 'Los barcos solo pueden colocarse en el mar o en la costa.' };
  }

  // Pirate blocks building on adjacent edges
  if (state.board.pirateHexId && edge.hexIds.includes(state.board.pirateHexId)) {
    return { allowed: false, reason: 'El Pirata bloquea la construcción de barcos en este hexágono.' };
  }

  if (isSetup) {
    const lastVertexId = state.turn.lastPlacedSetupSettlementId;
    if (!lastVertexId) return { allowed: false, reason: 'No hay poblado inicial colocado.' };
    if (!edge.vertexIds.includes(lastVertexId)) {
      return { allowed: false, reason: 'El barco inicial debe conectarse al último poblado costero colocado.' };
    }
    return { allowed: true };
  }

  if (isMain && !ignoreResources) {
    const check = canSpendOrBuildThisTurn(state, playerId, true);
    if (!check.allowed) return check;
    if (!hasResources(player.resources, BUILDING_COSTS.SHIP)) {
      return {
        allowed: false,
        reason: 'No tienes los recursos necesarios (1 Madera, 1 Oveja).',
      };
    }
  }

  // In MAIN_PHASE: must connect to player's network:
  // a) Connects to player's settlement or city at one endpoint
  // b) OR connects to another ship owned by player, without an opponent building blocking the vertex
  // Note: A ship CANNOT branch directly from a road without a settlement/city!
  const connects = edge.vertexIds.some((vId) => {
    const v = state.board.vertices[vId];
    if (!v) return false;
    if (v.playerId === playerId && v.building !== null) return true;
    if (v.knight && v.knight.playerId !== playerId || v.playerId !== null && v.playerId !== playerId && v.building !== null) {
      return false; // Opponent building blocks continuation
    }
    return v.adjacentEdgeIds.some((adjEdgeId) => {
      if (adjEdgeId === edge.id) return false;
      const adjEdge = state.board.edges[adjEdgeId];
      return adjEdge && adjEdge.playerId === playerId && adjEdge.building === 'SHIP';
    });
  });

  if (!connects) {
    return {
      allowed: false,
      reason: 'El barco debe conectarse a un poblado/ciudad propio o a otra línea de barcos propia.',
    };
  }

  return { allowed: true };
}

/**
 * Returns all valid edge IDs where `playerId` can currently build a Ship.
 */
export function getValidShipEdges(state: GameState, playerId: string): string[] {
  if (state.turn.activePlayerId !== playerId) return [];

  const isSetup =
    state.phase === 'SETUP_ROAD_1' ||
    state.phase === 'SETUP_ROAD_2' ||
    state.phase === 'SETUP_ROAD_3';
  const isMain = state.phase === 'MAIN_PHASE' || state.phase === 'SPECIAL_BUILD_PHASE';
  const isRoadBuilding = state.phase === 'ROAD_BUILDING_DEV';
  if (!isSetup && !isMain && !isRoadBuilding) return [];

  const player = state.players.find((p) => p.id === playerId);
  if (!player || (player.shipsLeft ?? 15) <= 0) return [];

  if (isRoadBuilding && state.turn.freeRoadsRemaining <= 0) {
    return [];
  }

  if (isMain) {
    const check = canSpendOrBuildThisTurn(state, playerId, true);
    if (!check.allowed) return [];
    if (!hasResources(player.resources, BUILDING_COSTS.SHIP)) return [];
  }

  const valid: string[] = [];
  for (const edge of Object.values(state.board.edges)) {
    if (canBuildShip(state, playerId, edge.id, isRoadBuilding).allowed) {
      valid.push(edge.id);
    }
  }
  return valid;
}

/**
 * Returns all potential ship edges regardless of current player resources.
 */
export function getPotentialShipEdges(state: GameState, playerId: string): string[] {
  const valid: string[] = [];
  for (const edge of Object.values(state.board.edges)) {
    if (canBuildShip(state, playerId, edge.id, true).allowed) {
      valid.push(edge.id);
    }
  }
  return valid;
}

/**
 * Returns all edge IDs with an "open" ship belonging to `playerId` that can be moved.
 */
export function getMovableShipEdges(state: GameState, playerId: string): string[] {
  if (state.phase !== 'MAIN_PHASE' || state.turn.activePlayerId !== playerId) {
    return [];
  }
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.hasMovedShipThisTurn) return [];

  const movableEdges: string[] = [];

  for (const edge of Object.values(state.board.edges)) {
    if (edge.building !== 'SHIP' || edge.playerId !== playerId) continue;

    if (edge.vertexIds.some(id => state.board.vertices[id].knight && state.board.vertices[id].knight!.playerId !== playerId)) continue;
    // An enemy knight immobilizes the whole connected shipping route.
    if (Object.values(state.board.vertices).some(v => v.knight)) {
      const queue = [edge.id]; const seen = new Set<string>(); let interrupted = false;
      while (queue.length && !interrupted) {
        const routeEdge = state.board.edges[queue.pop()!]; if (seen.has(routeEdge.id)) continue; seen.add(routeEdge.id);
        for (const id of routeEdge.vertexIds) {
          const v = state.board.vertices[id];
          if (v.knight && v.knight.playerId !== playerId) { interrupted = true; break; }
          if (v.building) continue;
          for (const eid of v.adjacentEdgeIds) if (!seen.has(eid) && state.board.edges[eid].building === 'SHIP' && state.board.edges[eid].playerId === playerId) queue.push(eid);
        }
      }
      if (interrupted) continue;
    }
    // Pirate blocks moving adjacent ships!
    if (state.board.pirateHexId && edge.hexIds.includes(state.board.pirateHexId)) {
      continue;
    }

    // A ship is open if at least one of its endpoint vertices has NO other ship of the player
    // AND NO settlement/city of the player.
    const [v1Id, v2Id] = edge.vertexIds;
    const v1 = state.board.vertices[v1Id];
    const v2 = state.board.vertices[v2Id];

    const v1HasOtherShipOrBuilding =
      (v1?.knight?.playerId === playerId) ||
      (v1?.playerId === playerId && v1?.building !== null) ||
      (v1?.adjacentEdgeIds.some(
        (adjId) =>
          adjId !== edge.id &&
          state.board.edges[adjId]?.building === 'SHIP' &&
          state.board.edges[adjId]?.playerId === playerId
      ) ?? false);

    const v2HasOtherShipOrBuilding =
      (v2?.knight?.playerId === playerId) ||
      (v2?.playerId === playerId && v2?.building !== null) ||
      (v2?.adjacentEdgeIds.some(
        (adjId) =>
          adjId !== edge.id &&
          state.board.edges[adjId]?.building === 'SHIP' &&
          state.board.edges[adjId]?.playerId === playerId
      ) ?? false);

    // If either v1 or v2 has no other ship/building, this ship is at the end of an open line!
    if (!v1HasOtherShipOrBuilding || !v2HasOtherShipOrBuilding) {
      movableEdges.push(edge.id);
    }
  }

  return movableEdges;
}

/**
 * Returns valid destinations when moving an open ship from `fromEdgeId`.
 */
export function getValidShipMoveDestinations(
  state: GameState,
  playerId: string,
  fromEdgeId: string
): string[] {
  const fromEdge = state.board.edges[fromEdgeId];
  if (!fromEdge || fromEdge.building !== 'SHIP' || fromEdge.playerId !== playerId) {
    return [];
  }

  // Temporarily remove ship to test valid placement destinations (ignoring resource costs)
  fromEdge.building = null;
  fromEdge.playerId = null;

  const validDestinations: string[] = [];
  for (const edge of Object.values(state.board.edges)) {
    if (edge.id !== fromEdgeId && canBuildShip(state, playerId, edge.id, true).allowed) {
      validDestinations.push(edge.id);
    }
  }

  // Restore ship
  fromEdge.building = 'SHIP';
  fromEdge.playerId = playerId;

  return validDestinations;
}

/**
 * Maps revealed land hexes to connected islands. Fog has no known land topology.
 */
export function computeIslandComponents(board: BoardState): Map<string, number> {
  const hexIslandMap = new Map<string, number>();
  const landHexes = Object.values(board.hexes).filter((h) => h.terrain !== 'SEA' && h.terrain !== 'FOG');
  let currentIslandId = 0;

  const visited = new Set<string>();

  for (const startHex of landHexes) {
    if (visited.has(startHex.id)) continue;

    const queue: Hex[] = [startHex];
    visited.add(startHex.id);
    hexIslandMap.set(startHex.id, currentIslandId);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      // Find adjacent land hexes (distance 1 in hex grid)
      for (const other of landHexes) {
        if (visited.has(other.id)) continue;
        const dist =
          (Math.abs(curr.q - other.q) +
            Math.abs(curr.r - other.r) +
            Math.abs(curr.s - other.s)) /
          2;
        if (dist === 1) {
          visited.add(other.id);
          hexIslandMap.set(other.id, currentIslandId);
          queue.push(other);
        }
      }
    }
    currentIslandId++;
  }

  return hexIslandMap;
}

/**
 * Returns the Island ID of a given vertex (based on touching land hexes), or null if purely sea.
 */
export function getVertexIslandId(
  board: BoardState,
  vertexId: string,
  islandMap?: Map<string, number>
): number | null {
  const vertex = board.vertices[vertexId];
  if (!vertex) return null;
  const map = islandMap || computeIslandComponents(board);
  for (const hId of vertex.hexIds) {
    if (map.has(hId)) {
      return map.get(hId)!;
    }
  }
  return null;
}

/**
 * Returns all valid vertex IDs where `playerId` can upgrade a Settlement to a City.
 */
export function getValidCityVertices(state: GameState, playerId: string): string[] {
  if (state.phase !== 'MAIN_PHASE' && state.phase !== 'SPECIAL_BUILD_PHASE' || state.turn.activePlayerId !== playerId) {
    return [];
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player) return [];

  // En Piratas y Exploradores los poblados costeros se transforman en Ciudades Portuarias (2 Trigos + 2 Minerales, límite de 4)
  if (state.explorersPirates) {
    if ((player.explorersPirates?.harborCitiesLeft || 0) <= 0) return [];
    const check = canSpendOrBuildThisTurn(state, playerId, true);
    if (!check.allowed) return [];
    if (!hasResources(player.resources, { ...createEmptyResources(), WHEAT: 2, ORE: 2 })) return [];
    return Object.values(state.board.vertices)
      .filter((v) => v.playerId === playerId && v.building === 'SETTLEMENT' && v.isCoastal)
      .map((v) => v.id);
  }

  const fallen = Object.values(state.board.vertices).filter(v => v.playerId === playerId && v.isDowngradedCity);
  if (player.citiesLeft <= 0 && !fallen.length) return [];

  const check = canSpendOrBuildThisTurn(state, playerId, true);
  if (!check.allowed) return [];

  if (!hasResources(player.resources, cityCost(state))) return [];

  return Object.values(state.board.vertices)
    .filter((v) => v.playerId === playerId && v.building === 'SETTLEMENT' && (!fallen.length || v.isDowngradedCity))
    .map((v) => v.id);
}

export function canBuyDevCard(
  state: GameState,
  playerId: string
): { allowed: boolean; reason?: string } {
  if (hasCitiesKnights(state.config)) return { allowed: false, reason: 'Ciudades y Caballeros utiliza cartas de progreso.' };
  if (hasExplorersPirates(state.config)) return { allowed: false, reason: 'En Piratas y Exploradores no se utilizan cartas de desarrollo.' };
  const check = canSpendOrBuildThisTurn(state, playerId, false);
  if (!check.allowed) return check;

  if (state.devDeck.length === 0) {
    return { allowed: false, reason: 'El mazo de Cartas de Desarrollo está agotado.' };
  }

  const player = state.players.find((p) => p.id === playerId);
  if (!player || !hasResources(player.resources, BUILDING_COSTS.DEV_CARD)) {
    return { allowed: false, reason: 'No tienes suficientes recursos (1 Oveja, 1 Trigo, 1 Piedra).' };
  }

  return { allowed: true };
}

export function refreshTurnDeadline(state: GameState, now: number = Date.now()): void {
  if (state.turn.isPausedByHost) {
    state.turn.turnDeadlineMs = null;
    return;
  }
  if (
    state.config.turnTimerSeconds &&
    state.phase !== 'LOBBY' &&
    state.phase !== 'GAME_OVER' &&
    state.phase !== 'PAUSED_DISCONNECT'
  ) {
    state.turn.turnDeadlineMs = now + state.config.turnTimerSeconds * 1000;
  } else {
    state.turn.turnDeadlineMs = null;
  }
}

function sortPlayersByOrderRolls(state: GameState): void {
  const rolls = state.turn.orderRolls || {};
  state.players.sort((a, b) => {
    const rollA = rolls[a.id];
    const rollB = rolls[b.id];
    const sumA = rollA ? rollA[0] + rollA[1] : -1;
    const sumB = rollB ? rollB[0] + rollB[1] : -1;
    return sumB - sumA;
  });
  const playerIds = state.players.map((p) => p.id);
  state.turn.setupOrder = [...playerIds, ...[...playerIds].reverse()];
  if (state.players.length > 0) {
    state.turn.activePlayerId = state.players[0].id;
  }
}

function advanceToNextTurn(state: GameState): void {
  state.activeTradeOffers = [];
  if (state.barbarians?.scenario === 'BARBARIAN_ATTACK') {
    resolveBarbarianAttackBattles(state, Math.random);
  }
  recalculateVictoryPoints(state);
  if (state.phase === 'GAME_OVER') return;

  const activeIdx = state.players.findIndex((p) => p.id === state.turn.activePlayerId);
  const count = state.players.length;

  let nextPlayer = state.players[(activeIdx + 1) % count];
  for (let offset = 1; offset <= count; offset++) {
    const candidate = state.players[(activeIdx + offset) % count];
    if (candidate.status !== 'FROZEN_SKIP' && candidate.status !== 'ABANDONED') {
      nextPlayer = candidate;
      break;
    }
  }

  state.turn.turnNumber += 1;
  state.turn.activePlayerId = nextPlayer.id;
  state.turn.diceRoll = null;
  if (state.citiesKnights) state.citiesKnights.eventDie = null;
  state.turn.hasRolledDice = false;
  state.turn.devCardPlayedThisTurn = false;
  state.turn.infrastructureBuiltThisTurn = 0;
  state.turn.tradesAndBurnsThisTurn = 0;
  state.turn.hasTradedThisTurn = false;
  state.turn.hasSpentOrBuiltThisTurn = false;
  state.turn.freeRoadsRemaining = 0;
  state.turn.botStatusMessage = null;
  state.turn.botProposedTradeThisTurn = false;
  state.turn.pendingGoldClaims = [];
  state.turn.robberOrPirateMode = null;
  for (const p of state.players) {
    p.hasMovedShipThisTurn = false;
  }
  if (state.barbarians) {
    onBarbariansTurnStart(state, nextPlayer.id);
  }
  if (state.explorersPirates) {
    onExplorersPiratesTurnStart(state, nextPlayer.id);
  }
  state.phase = 'WAITING_FOR_DICE';
  if (state.citiesKnights) { recalculateVictoryPoints(state); if (state.winnerId) return; }
  refreshTurnDeadline(state, state.actionTimestamp);

  addLog(state, `Turno #${state.turn.turnNumber}: Es el turno de ${nextPlayer.name}. Debe lanzar los dados.`, 'INFO', nextPlayer.id);
}

function uncoverFogHexesAdjacentToEdge(state: GameState, edge: Edge, actor: PlayerState): void {
  if (!state.board.fogDeck || state.board.fogDeck.length === 0) return;
  for (const hId of edge.hexIds) {
    const hex = state.board.hexes[hId];
    if (hex && hex.terrain === 'FOG') {
      const topDeck: { terrain: TerrainType; numberToken: number | null } | undefined =
        state.board.fogDeck.shift();
      if (!topDeck) continue;
      hex.terrain = topDeck.terrain;
      hex.numberToken = topDeck.numberToken;
      if (!state.board.revealedHexIds) state.board.revealedHexIds = [];
      state.board.revealedHexIds.push(hex.id);

      if (topDeck.terrain !== 'SEA' && topDeck.terrain !== 'DESERT') {
        const res: ResourceType =
          topDeck.terrain === 'GOLD'
            ? (['ORE', 'WHEAT', 'SHEEP', 'WOOD', 'BRICK'] as ResourceType[]).find(
                (r) => state.bank[r] > 0
              ) || 'WOOD'
            : (topDeck.terrain as ResourceType);
        if (state.bank[res] > 0) {
          state.bank[res]--;
          actor.resources[res]++;
          addLog(
            state,
            `¡Tierra descubierta! ${actor.name} despejó la niebla marina en ${hex.id} hallando ${TERRAIN_META[topDeck.terrain].name} y recibió 1 ${RESOURCE_META[res].name} gratis.`,
            'BUILD',
            actor.id
          );
        }
      } else {
        addLog(
          state,
          `¡Niebla despejada! ${actor.name} exploró ${hex.id} revelando ${TERRAIN_META[topDeck.terrain].name}.`,
          'BUILD',
          actor.id
        );
      }
    }
  }
}

function claimForgottenGiftsAdjacentToEdge(state: GameState, edge: Edge, actor: PlayerState): void {
  if (!state.board.forgottenGifts) return;
  for (const vId of edge.vertexIds) {
    const giftEntry = Object.values(state.board.forgottenGifts).find(
      (g) => g.vertexId === vId && !g.claimed
    );
    if (giftEntry) {
      giftEntry.claimed = true;
      giftEntry.claimedByPlayerId = actor.id;
      if (giftEntry.type === 'CATAN_CHIT_1VP') {
        actor.discoveryVictoryPoints = (actor.discoveryVictoryPoints || 0) + 1;
        addLog(
          state,
          `¡Hallazgo tribal! ${actor.name} descubrió una Ficha Catán (+1 Punto de Victoria) de la tribu perdida.`,
          'AWARD',
          actor.id
        );
      } else if (giftEntry.type === 'DEV_CARD') {
        if (state.devDeck.length > 0) {
          const card = state.devDeck.pop()!;
          actor.devCards.push(card);
          addLog(
            state,
            `¡Hallazgo tribal! ${actor.name} recibió una Carta de Desarrollo de la tribu perdida.`,
            'DEV',
            actor.id
          );
        }
      } else if (giftEntry.type === 'PORT') {
        actor.discoveryVictoryPoints = (actor.discoveryVictoryPoints || 0) + 1;
        addLog(
          state,
          `¡Hallazgo tribal! ${actor.name} obtuvo favores comerciales portuarios de la tribu perdida (+1 PV).`,
          'AWARD',
          actor.id
        );
      }
    }
  }
}

function checkNativeVillageConnection(state: GameState, edge: Edge, actor: PlayerState): void {
  if (!state.board.nativeVillages) return;
  for (const vId of edge.vertexIds) {
    const village = Object.values(state.board.nativeVillages).find((nv) => nv.vertexId === vId);
    if (village && village.clothRemaining > 0) {
      const hadPriorEdge = Object.values(state.board.edges).some(
        (e) =>
          e.id !== edge.id &&
          e.playerId === actor.id &&
          (e.vertexIds[0] === vId || e.vertexIds[1] === vId)
      );
      if (!hadPriorEdge) {
        village.clothRemaining--;
        actor.clothBales = (actor.clothBales || 0) + 1;
        addLog(
          state,
          `¡Ruta comercial establecida! ${actor.name} conectó con el poblado indígena y obtuvo 1 fardo de tela inicial.`,
          'AWARD',
          actor.id
        );
      }
    }
  }
}

export function canStartWonder(state: GameState, playerId: string, wonderId: WonderId): { allowed: boolean; reason?: string } {
  if (state.config.seafarersScenario !== 'WONDERS_OF_CATAN') return { allowed: false, reason: 'Las maravillas solo están disponibles en el escenario 8.' };
  if (state.phase !== 'MAIN_PHASE' || state.turn.activePlayerId !== playerId || !state.turn.hasRolledDice || state.turn.isPausedByHost) {
    return { allowed: false, reason: 'Elige una maravilla en la fase principal de tu turno, después de tirar los dados.' };
  }
  const player = state.players.find(p => p.id === playerId);
  if (!player || !Object.hasOwn(WONDERS_CATALOG, wonderId)) return { allowed: false, reason: 'Maravilla no válida.' };
  const meta = WONDERS_CATALOG[wonderId];
  const size = state.board.seafarersBoardSize || state.config.seafarersBoardSize;
  if (meta.onlyExtended && size !== '5_6P') return { allowed: false, reason: 'Esta carta pertenece a la modalidad de 5/6 jugadores.' };
  if (player.activeWonderId) return { allowed: false, reason: 'Ya has elegido una maravilla.' };
  if (state.board.wondersState?.[wonderId]) return { allowed: false, reason: 'Esa maravilla ya ha sido reclamada.' };
  const buildings = Object.values(state.board.vertices).filter(v => v.playerId === playerId && v.building !== null);
  const cities = buildings.filter(v => v.building === 'CITY').length;
  if ((wonderId === 'GREAT_LIBRARY' || wonderId === 'GREAT_THEATRE') && cities < 2) return { allowed: false, reason: 'Se requieren dos ciudades construidas.' };
  if (wonderId === 'CATHEDRAL' && (cities < 1 || player.totalVictoryPoints < 6)) return { allowed: false, reason: 'La Catedral requiere una ciudad y seis puntos de victoria.' };
  let requiredVertices: string[] | undefined;
  if (wonderId === 'GREAT_WALL') requiredVertices = state.board.wonderMarkers?.greatWallVertexIds || [];
  if (wonderId === 'GREAT_BRIDGE') requiredVertices = state.board.wonderMarkers?.greatBridgeVertexIds || [];
  if (wonderId === 'GREAT_BRIDGE_NORTH') requiredVertices = state.board.wonderMarkers?.greatNorthBridgeVertexIds || [];
  if (requiredVertices && !buildings.some(v => requiredVertices!.includes(v.id))) return { allowed: false, reason: meta.prerequisiteDescription };
  return { allowed: true };
}

export function canBuildWonderStage(state: GameState, playerId: string): { allowed: boolean; reason?: string } {
  if (state.config.seafarersScenario !== 'WONDERS_OF_CATAN') return { allowed: false, reason: 'Las maravillas solo están disponibles en el escenario 8.' };
  const turnPermission = canSpendOrBuildThisTurn(state, playerId, false);
  if (!turnPermission.allowed) return turnPermission;
  if (state.turn.isPausedByHost) return { allowed: false, reason: 'La partida está en pausa.' };
  const player = state.players.find(p => p.id === playerId);
  if (!player?.activeWonderId) return { allowed: false, reason: 'Elige primero una maravilla.' };
  if ((player.wonderStage || 0) >= 4) return { allowed: false, reason: 'Tu maravilla ya está terminada.' };
  if (!hasResources(player.resources, getWonderStageCost(player.activeWonderId))) return { allowed: false, reason: 'Te faltan recursos para el coste indicado en esta carta.' };
  return { allowed: true };
}

/** Authoritative reducer that validates and applies a GameAction for `playerId`. */

function resolveNumberDice(state: GameState, dice: [number, number], context: RuleContext = { random: Math.random }): { state: GameState } {
  const actor = state.players.find(p => p.id === state.turn.activePlayerId)!;
  const nextNonce = (state.lastEvent?.nonce || 0) + 1;
  let [d1, d2] = dice;

  // En Mercaderes y Bárbaros (3-4 jugadores), si sale un 2 o un 12 se repite la tirada automáticamente (pág. 19)
  if (
    state.barbarians?.scenario === 'TRADERS_AND_BARBARIANS' &&
    state.config.boardMode !== 'EXPANSION_5_6' &&
    !context.dice
  ) {
    while (d1 + d2 === 2 || d1 + d2 === 12) {
      d1 = Math.floor(context.random() * 6) + 1;
      d2 = Math.floor(context.random() * 6) + 1;
    }
  }

  // Variante Oficial: Eventos en Catán (sustituye los dados por el mazo estadístico de Eventos)
  if (state.barbarians?.variants.catanEventsDeck && !context.dice) {
    if (state.barbarians.eventDeck.length === 0) {
      state.barbarians.eventDeck = createCatanEventsDeck(context.random);
    }
    let card = state.barbarians.eventDeck.shift()!;
    if (card.eventType === 'NEW_YEAR') {
      addLog(state, `¡Nochevieja en Catán! Se baraja de nuevo el mazo de Eventos y se revela una nueva carta.`, 'INFO');
      state.barbarians.eventDeck = createCatanEventsDeck(context.random);
      card = state.barbarians.eventDeck.shift()!;
    }
    state.barbarians.currentEventCard = card;
    [d1, d2] = card.dicePair;
    state.barbarians.epidemicActiveThisTurn = card.eventType === 'EPIDEMIC';

    if (card.eventType !== 'CALM_WORK') {
      addLog(state, `Evento en Catán (${card.numberToken}) — «${card.title}»: ${card.description}`, 'INFO', actor.id);
    }
    if (card.eventType === 'PLENTIFUL_YEAR') {
      for (const p of state.players) {
        const res = ALL_RESOURCES.find((r) => state.bank[r] > 0);
        if (res) {
          state.bank[res] -= 1;
          p.resources[res] += 1;
        }
      }
    } else if (card.eventType === 'ROBBER_RETREATS') {
      for (const h of Object.values(state.board.hexes)) h.hasRobber = false;
      const desert = Object.values(state.board.hexes).find((h) => h.terrain === 'DESERT');
      if (desert && state.barbarians.scenario !== 'FISHERMEN_OF_CATAN' && state.barbarians.scenario !== 'THE_CARAVANS') {
        desert.hasRobber = true;
        state.board.robberHexId = desert.id;
      } else {
        state.board.robberHexId = '';
      }
    } else if (card.eventType === 'EARTHQUAKE') {
      for (const p of state.players) {
        if (!p.barbarians) continue;
        if (p.barbarians.damagedRoadEdgeIds.length > 0) continue;
        const ownRoad = Object.values(state.board.edges).find(
          (e) => e.playerId === p.id && e.building === 'ROAD' && !e.hasBridge
        );
        if (ownRoad) {
          p.barbarians.damagedRoadEdgeIds.push(ownRoad.id);
        }
      }
    }
  }

  const sum = d1 + d2;

  state.turn.diceRoll = [d1, d2];
  state.turn.hasRolledDice = true;

  const noStandardRobberMove =
    Boolean(state.explorersPirates) ||
    (Boolean(state.barbarians) &&
      ['BARBARIAN_ATTACK', 'TRADERS_AND_BARBARIANS'].includes(state.barbarians!.scenario));

  if (sum === 7) {
    addLog(
      state,
      `${actor.name} obtuvo un 7 (${d1} + ${d2}). ${
        state.explorersPirates
          ? '¡Se avista el Barco Pirata!'
          : noStandardRobberMove
          ? '¡Incursión de saqueo!'
          : 'Se activa el Ladrón.'
      }`,
      'ROBBER',
      actor.id
    );

    const handlePostDiscard7 = () => {
      if (state.explorersPirates) {
        // Colocar o mover el Barco Pirata a un hexágono de mar y robar
        const seaHex = Object.values(state.board.hexes).find(
          (h) =>
            h.terrain === 'SEA' &&
            h.id !== state.explorersPirates!.councilHexId &&
            h.id !== state.explorersPirates!.activePirateShip?.hexId
        );
        if (seaHex) {
          state.explorersPirates.activePirateShip = { playerId: actor.id, hexId: seaHex.id };
        }
        state.phase = 'MAIN_PHASE';
      } else if (noStandardRobberMove) {
        // En El ataque de los bárbaros, al sacar un 7 roba 1 materia prima a un rival cualquiera (pág. 15)
        const rivalWithCards = state.players.find(
          (p) => p.id !== actor.id && ALL_RESOURCES.some((r) => (p.resources[r] || 0) > 0)
        );
        if (rivalWithCards) {
          const avail = ALL_RESOURCES.filter((r) => (rivalWithCards.resources[r] || 0) > 0);
          const stolenRes = avail[Math.floor(context.random() * avail.length)];
          rivalWithCards.resources[stolenRes] -= 1;
          actor.resources[stolenRes] = (actor.resources[stolenRes] || 0) + 1;
          addLog(
            state,
            `Saqueo con el 7: ${actor.name} robó 1 carta de materia prima a ${rivalWithCards.name}.`,
            'ROBBER',
            actor.id
          );
        }
        state.phase = 'MAIN_PHASE';
      } else {
        state.phase = isRobberUnlocked(state) ? 'ROBBER_MOVE' : 'MAIN_PHASE';
      }
    };

    // Check players with > 7 resource cards
    const playersOver7 = state.players.filter(
      (p) => p.status !== 'ABANDONED' && countTotalResources(p.resources) > safeHandLimit(state, p.id)
    );

    if (playersOver7.length === 0) {
      handlePostDiscard7();
      state.lastEvent = {
        nonce: nextNonce,
        type: 'DICE_ROLLED',
        dice: [d1, d2],
        eventDie: state.citiesKnights?.eventDie || undefined,
        producingHexIds: [],
      };
      refreshTurnDeadline(state, state.actionTimestamp);
      return { state };
    }

    // House Rule 4: robberDiscardMode = 'RANDOM' vs 'MANUAL'
    if (state.config.robberDiscardMode === 'RANDOM') {
      const discardEvents: DiscardAnimationEvent[] = [];

      for (const p of playersOver7) {
        const total = countTotalResources(p.resources);
        const toDiscard = Math.floor(total / 2);
        const discarded = performRandomDiscardForPlayer(p, state.bank, toDiscard, context.random);
        discardEvents.push({
          id: `DISC_${state.actionTimestamp ?? state.createdAt}_${p.id}`,
          playerId: p.id,
          playerName: p.name,
          discarded,
          mode: 'RANDOM',
        });
        addLog(
          state,
          `Descarte aleatorio automático: ${p.name} perdió ${toDiscard} cartas por tener ${total} en mano.`,
          'ROBBER',
          p.id
        );
      }

      handlePostDiscard7();
      state.lastEvent = {
        nonce: nextNonce,
        type: 'ROBBER_DISCARDED',
        dice: [d1, d2],
        eventDie: state.citiesKnights?.eventDie || undefined,
        discards: discardEvents,
      };
      refreshTurnDeadline(state, state.actionTimestamp);
      return { state };
    } else {
      // MANUAL mode: players with >7 cards must choose which cards to discard
      const discardEvents: DiscardAnimationEvent[] = [];
      for (const p of playersOver7) {
        const total = countTotalResources(p.resources);
        const toDiscard = Math.floor(total / 2);
        if (p.isBot || p.status === 'FROZEN_SKIP') {
          const discarded = performRandomDiscardForPlayer(p, state.bank, toDiscard, context.random);
          p.mustDiscardCount = 0;
          discardEvents.push({
            id: `DISC_${state.actionTimestamp ?? state.createdAt}_${p.id}`,
            playerId: p.id,
            playerName: p.name,
            discarded,
            mode: 'RANDOM',
          });
          addLog(
            state,
            `${p.name} descartó ${toDiscard} cartas.`,
            'ROBBER',
            p.id
          );
        } else {
          p.mustDiscardCount = toDiscard;
        }
      }

      const stillMustDiscard = state.players.some((p) => p.mustDiscardCount > 0);
      if (stillMustDiscard) {
        state.phase = 'ROBBER_DISCARD';
      } else {
        handlePostDiscard7();
      }
      state.lastEvent = {
        nonce: nextNonce,
        type: 'DICE_ROLLED',
        dice: [d1, d2],
        eventDie: state.citiesKnights?.eventDie || undefined,
        discards: discardEvents.length > 0 ? discardEvents : undefined,
      };
      refreshTurnDeadline(state, state.actionTimestamp);
      return { state };
    }
  } else {
    // Produce resources on hexes matching `sum` that do not have the Robber and are not conquered by Barbarians
    const conqueredSet = new Set(state.barbarians?.conqueredHexIds || []);
    const dualHexId = state.barbarians?.dualNumberHexId;
    for (const h of Object.values(state.board.hexes)) {
      if (
        h.terrain !== 'SEA' &&
        h.terrain !== 'DESERT' &&
        h.terrain !== 'FOG' &&
        (h.numberToken === sum || (sum === 2 && dualHexId === h.id))
      ) {
        recordHexRoll(state.board, h.id);
      }
    }
    const producingHexes = Object.values(state.board.hexes).filter(
      (h) =>
        h.terrain !== 'SEA' &&
        h.terrain !== 'DESERT' &&
        h.terrain !== 'FOG' &&
        (h.numberToken === sum || (sum === 2 && dualHexId === h.id)) &&
        !h.hasRobber &&
        !conqueredSet.has(h.id)
    );

    const flights: ResourceFlightEvent[] = state.citiesKnights ? produceCitiesKnightsResources(state, sum, nextNonce) : [];
    const summaryPerPlayer = new Map<string, string[]>();
    const producingPlayerIds = new Set<string>(flights.map((f) => f.playerId));

    for (const hex of producingHexes) {
      if (hex.terrain === 'GOLD') {
        // En Piratas y Exploradores o El ataque de los bárbaros, los hexágonos GOLD se gestionan en sus motores específicos
        if (state.explorersPirates || state.barbarians) continue;
        for (const v of Object.values(state.board.vertices)) {
          if (v.building && v.playerId && v.hexIds.includes(hex.id)) {
            const owner = state.players.find((p) => p.id === v.playerId);
            if (!owner || owner.status === 'ABANDONED') continue;
            const wantedAmount = v.building === 'CITY' ? 2 : 1;

            if (owner.isBot) {
              for (let i = 0; i < wantedAmount; i++) {
                const chosenRes: ResourceType =
                  (['ORE', 'WHEAT', 'SHEEP', 'WOOD', 'BRICK'] as ResourceType[]).find(
                    (r) => state.bank[r] > 0
                  ) || 'WOOD';
                if (state.bank[chosenRes] > 0) {
                  state.bank[chosenRes]--;
                  owner.resources[chosenRes]++;
                  producingPlayerIds.add(owner.id);
                  flights.push({
                    id: `FLIGHT_${nextNonce}_${hex.id}_${v.id}_gold_${i}`,
                    hexId: hex.id,
                    playerId: owner.id,
                    resource: chosenRes,
                    amount: 1,
                  });
                  const list = summaryPerPlayer.get(owner.name) || [];
                  list.push(`+1 ${RESOURCE_META[chosenRes].name} (Oro)`);
                  summaryPerPlayer.set(owner.name, list);
                }
              }
            } else {
              if (!state.turn.pendingGoldClaims) {
                state.turn.pendingGoldClaims = [];
              }
              const claimHexIds = Array.from({ length: wantedAmount }, () => hex.id);
              const existingClaim = state.turn.pendingGoldClaims.find((c) => c.playerId === owner.id);
              if (existingClaim) {
                existingClaim.amount += wantedAmount;
                existingClaim.hexIds = [...(existingClaim.hexIds || []), ...claimHexIds];
              } else {
                state.turn.pendingGoldClaims.push({
                  playerId: owner.id,
                  amount: wantedAmount,
                  hexIds: claimHexIds,
                });
              }
              producingPlayerIds.add(owner.id);
              const list = summaryPerPlayer.get(owner.name) || [];
              list.push(`+${wantedAmount} Oro a elegir`);
              summaryPerPlayer.set(owner.name, list);
            }
          }
        }
        continue;
      }

      if (state.citiesKnights) continue;
      const res = hex.terrain as ResourceType;
      // Find all vertices touching this hex that have a building
      for (const v of Object.values(state.board.vertices)) {
        if (v.building && v.playerId && v.hexIds.includes(hex.id)) {
          const owner = state.players.find((p) => p.id === v.playerId);
          if (!owner || owner.status === 'ABANDONED') continue;
          // En Piratas y Exploradores las Ciudades Portuarias producen solo 1 recurso (pág. 8). Con Epidemia activa las ciudades también producen 1.
          const isSingleCityProd =
            Boolean(state.explorersPirates) ||
            Boolean(v.isHarborCity) ||
            Boolean(state.barbarians?.epidemicActiveThisTurn);
          const wantedAmount = v.building === 'CITY' && !isSingleCityProd ? 2 : 1;
          const actualAmount = Math.min(wantedAmount, state.bank[res]);
          if (actualAmount > 0) {
            state.bank[res] -= actualAmount;
            owner.resources[res] += actualAmount;
            producingPlayerIds.add(owner.id);
            flights.push({
              id: `FLIGHT_${nextNonce}_${hex.id}_${v.id}`,
              hexId: hex.id,
              playerId: owner.id,
              resource: res,
              amount: actualAmount,
            });
            const list = summaryPerPlayer.get(owner.name) || [];
            list.push(`+${actualAmount} ${RESOURCE_META[res].name}`);
            summaryPerPlayer.set(owner.name, list);
          }
        }
      }
    }

    if (state.barbarians) {
      onBarbariansDiceProduction(state, sum, context.random);
    }
    if (state.explorersPirates) {
      onExplorersPiratesDiceProduction(state, sum, producingPlayerIds);
    }

    if (state.citiesKnights) for (const f of flights) {
      const name = state.players.find(p => p.id === f.playerId)?.name || f.playerId;
      const list = summaryPerPlayer.get(name) || []; list.push(`+${f.amount} ${RESOURCE_META[f.resource].name}`); summaryPerPlayer.set(name, list);
    }
    for (const f of flights) {
      recordHexYield(state.board, f.hexId, f.amount, f.resource);
    }
    const prodDetails = Array.from(summaryPerPlayer.entries())
      .map(([name, items]) => `${name} (${items.join(', ')})`)
      .join(', ');

    addLog(
      state,
      `${actor.name} obtuvo ${sum} (${d1} + ${d2}). ${
        prodDetails ? `Producción: ${prodDetails}.` : 'Ningún terreno produjo recursos.'
      }`,
      'DICE',
      actor.id
    );

    // Navegantes Escenario 6: Telas para Catán (Producción de tela en poblados indígenas)
    if (state.config.seafarersScenario === 'CLOTH_FOR_CATAN' && state.board.nativeVillages) {
      for (const village of Object.values(state.board.nativeVillages)) {
        if (village.numberToken === sum && village.clothRemaining > 0) {
          for (const p of state.players) {
            const isConnected = Object.values(state.board.edges).some(
              (e) =>
                e.playerId === p.id &&
                (e.building === 'SHIP' || e.building === 'ROAD') &&
                (e.vertexIds[0] === village.vertexId || e.vertexIds[1] === village.vertexId)
            );
            if (isConnected && village.clothRemaining > 0) {
              village.clothRemaining--;
              p.clothBales = (p.clothBales || 0) + 1;
              addLog(
                state,
                `¡Comercio de tela! ${p.name} recibió 1 fardo de tela del poblado indígena (Tirada: ${sum}).`,
                'AWARD',
                p.id
              );
            }
          }
        }
      }
    }

    // Navegantes Escenario 7: Las islas de los piratas (Movimiento de la Flota Pirata)
    if (state.config.seafarersScenario === 'THE_PIRATE_ISLANDS' && state.board.pirateFleetRouteHexIds) {
      const steps = Math.min(d1, d2);
      const route = state.board.pirateFleetRouteHexIds;
      const currentIndex = route.indexOf(state.board.pirateFleetHexId || route[0]);
      const nextIndex = (currentIndex + steps) % route.length;
      state.board.pirateFleetHexId = route[nextIndex];
      addLog(
        state,
        `La Flota Pirata avanzó ${steps} sectores marítimos (dado menor: ${steps}) y ahora patrulla en ${state.board.pirateFleetHexId}.`,
        'ROBBER'
      );
    }

    recalculateVictoryPoints(state);

    state.phase = 'MAIN_PHASE';
    state.lastEvent = {
      nonce: nextNonce,
      type: 'RESOURCES_PRODUCED',
      dice: [d1, d2],
      eventDie: state.citiesKnights?.eventDie || undefined,
      producingHexIds: producingHexes.map((h) => h.id),
      flights,
    };
    if (state.citiesKnights) {
      queueAqueduct(state, new Set(flights.map(f => f.playerId)));
      if (state.citiesKnights.choices.length) state.phase = 'CK_CHOICE';
    }
    refreshTurnDeadline(state, state.actionTimestamp);
    return { state };
  }

}


export function applyGameAction(
  prevState: GameState,
  playerId: string,
  action: GameAction,
  context: RuleContext = { random: Math.random }
): { state: GameState; error?: string } {
  const state: GameState = structuredClone(prevState);
  state.actionTimestamp = context.now ?? Date.now();
  const actor = state.players.find((p) => p.id === playerId);

  if (!actor) {
    return { state: prevState, error: 'Jugador no encontrado en la sala.' };
  }

  // If the game is paused by the Host, block all actions except TOGGLE_HOST_PAUSE, RESUME_GAME and ABANDON_GAME
  if (
    state.turn.isPausedByHost &&
    action.type !== 'TOGGLE_HOST_PAUSE' &&
    action.type !== 'RESUME_GAME' &&
    action.type !== 'ABANDON_GAME'
  ) {
    return {
      state: prevState,
      error: 'El juego está pausado por el anfitrión. Espera a que se reanude.',
    };
  }

  try {
    if (applyCitiesKnightsAction(state, playerId, action, {
      resolveDice: (s, dice) => { resolveNumberDice(s, dice, context); },
      nextTurn: advanceToNextTurn,
      score: recalculateVictoryPoints,
      validRoads: getValidRoadEdges,
      validShips: getValidShipEdges,
      canSpend: canSpendOrBuildThisTurn,
    }, context)) {
      refreshTurnDeadline(state, state.actionTimestamp);
      return { state };
    }
    if (applyBarbariansAction(state, playerId, action, {
      score: recalculateVictoryPoints,
      validRoads: getValidRoadEdges,
      canSpend: canSpendOrBuildThisTurn,
    }, context)) {
      refreshTurnDeadline(state, state.actionTimestamp);
      return { state };
    }
    if (applyExplorersPiratesAction(state, playerId, action, {
      score: recalculateVictoryPoints,
    }, context)) {
      refreshTurnDeadline(state, state.actionTimestamp);
      return { state };
    }
  } catch (error) { return { state: prevState, error: error instanceof Error ? error.message : 'Acción inválida.' }; }

  const generateActionBoard = (...args: Parameters<typeof generateBoard>): BoardState => { args[8] = context.random; const board = generateBoard(...args); return hasCitiesKnights(state.config) ? withOfficialNumberSpiral(board, state.config.preventAdjacentRedNumbers) : board; };
  const nextNonce = (state.lastEvent?.nonce || 0) + 1;

  switch (action.type) {
    case 'UPDATE_CONFIG': {
      if (state.phase !== 'LOBBY') {
        return { state: prevState, error: 'Solo se puede configurar la sala en el lobby.' };
      }
      if (!actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede modificar las reglas.' };
      }

      const prevExpansionModule = state.config.expansionModule;
      const prevBoardMode = state.config.boardMode;
      const prevPreventRed = state.config.preventAdjacentRedNumbers;
      const prevDesertInCenter = state.config.desertInCenter;

      state.config = {
        ...state.config,
        ...action.config,
      };
      if (action.config.expansionModule !== undefined && action.config.enabledExpansions === undefined) {
        state.config.enabledExpansions = action.config.expansionModule === 'BASE'
          ? ['BASE'] : ['BASE', action.config.expansionModule];
      }

      if (state.config.enabledExpansions.includes('EXPLORERS_AND_PIRATES')) state.config.expansionModule = 'EXPLORERS_AND_PIRATES';
      else if (state.config.enabledExpansions.includes('BARBARIANS')) state.config.expansionModule = 'BARBARIANS';
      else if (state.config.enabledExpansions.includes('SEAFARERS')) state.config.expansionModule = 'SEAFARERS';
      else if (state.config.enabledExpansions.includes('CITIES_AND_KNIGHTS')) state.config.expansionModule = 'CITIES_AND_KNIGHTS';

      if (
        (hasCitiesKnights(state.config) || hasBarbarians(state.config) || hasExplorersPirates(state.config)) &&
        state.config.expansionModule !== 'SEAFARERS'
      ) {
        state.config.maxPlayers = state.config.boardMode === 'EXPANSION_5_6' || state.config.boardMode === 'MEGA_RADIUS_3' ? 6 : 4;
        if (state.players.length > state.config.maxPlayers) return { state: prevState, error: 'Retira jugadores antes de reducir el mapa.' };
      }

      if (hasBarbarians(state.config)) {
        state.config.barbariansScenario ||= 'FISHERMEN_OF_CATAN';
        state.config.barbariansVariants ||= {};
        const scenSpec = BARBARIANS_SCENARIOS.find((s) => s.id === state.config.barbariansScenario);
        if (action.config.victoryPointsTarget === undefined && scenSpec) {
          state.config.victoryPointsTarget = scenSpec.recommendedVP + (state.config.barbariansVariants?.harborMaster ? 1 : 0);
        }
      }

      if (hasExplorersPirates(state.config)) {
        state.config.explorersPiratesScenario ||= 'LAND_HO';
        const epSpec = EXPLORERS_PIRATES_SCENARIOS.find((s) => s.id === state.config.explorersPiratesScenario);
        if (action.config.victoryPointsTarget === undefined && epSpec) {
          state.config.victoryPointsTarget = epSpec.recommendedVP;
        }
      }

      // Sync turnActionRestriction with legacy flags
      if (action.config.turnActionRestriction) {
        if (action.config.turnActionRestriction === 'LEVEL_1_FREE') {
          state.config.maxInfrastructurePerTurn = 'UNLIMITED';
          state.config.exclusiveTradeOrSpend = false;
        } else if (action.config.turnActionRestriction === 'LEVEL_2_LIMITED') {
          state.config.maxInfrastructurePerTurn = 1;
          state.config.exclusiveTradeOrSpend = false;
        } else if (action.config.turnActionRestriction === 'LEVEL_3_STRICT') {
          state.config.maxInfrastructurePerTurn = 'UNLIMITED';
          state.config.exclusiveTradeOrSpend = true;
        }
      }

      if (hasCitiesKnights(state.config) && state.config.expansionModule === 'SEAFARERS' && CK_CONFLICTING_SCENARIOS.includes(state.config.seafarersScenario as typeof CK_CONFLICTING_SCENARIOS[number])) {
        return { state: prevState, error: 'Ese escenario necesita cartas de desarrollo y los PDF no definen su combinación con progreso. Elige otro escenario, como Rumbo a nuevas orillas o A través del desierto.' };
      }
      if (state.config.expansionModule === 'SEAFARERS') {
        const size = state.config.seafarersBoardSize || '4P';
        if (!Object.hasOwn(SEAFARERS_PLAYER_LIMITS, size)) {
          return { state: prevState, error: 'Modalidad de Navegantes inválida.' };
        }
        state.config.seafarersBoardSize = size;
        const limit = SEAFARERS_PLAYER_LIMITS[size];
        if (state.players.length > limit) {
          return { state: prevState, error: `Este mapa admite como máximo ${limit} jugadores. Retira jugadores antes de reducir la modalidad.` };
        }
        if (action.config.maxPlayers !== undefined && action.config.maxPlayers > limit) {
          return { state: prevState, error: `Para admitir ${action.config.maxPlayers} jugadores debes escoger una modalidad de mapa mayor.` };
        }
        state.config.maxPlayers = limit;
        state.config.boardMode = size === '5_6P' ? 'EXPANSION_5_6' : 'STANDARD_3_4';
        state.config.desertInCenter = false;
      } else if (state.config.boardMode === 'EXPANSION_5_6' || state.config.boardMode === 'MEGA_RADIUS_3') {
        state.config.maxPlayers = 6;
      } else if (action.config.maxPlayers === undefined && state.players.length <= 4) {
        state.config.maxPlayers = 4;
      }

      // Expansion toggles do not reshuffle an already selected Seafarers scenario.
      const scenarioChanged = action.config.seafarersScenario !== undefined && action.config.seafarersScenario !== prevState.config.seafarersScenario;
      const sizeChanged = action.config.seafarersBoardSize !== undefined && action.config.seafarersBoardSize !== prevState.config.seafarersBoardSize;
      if (state.config.expansionModule === 'SEAFARERS') {
        if (prevExpansionModule !== 'SEAFARERS' || scenarioChanged || sizeChanged) {
          state.config.seafarersScenario ||= 'HEADING_FOR_NEW_SHORES';
          state.config.victoryPointsTarget = action.config.victoryPointsTarget || 13;
          state.board = generateActionBoard(state.config.boardMode, state.config.preventAdjacentRedNumbers, DEFAULT_HEX_SIZE, false, state.config.seafarersScenario, state.players.length, false, state.config.seafarersBoardSize);
        }
      } else if (
        prevExpansionModule === 'SEAFARERS' ||
        prevExpansionModule === 'BARBARIANS' ||
        prevExpansionModule === 'EXPLORERS_AND_PIRATES' ||
        action.config.expansionModule === 'BASE'
      ) {
        state.config.desertInCenter = action.config.desertInCenter ?? true;
        if (action.config.victoryPointsTarget !== undefined) {
          state.config.victoryPointsTarget = action.config.victoryPointsTarget;
        } else if (!hasBarbarians(state.config) && !hasExplorersPirates(state.config)) {
          state.config.victoryPointsTarget = hasCitiesKnights(state.config) ? 13 : 10;
        }
        state.board = generateActionBoard(state.config.boardMode, state.config.preventAdjacentRedNumbers, DEFAULT_HEX_SIZE, state.config.desertInCenter);
      }

      const isSeaf = state.config.expansionModule === 'SEAFARERS';

      // If boardMode, preventAdjacentRedNumbers, or desertInCenter changed, update or regenerate board
      const desertChanged =
        action.config.desertInCenter !== undefined &&
        action.config.desertInCenter !== prevDesertInCenter;
      const redRuleChanged =
        action.config.preventAdjacentRedNumbers !== undefined &&
        action.config.preventAdjacentRedNumbers !== prevPreventRed;
      const modeChanged =
        action.config.boardMode !== undefined &&
        action.config.boardMode !== prevBoardMode;

      if (!isSeaf) {
        if (modeChanged && action.config.boardMode !== 'CUSTOM') {
          state.board = generateActionBoard(
            state.config.boardMode,
            state.config.preventAdjacentRedNumbers,
            DEFAULT_HEX_SIZE,
            state.config.desertInCenter
          );
        } else if (redRuleChanged) {
          if (state.config.boardMode === 'CUSTOM') {
            state.config.boardMode = state.players.length > 4 ? 'EXPANSION_5_6' : 'STANDARD_3_4';
          }
          state.board = generateActionBoard(
            state.config.boardMode,
            state.config.preventAdjacentRedNumbers,
            DEFAULT_HEX_SIZE,
            state.config.desertInCenter
          );
        }

        // Reorganize existing board in-place whenever desertInCenter is clicked/configured
        if (action.config.desertInCenter !== undefined) {
          state.board = enforceDesertInCenterRule(state.board, action.config.desertInCenter);
        }
      }

      if (action.config.victoryPointsTarget === undefined) {
        const wasCK = hasCitiesKnights(prevState.config); const nowCK = hasCitiesKnights(state.config);
        const scenarioTarget = SEAFARERS_SCENARIOS.find(s => s.id === state.config.seafarersScenario)?.recommendedVP || 13;
        if (nowCK && state.config.expansionModule === 'SEAFARERS') {
          if (!wasCK && prevExpansionModule === 'SEAFARERS' && !scenarioChanged) state.config.victoryPointsTarget = prevState.config.victoryPointsTarget + 2;
          else if (!wasCK || prevExpansionModule !== 'SEAFARERS' || scenarioChanged) state.config.victoryPointsTarget = scenarioTarget + 2;
        } else if (nowCK && (!wasCK || prevExpansionModule === 'SEAFARERS')) state.config.victoryPointsTarget = 13;
        else if (wasCK && !nowCK && state.config.expansionModule === 'SEAFARERS') state.config.victoryPointsTarget = prevExpansionModule === 'SEAFARERS' ? prevState.config.victoryPointsTarget - 2 : scenarioTarget;
      }
      if (hasCitiesKnights(state.config)) state.board = withOfficialNumberSpiral(state.board, state.config.preventAdjacentRedNumbers);
      if (hasBarbarians(state.config)) {
        delete state.explorersPirates;
        for (const p of state.players) delete p.explorersPirates;
        initializeBarbarians(state, context.random);
      } else if (hasExplorersPirates(state.config)) {
        delete state.barbarians;
        for (const p of state.players) delete p.barbarians;
        initializeExplorersPirates(state, context.random);
      } else {
        delete state.barbarians;
        delete state.explorersPirates;
        for (const p of state.players) {
          delete p.barbarians;
          delete p.explorersPirates;
        }
      }
      addLog(state, `${actor.name} actualizó la configuración de la sala.`, 'SYSTEM', actor.id);
      return { state };
    }

    case 'GENERATE_BOARD': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede regenerar el tablero en el lobby.' };
      }
      const modeToGenerate =
        action.mode && action.mode !== 'CUSTOM'
          ? action.mode
          : state.config.boardMode === 'CUSTOM'
          ? 'STANDARD_3_4'
          : state.config.boardMode;
      const preventRed =
        action.preventAdjacentRedNumbers ?? state.config.preventAdjacentRedNumbers;
      const desertCenter =
        action.desertInCenter ?? state.config.desertInCenter;

      const isSeaf = state.config.expansionModule === 'SEAFARERS';
      state.board = generateActionBoard(
        modeToGenerate,
        preventRed,
        DEFAULT_HEX_SIZE,
        isSeaf ? false : desertCenter,
        isSeaf ? (state.config.seafarersScenario || 'HEADING_FOR_NEW_SHORES') : undefined,
        state.players.length,
        action.randomizeVariableSetup ?? true,
        state.config.seafarersBoardSize
      );
      if (!isSeaf) {
        state.board = enforceDesertInCenterRule(state.board, desertCenter);
      }
      if (action.mode) {
        state.config.boardMode = action.mode;
      }
      if (action.desertInCenter !== undefined && !isSeaf) {
        state.config.desertInCenter = action.desertInCenter;
      }
      if (hasBarbarians(state.config)) {
        initializeBarbarians(state, context.random);
      } else if (hasExplorersPirates(state.config)) {
        initializeExplorersPirates(state, context.random);
      }
      addLog(state, `${actor.name} generó un nuevo mapa aleatorio.`, 'SYSTEM', actor.id);
      return { state };
    }

    case 'CUSTOM_SET_HEX_TERRAIN': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede editar el tablero.' };
      }
      const hex = state.board.hexes[action.hexId];
      if (!hex || hex.terrain === 'SEA') {
        return { state: prevState, error: 'Hexágono inválido.' };
      }
      state.config.boardMode = 'CUSTOM';
      hex.terrain = action.terrain;
      if (action.terrain === 'DESERT') {
        hex.numberToken = null;
        // Move robber to this desert
        for (const h of Object.values(state.board.hexes)) {
          h.hasRobber = false;
        }
        hex.hasRobber = true;
        state.board.robberHexId = hex.id;
      } else if (hex.numberToken === null) {
        hex.numberToken = 6;
      }
      return { state };
    }

    case 'CUSTOM_SET_HEX_NUMBER': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede editar el tablero.' };
      }
      const hex = state.board.hexes[action.hexId];
      if (!hex || hex.terrain === 'SEA') {
        return { state: prevState, error: 'Hexágono inválido.' };
      }
      state.config.boardMode = 'CUSTOM';
      if (hex.terrain === 'DESERT') {
        hex.numberToken = null;
      } else {
        hex.numberToken = action.numberToken;
      }
      return { state };
    }

    case 'CUSTOM_SWAP_HEXES': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede editar el tablero.' };
      }
      const hexA = state.board.hexes[action.hexIdA];
      const hexB = state.board.hexes[action.hexIdB];
      if (!hexA || !hexB || hexA.terrain === 'SEA' || hexB.terrain === 'SEA') {
        return { state: prevState, error: 'No se pueden intercambiar hexágonos de mar.' };
      }
      state.config.boardMode = 'CUSTOM';
      const tempTerrain = hexA.terrain;
      const tempNum = hexA.numberToken;
      const tempRobber = hexA.hasRobber;

      hexA.terrain = hexB.terrain;
      hexA.numberToken = hexB.numberToken;
      hexA.hasRobber = hexB.hasRobber;

      hexB.terrain = tempTerrain;
      hexB.numberToken = tempNum;
      hexB.hasRobber = tempRobber;

      if (hexA.hasRobber) state.board.robberHexId = hexA.id;
      if (hexB.hasRobber) state.board.robberHexId = hexB.id;

      return { state };
    }

    case 'CUSTOM_SET_PORT': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede editar puertos.' };
      }
      const edge = state.board.edges[action.edgeId];
      if (!edge || !edge.isCoastal) {
        return { state: prevState, error: 'Los puertos solo pueden colocarse en aristas costeras.' };
      }
      state.config.boardMode = 'CUSTOM';

      // Remove any existing port on this edge or sharing vertices with this edge
      state.board.ports = state.board.ports.filter(
        (p) =>
          p.edgeId !== action.edgeId &&
          !p.vertexIds.includes(edge.vertexIds[0]) &&
          !p.vertexIds.includes(edge.vertexIds[1])
      );

      if (action.portType !== null) {
        const ratio: 2 | 3 = action.portType === 'GENERIC' ? 3 : 2;
        const dockCenter = computeDockCenter(edge, state.board.hexes, state.board.hexSize);
        state.board.ports.push({
          id: `PORT_CUSTOM_${action.edgeId}`,
          type: action.portType,
          ratio,
          edgeId: action.edgeId,
          vertexIds: edge.vertexIds,
          dockCenter,
        });
      }

      // Rebuild vertex port references
      for (const v of Object.values(state.board.vertices)) {
        v.port = null;
      }
      for (const p of state.board.ports) {
        for (const vId of p.vertexIds) {
          if (state.board.vertices[vId]) {
            state.board.vertices[vId].port = { type: p.type, ratio: p.ratio };
          }
        }
      }

      return { state };
    }

    case 'ADD_BOT': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede añadir bots.' };
      }
      if (state.players.length >= getRoomPlayerLimit(state.config)) {
        return { state: prevState, error: `La modalidad seleccionada admite como máximo ${getRoomPlayerLimit(state.config)} jugadores. Escoge un mapa mayor para añadir más.` };
      }
      const usedColors = new Set(state.players.map((p) => p.color));
      const availableColor =
        (Object.keys(PLAYER_COLORS) as PlayerColor[]).find((c) => !usedColors.has(c)) || 'BLUE';
      const usedAvatars = new Set(state.players.map((p) => p.avatar));
      const availableAvatars = BOT_AVATAR_LIST.filter((av) => !usedAvatars.has(av));
      const avatarPool = availableAvatars.length > 0 ? availableAvatars : BOT_AVATAR_LIST;
      const botAvatar = avatarPool[Math.floor(context.random() * avatarPool.length)] || BOT_AVATAR_LIST[0];
      const botName = pickRandomFamousBotName(
        state.players.map((p) => p.name),
        context.random
      );
      const botDifficulty = action.difficulty || state.config.defaultBotDifficulty || 'MEDIUM';

      const bot: PlayerState = {
        id: `BOT_${(state.actionTimestamp ?? Date.now())}_${context.random().toString(36).slice(2, 5)}`,
        name: botName,
        color: availableColor,
        avatar: botAvatar,
        isHost: false,
        isBot: true,
        botDifficulty,
        connected: true,
        status: 'ACTIVE',
        resources: createEmptyResources(),
        devCards: [],
        knightsPlayed: 0,
        longestRoadLength: 0,
        longestRoadEdgeIds: [],
        settlementsLeft: 5,
        citiesLeft: 4,
        roadsLeft: 15,
        shipsLeft: 15,
        hasMovedShipThisTurn: false,
        discoveryVictoryPoints: 0,
        publicVictoryPoints: 0,
        totalVictoryPoints: 0,
        mustDiscardCount: 0,
      };

      state.players.push(bot);

      addLog(state, `Se añadió a ${bot.name} (${botDifficulty}) a la sala.`, 'SYSTEM', actor.id);
      return { state };
    }

    case 'FILL_ROOM_WITH_BOTS': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede rellenar la sala con bots.' };
      }
      const targetSlots = getRoomPlayerLimit(state.config);
      const needed = targetSlots - state.players.length;
      if (needed <= 0) {
        return { state: prevState, error: 'La sala ya tiene el número necesario de jugadores.' };
      }
      const botDifficulty = action.difficulty || state.config.defaultBotDifficulty || 'MEDIUM';

      for (let i = 0; i < needed; i++) {
        const usedColors = new Set(state.players.map((p) => p.color));
        const availableColor =
          (Object.keys(PLAYER_COLORS) as PlayerColor[]).find((c) => !usedColors.has(c)) || 'BLUE';
        const usedAvatars = new Set(state.players.map((p) => p.avatar));
        const availableAvatars = BOT_AVATAR_LIST.filter((av) => !usedAvatars.has(av));
        const avatarPool = availableAvatars.length > 0 ? availableAvatars : BOT_AVATAR_LIST;
        const botAvatar = avatarPool[Math.floor(context.random() * avatarPool.length)] || BOT_AVATAR_LIST[0];
        const botName = pickRandomFamousBotName(
          state.players.map((p) => p.name),
          context.random
        );

        const bot: PlayerState = {
          id: `BOT_${(state.actionTimestamp ?? Date.now())}_${context.random().toString(36).slice(2, 5)}_${i}`,
          name: botName,
          color: availableColor,
          avatar: botAvatar,
          isHost: false,
          isBot: true,
          botDifficulty,
          connected: true,
          status: 'ACTIVE',
          resources: createEmptyResources(),
          devCards: [],
          knightsPlayed: 0,
          longestRoadLength: 0,
          longestRoadEdgeIds: [],
          settlementsLeft: 5,
          citiesLeft: 4,
          roadsLeft: 15,
          shipsLeft: 15,
          hasMovedShipThisTurn: false,
          discoveryVictoryPoints: 0,
          publicVictoryPoints: 0,
          totalVictoryPoints: 0,
          mustDiscardCount: 0,
        };
        state.players.push(bot);
      }

      addLog(state, `Se rellenó la sala con ${needed} Bot(s) (${botDifficulty}).`, 'SYSTEM', actor.id);
      return { state };
    }

    case 'SET_BOT_DIFFICULTY': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede configurar la dificultad del bot.' };
      }
      const bot = state.players.find((p) => p.id === action.targetPlayerId && p.isBot);
      if (bot) {
        bot.botDifficulty = action.difficulty;
        addLog(state, `Dificultad de ${bot.name} ajustada a: ${action.difficulty}.`, 'SYSTEM', actor.id);
      }
      return { state };
    }

    case 'SET_GLOBAL_BOT_DIFFICULTY': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede configurar la dificultad global.' };
      }
      state.config.defaultBotDifficulty = action.difficulty;
      for (const p of state.players) {
        if (p.isBot) {
          p.botDifficulty = action.difficulty;
        }
      }
      addLog(state, `Dificultad global de bots establecida a: ${action.difficulty}.`, 'SYSTEM', actor.id);
      return { state };
    }

    case 'REMOVE_PLAYER': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'No autorizado.' };
      }
      if (action.targetPlayerId === actor.id) {
        return { state: prevState, error: 'No puedes expulsarte a ti mismo.' };
      }
      state.players = state.players.filter((p) => p.id !== action.targetPlayerId);

      return { state };
    }

    case 'START_WITH_BOTS': {
      if (state.phase !== 'LOBBY' || !actor.isHost) return { state: prevState, error: 'Solo el anfitrión puede iniciar la sala con bots.' };
      const count = action.playerCount ?? getRoomPlayerLimit(state.config);
      const minimum = hasCitiesKnights(state.config) ? 3 : 2;
      if (!Number.isInteger(count) || count < Math.max(minimum, state.players.length) || count > getRoomPlayerLimit(state.config)) return { state: prevState, error: 'Número de participantes inválido para este mapa.' };
      let next = state;
      const actions: GameAction[] = Array.from({ length: count - state.players.length }, () => ({ type: 'ADD_BOT', difficulty: action.difficulty || 'MEDIUM' }));
      actions.push({ type: 'START_GAME' }, { type: 'AUTO_ROLL_ALL_ORDER' }, { type: 'CONFIRM_TURN_ORDER' });
      for (const step of actions) {
        const result = applyGameAction(next, playerId, step, context);
        if (result.error) return { state: prevState, error: result.error };
        next = result.state;
      }
      return { state: next };
    }

    case 'START_GAME': {
      if (state.phase !== 'LOBBY' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede iniciar la partida.' };
      }
      if (hasCitiesKnights(state.config) && state.players.length < 3) return { state: prevState, error: 'Ciudades y Caballeros requiere de 3 a 6 jugadores.' };
      if (state.players.length < 2) {
        return {
          state: prevState,
          error: 'Se necesitan al menos 2 jugadores (humanos o bots) para comenzar la partida.',
        };
      }

      if (state.players.length > getRoomPlayerLimit(state.config)) {
        return { state: prevState, error: 'Hay más jugadores de los que permite la modalidad del mapa.' };
      }
      if (state.config.expansionModule === 'SEAFARERS' &&
          (state.board.seafarersScenario !== state.config.seafarersScenario || state.board.seafarersBoardSize !== state.config.seafarersBoardSize)) {
        state.board = generateActionBoard(
          state.config.boardMode,
          state.config.preventAdjacentRedNumbers,
          DEFAULT_HEX_SIZE,
          false,
          state.config.seafarersScenario || 'HEADING_FOR_NEW_SHORES',
          state.players.length,
          false,
          state.config.seafarersBoardSize
        );
      }

      const isExpansion = state.players.length > 4 || state.config.boardMode === 'EXPANSION_5_6' || state.config.seafarersBoardSize === '5_6P' && state.config.expansionModule === 'SEAFARERS';
      if (state.board.fogDeck) {
        const terrains = shuffled(state.board.fogDeck.map(h => h.terrain), context.random);
        const numbers = shuffled(state.board.fogDeck.flatMap(h => h.numberToken === null ? [] : [h.numberToken]), context.random);
        let index = 0;
        state.board.fogDeck = terrains.map(terrain => ({ terrain, numberToken: terrain === 'SEA' ? null : numbers[index++] }));
      }
      state.devDeck = createDevDeck(isExpansion, context.random);
      state.bank = isExpansion
        ? { WOOD: 24, BRICK: 24, SHEEP: 24, WHEAT: 24, ORE: 24 }
        : { WOOD: 19, BRICK: 19, SHEEP: 19, WHEAT: 19, ORE: 19 };

      if (hasCitiesKnights(state.config)) initializeCitiesKnights(state, context.random);
      else { delete state.citiesKnights; for (const p of state.players) delete p.citiesKnights; }

      // Strictly ensure Desert in center and initial Robber placement if desertInCenter option is active (non-Seafarers only)
      if (
        state.config.expansionModule !== 'SEAFARERS' &&
        !hasBarbarians(state.config) &&
        !hasExplorersPirates(state.config) &&
        state.config.desertInCenter !== false
      ) {
        state.board = enforceDesertInCenterRule(state.board, true);
      }

      if (hasCitiesKnights(state.config)) state.board = withOfficialNumberSpiral(state.board, state.config.preventAdjacentRedNumbers);

      if (hasBarbarians(state.config)) {
        initializeBarbarians(state, context.random);
      } else {
        delete state.barbarians;
        for (const p of state.players) delete p.barbarians;
      }

      if (hasExplorersPirates(state.config)) {
        initializeExplorersPirates(state, context.random);
      } else {
        delete state.explorersPirates;
        for (const p of state.players) delete p.explorersPirates;
      }

      for (const p of state.players) {
        p.shipsLeft = state.config.expansionModule === 'SEAFARERS' ? 15 : hasExplorersPirates(state.config) ? 3 : undefined;
        p.hasMovedShipThisTurn = false;
        p.discoveryVictoryPoints = 0;
      }

      const playerIds = state.players.map((p) => p.id);
      const snakeOrder = [...playerIds, ...[...playerIds].reverse()];

      state.turn = {
        turnNumber: 1,
        activePlayerId: state.players[0].id,
        setupStepIndex: 0,
        setupOrder: snakeOrder,
        orderRolls: {},
        lastPlacedSetupSettlementId: null,
        diceRoll: null,
        hasRolledDice: false,
        devCardPlayedThisTurn: false,
        infrastructureBuiltThisTurn: 0,
        tradesAndBurnsThisTurn: 0,
        hasTradedThisTurn: false,
        hasSpentOrBuiltThisTurn: false,
        freeRoadsRemaining: 0,
        turnDeadlineMs: null,
        botStatusMessage: null,
        botProposedTradeThisTurn: false,
      };
      state.phase = 'ORDER_ROLL';
      refreshTurnDeadline(state, state.actionTimestamp);

      addLog(
        state,
        `Fase de Orden de Turno: lanzad los dados de iniciativa o elegid el orden de salida.`,
        'SYSTEM'
      );
      return { state };
    }

    case 'ROLL_FOR_ORDER': {
      if (state.phase !== 'ORDER_ROLL') {
        return { state: prevState, error: 'No estamos en la fase de decidir el orden.' };
      }
      if (!state.turn.orderRolls) {
        state.turn.orderRolls = {};
      }
      if (state.turn.orderRolls[playerId]) {
        return { state: prevState, error: 'Ya has lanzado los dados de iniciativa.' };
      }

      const usedSums = new Set(
        Object.values(state.turn.orderRolls).map((pair) => pair[0] + pair[1])
      );

      let d1 = 1;
      let d2 = 1;
      for (let attempt = 0; attempt < 25; attempt++) {
        d1 = Math.floor(context.random() * 6) + 1;
        d2 = Math.floor(context.random() * 6) + 1;
        if (!usedSums.has(d1 + d2)) break;
      }

      state.turn.orderRolls[playerId] = [d1, d2];
      state.lastEvent = { nonce: nextNonce, type: 'ORDER_DICE_ROLLED' };

      // Sort players who have rolled by highest sum first
      sortPlayersByOrderRolls(state);

      addLog(
        state,
        `Iniciativa: ${actor.name} obtuvo ${d1 + d2} (${d1} + ${d2}).`,
        'DICE',
        actor.id
      );
      return { state };
    }

    case 'AUTO_ROLL_ALL_ORDER': {
      if (state.phase !== 'ORDER_ROLL' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede tirar por todos.' };
      }
      if (!state.turn.orderRolls) {
        state.turn.orderRolls = {};
      }

      // If everyone already rolled, clear to re-roll a fresh random order for all!
      const allRolled = state.players.every((p) => Boolean(state.turn.orderRolls?.[p.id]));
      if (allRolled) {
        state.turn.orderRolls = {};
      }

      const usedSums = new Set(
        Object.values(state.turn.orderRolls).map((pair) => pair[0] + pair[1])
      );

      for (const p of state.players) {
        if (!state.turn.orderRolls[p.id]) {
          let d1 = 1;
          let d2 = 1;
          for (let attempt = 0; attempt < 25; attempt++) {
            d1 = Math.floor(context.random() * 6) + 1;
            d2 = Math.floor(context.random() * 6) + 1;
            if (!usedSums.has(d1 + d2)) break;
          }
          usedSums.add(d1 + d2);
          state.turn.orderRolls[p.id] = [d1, d2];
        }
      }

      sortPlayersByOrderRolls(state);
      addLog(
        state,
        `Sorteo de orden completado: ${state.players.map((p, i) => `${i + 1}º ${p.name}`).join(', ')}.`,
        'DICE',
        actor.id
      );
      return { state };
    }

    case 'SET_CUSTOM_PLAYER_ORDER': {
      if (state.phase !== 'ORDER_ROLL' || !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede cambiar el orden manualmente.' };
      }
      const reordered: PlayerState[] = [];
      for (const id of action.playerIds) {
        const found = state.players.find((p) => p.id === id);
        if (found) reordered.push(found);
      }
      if (reordered.length === state.players.length) {
        state.players = reordered;
        const playerIds = state.players.map((p) => p.id);
        state.turn.setupOrder = [...playerIds, ...[...playerIds].reverse()];
        state.turn.activePlayerId = state.players[0].id;
      }
      return { state };
    }

    case 'CONFIRM_TURN_ORDER': {
      if (state.phase !== 'ORDER_ROLL') {
        return { state: prevState, error: 'El orden ya fue confirmado.' };
      }
      if (!actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión puede confirmar el orden de salida.' };
      }

      const playerIds = state.players.map((p) => p.id);
      const snakeOrder = [...playerIds, ...[...playerIds].reverse()];
      state.turn.setupOrder = snakeOrder;
      state.turn.setupStepIndex = 0;
      state.turn.activePlayerId = snakeOrder[0];
      state.phase = 'SETUP_SETTLEMENT_1';
      state.lastEvent = { nonce: nextNonce, type: 'ORDER_CONFIRMED' };
      refreshTurnDeadline(state, state.actionTimestamp);

      addLog(
        state,
        `Orden confirmado (${state.players.map((p, i) => `${i + 1}º ${p.name}`).join(' → ')}). Comienza la Colocación Inicial con ${state.players[0].name}.`,
        'SYSTEM'
      );
      return { state };
    }

    case 'PLACE_SETTLEMENT': {
      const checkSettlement = canBuildSettlement(state, playerId, action.vertexId);
      if (!checkSettlement.allowed) {
        return {
          state: prevState,
          error: checkSettlement.reason || 'No puedes construir un poblado en esa intersección.',
        };
      }

      const vertex = state.board.vertices[action.vertexId];
      vertex.building = 'SETTLEMENT';
      vertex.playerId = playerId;
      actor.settlementsLeft -= 1;

      const isBarbariansSetupCity =
        hasBarbarians(state.config) &&
        ['BARBARIAN_ATTACK', 'TRADERS_AND_BARBARIANS'].includes(state.config.barbariansScenario || '') &&
        state.phase === 'SETUP_SETTLEMENT_2';

      if ((hasCitiesKnights(state.config) && state.phase === 'SETUP_SETTLEMENT_2') || isBarbariansSetupCity) {
        vertex.building = 'CITY';
        actor.settlementsLeft++;
        actor.citiesLeft--;
      }

      // En Piratas y Exploradores, la 1ª pieza inicial es la Ciudad Portuaria costera + su Barco de Colonos
      if (state.explorersPirates && state.phase === 'SETUP_SETTLEMENT_1') {
        vertex.building = 'CITY';
        vertex.isHarborCity = true;
        actor.settlementsLeft += 1;
        if (actor.explorersPirates) {
          actor.explorersPirates.harborCitiesLeft = Math.max(0, actor.explorersPirates.harborCitiesLeft - 1);
        }
        // Reemplazar cualquier dársena pre-asignada por la elegida por el jugador
        for (const [bVid, basin] of Object.entries(state.explorersPirates.harborBasins)) {
          if (basin.playerId === actor.id && bVid !== vertex.id) {
            delete state.explorersPirates.harborBasins[bVid];
          }
        }
        state.explorersPirates.harborBasins[vertex.id] = {
          vertexId: vertex.id,
          playerId: actor.id,
          cargo: [],
        };
        const seaEdge = Object.values(state.board.edges).find(
          (e) => (!e.isLand || e.isCoastal) && e.vertexIds.includes(vertex.id)
        );
        if (seaEdge) {
          const shipId = `ep-ship-${actor.id}-init`;
          state.explorersPirates.ships[shipId] = {
            id: shipId,
            playerId: actor.id,
            edgeId: seaEdge.id,
            cargo: ['SETTLER'],
            mpRemaining: 4,
            hasMovedThisTurn: false,
            boostedThisTurn: false,
            paidPirateTributeThisTurn: false,
          };
        }
      }

      if (state.phase === 'SETUP_SETTLEMENT_1' || state.phase === 'SETUP_SETTLEMENT_2') {
        const isFirstSetup = state.phase === 'SETUP_SETTLEMENT_1';
        state.turn.lastPlacedSetupSettlementId = vertex.id;
        state.phase = isFirstSetup ? 'SETUP_ROAD_1' : 'SETUP_ROAD_2';
        refreshTurnDeadline(state, state.actionTimestamp);

        if (state.barbarians) {
          onBarbariansSetupSettlementPlaced(state, playerId, vertex.id, !isFirstSetup, context.random);
        }

        const giveInitialResources = hasCitiesKnights(state.config)
          ? true
          : state.config.initialSettlementsGiveResources !== false;
        const flights: ResourceFlightEvent[] = [];
        const gainedNames: string[] = [];

        if (giveInitialResources) {
          for (const hId of vertex.hexIds) {
            const hex = state.board.hexes[hId];
            if (
              hex &&
              hex.terrain !== 'DESERT' &&
              hex.terrain !== 'SEA' &&
              hex.terrain !== 'GOLD' &&
              state.bank[hex.terrain as ResourceType] > 0
            ) {
              const res = hex.terrain as ResourceType;
              state.bank[res] -= 1;
              actor.resources[res] += 1;
              gainedNames.push(RESOURCE_META[res].name);
              flights.push({
                id: `FLIGHT_SETUP_${isFirstSetup ? '1' : '2'}_${hId}_${actor.id}`,
                hexId: hId,
                playerId: actor.id,
                resource: res,
                amount: 1,
              });
            }
          }
        }

        // During initial placement, hexagons must NOT glow or illuminate (producingHexIds: [])
        state.lastEvent = {
          nonce: nextNonce,
          type: flights.length > 0 ? 'RESOURCES_PRODUCED' : 'BUILDING_PLACED',
          producingHexIds: [],
          flights,
          builtItem: {
            type: 'SETTLEMENT',
            vertexId: vertex.id,
            playerId: actor.id,
          },
        };

        addLog(
          state,
          giveInitialResources
            ? `${actor.name} colocó su ${isFirstSetup ? 'primer' : 'segundo'} poblado inicial y recibió recursos: ${
                gainedNames.length > 0 ? gainedNames.join(', ') : 'ninguno'
              }.`
            : `${actor.name} colocó su ${isFirstSetup ? 'primer' : 'segundo'} poblado inicial (sin recursos iniciales).`,
          'BUILD',
          actor.id
        );
      } else if (state.phase === 'MAIN_PHASE' || state.phase === 'SPECIAL_BUILD_PHASE') {
        deductResources(actor.resources, state.bank, BUILDING_COSTS.SETTLEMENT);
        state.turn.infrastructureBuiltThisTurn += 1;
        state.turn.hasSpentOrBuiltThisTurn = true;
        state.lastEvent = {
          nonce: nextNonce,
          type: 'BUILDING_PLACED',
          builtItem: {
            type: 'SETTLEMENT',
            vertexId: vertex.id,
            playerId: actor.id,
          },
        };
        addLog(state, `${actor.name} construyó un nuevo Poblado.`, 'BUILD', actor.id);

        if (state.barbarians) {
          onBarbariansBuildingPlaced(state, playerId, 'SETTLEMENT', vertex.id, context.random);
        }

        // Seafarers Discovery Victory Points: award +2 VP if this is the player's first settlement on a foreign island
        if (state.config.expansionModule === 'SEAFARERS' || state.board.pirateHexId) {
          const islandMap = computeIslandComponents(state.board);
          const targetIsland = getVertexIslandId(state.board, vertex.id, islandMap);
          if (targetIsland !== null) {
            const hadPriorSettlementOnIsland = Object.values(state.board.vertices).some(
              (otherV) =>
                otherV.id !== vertex.id &&
                otherV.playerId === actor.id &&
                otherV.building !== null &&
                getVertexIslandId(state.board, otherV.id, islandMap) === targetIsland
            );

            const settlementsOnOtherIslands = Object.values(state.board.vertices).filter(
              (otherV) =>
                otherV.id !== vertex.id &&
                otherV.playerId === actor.id &&
                otherV.building !== null
            ).length;

            if (!hadPriorSettlementOnIsland && settlementsOnOtherIslands > 0) {
              const vpMode = state.config.seafarersDiscoveryVPMode || 'STANDARD_2VP';
              if (vpMode !== 'DISABLED') {
                const isFirstDiscovery = (actor.discoveryVictoryPoints || 0) === 0;
                const points = vpMode === 'PROGRESSIVE' ? (isFirstDiscovery ? 2 : 1) : 2;
                actor.discoveryVictoryPoints = (actor.discoveryVictoryPoints || 0) + points;
                state.board.vertices[vertex.id].catanChits =
                  (state.board.vertices[vertex.id].catanChits || 0) + points;
                addLog(
                  state,
                  `¡Descubrimiento marítimo! ${actor.name} colonizó una nueva isla exterior y colocó ${points} Ficha(s) Catán (+${points} PV) bajo su poblado.`,
                  'AWARD',
                  actor.id
                );
              }
            }
          }
        }
      }

      // Placing a settlement can break an opponent's Longest Road!
      if (state.explorersPirates || state.barbarians?.scenario === 'TRADERS_AND_BARBARIANS') {
        state.longestRoadPlayerId = null;
      } else {
        state.longestRoadPlayerId = updateLongestRoadAward(
          state.board,
          state.players,
          state.longestRoadPlayerId,
          state.config.seafarersCoastConnection || 'REQUIRE_SETTLEMENT',
          state.barbarians?.camelEdgeIds
        );
      }
      recalculateVictoryPoints(state);
      return { state };
    }

    case 'PLACE_ROAD': {
      const validEdges = getValidRoadEdges(state, playerId);
      if (!validEdges.includes(action.edgeId)) {
        return { state: prevState, error: 'No puedes construir una carretera en ese camino.' };
      }

      const edge = state.board.edges[action.edgeId];
      edge.building = 'ROAD';
      edge.playerId = playerId;
      actor.roadsLeft -= 1;

      // En Piratas y Exploradores, durante SETUP_ROAD_1 se coloca automáticamente el Barco de Colonos inicial junto a la Ciudad Portuaria
      if (state.explorersPirates && state.phase === 'SETUP_ROAD_1') {
        const lastCityVid = state.turn.lastPlacedSetupSettlementId;
        const lastCityV = lastCityVid ? state.board.vertices[lastCityVid] : null;
        const seaEdgeId =
          lastCityV?.adjacentEdgeIds.find((eid) => {
            const e = state.board.edges[eid];
            return e && (e.isCoastal || !e.isLand);
          }) || edge.id;
        const seaEdge = state.board.edges[seaEdgeId];
        if (seaEdge) {
          const shipId = `ep-ship-${actor.id}-init`;
          state.explorersPirates.ships[shipId] = {
            id: shipId,
            playerId: actor.id,
            edgeId: seaEdge.id,
            cargo: ['SETTLER'],
            mpRemaining: 4,
            hasMovedThisTurn: false,
            boostedThisTurn: false,
            paidPirateTributeThisTurn: false,
          };
          if (actor.explorersPirates) {
            actor.explorersPirates.shipsLeft = Math.max(0, actor.explorersPirates.shipsLeft - 1);
            actor.explorersPirates.settlersLeft = Math.max(0, actor.explorersPirates.settlersLeft - 1);
          }
        }
      }

      if (state.barbarians) {
        onBarbariansBuildingPlaced(state, playerId, 'ROAD', edge.id, context.random);
      }

      uncoverFogHexesAdjacentToEdge(state, edge, actor);
      claimForgottenGiftsAdjacentToEdge(state, edge, actor);
      checkNativeVillageConnection(state, edge, actor);

      const prevLongestId = state.longestRoadPlayerId;
      if (state.explorersPirates || state.barbarians?.scenario === 'TRADERS_AND_BARBARIANS') {
        state.longestRoadPlayerId = null;
      } else {
        state.longestRoadPlayerId = updateLongestRoadAward(
          state.board,
          state.players,
          state.longestRoadPlayerId,
          state.config.seafarersCoastConnection || 'REQUIRE_SETTLEMENT',
          state.barbarians?.camelEdgeIds
        );
      }
      if (state.longestRoadPlayerId && state.longestRoadPlayerId !== prevLongestId) {
        const holder = state.players.find((p) => p.id === state.longestRoadPlayerId);
        if (holder) {
          addLog(
            state,
            `${holder.name} obtiene la Gran Ruta Comercial (${holder.longestRoadLength} carreteras, +2 PV).`,
            'AWARD',
            holder.id
          );
        }
      }

      if (state.phase === 'SETUP_ROAD_1' || state.phase === 'SETUP_ROAD_2') {
        state.turn.lastPlacedSetupSettlementId = null;
        state.turn.setupStepIndex += 1;
        state.lastEvent = {
          nonce: nextNonce,
          type: 'BUILDING_PLACED',
          builtItem: {
            type: 'ROAD',
            edgeId: edge.id,
            playerId: actor.id,
          },
        };
        const totalSetupSteps = state.turn.setupOrder.length;
        const playerCount = state.players.length;

        if (state.turn.setupStepIndex < totalSetupSteps) {
          const nextPlayerId = state.turn.setupOrder[state.turn.setupStepIndex];
          state.turn.activePlayerId = nextPlayerId;
          state.phase =
            state.turn.setupStepIndex < playerCount
              ? 'SETUP_SETTLEMENT_1'
              : 'SETUP_SETTLEMENT_2';
          refreshTurnDeadline(state, state.actionTimestamp);

          const nextPlayer = state.players.find((p) => p.id === nextPlayerId);
          addLog(
            state,
            `${actor.name} colocó su carretera inicial. Turno de colocación para ${nextPlayer?.name}.`,
            'BUILD',
            actor.id
          );
        } else {
          // Snake Draft finished! Start Turn 1 with first player in strict WAITING_FOR_DICE phase
          const firstPlayer = state.players[0];
          state.turn.turnNumber = 1;
          state.turn.activePlayerId = firstPlayer.id;
          state.turn.diceRoll = null;
          state.turn.hasRolledDice = false;
          state.turn.tradesAndBurnsThisTurn = 0;
          state.turn.botStatusMessage = null;
          state.turn.botProposedTradeThisTurn = false;
          state.phase = 'WAITING_FOR_DICE';
          refreshTurnDeadline(state, state.actionTimestamp);

          addLog(
            state,
            `Fase inicial completada. Comienza el Turno #1 de ${firstPlayer.name}. Debe lanzar los dados.`,
            'SYSTEM',
            firstPlayer.id
          );
        }
      } else if (state.phase === 'ROAD_BUILDING_DEV') {
        state.turn.freeRoadsRemaining -= 1;
        state.lastEvent = {
          nonce: nextNonce,
          type: 'BUILDING_PLACED',
          builtItem: {
            type: 'ROAD',
            edgeId: edge.id,
            playerId: actor.id,
          },
        };
        addLog(
          state,
          `${actor.name} colocó una carretera gratis (Construcción de Carreteras).`,
          'BUILD',
          actor.id
        );
        const remainingValid = [...getValidRoadEdges(state, playerId), ...(state.config.expansionModule === 'SEAFARERS' ? getValidShipEdges(state, playerId) : [])];
        if (state.turn.freeRoadsRemaining <= 0 || remainingValid.length === 0) {
          state.turn.freeRoadsRemaining = 0;
          state.phase = 'MAIN_PHASE';
        }
      } else if (state.phase === 'MAIN_PHASE' || state.phase === 'SPECIAL_BUILD_PHASE') {
        deductResources(actor.resources, state.bank, BUILDING_COSTS.ROAD);
        state.turn.infrastructureBuiltThisTurn += 1;
        state.turn.hasSpentOrBuiltThisTurn = true;
        state.lastEvent = {
          nonce: nextNonce,
          type: 'BUILDING_PLACED',
          builtItem: {
            type: 'ROAD',
            edgeId: edge.id,
            playerId: actor.id,
          },
        };
        addLog(state, `${actor.name} construyó una Carretera.`, 'BUILD', actor.id);
      }

      recalculateVictoryPoints(state);
      return { state };
    }

    case 'PLACE_SHIP': {
      const validShips = getValidShipEdges(state, playerId);
      if (!validShips.includes(action.edgeId)) {
        return { state: prevState, error: 'No puedes construir un barco en ese camino marítimo.' };
      }

      const edge = state.board.edges[action.edgeId];
      edge.building = 'SHIP';
      edge.playerId = playerId;
      actor.shipsLeft = Math.max(0, (actor.shipsLeft ?? 15) - 1);

      uncoverFogHexesAdjacentToEdge(state, edge, actor);
      claimForgottenGiftsAdjacentToEdge(state, edge, actor);
      checkNativeVillageConnection(state, edge, actor);

      const prevLongestId = state.longestRoadPlayerId;
      state.longestRoadPlayerId = updateLongestRoadAward(
        state.board,
        state.players,
        state.longestRoadPlayerId,
        state.config.seafarersCoastConnection || 'REQUIRE_SETTLEMENT'
      );
      if (state.longestRoadPlayerId && state.longestRoadPlayerId !== prevLongestId) {
        const holder = state.players.find((p) => p.id === state.longestRoadPlayerId);
        if (holder) {
          addLog(
            state,
            `${holder.name} obtiene la Gran Ruta Comercial (${holder.longestRoadLength} rutas/barcos, +2 PV).`,
            'AWARD',
            holder.id
          );
        }
      }

      if (state.phase === 'SETUP_ROAD_1' || state.phase === 'SETUP_ROAD_2') {
        state.turn.lastPlacedSetupSettlementId = null;
        state.turn.setupStepIndex += 1;
        state.lastEvent = {
          nonce: nextNonce,
          type: 'BUILDING_PLACED',
          builtItem: {
            type: 'SHIP',
            edgeId: edge.id,
            playerId: actor.id,
          },
        };
        const totalSetupSteps = state.turn.setupOrder.length;
        const playerCount = state.players.length;

        if (state.turn.setupStepIndex < totalSetupSteps) {
          const nextPlayerId = state.turn.setupOrder[state.turn.setupStepIndex];
          state.turn.activePlayerId = nextPlayerId;
          state.phase =
            state.turn.setupStepIndex < playerCount
              ? 'SETUP_SETTLEMENT_1'
              : 'SETUP_SETTLEMENT_2';
          refreshTurnDeadline(state, state.actionTimestamp);

          const nextPlayer = state.players.find((p) => p.id === nextPlayerId);
          addLog(
            state,
            `${actor.name} botó su barco inicial. Turno de colocación para ${nextPlayer?.name}.`,
            'BUILD',
            actor.id
          );
        } else {
          // Snake Draft finished! Start Turn 1 with first player in strict WAITING_FOR_DICE phase
          const firstPlayer = state.players[0];
          state.turn.turnNumber = 1;
          state.turn.activePlayerId = firstPlayer.id;
          state.turn.diceRoll = null;
          state.turn.hasRolledDice = false;
          state.turn.tradesAndBurnsThisTurn = 0;
          state.turn.botStatusMessage = null;
          state.turn.botProposedTradeThisTurn = false;
          state.phase = 'WAITING_FOR_DICE';
          refreshTurnDeadline(state, state.actionTimestamp);

          addLog(
            state,
            `Fase inicial completada. Comienza el Turno #1 de ${firstPlayer.name}. Debe lanzar los dados.`,
            'SYSTEM',
            firstPlayer.id
          );
        }
      } else if (state.phase === 'ROAD_BUILDING_DEV') {
        state.turn.freeRoadsRemaining -= 1;
        state.turn.infrastructureBuiltThisTurn += 1;
        state.turn.hasSpentOrBuiltThisTurn = true;
        state.lastEvent = {
          nonce: nextNonce,
          type: 'BUILDING_PLACED',
          builtItem: {
            type: 'SHIP',
            edgeId: edge.id,
            playerId: actor.id,
          },
        };
        addLog(
          state,
          `${actor.name} construyó un Barco gratis con la carta de Construcción de Carreteras (${state.turn.freeRoadsRemaining} restantes).`,
          'DEV',
          actor.id
        );
        if (state.turn.freeRoadsRemaining <= 0) {
          state.phase = 'MAIN_PHASE';
        }
      } else if (state.phase === 'MAIN_PHASE' || state.phase === 'SPECIAL_BUILD_PHASE') {
        deductResources(actor.resources, state.bank, BUILDING_COSTS.SHIP);
        state.turn.infrastructureBuiltThisTurn += 1;
        state.turn.hasSpentOrBuiltThisTurn = true;
        state.lastEvent = {
          nonce: nextNonce,
          type: 'BUILDING_PLACED',
          builtItem: {
            type: 'SHIP',
            edgeId: edge.id,
            playerId: actor.id,
          },
        };
        addLog(state, `${actor.name} botó un nuevo Barco.`, 'BUILD', actor.id);
      }

      recalculateVictoryPoints(state);
      return { state };
    }

    case 'MOVE_SHIP': {
      if (state.config.seafarersMoveShipAllowed === false) {
        return { state: prevState, error: 'El movimiento de barcos está desactivado en esta partida.' };
      }
      if (state.phase !== 'MAIN_PHASE' || state.turn.activePlayerId !== playerId) {
        return { state: prevState, error: 'Solo puedes mover un barco en tu fase principal.' };
      }
      if (actor.hasMovedShipThisTurn) {
        return { state: prevState, error: 'Solo puedes mover un barco por turno.' };
      }
      const movableEdges = getMovableShipEdges(state, playerId);
      if (!movableEdges.includes(action.fromEdgeId)) {
        return { state: prevState, error: 'Ese barco no está en el extremo de una ruta abierta o está bloqueado.' };
      }
      const validDestinations = getValidShipMoveDestinations(state, playerId, action.fromEdgeId);
      if (!validDestinations.includes(action.toEdgeId)) {
        return { state: prevState, error: 'Destino no válido para reubicar el barco.' };
      }

      const fromEdge = state.board.edges[action.fromEdgeId];
      const toEdge = state.board.edges[action.toEdgeId];

      fromEdge.building = null;
      fromEdge.playerId = null;

      toEdge.building = 'SHIP';
      toEdge.playerId = playerId;

      uncoverFogHexesAdjacentToEdge(state, toEdge, actor);
      claimForgottenGiftsAdjacentToEdge(state, toEdge, actor);
      checkNativeVillageConnection(state, toEdge, actor);

      actor.hasMovedShipThisTurn = true;
      state.longestRoadPlayerId = updateLongestRoadAward(
        state.board,
        state.players,
        state.longestRoadPlayerId,
        state.config.seafarersCoastConnection || 'REQUIRE_SETTLEMENT'
      );
      recalculateVictoryPoints(state);

      state.lastEvent = {
        nonce: nextNonce,
        type: 'BUILDING_PLACED',
        builtItem: {
          type: 'SHIP',
          edgeId: toEdge.id,
          playerId: actor.id,
        },
      };
      addLog(state, `${actor.name} zarpó y reubicó un Barco en su ruta.`, 'BUILD', actor.id);
      return { state };
    }

    case 'UPGRADE_CITY': {
      const validCities = getValidCityVertices(state, playerId);
      if (!validCities.includes(action.vertexId)) {
        return { state: prevState, error: 'No puedes mejorar ese poblado a ciudad.' };
      }

      const vertex = state.board.vertices[action.vertexId];
      vertex.building = 'CITY';
      if (state.explorersPirates) {
        vertex.isHarborCity = true;
        actor.settlementsLeft += 1;
        if (actor.explorersPirates) {
          actor.explorersPirates.harborCitiesLeft = Math.max(0, actor.explorersPirates.harborCitiesLeft - 1);
        }
        state.explorersPirates.harborBasins[vertex.id] = {
          vertexId: vertex.id,
          playerId: actor.id,
          cargo: [],
        };
        deductResources(actor.resources, state.bank, { ...createEmptyResources(), WHEAT: 2, ORE: 2 });
      } else {
        if (!vertex.isDowngradedCity) { actor.settlementsLeft += 1; actor.citiesLeft -= 1; }
        delete vertex.isDowngradedCity;
        deductResources(actor.resources, state.bank, cityCost(state));
      }

      if (state.citiesKnights?.turnEffects) delete state.citiesKnights.turnEffects.medicine;
      state.turn.infrastructureBuiltThisTurn += 1;
      state.turn.hasSpentOrBuiltThisTurn = true;
      state.lastEvent = {
        nonce: nextNonce,
        type: 'BUILDING_PLACED',
        builtItem: {
          type: 'CITY',
          vertexId: vertex.id,
          playerId: actor.id,
        },
      };

      if (state.barbarians) {
        onBarbariansBuildingPlaced(state, playerId, 'CITY', vertex.id, context.random);
      }

      addLog(
        state,
        state.explorersPirates
          ? `${actor.name} mejoró un Poblado costero a Ciudad Portuaria (+2 PV).`
          : `${actor.name} mejoró un Poblado a Ciudad (+2 PV).`,
        'BUILD',
        actor.id
      );
      recalculateVictoryPoints(state);
      return { state };
    }

    case 'ROLL_DICE': {
      if (state.phase !== 'WAITING_FOR_DICE' || state.turn.activePlayerId !== playerId) return { state: prevState, error: 'No puedes lanzar los dados ahora.' };
      return resolveNumberDice(state, context.dice || [Math.floor(context.random() * 6) + 1, Math.floor(context.random() * 6) + 1], context);
    }

    case 'DISCARD_RESOURCES': {
      if (state.phase !== 'ROBBER_DISCARD') {
        return { state: prevState, error: 'No estamos en fase de descarte.' };
      }
      if (actor.mustDiscardCount <= 0) {
        return { state: prevState, error: 'No tienes descartes pendientes.' };
      }

      const totalSelected = countTotalResources(action.resources);
      if (totalSelected !== actor.mustDiscardCount) {
        return {
          state: prevState,
          error: `Debes descartar exactamente ${actor.mustDiscardCount} cartas.`,
        };
      }
      if (!hasResources(actor.resources, action.resources)) {
        return { state: prevState, error: 'No posees esas cartas para descartar.' };
      }

      deductResources(actor.resources, state.bank, action.resources);
      actor.mustDiscardCount = 0;

      const discEvent: DiscardAnimationEvent = {
        id: `DISC_${(state.actionTimestamp ?? Date.now())}_${actor.id}`,
        playerId: actor.id,
        playerName: actor.name,
        discarded: action.resources,
        mode: 'MANUAL',
      };

      addLog(
        state,
        `${actor.name} descartó ${totalSelected} cartas.`,
        'ROBBER',
        actor.id
      );

      const anyoneLeft = state.players.some((p) => p.mustDiscardCount > 0);
      if (!anyoneLeft) {
        state.phase = state.turn.ckSaboteurDiscard || !isRobberUnlocked(state) ? 'MAIN_PHASE' : 'ROBBER_MOVE';
        delete state.turn.ckSaboteurDiscard;
        refreshTurnDeadline(state, state.actionTimestamp);
      }

      state.lastEvent = {
        nonce: nextNonce,
        type: 'ROBBER_DISCARDED',
        discards: [discEvent],
      };

      return { state };
    }

    case 'MOVE_ROBBER': {
      if (state.phase !== 'ROBBER_MOVE' || state.turn.activePlayerId !== playerId) {
        return { state: prevState, error: 'No puedes mover el Ladrón ahora.' };
      }
      const targetHex = state.board.hexes[action.hexId];
      if (!targetHex || targetHex.terrain === 'SEA') {
        return { state: prevState, error: 'El Ladrón solo puede colocarse en un terreno terrestre.' };
      }

      // Variante Oficial: Ladrón piadoso (pág. 2): no se puede mover el ladrón a un hexágono donde tenga edificio un jugador con <= 2 PV
      if (state.barbarians?.variants.friendlyRobber && targetHex.terrain !== 'DESERT') {
        const hasPoorNeighbor = Object.values(state.board.vertices).some((v) => {
          if (!v.building || !v.playerId || v.playerId === playerId || !v.hexIds.includes(targetHex.id)) {
            return false;
          }
          const owner = state.players.find((p) => p.id === v.playerId);
          return Boolean(owner && owner.publicVictoryPoints <= 2);
        });
        if (hasPoorNeighbor) {
          return {
            state: prevState,
            error: 'Ladrón piadoso: no puedes colocar el ladrón en un hexágono donde tenga edificio un jugador con 2 o menos Puntos de Victoria.',
          };
        }
      }

      const keptSameHex = action.hexId === state.board.robberHexId;

      for (const h of Object.values(state.board.hexes)) {
        h.hasRobber = false;
      }
      targetHex.hasRobber = true;
      state.board.robberHexId = targetHex.id;

      // Find all opponent players with a building on a vertex touching targetHex
      const affectedPlayersSet = new Set<string>();
      const candidateSet = new Set<string>();
      for (const v of Object.values(state.board.vertices)) {
        if (
          v.building &&
          v.playerId &&
          v.playerId !== playerId &&
          v.hexIds.includes(targetHex.id)
        ) {
          affectedPlayersSet.add(v.playerId);
          const victim = state.players.find((p) => p.id === v.playerId);
          if (victim && countTotalResources(victim.resources) > 0) {
            candidateSet.add(victim.id);
          }
        }
      }

      const robberAffectedPlayerIds = Array.from(affectedPlayersSet);
      const candidates = Array.from(candidateSet);
      const hexLabel =
        targetHex.terrain === 'DESERT'
          ? 'el Desierto'
          : `${TERRAIN_META[targetHex.terrain].name} (${targetHex.numberToken})`;

      const isExpelledByKnight = state.turn.robberOrPirateMode === 'ROBBER';
      state.turn.robberOrPirateMode = null;

      if (isExpelledByKnight || candidates.length === 0) {
        state.robberStealCandidates = [];
        state.phase = 'MAIN_PHASE';
        state.lastEvent = {
          nonce: nextNonce,
          type: 'ROBBER_MOVED',
          robberTargetHexId: targetHex.id,
          robberAffectedPlayerIds,
          robberMovedByPlayerId: actor.id,
        };
        addLog(
          state,
          `${actor.name} ${keptSameHex ? 'mantuvo el Ladrón en' : 'movió el Ladrón a'} ${hexLabel}${
            isExpelledByKnight
              ? ' (ahuyentado por un caballero, sin robo).'
              : ' (sin víctimas con cartas para robar).'
          }`,
          'ROBBER',
          actor.id
        );
        refreshTurnDeadline(state, state.actionTimestamp);
        return { state };
      } else if (candidates.length === 1) {
        // Automatically steal 1 random card from the single candidate
        const victim = state.players.find((p) => p.id === candidates[0])!;
        const stolenRes = stealRandomCard(victim, actor, context.random);
        state.robberStealCandidates = [];
        state.phase = 'MAIN_PHASE';
        state.lastEvent = {
          nonce: nextNonce,
          type: 'CARD_STOLEN',
          robberTargetHexId: targetHex.id,
          robberAffectedPlayerIds,
          robberMovedByPlayerId: actor.id,
          steal: stolenRes
            ? {
                id: `STEAL_${nextNonce}`,
                thiefId: actor.id,
                victimId: victim.id,
                resource: stolenRes,
                hexId: targetHex.id,
              }
            : undefined,
        };
        addLog(
          state,
          `${actor.name} ${keptSameHex ? 'mantuvo el Ladrón en' : 'movió el Ladrón a'} ${hexLabel} y robó 1 carta aleatoria a ${victim.name}.`,
          'ROBBER',
          actor.id
        );
        refreshTurnDeadline(state, state.actionTimestamp);
        return { state };
      } else {
        state.robberStealCandidates = candidates;
        state.phase = 'ROBBER_STEAL';
        state.lastEvent = {
          nonce: nextNonce,
          type: 'ROBBER_MOVED',
          robberTargetHexId: targetHex.id,
          robberAffectedPlayerIds,
          robberMovedByPlayerId: actor.id,
        };
        addLog(
          state,
          `${actor.name} ${keptSameHex ? 'mantuvo el Ladrón en' : 'movió el Ladrón a'} ${hexLabel}. Debe elegir a qué jugador adyacente robarle 1 carta.`,
          'ROBBER',
          actor.id
        );
        refreshTurnDeadline(state, state.actionTimestamp);
        return { state };
      }
    }

    case 'STEAL_RESOURCE': {
      if (state.phase !== 'ROBBER_STEAL' || state.turn.activePlayerId !== playerId) {
        return { state: prevState, error: 'No estás en fase de robo.' };
      }
      if (!state.robberStealCandidates.includes(action.victimPlayerId)) {
        return { state: prevState, error: 'Ese jugador no es una víctima válida en este hexágono.' };
      }

      const victim = state.players.find((p) => p.id === action.victimPlayerId);
      if (!victim) {
        return { state: prevState, error: 'Víctima no encontrada.' };
      }

      const stolenRes = stealRandomCard(victim, actor, context.random);
      state.robberStealCandidates = [];
      state.phase = 'MAIN_PHASE';
      state.lastEvent = {
        nonce: nextNonce,
        type: 'CARD_STOLEN',
        steal: stolenRes
          ? {
              id: `STEAL_${nextNonce}`,
              thiefId: actor.id,
              victimId: victim.id,
              resource: stolenRes,
              hexId: state.board.robberHexId,
            }
          : undefined,
      };

      addLog(
        state,
        `${actor.name} robó 1 carta de recurso a ${victim.name}.`,
        'ROBBER',
        actor.id
      );
      refreshTurnDeadline(state, state.actionTimestamp);
      return { state };
    }

    case 'MOVE_PIRATE': {
      if (state.config.seafarersPirateMode === 'PACIFIC_NO_PIRATE') {
        return { state: prevState, error: 'El Barco Pirata está desactivado en esta partida.' };
      }
      if (state.phase !== 'ROBBER_MOVE' || state.turn.activePlayerId !== playerId) {
        return { state: prevState, error: 'No puedes mover el Barco Pirata en este momento.' };
      }
      const targetHex = state.board.hexes[action.hexId];
      if (!targetHex || targetHex.terrain !== 'SEA') {
        return { state: prevState, error: 'El Barco Pirata solo puede colocarse en un hexágono de mar.' };
      }

      const keptSameHex = action.hexId === state.board.pirateHexId;
      state.board.pirateHexId = targetHex.id;

      // Find all opponent players with a ship bordering targetHex
      const candidateSet = new Set<string>();
      for (const edge of Object.values(state.board.edges)) {
        if (
          edge.building === 'SHIP' &&
          edge.playerId &&
          edge.playerId !== playerId &&
          edge.hexIds.includes(targetHex.id)
        ) {
          const victim = state.players.find((p) => p.id === edge.playerId);
          if (victim && countTotalResources(victim.resources) > 0) {
            candidateSet.add(victim.id);
          }
        }
      }

      const candidates = Array.from(candidateSet);
      const isExpelledByKnight = state.turn.robberOrPirateMode === 'PIRATE';
      state.turn.robberOrPirateMode = null;

      if (isExpelledByKnight || candidates.length === 0) {
        state.robberStealCandidates = [];
        state.phase = 'MAIN_PHASE';
        state.lastEvent = {
          nonce: nextNonce,
          type: 'ROBBER_MOVED',
          robberTargetHexId: targetHex.id,
          robberAffectedPlayerIds: [],
          robberMovedByPlayerId: actor.id,
        };
        addLog(
          state,
          `${actor.name} ${keptSameHex ? 'mantuvo el Barco Pirata en' : 'movió el Barco Pirata al'} Mar${
            isExpelledByKnight
              ? ' (ahuyentado por un caballero, sin saqueo).'
              : ' (sin barcos rivales con cartas para saquear).'
          }`,
          'ROBBER',
          actor.id
        );
        refreshTurnDeadline(state, state.actionTimestamp);
        return { state };
      } else if (candidates.length === 1) {
        const victim = state.players.find((p) => p.id === candidates[0])!;
        const stolenRes = stealRandomCard(victim, actor, context.random);
        state.robberStealCandidates = [];
        state.phase = 'MAIN_PHASE';
        state.lastEvent = {
          nonce: nextNonce,
          type: 'CARD_STOLEN',
          robberTargetHexId: targetHex.id,
          robberAffectedPlayerIds: [victim.id],
          robberMovedByPlayerId: actor.id,
          steal: stolenRes
            ? {
                id: `STEAL_${nextNonce}`,
                thiefId: actor.id,
                victimId: victim.id,
                resource: stolenRes,
                hexId: targetHex.id,
              }
            : undefined,
        };
        addLog(
          state,
          `${actor.name} abordó a ${victim.name} con el Barco Pirata y saqueó 1 ${
            stolenRes ? RESOURCE_META[stolenRes].name : 'carta'
          }.`,
          'ROBBER',
          actor.id
        );
        refreshTurnDeadline(state, state.actionTimestamp);
        return { state };
      } else {
        state.robberStealCandidates = candidates;
        state.phase = 'ROBBER_STEAL';
        state.lastEvent = {
          nonce: nextNonce,
          type: 'ROBBER_MOVED',
          robberTargetHexId: targetHex.id,
          robberAffectedPlayerIds: candidates,
          robberMovedByPlayerId: actor.id,
        };
        addLog(
          state,
          `${actor.name} movió el Barco Pirata al Mar. Debe elegir a qué flota rival saquearle 1 carta.`,
          'ROBBER',
          actor.id
        );
        refreshTurnDeadline(state, state.actionTimestamp);
        return { state };
      }
    }

    case 'SET_ROBBER_OR_PIRATE_MODE': {
      if (state.phase !== 'ROBBER_MOVE' || state.turn.activePlayerId !== playerId) {
        return { state: prevState, error: 'Acción no válida en esta fase.' };
      }
      if (action.mode === 'PIRATE' && state.config.seafarersPirateMode === 'PACIFIC_NO_PIRATE') {
        return { state: prevState, error: 'El Barco Pirata está desactivado en esta partida.' };
      }
      state.turn.robberOrPirateMode = action.mode;
      return { state };
    }

    case 'CLAIM_GOLD_RESOURCE': {
      if (!state.turn.pendingGoldClaims || state.turn.pendingGoldClaims.length === 0) {
        return { state: prevState, error: 'No hay recursos de Río de Oro pendientes de reclamar.' };
      }
      const claimIdx = state.turn.pendingGoldClaims.findIndex((c) => c.playerId === playerId);
      if (claimIdx === -1 || state.turn.pendingGoldClaims[claimIdx].amount <= 0) {
        return { state: prevState, error: 'No tienes cosechas de Río de Oro pendientes.' };
      }
      if (state.bank[action.resource] <= 0) {
        return { state: prevState, error: `No quedan cartas de ${RESOURCE_META[action.resource].name} en la banca.` };
      }

      state.bank[action.resource]--;
      actor.resources[action.resource]++;
      const claimedHexId = state.turn.pendingGoldClaims[claimIdx].hexIds?.shift();
      if (claimedHexId) {
        recordHexYield(state.board, claimedHexId, 1, action.resource);
      }
      state.turn.pendingGoldClaims[claimIdx].amount--;
      if (state.turn.pendingGoldClaims[claimIdx].amount <= 0) {
        state.turn.pendingGoldClaims.splice(claimIdx, 1);
      }

      addLog(
        state,
        `${actor.name} extrajo 1 ${RESOURCE_META[action.resource].name} del Río de Oro.`,
        'TRADE',
        actor.id
      );
      return { state };
    }

    case 'BUY_DEV_CARD': {
      const check = canBuyDevCard(state, playerId);
      if (!check.allowed) {
        return { state: prevState, error: check.reason };
      }

      deductResources(actor.resources, state.bank, BUILDING_COSTS.DEV_CARD);
      const card = state.devDeck.pop()!;
      card.boughtAtTurn = state.turn.turnNumber;
      actor.devCards.push(card);

      state.turn.hasSpentOrBuiltThisTurn = true;
      state.lastEvent = {
        nonce: nextNonce,
        type: 'DEV_CARD_BOUGHT',
        buyerPlayerId: actor.id,
        buyerPlayerName: actor.name,
      };

      addLog(
        state,
        `${actor.name} compró una Carta de Desarrollo.`,
        'DEV',
        actor.id
      );

      recalculateVictoryPoints(state);
      return { state };
    }

    case 'PLAY_DEV_CARD': {
      if (state.turn.activePlayerId !== playerId) {
        return { state: prevState, error: 'No es tu turno.' };
      }
      if (state.phase === 'WAITING_FOR_DICE' || !state.turn.hasRolledDice) {
        return {
          state: prevState,
          error: 'Debes lanzar los dados obligatoriamente antes de jugar Cartas de Desarrollo.',
        };
      }
      if (state.phase !== 'MAIN_PHASE') {
        return { state: prevState, error: 'Solo puedes jugar Cartas de Desarrollo en la fase principal.' };
      }
      if (state.config.maxOneDevCardPerTurn && state.turn.devCardPlayedThisTurn) {
        return {
          state: prevState,
          error: 'Solo puedes jugar un máximo de 1 Carta de Desarrollo por turno.',
        };
      }

      const card = actor.devCards.find((c) => c.id === action.cardId);
      if (!card || card.played) {
        return { state: prevState, error: 'Carta de desarrollo no disponible.' };
      }
      if (card.type === 'VICTORY_POINT') {
        return {
          state: prevState,
          error: 'Las cartas de Punto de Victoria se suman automáticamente para ganar.',
        };
      }
      if (!state.config.allowInstantDevCards && card.boughtAtTurn === state.turn.turnNumber) {
        return {
          state: prevState,
          error: 'No puedes jugar una Carta de Desarrollo comprada en este mismo turno (Uso Inmediato desactivado).',
        };
      }

      card.played = true;
      state.turn.devCardPlayedThisTurn = true;
      state.lastEvent = {
        nonce: nextNonce,
        type: 'DEV_CARD_PLAYED',
        devCardType: card.type,
        devCardPlayerId: actor.id,
        devCardPlayerName: actor.name,
        devCardTitle: card.title,
      };

      if (card.type === 'KNIGHT') {
        actor.knightsPlayed += 1;
        addLog(
          state,
          `${actor.name} jugó un Caballero (Total: ${actor.knightsPlayed}). Debe mover o mantener el Ladrón.`,
          'DEV',
          actor.id
        );
        updateLargestArmyAward(state);
        recalculateVictoryPoints(state);
        if ((state.phase as GamePhase) !== 'GAME_OVER') {
          state.phase = 'ROBBER_MOVE';
          refreshTurnDeadline(state, state.actionTimestamp);
        }
        return { state };
      }

      if (card.type === 'ROAD_BUILDING') {
        const maxPossible = Math.min(2, actor.roadsLeft);
        state.turn.freeRoadsRemaining = maxPossible;
        const validRoads = getValidRoadEdges(
          { ...state, phase: 'ROAD_BUILDING_DEV' },
          playerId
        );
        if (maxPossible > 0 && validRoads.length > 0) {
          state.phase = 'ROAD_BUILDING_DEV';
          addLog(
            state,
            `${actor.name} jugó Construcción de Carreteras: puede colocar hasta 2 carreteras gratis.`,
            'DEV',
            actor.id
          );
        } else {
          state.turn.freeRoadsRemaining = 0;
          addLog(
            state,
            `${actor.name} jugó Construcción de Carreteras, pero no tiene espacios o piezas disponibles.`,
            'DEV',
            actor.id
          );
        }
        return { state };
      }

      if (card.type === 'YEAR_OF_PLENTY') {
        if (!action.yearOfPlentyResources || action.yearOfPlentyResources.length !== 2) {
          return { state: prevState, error: 'Debes elegir 2 recursos de la banca para Año de la Abundancia.' };
        }
        const [r1, r2] = action.yearOfPlentyResources;
        if (r1 === r2 && state.bank[r1] < 2) {
          return { state: prevState, error: 'La banca no tiene 2 cartas de ese recurso.' };
        }
        if (state.bank[r1] < 1 || state.bank[r2] < 1) {
          return { state: prevState, error: 'La banca no tiene reservas suficientes de esos recursos.' };
        }
        state.bank[r1] -= 1;
        actor.resources[r1] += 1;
        state.bank[r2] -= 1;
        actor.resources[r2] += 1;
        state.lastEvent.yearOfPlentyResources = [r1, r2];

        addLog(
          state,
          `${actor.name} jugó Año de la Abundancia y tomó ${RESOURCE_META[r1].name} y ${RESOURCE_META[r2].name} de la banca.`,
          'DEV',
          actor.id
        );
        return { state };
      }

      if (card.type === 'MONOPOLY') {
        const targetRes = action.monopolyResource;
        if (!targetRes || !ALL_RESOURCES.includes(targetRes)) {
          return { state: prevState, error: 'Debes elegir un recurso para el Monopolio.' };
        }
        let totalClaimed = 0;
        for (const p of state.players) {
          if (p.id !== actor.id && p.resources[targetRes] > 0) {
            const count = p.resources[targetRes];
            p.resources[targetRes] = 0;
            actor.resources[targetRes] += count;
            totalClaimed += count;
          }
        }
        state.lastEvent.monopolyResource = targetRes;
        state.lastEvent.monopolyTotalClaimed = totalClaimed;
        addLog(
          state,
          `${actor.name} jugó Monopolio de ${RESOURCE_META[targetRes].name} y confiscó ${totalClaimed} cartas en total.`,
          'DEV',
          actor.id
        );
        return { state };
      }

      return { state };
    }

    case 'BANK_TRADE': {
      const check = canTradeThisTurn(state, playerId);
      if (!check.allowed) {
        return { state: prevState, error: check.reason };
      }
      const { giveResource, giveAmount, receiveResource, receiveAmount } = action;
      if (!ALL_TRADE_CARDS.includes(giveResource) || !ALL_TRADE_CARDS.includes(receiveResource) || !Number.isInteger(giveAmount) || !Number.isInteger(receiveAmount) || giveAmount <= 0 || receiveAmount <= 0) return { state: prevState, error: 'Intercambio inválido.' };
      if (giveResource === receiveResource) {
        return { state: prevState, error: 'El recurso entregado y recibido deben ser distintos.' };
      }
      const ratios = getPlayerBankTradeRatios(state, playerId);
      const ratio = ratios[giveResource];

      if (receiveAmount < 1 || giveAmount !== ratio * receiveAmount) {
        return {
          state: prevState,
          error: `La tasa de cambio para ${RESOURCE_META[giveResource].name} es ${ratio}:1.`,
        };
      }
      if ((actor.resources[giveResource] || 0) < giveAmount) {
        return { state: prevState, error: 'No tienes suficientes cartas para este intercambio.' };
      }
      if ((state.bank[receiveResource] || 0) < receiveAmount) {
        return { state: prevState, error: 'La banca no dispone de suficientes cartas de ese recurso.' };
      }

      actor.resources[giveResource] = (actor.resources[giveResource] || 0) - giveAmount;
      state.bank[giveResource] = (state.bank[giveResource] || 0) + giveAmount;
      state.bank[receiveResource] = (state.bank[receiveResource] || 0) - receiveAmount;
      actor.resources[receiveResource] = (actor.resources[receiveResource] || 0) + receiveAmount;

      state.turn.hasTradedThisTurn = true;
      state.turn.tradesAndBurnsThisTurn = (state.turn.tradesAndBurnsThisTurn || 0) + 1;
      const bankNoticeMsg =
        ratio === 4
          ? `${actor.name} quemó ${giveAmount} de ${RESOURCE_META[giveResource].name} (4:1) por ${receiveAmount} de ${RESOURCE_META[receiveResource].name}`
          : `${actor.name} comerció en puerto (${ratio}:1): ${giveAmount} de ${RESOURCE_META[giveResource].name} por ${receiveAmount} de ${RESOURCE_META[receiveResource].name}`;
      state.lastEvent = {
        nonce: nextNonce,
        type: 'TRADE_COMPLETED',
        bankTradeNotice: {
          playerName: actor.name,
          giveResource,
          giveAmount,
          receiveResource,
          receiveAmount,
          ratio,
          message: bankNoticeMsg,
        },
      };

      addLog(
        state,
        `${actor.name} comerció con la Banca/Puerto (${ratio}:1): entregó ${giveAmount} de ${RESOURCE_META[giveResource].name} por ${receiveAmount} de ${RESOURCE_META[receiveResource].name}.`,
        'TRADE',
        actor.id
      );
      return { state };
    }

    case 'CREATE_TRADE_OFFER': {
      // Either the active player creates an offer, OR another player creates a counter-offer directed at the active player!
      const isCounterOffer = Boolean(action.parentOfferId);
      if (!isCounterOffer) {
        const check = canTradeThisTurn(state, playerId);
        if (!check.allowed) {
          return { state: prevState, error: check.reason };
        }
      } else {
        // Counter-offer: verify active player can still trade this turn
        const check = canTradeThisTurn(state, state.turn.activePlayerId);
        if (!check.allowed) {
          return { state: prevState, error: check.reason };
        }
      }

      const offerTotal = countTotalResources(action.offer);
      const requestTotal = countTotalResources(action.request);
      if (offerTotal <= 0 || requestTotal <= 0) {
        return {
          state: prevState,
          error: 'La oferta debe incluir al menos 1 recurso ofrecido y 1 recurso solicitado.',
        };
      }
      if (!hasResources(actor.resources, action.offer)) {
        return { state: prevState, error: 'No tienes en tu mano los recursos que estás ofreciendo.' };
      }

      const responses: TradeOffer['responses'] = {};
      for (const p of state.players) {
        if (p.id === actor.id) continue;
        if (!action.targetPlayerId || action.targetPlayerId === p.id) {
          responses[p.id] = 'PENDING';
        }
      }

      if (action.parentOfferId) {
        const parent = state.activeTradeOffers.find((o) => o.id === action.parentOfferId);
        if (parent) {
          parent.responses[actor.id] = 'COUNTERED';
        }
      }

      const newOffer: TradeOffer = {
        id: `TRADE_${(state.actionTimestamp ?? Date.now())}_${context.random().toString(36).slice(2, 6)}`,
        fromPlayerId: actor.id,
        targetPlayerId: isCounterOffer ? state.turn.activePlayerId : action.targetPlayerId,
        offer: { ...action.offer },
        request: { ...action.request },
        responses,
        parentOfferId: action.parentOfferId,
        createdAt: (state.actionTimestamp ?? Date.now()),
      };

      state.activeTradeOffers.push(newOffer);

      // Bots evaluate trade offers automatically via BotEngine heuristics!
      for (const bot of state.players.filter((p) => p.isBot)) {
        if (newOffer.responses[bot.id] === 'PENDING') {
          if (actor.isBot) {
            // When a BOT proposes a trade, other bots do not accept immediately.
            // They wait 3.5 seconds in BotEngine so human players have ample time to see and accept the deal!
            const botDecision = evaluateBotTradeOffer(state, bot.id, newOffer);
            if (botDecision === 'REJECT') {
              newOffer.responses[bot.id] = 'REJECTED';
            }
            // If botDecision === 'ACCEPT', keep status 'PENDING' until offerAgeMs >= 3500
          } else {
            newOffer.responses[bot.id] =
              evaluateBotTradeOffer(state, bot.id, newOffer) === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED';
          }
        }
      }

      const offerSummaryText = ALL_TRADE_CARDS.filter((r) => (newOffer.offer[r] || 0) > 0)
        .map((r) => `${newOffer.offer[r]} ${RESOURCE_META[r].name}`)
        .join(', ');
      const requestSummaryText = ALL_TRADE_CARDS.filter((r) => (newOffer.request[r] || 0) > 0)
        .map((r) => `${newOffer.request[r]} ${RESOURCE_META[r].name}`)
        .join(', ');

      addLog(
        state,
        `${actor.name} propuso una ${isCounterOffer ? 'contraoferta' : 'oferta comercial'} (${offerSummaryText} ↔ ${requestSummaryText}).`,
        'TRADE',
        actor.id
      );
      return { state };
    }

    case 'RESPOND_TRADE_OFFER': {
      const offer = state.activeTradeOffers.find((o) => o.id === action.offerId);
      if (!offer) {
        return { state: prevState, error: 'La oferta comercial ya no está activa.' };
      }
      if (offer.fromPlayerId === playerId) {
        return { state: prevState, error: 'No puedes responder a tu propia oferta.' };
      }

      if (action.response === 'REJECT') {
        offer.responses[playerId] = 'REJECTED';

        // Check if all potential trading partners have rejected the offer
        const targetIds = offer.targetPlayerId
          ? [offer.targetPlayerId]
          : state.players
              .filter((p) => p.id !== offer.fromPlayerId && (p.connected || p.isBot))
              .map((p) => p.id);

        const allRejected =
          targetIds.length > 0 &&
          targetIds.every((id) => offer.responses[id] === 'REJECTED');

        if (allRejected) {
          // If everyone has rejected, automatically cancel the offer right at that moment!
          state.activeTradeOffers = state.activeTradeOffers.filter((o) => o.id !== offer.id);
          const creator = state.players.find((p) => p.id === offer.fromPlayerId);
          addLog(
            state,
            `La oferta comercial de ${creator?.name || 'un jugador'} ha sido rechazada por todos los jugadores y se cancela automáticamente.`,
            'SYSTEM'
          );
        }
        return { state };
      }

      // ACCEPT: verify responder has the requested resources and execute the trade immediately!
      if (!hasResources(actor.resources, offer.request)) {
        return { state: prevState, error: 'No tienes los recursos solicitados para aceptar esta oferta.' };
      }
      offer.responses[playerId] = 'ACCEPTED';
      return executeTradeBetweenPlayers(state, offer, actor.id, nextNonce);
    }

    case 'EXECUTE_TRADE_OFFER': {
      const offer = state.activeTradeOffers.find((o) => o.id === action.offerId);
      if (!offer) {
        return { state: prevState, error: 'La oferta ya no existe.' };
      }
      if (offer.fromPlayerId !== playerId) {
        return { state: prevState, error: 'Solo el creador de la oferta puede confirmarla.' };
      }
      if (offer.responses[action.partnerPlayerId] !== 'ACCEPTED') {
        return { state: prevState, error: 'Ese jugador aún no ha aceptado la oferta.' };
      }
      return executeTradeBetweenPlayers(state, offer, action.partnerPlayerId, nextNonce);
    }

    case 'CANCEL_TRADE_OFFER': {
      state.activeTradeOffers = state.activeTradeOffers.filter(
        (o) => !(o.id === action.offerId && o.fromPlayerId === playerId)
      );
      return { state };
    }

    case 'END_TURN': {
      if (state.phase !== 'MAIN_PHASE' || state.turn.activePlayerId !== playerId) {
        return { state: prevState, error: 'Solo puedes finalizar tu turno en la fase principal.' };
      }
      advanceToNextTurn(state);
      return { state };
    }

    case 'HANDLE_DISCONNECTED_PLAYER': {
      const target = state.players.find((p) => p.id === action.targetPlayerId);
      if (!target) {
        return { state: prevState, error: 'Jugador no encontrado.' };
      }

      if (action.resolution === 'WAIT_PAUSE') {
        if (state.phase !== 'PAUSED_DISCONNECT') {
          state.turn.phaseBeforePause = state.phase;
          state.turn.pausedForPlayerId = target.id;
          state.phase = 'PAUSED_DISCONNECT';
          state.turn.turnDeadlineMs = null;
        }
        target.status = 'DISCONNECTED_WAITING';
        addLog(
          state,
          `Partida en pausa esperando la reconexión de ${target.name}.`,
          'SYSTEM'
        );
      } else if (action.resolution === 'FREEZE_SKIP') {
        target.status = 'FROZEN_SKIP';
        if (state.phase === 'PAUSED_DISCONNECT') {
          state.phase = state.turn.phaseBeforePause || 'MAIN_PHASE';
          state.turn.phaseBeforePause = undefined;
          state.turn.pausedForPlayerId = null;
        }
        if (target.mustDiscardCount > 0) {
          performRandomDiscardForPlayer(target, state.bank, target.mustDiscardCount);
          target.mustDiscardCount = 0;
          if (state.phase === 'ROBBER_DISCARD' && !state.players.some((p) => p.mustDiscardCount > 0)) {
            state.phase = 'ROBBER_MOVE';
          }
        }
        if (state.turn.activePlayerId === target.id && state.phase !== 'LOBBY') {
          autoResolveCurrentTurn(state);
        }
        addLog(
          state,
          `Los turnos de ${target.name} han sido congelados para que la partida continúe.`,
          'SYSTEM'
        );
      } else if (action.resolution === 'CONVERT_TO_BOT') {
        target.isBot = true;
        target.status = 'ACTIVE';
        if (state.phase === 'PAUSED_DISCONNECT') {
          state.phase = state.turn.phaseBeforePause || 'MAIN_PHASE';
          state.turn.phaseBeforePause = undefined;
          state.turn.pausedForPlayerId = null;
        }
        addLog(
          state,
          `${target.name} ahora es controlado por la IA hasta que se reconecte.`,
          'SYSTEM'
        );
      }
      refreshTurnDeadline(state, state.actionTimestamp);
      return { state };
    }

    case 'RESUME_GAME': {
      if (state.turn.isPausedByHost && !actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión de la sala puede reanudar una partida pausada por él.' };
      }
      if (state.phase === 'PAUSED_DISCONNECT') {
        state.phase = state.turn.phaseBeforePause || 'MAIN_PHASE';
        state.turn.phaseBeforePause = undefined;
        state.turn.pausedForPlayerId = null;
      }
      const savedRemaining = state.turn.pausedRemainingTimerMs;
      if (state.turn.isPausedByHost) {
        state.turn.isPausedByHost = false;
        state.turn.pausedRemainingTimerMs = null;
      }
      for (const p of state.players) {
        if (p.connected && !p.isBot) {
          p.status = 'ACTIVE';
        }
      }
      if (savedRemaining && savedRemaining > 0) {
        state.turn.turnDeadlineMs = (state.actionTimestamp ?? Date.now()) + savedRemaining;
      } else {
        refreshTurnDeadline(state, state.actionTimestamp);
      }
      addLog(state, `La partida se ha reanudado.`, 'SYSTEM');
      return { state };
    }

    case 'TOGGLE_HOST_PAUSE': {
      if (!actor.isHost) {
        return { state: prevState, error: 'Solo el anfitrión de la sala puede pausar o reanudar la partida.' };
      }
      if (state.phase === 'LOBBY' || state.phase === 'GAME_OVER') {
        return { state: prevState, error: 'No se puede pausar fuera de la partida activa.' };
      }

      if (state.turn.isPausedByHost || state.phase === 'PAUSED_DISCONNECT') {
        state.turn.isPausedByHost = false;
        if (state.phase === 'PAUSED_DISCONNECT') {
          state.phase = state.turn.phaseBeforePause || 'MAIN_PHASE';
          state.turn.phaseBeforePause = undefined;
          state.turn.pausedForPlayerId = null;
        }
        for (const p of state.players) {
          if (p.connected && !p.isBot) {
            p.status = 'ACTIVE';
          }
        }
        if (state.turn.pausedRemainingTimerMs) {
          state.turn.turnDeadlineMs = (state.actionTimestamp ?? (state.actionTimestamp ?? Date.now())) + state.turn.pausedRemainingTimerMs;
        } else {
          refreshTurnDeadline(state, state.actionTimestamp);
        }
        state.turn.pausedRemainingTimerMs = null;
        addLog(state, `El anfitrión (${actor.name}) ha reanudado la partida.`, 'SYSTEM', actor.id);
        return { state };
      }

      state.turn.isPausedByHost = true;
      const remainingMs = state.turn.turnDeadlineMs
        ? Math.max(1000, state.turn.turnDeadlineMs - (state.actionTimestamp ?? Date.now()))
        : null;
      state.turn.pausedRemainingTimerMs = remainingMs;
      state.turn.turnDeadlineMs = null;
      addLog(state, `El anfitrión (${actor.name}) ha pausado la partida.`, 'SYSTEM', actor.id);
      return { state };
    }

    case 'ABANDON_GAME': {
      if (state.phase === 'LOBBY') {
        state.players = state.players.filter((p) => p.id !== playerId);
        if (state.players.length > 0 && !state.players.some((p) => p.isHost)) {
          state.players[0].isHost = true;
        }
        return { state };
      }

      actor.connected = false;
      actor.status = 'FROZEN_SKIP';
      if (actor.isHost) {
        const nextHuman = state.players.find((p) => p.id !== actor.id && !p.isBot && p.connected);
        if (nextHuman) {
          actor.isHost = false;
          nextHuman.isHost = true;
        }
      }

      if (actor.mustDiscardCount > 0) {
        performRandomDiscardForPlayer(actor, state.bank, actor.mustDiscardCount);
        actor.mustDiscardCount = 0;
        if (state.phase === 'ROBBER_DISCARD' && !state.players.some((p) => p.mustDiscardCount > 0)) {
          state.phase = 'ROBBER_MOVE';
        }
      }

      addLog(
        state,
        `${actor.name} abandonó la partida. Sus turnos se omitirán automáticamente.`,
        'SYSTEM',
        actor.id
      );

      if (state.turn.activePlayerId === actor.id) {
        autoResolveCurrentTurn(state);
      }

      return { state };
    }

    case 'FINISH_ROAD_BUILDING': {
      if (state.turn.activePlayerId !== playerId) {
        return { state: prevState, error: 'No es tu turno.' };
      }
      if (state.phase !== 'ROAD_BUILDING_DEV') {
        return { state: prevState, error: 'No estás en la fase de Construcción de Carreteras.' };
      }
      state.turn.freeRoadsRemaining = 0;
      state.phase = 'MAIN_PHASE';
      addLog(
        state,
        `${actor.name} finalizó la colocación gratuita de carreteras (Construcción de Carreteras).`,
        'BUILD',
        actor.id
      );
      return { state };
    }

    case 'CLAIM_FORGOTTEN_GIFT': {
      if (state.config.seafarersScenario !== 'THE_FORGOTTEN_TRIBE') {
        return { state: prevState, error: 'Acción no permitida fuera del Escenario 5.' };
      }
      const gift = state.board.forgottenGifts?.[action.giftId];
      if (!gift || gift.claimed) {
        return { state: prevState, error: 'Regalo tribal no disponible o ya reclamado.' };
      }
      gift.claimed = true;
      gift.claimedByPlayerId = actor.id;
      if (gift.type === 'CATAN_CHIT_1VP') {
        actor.discoveryVictoryPoints = (actor.discoveryVictoryPoints || 0) + 1;
        addLog(
          state,
          `¡Regalo tribal! ${actor.name} reclamó una Ficha Catán (+1 Punto de Victoria).`,
          'AWARD',
          actor.id
        );
      } else if (gift.type === 'DEV_CARD') {
        if (state.devDeck.length > 0) {
          const card = state.devDeck.pop()!;
          actor.devCards.push(card);
          addLog(
            state,
            `¡Regalo tribal! ${actor.name} recibió una Carta de Desarrollo de regalo.`,
            'DEV',
            actor.id
          );
        }
      } else if (gift.type === 'PORT') {
        actor.discoveryVictoryPoints = (actor.discoveryVictoryPoints || 0) + 1;
        addLog(
          state,
          `¡Regalo tribal! ${actor.name} obtuvo favores comerciales portuarios (+1 PV).`,
          'AWARD',
          actor.id
        );
      }
      recalculateVictoryPoints(state);
      return { state };
    }

    case 'CONVERT_SHIP_TO_WARSHIP': {
      if (state.config.seafarersScenario !== 'THE_PIRATE_ISLANDS') {
        return { state: prevState, error: 'Los barcos de guerra solo están disponibles en el Escenario 7.' };
      }
      const edge = state.board.edges[action.edgeId];
      if (!edge || edge.playerId !== playerId || edge.building !== 'SHIP') {
        return { state: prevState, error: 'Debes seleccionar uno de tus barcos.' };
      }
      if (edge.isWarship) {
        return { state: prevState, error: 'Este barco ya es un barco de guerra.' };
      }
      const knightIdx = actor.devCards.findIndex((c) => c.type === 'KNIGHT' && !c.played);
      if (knightIdx === -1) {
        return { state: prevState, error: 'Necesitas una carta de Caballero para convertir tu barco en barco de guerra.' };
      }
      actor.devCards[knightIdx].played = true;
      edge.isWarship = true;
      actor.warshipsCount = (actor.warshipsCount || 0) + 1;
      addLog(
        state,
        `${actor.name} equipó a sus marineros con una carta de Caballero y convirtió un barco en Barco de Guerra.`,
        'DEV',
        actor.id
      );
      return { state };
    }

    case 'ATTACK_PIRATE_FORTRESS': {
      if (state.config.seafarersScenario !== 'THE_PIRATE_ISLANDS') {
        return { state: prevState, error: 'Acción no permitida fuera del Escenario 7.' };
      }
      const fortress = state.board.pirateFortresses?.[action.fortressId];
      if (!fortress || fortress.chitsRemaining <= 0) {
        return { state: prevState, error: 'Fortaleza pirata no disponible o ya conquistada.' };
      }

      const fVertex = state.board.vertices[fortress.vertexId];
      const hasAdjacentShip = fVertex?.adjacentEdgeIds.some((eId) => {
        const edge = state.board.edges[eId];
        return edge && edge.playerId === playerId && edge.building === 'SHIP';
      });

      if (!hasAdjacentShip) {
        return { state: prevState, error: 'Debes tener una ruta marítima adyacente a la fortaleza para atacarla.' };
      }

      fortress.chitsRemaining -= 1;
      if (fortress.chitsRemaining <= 0) {
        actor.conqueredPirateFortress = true;
        addLog(
          state,
          `¡FORTALEZA PIRATA CONQUISTADA! ${actor.name} ha derrotado a los piratas y liberado su fortaleza.`,
          'AWARD',
          actor.id
        );
      } else {
        addLog(
          state,
          `¡Ataque a la Fortaleza Pirata! ${actor.name} destruyó una defensa (quedan ${fortress.chitsRemaining} defensas).`,
          'BUILD',
          actor.id
        );
      }
      recalculateVictoryPoints(state);
      return { state };
    }

    case 'START_WONDER': {
      const permission = canStartWonder(state, playerId, action.wonderId);
      if (!permission.allowed) return { state: prevState, error: permission.reason };
      state.board.wondersState = state.board.wondersState || {};
      actor.activeWonderId = action.wonderId;
      actor.wonderStage = 0;
      state.board.wondersState[action.wonderId] = {
        wonderId: action.wonderId,
        claimedByPlayerId: playerId,
        stage: 0,
      };
      addLog(
        state,
        `${actor.name} ha iniciado la construcción de ${WONDERS_CATALOG[action.wonderId].name}.`,
        'BUILD',
        actor.id
      );
      return { state };
    }

    case 'BUILD_WONDER_STAGE': {
      const permission = canBuildWonderStage(state, playerId);
      if (!permission.allowed) return { state: prevState, error: permission.reason };
      const wonderId = actor.activeWonderId!;
      const cost = getWonderStageCost(wonderId);
      deductResources(actor.resources, state.bank, cost);
      state.turn.hasSpentOrBuiltThisTurn = true;
      actor.wonderStage = (actor.wonderStage || 0) + 1;
      if (state.board.wondersState && state.board.wondersState[wonderId]) {
        state.board.wondersState[wonderId].stage = actor.wonderStage;
      }
      addLog(
        state,
        `¡Avance colosal! ${actor.name} completó la Fase ${actor.wonderStage} de ${WONDERS_CATALOG[wonderId].name}.`,
        'BUILD',
        actor.id
      );
      recalculateVictoryPoints(state);
      return { state };
    }
  }

  return { state };
}

function executeTradeBetweenPlayers(
  state: GameState,
  offer: TradeOffer,
  partnerId: string,
  nextNonce: number
): { state: GameState; error?: string } {
  const proposer = state.players.find((p) => p.id === offer.fromPlayerId);
  const partner = state.players.find((p) => p.id === partnerId);

  if (!proposer || !partner) {
    return { state, error: 'Jugadores del intercambio no encontrados.' };
  }
  const check = canTradeThisTurn(state, state.turn.activePlayerId);
  if (!check.allowed) {
    return { state, error: check.reason };
  }
  if (!hasResources(proposer.resources, offer.offer)) {
    return { state, error: `${proposer.name} ya no tiene los recursos ofrecidos.` };
  }
  if (!hasResources(partner.resources, offer.request)) {
    return { state, error: `${partner.name} ya no tiene los recursos solicitados.` };
  }

  for (const r of ALL_TRADE_CARDS) {
    const giveAmt = offer.offer[r] || 0;
    const reqAmt = offer.request[r] || 0;
    if (!giveAmt && !reqAmt) continue;
    proposer.resources[r] = (proposer.resources[r] || 0) - giveAmt + reqAmt;
    partner.resources[r] = (partner.resources[r] || 0) + giveAmt - reqAmt;
  }

  state.turn.hasTradedThisTurn = true;
  state.turn.tradesAndBurnsThisTurn = (state.turn.tradesAndBurnsThisTurn || 0) + 1;
  state.activeTradeOffers = state.activeTradeOffers.filter((o) => o.id !== offer.id);
  const completedTradeSummary = {
    proposerId: proposer.id,
    proposerName: proposer.name,
    proposerAvatar: proposer.avatar,
    accepterId: partner.id,
    accepterName: partner.name,
    accepterAvatar: partner.avatar,
    offered: { ...offer.offer },
    requested: { ...offer.request },
  };
  state.lastCompletedTrade = {
    nonce: nextNonce,
    ...completedTradeSummary,
  };
  state.lastEvent = {
    nonce: nextNonce,
    type: 'TRADE_COMPLETED',
    completedTrade: completedTradeSummary,
  };

  const completedOfferText = ALL_TRADE_CARDS.filter((r) => (completedTradeSummary.offered[r] || 0) > 0)
    .map((r) => `${completedTradeSummary.offered[r]} ${RESOURCE_META[r].name}`)
    .join(', ');
  const completedRequestText = ALL_TRADE_CARDS.filter((r) => (completedTradeSummary.requested[r] || 0) > 0)
    .map((r) => `${completedTradeSummary.requested[r]} ${RESOURCE_META[r].name}`)
    .join(', ');

  addLog(
    state,
    `Comercio completado entre ${proposer.name} y ${partner.name} (${completedOfferText} ↔ ${completedRequestText}).`,
    'TRADE',
    proposer.id
  );
  return { state };
}

export function performRandomDiscardForPlayer(
  player: PlayerState,
  bank: CardBundle,
  count: number,
  random: () => number = Math.random
): Partial<Record<TradeCardType, number>> {
  const pool: TradeCardType[] = [];
  for (const r of ALL_TRADE_CARDS) {
    for (let i = 0; i < (player.resources[r] || 0); i++) {
      pool.push(r);
    }
  }

  const discarded: Partial<Record<TradeCardType, number>> = {};
  const actualCount = Math.min(count, pool.length);

  for (let i = 0; i < actualCount; i++) {
    const idx = Math.floor(random() * pool.length);
    const [res] = pool.splice(idx, 1);
    player.resources[res] = (player.resources[res] || 0) - 1;
    bank[res] = (bank[res] || 0) + 1;
    discarded[res] = (discarded[res] || 0) + 1;
  }

  return discarded;
}

function stealRandomCard(
  victim: PlayerState,
  thief: PlayerState,
  random: () => number = Math.random
): TradeCardType | null {
  const pool: TradeCardType[] = [];
  for (const r of ALL_TRADE_CARDS) {
    for (let i = 0; i < (victim.resources[r] || 0); i++) {
      pool.push(r);
    }
  }
  if (pool.length === 0) return null;
  const chosen = pool[Math.floor(random() * pool.length)];
  victim.resources[chosen] = (victim.resources[chosen] || 0) - 1;
  thief.resources[chosen] = (thief.resources[chosen] || 0) + 1;
  return chosen;
}

/**
 * Automatically resolves pending actions when the turn timer expires (House Rule 6)
 * or when a frozen/bot player needs their turn resolved.
 */
export function autoResolveCurrentTurn(state: GameState): GameState {
  if (
    state.turn.isPausedByHost ||
    state.phase === 'LOBBY' ||
    state.phase === 'GAME_OVER' ||
    state.phase === 'PAUSED_DISCONNECT'
  ) {
    return state;
  }

  const gold = state.turn.pendingGoldClaims?.find(c => c.amount > 0);
  if (gold) { const resource = ALL_RESOURCES.find(r => state.bank[r] > 0); if (resource) return applyGameAction(state, gold.playerId, { type: 'CLAIM_GOLD_RESOURCE', resource }).state; }
  const pendingCK = automaticCKChoice(state);
  if (pendingCK) return applyGameAction(state, pendingCK.playerId, pendingCK.action).state;
  if (state.phase === 'SPECIAL_BUILD_PHASE') return applyGameAction(state, state.turn.activePlayerId, { type: 'END_SPECIAL_BUILD' }).state;

  const activeId = state.turn.activePlayerId;

  if (state.phase === 'ORDER_ROLL') {
    const hostPlayer = state.players.find((p) => p.isHost) || state.players[0];
    if (hostPlayer) {
      let nextState = applyGameAction(state, hostPlayer.id, {
        type: 'AUTO_ROLL_ALL_ORDER',
      }).state;
      nextState = applyGameAction(nextState, hostPlayer.id, {
        type: 'CONFIRM_TURN_ORDER',
      }).state;
      return nextState;
    }
    return state;
  }

  if (state.phase === 'SETUP_SETTLEMENT_1' || state.phase === 'SETUP_SETTLEMENT_2') {
    const validVertices = getValidSettlementVertices(state, activeId);
    if (validVertices.length > 0) {
      // Pick vertex using BotEngine heuristic
      const bestVertexId = pickBestSettlementVertex(state, validVertices, 'MEDIUM', activeId);
      const res = applyGameAction(state, activeId, {
        type: 'PLACE_SETTLEMENT',
        vertexId: bestVertexId,
      });
      state = res.state;
    }
    if ((state.phase as GamePhase) === 'SETUP_ROAD_1' || (state.phase as GamePhase) === 'SETUP_ROAD_2') {
      const validEdges = getValidRoadEdges(state, activeId);
      if (validEdges.length > 0) {
        const chosenEdge = validEdges[Math.floor(Math.random() * validEdges.length)];
        const res = applyGameAction(state, activeId, {
          type: 'PLACE_ROAD',
          edgeId: chosenEdge,
        });
        state = res.state;
      }
    }
    return state;
  }

  if (state.phase === 'SETUP_ROAD_1' || state.phase === 'SETUP_ROAD_2') {
    const validEdges = getValidRoadEdges(state, activeId);
    if (validEdges.length > 0) {
      const chosenEdge = validEdges[Math.floor(Math.random() * validEdges.length)];
      const res = applyGameAction(state, activeId, {
        type: 'PLACE_ROAD',
        edgeId: chosenEdge,
      });
      Object.assign(state, res.state);
    }
    return state;
  }

  if (state.phase === 'WAITING_FOR_DICE') {
    const res = applyGameAction(state, activeId, { type: 'ROLL_DICE' });
    Object.assign(state, res.state);
  }

  if (state.phase === 'ROBBER_DISCARD') {
    for (const p of state.players) {
      if (p.mustDiscardCount > 0) {
        performRandomDiscardForPlayer(p, state.bank, p.mustDiscardCount);
        p.mustDiscardCount = 0;
        addLog(
          state,
          `Tiempo agotado: se descartaron automáticamente las cartas pendientes de ${p.name}.`,
          'ROBBER',
          p.id
        );
      }
    }
    state.phase = state.turn.ckSaboteurDiscard || !isRobberUnlocked(state) ? 'MAIN_PHASE' : 'ROBBER_MOVE';
    delete state.turn.ckSaboteurDiscard;
  }

  if (state.phase === 'ROBBER_MOVE') {
    const candidateHexes = Object.values(state.board.hexes).filter(
      (h) => h.terrain !== 'SEA'
    );
    if (candidateHexes.length > 0) {
      const chosenHex = candidateHexes[Math.floor(Math.random() * candidateHexes.length)];
      const res = applyGameAction(state, activeId, {
        type: 'MOVE_ROBBER',
        hexId: chosenHex.id,
      });
      Object.assign(state, res.state);
    }
  }

  if (state.phase === 'ROBBER_STEAL') {
    if (state.robberStealCandidates.length > 0) {
      const victimId = state.robberStealCandidates[0];
      const res = applyGameAction(state, activeId, {
        type: 'STEAL_RESOURCE',
        victimPlayerId: victimId,
      });
      Object.assign(state, res.state);
    }
  }

  if (state.phase === 'ROAD_BUILDING_DEV') {
    state.turn.freeRoadsRemaining = 0;
    state.phase = 'MAIN_PHASE';
  }

  if (state.phase === 'MAIN_PHASE') {
    const res = applyGameAction(state, activeId, { type: 'END_TURN' });
    Object.assign(state, res.state);
  }

  return state;
}

/**
 * Smart AI Bot turn executor with difficulty settings (EASY, MEDIUM, HARD) powered by BotEngine.
 */
export function executeBotStepIfNeeded(state: GameState): GameState {
  if (
    state.turn.isPausedByHost ||
    state.phase === 'LOBBY' ||
    state.phase === 'GAME_OVER' ||
    state.phase === 'PAUSED_DISCONNECT'
  ) {
    return state;
  }

  if (state.phase === 'ORDER_ROLL') {
    const unrolledBot = state.players.find(
      (p) => p.isBot && !state.turn.orderRolls?.[p.id]
    );
    if (unrolledBot) {
      return executeBotStep(state, unrolledBot.id);
    }
    return state;
  }

  const pendingCK = automaticCKChoice(state);
  if (pendingCK && state.players.find(p => p.id === pendingCK.playerId)?.isBot) return applyGameAction(state, pendingCK.playerId, pendingCK.action).state;
  if (state.phase === 'ROBBER_DISCARD') {
    const discarder = state.players.find(p => p.mustDiscardCount > 0 && (p.isBot || p.status === 'FROZEN_SKIP'));
    if (discarder) {
      const resources: CardBundle = createEmptyResources(); let remaining = discarder.mustDiscardCount;
      for (const r of ALL_TRADE_CARDS) { const n = Math.min(remaining, discarder.resources[r] || 0); resources[r] = n; remaining -= n; }
      return applyGameAction(state, discarder.id, { type: 'DISCARD_RESOURCES', resources }).state;
    }
  }
  if (!pendingCK) {
    const claim = state.turn.pendingGoldClaims?.find(c => c.amount > 0 && state.players.find(p => p.id === c.playerId)?.isBot);
    const resource = ALL_RESOURCES.find(r => state.bank[r] > 0);
    if (claim && resource) return applyGameAction(state, claim.playerId, { type: 'CLAIM_GOLD_RESOURCE', resource }).state;
  }

  const activePlayer = state.players.find((p) => p.id === state.turn.activePlayerId);
  if (!activePlayer || !activePlayer.isBot) {
    return state;
  }

  if (state.citiesKnights) {
    for (const action of citiesKnightsBotActions(state, activePlayer.id)) {
      const result = applyGameAction(state, activePlayer.id, action);
      if (!result.error) return result.state;
    }
    if (state.phase === 'SPECIAL_BUILD_PHASE') {
      const city = getValidCityVertices(state, activePlayer.id)[0];
      const settlement = getValidSettlementVertices(state, activePlayer.id)[0];
      const road = getValidRoadEdges(state, activePlayer.id)[0];
      return applyGameAction(state, activePlayer.id, city ? { type: 'UPGRADE_CITY', vertexId: city } : settlement ? { type: 'PLACE_SETTLEMENT', vertexId: settlement } : road ? { type: 'PLACE_ROAD', edgeId: road } : { type: 'END_SPECIAL_BUILD' }).state;
    }
  }
  if (state.barbarians && state.phase === 'MAIN_PHASE') {
    for (const action of barbariansBotActions(state, activePlayer.id)) {
      const result = applyGameAction(state, activePlayer.id, action);
      if (!result.error) return result.state;
    }
  }
  if (state.explorersPirates && state.phase === 'MAIN_PHASE') {
    for (const action of explorersPiratesBotActions(state, activePlayer.id)) {
      const result = applyGameAction(state, activePlayer.id, action);
      if (!result.error) return result.state;
    }
  }
  return executeBotStep(state, activePlayer.id);
}

/** Replay-friendly dispatcher: no input mutation; time and random results are explicit. */
export function executeAction(state: GameState, playerId: string, action: GameAction, context: RuleContext): ReturnType<typeof applyGameAction> {
  return applyGameAction(state, playerId, action, context);
}

/** An event can require a decision from someone other than the turn owner. */
export function getDecisionPlayerId(state: GameState): string {
  if (state.citiesKnights?.choices.length) return state.citiesKnights.choices[0].playerId;
  if (state.phase === 'ROBBER_DISCARD') {
    const pending = state.players.filter(p => p.mustDiscardCount > 0);
    return (pending.find(p => p.isBot || p.status === 'FROZEN_SKIP') || pending[0])?.id || state.turn.activePlayerId;
  }
  const claims = state.turn.pendingGoldClaims?.filter(c => c.amount > 0) || [];
  return (claims.find(c => state.players.find(p => p.id === c.playerId)?.isBot) || claims[0])?.playerId || state.turn.activePlayerId;
}
