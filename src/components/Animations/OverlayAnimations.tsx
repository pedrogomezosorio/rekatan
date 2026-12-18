import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShieldAlert, Swords, X } from 'lucide-react';
import {
  DiscardAnimationEvent,
  GameState,
  ResourceFlightEvent,
  ResourceType,
  RobberStealEvent,
} from '../../shared/types';
import type { EventDie, ImprovementBranch } from '../../shared/citiesKnightsTypes';
import { BRANCH_META, PROGRESS_CARDS } from '../../shared/citiesKnightsConfig';
import {
  CARD_BACK_PATHS,
  DEV_CARD_IMAGE_PATHS,
  PLAYER_COLORS,
  PROGRESS_BACK_IMAGE_PATHS,
  PROGRESS_CARD_IMAGE_PATHS,
  RESOURCE_CARD_PATHS,
  RESOURCE_META,
  TERRAIN_META,
} from '../../shared/constants';
import { ResourceIcon } from '../UI/ResourceIcon';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';

interface OverlayAnimationsProps {
  gameState: GameState;
  currentPlayerId: string;
  lowEndPcMode?: boolean;
}

interface PositionedResourceFlight extends ResourceFlightEvent {
  instanceKey: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

interface CentralAlertPayload {
  id: string;
  kind:
    | 'KNIGHT_PLAYED'
    | 'MONOPOLY_PLAYED'
    | 'YEAR_OF_PLENTY_PLAYED'
    | 'ROAD_BUILDING_PLAYED'
    | 'PROGRESS_CARD_PLAYED'
    | 'ROBBER_ON_MY_HEX';
  branch?: ImprovementBranch;
  title: string;
  subtitle: string;
  actorName?: string;
  cardImage?: string;
  resources?: ResourceType[];
}

interface DevCardFlight {
  id: string;
  buyerPlayerId: string;
  buyerPlayerName: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  cardImage?: string;
  cardLabel?: string;
}

const DICE_EVENT_CANDIDATES: EventDie[] = [
  'BARBARIAN',
  'BARBARIAN',
  'BARBARIAN',
  'SCIENCE',
  'POLITICS',
  'TRADE',
];

function randomDieExcept(prev: number): number {
  const candidates = [1, 2, 3, 4, 5, 6].filter((n) => n !== prev);
  return candidates[Math.floor(Math.random() * candidates.length)] || 1;
}

function resolveDeckScreenCenter(): { x: number; y: number } {
  const el = document.getElementById('tabletop-devcard-deck');
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  return { x: vw - 80, y: 130 };
}

function resolveHexScreenCenter(
  hexId: string,
  gameState: GameState
): { x: number; y: number } {
  const el = document.getElementById(`board-hex-${hexId}`);
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }
  const hex = gameState.board.hexes[hexId];
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  if (hex) {
    return {
      x: vw * 0.42 + (hex.center.x / 960) * (vw * 0.48),
      y: vh * 0.46 + (hex.center.y / 840) * (vh * 0.54),
    };
  }
  return { x: vw * 0.42, y: vh * 0.46 };
}

interface DiceRollStage {
  stage: 'SPINNING' | 'LANDED';
  displayDice: [number, number];
  finalDice: [number, number];
  displayEventDie?: EventDie;
  finalEventDie?: EventDie;
  isSeven: boolean;
  totalSum: number;
  rollerName?: string;
  rollerColor?: string;
  isOtherPlayerRoll: boolean;
}

function resolvePlayerCasilleroCenter(
  playerId: string,
  gameState: GameState
): { x: number; y: number } {
  const el =
    document.getElementById(`player-casillero-${playerId}`) ||
    document.getElementById(`right-player-card-${playerId}`);
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const isOffscreen = typeof window !== 'undefined' && rect.left >= window.innerWidth;
      if (!isOffscreen) {
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      }
    }
  }
  const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const idx = Math.max(
    0,
    gameState.players.findIndex((p) => p.id === playerId)
  );
  if (isTouch) {
    const isCompact = gameState.players.length > 4;
    const cardHeight = isCompact ? 44 : 88;
    const startY = isCompact ? 65 : 75;
    return {
      x: vw - 165,
      y: startY + idx * cardHeight,
    };
  }
  return {
    x: vw - 150,
    y: 110 + idx * 95,
  };
}

export const OverlayAnimations: React.FC<OverlayAnimationsProps> = ({
  gameState,
  currentPlayerId,
  lowEndPcMode = false,
}) => {
  const isMobile = useIsMobileViewport();
  const [activeDiceStage, setActiveDiceStage] = useState<DiceRollStage | null>(null);
  const [activeFlightItems, setActiveFlightItems] = useState<PositionedResourceFlight[]>([]);
  const [activeDevCardFlights, setActiveDevCardFlights] = useState<DevCardFlight[]>([]);
  const [centralAlertQueue, setCentralAlertQueue] = useState<CentralAlertPayload[]>([]);
  const [activeDiscards, setActiveDiscards] = useState<DiscardAnimationEvent[]>([]);
  const [activeSteal, setActiveSteal] = useState<RobberStealEvent | null>(null);

  const centralAlert = centralAlertQueue[0] || null;
  const enqueueCentralAlert = (alert: CentralAlertPayload) => {
    setCentralAlertQueue((prev) => [...prev, alert]);
  };

  const lastSeenNonceRef = useRef<number>(0);
  const lastAnimatedDiceTurnRef = useRef<number>(-1);
  const sequenceRunIdRef = useRef<number>(0);
  const latestGameStateRef = useRef<GameState>(gameState);
  const activeTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const scheduleTimeout = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      activeTimersRef.current.delete(id);
      fn();
    }, ms);
    activeTimersRef.current.add(id);
    return id;
  };

  useEffect(() => {
    return () => {
      sequenceRunIdRef.current += 1;
      for (const t of activeTimersRef.current) clearTimeout(t);
      activeTimersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    latestGameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    const ev = gameState.lastEvent;
    if (!ev || ev.nonce === lastSeenNonceRef.current) return;
    lastSeenNonceRef.current = ev.nonce;

    const isOrderPhase = gameState.phase === 'ORDER_ROLL';

    // 1. Extra-Large Slow Center Dice Roll (1.0s spinning + 2.0s landed) on ANY main-game dice roll
    // Only spin once per turnNumber so resolving CK_CHOICE (e.g. city loss after barbarians) does not repeat the dice roll!
    const hasMainGameDice =
      Boolean(ev.dice) &&
      !isOrderPhase &&
      (ev.type === 'DICE_ROLLED' ||
        ev.type === 'RESOURCES_PRODUCED' ||
        ev.type === 'ROBBER_DISCARDED');

    const shouldSpinDice =
      hasMainGameDice &&
      Boolean(ev.dice) &&
      lastAnimatedDiceTurnRef.current !== gameState.turn.turnNumber;

    if (shouldSpinDice && ev.dice) {
      lastAnimatedDiceTurnRef.current = gameState.turn.turnNumber;
      const finalDice = ev.dice;
      const isSeven = finalDice[0] + finalDice[1] === 7;
      const totalSum = finalDice[0] + finalDice[1];
      const finalEventDie = ev.eventDie ?? gameState.citiesKnights?.eventDie ?? undefined;
      const rollerPlayer = gameState.players.find((p) => p.id === gameState.turn.activePlayerId);
      const isOtherPlayerRoll = Boolean(
        rollerPlayer && rollerPlayer.id !== currentPlayerId
      );

      setActiveDiceStage({
        stage: lowEndPcMode ? 'LANDED' : 'SPINNING',
        displayDice: lowEndPcMode
          ? finalDice
          : [
              Math.floor(Math.random() * 6) + 1,
              Math.floor(Math.random() * 6) + 1,
            ],
        displayEventDie: finalEventDie
          ? lowEndPcMode
            ? finalEventDie
            : DICE_EVENT_CANDIDATES[Math.floor(Math.random() * DICE_EVENT_CANDIDATES.length)]
          : undefined,
        finalDice,
        finalEventDie,
        isSeven,
        totalSum,
        rollerName: rollerPlayer?.name,
        rollerColor: rollerPlayer ? PLAYER_COLORS[rollerPlayer.color]?.primary : undefined,
        isOtherPlayerRoll,
      });
    }

    // 2. Central Critical Alerts:
    // Case A: Someone plays any Development Card (Knight, Monopoly, Year of Plenty / Progreso, Road Building)
    if (ev.type === 'DEV_CARD_PLAYED' && ev.devCardType) {
      const actorName =
        ev.devCardPlayerName ||
        gameState.players.find((p) => p.id === ev.devCardPlayerId)?.name ||
        'Un jugador';

      if (ev.devCardType === 'KNIGHT') {
        enqueueCentralAlert({
          id: `ALERT_KNIGHT_${ev.nonce}`,
          kind: 'KNIGHT_PLAYED',
          title: 'Caballero en juego',
          subtitle: `${actorName} ha jugado un caballero y mueve al ladrón.`,
          actorName,
          cardImage: DEV_CARD_IMAGE_PATHS.KNIGHT,
        });
      } else if (ev.devCardType === 'MONOPOLY' && ev.monopolyResource) {
        const resName = RESOURCE_META[ev.monopolyResource].name;
        const stolenCount = ev.monopolyTotalClaimed ?? 0;
        enqueueCentralAlert({
          id: `ALERT_MONOPOLY_${ev.nonce}`,
          kind: 'MONOPOLY_PLAYED',
          title: 'Monopolio',
          subtitle: `${actorName} ha reclamado ${resName} (${stolenCount} carta${
            stolenCount === 1 ? '' : 's'
          }).`,
          actorName,
          cardImage: DEV_CARD_IMAGE_PATHS.MONOPOLY,
          resources: [ev.monopolyResource],
        });
      } else if (
        ev.devCardType === 'YEAR_OF_PLENTY' &&
        ev.yearOfPlentyResources &&
        ev.yearOfPlentyResources.length === 2
      ) {
        const [r1, r2] = ev.yearOfPlentyResources;
        enqueueCentralAlert({
          id: `ALERT_PLENTY_${ev.nonce}`,
          kind: 'YEAR_OF_PLENTY_PLAYED',
          title: 'Año de la abundancia',
          subtitle: `${actorName} ha tomado ${RESOURCE_META[r1].name} y ${RESOURCE_META[r2].name}.`,
          actorName,
          cardImage: DEV_CARD_IMAGE_PATHS.YEAR_OF_PLENTY,
          resources: [r1, r2],
        });
      } else if (ev.devCardType === 'ROAD_BUILDING') {
        enqueueCentralAlert({
          id: `ALERT_ROADS_${ev.nonce}`,
          kind: 'ROAD_BUILDING_PLAYED',
          title: 'Construcción de carreteras',
          subtitle: `${actorName} puede colocar hasta 2 carreteras gratis.`,
          actorName,
          cardImage: DEV_CARD_IMAGE_PATHS.ROAD_BUILDING,
        });
      }
    }

    // Case A2: Someone plays a Cities & Knights Progress Card (Science = Green, Politics = Blue, Trade = Yellow)
    if (ev.progressCardType) {
      const meta = PROGRESS_CARDS[ev.progressCardType];
      if (meta) {
        const actorName =
          ev.actorPlayerName ||
          gameState.players.find((p) => p.id === ev.actorPlayerId)?.name ||
          'Un jugador';
        enqueueCentralAlert({
          id: `ALERT_PROGRESS_${ev.nonce}_${ev.progressCardType}`,
          kind: 'PROGRESS_CARD_PLAYED',
          branch: meta.branch,
          title: meta.name,
          subtitle: `${actorName}: ${meta.description}`,
          actorName,
          cardImage: PROGRESS_CARD_IMAGE_PATHS[ev.progressCardType],
        });
      }
    }

    // Case B: Someone places (or keeps) the Robber on one of the local player's terrains
    if (
      ev.robberTargetHexId &&
      ev.robberAffectedPlayerIds &&
      ev.robberAffectedPlayerIds.includes(currentPlayerId)
    ) {
      const mover = gameState.players.find((p) => p.id === ev.robberMovedByPlayerId);
      const targetHex = ev.robberTargetHexId ? gameState.board.hexes[ev.robberTargetHexId] : undefined;
      let terrainLabel = 'tu terreno';
      if (targetHex && targetHex.terrain !== 'DESERT' && targetHex.terrain !== 'SEA') {
        const meta = (RESOURCE_META as Record<string, { terrainName?: string; name?: string }>)[targetHex.terrain]
          || (TERRAIN_META as Record<string, { terrainName?: string; name?: string }>)[targetHex.terrain];
        terrainLabel = meta ? `${meta.terrainName || meta.name} (${targetHex.numberToken || ''})` : 'tu terreno';
      }

      enqueueCentralAlert({
        id: `ALERT_ROBBER_${ev.nonce}`,
        kind: 'ROBBER_ON_MY_HEX',
        title: 'El ladrón bloquea tu terreno',
        subtitle: mover
          ? `${mover.name} ha colocado el ladrón sobre tu hexágono de ${terrainLabel}.`
          : `Tu hexágono de ${terrainLabel} ha sido bloqueado por el ladrón.`,
        actorName: mover?.name,
      });
    }

    // 3. Fast Simultaneous Card Flights from Hexes to Player Casilleros (Desktop/Tablet, non-lite)
    // Player-grouped production breakdown is displayed cleanly by GameScreen's non-overlapping TurnProductionBanner.
    if (!isMobile && ev.flights && ev.flights.length > 0) {
      const perfTier =
        typeof document !== 'undefined'
          ? (document.documentElement.dataset.perfTier as 'full' | 'balanced' | 'lite' | undefined)
          : undefined;
      const effectiveLite = lowEndPcMode || perfTier === 'lite';

      if (!effectiveLite) {
        const flightsToRun = ev.flights.slice(0, 6);
        const waitForDiceMs = shouldSpinDice ? 1560 : 80;
        const runId = ++sequenceRunIdRef.current;

        scheduleTimeout(() => {
          if (sequenceRunIdRef.current !== runId) return;
          const liveState = latestGameStateRef.current;
          const batch: PositionedResourceFlight[] = flightsToRun.map((flight, i) => {
            const origin = resolveHexScreenCenter(flight.hexId, liveState);
            const target = resolvePlayerCasilleroCenter(flight.playerId, liveState);
            return {
              ...flight,
              instanceKey: `${flight.id}_${ev.nonce}_${i}`,
              startX: origin.x,
              startY: origin.y,
              endX: target.x,
              endY: target.y,
            };
          });
          setActiveFlightItems((prev) => [...prev, ...batch]);
          scheduleTimeout(() => {
            const keys = new Set(batch.map((b) => b.instanceKey));
            setActiveFlightItems((prev) => prev.filter((item) => !keys.has(item.instanceKey)));
          }, 760);
        }, waitForDiceMs);
      }
    }

    // 4. Robber Discard Loss Animation
    if (ev.discards && ev.discards.length > 0) {
      setActiveDiscards(ev.discards);
    }

    // 5. Card Steal Notification
    if (ev.steal) {
      setActiveSteal(ev.steal);
    }

    // 6. Development / Progress Card Purchase/Draw Sliding & Spinning Flight Animation (Desktop/Tablet only)
    const progressList =
      ev.progressFlights && ev.progressFlights.length > 0
        ? ev.progressFlights
        : ev.progressFlight
        ? [ev.progressFlight]
        : [];

    if (!isMobile && progressList.length > 0) {
      const waitMs = shouldSpinDice ? 1600 : 100;
      progressList.forEach((pf, idx) => {
        scheduleTimeout(() => {
          const liveState = latestGameStateRef.current;
          const origin = resolveDeckScreenCenter();
          const target = resolvePlayerCasilleroCenter(pf.playerId, liveState);
          const buyerName =
            liveState.players.find((p) => p.id === pf.playerId)?.name || 'Jugador';
          const flightId = `PROG_FLIGHT_${ev.nonce}_${pf.playerId}_${idx}_${Date.now()}`;
          const cardImage = pf.branch
            ? PROGRESS_BACK_IMAGE_PATHS[pf.branch]
            : CARD_BACK_PATHS.development;
          const branchLabel = pf.branch ? BRANCH_META[pf.branch].name : 'Progreso';
          const cardLabel =
            pf.playerId === currentPlayerId && pf.cardName
              ? `${branchLabel}: ${pf.cardName}`
              : `Carta de ${branchLabel}`;

          setActiveDevCardFlights((prev) => [
            ...prev,
            {
              id: flightId,
              buyerPlayerId: pf.playerId,
              buyerPlayerName: buyerName,
              startX: origin.x,
              startY: origin.y,
              endX: target.x,
              endY: target.y,
              cardImage,
              cardLabel,
            },
          ]);

          scheduleTimeout(() => {
            setActiveDevCardFlights((prev) => prev.filter((f) => f.id !== flightId));
          }, 2600);
        }, waitMs + idx * 550);
      });
    } else if (!isMobile && ev.type === 'DEV_CARD_BOUGHT' && ev.buyerPlayerId) {
      const liveState = latestGameStateRef.current;
      const buyerId = ev.buyerPlayerId;
      const origin = resolveDeckScreenCenter();
      const target = resolvePlayerCasilleroCenter(buyerId, liveState);
      const buyerName =
        ev.buyerPlayerName ||
        liveState.players.find((p) => p.id === buyerId)?.name ||
        'Jugador';
      const flightId = `DEV_FLIGHT_${ev.nonce}_${Date.now()}`;

      setActiveDevCardFlights((prev) => [
        ...prev,
        {
          id: flightId,
          buyerPlayerId: buyerId,
          buyerPlayerName: buyerName,
          startX: origin.x,
          startY: origin.y,
          endX: target.x,
          endY: target.y,
          cardImage: CARD_BACK_PATHS.development,
          cardLabel: 'Carta de Desarrollo',
        },
      ]);

      scheduleTimeout(() => {
        setActiveDevCardFlights((prev) => prev.filter((f) => f.id !== flightId));
      }, 2600);
    }
  }, [gameState.lastEvent, gameState.phase, currentPlayerId, gameState.players, gameState.board.hexes, isMobile]);

  // Dice Animation State Machine: realistic decelerating tumble (1250ms) -> crisp settle (2300ms own / 3300ms rival)
  useEffect(() => {
    if (!activeDiceStage || activeDiceStage.stage !== 'SPINNING') return;

    const flipAtMs = [85, 175, 275, 390, 520, 670, 840, 1030];
    const flipTimers = flipAtMs.map((delay) =>
      setTimeout(() => {
        setActiveDiceStage((prev) => {
          if (!prev || prev.stage !== 'SPINNING') return prev;
          return {
            ...prev,
            displayDice: [
              randomDieExcept(prev.displayDice[0]),
              randomDieExcept(prev.displayDice[1]),
            ],
            displayEventDie: prev.finalEventDie
              ? DICE_EVENT_CANDIDATES[Math.floor(Math.random() * DICE_EVENT_CANDIDATES.length)]
              : undefined,
          };
        });
      }, delay)
    );

    const spinTimer = setTimeout(() => {
      setActiveDiceStage((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          stage: 'LANDED',
          displayDice: prev.finalDice,
          displayEventDie: prev.finalEventDie,
        };
      });
    }, 1250);

    return () => {
      for (const t of flipTimers) clearTimeout(t);
      clearTimeout(spinTimer);
    };
  }, [activeDiceStage?.stage]);

  // Landed dice stays visible +2s longer overall and +1s extra on other players' turns
  useEffect(() => {
    if (!activeDiceStage || activeDiceStage.stage !== 'LANDED') return;
    const landedDurationMs = activeDiceStage.isOtherPlayerRoll
      ? lowEndPcMode
        ? 3200
        : 3300
      : lowEndPcMode
      ? 2200
      : 2300;
    const landedTimer = setTimeout(() => {
      setActiveDiceStage(null);
    }, landedDurationMs);
    return () => clearTimeout(landedTimer);
  }, [activeDiceStage?.stage, activeDiceStage?.isOtherPlayerRoll, lowEndPcMode]);

  // Auto-dismiss Central Critical Alert after 3.6 seconds (FIFO queue)
  useEffect(() => {
    if (!centralAlert) return;
    const timer = setTimeout(() => {
      setCentralAlertQueue((prev) => prev.slice(1));
    }, 3600);
    return () => clearTimeout(timer);
  }, [centralAlert?.id]);

  // Auto-dismiss Robber Discards
  useEffect(() => {
    if (activeDiscards.length === 0) return;
    const timer = setTimeout(() => setActiveDiscards([]), 4000);
    return () => clearTimeout(timer);
  }, [activeDiscards]);

  // Auto-dismiss Steal Notification
  useEffect(() => {
    if (!activeSteal) return;
    const timer = setTimeout(() => setActiveSteal(null), 3400);
    return () => clearTimeout(timer);
  }, [activeSteal]);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {/* 1. SLOW EXTRA-LARGE CENTER-SCREEN DICE ROLL OVERLAY */}
      <AnimatePresence>
        {activeDiceStage && (
          <motion.div
            key={`giant-dice-${lastSeenNonceRef.current}`}
            initial={{ opacity: 0, scale: isMobile ? 0.92 : 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className={`fixed inset-0 z-50 flex items-center justify-center pointer-events-none ${
              isMobile ? 'bg-black/75' : ''
            }`}
          >
            <div
              className={`relative flex flex-col items-center justify-center ${
                isMobile
                  ? 'px-5 py-3.5 rounded-2xl border max-w-[82vw] opacity-100'
                  : 'px-10 sm:px-14 py-7 rounded-2xl border-2'
              } shadow-2xl ${
                activeDiceStage.isSeven
                  ? 'bg-[#260707] border-red-500'
                  : 'bg-[#160f0a] border-[#c89b3c]'
              }`}
            >
              {(!isMobile || activeDiceStage.isOtherPlayerRoll) && (
                <div className="flex items-center gap-2 mb-3">
                  {activeDiceStage.isOtherPlayerRoll && activeDiceStage.rollerColor && (
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/75 shrink-0"
                      style={{ backgroundColor: activeDiceStage.rollerColor }}
                    />
                  )}
                  <span className="text-xs font-semibold tracking-wider text-amber-200/90">
                    {activeDiceStage.stage === 'SPINNING'
                      ? activeDiceStage.isOtherPlayerRoll && activeDiceStage.rollerName
                        ? `${activeDiceStage.rollerName} lanza los dados…`
                        : 'Lanzando dados…'
                      : activeDiceStage.isSeven
                      ? 'Activación del ladrón'
                      : activeDiceStage.isOtherPlayerRoll && activeDiceStage.rollerName
                      ? `Tirada de ${activeDiceStage.rollerName}`
                      : 'Resultado de los dados'}
                  </span>
                </div>
              )}

              {activeDiceStage.stage === 'SPINNING' ? (
                <div
                  className={`relative flex flex-col items-center justify-center rounded-2xl bg-[#110b07] border border-[#c89b3c]/25 shadow-[inset_0_2px_14px_rgba(0,0,0,0.85)] ${
                    isMobile ? 'my-1 px-4 py-3 scale-[0.82]' : 'my-2 px-8 py-6'
                  }`}
                  style={{ perspective: 520 }}
                >
                  {/* Soft tabletop bounce impact pulse */}
                  <motion.div
                    initial={{ opacity: 0, scale: 0.55 }}
                    animate={{
                      opacity: [0, 0.35, 0, 0.25, 0],
                      scale: [0.55, 1.05, 1.22, 0.92, 1.15],
                    }}
                    transition={{ duration: 1.25, times: [0, 0.38, 0.55, 0.72, 1], ease: 'easeOut' }}
                    className="absolute inset-x-8 bottom-3 h-7 rounded-full border border-[#e5c26b]/35 bg-[#c89b3c]/10 pointer-events-none"
                  />
                  <div className="relative flex items-center gap-4 sm:gap-6">
                    <div className="flex items-center gap-4 sm:gap-6">
                      <DieFace
                        value={activeDiceStage.displayDice[0]}
                        isRolling={true}
                        dieIndex={0}
                        isRedDie={Boolean(activeDiceStage.displayEventDie || activeDiceStage.finalEventDie)}
                      />
                      <DieFace value={activeDiceStage.displayDice[1]} isRolling={true} dieIndex={1} />
                    </div>
                    {Boolean(activeDiceStage.displayEventDie || activeDiceStage.finalEventDie) && (
                      <>
                        <div className="h-10 w-0.5 bg-[#c89b3c]/30" />
                        <EventDieFace event={activeDiceStage.displayEventDie || 'BARBARIAN'} isRolling={true} />
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Total Result */}
                  <motion.div
                    initial={{ scale: 0.72, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className={`${
                      isMobile ? 'text-4xl' : 'text-6xl sm:text-7xl'
                    } font-bold font-serif leading-none tracking-tight tabular-nums ${
                      activeDiceStage.isSeven
                        ? 'text-red-400'
                        : activeDiceStage.totalSum === 6 || activeDiceStage.totalSum === 8
                        ? 'text-[#e5c26b]'
                        : 'text-amber-100'
                    }`}
                  >
                    {activeDiceStage.totalSum}
                  </motion.div>

                  {/* Physical Pip Die Faces Beneath */}
                  <div className={`flex items-center gap-3 sm:gap-6 ${isMobile ? 'mt-2 scale-[0.78] origin-center -my-1' : 'mt-4'}`}>
                    <div className="flex items-center gap-3.5 sm:gap-4">
                      <DieFace
                        value={activeDiceStage.finalDice[0]}
                        isRolling={false}
                        dieIndex={0}
                        isRedDie={Boolean(activeDiceStage.finalEventDie)}
                      />
                      <DieFace value={activeDiceStage.finalDice[1]} isRolling={false} dieIndex={1} />
                    </div>
                    {activeDiceStage.finalEventDie && (
                      <>
                        <div className="h-10 w-0.5 bg-[#c89b3c]/30" />
                        <div className="flex flex-col items-center gap-1">
                          <EventDieFace event={activeDiceStage.finalEventDie} isRolling={false} />
                          <span className="text-[10px] font-semibold text-amber-200">
                            {activeDiceStage.finalEventDie === 'BARBARIAN' ? 'Bárbaros' : BRANCH_META[activeDiceStage.finalEventDie].name}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  {(!isMobile || activeDiceStage.isSeven || activeDiceStage.finalEventDie) && (
                    <div
                      className={`${
                        isMobile ? 'mt-2 text-[10px] px-3 py-0.5' : 'mt-4 text-xs sm:text-sm px-4 py-1'
                      } font-semibold rounded-full ${
                        activeDiceStage.isSeven
                          ? 'bg-red-800 text-red-50 border border-red-400/50'
                          : 'bg-[#2a1f14] text-amber-200 border border-[#c89b3c]/40'
                      }`}
                    >
                      {activeDiceStage.isSeven
                        ? isMobile
                          ? 'Ladrón'
                          : 'Salió un 7. El ladrón entra en acción.'
                        : activeDiceStage.finalEventDie === 'BARBARIAN'
                        ? isMobile
                          ? 'Bárbaros'
                          : 'Los bárbaros avanzan hacia Catán.'
                        : activeDiceStage.finalEventDie
                        ? isMobile
                          ? BRANCH_META[activeDiceStage.finalEventDie].name
                          : `Ciudad de ${BRANCH_META[activeDiceStage.finalEventDie].name}`
                        : 'Recolección de recursos'}
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. FAST RESOURCE FLIGHT CARDS (DESKTOP / TABLET) */}
      <AnimatePresence>
        {!isMobile && activeFlightItems.map((flight) => (
          <ResourceDistributionFlightCard
            key={flight.instanceKey}
            flight={flight}
            gameState={gameState}
            lowEndPcMode={lowEndPcMode}
          />
        ))}
      </AnimatePresence>

      {/* 2B. DEVELOPMENT CARD PURCHASE SLIDING & ROTATING ANIMATION (DESKTOP / TABLET) */}
      <AnimatePresence>
        {!isMobile && activeDevCardFlights.map((flight) => (
          <DevCardPurchaseFlightCard
            key={flight.id}
            flight={flight}
            gameState={gameState}
          />
        ))}
      </AnimatePresence>

      {/* 3. CENTRAL CRITICAL ALERTS (SCIENCE = GREEN | POLITICS = BLUE | TRADE = YELLOW | KNIGHT & ROBBER = RED) */}
      <AnimatePresence mode="wait">
        {centralAlert && (() => {
          const isRed =
            centralAlert.kind === 'ROBBER_ON_MY_HEX' || centralAlert.kind === 'KNIGHT_PLAYED';
          const branch = centralAlert.branch;
          const theme = isRed
            ? {
                cardBox: 'bg-[#210a0a] border-red-500/70',
                imgBorder: 'border-[#c89b3c]/70',
                iconColor: 'text-red-300',
                title: 'text-red-50',
                subtitle: 'text-red-100/90',
                pill: 'bg-[#140707] border-[#c89b3c]/50 text-amber-100',
                btn: 'bg-red-700 hover:bg-red-600 text-white',
              }
            : branch === 'SCIENCE'
            ? {
                cardBox: 'bg-[#0b2617] border-emerald-500/70',
                imgBorder: 'border-emerald-400/70',
                iconColor: 'text-emerald-300',
                title: 'text-emerald-50',
                subtitle: 'text-emerald-100/90',
                pill: 'bg-[#071a10] border-emerald-400/50 text-emerald-100',
                btn: 'bg-emerald-600 hover:bg-emerald-500 text-stone-950',
              }
            : branch === 'TRADE'
            ? {
                cardBox: 'bg-[#261b0b] border-[#c89b3c]',
                imgBorder: 'border-[#e5c26b]/70',
                iconColor: 'text-[#e5c26b]',
                title: 'text-amber-50',
                subtitle: 'text-amber-100/90',
                pill: 'bg-[#181107] border-[#c89b3c]/50 text-amber-100',
                btn: 'bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08]',
              }
            : {
                cardBox: 'bg-[#0d1f36] border-sky-400/70',
                imgBorder: 'border-sky-300/70',
                iconColor: 'text-sky-300',
                title: 'text-sky-50',
                subtitle: 'text-sky-100/90',
                pill: 'bg-[#081524] border-sky-400/50 text-sky-100',
                btn: 'bg-sky-600 hover:bg-sky-500 text-white',
              };

          return (
            <motion.div
              key={centralAlert.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 cursor-pointer pointer-events-auto"
              onClick={() => setCentralAlertQueue((prev) => prev.slice(1))}
            >
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                onClick={(e) => e.stopPropagation()}
                className={`relative flex flex-col items-center text-center max-w-lg mx-4 px-7 sm:px-9 py-6 sm:py-7 rounded-2xl border shadow-2xl pointer-events-auto ${theme.cardBox}`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCentralAlertQueue((prev) => prev.slice(1));
                  }}
                  className="absolute top-3 right-3 z-30 p-2 rounded-lg bg-black/50 hover:bg-black/70 text-stone-200 hover:text-white transition-colors duration-150 cursor-pointer border border-white/15 pointer-events-auto"
                  title="Cerrar aviso"
                  aria-label="Cerrar aviso"
                >
                  <X className="w-4 h-4" />
                </button>
                {centralAlert.cardImage ? (
                  <div
                    className={`w-24 h-36 rounded-xl overflow-hidden border shadow-lg mb-4 ${theme.imgBorder}`}
                  >
                    <img
                      src={centralAlert.cardImage}
                      alt={centralAlert.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className={`mb-3 ${theme.iconColor}`}>
                    {centralAlert.kind === 'KNIGHT_PLAYED' ? (
                      <Swords className="w-9 h-9" />
                    ) : (
                      <ShieldAlert className="w-9 h-9" />
                    )}
                  </div>
                )}

                <h2 className={`text-xl sm:text-3xl font-bold font-serif ${theme.title}`}>
                  {centralAlert.title}
                </h2>
                <p className={`text-sm font-medium mt-2 max-w-md leading-relaxed ${theme.subtitle}`}>
                  {centralAlert.subtitle}
                </p>

                {centralAlert.resources && centralAlert.resources.length > 0 && (
                  <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
                    {centralAlert.resources.map((res, i) => (
                      <span
                        key={`${res}_${i}`}
                        className={`px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 ${theme.pill}`}
                      >
                        <ResourceIcon resource={res} size={18} />
                        <span>{RESOURCE_META[res].name}</span>
                      </span>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCentralAlertQueue((prev) => prev.slice(1));
                  }}
                  className={`mt-5 px-7 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-colors duration-150 cursor-pointer pointer-events-auto ${theme.btn}`}
                >
                  Entendido
                </button>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* 4. ROBBER DISCARD LOSS ANIMATION (MANUAL & RANDOM) */}
      <AnimatePresence>
        {activeDiscards.length > 0 && (
          <motion.div
            key={`discards-${lastSeenNonceRef.current}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="absolute top-44 left-1/2 -translate-x-1/2 flex flex-col gap-2 bg-[#210a0a] border border-red-500/65 px-5 py-4 rounded-xl shadow-xl max-w-md w-full"
          >
            <div className="text-xs font-semibold text-red-200 text-center">
              {activeDiscards[0]?.mode === 'RANDOM'
                ? 'Descarte automático (>7 cartas)'
                : 'Cartas descartadas al salir 7'}
            </div>
            {activeDiscards.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between bg-[#140707] px-3 py-2 rounded-lg border border-red-500/25"
              >
                <span className="text-xs font-semibold text-stone-100">{d.playerName}</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(Object.entries(d.discarded) as Array<[ResourceType, number]>).map(
                    ([res, count]) =>
                      count > 0 && (
                        <span
                          key={res}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#2e1417] text-red-100 text-xs font-semibold border border-red-400/35 tabular-nums"
                        >
                          -{count} <ResourceIcon resource={res} size={14} />
                        </span>
                      )
                  )}
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 5. ROBBER CARD STEAL NOTIFICATION */}
      <AnimatePresence>
        {activeSteal && (
          <motion.div
            key={activeSteal.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="absolute bottom-36 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-[#1c0909] border border-red-500/65 px-5 py-3 rounded-xl shadow-xl"
          >
            <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
            <div className="text-xs sm:text-sm">
              <div className="font-semibold text-red-100">
                {gameState.players.find((p) => p.id === activeSteal.thiefId)?.name || 'Un jugador'} robó 1 carta a{' '}
                {gameState.players.find((p) => p.id === activeSteal.victimId)?.name || 'otro jugador'}
              </div>
              {(currentPlayerId === activeSteal.thiefId ||
                currentPlayerId === activeSteal.victimId) && activeSteal.resource && (
                <div className="flex items-center gap-1.5 text-[#e5c26b] font-medium mt-0.5">
                  <span>Recurso robado</span>
                  <ResourceIcon resource={activeSteal.resource} size={15} />
                  <span>{RESOURCE_META[activeSteal.resource]?.name || activeSteal.resource}</span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ResourceDistributionFlightCard: React.FC<{
  flight: PositionedResourceFlight;
  gameState: GameState;
  lowEndPcMode?: boolean;
}> = ({ flight, gameState, lowEndPcMode = false }) => {
  const meta = RESOURCE_META[flight.resource];
  const cardImg = RESOURCE_CARD_PATHS[flight.resource];
  const player = gameState.players.find((p) => p.id === flight.playerId);
  const playerColor = player ? PLAYER_COLORS[player.color]?.primary : '#c89b3c';
  const perfTier =
    typeof document !== 'undefined'
      ? (document.documentElement.dataset.perfTier as 'full' | 'balanced' | 'lite' | undefined)
      : undefined;
  if (lowEndPcMode || perfTier === 'lite') return null;

  const durationSec = 0.65;
  const midX = flight.startX + (flight.endX - flight.startX) * 0.45;
  const midY = Math.min(flight.startY, flight.endY) - 36;

  return (
    <motion.div
      initial={{
        opacity: 0,
        scale: 0.65,
        left: flight.startX,
        top: flight.startY,
      }}
      animate={{
        opacity: [0, 1, 1, 0],
        scale: [0.7, 1.04, 0.9, 0.72],
        left: [flight.startX, midX, flight.endX, flight.endX],
        top: [flight.startY, midY, flight.endY, flight.endY],
      }}
      transition={{
        duration: durationSec,
        times: [0, 0.25, 0.86, 1],
        ease: 'easeOut',
      }}
      className="fixed -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 p-1.5 pr-2.5 rounded-lg border bg-[#16100b] shadow-lg pointer-events-none"
      style={{ borderColor: playerColor }}
    >
      <img
        src={cardImg}
        alt={meta.name}
        className="w-6 aspect-[2/3] object-contain shrink-0"
      />
      <span className="text-[11px] font-bold text-amber-100 tabular-nums">
        +{flight.amount}
      </span>
    </motion.div>
  );
};

const PIP_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const DieFace: React.FC<{
  value: number;
  isRolling?: boolean;
  isRedDie?: boolean;
  dieIndex?: 0 | 1;
}> = ({ value, isRolling, isRedDie, dieIndex = 0 }) => {
  const pips = new Set(PIP_POSITIONS[value] || [4]);
  const isLeft = dieIndex === 0;

  return (
    <div className="relative flex flex-col items-center">
      {/* Dynamic tabletop shadow beneath die synchronized with multi-bounce throw */}
      <motion.div
        animate={
          isRolling
            ? {
                x: isLeft ? [-52, -16, 7, -3, 0, 0] : [54, 18, -7, 3, 0, 0],
                scaleX: [0.48, 1.12, 0.72, 1.06, 0.88, 1],
                opacity: [0.18, 0.72, 0.3, 0.65, 0.45, 0.62],
              }
            : { x: 0, scaleX: 1, opacity: 0.62 }
        }
        transition={
          isRolling
            ? {
                duration: 1.25,
                times: [0, 0.34, 0.54, 0.7, 0.85, 1],
                ease: 'easeOut',
              }
            : { duration: 0.2 }
        }
        className="absolute -bottom-2 w-14 sm:w-16 h-3 rounded-full bg-black/75 pointer-events-none"
      />

      <motion.div
        animate={
          isRolling
            ? {
                x: isLeft ? [-68, -22, 10, -4, 1, 0] : [72, 24, -10, 4, -1, 0],
                y: [-62, 6, -24, 3, -8, 0],
                rotate: isLeft ? [-260, 72, -26, 9, -3, -1.5] : [275, -78, 28, -9, 3, 2],
                rotateX: isLeft ? [35, -18, 12, -5, 0, 0] : [-32, 16, -10, 4, 0, 0],
                scale: [0.76, 1.07, 0.94, 1.03, 0.99, 1],
              }
            : {
                x: 0,
                y: 0,
                rotate: isLeft ? -1.5 : 2,
                rotateX: 0,
                scale: 1,
              }
        }
        transition={
          isRolling
            ? {
                duration: 1.25,
                times: [0, 0.34, 0.54, 0.7, 0.85, 1],
                ease: 'easeOut',
              }
            : { duration: 0.24, type: 'spring', stiffness: 280, damping: 20 }
        }
        className={`relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl p-2.5 sm:p-3 grid grid-cols-3 grid-rows-3 place-items-center select-none ${
          isRedDie
            ? 'bg-gradient-to-br from-[#dc2626] via-[#b91c1c] to-[#7f1d1d] border-2 border-[#e5c26b] shadow-[0_6px_0_#5b1111,0_10px_18px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.28)]'
            : 'bg-gradient-to-br from-[#fcf7ea] via-[#f2e5c9] to-[#dfcaa1] border-2 border-[#bfa06a] shadow-[0_6px_0_#8c7046,0_10px_18px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.8)]'
        }`}
      >
        {Array.from({ length: 9 }).map((_, cellIdx) => (
          <span
            key={cellIdx}
            className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full transition-opacity duration-75 ${
              pips.has(cellIdx) ? 'opacity-100' : 'opacity-0'
            } ${
              isRedDie
                ? 'bg-[#fef3c7] shadow-[inset_0_1px_1px_rgba(0,0,0,0.35)]'
                : 'bg-[#23170f] shadow-[inset_0_1px_2px_rgba(0,0,0,0.65),0_1px_0_rgba(255,255,255,0.5)]'
            }`}
          />
        ))}
      </motion.div>
    </div>
  );
};

const EventDieFace: React.FC<{ event: EventDie; isRolling?: boolean }> = ({ event, isRolling }) => {
  const meta = {
    BARBARIAN: { name: 'Bárbaros', border: 'border-red-600', bg: 'bg-stone-900', img: '/assets/icons/event_barbarian.png' },
    SCIENCE: { name: 'Ciencia', border: 'border-emerald-500', bg: 'bg-emerald-950', img: '/assets/icons/event_science.png' },
    POLITICS: { name: 'Política', border: 'border-blue-500', bg: 'bg-blue-950', img: '/assets/icons/event_politics.png' },
    TRADE: { name: 'Comercio', border: 'border-amber-500', bg: 'bg-amber-950', img: '/assets/icons/event_trade.png' },
  }[event] || { name: 'Bárbaros', border: 'border-red-600', bg: 'bg-stone-900', img: '/assets/icons/event_barbarian.png' };

  return (
    <motion.div
      animate={
        isRolling
          ? {
              x: [48, 14, -6, 2, 0, 0],
              y: [-54, 5, -20, 3, -7, 0],
              rotate: [-210, 58, -18, 6, -2, 0],
              scale: [0.8, 1.06, 0.95, 1.02, 0.99, 1],
            }
          : { x: 0, rotate: 0, scale: 1, y: 0 }
      }
      transition={
        isRolling
          ? { duration: 1.25, times: [0, 0.34, 0.54, 0.7, 0.85, 1], ease: 'easeOut' }
          : { duration: 0.24, type: 'spring', stiffness: 260, damping: 18 }
      }
      className={`w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl ${meta.bg} border-2 ${meta.border} shadow-[0_6px_0_rgba(0,0,0,0.6),0_10px_18px_rgba(0,0,0,0.75)] flex flex-col items-center justify-center p-1.5 select-none relative`}
      title={`Dado de acontecimientos: ${meta.name}`}
    >
      <img src={meta.img} alt={meta.name} className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover" />
    </motion.div>
  );
};

const DevCardPurchaseFlightCard: React.FC<{
  flight: DevCardFlight;
  gameState: GameState;
}> = ({ flight, gameState }) => {
  const buyer = gameState.players.find((p) => p.id === flight.buyerPlayerId);
  const buyerColor = buyer ? PLAYER_COLORS[buyer.color]?.primary : '#c89b3c';

  const midX = flight.startX + (flight.endX - flight.startX) * 0.45;
  const midY = Math.min(flight.startY, flight.endY) - 50;

  return (
    <>
      {/* Origin Deck Lift Pulse */}
      <motion.div
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: [0, 0.9, 0], scale: [0.7, 1.4, 1.6] }}
        transition={{ duration: 1.2, ease: 'easeOut' }}
        style={{ left: flight.startX, top: flight.startY, borderColor: '#c89b3c' }}
        className="fixed -translate-x-1/2 -translate-y-1/2 w-20 h-28 rounded-xl border-2 pointer-events-none"
      />

      {/* Target Buyer Casillero Aura */}
      <motion.div
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: [0, 0.4, 0.95, 0], scale: [0.9, 1.02, 1.08, 1] }}
        transition={{ duration: 2.8, times: [0, 0.5, 0.88, 1], ease: 'easeInOut' }}
        style={{ left: flight.endX, top: flight.endY, borderColor: buyerColor }}
        className={`fixed -translate-x-1/2 -translate-y-1/2 w-56 h-16 rounded-xl border-2 pointer-events-none ${
          gameState.players.length > 4 ? 'tablet-flight-glow' : 'tablet-flight-glow-detailed'
        }`}
      />

      {/* Flying & Spinning Dev Card from Deck to Buyer's Left Box */}
      <motion.div
        initial={{
          opacity: 0,
          scale: 0.7,
          rotate: 0,
          left: flight.startX,
          top: flight.startY,
        }}
        animate={{
          opacity: [0, 1, 1, 1, 0],
          scale: [0.7, 1.15, 1.1, 0.95, 0.75],
          rotate: [0, 180, 360, 540, 720],
          left: [flight.startX, midX, midX, flight.endX, flight.endX],
          top: [flight.startY, midY, midY, flight.endY, flight.endY],
        }}
        transition={{
          duration: 2.8,
          times: [0, 0.2, 0.5, 0.88, 1],
          ease: 'easeInOut',
        }}
        className="fixed -translate-x-1/2 -translate-y-1/2 flex flex-col items-center p-2 rounded-xl border bg-[#120c08] shadow-xl"
        style={{ borderColor: buyerColor }}
      >
        <div className="w-16 h-24 rounded-lg overflow-hidden border border-[#c89b3c]/75 shadow relative bg-stone-900">
          <img
            src={flight.cardImage || CARD_BACK_PATHS.development}
            alt={flight.cardLabel || 'Carta de desarrollo'}
            className="w-full h-full object-cover"
          />
        </div>
        <span className="text-[10px] font-semibold text-amber-200 mt-1 text-center max-w-[140px] truncate">
          {flight.cardLabel || `Para ${flight.buyerPlayerName}`}
        </span>
      </motion.div>
    </>
  );
};
