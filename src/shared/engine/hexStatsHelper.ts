import type { BoardState, TradeCardType } from '../types';

/**
 * Increments the number of times a playable hex's number token was rolled.
 */
export function recordHexRoll(board: BoardState, hexId: string): void {
  if (!board.hexes[hexId]) return;
  const map = (board.hexStats ||= {});
  const entry = (map[hexId] ||= { timesRolled: 0, resourcesYielded: 0, byResource: {} });
  entry.timesRolled += 1;
}

/**
 * Records cards or tokens produced by a specific hex on the board.
 */
export function recordHexYield(
  board: BoardState,
  hexId: string,
  amount: number,
  resource?: TradeCardType
): void {
  if (amount <= 0 || !board.hexes[hexId]) return;
  const map = (board.hexStats ||= {});
  const entry = (map[hexId] ||= { timesRolled: 0, resourcesYielded: 0, byResource: {} });
  entry.resourcesYielded += amount;
  if (resource) {
    entry.byResource = entry.byResource || {};
    entry.byResource[resource] = (entry.byResource[resource] || 0) + amount;
  }
}
