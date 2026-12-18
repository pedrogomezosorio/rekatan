import {
  BoardMode,
  BoardState,
  CubicCoord,
  Edge,
  Hex,
  PortInfo,
  PortType,
  SeafarersBoardSize,
  SeafarersScenario,
  TerrainType,
  Vertex,
} from '../types';
import { RawPortSpec, RawVertexSpec } from './seafarersBoardsData';
import { getSeafarersScenarioData, prepareScenarioHexes, replaceDeserts, shuffled } from './seafarersSetup';
import {
  EXPANSION_NUMBERS_28,
  EXPANSION_PORTS_11,
  EXPANSION_TERRAINS_30,
  MEGA_NUMBERS_34,
  MEGA_TERRAINS_37,
  STANDARD_NUMBERS_18,
  STANDARD_PORTS_9,
  STANDARD_TERRAINS_19,
} from '../constants';

export const DEFAULT_HEX_SIZE = 62;

export const isRealLand = (t: TerrainType) => t !== 'SEA' && t !== 'FOG';

// 6 axial/cubic neighbor directions for pointy-top hexes
export const CUBIC_DIRECTIONS: CubicCoord[] = [
  { q: 1, r: 0, s: -1 },   // East
  { q: 1, r: -1, s: 0 },   // North-East
  { q: 0, r: -1, s: 1 },   // North-West
  { q: -1, r: 0, s: 1 },   // West
  { q: -1, r: 1, s: 0 },   // South-West
  { q: 0, r: 1, s: -1 },   // South-East
];

export function coordToId(q: number, r: number, s: number): string {
  // Normalize -0 to 0
  const nq = q === 0 ? 0 : q;
  const nr = r === 0 ? 0 : r;
  const ns = s === 0 ? 0 : s;
  return `${nq},${nr},${ns}`;
}

export function idToCoord(id: string): CubicCoord {
  const [q, r, s] = id.split(',').map(Number);
  return { q, r, s };
}

export function getHexNeighbors(coord: CubicCoord): CubicCoord[] {
  return CUBIC_DIRECTIONS.map((d) => ({
    q: coord.q + d.q,
    r: coord.r + d.r,
    s: coord.s + d.s,
  }));
}

/**
 * Converts cubic/axial (q, r) to 2D pixel center for pointy-top hexagon.
 */
export function hexToPixel(
  q: number,
  r: number,
  size: number = DEFAULT_HEX_SIZE
): { x: number; y: number } {
  const x = size * Math.sqrt(3) * (q + r / 2);
  const y = size * (3 / 2) * r;
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
  };
}

/**
 * Returns the 6 corner points of a pointy-top hexagon centered at (cx, cy).
 */
export function getHexCornerPoints(
  cx: number,
  cy: number,
  size: number = DEFAULT_HEX_SIZE
): Array<{ x: number; y: number }> {
  const corners: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angleRad = ((60 * i - 30) * Math.PI) / 180;
    corners.push({
      x: Math.round((cx + size * Math.cos(angleRad)) * 100) / 100,
      y: Math.round((cy + size * Math.sin(angleRad)) * 100) / 100,
    });
  }
  return corners;
}

/**
 * Returns the land hex coordinates for the requested board layout:
 * - STANDARD_3_4 / CUSTOM: 3-4-5-4-3 (19 land hexes)
 * - EXPANSION_5_6: 3-4-5-6-5-4-3 (30 land hexes)
 * - MEGA_RADIUS_3: 4-5-6-7-6-5-4 (37 land hexes)
 */
export function getLandCoordsForMode(mode: BoardMode): CubicCoord[] {
  if (mode === 'EXPANSION_5_6') {
    // 3-4-5-6-5-4-3 layout (30 hexes)
    const rowRanges: Array<{ r: number; qMin: number; qMax: number }> = [
      { r: -3, qMin: 1, qMax: 3 },  // 3
      { r: -2, qMin: 0, qMax: 3 },  // 4
      { r: -1, qMin: -1, qMax: 3 }, // 5
      { r: 0, qMin: -2, qMax: 3 },  // 6
      { r: 1, qMin: -2, qMax: 2 },  // 5
      { r: 2, qMin: -2, qMax: 1 },  // 4
      { r: 3, qMin: -2, qMax: 0 },  // 3
    ];
    const coords: CubicCoord[] = [];
    for (const row of rowRanges) {
      for (let q = row.qMin; q <= row.qMax; q++) {
        coords.push({ q, r: row.r, s: -q - row.r });
      }
    }
    return coords;
  }

  const radius = mode === 'MEGA_RADIUS_3' ? 3 : 2;
  const coords: CubicCoord[] = [];
  for (let r = -radius; r <= radius; r++) {
    for (let q = -radius; q <= radius; q++) {
      const s = -q - r;
      if (Math.abs(s) <= radius) {
        coords.push({ q, r, s });
      }
    }
  }
  return coords;
}

/**
 * Computes the outer ring of SEA hexes surrounding a set of land coordinates.
 */
export function getSurroundingSeaCoords(landCoords: CubicCoord[]): CubicCoord[] {
  const landSet = new Set(landCoords.map((c) => coordToId(c.q, c.r, c.s)));
  const seaMap = new Map<string, CubicCoord>();

  for (const land of landCoords) {
    for (const n of getHexNeighbors(land)) {
      const id = coordToId(n.q, n.r, n.s);
      if (!landSet.has(id) && !seaMap.has(id)) {
        seaMap.set(id, n);
      }
    }
  }
  return Array.from(seaMap.values());
}

/**
 * Rebuilds topological vertices, edges, and port connections from a dictionary of Hexes.
 * Preserves existing buildings on vertices/edges if passed.
 */
export function buildTopologyFromHexes(
  hexes: Record<string, Hex>,
  hexSize: number = DEFAULT_HEX_SIZE,
  existingVertices?: Record<string, Vertex>,
  existingEdges?: Record<string, Edge>,
  existingPorts?: PortInfo[],
  isSeafarers: boolean = false
): {
  vertices: Record<string, Vertex>;
  edges: Record<string, Edge>;
  coastalEdgeIdsOrdered: string[];
  ports: PortInfo[];
} {
  const vertices: Record<string, Vertex> = {};
  const edges: Record<string, Edge> = {};

  const findExistingVertexNear = (x: number, y: number): Vertex | undefined => {
    for (const v of Object.values(vertices)) {
      if (Math.hypot(v.x - x, v.y - y) < 2.5) {
        return v;
      }
    }
    return undefined;
  };

  const getOrCreateVertex = (x: number, y: number): Vertex => {
    const existing = findExistingVertexNear(x, y);
    if (existing) {
      return existing;
    }

    const vId = `V_${Math.round(x)}_${Math.round(y)}`;
    const prev = existingVertices?.[vId];
    vertices[vId] = {
      id: vId,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      hexIds: [],
      adjacentVertexIds: [],
      adjacentEdgeIds: [],
      building: prev ? prev.building : null,
      playerId: prev ? prev.playerId : null,
      port: prev ? prev.port : null,
      isLand: false,
      isCoastal: false,
      catanChits: prev ? prev.catanChits : undefined,
    };
    return vertices[vId];
  };

  const isRealLand = (t: TerrainType) => t !== 'SEA' && t !== 'FOG';

  // In Base Game: only non-SEA hexes generate playable topology
  // In Seafarers: both land and navigable sea hexes generate topological vertices and edges
  const isSeafarersMode = isSeafarers || Object.values(hexes).some((h) => h.terrain === 'GOLD' || h.terrain === 'FOG');
  const playableHexes = isSeafarersMode
    ? Object.values(hexes)
    : Object.values(hexes).filter((h) => h.terrain !== 'SEA');
  const allHexes = Object.values(hexes);

  // Track which hexes touch each vertex/edge
  for (const hex of playableHexes) {
    const corners = getHexCornerPoints(hex.center.x, hex.center.y, hexSize);
    const cornerVertices = corners.map((pt) => getOrCreateVertex(pt.x, pt.y));

    for (const v of cornerVertices) {
      if (isRealLand(hex.terrain)) {
        v.isLand = true;
      }
      if (!v.hexIds.includes(hex.id)) {
        v.hexIds.push(hex.id);
      }
    }

    for (let i = 0; i < 6; i++) {
      const v1 = cornerVertices[i];
      const v2 = cornerVertices[(i + 1) % 6];
      const [idA, idB] = v1.id < v2.id ? [v1.id, v2.id] : [v2.id, v1.id];
      const edgeId = `E_${idA}__${idB}`;

      if (!edges[edgeId]) {
        const prevEdge = existingEdges?.[edgeId];
        edges[edgeId] = {
          id: edgeId,
          vertexIds: [idA, idB],
          hexIds: [hex.id],
          x1: vertices[idA].x,
          y1: vertices[idA].y,
          x2: vertices[idB].x,
          y2: vertices[idB].y,
          building: prevEdge ? prevEdge.building : null,
          playerId: prevEdge ? prevEdge.playerId : null,
          isLand: isRealLand(hex.terrain),
          isCoastal: false,
          isWarship: prevEdge ? prevEdge.isWarship : undefined,
        };
      } else {
        if (!edges[edgeId].hexIds.includes(hex.id)) {
          edges[edgeId].hexIds.push(hex.id);
        }
        if (isRealLand(hex.terrain)) {
          edges[edgeId].isLand = true;
        }
      }

      if (!v1.adjacentVertexIds.includes(v2.id)) v1.adjacentVertexIds.push(v2.id);
      if (!v2.adjacentVertexIds.includes(v1.id)) v2.adjacentVertexIds.push(v1.id);
      if (!v1.adjacentEdgeIds.includes(edgeId)) v1.adjacentEdgeIds.push(edgeId);
      if (!v2.adjacentEdgeIds.includes(edgeId)) v2.adjacentEdgeIds.push(edgeId);
    }
  }

  // Second pass: associate SEA hexes with existing land vertices & edges so we know coastal status
  const seaHexes = allHexes.filter((h) => h.terrain === 'SEA');
  for (const seaHex of seaHexes) {
    const corners = getHexCornerPoints(seaHex.center.x, seaHex.center.y, hexSize);
    for (const pt of corners) {
      const v = findExistingVertexNear(pt.x, pt.y);
      if (v) {
        if (!v.hexIds.includes(seaHex.id)) {
          v.hexIds.push(seaHex.id);
        }
      }
    }
  }

  // Mark coastal edges and vertices (FOG is NEVER treated as land for coastal/port purposes!)
  const coastalEdges: Edge[] = [];
  for (const edge of Object.values(edges)) {
    const landCount = edge.hexIds.filter(
      (hId) => hexes[hId] && isRealLand(hexes[hId].terrain)
    ).length;
    const touchesSea = edge.hexIds.some(
      (hId) => hexes[hId] && hexes[hId].terrain === 'SEA'
    );
    const touchesFog = edge.hexIds.some(
      (hId) => hexes[hId] && hexes[hId].terrain === 'FOG'
    );
    const touchesOuterEdge = edge.hexIds.length === 1;
    const isCoastal = isSeafarersMode
      ? landCount >= 1 && (touchesSea || touchesFog || touchesOuterEdge)
      : landCount === 1;

    edge.isLand = landCount >= 1;
    edge.isCoastal = isCoastal;
    if (edge.isCoastal && (touchesSea || touchesOuterEdge || !isSeafarersMode)) {
      coastalEdges.push(edge);
      const [vA, vB] = edge.vertexIds;
      if (vertices[vA]) {
        vertices[vA].isCoastal = true;
        vertices[vA].isLand = true;
      }
      if (vertices[vB]) {
        vertices[vB].isCoastal = true;
        vertices[vB].isLand = true;
      }
    }
  }

  for (const vertex of Object.values(vertices)) {
    vertex.isLand = vertex.hexIds.some((hId) => hexes[hId] && isRealLand(hexes[hId].terrain));
    vertex.isCoastal = isSeafarersMode
      ? vertex.isLand &&
        (vertex.hexIds.some((hId) => hexes[hId] && (hexes[hId].terrain === 'SEA' || hexes[hId].terrain === 'FOG')) ||
          vertex.hexIds.length < 3)
      : vertex.isCoastal;
  }

  // Order coastal edges clockwise around the board center (0, 0) for uniform port placement
  coastalEdges.sort((a, b) => {
    const midAx = (a.x1 + a.x2) / 2;
    const midAy = (a.y1 + a.y2) / 2;
    const midBx = (b.x1 + b.x2) / 2;
    const midBy = (b.y1 + b.y2) / 2;
    return Math.atan2(midAy, midAx) - Math.atan2(midBy, midBx);
  });

  const coastalEdgeIdsOrdered = coastalEdges.map((e) => e.id);

  // Re-attach existing ports if provided
  const validPorts: PortInfo[] = [];
  if (existingPorts) {
    for (const p of existingPorts) {
      const edge = edges[p.edgeId];
      if (edge && edge.isCoastal) {
        const dockCenter = computeDockCenter(edge, hexes, hexSize);
        const portObj: PortInfo = {
          ...p,
          vertexIds: edge.vertexIds,
          dockCenter,
        };
        validPorts.push(portObj);
        for (const vId of edge.vertexIds) {
          if (vertices[vId]) {
            vertices[vId].port = { type: p.type, ratio: p.ratio };
          }
        }
      }
    }
  }

  return {
    vertices,
    edges,
    coastalEdgeIdsOrdered,
    ports: validPorts,
  };
}

/**
 * Computes the visual dock center in the sea for a given coastal edge.
 */
export function computeDockCenter(
  edge: Edge,
  hexes: Record<string, Hex>,
  hexSize: number = DEFAULT_HEX_SIZE
): { x: number; y: number } {
  const midX = (edge.x1 + edge.x2) / 2;
  const midY = (edge.y1 + edge.y2) / 2;

  const landHexId = edge.hexIds.find(
    (id) => hexes[id] && hexes[id].terrain !== 'SEA' && hexes[id].terrain !== 'FOG'
  );
  const landHex = landHexId ? hexes[landHexId] : null;

  if (landHex) {
    const dx = midX - landHex.center.x;
    const dy = midY - landHex.center.y;
    const len = Math.hypot(dx, dy) || 1;
    return {
      x: Math.round((midX + (dx / len) * (hexSize * 0.52)) * 10) / 10,
      y: Math.round((midY + (dy / len) * (hexSize * 0.52)) * 10) / 10,
    };
  }

  return { x: midX, y: midY };
}

/**
 * Checks if any two adjacent land hexes both have red numbers (6 or 8).
 */
export function hasAdjacentRedNumbers(hexes: Record<string, Hex>): boolean {
  const redHexes = Object.values(hexes).filter(
    (h) => h.terrain !== 'SEA' && (h.numberToken === 6 || h.numberToken === 8)
  );
  for (const hex of redHexes) {
    for (const n of getHexNeighbors(hex)) {
      const nId = coordToId(n.q, n.r, n.s);
      const neighbor = hexes[nId];
      if (
        neighbor &&
        neighbor.terrain !== 'SEA' &&
        (neighbor.numberToken === 6 || neighbor.numberToken === 8)
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns pairs of hexIds that violate the red number (6/8) adjacency rule.
 */
export function getRedNumberConflictHexIds(hexes: Record<string, Hex>): string[] {
  const conflicts = new Set<string>();
  const redHexes = Object.values(hexes).filter(
    (h) => h.terrain !== 'SEA' && (h.numberToken === 6 || h.numberToken === 8)
  );
  for (const hex of redHexes) {
    for (const n of getHexNeighbors(hex)) {
      const nId = coordToId(n.q, n.r, n.s);
      const neighbor = hexes[nId];
      if (
        neighbor &&
        neighbor.terrain !== 'SEA' &&
        (neighbor.numberToken === 6 || neighbor.numberToken === 8)
      ) {
        conflicts.add(hex.id);
        conflicts.add(neighbor.id);
      }
    }
  }
  return Array.from(conflicts);
}

function shuffle<T>(arr: T[], random: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Builds the playable frame from the PDF transcription; the outer sea is visual only. */
export function generateSeafarersBoard(
  scenario: SeafarersScenario = 'HEADING_FOR_NEW_SHORES',
  preventAdjacentRedNumbers: boolean = true,
  hexSize: number = DEFAULT_HEX_SIZE,
  playerCount: number = 4,
  randomizeVariableSetup: boolean = false,
  boardSizeOverride?: SeafarersBoardSize,
  random: () => number = Math.random
): BoardState {
  const size = boardSizeOverride || (playerCount <= 3 ? '3P' : playerCount >= 5 ? '5_6P' : '4P');
  const data = getSeafarersScenarioData(scenario, size);
  const freeWorld = scenario === 'NEW_WORLD' || scenario === 'PROCEDURAL_ARCHIPELAGO';
  const specs = prepareScenarioHexes(data, randomizeVariableSetup || freeWorld, preventAdjacentRedNumbers, random);
  const idOf = (c: { q: number; r: number }) => coordToId(c.q, c.r, -c.q - c.r);
  const hexes: Record<string, Hex> = {};
  for (const spec of specs) {
    const id = idOf(spec);
    hexes[id] = {
      id, q: spec.q, r: spec.r, s: -spec.q - spec.r, terrain: spec.terrain,
      numberToken: spec.num, hasRobber: false, center: hexToPixel(spec.q, spec.r, hexSize),
    };
  }

  const decorativeSeaHexes: Hex[] = getSurroundingSeaCoords(Object.values(hexes)).map(coord => ({
    ...coord, id: idOf(coord), terrain: 'SEA', numberToken: null, hasRobber: false,
    center: hexToPixel(coord.q, coord.r, hexSize),
  }));
  const { vertices, edges, coastalEdgeIdsOrdered } = buildTopologyFromHexes(hexes, hexSize, undefined, undefined, undefined, true);
  const vertexAt = (spec: RawVertexSpec): Vertex => {
    const hex = hexes[idOf(spec.hexCoord)];
    const corner = getHexCornerPoints(hex.center.x, hex.center.y, hexSize)[spec.corner];
    const vertex = Object.values(vertices).find(v => Math.hypot(v.x - corner.x, v.y - corner.y) < 1);
    if (!vertex) throw new Error(`Marcador sin intersección en ${scenario}/${size}.`);
    return vertex;
  };
  const portEdge = (spec: RawPortSpec): Edge => {
    const landId = coordToId(spec.landQ, spec.landR, -spec.landQ - spec.landR);
    const land = hexes[landId];
    const seaId = coordToId(spec.seaQ, spec.seaR, -spec.seaQ - spec.seaR);
    const sea = hexes[seaId];
    const distance = Math.max(Math.abs(spec.landQ - spec.seaQ), Math.abs(spec.landR - spec.seaR), Math.abs(spec.landQ + spec.landR - spec.seaQ - spec.seaR));
    if (!land || !isRealLand(land.terrain) || (sea && sea.terrain !== 'SEA') || distance !== 1) {
      throw new Error(`Puerto fuera de su costa oficial: ${scenario}/${size} (${landId} → ${seaId}).`);
    }
    const seaCenter = hexToPixel(spec.seaQ, spec.seaR, hexSize);
    const mid = { x: (land.center.x + seaCenter.x) / 2, y: (land.center.y + seaCenter.y) / 2 };
    const edge = Object.values(edges).find(e => e.hexIds.includes(landId) && e.isCoastal &&
      Math.hypot((e.x1 + e.x2) / 2 - mid.x, (e.y1 + e.y2) / 2 - mid.y) < 1);
    if (!edge) throw new Error(`Arista de puerto ausente en ${scenario}/${size}.`);
    return edge;
  };
  const ports: PortInfo[] = [];
  const usedPortVertices = new Set<string>();
  const attachPort = (edge: Edge, type: PortType, seaHexId?: string) => {
    if (edge.vertexIds.some(id => usedPortVertices.has(id))) throw new Error(`Puertos superpuestos en ${scenario}/${size}.`);
    const ratio: 2 | 3 = type === 'GENERIC' ? 3 : 2;
    ports.push({ id: `PORT_${ports.length}_${edge.id}`, type, ratio, edgeId: edge.id,
      vertexIds: edge.vertexIds, seaHexId, dockCenter: computeDockCenter(edge, hexes, hexSize) });
    for (const id of edge.vertexIds) {
      vertices[id].port = { type, ratio };
      usedPortVertices.add(id);
    }
  };
  if (freeWorld) {
    const types: PortType[] = ['WOOD', 'BRICK', 'SHEEP', 'WHEAT', 'ORE', ...Array<PortType>(5).fill('GENERIC'), ...(size === '5_6P' ? ['SHEEP' as const] : [])];
    const candidates = shuffled(coastalEdgeIdsOrdered.filter(id => !edges[id].hexIds.some(h => hexes[h]?.terrain === 'FOG')), random);
    for (const type of shuffled(types, random)) {
      const edgeId = candidates.find(id => edges[id].vertexIds.every(v => !usedPortVertices.has(v)));
      if (!edgeId) throw new Error('No hay suficiente costa para los puertos de Un nuevo mundo.');
      attachPort(edges[edgeId], type);
    }
  } else {
    const types = randomizeVariableSetup && data.variableSetup.shufflePorts
      ? shuffled(data.ports.map(p => p.type), random) : data.ports.map(p => p.type);
    data.ports.forEach((spec, i) => attachPort(portEdge(spec), types[i], coordToId(spec.seaQ, spec.seaR, -spec.seaQ - spec.seaR)));
  }

  let robberHexId = '';
  if (scenario !== 'THE_PIRATE_ISLANDS') {
    if (data.robberCoord) {
      robberHexId = idOf(data.robberCoord);
      const original = data.hexes.find(h => idOf(h) === robberHexId);
      if (randomizeVariableSetup && original?.num !== null && original?.num !== undefined) {
        const group = data.variableSetup.groups.find(g => g.coords.some(c => idOf(c) === robberHexId));
        const positions = group && new Set(group.coords.map(idOf));
        const moved = specs.find(h => h.num === original.num && (!positions || positions.has(idOf(h))));
        if (moved) robberHexId = idOf(moved);
      }
    } else {
      robberHexId = Object.values(hexes).find(h => h.numberToken === 12)?.id || '';
    }
    if (hexes[robberHexId] && isRealLand(hexes[robberHexId].terrain)) hexes[robberHexId].hasRobber = true;
    else throw new Error(`Posición del ladrón inválida en ${scenario}/${size}.`);
  }
  const pirateHexId = scenario === 'WONDERS_OF_CATAN' ? undefined : data.pirateCoord ? idOf(data.pirateCoord) : Object.values(hexes).find(h => h.terrain === 'SEA')?.id;

  // Separate the northern territory from the mother island even with productive
  // replacements for the desert belt. Other islands follow their current coasts.
  const belt = new Set(scenario === 'THROUGH_THE_DESERT' ? data.hexes.filter(h => h.terrain === 'DESERT').map(idOf) : []);
  const remaining = new Set(Object.values(hexes).filter(h => isRealLand(h.terrain) && !belt.has(h.id)).map(h => h.id));
  const foreignTerritoryMap: Record<string, string> = {};
  let component = 0;
  while (remaining.size) {
    const start = remaining.values().next().value!;
    const queue = [start];
    remaining.delete(start);
    const territory = `ISLAND_${++component}`;
    while (queue.length) {
      const id = queue.pop()!;
      foreignTerritoryMap[id] = territory;
      for (const coord of getHexNeighbors(hexes[id])) {
        const neighbor = idOf(coord);
        if (remaining.delete(neighbor)) queue.push(neighbor);
      }
    }
  }

  let nativeVillages: BoardState['nativeVillages'];
  if (data.nativeVillages) {
    nativeVillages = {};
    for (const spec of data.nativeVillages) {
      for (const [corner, numberToken] of [[5, spec.topNum], [2, spec.bottomNum]]) {
        const id = `VILLAGE_${Object.keys(nativeVillages).length}`;
        nativeVillages[id] = { id, hexId: idOf(spec.hexCoord), vertexId: vertexAt({ hexCoord: spec.hexCoord, corner }).id, numberToken, clothRemaining: 5 };
      }
    }
  }
  let forgottenGifts: BoardState['forgottenGifts'];
  if (data.forgottenGifts) {
    forgottenGifts = {};
    for (const spec of data.forgottenGifts) {
      const id = `GIFT_${Object.keys(forgottenGifts).length}`;
      const edge = spec.portEdge ? portEdge(spec.portEdge) : undefined;
      forgottenGifts[id] = { id, vertexId: vertexAt(spec).id, type: spec.type, portType: spec.portType,
        edgeId: edge?.id, dockCenter: edge ? computeDockCenter(edge, hexes, hexSize) : undefined, claimed: false };
    }
  }
  let pirateFortresses: BoardState['pirateFortresses'];
  if (data.pirateFortresses) {
    pirateFortresses = {};
    for (const spec of data.pirateFortresses) {
      if (size === '3P' && spec.color === 'WHITE') continue;
      const id = `FORTRESS_${spec.color}`;
      pirateFortresses[id] = { id, hexId: idOf(spec.hexCoord), vertexId: vertexAt(spec).id, targetPlayerColor: spec.color, chitsRemaining: 3 };
    }
  }
  let fogDeck: BoardState['fogDeck'];
  if (data.fogDeck) {
    const adapted = replaceDeserts(data.fogDeck.map((h, i) => ({ ...h, q: i, r: 0 })));
    // Section 4 changes known islands only. Shuffle discovery piles at game start.
    fogDeck = adapted.map(h => ({ terrain: h.terrain, numberToken: h.num }));
  }
  const wonderMarkers = data.wonderMarkers ? {
    greatBridgeVertexIds: data.wonderMarkers.greatBridge.map(s => vertexAt(s).id),
    greatNorthBridgeVertexIds: data.wonderMarkers.greatBridgeNorth?.map(s => vertexAt(s).id),
    greatWallVertexIds: data.wonderMarkers.greatWall.map(s => vertexAt(s).id),
    forbiddenSetupVertexIds: [...new Set(data.wonderMarkers.forbiddenSetup.map(s => vertexAt(s).id))],
  } : undefined;
  const pirateFleetRouteHexIds = data.pirateFleetRoute?.map(idOf);
  return {
    mode: size === '5_6P' ? 'EXPANSION_5_6' : 'STANDARD_3_4', hexSize, hexes, hexStats: {}, decorativeSeaHexes,
    seafarersScenario: scenario, seafarersBoardSize: size,
    seafarersSetup: randomizeVariableSetup || freeWorld ? 'VARIABLE' : 'INITIAL',
    vertices, edges, ports, robberHexId, pirateHexId,
    safePirateHexId: data.safePirateCoord ? idOf(data.safePirateCoord) : undefined,
    clothCommonReserve: scenario === 'CLOTH_FOR_CATAN' ? 10 : undefined,
    fogDeck, revealedHexIds: [], nativeVillages, forgottenGifts, pirateFortresses,
    pirateFleetRouteHexIds, pirateFleetHexId: pirateFleetRouteHexIds?.[0], wonderMarkers, wondersState: {},
    mainIslandHexIds: specs.filter(h => h.isMainIsland && isRealLand(h.terrain)).map(idOf),
    uninhabitableHexIds: specs.filter(h => h.isUninhabitable && isRealLand(h.terrain)).map(idOf),
    foreignTerritoryMap,
  };
}


export function generateBoard(
  mode: BoardMode = 'STANDARD_3_4',
  preventAdjacentRedNumbers: boolean = true,
  hexSize: number = DEFAULT_HEX_SIZE,
  desertInCenter: boolean = true,
  seafarersScenario?: SeafarersScenario,
  playerCount: number = 4,
  randomizeVariableSetup: boolean = false,
  boardSizeOverride?: SeafarersBoardSize,
  random: () => number = Math.random
): BoardState {
  if (seafarersScenario) {
    return generateSeafarersBoard(
      seafarersScenario,
      preventAdjacentRedNumbers,
      hexSize,
      playerCount,
      randomizeVariableSetup,
      boardSizeOverride,
      random
    );
  }

  const landCoords = getLandCoordsForMode(mode);
  const seaCoords = getSurroundingSeaCoords(landCoords);

  let terrainPool: TerrainType[];
  let numberPool: number[];
  let portPool: PortType[];

  if (mode === 'EXPANSION_5_6') {
    terrainPool = [...EXPANSION_TERRAINS_30];
    numberPool = [...EXPANSION_NUMBERS_28];
    portPool = [...EXPANSION_PORTS_11];
  } else if (mode === 'MEGA_RADIUS_3') {
    terrainPool = [...MEGA_TERRAINS_37];
    numberPool = [...MEGA_NUMBERS_34];
    portPool = [...EXPANSION_PORTS_11];
  } else {
    terrainPool = [...STANDARD_TERRAINS_19];
    numberPool = [...STANDARD_NUMBERS_18];
    portPool = [...STANDARD_PORTS_9];
  }

  const centerCoordId = '0,0,0';
  const hasCenterCoord = landCoords.some((c) => coordToId(c.q, c.r, c.s) === centerCoordId);

  let hexes: Record<string, Hex> = {};
  let robberHexId = '';

  // Try assigning terrains & numbers up to 250 times if preventAdjacentRedNumbers is enabled
  let attempts = 0;
  const maxAttempts = preventAdjacentRedNumbers ? 250 : 1;

  while (attempts < maxAttempts) {
    attempts++;
    hexes = {};
    robberHexId = '';

    const remainingTerrainPool = [...terrainPool];
    if (desertInCenter && hasCenterCoord) {
      const desertIdx = remainingTerrainPool.indexOf('DESERT');
      if (desertIdx !== -1) {
        remainingTerrainPool.splice(desertIdx, 1);
      }
    }

    const shuffledTerrains = shuffle(remainingTerrainPool, random);

    // If random desert mode is selected, ensure the desert does not accidentally land in the center
    // so the visual change from "Desierto en el Centro" is immediately distinct and noticeable!
    if (!desertInCenter && hasCenterCoord) {
      const centerIndexInCoords = landCoords.findIndex((c) => coordToId(c.q, c.r, c.s) === centerCoordId);
      if (centerIndexInCoords !== -1 && shuffledTerrains[centerIndexInCoords] === 'DESERT') {
        const nonDesertIdx = shuffledTerrains.findIndex((t, idx) => idx !== centerIndexInCoords && t !== 'DESERT');
        if (nonDesertIdx !== -1) {
          [shuffledTerrains[centerIndexInCoords], shuffledTerrains[nonDesertIdx]] = [
            shuffledTerrains[nonDesertIdx],
            shuffledTerrains[centerIndexInCoords],
          ];
        }
      }
    }

    const shuffledNumbers = shuffle(numberPool, random);
    let numIdx = 0;
    let terrainIdx = 0;

    landCoords.forEach((coord) => {
      const id = coordToId(coord.q, coord.r, coord.s);
      const isForcedCenterDesert = desertInCenter && hasCenterCoord && id === centerCoordId;
      const terrain: TerrainType = isForcedCenterDesert
        ? 'DESERT'
        : (shuffledTerrains[terrainIdx++] || 'DESERT');
      const isDesert = terrain === 'DESERT';
      const numberToken = isDesert ? null : (shuffledNumbers[numIdx++] ?? 5);
      const hasRobber =
        desertInCenter && hasCenterCoord
          ? id === centerCoordId
          : isDesert && !robberHexId;
      if (hasRobber) {
        robberHexId = id;
      }

      hexes[id] = {
        id,
        q: coord.q,
        r: coord.r,
        s: coord.s,
        terrain,
        numberToken,
        hasRobber,
        center: hexToPixel(coord.q, coord.r, hexSize),
      };
    });

    if (!preventAdjacentRedNumbers || !hasAdjacentRedNumbers(hexes)) {
      break;
    }
  }

  // Fallback if no desert had robber
  if (!robberHexId && landCoords.length > 0) {
    const firstId = coordToId(landCoords[0].q, landCoords[0].r, landCoords[0].s);
    robberHexId = firstId;
    hexes[firstId].hasRobber = true;
  }

  // Add outer SEA hexes
  for (const coord of seaCoords) {
    const id = coordToId(coord.q, coord.r, coord.s);
    hexes[id] = {
      id,
      q: coord.q,
      r: coord.r,
      s: coord.s,
      terrain: 'SEA',
      numberToken: null,
      hasRobber: false,
      center: hexToPixel(coord.q, coord.r, hexSize),
    };
  }

  // Build initial topology
  const { vertices, edges, coastalEdgeIdsOrdered } = buildTopologyFromHexes(hexes, hexSize);

  // Place ports evenly along the ordered coastal perimeter edges, ensuring no two ports share a vertex
  const shuffledPorts = shuffle(portPool, random);
  const ports: PortInfo[] = [];
  const totalCoastal = coastalEdgeIdsOrdered.length;
  const targetPortCount = shuffledPorts.length;
  const usedVertices = new Set<string>();

  if (totalCoastal > 0 && targetPortCount > 0) {
    const step = totalCoastal / targetPortCount;
    for (let i = 0; i < targetPortCount; i++) {
      const baseIdx = Math.floor(i * step) % totalCoastal;
      // Search baseIdx or nearby coastal edge whose vertices aren't already assigned to a port
      let chosenEdgeId: string | null = null;
      for (let offset = 0; offset < totalCoastal; offset++) {
        const candidateId = coastalEdgeIdsOrdered[(baseIdx + offset) % totalCoastal];
        const candidateEdge = edges[candidateId];
        if (
          candidateEdge &&
          !usedVertices.has(candidateEdge.vertexIds[0]) &&
          !usedVertices.has(candidateEdge.vertexIds[1])
        ) {
          chosenEdgeId = candidateId;
          break;
        }
      }

      if (chosenEdgeId) {
        const edge = edges[chosenEdgeId];
        const portType = shuffledPorts[i];
        const ratio: 2 | 3 = portType === 'GENERIC' ? 3 : 2;
        const dockCenter = computeDockCenter(edge, hexes, hexSize);

        ports.push({
          id: `PORT_${i}_${chosenEdgeId}`,
          type: portType,
          ratio,
          edgeId: chosenEdgeId,
          vertexIds: edge.vertexIds,
          dockCenter,
        });

        usedVertices.add(edge.vertexIds[0]);
        usedVertices.add(edge.vertexIds[1]);
        vertices[edge.vertexIds[0]].port = { type: portType, ratio };
        vertices[edge.vertexIds[1]].port = { type: portType, ratio };
      }
    }
  }

  return {
    mode,
    hexSize,
    hexes,
    hexStats: {},
    vertices,
    edges,
    ports,
    robberHexId,
  };
}

/**
 * Reorganizes the board in-place so that the desert-in-center rule is fulfilled immediately:
 * - If desertInCenter is true, swaps the existing desert into (0,0,0) and places the Robber at (0,0,0).
 * - If desertInCenter is false, and (0,0,0) is desert, swaps it with a non-center land hex so the center produces resources.
 */
export function enforceDesertInCenterRule(board: BoardState, desertInCenter: boolean): BoardState {
  const centerHex = board.hexes['0,0,0'];
  if (!centerHex || centerHex.terrain === 'SEA') return board;

  const newHexes: Record<string, Hex> = { ...board.hexes };

  if (desertInCenter) {
    if (centerHex.terrain !== 'DESERT') {
      const currentDesertHex = Object.values(newHexes).find(
        (h) => h.id !== '0,0,0' && h.terrain === 'DESERT'
      );
      if (currentDesertHex) {
        const oldCenterTerrain = centerHex.terrain;
        const oldCenterToken = centerHex.numberToken;

        newHexes['0,0,0'] = {
          ...centerHex,
          terrain: 'DESERT',
          numberToken: null,
          hasRobber: true,
        };
        newHexes[currentDesertHex.id] = {
          ...currentDesertHex,
          terrain: oldCenterTerrain,
          numberToken: oldCenterToken,
          hasRobber: false,
        };
      } else {
        newHexes['0,0,0'] = {
          ...centerHex,
          terrain: 'DESERT',
          numberToken: null,
          hasRobber: true,
        };
      }
    }
    board.robberHexId = '0,0,0';
    for (const [id, h] of Object.entries(newHexes)) {
      if (id !== '0,0,0' && h.hasRobber) {
        newHexes[id] = { ...h, hasRobber: false };
      } else if (id === '0,0,0' && !h.hasRobber) {
        newHexes[id] = { ...h, hasRobber: true };
      }
    }
  } else {
    if (centerHex.terrain === 'DESERT') {
      const candidateHex = Object.values(newHexes).find(
        (h) => h.id !== '0,0,0' && h.terrain !== 'SEA' && h.terrain !== 'DESERT'
      );
      if (candidateHex) {
        const candidateTerrain = candidateHex.terrain;
        const candidateToken = candidateHex.numberToken;

        newHexes['0,0,0'] = {
          ...centerHex,
          terrain: candidateTerrain,
          numberToken: candidateToken,
          hasRobber: false,
        };
        newHexes[candidateHex.id] = {
          ...candidateHex,
          terrain: 'DESERT',
          numberToken: null,
          hasRobber: true,
        };
        board.robberHexId = candidateHex.id;
        for (const [id, h] of Object.entries(newHexes)) {
          if (id !== candidateHex.id && h.hasRobber) {
            newHexes[id] = { ...h, hasRobber: false };
          } else if (id === candidateHex.id && !h.hasRobber) {
            newHexes[id] = { ...h, hasRobber: true };
          }
        }
      }
    }
  }

  board.hexes = newHexes;
  return { ...board };
}


