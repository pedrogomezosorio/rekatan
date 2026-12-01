import React, { useEffect, useState } from 'react';
import {
  ALL_RESOURCES,
  PLAYER_COLORS,
  RESOURCE_META,
  createEmptyResources,
} from '../../shared/constants';
import {
  BARBARIANS_SCENARIOS,
  COMMODITY_DELIVERY_META,
  MB_CARD_ASSETS,
  MB_TILE_ASSETS,
  MB_TOKEN_ASSETS,
  WAGON_LEVELS,
  getBarbariansDevCardImage,
  getCatanEventCardImage,
  getCommodityTokenImage,
  getDestinationBadgeImage,
  getWagonCardImage,
  getWagonCostCardImage,
} from '../../shared/expansionsConfig';
import { BUILDING_COSTS } from '../../shared/constants';
import type {
  GameAction,
  GameState,
  ResourceType,
} from '../../shared/types';
import { ResourceIcon } from '../UI/ResourceIcon';
import type { ActiveBarbariansBoardMode } from './BarbariansDrawerMenu';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import {
  Award,
  Coins,
  Compass,
  Fish,
  Hammer,
  Route,
  Shield,
  Sparkles,
  Swords,
  Truck,
  X,
} from 'lucide-react';

interface BarbariansPanelProps {
  gameState: GameState;
  playerId: string;
  dispatchAction: (action: GameAction) => void;
  onStartBoardMode: (
    mode: ActiveBarbariansBoardMode,
    options?: { camelBidSheep?: number; camelBidWheat?: number }
  ) => void;
}

export const BarbariansPanel: React.FC<BarbariansPanelProps> = ({
  gameState: s,
  playerId,
  dispatchAction,
  onStartBoardMode,
}) => {
  const isMobile = useIsMobileViewport();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showEventRulesCard, setShowEventRulesCard] = useState(false);
  const [showFishCostsCard, setShowFishCostsCard] = useState(false);
  const [selectedFishResource, setSelectedFishResource] = useState<ResourceType>('ORE');
  const [selectedStealTargetId, setSelectedStealTargetId] = useState<string | null>(null);
  const [camelBidSheep, setCamelBidSheep] = useState(0);
  const [camelBidWheat, setCamelBidWheat] = useState(0);
  const [treasonFromHex, setTreasonFromHex] = useState<string>('');
  const [treasonToHex, setTreasonToHex] = useState<string>('');
  const [swapResource, setSwapResource] = useState<ResourceType>('WOOD');

  useEffect(() => {
    const openHandler = () => setIsModalOpen(true);
    window.addEventListener('open-barbarians-panel', openHandler);
    return () => window.removeEventListener('open-barbarians-panel', openHandler);
  }, []);

  const mb = s.barbarians;
  const me = s.players.find((p) => p.id === playerId);
  const pb = me?.barbarians;
  if (!mb || !me || !pb) return null;

  const scenarioSpec =
    BARBARIANS_SCENARIOS.find((sc) => sc.id === mb.scenario) || BARBARIANS_SCENARIOS[0];
  const isMyMainTurn =
    !s.turn.isPausedByHost && s.turn.activePlayerId === me.id && s.phase === 'MAIN_PHASE';
  const isMyBuildTurn =
    !s.turn.isPausedByHost &&
    s.turn.activePlayerId === me.id &&
    (s.phase === 'MAIN_PHASE' || s.phase === 'SPECIAL_BUILD_PHASE');

  const totalFish = pb.fishTokens.reduce((sum, t) => sum + t.fishCount, 0);

  const pickFishTokenIds = (neededFish: number): string[] => {
    const sorted = [...pb.fishTokens].sort((a, b) => a.fishCount - b.fishCount);
    const chosen: string[] = [];
    let acc = 0;
    for (const tok of sorted) {
      chosen.push(tok.id);
      acc += tok.fishCount;
      if (acc >= neededFish) break;
    }
    return chosen;
  };

  const mobileMbSummary =
    mb.scenario === 'FISHERMEN_OF_CATAN'
      ? `${totalFish} peces`
      : mb.scenario === 'RIVERS_OF_CATAN'
        ? `${pb.goldCoins} oro`
        : mb.scenario === 'THE_CARAVANS'
          ? `${mb.camelsRemaining} cam.`
          : mb.scenario === 'BARBARIAN_ATTACK'
            ? `${pb.prisonersCount} pris. · ${pb.goldCoins} oro`
            : `Nv.${pb.wagonLevel} · ${pb.goldCoins} oro`;

  return (
    <>
      {isMobile ? (
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="mobile-expansion-hud fixed z-30 h-8 px-2.5 rounded-lg border border-[#c89b3c]/70 bg-[#160f0a] text-amber-100 shadow-lg pointer-events-auto flex items-center gap-1.5 text-[10.5px] font-bold cursor-pointer"
          title="Abrir Mercaderes y Bárbaros"
        >
          <Swords className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
          <span>M&amp;B</span>
          <span className="font-mono text-amber-300 tabular-nums">{mobileMbSummary}</span>
        </button>
      ) : (
        /* Bottom-Left HUD Box (Exact same slot and visual style as CitiesKnightsPanel) */
        <div
          role="button"
          tabIndex={0}
          onClick={() => setIsModalOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsModalOpen(true);
            }
          }}
          className="cities-knights-hud absolute bottom-3 left-[215px] sm:left-[240px] z-30 w-[240px] sm:w-[265px] rounded-xl border border-[#c89b3c]/50 hover:border-[#d6aa4b] bg-[#160f0a] hover:bg-[#1e150e] p-2.5 shadow-xl text-stone-100 pointer-events-auto cursor-pointer transition-colors group opacity-100"
          title="Abrir menú de Mercaderes y Bárbaros"
        >
          <div className="flex justify-between items-center w-full text-xs font-bold text-amber-200 group-hover:text-amber-100 transition-colors">
            <span className="flex items-center gap-1.5 truncate">
              <Swords className="w-3.5 h-3.5 text-[#c89b3c] shrink-0" />
              <span className="truncate">Mercaderes y Bárbaros</span>
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#261c14] group-hover:bg-[#33261b] text-amber-200 font-mono text-[10px]">
              +
            </span>
          </div>

          <div className="ck-hud-details mt-1.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold text-amber-300/90 bg-[#120d09] px-2 py-1 rounded-lg border border-[#33261b]">
              <span className="truncate">{scenarioSpec.title}</span>
              <span className="text-amber-100 font-mono shrink-0 ml-1">{scenarioSpec.badge}</span>
            </div>

            {mb.scenario === 'FISHERMEN_OF_CATAN' && (
              <div className="flex items-center justify-between text-[10px] text-stone-200">
                <span className="flex items-center gap-1.5 font-semibold text-sky-300">
                  <img
                    src={MB_TOKEN_ASSETS.FISH}
                    alt="Pescado"
                    className="w-4 h-4 rounded-full object-cover shadow"
                    draggable={false}
                  />
                  <span>
                    {totalFish} pescados ({pb.fishTokens.length}/7)
                  </span>
                </span>
                {pb.hasOldBoot && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2a1212] border border-red-500/50 text-red-200 font-bold">
                    <img
                      src={MB_TOKEN_ASSETS.OLD_BOOT}
                      alt="Bota vieja"
                      className="w-3.5 h-3.5 rounded-full object-cover"
                      draggable={false}
                    />
                    <span>+1 PV</span>
                  </span>
                )}
              </div>
            )}

            {mb.scenario === 'RIVERS_OF_CATAN' && (
              <div className="flex items-center justify-between gap-1.5 text-[10px] text-stone-200">
                <span className="font-semibold text-amber-300 tabular-nums">
                  {pb.goldCoins} oros · {3 - pb.bridgesLeft}/3 puentes
                </span>
                {pb.isWealthiestSettler ? (
                  <img
                    src={MB_TOKEN_ASSETS.WEALTHIEST_SETTLER}
                    alt="Colono más rico (+1 PV)"
                    className="h-6 rounded border border-emerald-400/70 shadow shrink-0"
                    draggable={false}
                  />
                ) : pb.isPoorestSettler ? (
                  <img
                    src={MB_TOKEN_ASSETS.POOREST_SETTLER}
                    alt="Colono pobre (-2 PV)"
                    className="h-6 rounded border border-red-400/70 shadow shrink-0"
                    draggable={false}
                  />
                ) : null}
              </div>
            )}

            {mb.scenario === 'THE_CARAVANS' && (
              <div className="flex items-center justify-between text-[10px] text-stone-200">
                <span className="flex items-center gap-1.5 font-semibold text-amber-300">
                  <img
                    src={MB_TOKEN_ASSETS.CAMEL}
                    alt="Camello"
                    className="w-4 h-4 rounded-full object-cover shadow"
                    draggable={false}
                  />
                  <span>{mb.camelEdgeIds.length} camellos</span>
                </span>
                <span className="text-stone-400">Reserva: {mb.camelsRemaining}</span>
              </div>
            )}

            {mb.scenario === 'BARBARIAN_ATTACK' && (
              <div className="flex items-center justify-between text-[10px] text-stone-200">
                <span className="flex items-center gap-1 font-semibold text-amber-300">
                  <img
                    src={MB_TOKEN_ASSETS.BARBARIAN}
                    alt="Bárbaros"
                    className="w-4 h-4 rounded-full object-cover shadow"
                    draggable={false}
                  />
                  <span>
                    {pb.prisonersCount} pris. (+{Math.floor(pb.prisonersCount / 2)} PV) · {pb.goldCoins}
                  </span>
                  <img
                    src={pb.goldCoins >= 5 ? MB_TOKEN_ASSETS.GOLD_COIN_5 : MB_TOKEN_ASSETS.GOLD_COIN_1}
                    alt="Oro"
                    className="w-3.5 h-3.5 rounded-full object-cover"
                    draggable={false}
                  />
                </span>
                <span className="text-red-300 font-semibold">
                  {mb.conqueredHexIds.length} conq.
                </span>
              </div>
            )}

            {mb.scenario === 'TRADERS_AND_BARBARIANS' && (
              <div className="flex items-center justify-between gap-2 text-[10px] text-stone-200">
                <div className="flex items-center gap-1.5 min-w-0">
                  <img
                    src={getWagonCardImage(pb.wagonLevel, me.color)}
                    alt={`Carromato nivel ${pb.wagonLevel}`}
                    className="w-6 h-9 rounded object-cover border border-[#c89b3c]/60 shadow shrink-0"
                    draggable={false}
                  />
                  {pb.activeCommodityTile && (
                    <img
                      src={getCommodityTokenImage(pb.activeCommodityTile)}
                      alt={COMMODITY_DELIVERY_META[pb.activeCommodityTile].name}
                      className="w-5 h-5 rounded-full object-cover border border-white/50 shadow shrink-0"
                      draggable={false}
                    />
                  )}
                  <span className="font-semibold text-amber-300 truncate">
                    Nv.{pb.wagonLevel} ({pb.wagonMpRemaining} PM) · {pb.goldCoins}
                  </span>
                  <img
                    src={pb.goldCoins >= 5 ? MB_TOKEN_ASSETS.GOLD_COIN_5 : MB_TOKEN_ASSETS.GOLD_COIN_1}
                    alt="Oro"
                    className="w-3.5 h-3.5 rounded-full object-cover shrink-0"
                    draggable={false}
                  />
                </div>
                <span className="text-emerald-300 font-bold shrink-0 tabular-nums">
                  {pb.deliveredCommoditiesCount} entr.
                </span>
              </div>
            )}

            {(mb.variants.harborMaster || mb.variants.catanForTwo) && (
              <div className="flex items-center justify-between gap-1.5 text-[10px] pt-1 border-t border-[#33261b]">
                {mb.variants.harborMaster && (
                  <span className="inline-flex items-center gap-1 text-sky-200 font-semibold truncate">
                    <img
                      src={MB_CARD_ASSETS.HARBOR_MASTER}
                      alt="Capitán del puerto"
                      className="w-4 h-5 rounded object-cover border border-sky-400/60 shrink-0"
                      draggable={false}
                    />
                    <span className="truncate">
                      {mb.harborMasterPlayerId === me.id
                        ? 'Capitán (+2 PV)'
                        : `Puerto: ${pb.harborPoints} pts`}
                    </span>
                  </span>
                )}
                {mb.variants.catanForTwo && (
                  <span className="inline-flex items-center gap-1 text-amber-200 font-semibold shrink-0">
                    <img
                      src={MB_TOKEN_ASSETS.TRADE_TOKEN}
                      alt="Fichas de comercio"
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                      draggable={false}
                    />
                    <span>{pb.tradeTokens} fichas</span>
                  </span>
                )}
              </div>
            )}

            {mb.currentEventCard && (
              <div className="flex items-center gap-2 text-[10px] pt-1.5 border-t border-[#33261b] text-amber-200">
                <img
                  src={getCatanEventCardImage(mb.currentEventCard)}
                  alt={mb.currentEventCard.title}
                  className="w-7 h-10 rounded object-cover border border-[#c89b3c]/60 shrink-0 shadow"
                  draggable={false}
                />
                <div className="min-w-0">
                  <div className="truncate font-bold text-amber-100">
                    {mb.currentEventCard.numberToken} · {mb.currentEventCard.title}
                  </div>
                  <div className="text-[9px] text-stone-400 truncate">
                    Mazo eventos: {mb.eventDeck.length} cartas
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Mercaderes y Bárbaros Modal (Visually identical style to CitiesKnightsPanel Modal, ZERO select dropdowns) */}
      {isModalOpen && (
        <div
          onClick={() => setIsModalOpen(false)}
          className="cities-knights-dialog fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#c89b3c]/70 bg-[#160f0a] p-5 text-stone-100 shadow-2xl space-y-5 cursor-default opacity-100"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#33261b] pb-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-amber-200 flex items-center gap-2">
                  <Swords className="w-5 h-5 text-[#c89b3c]" />
                  <span>Mercaderes y Bárbaros · {scenarioSpec.title}</span>
                </h2>
                <p className="text-xs text-stone-400 mt-0.5">{scenarioSpec.specialVPRule}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg border border-[#3a2c20] bg-[#261c14] px-3 py-1.5 text-xs font-semibold text-stone-200 hover:bg-[#33261b] transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>

            {/* 1. Terremoto: Reparar carretera dañada si existe */}
            {pb.damagedRoadEdgeIds.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#2a1212] border border-red-500/60 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-red-200">
                    Carretera dañada por terremoto
                  </div>
                  <p className="text-[11px] text-red-100/90 mt-0.5">
                    Repara tu carretera dañada (1 madera y 1 arcilla) antes de construir nuevas carreteras.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    !isMyBuildTurn ||
                    (me.resources.WOOD || 0) < 1 ||
                    (me.resources.BRICK || 0) < 1
                  }
                  onClick={() =>
                    dispatchAction({
                      type: 'MB_REPAIR_ROAD',
                      edgeId: pb.damagedRoadEdgeIds[0],
                    })
                  }
                  className="px-3.5 py-2 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 font-bold text-xs cursor-pointer shrink-0 transition-colors"
                >
                  Reparar (1 madera, 1 arcilla)
                </button>
              </div>
            )}

            {/* 2. Escenario 1: LOS PESCADORES DE CATÁN */}
            {mb.scenario === 'FISHERMEN_OF_CATAN' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#1c140e] border border-[#3a2c20] space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                      <Fish className="w-4 h-4" />
                      <span>Tus fichas de pescado ({pb.fishTokens.length}/7 · {totalFish} peces)</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-stone-400">
                        Mazo: {mb.fishDeck.length} fichas
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowFishCostsCard((v) => !v)}
                        className="px-2.5 py-1 rounded-lg bg-[#142838] hover:bg-[#1b364c] border border-sky-400/45 text-[10.5px] font-semibold text-sky-200 transition-colors cursor-pointer"
                      >
                        {showFishCostsCard ? 'Ocultar tarjeta' : 'Tarjeta de costes'}
                      </button>
                    </div>
                  </div>

                  {showFishCostsCard && (
                    <div className="p-3 rounded-xl bg-[#140e0a] border border-sky-500/40 flex flex-wrap items-center justify-center gap-4">
                      <img
                        src={MB_CARD_ASSETS.FISH_COSTS_FRONT}
                        alt="Tarjeta oficial de costes de Pescadores de Catán"
                        className="w-40 sm:w-44 rounded-xl border border-sky-400/60 shadow-lg"
                        draggable={false}
                      />
                      <img
                        src={MB_CARD_ASSETS.FISH_COSTS_BACK}
                        alt="Pescadores de Catán"
                        className="w-40 sm:w-44 rounded-xl border border-sky-400/60 shadow-lg"
                        draggable={false}
                      />
                    </div>
                  )}

                  {pb.fishTokens.length === 0 ? (
                    <p className="text-xs text-stone-400">
                      Aún no tienes fichas de pescado. Construye en los caladeros costeros (4, 5, 6, 8, 9, 10) o junto al Lago central (2, 3, 11, 12).
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2.5">
                      {pb.fishTokens.map((tok) => (
                        <div
                          key={tok.id}
                          className="relative px-2.5 py-1.5 rounded-xl bg-[#142838] border border-sky-400/50 text-sky-100 font-bold text-xs flex items-center gap-2"
                        >
                          <img
                            src={MB_TOKEN_ASSETS.FISH}
                            alt={`Ficha de ${tok.fishCount} pescado(s)`}
                            className="w-8 h-8 rounded-full object-cover border border-sky-300/70"
                            draggable={false}
                          />
                          <div className="flex flex-col leading-tight">
                            <span className="text-amber-300 font-mono text-sm">×{tok.fishCount}</span>
                            <span className="text-[9px] text-sky-200/80">
                              {tok.fishCount === 1 ? 'pez' : 'peces'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Acciones de Pescado con Cajitas Visuales (Cero Selectores) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#33261b]">
                    {/* 2 Pescados: Retirar ladrón */}
                    <div className="p-3 rounded-xl bg-[#140e0a] border border-[#2a2017] flex flex-col justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-amber-200">
                          Retirar el ladrón del tablero (2 pescados)
                        </div>
                        <p className="text-[11px] text-stone-400">
                          El ladrón abandona Catán hasta que vuelva a salir un 7.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!isMyMainTurn || totalFish < 2 || !s.board.robberHexId}
                        onClick={() =>
                          dispatchAction({
                            type: 'MB_FISH_REMOVE_ROBBER',
                            tokenIds: pickFishTokenIds(2),
                          })
                        }
                        className="w-full py-2 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] disabled:bg-stone-900 disabled:text-stone-600 text-stone-950 font-bold text-xs transition-colors cursor-pointer"
                      >
                        Retirar ladrón (2 pescados)
                      </button>
                    </div>

                    {/* 5 Pescados: Carretera gratis en el mapa */}
                    <div className="p-3 rounded-xl bg-[#140e0a] border border-[#2a2017] flex flex-col justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-amber-200">
                          Construir 1 carretera gratis (5 pescados)
                        </div>
                        <p className="text-[11px] text-stone-400">
                          Resalta en el mapa los caminos disponibles para colocarla con un clic.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!isMyMainTurn || totalFish < 5 || me.roadsLeft <= 0}
                        onClick={() => {
                          setIsModalOpen(false);
                          onStartBoardMode('FISH_FREE_ROAD');
                        }}
                        className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-900 disabled:text-stone-600 text-stone-950 font-bold text-xs transition-colors cursor-pointer"
                      >
                        Elegir camino en el mapa (5 pescados)
                      </button>
                    </div>

                    {/* 4 Pescados: Tomar recurso de la banca (Cajitas de recursos) */}
                    <div className="p-3 rounded-xl bg-[#140e0a] border border-[#2a2017] space-y-2">
                      <div className="text-xs font-bold text-amber-200">
                        Tomar 1 materia prima de la banca (4 pescados)
                      </div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {ALL_RESOURCES.map((res) => {
                          const active = selectedFishResource === res;
                          return (
                            <button
                              key={res}
                              type="button"
                              onClick={() => setSelectedFishResource(res)}
                              className={`p-1.5 rounded-lg border flex flex-col items-center gap-0.5 cursor-pointer transition-colors ${active
                                ? 'bg-[#2c2013] border-[#c89b3c] text-amber-100'
                                : 'bg-[#1a130d] border-[#2e2319] text-stone-400 hover:border-[#523e2c]'
                                }`}
                            >
                              <ResourceIcon resource={res} size={18} />
                              <span className="text-[9px] font-semibold">
                                {RESOURCE_META[res].shortName}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        disabled={
                          !isMyMainTurn ||
                          totalFish < 4 ||
                          (s.bank[selectedFishResource] || 0) <= 0
                        }
                        onClick={() =>
                          dispatchAction({
                            type: 'MB_FISH_BANK_RESOURCE',
                            tokenIds: pickFishTokenIds(4),
                            resource: selectedFishResource,
                          })
                        }
                        className="w-full py-2 rounded-lg bg-[#245c7a] hover:bg-[#2c6e91] disabled:bg-stone-900 disabled:text-stone-600 text-white font-bold text-xs transition-colors cursor-pointer"
                      >
                        Tomar {RESOURCE_META[selectedFishResource].name} (4 pescados)
                      </button>
                    </div>

                    {/* 3 Pescados: Robar 1 recurso a un rival (Cajitas de jugadores) */}
                    <div className="p-3 rounded-xl bg-[#140e0a] border border-[#2a2017] space-y-2">
                      <div className="text-xs font-bold text-amber-200">
                        Robar 1 materia prima al azar (3 pescados)
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {s.players
                          .filter((p) => p.id !== me.id)
                          .map((rival) => {
                            const count = ALL_RESOURCES.reduce(
                              (acc, r) => acc + (rival.resources[r] || 0),
                              0
                            );
                            const isSelected = selectedStealTargetId === rival.id;
                            return (
                              <button
                                key={rival.id}
                                type="button"
                                disabled={count === 0}
                                onClick={() => setSelectedStealTargetId(rival.id)}
                                className={`p-2 rounded-lg border text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${isSelected
                                  ? 'bg-[#2c2013] border-[#c89b3c] text-amber-100'
                                  : 'bg-[#1a130d] border-[#2e2319] text-stone-300 disabled:opacity-40'
                                  }`}
                              >
                                <span className="truncate">{rival.name}</span>
                                <span className="font-mono text-[10px] text-amber-300 tabular-nums">
                                  {count} cartas
                                </span>
                              </button>
                            );
                          })}
                      </div>
                      <button
                        type="button"
                        disabled={!isMyMainTurn || totalFish < 3 || !selectedStealTargetId}
                        onClick={() => {
                          if (!selectedStealTargetId) return;
                          dispatchAction({
                            type: 'MB_FISH_STEAL_RESOURCE',
                            tokenIds: pickFishTokenIds(3),
                            targetPlayerId: selectedStealTargetId,
                          });
                        }}
                        className="w-full py-2 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] disabled:bg-stone-900 disabled:text-stone-600 text-stone-950 font-bold text-xs transition-colors cursor-pointer"
                      >
                        Robar carta (3 pescados)
                      </button>
                    </div>
                  </div>

                  {/* Entregar la Bota Vieja si la posee */}
                  {pb.hasOldBoot && (
                    <div className="p-3 rounded-xl bg-[#2a1212] border border-red-500/60 flex items-start gap-3">
                      <img
                        src={MB_TOKEN_ASSETS.OLD_BOOT}
                        alt="La Bota vieja"
                        className="w-14 h-14 rounded-full object-cover border border-red-400/70 shrink-0"
                        draggable={false}
                      />
                      <div className="space-y-2 flex-1">
                        <div className="text-xs font-bold text-red-200">
                          Tienes la Bota vieja (+1 PV extra para ganar). Entrégasela a un rival con los mismos o más PV:
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {s.players
                            .filter(
                              (p) =>
                                p.id !== me.id &&
                                p.publicVictoryPoints >= me.publicVictoryPoints
                            )
                            .map((cand) => (
                              <button
                                key={cand.id}
                                type="button"
                                disabled={!isMyMainTurn}
                                onClick={() =>
                                  dispatchAction({
                                    type: 'MB_PASS_OLD_BOOT',
                                    targetPlayerId: cand.id,
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-stone-950 font-bold text-xs transition-colors cursor-pointer"
                              >
                                Entregar a {cand.name} ({cand.publicVictoryPoints} PV)
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 3. Comercio de Oro (Ríos de Catán, Ataque de los Bárbaros, Mercaderes y Bárbaros) */}
            {scenarioSpec.usesGold && (
              <div className="p-4 rounded-xl bg-[#1c140e] border border-[#3a2c20] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-200 flex items-center gap-2">
                    <img
                      src={pb.goldCoins >= 5 ? MB_TOKEN_ASSETS.GOLD_COIN_5 : MB_TOKEN_ASSETS.GOLD_COIN_1}
                      alt="Moneda de oro"
                      className="w-5 h-5 rounded-full object-cover"
                      draggable={false}
                    />
                    <span>
                      Tesorería y mercado de oro ({pb.goldCoins} monedas · compras: {pb.goldPurchasesThisTurn}/2)
                    </span>
                  </span>
                </div>
                <p className="text-[11px] text-stone-300">
                  Pulsa una materia prima para comprarla por <strong>2 monedas de oro</strong> (máximo 2 compras por turno).
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {ALL_RESOURCES.map((res) => {
                    const canBuy =
                      isMyMainTurn &&
                      pb.goldCoins >= 2 &&
                      pb.goldPurchasesThisTurn < 2 &&
                      (s.bank[res] || 0) > 0;
                    return (
                      <button
                        key={res}
                        type="button"
                        disabled={!canBuy}
                        onClick={() =>
                          dispatchAction({ type: 'MB_BUY_RESOURCE_WITH_GOLD', resource: res })
                        }
                        className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-colors ${canBuy
                          ? 'bg-[#2a1d13] hover:bg-[#382719] border-[#c89b3c] text-amber-100 cursor-pointer'
                          : 'bg-[#120c08] border-[#2a2017] text-stone-500 cursor-not-allowed'
                          }`}
                      >
                        <ResourceIcon resource={res} size={24} />
                        <span className="text-xs font-semibold">{RESOURCE_META[res].name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-[#21170e] text-amber-300 font-mono font-semibold tabular-nums">
                          2 oros → +1
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Ranking de Oro entre todos los jugadores (con losetas oficiales Colono más rico / Colono pobre en Los Ríos) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-2 border-t border-[#33261b]">
                  {s.players.map((pl) => {
                    const pGold = pl.barbarians?.goldCoins || 0;
                    return (
                      <div
                        key={pl.id}
                        className="p-2 rounded-lg bg-[#140e0a] border border-[#2a2017] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{pl.name}</div>
                          <div className="font-mono font-bold text-amber-300 tabular-nums">{pGold} oros</div>
                        </div>
                        {pl.barbarians?.isWealthiestSettler && (
                          <img
                            src={MB_TOKEN_ASSETS.WEALTHIEST_SETTLER}
                            alt="Colono más rico (+1 PV)"
                            className="h-9 rounded border border-emerald-400/70 shrink-0"
                            draggable={false}
                          />
                        )}
                        {pl.barbarians?.isPoorestSettler && (
                          <img
                            src={MB_TOKEN_ASSETS.POOREST_SETTLER}
                            alt="Colono pobre (-2 PV)"
                            className="h-9 rounded border border-red-400/70 shrink-0"
                            draggable={false}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. Escenario 3: LA RUTA DE LAS CARAVANAS */}
            {mb.scenario === 'THE_CARAVANS' && (
              <div className="p-4 rounded-xl bg-[#1c140e] border border-[#3a2c20] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-200">
                    Caravanas del oasis ({mb.camelEdgeIds.length} colocados · {mb.camelsRemaining} en reserva)
                  </span>
                </div>
                <p className="text-xs text-stone-300">
                  Elige cuántas cartas de lana o trigo aportas a la votación y selecciona el camino iluminado del mapa donde colocar el camello.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2 bg-[#140e0a] p-2.5 rounded-xl border border-[#2a2017]">
                    <ResourceIcon resource="SHEEP" size={20} />
                    <span className="text-xs font-semibold">Lana ({me.resources.SHEEP || 0}):</span>
                    <button
                      type="button"
                      onClick={() => setCamelBidSheep((n) => Math.max(0, n - 1))}
                      className="px-2 py-0.5 rounded bg-[#261c14] hover:bg-[#33261b] font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span className="font-mono font-bold text-amber-300 w-5 text-center tabular-nums">
                      {camelBidSheep}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCamelBidSheep((n) => Math.min(me.resources.SHEEP || 0, n + 1))
                      }
                      className="px-2 py-0.5 rounded bg-[#261c14] hover:bg-[#33261b] font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>

                  <div className="flex items-center gap-2 bg-[#140e0a] p-2.5 rounded-xl border border-[#2a2017]">
                    <ResourceIcon resource="WHEAT" size={20} />
                    <span className="text-xs font-semibold">Trigo ({me.resources.WHEAT || 0}):</span>
                    <button
                      type="button"
                      onClick={() => setCamelBidWheat((n) => Math.max(0, n - 1))}
                      className="px-2 py-0.5 rounded bg-[#261c14] hover:bg-[#33261b] font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span className="font-mono font-bold text-amber-300 w-5 text-center tabular-nums">
                      {camelBidWheat}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCamelBidWheat((n) => Math.min(me.resources.WHEAT || 0, n + 1))
                      }
                      className="px-2 py-0.5 rounded bg-[#261c14] hover:bg-[#33261b] font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!isMyBuildTurn || mb.camelsRemaining <= 0}
                    onClick={() => {
                      setIsModalOpen(false);
                      onStartBoardMode('PLACE_CAMEL', {
                        camelBidSheep,
                        camelBidWheat,
                      });
                    }}
                    className="px-4 py-2.5 min-h-[42px] rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4c] disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 font-bold text-xs cursor-pointer"
                  >
                    Seleccionar camino de caravana en el mapa
                  </button>
                </div>
              </div>
            )}

            {/* 5. Escenario 5: MERCADERES Y BÁRBAROS (CARROMATOS Y MERCANCÍAS) */}
            {mb.scenario === 'TRADERS_AND_BARBARIANS' && (
              <div className="p-4 rounded-xl bg-[#1c140e] border border-[#3a2c20] space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                    <Truck className="w-4 h-4" />
                    <span>
                      Tu carromato: {WAGON_LEVELS[pb.wagonLevel].title} ({pb.wagonMpRemaining} PM restantes)
                    </span>
                  </span>
                  <span className="text-xs font-bold text-emerald-300 tabular-nums">
                    Entregas completadas: {pb.deliveredCommoditiesCount} (+{pb.deliveredCommoditiesCount} PV)
                  </span>
                </div>

                {pb.activeCommodityTile ? (
                  <div className="p-3 rounded-xl bg-[#261b11] border border-[#c89b3c]/60 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={getCommodityTokenImage(pb.activeCommodityTile)}
                        alt={COMMODITY_DELIVERY_META[pb.activeCommodityTile].name}
                        className="w-12 h-12 rounded-full object-cover border border-[#c89b3c] shrink-0"
                        draggable={false}
                      />
                      <img
                        src={getDestinationBadgeImage(
                          COMMODITY_DELIVERY_META[pb.activeCommodityTile].targetDestination
                        )}
                        alt={COMMODITY_DELIVERY_META[pb.activeCommodityTile].targetName}
                        className="w-11 h-11 rounded-full object-cover border border-[#c89b3c]/60 shrink-0 hidden sm:block"
                        draggable={false}
                      />
                      <div>
                        <div className="text-xs font-bold text-amber-200">
                          Mercancía a bordo: {COMMODITY_DELIVERY_META[pb.activeCommodityTile].name}
                        </div>
                        <p className="text-[11px] text-amber-100/80">
                          Lleva tu carromato hasta{' '}
                          <strong>
                            {COMMODITY_DELIVERY_META[pb.activeCommodityTile].targetName}
                          </strong>{' '}
                          para cobrar +{WAGON_LEVELS[pb.wagonLevel].goldReward} oros y +1 PV.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!isMyMainTurn || pb.wagonMpRemaining <= 0}
                      onClick={() => {
                        setIsModalOpen(false);
                        onStartBoardMode('MOVE_WAGON');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 font-bold text-xs transition-colors cursor-pointer"
                    >
                      Mover en el mapa
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-stone-300">
                    Mueve tu carromato a cualquiera de los hexágonos de destino (Castillo, Cantera de Mármol o Fábrica de Vidrio) para recoger tu primer encargo de mercancía.
                  </p>
                )}

                {/* Cartas oficiales de Carromato (Niveles 1 a 5 en el color del jugador + dorsos de coste) */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {([1, 2, 3, 4, 5] as const).map((lvl) => {
                    const spec = WAGON_LEVELS[lvl];
                    const isCurrent = pb.wagonLevel === lvl;
                    const isUnlocked = pb.wagonLevel >= lvl;
                    const isNextUpgrade = pb.wagonLevel + 1 === lvl;
                    const canAffordUpgrade =
                      isNextUpgrade &&
                      isMyBuildTurn &&
                      Object.entries(spec.upgradeCost).every(
                        ([res, amt]) => (me.resources[res as ResourceType] || 0) >= (amt || 0)
                      );
                    const cardSrc = isUnlocked
                      ? getWagonCardImage(lvl, me.color)
                      : getWagonCostCardImage(lvl);
                    return (
                      <div
                        key={lvl}
                        className={`p-2 rounded-xl border text-center space-y-1.5 flex flex-col items-center justify-between transition-colors ${isCurrent
                          ? 'bg-[#2a1e12] border-[#c89b3c]'
                          : isUnlocked
                            ? 'bg-[#12261b] border-emerald-500/50'
                            : 'bg-[#120c08] border-[#2a2017]'
                          }`}
                      >
                        <div className="relative w-full">
                          <img
                            src={cardSrc}
                            alt={`Carromato nivel ${lvl}`}
                            className={`w-full rounded-lg object-cover ${!isUnlocked ? 'opacity-85' : ''
                              }`}
                            draggable={false}
                          />
                          {isCurrent && (
                            <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#c89b3c] text-stone-950 text-[9px] font-bold">
                              Actual
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] font-semibold text-amber-200 leading-tight tabular-nums">
                          Nv.{lvl} · {spec.movementPoints} PM · +{spec.goldReward} oro
                          {lvl === 5 && <span className="text-emerald-300"> · +1 PV</span>}
                        </div>
                        {isNextUpgrade && (
                          <button
                            type="button"
                            disabled={!canAffordUpgrade}
                            onClick={() => dispatchAction({ type: 'MB_UPGRADE_WAGON' })}
                            className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 font-bold text-[10px] transition-colors cursor-pointer"
                          >
                            Mejorar a Nv.{lvl}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Cartas de Desarrollo oficiales de Mercaderes y Bárbaros */}
                <div className="pt-3 border-t border-[#33261b] space-y-2.5">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-bold text-amber-200">
                      Cartas de desarrollo ({mb.scenarioDevDeck.length} en mazo)
                    </span>
                    {pb.scenarioDevCards.some((c) => c.type === 'TB_KNIGHT' && !c.played) && (
                      <button
                        type="button"
                        disabled={!isMyMainTurn || mb.edgeBarbarians.length === 0}
                        onClick={() => {
                          setIsModalOpen(false);
                          onStartBoardMode('MOVE_EDGE_BARBARIAN');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#245c7a] hover:bg-[#2d6f94] disabled:bg-stone-800 disabled:text-stone-500 text-white font-semibold text-xs transition-colors cursor-pointer"
                      >
                        Jugar caballero escolta (mover bárbaro)
                      </button>
                    )}
                    {pb.wagonVertexId &&
                      mb.edgeBarbarians.some((eid) =>
                        s.board.edges[eid]?.vertexIds.includes(pb.wagonVertexId!)
                      ) && (
                        <button
                          type="button"
                          disabled={!isMyMainTurn}
                          onClick={() => {
                            const adjBarbEdge = mb.edgeBarbarians.find((eid) =>
                              s.board.edges[eid]?.vertexIds.includes(pb.wagonVertexId!)
                            );
                            if (adjBarbEdge) {
                              dispatchAction({
                                type: 'MB_WAGON_EXPEL_BARBARIAN',
                                edgeId: adjBarbEdge,
                              });
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#9e2b25] hover:bg-[#b5352e] disabled:bg-stone-800 disabled:text-stone-500 text-white font-semibold text-xs transition-colors cursor-pointer"
                        >
                          Expulsar bárbaro junto al carromato (4+)
                        </button>
                      )}
                    <button
                      type="button"
                      disabled={
                        !isMyBuildTurn ||
                        mb.scenarioDevDeck.length === 0 ||
                        (me.resources.SHEEP || 0) < (BUILDING_COSTS.DEV_CARD.SHEEP || 1) ||
                        (me.resources.WHEAT || 0) < (BUILDING_COSTS.DEV_CARD.WHEAT || 1) ||
                        (me.resources.ORE || 0) < (BUILDING_COSTS.DEV_CARD.ORE || 1)
                      }
                      onClick={() => dispatchAction({ type: 'MB_BUY_SCENARIO_DEV_CARD' })}
                      className="px-3 py-1.5 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4c] disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 font-bold text-xs transition-colors cursor-pointer"
                    >
                      Comprar carta de caravana
                    </button>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-7 gap-2 items-start">
                    <div className="rounded-lg bg-[#140e0a] border border-[#c89b3c]/40 p-1 flex flex-col items-center gap-1">
                      <img
                        src={MB_CARD_ASSETS.TB_DEV_BACK}
                        alt="Mazo Mercaderes y Bárbaros"
                        className="w-full rounded-md"
                        draggable={false}
                      />
                      <span className="text-[9px] font-bold text-amber-300 tabular-nums">
                        Mazo ({mb.scenarioDevDeck.length})
                      </span>
                    </div>
                    {(
                      [
                        { type: 'TB_KNIGHT' as const, label: 'Caballero' },
                        { type: 'GOOD_TRIP' as const, label: 'Buen viaje' },
                        { type: 'TB_ROAD_BUILDING' as const, label: 'Carreteras' },
                        { type: 'TECH_QUARRY' as const, label: 'Cantera +1' },
                        { type: 'TECH_TOOLS' as const, label: 'Herram. +1' },
                        { type: 'TECH_GLASS' as const, label: 'Vidrio +1' },
                      ] as const
                    ).map((item) => {
                      const cnt = pb.scenarioDevCards.filter((c) => c.type === item.type).length;
                      return (
                        <div
                          key={item.type}
                          className="rounded-lg bg-[#140e0a] border border-[#2a2017] p-1 flex flex-col items-center gap-1"
                        >
                          <img
                            src={getBarbariansDevCardImage(item.type)}
                            alt={item.label}
                            className="w-full rounded-md"
                            draggable={false}
                          />
                          <span className="text-[9px] font-semibold text-stone-300 truncate max-w-full">
                            {item.label}
                            {cnt > 0 ? ` (${cnt})` : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 5b. Escenario 4: EL ATAQUE DE LOS BÁRBAROS (CARTAS DE DESARROLLO OFICIALES) */}
            {mb.scenario === 'BARBARIAN_ATTACK' && (
              <div className="p-4 rounded-xl bg-[#1c140e] border border-[#3a2c20] space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                    <Swords className="w-4 h-4 text-[#c89b3c]" />
                    <span>Cartas de desarrollo · El ataque de los bárbaros</span>
                  </span>
                  <button
                    type="button"
                    disabled={
                      !isMyBuildTurn ||
                      mb.scenarioDevDeck.length === 0 ||
                      (me.resources.SHEEP || 0) < (BUILDING_COSTS.DEV_CARD.SHEEP || 1) ||
                      (me.resources.WHEAT || 0) < (BUILDING_COSTS.DEV_CARD.WHEAT || 1) ||
                      (me.resources.ORE || 0) < (BUILDING_COSTS.DEV_CARD.ORE || 1)
                    }
                    onClick={() => dispatchAction({ type: 'MB_BUY_SCENARIO_DEV_CARD' })}
                    className="px-3.5 py-1.5 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 font-bold text-xs transition-colors cursor-pointer"
                  >
                    Comprar carta (quedan {mb.scenarioDevDeck.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-start gap-3">
                  {/* Dorso oficial del mazo */}
                  <div className="flex flex-col items-center gap-1 shrink-0">
                    <div className="relative w-24 rounded-lg overflow-hidden border border-[#c89b3c]/70">
                      <img
                        src={MB_CARD_ASSETS.DEV_BACK}
                        alt="Dorso El ataque de los Bárbaros"
                        className="w-full h-auto block"
                        draggable={false}
                      />
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/85 text-amber-300 font-mono text-[10px] font-bold border border-[#c89b3c]/50">
                        {mb.scenarioDevDeck.length}
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold text-stone-400">Mazo oficial</span>
                  </div>

                  {/* Galería oficial de las 4 cartas del escenario (y cartas jugadas/en mano del jugador) */}
                  <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2.5 min-w-[240px]">
                    {(
                      [
                        { type: 'ARM_KNIGHT' as const, label: 'Armar caballero' },
                        { type: 'STRONG_KNIGHT' as const, label: 'Caballero fuerte' },
                        { type: 'PRISONER' as const, label: 'Prisionero' },
                        { type: 'TREASON' as const, label: 'Traición' },
                      ] as const
                    ).map((cardInfo) => {
                      const heldCount = pb.scenarioDevCards.filter(
                        (c) => c.type === cardInfo.type && !c.played
                      ).length;
                      const playedCount = pb.scenarioDevCards.filter(
                        (c) => c.type === cardInfo.type && c.played
                      ).length;
                      return (
                        <div
                          key={cardInfo.type}
                          className="rounded-lg bg-[#140e0a] border border-[#33261b] p-1.5 flex flex-col items-center gap-1"
                        >
                          <img
                            src={getBarbariansDevCardImage(cardInfo.type)}
                            alt={cardInfo.label}
                            className="w-full rounded-md object-cover"
                            draggable={false}
                          />
                          <div className="text-[10px] font-semibold text-amber-200 text-center leading-tight">
                            {cardInfo.label}
                          </div>
                          {(heldCount > 0 || playedCount > 0) && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#261c14] text-amber-300 font-mono font-semibold">
                              {heldCount > 0 ? `En mano: ${heldCount}` : `Jugadas: ${playedCount}`}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Reubicación de bárbaro costero (Traición) */}
                {mb.coastalHexIds.some((hid) => (mb.hexBarbarians[hid] || 0) > 0) && (
                  <div className="pt-3 border-t border-[#33261b] space-y-2">
                    <div className="text-[11px] font-semibold text-amber-200">
                      Reubicar bárbaro costero (Traición)
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {mb.coastalHexIds
                        .filter((hid) => (mb.hexBarbarians[hid] || 0) > 0)
                        .map((hid) => {
                          const h = s.board.hexes[hid];
                          const active = treasonFromHex === hid;
                          return (
                            <button
                              key={`from-${hid}`}
                              type="button"
                              onClick={() => setTreasonFromHex(hid)}
                              className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${active
                                ? 'bg-[#c89b3c] border-[#f1d98c] text-stone-950'
                                : 'bg-[#140e0a] border-[#3a2c20] text-stone-300'
                                }`}
                            >
                              Origen {h?.numberToken ?? hid} ({mb.hexBarbarians[hid]} bárb.)
                            </button>
                          );
                        })}
                      {treasonFromHex &&
                        mb.coastalHexIds
                          .filter((hid) => hid !== treasonFromHex && (mb.hexBarbarians[hid] || 0) < 3)
                          .slice(0, 6)
                          .map((hid) => {
                            const h = s.board.hexes[hid];
                            const active = treasonToHex === hid;
                            return (
                              <button
                                key={`to-${hid}`}
                                type="button"
                                onClick={() => setTreasonToHex(hid)}
                                className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${active
                                  ? 'bg-emerald-600 border-emerald-300 text-white'
                                  : 'bg-[#140e0a] border-[#3a2c20] text-stone-300'
                                  }`}
                              >
                                → Destino {h?.numberToken ?? hid}
                              </button>
                            );
                          })}
                      {treasonFromHex && treasonToHex && (
                        <button
                          type="button"
                          disabled={!isMyMainTurn}
                          onClick={() => {
                            dispatchAction({
                              type: 'MB_TREASON_MOVE_BARBARIAN',
                              fromHexId: treasonFromHex,
                              toHexId: treasonToHex,
                            });
                            setTreasonFromHex('');
                            setTreasonToHex('');
                          }}
                          className="px-3 py-1 rounded-md bg-[#9e2b25] hover:bg-[#b5352e] disabled:opacity-40 text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          Mover bárbaro
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 5c. Variante Oficial: EVENTOS EN CATÁN (CARTAS ILUSTRADAS) */}
            {mb.variants.catanEventsDeck && (
              <div className="p-4 rounded-xl bg-[#1c140e] border border-[#3a2c20] space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#c89b3c]" />
                    <span>Eventos en Catán ({mb.eventDeck.length} cartas restantes)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowEventRulesCard((v) => !v)}
                    className="px-2.5 py-1 rounded-lg bg-[#261c14] hover:bg-[#33261b] border border-[#3a2c20] text-[11px] font-semibold text-amber-200 transition-colors cursor-pointer"
                  >
                    {showEventRulesCard ? 'Ocultar resumen' : 'Ver carta de reglas'}
                  </button>
                </div>

                <div className="flex flex-wrap items-start gap-4">
                  {/* Carta activa del turno actual */}
                  {mb.currentEventCard ? (
                    <div className="flex items-start gap-3 bg-[#140e0a] p-2.5 rounded-xl border border-[#c89b3c]/40 flex-1 min-w-[260px]">
                      <img
                        src={getCatanEventCardImage(mb.currentEventCard)}
                        alt={mb.currentEventCard.title}
                        className="w-28 sm:w-32 rounded-lg border border-[#c89b3c]/60 shrink-0"
                        draggable={false}
                      />
                      <div className="space-y-1.5">
                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#261c14] border border-[#c89b3c]/45 text-amber-200 text-[10px] font-semibold">
                          <span>Tirada equivalente: {mb.currentEventCard.numberToken}</span>
                          <span>
                            ({mb.currentEventCard.dicePair[0]} + {mb.currentEventCard.dicePair[1]})
                          </span>
                        </div>
                        <div className="text-sm font-bold text-amber-100">
                          {mb.currentEventCard.title}
                        </div>
                        <p className="text-xs text-stone-300 leading-snug">
                          {mb.currentEventCard.description}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 bg-[#140e0a] p-3 rounded-xl border border-[#2a2017] flex-1 min-w-[240px]">
                      <img
                        src={MB_CARD_ASSETS.EVENT_BACK}
                        alt="Eventos en Catán"
                        className="w-20 rounded-lg border border-[#c89b3c]/40"
                        draggable={false}
                      />
                      <p className="text-xs text-stone-300">
                        Al pulsar «Lanzar dados» en cada turno se robará la siguiente carta del mazo de <strong>Eventos en Catán</strong>.
                      </p>
                    </div>
                  )}

                  {/* Dorso del mazo restante + opcional resumen de reglas */}
                  <div className="flex items-start gap-3 shrink-0">
                    <div className="flex flex-col items-center gap-1">
                      <div className="relative w-20 rounded-lg overflow-hidden border border-[#c89b3c]/60">
                        <img
                          src={MB_CARD_ASSETS.EVENT_BACK}
                          alt="Mazo Eventos en Catán"
                          className="w-full h-auto block"
                          draggable={false}
                        />
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/85 text-amber-300 font-mono text-[10px] font-bold">
                          {mb.eventDeck.length}
                        </span>
                      </div>
                      <span className="text-[10px] text-stone-400 font-semibold">Mazo</span>
                    </div>

                    {showEventRulesCard && (
                      <img
                        src={MB_CARD_ASSETS.EVENT_RULES}
                        alt="Eventos en Catán: resumen de reglas"
                        className="w-36 rounded-lg border border-[#c89b3c]/50"
                        draggable={false}
                      />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 5d. Variantes Oficiales: El Capitán del Puerto y Catán para Dos */}
            {(mb.variants.harborMaster || mb.variants.catanForTwo) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {mb.variants.harborMaster && (
                  <div className="p-4 rounded-xl bg-[#1c140e] border border-sky-500/40 flex items-start gap-3">
                    <img
                      src={MB_CARD_ASSETS.HARBOR_MASTER}
                      alt="Capitán del puerto (2 PV)"
                      className="w-24 rounded-lg border border-[#c89b3c]/70 shrink-0"
                      draggable={false}
                    />
                    <div className="space-y-1.5 flex-1">
                      <div className="text-xs font-bold text-sky-300">
                        Capitán del puerto (+2 PV)
                      </div>
                      <p className="text-[11px] text-stone-300">
                        {mb.harborMasterPlayerId
                          ? `Poseedor actual: ${s.players.find((p) => p.id === mb.harborMasterPlayerId)?.name || 'Ninguno'
                          }`
                          : 'Nadie ha alcanzado aún los 3 puntos de puerto (1 por poblado costero en puerto, 2 por ciudad).'}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {s.players.map((pl) => (
                          <span
                            key={pl.id}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${mb.harborMasterPlayerId === pl.id
                              ? 'bg-[#142838] border-sky-400 text-sky-100'
                              : 'bg-[#140e0a] border-[#2a2017] text-stone-300'
                              }`}
                          >
                            {pl.name}: {pl.barbarians?.harborPoints || 0} pts
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {mb.variants.catanForTwo && (
                  <div className="p-4 rounded-xl bg-[#1c140e] border border-[#c89b3c]/40 flex items-start gap-3">
                    <img
                      src={MB_TOKEN_ASSETS.TRADE_TOKEN}
                      alt="Ficha de comercio (Catán para dos)"
                      className="w-16 h-16 rounded-full object-cover border border-[#c89b3c]/70 shrink-0"
                      draggable={false}
                    />
                    <div className="space-y-1.5 flex-1">
                      <div className="text-xs font-bold text-amber-200">
                        Catán para dos · Fichas de comercio: {pb.tradeTokens}
                      </div>
                      <p className="text-[11px] text-stone-300">
                        Gasta 1 ficha (o 2 si vas empatado o por delante) para intercambiar a ciegas con tu rival o retirar al ladrón al desierto.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          disabled={!isMyMainTurn || pb.tradeTokens < 1 || !s.board.robberHexId}
                          onClick={() => dispatchAction({ type: 'MB_TRADE_TOKEN_DISMISS_ROBBER' })}
                          className="px-3 py-1.5 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4c] disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 font-bold text-xs transition-colors cursor-pointer"
                        >
                          Retirar ladrón
                        </button>
                        {(() => {
                          const rival = s.players.find((pl) => pl.id !== me.id);
                          const hasOwnedRes = (me.resources[swapResource] || 0) >= 1;
                          return (
                            <>
                              <div className="flex items-center gap-1">
                                {ALL_RESOURCES.map((res) => (
                                  <button
                                    key={`swap-${res}`}
                                    type="button"
                                    disabled={(me.resources[res] || 0) < 1}
                                    onClick={() => setSwapResource(res)}
                                    className={`p-1 rounded-md border transition-colors cursor-pointer disabled:opacity-30 ${swapResource === res
                                      ? 'border-[#c89b3c] bg-[#2a1f16]'
                                      : 'border-[#2a2017] bg-[#140e0a]'
                                      }`}
                                    title={`Ofrecer ${RESOURCE_META[res].name}`}
                                  >
                                    <ResourceIcon resource={res} size={15} />
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                disabled={!isMyMainTurn || pb.tradeTokens < 1 || !rival || !hasOwnedRes}
                                onClick={() => {
                                  if (!rival) return;
                                  dispatchAction({
                                    type: 'MB_TRADE_TOKEN_FORCE_SWAP',
                                    targetPlayerId: rival.id,
                                    giveResources: {
                                      ...createEmptyResources(),
                                      [swapResource]: 1,
                                    },
                                  });
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[#245c7a] hover:bg-[#2d6f94] disabled:bg-stone-800 disabled:text-stone-500 text-white font-semibold text-xs transition-colors cursor-pointer"
                              >
                                Intercambio forzado (1 carta)
                              </button>
                            </>
                          );
                        })()}
                        <button
                          type="button"
                          disabled={
                            !isMyMainTurn ||
                            !me.devCards.some((c) => c.type === 'KNIGHT' && !c.played)
                          }
                          onClick={() => dispatchAction({ type: 'MB_DISCARD_KNIGHT_FOR_TOKENS' })}
                          className="px-3 py-1.5 rounded-lg bg-[#231912] hover:bg-[#312317] border border-[#c89b3c]/40 disabled:opacity-40 text-amber-100 font-semibold text-xs transition-colors cursor-pointer"
                        >
                          Descartar caballero (+2 fichas)
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 6. Variantes activas y Reglas del escenario */}
            <div className="p-4 rounded-xl bg-[#140e0a] border border-[#2a2017] space-y-2">
              <div className="text-xs font-bold text-amber-200">
                Reglas del escenario
              </div>
              <ul className="space-y-1 text-xs text-stone-300 list-disc pl-4">
                {scenarioSpec.rulesSummary.map((rule, idx) => (
                  <li key={idx}>{rule}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
