import { CitiesKnightsOverview } from './CitiesKnightsOverview';
import { CK_CONFLICTING_SCENARIOS, hasCitiesKnights } from '../../shared/citiesKnightsConfig';
import {
  BARBARIANS_SCENARIOS,
  BARBARIANS_VARIANTS_CATALOG,
  EXPLORERS_PIRATES_SCENARIOS,
  hasBarbarians,
  hasExplorersPirates,
} from '../../shared/expansionsConfig';
import { playerCardStyle } from '../UI/playerCardStyle';
import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Dices,
  Edit3,
  Layers,
  Link2,
  LogOut,
  Play,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import {
  ALL_RESOURCES,
  EXPANSION_CATALOG,
  PLAYER_COLORS,
  RESOURCE_META,
  SEAFARERS_SCENARIOS,
  TERRAIN_META,
  TILE_TEXTURE_PATHS,
} from '../../shared/constants';
import { BoardMode, BotDifficulty, ExpansionModule, PortType, SeafarersBoardSize, SeafarersScenario, TerrainType } from '../../shared/types';
import { EditorToolState, HexBoardSVG } from '../Board/HexBoardSVG';
import { AvatarIcon, ResourceIcon } from '../UI/ResourceIcon';
import { SEAFARERS_PLAYER_LIMITS } from '../../shared/seafarersConfig';
import { getVariableSetupDescription } from '../../shared/engine/seafarersSetup';
import { OriginalWonderCards } from '../Game/WondersPanel';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';

export const RoomLobby: React.FC = () => {
  const isMobile = useIsMobileViewport();
  const { gameState, playerId, isOfflineMode, dispatchAction, leaveRoomClient, lowEndPcMode, setLowEndPcMode } =
    useGame();
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [selectedDifficulty, setSelectedDifficulty] = useState<BotDifficulty>('MEDIUM');
  const [mobileTab, setMobileTab] = useState<'EXPANSION' | 'MAP' | 'PLAYERS' | 'RULES'>('EXPANSION');

  const [editorTool, setEditorTool] = useState<EditorToolState>({
    active: false,
    mode: 'SWAP',
    selectedTerrain: 'WOOD',
    selectedNumber: 6,
    selectedPort: 'GENERIC',
  });

  if (!gameState) return null;

  const me = gameState.players.find((p) => p.id === playerId);
  const isHost = Boolean(me?.isHost);
  const { config, board, players } = gameState;
  const enabledExpansions = config.enabledExpansions || ['BASE'];
  const allowsAdjacentReds = config.expansionModule === 'SEAFARERS' && config.seafarersScenario === 'OCEANIA';
  const requiresSeparatedReds = config.expansionModule === 'SEAFARERS' &&
    ['HEADING_FOR_NEW_SHORES', 'THROUGH_THE_DESERT', 'NEW_WORLD', 'PROCEDURAL_ARCHIPELAGO'].includes(config.seafarersScenario || 'HEADING_FOR_NEW_SHORES');

  const copyRoomCode = () => {
    navigator.clipboard.writeText(gameState.roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const copyShareLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${gameState.roomCode}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleSelectExpansion = (expId: ExpansionModule) => {
    if (!isHost) return;
    if (expId === 'BASE') {
      dispatchAction({ type: 'UPDATE_CONFIG', config: { enabledExpansions: ['BASE'], expansionModule: 'BASE', victoryPointsTarget: 10, desertInCenter: true } });
      return;
    }
    if (expId === 'BARBARIANS') {
      const scen = config.barbariansScenario || 'FISHERMEN_OF_CATAN';
      const spec = BARBARIANS_SCENARIOS.find((s) => s.id === scen) || BARBARIANS_SCENARIOS[0];
      dispatchAction({
        type: 'UPDATE_CONFIG',
        config: {
          enabledExpansions: ['BASE', 'BARBARIANS'],
          expansionModule: 'BARBARIANS',
          barbariansScenario: scen,
          victoryPointsTarget: spec.recommendedVP + (config.barbariansVariants?.harborMaster ? 1 : 0),
          desertInCenter: true,
        },
      });
      return;
    }
    if (expId === 'EXPLORERS_AND_PIRATES') {
      const scen = config.explorersPiratesScenario || 'LAND_HO';
      const spec = EXPLORERS_PIRATES_SCENARIOS.find((s) => s.id === scen) || EXPLORERS_PIRATES_SCENARIOS[0];
      dispatchAction({
        type: 'UPDATE_CONFIG',
        config: {
          enabledExpansions: ['BASE', 'EXPLORERS_AND_PIRATES'],
          expansionModule: 'EXPLORERS_AND_PIRATES',
          explorersPiratesScenario: scen,
          victoryPointsTarget: spec.recommendedVP,
          desertInCenter: false,
        },
      });
      return;
    }
    const compatible = expId === 'SEAFARERS' || expId === 'CITIES_AND_KNIGHTS';
    const selected: ExpansionModule[] = compatible ? enabledExpansions.filter(e => e === 'BASE' || e === 'SEAFARERS' || e === 'CITIES_AND_KNIGHTS') : ['BASE'];
    const next = selected.includes(expId) ? selected.filter(e => e !== expId) : [...selected, expId];
    const primary = next.includes('SEAFARERS') ? 'SEAFARERS' : next.includes('CITIES_AND_KNIGHTS') ? 'CITIES_AND_KNIGHTS' : next.find(e => e !== 'BASE') || 'BASE';
    dispatchAction({ type: 'UPDATE_CONFIG', config: {
      enabledExpansions: next, expansionModule: primary,
      ...(primary === 'SEAFARERS' ? { seafarersScenario: config.seafarersScenario || 'HEADING_FOR_NEW_SHORES', desertInCenter: false } : { desertInCenter: true }),
      ...(next.includes('CITIES_AND_KNIGHTS') ? {} : { victoryPointsTarget: primary === 'BASE' ? 10 : primary === 'SEAFARERS' ? (SEAFARERS_SCENARIOS.find(s => s.id === config.seafarersScenario)?.recommendedVP || 13) : 13 }),
    } });
  };

  const handleSelectScenario = (scenarioId: SeafarersScenario, recommendedVP: number = 13) => {
    if (!isHost) return;
    dispatchAction({
      type: 'UPDATE_CONFIG',
      config: {
        expansionModule: 'SEAFARERS',
        enabledExpansions: hasCitiesKnights(config) ? ['BASE', 'SEAFARERS', 'CITIES_AND_KNIGHTS'] : ['BASE', 'SEAFARERS'],
        seafarersScenario: scenarioId,
        victoryPointsTarget: recommendedVP + (hasCitiesKnights(config) ? 2 : 0),
        desertInCenter: false,
      },
    });
  };

  const handleBoardModeSelect = (mode: BoardMode) => {
    if (!isHost) return;
    if (mode === 'CUSTOM') {
      setEditorTool((prev) => ({ ...prev, active: true }));
      dispatchAction({ type: 'UPDATE_CONFIG', config: { boardMode: 'CUSTOM' } });
    } else {
      setEditorTool((prev) => ({ ...prev, active: false }));
      dispatchAction({ type: 'UPDATE_CONFIG', config: { boardMode: mode } });
    }
  };

  if (isMobile) {
    const canStartNow = players.length >= (hasCitiesKnights(config) ? 3 : 2);
    const effectiveSeafarersSize: SeafarersBoardSize =
      config.seafarersBoardSize ||
      (players.length <= 3 ? '3P' : players.length >= 5 ? '5_6P' : '4P');
    const vpOptions =
      config.expansionModule === 'SEAFARERS'
        ? [10, 12, 13, 14, 15, 17]
        : config.expansionModule === 'EXPLORERS_AND_PIRATES'
        ? [8, 12, 15, 17]
        : config.expansionModule === 'BARBARIANS'
        ? [10, 11, 12, 13, 14]
        : hasCitiesKnights(config)
        ? [13]
        : [9, 10, 11, 12, 15];

    const shortExpLabels: Record<ExpansionModule, string> = {
      BASE: 'Base',
      SEAFARERS: 'Naveg.',
      CITIES_AND_KNIGHTS: 'C y C',
      BARBARIANS: 'Merc.',
      EXPLORERS_AND_PIRATES: 'Piratas',
    };

    return (
      <div
        className="mobile-room-lobby h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#110c08] text-stone-100"
        style={{
          paddingTop: 'max(6px, env(safe-area-inset-top))',
          paddingBottom: 'max(6px, env(safe-area-inset-bottom))',
          paddingLeft: 'max(10px, env(safe-area-inset-left))',
          paddingRight: 'max(10px, env(safe-area-inset-right))',
        }}
      >
        {/* Compact Top Bar + 4 Visual Tabs */}
        <div className="mobile-lobby-top shrink-0 flex flex-col gap-1.5 pb-1.5 border-b border-[#c89b3c]/25">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {isOfflineMode ? (
                <span className="inline-flex items-center gap-1.5 bg-[#12261b] border border-emerald-500/40 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-emerald-200">
                  <Bot className="w-3.5 h-3.5" />
                  <span>Sin conexión · Bots</span>
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={copyRoomCode}
                    className="flex items-center gap-1.5 bg-[#1a130e] border border-[#c89b3c]/40 px-2.5 py-1 rounded-lg cursor-pointer"
                    title="Copiar código"
                  >
                    <span className="font-mono text-xs font-bold tracking-widest text-amber-200 tabular-nums">
                      {gameState.roomCode}
                    </span>
                    {copiedCode ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-amber-300/80" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={copyShareLink}
                    className="p-1.5 rounded-lg bg-[#245c7a]/30 border border-[#4c90b5]/40 text-sky-200 cursor-pointer"
                    aria-label="Copiar enlace"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                  </button>
                </>
              )}
              <span className="text-[10px] font-semibold text-amber-200 px-1.5 py-0.5 rounded bg-[#261c14] border border-[#c89b3c]/25 tabular-nums">
                {config.victoryPointsTarget} PV
              </span>
            </div>

            <button
              type="button"
              onClick={leaveRoomClient}
              className="px-2 py-1 rounded-lg bg-[#2a1210] border border-red-500/40 text-red-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir</span>
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1 bg-[#18110c] p-0.5 rounded-xl border border-[#c89b3c]/25">
            {(
              [
                { id: 'EXPANSION', label: 'Expansión', icon: Layers },
                { id: 'MAP', label: 'Mapa', icon: Dices },
                { id: 'PLAYERS', label: `Sala ${players.length}/${config.maxPlayers}`, icon: Users },
                { id: 'RULES', label: 'Reglas', icon: Settings2 },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = mobileTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMobileTab(t.id)}
                  className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1 transition-colors duration-150 cursor-pointer ${
                    active
                      ? 'bg-[#c89b3c] text-[#110c08]'
                      : 'text-stone-400 hover:text-amber-100'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center Stage: Zero-Scroll Tab Views */}
        <div className="flex-1 min-h-0 py-1.5 flex flex-col overflow-hidden">
          {mobileTab === 'EXPANSION' && (
            <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
              {/* 5 Visual Expansion Chips */}
              <div className="grid grid-cols-5 gap-1 shrink-0">
                {EXPANSION_CATALOG.map((exp) => {
                  const checked =
                    exp.id === 'BASE'
                      ? enabledExpansions.every((e) => e === 'BASE')
                      : enabledExpansions.includes(exp.id);
                  return (
                    <button
                      key={exp.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => handleSelectExpansion(exp.id)}
                      className={`py-1.5 px-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer ${
                        checked
                          ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-100'
                          : 'bg-[#1a130e] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <span className="text-[10px] font-mono font-bold tracking-tight text-[#e5c26b]">
                        {exp.icon}
                      </span>
                      <span className="text-[10px] font-semibold truncate max-w-full">
                        {shortExpLabels[exp.id]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Compact Scenario / Size Area */}
              <div className="flex-1 min-h-0 flex flex-col gap-2 justify-start overflow-hidden">
                {config.expansionModule === 'SEAFARERS' ? (
                  <>
                    <div className="grid grid-cols-3 gap-1 shrink-0">
                      {(
                        [
                          { size: '3P' as const, label: '2–3 J' },
                          { size: '4P' as const, label: '4 J' },
                          { size: '5_6P' as const, label: '5–6 J' },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.size}
                          type="button"
                          disabled={!isHost || players.length > SEAFARERS_PLAYER_LIMITS[item.size]}
                          onClick={() =>
                            dispatchAction({
                              type: 'UPDATE_CONFIG',
                              config: {
                                seafarersBoardSize: item.size,
                                maxPlayers: SEAFARERS_PLAYER_LIMITS[item.size],
                              },
                            })
                          }
                          className={`py-1.5 rounded-lg border text-[11px] font-semibold transition-colors duration-150 cursor-pointer disabled:opacity-40 ${
                            effectiveSeafarersSize === item.size
                              ? 'bg-[#163447] border-sky-400 text-sky-100'
                              : 'bg-[#1a130e] border-[#33261b] text-stone-400'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-1 flex-1 min-h-0 content-start">
                      {SEAFARERS_SCENARIOS.map((scen) => {
                        const conflictsWithCK =
                          hasCitiesKnights(config) &&
                          CK_CONFLICTING_SCENARIOS.includes(
                            scen.id as (typeof CK_CONFLICTING_SCENARIOS)[number]
                          );
                        const active =
                          (config.seafarersScenario || 'HEADING_FOR_NEW_SHORES') === scen.id;
                        return (
                          <button
                            key={scen.id}
                            type="button"
                            disabled={!isHost || conflictsWithCK}
                            onClick={() => handleSelectScenario(scen.id, scen.recommendedVP)}
                            className={`px-2 py-1.5 rounded-lg border text-left flex items-center justify-between gap-1 transition-colors duration-150 cursor-pointer disabled:opacity-35 ${
                              active
                                ? 'bg-[#163447] border-sky-400 text-sky-100'
                                : 'bg-[#1a130e] border-[#33261b] text-stone-300'
                            }`}
                          >
                            <span className="text-[10.5px] font-semibold leading-tight line-clamp-1">
                              {scen.number > 0 ? `${scen.number}. ` : ''}
                              {scen.title}
                            </span>
                            <span className="text-[9.5px] font-mono font-bold text-[#e5c26b] shrink-0">
                              {scen.recommendedVP + (hasCitiesKnights(config) ? 2 : 0)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : hasBarbarians(config) ? (
                  <>
                    <div className="grid grid-cols-2 gap-1.5 shrink-0">
                      {(
                        [
                          { mode: 'STANDARD_3_4', name: '2–4 jugadores' },
                          { mode: 'EXPANSION_5_6', name: '5–6 jugadores' },
                        ] as const
                      ).map(({ mode, name }) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={!isHost}
                          onClick={() => handleBoardModeSelect(mode)}
                          className={`py-1.5 rounded-lg border text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                            config.boardMode === mode
                              ? 'border-[#c89b3c] bg-[#2a1f14] text-amber-100'
                              : 'border-[#33261b] bg-[#1a130e] text-stone-400'
                          }`}
                        >
                          {name}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-1 shrink-0">
                      {BARBARIANS_SCENARIOS.map((scen) => {
                        const active =
                          (config.barbariansScenario || 'FISHERMEN_OF_CATAN') === scen.id;
                        return (
                          <button
                            key={scen.id}
                            type="button"
                            disabled={!isHost}
                            onClick={() =>
                              dispatchAction({
                                type: 'UPDATE_CONFIG',
                                config: {
                                  expansionModule: 'BARBARIANS',
                                  enabledExpansions: ['BASE', 'BARBARIANS'],
                                  barbariansScenario: scen.id,
                                  victoryPointsTarget:
                                    scen.recommendedVP +
                                    (config.barbariansVariants?.harborMaster ? 1 : 0),
                                },
                              })
                            }
                            className={`px-2 py-1.5 rounded-lg border text-left flex items-center justify-between gap-1 transition-colors duration-150 cursor-pointer ${
                              active
                                ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-100'
                                : 'bg-[#1a130e] border-[#33261b] text-stone-300'
                            }`}
                          >
                            <span className="text-[10.5px] font-semibold truncate">{scen.title}</span>
                            <span className="text-[9.5px] font-mono font-bold text-[#e5c26b] shrink-0">
                              {scen.recommendedVP}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-1 pt-1 border-t border-[#2b2017] shrink-0">
                      {BARBARIANS_VARIANTS_CATALOG.map((vItem) => {
                        const isVarOn = Boolean(config.barbariansVariants?.[vItem.key]);
                        return (
                          <button
                            key={vItem.key}
                            type="button"
                            disabled={!isHost}
                            onClick={() => {
                              const nextVars = {
                                ...(config.barbariansVariants || {}),
                                [vItem.key]: !isVarOn,
                              };
                              const curScen =
                                BARBARIANS_SCENARIOS.find(
                                  (s) =>
                                    s.id === (config.barbariansScenario || 'FISHERMEN_OF_CATAN')
                                ) || BARBARIANS_SCENARIOS[0];
                              dispatchAction({
                                type: 'UPDATE_CONFIG',
                                config: {
                                  barbariansVariants: nextVars,
                                  victoryPointsTarget:
                                    curScen.recommendedVP + (nextVars.harborMaster ? 1 : 0),
                                },
                              });
                            }}
                            className={`px-2 py-1.5 rounded-lg border text-[10.5px] font-semibold flex items-center justify-between gap-1 transition-colors duration-150 cursor-pointer ${
                              isVarOn
                                ? 'bg-[#12261b] border-emerald-500/70 text-emerald-100'
                                : 'bg-[#1a130e] border-[#33261b] text-stone-400'
                            }`}
                          >
                            <span className="truncate">{vItem.title}</span>
                            <span>{isVarOn ? 'Sí' : 'No'}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : hasExplorersPirates(config) ? (
                  <>
                    <div className="grid grid-cols-2 gap-1.5 shrink-0">
                      {(
                        [
                          { mode: 'STANDARD_3_4', name: '2–4 jugadores' },
                          { mode: 'EXPANSION_5_6', name: '5–6 jugadores' },
                        ] as const
                      ).map(({ mode, name }) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={!isHost}
                          onClick={() => handleBoardModeSelect(mode)}
                          className={`py-1.5 rounded-lg border text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                            config.boardMode === mode
                              ? 'border-cyan-400 bg-[#12303a] text-cyan-100'
                              : 'border-[#33261b] bg-[#1a130e] text-stone-400'
                          }`}
                        >
                          {name}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 gap-1.5">
                      {EXPLORERS_PIRATES_SCENARIOS.map((scen) => {
                        const active =
                          (config.explorersPiratesScenario || 'LAND_HO') === scen.id;
                        return (
                          <button
                            key={scen.id}
                            type="button"
                            disabled={!isHost}
                            onClick={() =>
                              dispatchAction({
                                type: 'UPDATE_CONFIG',
                                config: {
                                  expansionModule: 'EXPLORERS_AND_PIRATES',
                                  enabledExpansions: ['BASE', 'EXPLORERS_AND_PIRATES'],
                                  explorersPiratesScenario: scen.id,
                                  victoryPointsTarget: scen.recommendedVP,
                                },
                              })
                            }
                            className={`px-3 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors duration-150 cursor-pointer ${
                              active
                                ? 'bg-[#12303a] border-cyan-400 text-cyan-100'
                                : 'bg-[#1a130e] border-[#33261b] text-stone-300'
                            }`}
                          >
                            <span className="text-xs font-semibold truncate">{scen.title}</span>
                            <span className="text-[10px] font-mono font-bold text-[#e5c26b] shrink-0">
                              {scen.recommendedVP} PV
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : hasCitiesKnights(config) ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { mode: 'STANDARD_3_4', name: '3–4 jugadores' },
                          { mode: 'EXPANSION_5_6', name: '5–6 jugadores' },
                        ] as const
                      ).map(({ mode, name }) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={!isHost}
                          onClick={() => handleBoardModeSelect(mode)}
                          className={`py-2.5 rounded-lg border text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                            config.boardMode === mode
                              ? 'border-emerald-500/70 bg-[#12261b] text-emerald-100'
                              : 'border-[#33261b] bg-[#1a130e] text-stone-400'
                          }`}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: {
                            citiesKnightsVoluntaryDefense: !config.citiesKnightsVoluntaryDefense,
                          },
                        })
                      }
                      className={`w-full px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-between transition-colors duration-150 cursor-pointer ${
                        config.citiesKnightsVoluntaryDefense
                          ? 'bg-[#12261b] border-emerald-500/70 text-emerald-100'
                          : 'bg-[#1a130e] border-[#33261b] text-stone-300'
                      }`}
                    >
                      <span>Variante Doña Urraca (defensa voluntaria)</span>
                      <span>{config.citiesKnightsVoluntaryDefense ? 'Sí' : 'No'}</span>
                    </button>
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(['PAPER', 'CLOTH', 'COIN'] as const).map((c) => (
                        <div
                          key={c}
                          className="p-2 rounded-lg bg-[#1a130e] border border-[#c89b3c]/25 flex flex-col items-center gap-1"
                        >
                          <ResourceIcon resource={c} size={24} />
                          <span className="text-[10px] font-semibold text-amber-100">
                            {RESOURCE_META[c].name}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { mode: 'STANDARD_3_4', label: 'Estándar 3–4J', desc: '19 hexágonos' },
                        { mode: 'EXPANSION_5_6', label: 'Ampliado 5–6J', desc: '30 hexágonos' },
                        { mode: 'MEGA_RADIUS_3', label: 'Gran isla', desc: '37 hexágonos' },
                        { mode: 'CUSTOM', label: 'Personalizado', desc: 'Editor libre' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.mode}
                        type="button"
                        disabled={!isHost}
                        onClick={() => handleBoardModeSelect(item.mode)}
                        className={`p-3 rounded-lg border text-left transition-colors duration-150 cursor-pointer ${
                          config.boardMode === item.mode
                            ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-100'
                            : 'bg-[#1a130e] border-[#33261b] text-stone-300'
                        }`}
                      >
                        <div className="text-xs font-bold">{item.label}</div>
                        <div className="text-[10px] text-stone-400 mt-0.5">{item.desc}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {mobileTab === 'MAP' && (
            <div className="flex-1 min-h-0 flex flex-col gap-1.5">
              <div className="flex-1 min-h-0 relative rounded-xl overflow-hidden border border-[#c89b3c]/30 bg-[#0b1b29]">
                <HexBoardSVG
                  board={board}
                  players={players}
                  lowEndPcMode={lowEndPcMode}
                  barbarians={gameState.barbarians}
                  explorersPirates={gameState.explorersPirates}
                  editorTool={isHost ? editorTool : undefined}
                  onCustomSwapHexes={(hexIdA, hexIdB) =>
                    dispatchAction({ type: 'CUSTOM_SWAP_HEXES', hexIdA, hexIdB })
                  }
                  onCustomSetTerrain={(hexId, terrain) =>
                    dispatchAction({ type: 'CUSTOM_SET_HEX_TERRAIN', hexId, terrain })
                  }
                  onCustomSetNumber={(hexId, numberToken) =>
                    dispatchAction({ type: 'CUSTOM_SET_HEX_NUMBER', hexId, numberToken })
                  }
                  onCustomSetPort={(edgeId, portType) =>
                    dispatchAction({ type: 'CUSTOM_SET_PORT', edgeId, portType })
                  }
                />
              </div>

              {isHost && (
                <div className="shrink-0 flex items-center gap-1.5">
                  {config.expansionModule === 'SEAFARERS' && (
                    <button
                      type="button"
                      onClick={() =>
                        dispatchAction({ type: 'GENERATE_BOARD', randomizeVariableSetup: false })
                      }
                      className="px-2.5 py-2 rounded-lg bg-[#163447] border border-sky-500/50 text-sky-100 text-[11px] font-semibold cursor-pointer"
                    >
                      Inicial
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      dispatchAction({
                        type: 'GENERATE_BOARD',
                        preventAdjacentRedNumbers: config.preventAdjacentRedNumbers,
                        desertInCenter:
                          config.expansionModule === 'SEAFARERS'
                            ? false
                            : config.desertInCenter !== false,
                        randomizeVariableSetup:
                          config.expansionModule === 'SEAFARERS' ? true : undefined,
                      })
                    }
                    className="flex-1 py-2 px-3 rounded-lg bg-[#241a12] border border-[#c89b3c]/45 text-amber-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Dices className="w-3.5 h-3.5 text-[#c89b3c]" />
                    <span>Regenerar mapa</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {mobileTab === 'PLAYERS' && (
            <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
              {isHost && (
                <div className="shrink-0 flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    {players.length < config.maxPlayers && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            dispatchAction({ type: 'ADD_BOT', difficulty: selectedDifficulty })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#221d38] border border-indigo-400/50 text-indigo-100 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Bot className="w-3.5 h-3.5" />
                          <span>+ Bot</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            dispatchAction({
                              type: 'FILL_ROOM_WITH_BOTS',
                              difficulty: selectedDifficulty,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#2a1f14] border border-[#c89b3c]/50 text-amber-200 text-[11px] font-semibold cursor-pointer"
                        >
                          Rellenar
                        </button>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 bg-[#1a130e] p-0.5 rounded-lg border border-[#33261b]">
                    {(
                      [
                        { id: 'EASY', label: 'Fácil' },
                        { id: 'MEDIUM', label: 'Normal' },
                        { id: 'HARD', label: 'Difícil' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setSelectedDifficulty(d.id);
                          dispatchAction({ type: 'SET_GLOBAL_BOT_DIFFICULTY', difficulty: d.id });
                        }}
                        className={`px-2 py-1 rounded text-[10px] font-semibold cursor-pointer ${
                          (config.defaultBotDifficulty || selectedDifficulty) === d.id
                            ? 'bg-[#c89b3c] text-[#110c08]'
                            : 'text-stone-400'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden">
                {players.map((p) => {
                  const botDiff: BotDifficulty = p.botDifficulty || selectedDifficulty;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border"
                      style={playerCardStyle(p.color)}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AvatarIcon avatar={p.avatar} className="w-5 h-5 shrink-0" />
                        <span className="text-xs font-bold text-white truncate">{p.name}</span>
                        {p.id === playerId && (
                          <span className="text-[9px] px-1 rounded bg-black/50 text-amber-200 font-semibold">
                            Tú
                          </span>
                        )}
                        {p.isHost && <Crown className="w-3 h-3 text-amber-300 shrink-0" />}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isHost && p.isBot && (
                          <div className="flex items-center gap-0.5 bg-black/45 p-0.5 rounded">
                            {(
                              [
                                { id: 'EASY', label: 'F' },
                                { id: 'MEDIUM', label: 'N' },
                                { id: 'HARD', label: 'D' },
                              ] as const
                            ).map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() =>
                                  dispatchAction({
                                    type: 'SET_BOT_DIFFICULTY',
                                    targetPlayerId: p.id,
                                    difficulty: d.id,
                                  })
                                }
                                className={`w-5 h-5 rounded text-[9.5px] font-bold cursor-pointer ${
                                  botDiff === d.id
                                    ? 'bg-[#c89b3c] text-[#110c08]'
                                    : 'text-stone-400'
                                }`}
                              >
                                {d.label}
                              </button>
                            ))}
                          </div>
                        )}
                        {isHost && p.id !== playerId && (
                          <button
                            type="button"
                            onClick={() =>
                              dispatchAction({ type: 'REMOVE_PLAYER', targetPlayerId: p.id })
                            }
                            className="p-1 rounded text-red-200 hover:bg-red-950/50 cursor-pointer"
                            aria-label="Expulsar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {mobileTab === 'RULES' && (
            <div className="flex-1 min-h-0 flex flex-col gap-2 justify-start overflow-hidden">
              {/* PV Target */}
              <div className="space-y-1 shrink-0">
                <span className="text-[11px] font-medium text-[#c9bba9]">
                  Puntos de victoria
                </span>
                <div className="flex gap-1">
                  {vpOptions.map((pts) => (
                    <button
                      key={pts}
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { victoryPointsTarget: pts },
                        })
                      }
                      className={`flex-1 py-1.5 rounded-lg border text-[11px] font-bold tabular-nums cursor-pointer ${
                        config.victoryPointsTarget === pts
                          ? 'bg-[#c89b3c] border-[#e5c26b] text-[#110c08]'
                          : 'bg-[#1a130e] border-[#33261b] text-stone-300'
                      }`}
                    >
                      {pts}
                    </button>
                  ))}
                </div>
              </div>

              {/* Turn Timer */}
              <div className="space-y-1 shrink-0">
                <span className="text-[11px] font-medium text-[#c9bba9]">
                  Tiempo de turno
                </span>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      { val: 30, label: '30s' },
                      { val: 60, label: '60s' },
                      { val: 90, label: '90s' },
                      { val: 120, label: '120s' },
                      { val: null, label: '∞' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={String(item.val)}
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { turnTimerSeconds: item.val },
                        })
                      }
                      className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        config.turnTimerSeconds === item.val
                          ? 'bg-[#c89b3c] border-[#e5c26b] text-[#110c08]'
                          : 'bg-[#1a130e] border-[#33261b] text-stone-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Restriction Level */}
              <div className="space-y-1 shrink-0">
                <span className="text-[11px] font-medium text-[#c9bba9]">
                  Acciones por turno
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'LEVEL_1_FREE', label: 'Libre' },
                      { id: 'LEVEL_2_LIMITED', label: 'Limitado' },
                      { id: 'LEVEL_3_STRICT', label: 'Estricto' },
                    ] as const
                  ).map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { turnActionRestriction: lvl.id },
                        })
                      }
                      className={`py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        (config.turnActionRestriction || 'LEVEL_1_FREE') === lvl.id
                          ? 'bg-[#12261b] border-emerald-500/70 text-emerald-100'
                          : 'bg-[#1a130e] border-[#33261b] text-stone-400'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Compact 2-Column Rule Toggles */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { minSettlementDistance: config.minSettlementDistance === 2 ? 1 : 2 },
                    })
                  }
                  className="px-2.5 py-2 rounded-lg bg-[#1a130e] border border-[#33261b] flex items-center justify-between text-[11px] font-semibold cursor-pointer"
                >
                  <span className="text-stone-300">Distancia</span>
                  <span className="text-[#e5c26b]">
                    {config.minSettlementDistance === 1 ? '1 arista' : '2 aristas'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: {
                        robberDiscardMode: config.robberDiscardMode === 'MANUAL' ? 'RANDOM' : 'MANUAL',
                      },
                    })
                  }
                  className="px-2.5 py-2 rounded-lg bg-[#1a130e] border border-[#33261b] flex items-center justify-between text-[11px] font-semibold cursor-pointer"
                >
                  <span className="text-stone-300">Descarte 7</span>
                  <span className="text-[#e5c26b]">
                    {config.robberDiscardMode === 'RANDOM' ? 'Azar' : 'Manual'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { allowInstantDevCards: !config.allowInstantDevCards },
                    })
                  }
                  className="px-2.5 py-2 rounded-lg bg-[#1a130e] border border-[#33261b] flex items-center justify-between text-[11px] font-semibold cursor-pointer"
                >
                  <span className="text-stone-300">Des. rápido</span>
                  <span className={config.allowInstantDevCards ? 'text-emerald-300' : 'text-stone-400'}>
                    {config.allowInstantDevCards ? 'Sí' : 'No'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { maxOneDevCardPerTurn: !config.maxOneDevCardPerTurn },
                    })
                  }
                  className="px-2.5 py-2 rounded-lg bg-[#1a130e] border border-[#33261b] flex items-center justify-between text-[11px] font-semibold cursor-pointer"
                >
                  <span className="text-stone-300">Des./turno</span>
                  <span className="text-[#e5c26b]">
                    {config.maxOneDevCardPerTurn ? 'Máx. 1' : 'Libre'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: {
                        initialSettlementsGiveResources:
                          config.initialSettlementsGiveResources === false,
                      },
                    })
                  }
                  className="px-2.5 py-2 rounded-lg bg-[#1a130e] border border-[#33261b] flex items-center justify-between text-[11px] font-semibold cursor-pointer"
                >
                  <span className="text-stone-300">Casas inic.</span>
                  <span className="text-emerald-300">
                    {config.initialSettlementsGiveResources === false ? 'Sin rec.' : 'Con rec.'}
                  </span>
                </button>

                {config.expansionModule !== 'SEAFARERS' &&
                config.expansionModule !== 'BARBARIANS' &&
                config.expansionModule !== 'EXPLORERS_AND_PIRATES' ? (
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      dispatchAction({
                        type: 'UPDATE_CONFIG',
                        config: { desertInCenter: config.desertInCenter === false },
                      })
                    }
                    className="px-2.5 py-2 rounded-lg bg-[#1a130e] border border-[#33261b] flex items-center justify-between text-[11px] font-semibold cursor-pointer"
                  >
                    <span className="text-stone-300">Desierto</span>
                    <span className="text-[#e5c26b]">
                      {config.desertInCenter === false ? 'Azar' : 'Centro'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!isHost || allowsAdjacentReds || requiresSeparatedReds}
                    onClick={() =>
                      dispatchAction({
                        type: 'UPDATE_CONFIG',
                        config: { preventAdjacentRedNumbers: !config.preventAdjacentRedNumbers },
                      })
                    }
                    className="px-2.5 py-2 rounded-lg bg-[#1a130e] border border-[#33261b] flex items-center justify-between text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <span className="text-stone-300">6 y 8 sep.</span>
                    <span className="text-emerald-300">
                      {requiresSeparatedReds || (!allowsAdjacentReds && config.preventAdjacentRedNumbers)
                        ? 'Sí'
                        : 'No'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Fixed Compact Bottom Action Bar */}
        <div className="shrink-0 pt-1.5 border-t border-[#c89b3c]/25 flex items-center gap-2">
          {isHost ? (
            <>
              <button
                type="button"
                onClick={() =>
                  dispatchAction({ type: 'START_WITH_BOTS', difficulty: selectedDifficulty })
                }
                className="flex-1 py-2.5 px-3 rounded-lg border border-emerald-500/45 bg-[#12261b] text-emerald-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Bot className="w-4 h-4" />
                <span>Con bots</span>
              </button>
              <button
                type="button"
                disabled={!canStartNow}
                onClick={() => dispatchAction({ type: 'START_GAME' })}
                className={`flex-[1.3] py-2.5 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                  canStartNow
                    ? 'bg-emerald-600 text-stone-950'
                    : 'bg-[#231912] text-stone-500 border border-[#33261b] cursor-not-allowed'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Iniciar ({players.length}/{config.maxPlayers})</span>
              </button>
            </>
          ) : (
            <div className="w-full text-center py-2 rounded-lg bg-[#1d150e] border border-[#c89b3c]/35 text-amber-200 text-xs font-semibold">
              Esperando al anfitrión…
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="room-lobby h-screen h-[100dvh] w-screen flex flex-col bg-[#110c08] text-stone-100 overflow-hidden">
      {/* Top Header */}
      <header className="room-lobby-header h-16 px-4 sm:px-6 bg-[#18110c] border-b border-[#c89b3c]/25 flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-3">
          <span className="font-display text-xl font-bold text-[#e5c26b] tracking-wider">
            REKATAN
          </span>
          <div className="h-5 w-px bg-[#c89b3c]/25" />
          {isOfflineMode ? (
            <div className="flex items-center gap-2 bg-[#12261b] border border-emerald-500/40 px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-200">
              <Bot className="w-4 h-4 text-emerald-300" />
              <span>Modo sin conexión · Solo bots</span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 bg-[#110c08] border border-[#c89b3c]/40 px-3 py-1 rounded-lg">
                <span className="text-xs text-stone-400">Sala:</span>
                <span className="font-mono text-sm font-bold tracking-widest text-amber-200 tabular-nums">
                  {gameState.roomCode}
                </span>
                <button
                  onClick={copyRoomCode}
                  className="p-1.5 hover:bg-[#261c14] rounded text-stone-300 hover:text-amber-200 transition cursor-pointer"
                  title="Copiar código"
                >
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <button
                onClick={copyShareLink}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg bg-[#245c7a]/25 hover:bg-[#245c7a]/40 border border-[#4c90b5]/40 text-sky-200 text-xs font-semibold transition cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                <span>{copiedLink ? 'Enlace copiado' : 'Compartir enlace'}</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {isHost && <button type="button" onClick={() => dispatchAction({ type: 'START_WITH_BOTS', difficulty: selectedDifficulty })} className="lobby-quick-start min-h-[42px] rounded-lg border border-emerald-500/45 bg-[#12261b] hover:bg-[#193526] px-3 py-2 text-xs font-bold text-emerald-100 flex items-center gap-2 cursor-pointer transition"><Bot size={16}/><span>Completar con bots y jugar</span></button>}
          {isHost ? (
            <button
              onClick={() => dispatchAction({ type: 'START_GAME' })}
              disabled={players.length < (hasCitiesKnights(config) ? 3 : 2)}
              className={`px-5 py-2 min-h-[42px] rounded-lg font-bold text-sm flex items-center gap-2 shadow transition cursor-pointer ${
                players.length >= (hasCitiesKnights(config) ? 3 : 2)
                  ? 'bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/60 text-stone-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]'
                  : 'bg-[#231912] text-stone-500 border border-stone-800 cursor-not-allowed'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span className="tabular-nums">Iniciar partida ({players.length}/{config.maxPlayers})</span>
            </button>
          ) : (
            <div className="px-3 py-1.5 rounded-lg bg-[#261c14] border border-[#c89b3c]/35 text-amber-200 text-xs font-semibold">
              Esperando a que el anfitrión inicie la partida...
            </div>
          )}

          <button
            onClick={leaveRoomClient}
            className="px-3 py-2 min-h-[42px] rounded-lg bg-[#2a1210] hover:bg-[#3a1815] border border-red-500/35 text-red-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Main Content Split: Left Settings/Players + Right Live Board & Custom Builder */}
      <div className="room-lobby-grid flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left Configuration Column */}
        <div className="room-lobby-options lg:col-span-5 xl:col-span-4 bg-[#150f0a] border-r border-[#c89b3c]/20 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Players Section with Bot AI Difficulty Controls */}
          <section className="bg-[#1b140e] border border-[#c89b3c]/20 rounded-xl p-4 space-y-3.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-bold text-[#e5c26b] flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#c89b3c]" />
                <span>
                  Jugadores ({players.length}/{config.maxPlayers})
                </span>
              </h3>
              {isHost && players.length < config.maxPlayers && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => dispatchAction({ type: 'ADD_BOT', difficulty: selectedDifficulty })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#221d38] hover:bg-[#2c2548] border border-indigo-400/40 text-indigo-200 text-xs font-semibold transition-colors duration-150 cursor-pointer"
                    title="Añadir 1 bot a la sala"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>+ Añadir bot</span>
                  </button>
                  <button
                    onClick={() => dispatchAction({ type: 'FILL_ROOM_WITH_BOTS', difficulty: selectedDifficulty })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2a1f14] hover:bg-[#36281a] border border-[#c89b3c]/40 text-amber-200 text-xs font-semibold transition-colors duration-150 cursor-pointer"
                    title="Rellenar los huecos vacíos con bots"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>Rellenar sala</span>
                  </button>
                </div>
              )}
            </div>

            {/* Global Bot Difficulty Selector */}
            {isHost && (
              <div className="p-2.5 rounded-lg bg-[#140e09] border border-[#33261b] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-stone-300">
                  <Bot className="w-3.5 h-3.5 text-indigo-300" />
                  <span>Dificultad de bots</span>
                </div>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'EASY', label: 'Fácil', color: 'text-emerald-200 border-emerald-500/50 bg-[#12261b]' },
                      { id: 'MEDIUM', label: 'Normal', color: 'text-amber-200 border-[#c89b3c] bg-[#2a1f14]' },
                      { id: 'HARD', label: 'Difícil', color: 'text-rose-200 border-rose-500/50 bg-[#2e1417]' },
                    ] as const
                  ).map((diff) => (
                    <button
                      key={diff.id}
                      type="button"
                      onClick={() => {
                        setSelectedDifficulty(diff.id);
                        dispatchAction({ type: 'SET_GLOBAL_BOT_DIFFICULTY', difficulty: diff.id });
                      }}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors duration-150 cursor-pointer ${
                        (config.defaultBotDifficulty || selectedDifficulty) === diff.id
                          ? diff.color
                          : 'bg-[#1b140e] border-[#33261b] text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      {diff.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              {players.map((p) => {
                const colorCfg = PLAYER_COLORS[p.color];
                const botDiff: BotDifficulty = p.botDifficulty || selectedDifficulty;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2 rounded-lg border"
                    style={playerCardStyle(p.color)}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 flex items-center justify-center bg-transparent text-base text-white shrink-0 p-0.5">
                        <AvatarIcon avatar={p.avatar} className="w-6 h-6" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-stone-100 truncate">
                          <span className="truncate">{p.name}</span>
                          {p.id === playerId && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/55 text-sky-200 font-semibold shrink-0">
                              Tú
                            </span>
                          )}
                          {p.isHost && (
                            <span title="Anfitrión" className="shrink-0">
                              <Crown className="w-3.5 h-3.5 text-amber-300" />
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-200 flex items-center gap-1.5 mt-0.5">
                          <span>{colorCfg.name}</span>
                          <span>·</span>
                          {p.isBot ? (
                            <span className="inline-flex items-center gap-1 font-medium text-indigo-200">
                              <Bot className="w-3 h-3" /> Bot ({botDiff === 'EASY' ? 'Fácil' : botDiff === 'HARD' ? 'Difícil' : 'Normal'})
                            </span>
                          ) : (
                            <span>Humano</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      {/* Individual Bot Difficulty Selector */}
                      {isHost && p.isBot && (
                        <div className="flex items-center gap-0.5 bg-black/45 p-0.5 rounded-md border border-white/10">
                          {(
                            [
                              { id: 'EASY', label: 'F', title: 'Fácil' },
                              { id: 'MEDIUM', label: 'N', title: 'Normal' },
                              { id: 'HARD', label: 'D', title: 'Difícil' },
                            ] as const
                          ).map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() =>
                                dispatchAction({
                                  type: 'SET_BOT_DIFFICULTY',
                                  targetPlayerId: p.id,
                                  difficulty: d.id,
                                })
                              }
                              className={`w-5 h-5 rounded text-[10px] font-bold transition-colors duration-150 cursor-pointer ${
                                botDiff === d.id
                                  ? d.id === 'EASY'
                                    ? 'bg-emerald-500 text-stone-950'
                                    : d.id === 'HARD'
                                    ? 'bg-rose-500 text-white'
                                    : 'bg-[#c89b3c] text-stone-950'
                                  : 'text-stone-400 hover:text-stone-200'
                              }`}
                              title={`Dificultad: ${d.title}`}
                            >
                              {d.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {isHost && p.id !== playerId && (
                        <button
                          onClick={() =>
                            dispatchAction({ type: 'REMOVE_PLAYER', targetPlayerId: p.id })
                          }
                          className="p-1.5 rounded-md text-stone-200 hover:text-red-200 hover:bg-red-950/40 transition-colors duration-150 cursor-pointer"
                          title="Expulsar de la sala"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {config.expansionModule === 'SEAFARERS' && players.length >= config.maxPlayers && config.maxPlayers < 6 && (
              <p className="text-[11px] text-sky-300">
                Modalidad completa. Selecciona un mapa mayor en «Regla de jugadores y mapa» para ampliar la sala.
              </p>
            )}
          </section>

          {/* Selector de Juego y Expansiones */}
          <section className="bg-[#1b140e] border border-[#c89b3c]/20 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#e5c26b] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#c89b3c]" />
                <span>Edición y expansiones</span>
              </h3>
              <span className="text-[10px] text-stone-400 font-medium">
                Navegantes y C y C combinables
              </span>
            </div>

            {hasCitiesKnights(config) && (
              <p className="text-xs text-emerald-200 p-3 border border-emerald-500/30 bg-[#12261b]/60 rounded-lg leading-relaxed">
                Ciudades y Caballeros empieza con poblado y ciudad a 13 PV (escenario +2 con Navegantes). Hasta 4 jugadores en mapa estándar o hasta 6 con fase especial de construcción.
              </p>
            )}
            <div className="space-y-2">
              {EXPANSION_CATALOG.map((exp) => {
                const checked = exp.id === 'BASE' ? enabledExpansions.every(e => e === 'BASE') : enabledExpansions.includes(exp.id);
                return (
                  <div
                    key={exp.id}
                    className={`rounded-lg border transition-colors duration-150 overflow-hidden ${
                      checked
                        ? 'bg-[#261c14] border-[#c89b3c]/60'
                        : 'bg-[#140e09] border-[#33261b] hover:border-[#4d3a2a]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!isHost}
                      aria-pressed={checked}
                      onClick={() => handleSelectExpansion(exp.id)}
                      className={`w-full flex items-start justify-between gap-3 p-3 text-left transition-colors duration-150 ${
                        !isHost ? 'cursor-default' : 'cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="text-[10px] font-mono font-semibold text-[#e5c26b] bg-[#1a130d] border border-[#c89b3c]/30 px-1.5 py-0.5 rounded mt-0.5 shrink-0">
                          {exp.icon}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-stone-100">
                              {exp.title}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-400 mt-0.5 leading-snug">
                            {exp.subtitle}
                          </p>
                        </div>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-1 transition-colors duration-150 ${
                          checked
                            ? 'bg-[#c89b3c] border-[#e5c26b] text-[#110c08]'
                            : 'bg-[#110c08] border-[#4a3a2c]'
                        }`}
                      >
                        {checked && <div className="w-2 h-2 rounded-full bg-[#110c08]" />}
                      </div>
                    </button>

                    {/* Selector interactivo de los 9 escenarios oficiales de Navegantes */}
                    {checked && exp.id === 'SEAFARERS' && (
                      <div className="p-3 pt-2 space-y-3 border-t border-[#245c7a]/40 bg-[#10202b]">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-sky-200">
                            Escenarios de Navegantes
                          </span>
                          <span className="text-[10px] text-sky-200 font-semibold bg-[#163447] px-2 py-0.5 rounded border border-sky-500/35 tabular-nums">
                            Meta {config.victoryPointsTarget || 14} PV
                          </span>
                        </div>

                        {(['BÁSICO', 'AVANZADO', 'MUNDO LIBRE'] as const).map((cat) => {
                          const catScenarios = SEAFARERS_SCENARIOS.filter((s) => s.category === cat);
                          const catLabel =
                            cat === 'BÁSICO'
                              ? 'Escenarios 1 a 4'
                              : cat === 'AVANZADO'
                              ? 'Escenarios 5 a 8'
                              : 'Escenario 9 y exploración libre';
                          return (
                            <div key={cat} className="space-y-1.5">
                              <div className="text-[10px] font-semibold text-sky-300/80 px-0.5">
                                {catLabel}
                              </div>
                              <div className="space-y-1">
                                {catScenarios.map((scen) => {
                                  const conflictsWithCK = hasCitiesKnights(config) && CK_CONFLICTING_SCENARIOS.includes(scen.id as typeof CK_CONFLICTING_SCENARIOS[number]);
                                  const isScenActive =
                                    (config.seafarersScenario || 'HEADING_FOR_NEW_SHORES') === scen.id;
                                  return (
                                    <button
                                      key={scen.id}
                                      type="button"
                                      disabled={!isHost || conflictsWithCK}
                                      title={conflictsWithCK ? "Este escenario usa cartas de desarrollo incompatibles con Ciudades y Caballeros." : undefined}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleSelectScenario(scen.id, scen.recommendedVP);
                                      }}
                                      className={`w-full p-2.5 rounded-lg border text-left transition-colors duration-150 flex items-start justify-between gap-2.5 ${
                                        isScenActive
                                          ? 'bg-[#163447] border-sky-400 text-sky-100'
                                          : 'bg-[#140e09] border-[#33261b] text-stone-400 hover:border-[#4d3a2a] hover:text-stone-200'
                                      } ${!isHost ? 'cursor-default' : 'cursor-pointer'}`}
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                          <span className="text-xs font-semibold text-stone-100">
                                            {scen.title}
                                          </span>
                                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#0c1b26] text-sky-300 font-medium border border-sky-500/25">
                                            {scen.badge}
                                          </span>
                                          <span className="text-[10px] text-[#e5c26b] font-semibold ml-auto tabular-nums">
                                            {scen.recommendedVP + (hasCitiesKnights(config) ? 2 : 0)} PV
                                          </span>
                                        </div>
                                        <p className="text-[10px] text-stone-300 mt-0.5 leading-snug">
                                          {conflictsWithCK ? "Requiere Navegantes sin Ciudades y Caballeros." : scen.subtitle}
                                        </p>
                                      </div>

                                      <div
                                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors duration-150 ${
                                          isScenActive
                                            ? 'bg-sky-400 border-sky-200 text-stone-950'
                                            : 'bg-[#110c08] border-[#4a3a2c]'
                                        }`}
                                      >
                                        {isScenActive && <div className="w-1.5 h-1.5 rounded-full bg-stone-950" />}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Selector interactivo de los 5 Escenarios y 4 Variantes de Mercaderes y Bárbaros */}
                    {checked && exp.id === 'BARBARIANS' && (
                      <div className="p-3 pt-2 space-y-3 border-t border-[#c89b3c]/25 bg-[#19120c]">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#e5c26b]">
                            Escenarios de Mercaderes y Bárbaros
                          </span>
                          <span className="text-[10px] text-amber-200 font-semibold bg-[#2a1f14] px-2 py-0.5 rounded border border-[#c89b3c]/35 tabular-nums">
                            Meta {config.victoryPointsTarget} PV
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {BARBARIANS_SCENARIOS.map((scen) => {
                            const isScenActive =
                              (config.barbariansScenario || 'FISHERMEN_OF_CATAN') === scen.id;
                            return (
                              <button
                                key={scen.id}
                                type="button"
                                disabled={!isHost}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  dispatchAction({
                                    type: 'UPDATE_CONFIG',
                                    config: {
                                      expansionModule: 'BARBARIANS',
                                      enabledExpansions: ['BASE', 'BARBARIANS'],
                                      barbariansScenario: scen.id,
                                      victoryPointsTarget:
                                        scen.recommendedVP +
                                        (config.barbariansVariants?.harborMaster ? 1 : 0),
                                    },
                                  });
                                }}
                                className={`w-full p-2.5 rounded-lg border text-left transition-colors duration-150 flex items-start justify-between gap-2.5 ${
                                  isScenActive
                                    ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-100'
                                    : 'bg-[#140e09] border-[#33261b] text-stone-400 hover:border-[#4d3a2a] hover:text-stone-200'
                                } ${!isHost ? 'cursor-default' : 'cursor-pointer'}`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold text-stone-100">
                                      {scen.title}
                                    </span>
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#1d150e] text-[#e5c26b] font-medium border border-[#c89b3c]/25">
                                      {scen.badge}
                                    </span>
                                    <span className="text-[10px] text-[#e5c26b] font-semibold ml-auto tabular-nums">
                                      {scen.recommendedVP +
                                        (config.barbariansVariants?.harborMaster ? 1 : 0)}{' '}
                                      PV
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-stone-300 mt-0.5 leading-snug">
                                    {scen.subtitle}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {/* Variantes Combinables */}
                        <div className="pt-2 border-t border-[#c89b3c]/20 space-y-1.5">
                          <div className="text-[11px] font-semibold text-[#e5c26b]">
                            Variantes combinables
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {BARBARIANS_VARIANTS_CATALOG.map((vItem) => {
                              const isVarOn = Boolean(config.barbariansVariants?.[vItem.key]);
                              return (
                                <button
                                  key={vItem.key}
                                  type="button"
                                  disabled={!isHost}
                                  aria-pressed={isVarOn}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const nextVars = {
                                      ...(config.barbariansVariants || {}),
                                      [vItem.key]: !isVarOn,
                                    };
                                    const curScen =
                                      BARBARIANS_SCENARIOS.find(
                                        (s) =>
                                          s.id ===
                                          (config.barbariansScenario || 'FISHERMEN_OF_CATAN')
                                      ) || BARBARIANS_SCENARIOS[0];
                                    dispatchAction({
                                      type: 'UPDATE_CONFIG',
                                      config: {
                                        barbariansVariants: nextVars,
                                        victoryPointsTarget:
                                          curScen.recommendedVP + (nextVars.harborMaster ? 1 : 0),
                                      },
                                    });
                                  }}
                                  className={`p-2 rounded-lg border text-left transition-colors duration-150 cursor-pointer ${
                                    isVarOn
                                      ? 'bg-[#12261b] border-emerald-500/70 text-emerald-100'
                                      : 'bg-[#140e09] border-[#33261b] text-stone-400 hover:border-[#4d3a2a]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[11px] font-semibold text-stone-100">
                                      {vItem.title}
                                    </span>
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#261c14] text-[#e5c26b] font-medium">
                                      {isVarOn ? 'Activa' : vItem.badge}
                                    </span>
                                  </div>
                                  <p className="text-[9.5px] text-stone-300 mt-0.5 leading-tight">
                                    {vItem.description}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Selector interactivo de los 5 Escenarios de Piratas y Exploradores */}
                    {checked && exp.id === 'EXPLORERS_AND_PIRATES' && (
                      <div className="p-3 pt-2 space-y-3 border-t border-cyan-500/30 bg-[#0e2027]">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-cyan-200">
                            Escenarios de Piratas y Exploradores
                          </span>
                          <span className="text-[10px] text-cyan-200 font-semibold bg-[#12303a] px-2 py-0.5 rounded border border-cyan-500/35 tabular-nums">
                            Meta {config.victoryPointsTarget} PV
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {EXPLORERS_PIRATES_SCENARIOS.map((scen) => {
                            const isScenActive =
                              (config.explorersPiratesScenario || 'LAND_HO') ===
                              scen.id;
                            return (
                              <button
                                key={scen.id}
                                type="button"
                                disabled={!isHost}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  dispatchAction({
                                    type: 'UPDATE_CONFIG',
                                    config: {
                                      expansionModule: 'EXPLORERS_AND_PIRATES',
                                      enabledExpansions: ['BASE', 'EXPLORERS_AND_PIRATES'],
                                      explorersPiratesScenario: scen.id,
                                      victoryPointsTarget: scen.recommendedVP,
                                    },
                                  });
                                }}
                                className={`w-full p-2.5 rounded-lg border text-left transition-colors duration-150 flex items-start justify-between gap-2.5 ${
                                  isScenActive
                                    ? 'bg-[#12303a] border-cyan-400 text-cyan-100'
                                    : 'bg-[#140e09] border-[#33261b] text-stone-400 hover:border-[#4d3a2a] hover:text-stone-200'
                                } ${!isHost ? 'cursor-default' : 'cursor-pointer'}`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold text-stone-100">
                                      {scen.title}
                                    </span>
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#0c1d24] text-cyan-300 font-medium border border-cyan-500/25">
                                      {scen.badge}
                                    </span>
                                    <span className="text-[10px] text-[#e5c26b] font-semibold ml-auto tabular-nums">
                                      {scen.recommendedVP} PV
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-stone-300 mt-0.5 leading-snug">
                                    {scen.subtitle}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Tamaño del Mapa y Editor Personalizado */}
          <section className="bg-[#1b140e] border border-[#c89b3c]/20 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#e5c26b] flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-[#c89b3c]" />
                <span>{config.expansionModule === 'SEAFARERS' ? 'Regla de jugadores y mapa' : 'Tamaño del mapa y editor'}</span>
              </h3>
              {!isHost && (
                <span className="text-[10px] text-stone-400 font-medium">Solo lectura</span>
              )}
            </div>

            {config.expansionModule === 'SEAFARERS' ? (() => {
              const effectiveSeafarersSize: SeafarersBoardSize =
                config.seafarersBoardSize ||
                (players.length <= 3 ? '3P' : players.length >= 5 ? '5_6P' : '4P');
              const selectedScenario =
                SEAFARERS_SCENARIOS.find((s) => s.id === config.seafarersScenario) ||
                SEAFARERS_SCENARIOS[0];
              const terrainCounts = Object.values(board.hexes).reduce<Partial<Record<TerrainType, number>>>((counts, hex) => {
                counts[hex.terrain] = (counts[hex.terrain] || 0) + 1;
                return counts;
              }, {});

              return (
                <div className="p-3 rounded-lg bg-[#10202b] border border-[#245c7a]/50 text-xs space-y-3">
                  <div className="flex items-center justify-between gap-2 text-sky-200 font-semibold">
                    <span>Tamaño del tablero</span>
                    <span className="text-[10px] bg-[#163447] border border-sky-400/40 text-sky-200 px-2 py-0.5 rounded-full font-medium">
                      {effectiveSeafarersSize === '3P'
                        ? '2–3 jugadores'
                        : effectiveSeafarersSize === '5_6P'
                        ? '5–6 jugadores'
                        : '4 jugadores'}
                    </span>
                  </div>

                  {/* 3 Botones interactivos para escoger el tamaño de la isla */}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          size: '3P' as const,
                          label: '2–3 jugadores',
                          desc: 'Marco compacto',
                        },
                        {
                          size: '4P' as const,
                          label: '4 jugadores',
                          desc: 'Marco estándar',
                        },
                        {
                          size: '5_6P' as const,
                          label: '5–6 jugadores',
                          desc: 'Marco ampliado',
                        },
                      ]
                    ).map((item) => {
                      const isSelected = effectiveSeafarersSize === item.size;
                      return (
                        <button
                          key={item.size}
                          type="button"
                          disabled={!isHost || players.length > SEAFARERS_PLAYER_LIMITS[item.size]}
                          title={players.length > SEAFARERS_PLAYER_LIMITS[item.size] ? `Retira jugadores para seleccionar un mapa de hasta ${SEAFARERS_PLAYER_LIMITS[item.size]}.` : `Admite hasta ${SEAFARERS_PLAYER_LIMITS[item.size]} jugadores.`}
                          aria-pressed={isSelected}
                          onClick={() => {
                            dispatchAction({
                              type: 'UPDATE_CONFIG',
                              config: {
                                seafarersBoardSize: item.size,
                                maxPlayers: SEAFARERS_PLAYER_LIMITS[item.size],
                              },
                            });
                          }}
                          className={`p-2 rounded-lg text-left border transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex flex-col justify-between ${
                            isSelected
                              ? 'bg-[#163447] border-sky-400 text-sky-100'
                              : 'bg-[#140e09] border-[#33261b] text-stone-400 hover:border-[#4d3a2a] hover:text-stone-200'
                          } ${!isHost ? 'opacity-60 cursor-not-allowed' : ''}`}
                        >
                          <span className="font-semibold text-[11px] text-stone-100">
                            {item.label}
                          </span>
                          <span className="text-[9.5px] text-stone-400 mt-0.5">
                            {item.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[11px] text-stone-300 leading-snug">
                    Escenario{' '}
                    <strong className="text-stone-100">
                      {selectedScenario.title}
                    </strong>.
                    <span className="block mt-0.5 text-[10px] text-sky-200/80">
                      Admite hasta {SEAFARERS_PLAYER_LIMITS[effectiveSeafarersSize]} jugadores. Puedes empezar con menos o cambiar a un mapa mayor.
                    </span>
                    <span className="block mt-1 text-[10px] text-stone-400">
                      Los escenarios 5–8 comparten mapa en 3 y 4 jugadores. En esta sala los desiertos se sustituyen por terrenos productivos.
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-stone-300" aria-label="Inventario del mapa">
                    {([...ALL_RESOURCES, 'GOLD', 'SEA', 'FOG'] as TerrainType[]).map(terrain => terrainCounts[terrain] ? (
                      <span key={terrain}>{TERRAIN_META[terrain].name} <strong>{terrainCounts[terrain]}</strong></span>
                    ) : null)}
                  </div>
                  <p className="text-[11px] text-sky-200" aria-live="polite">
                    {selectedScenario.id === 'NEW_WORLD' || selectedScenario.id === 'PROCEDURAL_ARCHIPELAGO' ? 'Distribución libre' : board.seafarersSetup === 'VARIABLE' ? 'Montaje opcional' : 'Montaje inicial del reglamento'}.
                    {' '}El mar exterior al borde azul es decorativo.
                  </p>
                  {selectedScenario.id === 'THROUGH_THE_DESERT' && effectiveSeafarersSize === '4P' && (
                    <details className="text-[11px] text-stone-300">
                      <summary className="cursor-pointer text-sky-300">Ver montaje original del reglamento</summary>
                      <img src="/assets/scenarios/through_desert_4p_reference.webp" alt="Montaje original de A través del desierto para cuatro jugadores" className="mt-2 w-full rounded" />
                      <p className="mt-1">La esquina inferior derecha contiene el trigo 12 junto al mineral 6. En el tablero se sustituyen los desiertos por terrenos productivos.</p>
                    </details>
                  )}

                  {selectedScenario.id === 'WONDERS_OF_CATAN' && effectiveSeafarersSize === '5_6P' && <OriginalWonderCards />}
                  {/* Apartados detallados de Puntos de Victoria, Montaje variable y Fichas Catán */}
                  <div className="space-y-1.5 pt-2 border-t border-sky-500/20 text-[11px]">
                    <div className="text-stone-200">
                      <strong className="text-[#e5c26b] font-semibold">Puntos de victoria especiales.</strong>{' '}
                      {selectedScenario.specialVPRule}
                    </div>
                    <div className="text-stone-300">
                      <strong className="text-sky-300 font-semibold">Montaje variable.</strong>{' '}
                      {getVariableSetupDescription(selectedScenario.id, effectiveSeafarersSize)}
                    </div>
                    <div className="text-stone-400 text-[10px]">
                      <strong className="text-stone-300 font-semibold">Fichas Catán.</strong>{' '}
                      {selectedScenario.catanChitsCount[effectiveSeafarersSize] || 0} fichas asignadas para {effectiveSeafarersSize === '3P' ? '3' : effectiveSeafarersSize === '5_6P' ? '5–6' : '4'} jugadores.
                    </div>
                  </div>
                </div>
              );
            })() : hasCitiesKnights(config) ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2" aria-label="Modalidad de Ciudades y Caballeros">
                  {([{ mode: 'STANDARD_3_4', name: '3–4 jugadores' }, { mode: 'EXPANSION_5_6', name: '5–6 jugadores' }] as const).map(({ mode, name }) => (
                    <button
                      key={mode}
                      type="button"
                      disabled={!isHost}
                      aria-pressed={config.boardMode === mode}
                      onClick={() => handleBoardModeSelect(mode)}
                      className={`min-h-12 rounded-lg border p-3 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                        config.boardMode === mode
                          ? 'border-emerald-500/70 bg-[#12261b] text-emerald-100'
                          : 'border-[#33261b] bg-[#140e09] text-stone-400'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <CitiesKnightsOverview extended={config.boardMode === 'EXPANSION_5_6'}/>
                <label className="flex items-start gap-2 text-xs text-stone-300">
                  <input type="checkbox" disabled={!isHost} checked={!!config.citiesKnightsVoluntaryDefense} onChange={e => dispatchAction({ type: 'UPDATE_CONFIG', config: { citiesKnightsVoluntaryDefense: e.target.checked } })}/>
                  <span>Variante «doña Urraca». Permite elegir qué caballeros participan en cada defensa.</span>
                </label>
              </div>
            ) : hasBarbarians(config) ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2" aria-label="Modalidad de Mercaderes y Bárbaros">
                  {([{ mode: 'STANDARD_3_4', name: '2–4 jugadores' }, { mode: 'EXPANSION_5_6', name: '5–6 jugadores' }] as const).map(({ mode, name }) => (
                    <button
                      key={mode}
                      type="button"
                      disabled={!isHost}
                      aria-pressed={config.boardMode === mode}
                      onClick={() => handleBoardModeSelect(mode)}
                      className={`min-h-12 rounded-lg border p-3 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                        config.boardMode === mode
                          ? 'border-[#c89b3c] bg-[#2a1f14] text-amber-100'
                          : 'border-[#33261b] bg-[#140e09] text-stone-400'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {(() => {
                  const sc =
                    BARBARIANS_SCENARIOS.find((s) => s.id === config.barbariansScenario) ||
                    BARBARIANS_SCENARIOS[0];
                  return (
                    <div className="p-3 rounded-lg bg-[#221912] border border-[#c89b3c]/30 text-xs space-y-1.5">
                      <div className="font-bold text-[#e5c26b]">{sc.title}</div>
                      <p className="text-[11px] text-amber-100/90">{sc.specialVPRule}</p>
                      <ul className="list-disc pl-4 space-y-1 text-[10.5px] text-stone-300">
                        {sc.rulesSummary.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}
              </div>
            ) : hasExplorersPirates(config) ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2" aria-label="Modalidad de Piratas y Exploradores">
                  {([{ mode: 'STANDARD_3_4', name: '2–4 jugadores' }, { mode: 'EXPANSION_5_6', name: '5–6 jugadores' }] as const).map(({ mode, name }) => (
                    <button
                      key={mode}
                      type="button"
                      disabled={!isHost}
                      aria-pressed={config.boardMode === mode}
                      onClick={() => handleBoardModeSelect(mode)}
                      className={`min-h-12 rounded-lg border p-3 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                        config.boardMode === mode
                          ? 'border-cyan-400 bg-[#12303a] text-cyan-100'
                          : 'border-[#33261b] bg-[#140e09] text-stone-400'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {(() => {
                  const sc =
                    EXPLORERS_PIRATES_SCENARIOS.find(
                      (s) => s.id === config.explorersPiratesScenario
                    ) || EXPLORERS_PIRATES_SCENARIOS[0];
                  return (
                    <div className="p-3 rounded-lg bg-[#0e2027] border border-cyan-500/30 text-xs space-y-1.5">
                      <div className="font-bold text-cyan-200">{sc.title}</div>
                      <p className="text-[11px] text-cyan-100/90">{sc.specialVPRule}</p>
                      <ul className="list-disc pl-4 space-y-1 text-[10.5px] text-stone-300">
                        {sc.rulesSummary.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      mode: 'STANDARD_3_4',
                      label: 'Estándar (3–4 jugadores)',
                      desc: '19 hexágonos',
                    },
                    {
                      mode: 'CUSTOM',
                      label: 'Personalizado',
                      desc: 'Coloca losetas y puertos',
                    },
                    {
                      mode: 'EXPANSION_5_6',
                      label: 'Ampliado (5–6 jugadores)',
                      desc: '30 hexágonos',
                    },
                    {
                      mode: 'MEGA_RADIUS_3',
                      label: 'Gran isla',
                      desc: '37 hexágonos',
                    },
                  ] as const
                ).map((item) => {
                  const active = config.boardMode === item.mode;
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      disabled={!isHost}
                      onClick={() => handleBoardModeSelect(item.mode)}
                      className={`p-2.5 rounded-lg border text-left transition-colors duration-150 ${
                        active
                          ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-100'
                          : 'bg-[#140e09] border-[#33261b] text-stone-300 hover:border-[#4d3a2a]'
                      } ${!isHost ? 'opacity-75 cursor-default' : 'cursor-pointer'}`}
                    >
                      <div className="text-xs font-semibold">{item.label}</div>
                      <div className="text-[10px] text-stone-400 mt-0.5">{item.desc}</div>
                    </button>
                  );
                })}
              </div>
            )}

            {isHost && (
              <div className="pt-2 flex flex-col gap-2">
                {config.expansionModule === 'SEAFARERS' ||
                config.expansionModule === 'BARBARIANS' ||
                config.expansionModule === 'EXPLORERS_AND_PIRATES' ? (
                  <div className="flex items-center justify-between gap-2 text-xs text-stone-300 bg-[#140e09] px-3 py-2 rounded-lg border border-[#33261b]">
                    <span>Geografía del escenario</span>
                    <span className="text-[10px] font-medium text-amber-200 bg-[#261c14] px-2 py-0.5 rounded border border-[#c89b3c]/30">
                      {config.expansionModule === 'SEAFARERS'
                        ? 'Desiertos sustituidos por terrenos productivos'
                        : 'Definida por el escenario'}
                    </span>
                  </div>
                ) : (
                  <label className="flex items-center justify-between text-xs text-stone-200 bg-[#140e09] px-3 py-2 rounded-lg border border-[#33261b] cursor-pointer">
                    <span>Desierto en el centro</span>
                    <input
                      type="checkbox"
                      checked={config.desertInCenter !== false}
                      onChange={(e) =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { desertInCenter: e.target.checked },
                        })
                      }
                      className="accent-amber-500 w-4 h-4"
                    />
                  </label>
                )}

                <label className="flex items-center justify-between text-xs text-stone-300 bg-[#140e09] px-3 py-2 rounded-lg border border-[#33261b] cursor-pointer">
                  <span>{allowsAdjacentReds ? 'Oceanía permite 6 y 8 contiguos' : `Separar números 6 y 8 al generar${requiresSeparatedReds ? ' (regla del escenario)' : ''}`}</span>
                  <input
                    type="checkbox"
                    checked={requiresSeparatedReds || (!allowsAdjacentReds && config.preventAdjacentRedNumbers)}
                    disabled={!isHost || allowsAdjacentReds || requiresSeparatedReds}
                    onChange={(e) =>
                      dispatchAction({
                        type: 'UPDATE_CONFIG',
                        config: { preventAdjacentRedNumbers: e.target.checked },
                      })
                    }
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>

                <div className="flex gap-2">
                  {config.expansionModule === 'SEAFARERS' && (
                    <button
                      type="button"
                      onClick={() => dispatchAction({ type: 'GENERATE_BOARD', randomizeVariableSetup: false })}
                      className="py-2 px-3 rounded-lg bg-[#163447] hover:bg-[#1c4259] border border-sky-500/45 text-sky-100 text-xs font-semibold transition-colors duration-150 cursor-pointer"
                    >
                      Montaje inicial
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      dispatchAction({
                        type: 'GENERATE_BOARD',
                        preventAdjacentRedNumbers: config.preventAdjacentRedNumbers,
                        desertInCenter: config.expansionModule === 'SEAFARERS' ? false : (config.desertInCenter !== false),
                        randomizeVariableSetup: config.expansionModule === 'SEAFARERS' ? true : undefined,
                      })
                    }
                    className="flex-1 py-2 px-3 rounded-lg bg-[#261c14] hover:bg-[#33251a] border border-[#c89b3c]/35 text-stone-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                  >
                    <Dices className="w-4 h-4 text-[#c89b3c]" />
                    <span>
                      {config.expansionModule === 'SEAFARERS'
                        ? 'Regenerar escenario'
                        : 'Generar mapa aleatorio'}
                    </span>
                  </button>

                  {config.expansionModule !== 'SEAFARERS' &&
                    config.expansionModule !== 'BARBARIANS' &&
                    config.expansionModule !== 'EXPLORERS_AND_PIRATES' && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditorTool((prev) => ({ ...prev, active: !prev.active }))
                      }
                      className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors duration-150 cursor-pointer ${
                        editorTool.active
                          ? 'bg-[#163447] border-sky-400 text-sky-100'
                          : 'bg-[#231912] border-[#3a2c20] text-stone-200 hover:bg-[#312317]'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{editorTool.active ? 'Cerrar editor' : 'Editor libre'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* HOUSE RULES SECTION */}
          <section className="bg-[#1b140e] border border-[#c89b3c]/20 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#e5c26b] flex items-center gap-1.5">
                <Settings2 className="w-4 h-4 text-[#c89b3c]" />
                <span>Reglas de la casa</span>
              </h3>
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </div>

            {/* Variantes de Navegantes */}
            {config.expansionModule === 'SEAFARERS' && (
              <div className="p-3.5 rounded-xl bg-[#10202b] border border-[#245c7a]/50 space-y-3">
                <div className="flex items-center justify-between border-b border-sky-500/20 pb-2">
                  <span className="font-semibold text-xs text-sky-200">
                    Navegantes ·{' '}
                    {SEAFARERS_SCENARIOS.find((s) => s.id === config.seafarersScenario)?.title ||
                      'Rumbo a nuevas orillas'}
                  </span>
                  <span className="text-[10px] text-sky-200 font-semibold bg-[#163447] px-2 py-0.5 rounded border border-sky-500/35 tabular-nums">
                    Meta {config.victoryPointsTarget || 14} PV
                  </span>
                </div>

                <div className="text-xs font-semibold text-sky-200 flex items-center gap-1.5 pt-1">
                  <Wrench className="w-3.5 h-3.5 text-sky-300" />
                  <span>Reglas de Navegantes</span>
                </div>

                {/* Mover Barcos Abiertos */}
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-stone-200">
                    Reubicar barco de ruta abierta (1 por turno)
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersMoveShipAllowed: true },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        config.seafarersMoveShipAllowed !== false
                          ? 'bg-[#163447] border-sky-400 text-sky-100 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>Permitido (oficial)</div>
                      <div className="text-[10px] opacity-80">1 movimiento libre por turno</div>
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersMoveShipAllowed: false },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        config.seafarersMoveShipAllowed === false
                          ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>Rutas fijas</div>
                      <div className="text-[10px] opacity-80">No se pueden mover</div>
                    </button>
                  </div>
                </div>

                {/* Conexión Carretera - Barco en Costa */}
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-stone-200">
                    Continuidad de gran ruta en la costa
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersCoastConnection: 'REQUIRE_SETTLEMENT' },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        config.seafarersCoastConnection !== 'FREE_CONNECTION'
                          ? 'bg-[#163447] border-sky-400 text-sky-100 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>Requiere poblado (oficial)</div>
                      <div className="text-[10px] opacity-80">Edificio propio en costa</div>
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersCoastConnection: 'FREE_CONNECTION' },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        config.seafarersCoastConnection === 'FREE_CONNECTION'
                          ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>Conexión directa</div>
                      <div className="text-[10px] opacity-80">Enlazan sin poblado</div>
                    </button>
                  </div>
                </div>

                {/* Barco Pirata */}
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-stone-200">
                    Barco pirata
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersPirateMode: 'ACTIVE' },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        config.seafarersPirateMode !== 'PACIFIC_NO_PIRATE'
                          ? 'bg-[#163447] border-sky-400 text-sky-100 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>Pirata activo (oficial)</div>
                      <div className="text-[10px] opacity-80">Roba y bloquea en mar</div>
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersPirateMode: 'PACIFIC_NO_PIRATE' },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        config.seafarersPirateMode === 'PACIFIC_NO_PIRATE'
                          ? 'bg-[#12261b] border-emerald-500/70 text-emerald-200 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>Modo pacífico</div>
                      <div className="text-[10px] opacity-80">Solo ladrón en tierra</div>
                    </button>
                  </div>
                </div>

                {/* Puntos de Descubrimiento */}
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-stone-200">
                    Puntos por descubrimiento insular
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersDiscoveryVPMode: 'STANDARD_2VP' },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        (config.seafarersDiscoveryVPMode || 'STANDARD_2VP') === 'STANDARD_2VP'
                          ? 'bg-[#163447] border-sky-400 text-sky-100 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>+2 PV (oficial)</div>
                      <div className="text-[10px] opacity-80">Por isla exterior</div>
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersDiscoveryVPMode: 'PROGRESSIVE' },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        config.seafarersDiscoveryVPMode === 'PROGRESSIVE'
                          ? 'bg-[#163447] border-sky-400 text-sky-100 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>Progresivo</div>
                      <div className="text-[10px] opacity-80">+2 PV 1.ª, +1 PV sig.</div>
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersDiscoveryVPMode: 'DISABLED' },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        config.seafarersDiscoveryVPMode === 'DISABLED'
                          ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>Desactivado</div>
                      <div className="text-[10px] opacity-80">Sin PV extra</div>
                    </button>
                  </div>
                </div>

                {/* Barcos en Preparación */}
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-stone-200">
                    Barcos en preparación inicial
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersSetupShipRule: 'ANY_ROUND' },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        config.seafarersSetupShipRule !== 'ROUND_2_ONLY'
                          ? 'bg-[#163447] border-sky-400 text-sky-100 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>Cualquier ronda (oficial)</div>
                      <div className="text-[10px] opacity-80">Ronda 1 o 2 en costa</div>
                    </button>
                    <button
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { seafarersSetupShipRule: 'ROUND_2_ONLY' },
                        })
                      }
                      className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        config.seafarersSetupShipRule === 'ROUND_2_ONLY'
                          ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                          : 'bg-[#140e09] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <div>Solo 2.ª ronda</div>
                      <div className="text-[10px] opacity-80">Ronda 1 exige carretera</div>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Regla: Desierto en el Centro (solo para Base y Ciudades y Caballeros) */}
            {config.expansionModule !== 'BARBARIANS' &&
              config.expansionModule !== 'EXPLORERS_AND_PIRATES' && (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-stone-200">
                Desierto en el centro
              </span>
              {config.expansionModule === 'SEAFARERS' ? (
                <div className="p-2.5 rounded-lg bg-[#140e09] border border-[#33261b] text-xs text-stone-300">
                  En Navegantes la posición de los terrenos y ríos de oro la fija cada escenario.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      dispatchAction({
                        type: 'UPDATE_CONFIG',
                        config: { desertInCenter: true },
                      })
                    }
                    className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                      config.desertInCenter !== false
                        ? 'bg-[#12261b] border-emerald-500/70 text-emerald-200 font-semibold'
                        : 'bg-[#140e09] border-[#33261b] text-stone-400'
                    }`}
                  >
                    <div>Activado</div>
                    <div className="text-[10px] opacity-80">Fijo en el centro con el ladrón</div>
                  </button>
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      dispatchAction({
                        type: 'UPDATE_CONFIG',
                        config: { desertInCenter: false },
                      })
                    }
                    className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                      config.desertInCenter === false
                        ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                        : 'bg-[#140e09] border-[#33261b] text-stone-400'
                    }`}
                  >
                    <div>Posición aleatoria</div>
                    <div className="text-[10px] opacity-80">El desierto se mezcla en el mapa</div>
                  </button>
                </div>
              )}
            </div>
            )}

            {/* Condición de victoria */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="block text-xs font-semibold text-stone-200">
                  Condición de victoria
                </span>
                {config.expansionModule === 'SEAFARERS' && (
                  <span className="text-[10px] text-[#e5c26b] font-medium">
                    Oficial 13 PV
                  </span>
                )}
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {(config.expansionModule === 'SEAFARERS'
                  ? [10, 12, 13, 14, 15, 16, 17]
                  : config.expansionModule === 'EXPLORERS_AND_PIRATES'
                  ? [8, 12, 15, 17]
                  : config.expansionModule === 'BARBARIANS'
                  ? [10, 11, 12, 13, 14]
                  : hasCitiesKnights(config)
                  ? [13]
                  : [9, 10, 11, 12, 15]
                ).map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      dispatchAction({
                        type: 'UPDATE_CONFIG',
                        config: { victoryPointsTarget: pts },
                      })
                    }
                    className={`py-2 min-h-[38px] rounded-lg border text-xs font-semibold tabular-nums transition-colors duration-150 ${
                      config.victoryPointsTarget === pts
                        ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200'
                        : 'bg-[#140e09] border-[#33261b] text-stone-400'
                    }`}
                  >
                    {pts} PV
                  </button>
                ))}
              </div>
            </div>

            {/* Tiempo de turno */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-stone-200">
                Tiempo de turno
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {(
                  [
                    { val: 30, label: '30s' },
                    { val: 60, label: '60s' },
                    { val: 90, label: '90s' },
                    { val: 120, label: '120s' },
                    { val: null, label: 'Infinito' },
                  ] as const
                ).map((item) => (
                  <button
                    key={String(item.val)}
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      dispatchAction({
                        type: 'UPDATE_CONFIG',
                        config: { turnTimerSeconds: item.val },
                      })
                    }
                    className={`py-2 rounded-lg border text-[11px] font-semibold transition-colors duration-150 ${
                      config.turnTimerSeconds === item.val
                        ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200'
                        : 'bg-[#140e09] border-[#33261b] text-stone-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Distancia entre casas */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-stone-200">
                Distancia entre casas
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { minSettlementDistance: 2 },
                    })
                  }
                  className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                    config.minSettlementDistance === 2
                      ? 'bg-[#12261b] border-emerald-500/70 text-emerald-200 font-semibold'
                      : 'bg-[#140e09] border-[#33261b] text-stone-400'
                  }`}
                >
                  <div>Estándar (2 aristas)</div>
                  <div className="text-[10px] opacity-80">1 vértice vacío entre casas</div>
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { minSettlementDistance: 1 },
                    })
                  }
                  className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                    config.minSettlementDistance === 1
                      ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                      : 'bg-[#140e09] border-[#33261b] text-stone-400'
                  }`}
                >
                  <div>Reducida (1 arista)</div>
                  <div className="text-[10px] opacity-80">Adyacentes con carretera propia</div>
                </button>
              </div>
            </div>

            {/* Uso inmediato de cartas de desarrollo */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-stone-200">
                Uso inmediato de cartas de desarrollo
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { allowInstantDevCards: false },
                    })
                  }
                  className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                    !config.allowInstantDevCards
                      ? 'bg-[#12261b] border-emerald-500/70 text-emerald-200 font-semibold'
                      : 'bg-[#140e09] border-[#33261b] text-stone-400'
                  }`}
                >
                  <div>Turno siguiente (oficial)</div>
                  <div className="text-[10px] opacity-80">Se bloquea en el turno de compra</div>
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { allowInstantDevCards: true },
                    })
                  }
                  className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                    config.allowInstantDevCards
                      ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                      : 'bg-[#140e09] border-[#33261b] text-stone-400'
                  }`}
                >
                  <div>Uso inmediato</div>
                  <div className="text-[10px] opacity-80">Jugables en el mismo turno de compra</div>
                </button>
              </div>
            </div>

            {/* Cartas de desarrollo por turno */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-stone-200">
                Cartas de desarrollo por turno
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { maxOneDevCardPerTurn: false },
                    })
                  }
                  className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                    !config.maxOneDevCardPerTurn
                      ? 'bg-[#12261b] border-emerald-500/70 text-emerald-200 font-semibold'
                      : 'bg-[#140e09] border-[#33261b] text-stone-400'
                  }`}
                >
                  <div>Sin límite</div>
                  <div className="text-[10px] opacity-80">Juega las cartas que quieras</div>
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { maxOneDevCardPerTurn: true },
                    })
                  }
                  className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                    config.maxOneDevCardPerTurn
                      ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                      : 'bg-[#140e09] border-[#33261b] text-stone-400'
                  }`}
                >
                  <div>Máximo 1 por turno</div>
                  <div className="text-[10px] opacity-80">Una sola carta de desarrollo cada turno</div>
                </button>
              </div>
            </div>

            {/* Recursos de las casas iniciales */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-stone-200">
                Recursos de las casas iniciales
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { initialSettlementsGiveResources: true },
                    })
                  }
                  className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                    config.initialSettlementsGiveResources !== false
                      ? 'bg-[#12261b] border-emerald-500/70 text-emerald-200 font-semibold'
                      : 'bg-[#140e09] border-[#33261b] text-stone-400'
                  }`}
                >
                  <div>Con recursos</div>
                  <div className="text-[10px] opacity-80">Las 2 casas iniciales producen recursos</div>
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { initialSettlementsGiveResources: false },
                    })
                  }
                  className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                    config.initialSettlementsGiveResources === false
                      ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                      : 'bg-[#140e09] border-[#33261b] text-stone-400'
                  }`}
                >
                  <div>Sin recursos iniciales</div>
                  <div className="text-[10px] opacity-80">Las casas iniciales no dan recursos</div>
                </button>
              </div>
            </div>

            {/* Acciones por turno */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-stone-200">
                Acciones por turno
              </span>
              <div className="space-y-1.5">
                {(
                  [
                    {
                      id: 'LEVEL_1_FREE',
                      title: 'Nivel 1 libre',
                      desc: 'Tirar dados, construir y comerciar sin límite.',
                      activeClass: 'bg-[#12261b] border-emerald-500/70 text-emerald-200 font-semibold',
                    },
                    {
                      id: 'LEVEL_2_LIMITED',
                      title: 'Nivel 2 limitado',
                      desc: 'Tirar dados, máximo 1 construcción y máximo 1 comercio o quema.',
                      activeClass: 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold',
                    },
                    {
                      id: 'LEVEL_3_STRICT',
                      title: 'Nivel 3 estricto',
                      desc: 'Tras tirar los dados eliges construir o comerciar, nunca ambos.',
                      activeClass: 'bg-[#2e1417] border-rose-500/70 text-rose-200 font-semibold',
                    },
                  ] as const
                ).map((lvl) => {
                  const isSelected = (config.turnActionRestriction || 'LEVEL_1_FREE') === lvl.id;
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() =>
                        dispatchAction({
                          type: 'UPDATE_CONFIG',
                          config: { turnActionRestriction: lvl.id },
                        })
                      }
                      className={`w-full p-2.5 rounded-lg border text-left text-xs transition-colors duration-150 ${
                        isSelected
                          ? lvl.activeClass
                          : 'bg-[#140e09] border-[#33261b] text-stone-400 hover:border-[#4d3a2a]'
                      } ${!isHost ? 'cursor-default' : 'cursor-pointer'}`}
                    >
                      <div>{lvl.title}</div>
                      <div className="text-[10px] opacity-85 mt-0.5">{lvl.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Descarte con el 7 */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-stone-200">
                Descarte con el 7 (&gt;7 cartas)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { robberDiscardMode: 'MANUAL' },
                    })
                  }
                  className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                    config.robberDiscardMode === 'MANUAL'
                      ? 'bg-[#12261b] border-emerald-500/70 text-emerald-200 font-semibold'
                      : 'bg-[#140e09] border-[#33261b] text-stone-400'
                  }`}
                >
                  <div>Manual (estándar)</div>
                  <div className="text-[10px] opacity-80">El jugador elige qué mitad descartar</div>
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    dispatchAction({
                      type: 'UPDATE_CONFIG',
                      config: { robberDiscardMode: 'RANDOM' },
                    })
                  }
                  className={`p-2 rounded-lg border text-left text-xs transition-colors duration-150 ${
                    config.robberDiscardMode === 'RANDOM'
                      ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                      : 'bg-[#140e09] border-[#33261b] text-stone-400'
                  }`}
                >
                  <div>Automático al azar</div>
                  <div className="text-[10px] opacity-80">Se descarta la mitad al azar</div>
                </button>
              </div>
            </div>

            {/* Animaciones simplificadas */}
            <div className="space-y-1.5 pt-2 border-t border-[#2b2017]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-stone-200">
                    Animaciones simplificadas
                  </div>
                  <div className="text-[10px] text-stone-400">
                    Reduce los efectos visuales y fija el tablero centrado.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={lowEndPcMode}
                  aria-label="Activar animaciones simplificadas"
                  onClick={() => setLowEndPcMode(!lowEndPcMode)}
                  className={`relative w-12 h-6 rounded-full transition-colors duration-150 cursor-pointer shrink-0 ${
                    lowEndPcMode ? 'bg-emerald-600' : 'bg-[#3a2c20]'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white shadow transform transition-transform duration-150 ${
                      lowEndPcMode ? 'translate-x-7' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Interactive Board Preview & Custom Board Builder */}
        <div className="room-lobby-board lg:col-span-7 xl:col-span-8 relative flex flex-col h-full overflow-hidden">
          {isHost && editorTool.active && (
            <div className="bg-[#18110c] border-b border-[#c89b3c]/25 p-3 flex flex-wrap items-center gap-3 z-20 shadow-lg">
              <span className="text-xs font-semibold text-[#e5c26b] flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5" />
                <span>Editor de tablero</span>
              </span>

              <div className="flex items-center gap-1 bg-[#110c08] p-1 rounded-lg border border-[#33261b]">
                {(
                  [
                    { id: 'SWAP', label: 'Intercambiar 2 hex' },
                    { id: 'PAINT_TERRAIN', label: 'Pintar terreno' },
                    { id: 'SET_NUMBER', label: 'Asignar número' },
                    { id: 'SET_PORT', label: 'Editar puertos' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setEditorTool((prev) => ({ ...prev, mode: tab.id }))}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                      editorTool.mode === tab.id
                        ? 'bg-[#245c7a] text-white'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {editorTool.mode === 'PAINT_TERRAIN' && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(['WOOD', 'BRICK', 'SHEEP', 'WHEAT', 'ORE', 'DESERT'] as TerrainType[]).map(
                    (t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          setEditorTool((prev) => ({ ...prev, selectedTerrain: t }))
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                          editorTool.selectedTerrain === t
                            ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200'
                            : 'bg-[#140e09] border-[#33261b] text-stone-300'
                        }`}
                      >
                        <img
                          src={TILE_TEXTURE_PATHS[t]}
                          alt={TERRAIN_META[t].name}
                          className="w-4 h-4 rounded-sm object-cover border border-white/25"
                        />
                        <span>{TERRAIN_META[t].name.split(' ')[0]}</span>
                      </button>
                    )
                  )}
                </div>
              )}

              {editorTool.mode === 'SET_NUMBER' && (
                <div className="flex items-center gap-1 flex-wrap">
                  {[2, 3, 4, 5, 6, 8, 9, 10, 11, 12].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() =>
                        setEditorTool((prev) => ({ ...prev, selectedNumber: num }))
                      }
                      className={`w-7 h-7 rounded-lg text-xs font-bold border transition-colors duration-150 cursor-pointer ${
                        editorTool.selectedNumber === num
                          ? 'bg-[#c89b3c] border-[#e5c26b] text-[#110c08]'
                          : num === 6 || num === 8
                          ? 'bg-[#2e1417] border-red-500/40 text-red-300'
                          : 'bg-[#140e09] border-[#33261b] text-stone-300'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              )}

              {editorTool.mode === 'SET_PORT' && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      setEditorTool((prev) => ({ ...prev, selectedPort: 'GENERIC' }))
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                      editorTool.selectedPort === 'GENERIC'
                        ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200'
                        : 'bg-[#140e09] border-[#33261b] text-stone-300'
                    }`}
                  >
                    3:1 general
                  </button>
                  {ALL_RESOURCES.map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() =>
                        setEditorTool((prev) => ({ ...prev, selectedPort: res }))
                      }
                      className={`px-2 py-1 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                        editorTool.selectedPort === res
                          ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200'
                          : 'bg-[#140e09] border-[#33261b] text-stone-300'
                      }`}
                    >
                      <ResourceIcon resource={res} size={14} />
                      <span>2:1</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setEditorTool((prev) => ({ ...prev, selectedPort: null }))
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                      editorTool.selectedPort === null
                        ? 'bg-[#2e1417] border-red-500/60 text-red-200'
                        : 'bg-[#140e09] border-[#33261b] text-stone-400'
                    }`}
                  >
                    Quitar puerto
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex-1 relative">
            <HexBoardSVG
              board={board}
              players={players}
              lowEndPcMode={lowEndPcMode}
              barbarians={gameState.barbarians}
              explorersPirates={gameState.explorersPirates}
              editorTool={isHost ? editorTool : undefined}
              onCustomSwapHexes={(hexIdA, hexIdB) =>
                dispatchAction({ type: 'CUSTOM_SWAP_HEXES', hexIdA, hexIdB })
              }
              onCustomSetTerrain={(hexId, terrain) =>
                dispatchAction({ type: 'CUSTOM_SET_HEX_TERRAIN', hexId, terrain })
              }
              onCustomSetNumber={(hexId, numberToken) =>
                dispatchAction({ type: 'CUSTOM_SET_HEX_NUMBER', hexId, numberToken })
              }
              onCustomSetPort={(edgeId, portType) =>
                dispatchAction({ type: 'CUSTOM_SET_PORT', edgeId, portType })
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
};
