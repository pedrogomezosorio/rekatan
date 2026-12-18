import { describe, expect, it } from 'vitest';
import { FAMOUS_BOT_NAMES, pickRandomFamousBotName } from '../famousBotNames';
import {
  applyGameAction,
  createConfiguredGameState,
  createInitialGameState,
  executeBotStepIfNeeded,
  getValidRoadEdges,
  getValidSettlementVertices,
} from '../engine/RulesEngine';

const host = { id: 'P1', name: 'Rafa Nadal', color: 'RED' as const, avatar: 'I' };

describe('Pool de nombres famosos para bots', () => {
  it('contiene entre 400 y 550 nombres únicos, compactos y con famosos españoles', () => {
    expect(FAMOUS_BOT_NAMES.length).toBeGreaterThanOrEqual(400);
    expect(FAMOUS_BOT_NAMES.length).toBeLessThanOrEqual(550);
    const unique = new Set(FAMOUS_BOT_NAMES.map((n) => n.toLowerCase()));
    expect(unique.size).toBe(FAMOUS_BOT_NAMES.length);
    for (const name of FAMOUS_BOT_NAMES) {
      expect(name.length).toBeGreaterThan(1);
      expect(name.length).toBeLessThanOrEqual(22);
    }
    expect(FAMOUS_BOT_NAMES).toContain('Fernando Alonso');
    expect(FAMOUS_BOT_NAMES).toContain('Rosalía');
    expect(FAMOUS_BOT_NAMES).toContain('Ibai Llanos');
  });

  it('evita duplicados y los bots elegidos varían con distintas semillas', () => {
    const picked = pickRandomFamousBotName(['Rafa Nadal', 'Fernando Alonso'], () => 0);
    expect(picked).not.toBe('Rafa Nadal');
    expect(picked).not.toBe('Fernando Alonso');

    const s1 = applyGameAction(
      createInitialGameState('BOT1', host),
      'P1',
      { type: 'FILL_ROOM_WITH_BOTS' },
      { random: () => 0.17 }
    ).state;
    const s2 = applyGameAction(
      createInitialGameState('BOT2', host),
      'P1',
      { type: 'FILL_ROOM_WITH_BOTS' },
      { random: () => 0.73 }
    ).state;

    const names1 = s1.players.map((p) => p.name);
    const names2 = s2.players.map((p) => p.name);
    expect(new Set(names1).size).toBe(4);
    expect(new Set(names2).size).toBe(4);
    expect(names1.slice(1)).not.toEqual(names2.slice(1));
  });
});

describe('Estadísticas acumuladas por hexágono', () => {
  it('registra tiradas, recursos producidos, bloqueo por ladrón y reinicio al generar tablero', () => {
    let s = createInitialGameState('HEX1', {
      id: 'P1',
      name: 'Jugador 1',
      color: 'RED',
      avatar: 'I',
    });
    s = applyGameAction(s, 'P1', { type: 'ADD_BOT' }, { random: () => 0.25 }).state;

    // Elegir un hexágono terrestre con número distinto de 7
    const targetHex = Object.values(s.board.hexes).find(
      (h) => h.terrain !== 'SEA' && h.terrain !== 'DESERT' && h.numberToken !== null && !h.hasRobber
    )!;
    expect(targetHex).toBeDefined();

    // Colocar un poblado de P1 en uno de sus vértices y una ciudad de P2 en otro no adyacente
    const hexVerts = Object.values(s.board.vertices).filter((v) => v.hexIds.includes(targetHex.id));
    const v1 = hexVerts[0];
    const v2 = hexVerts.find((v) => v.id !== v1.id && !v1.adjacentVertexIds.includes(v.id))!;
    v1.building = 'SETTLEMENT';
    v1.playerId = 'P1';
    v2.building = 'CITY';
    v2.playerId = s.players[1].id;

    const num = targetHex.numberToken!;
    const d1 = Math.min(6, Math.max(1, Math.floor(num / 2)));
    const d2 = num - d1;

    s.phase = 'WAITING_FOR_DICE';
    s.turn.activePlayerId = 'P1';
    s = applyGameAction(s, 'P1', { type: 'ROLL_DICE' }, { random: () => 0.5, dice: [d1, d2] }).state;

    const statsAfterRoll1 = s.board.hexStats?.[targetHex.id];
    expect(statsAfterRoll1?.timesRolled).toBe(1);
    expect(statsAfterRoll1?.resourcesYielded).toBe(3); // 1 poblado + 2 ciudad
    expect(statsAfterRoll1?.byResource?.[targetHex.terrain as keyof NonNullable<typeof statsAfterRoll1.byResource>]).toBe(3);

    // Bloquear con el ladrón: la tirada debe incrementar timesRolled pero no resourcesYielded
    s.board.hexes[targetHex.id].hasRobber = true;
    s.board.robberHexId = targetHex.id;
    s.phase = 'WAITING_FOR_DICE';
    s = applyGameAction(s, 'P1', { type: 'ROLL_DICE' }, { random: () => 0.5, dice: [d1, d2] }).state;

    const statsAfterBlocked = s.board.hexStats?.[targetHex.id];
    expect(statsAfterBlocked?.timesRolled).toBe(2);
    expect(statsAfterBlocked?.resourcesYielded).toBe(3);

    // Al volver al lobby y regenerar el tablero, hexStats debe reiniciarse limpio
    s.phase = 'LOBBY';
    s = applyGameAction(s, 'P1', { type: 'GENERATE_BOARD' }, { random: () => 0.4 }).state;
    expect(s.board.hexStats).toEqual({});
  });
});

describe('Partida sin conexión solo con bots en motor local', () => {
  it('permite crear sala local, iniciar con bots y jugar turnos sin servidor ni sockets', () => {
    let state = createConfiguredGameState('OFFL01', host);
    const startRes = applyGameAction(state, 'P1', {
      type: 'START_WITH_BOTS',
      difficulty: 'MEDIUM',
    });
    expect(startRes.error).toBeUndefined();
    state = startRes.state;
    expect(state.players.length).toBe(4);
    expect(state.players.filter((p) => p.isBot).length).toBe(3);

    // Simular turnos hasta alcanzar al menos una tirada de dados en fase principal
    let reachedDiceRoll = false;
    for (let step = 0; step < 60; step++) {
      if (state.lastEvent?.dice && state.phase !== 'ORDER_ROLL') {
        reachedDiceRoll = true;
        break;
      }
      const activeId = state.turn.activePlayerId;
      const activePlayer = state.players.find((p) => p.id === activeId);
      if (!activePlayer) break;

      if (activePlayer.isBot) {
        state = executeBotStepIfNeeded(state);
      } else if (state.phase === 'SETUP_SETTLEMENT_1' || state.phase === 'SETUP_SETTLEMENT_2') {
        const validIds = getValidSettlementVertices(state, 'P1');
        state = applyGameAction(state, 'P1', { type: 'PLACE_SETTLEMENT', vertexId: validIds[0] }).state;
      } else if (state.phase === 'SETUP_ROAD_1' || state.phase === 'SETUP_ROAD_2') {
        const validIds = getValidRoadEdges(state, 'P1');
        state = applyGameAction(state, 'P1', { type: 'PLACE_ROAD', edgeId: validIds[0] }).state;
      } else if (state.phase === 'WAITING_FOR_DICE') {
        state = applyGameAction(state, 'P1', { type: 'ROLL_DICE' }, { random: () => 0.5, dice: [3, 5] }).state;
        reachedDiceRoll = true;
        break;
      } else {
        break;
      }
    }

    expect(reachedDiceRoll).toBe(true);
    expect(state.lastEvent?.dice).toBeDefined();
  });
});
