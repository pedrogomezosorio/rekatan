import { playerCardStyle } from '../UI/playerCardStyle';
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Anchor,
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Check,
  Dices,
  Eye,
  Flame,
  HandCoins,
  Map,
  PauseCircle,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  ALL_RESOURCES,
  ALL_TRADE_CARDS,
  countTotalResources,
  createEmptyResources,
  getDevCardImagePath,
  RESOURCE_META,
} from '../../shared/constants';
import {
  DevCard,
  GameAction,
  GameState,
  PlayerState,
  PortType,
  ResourceType,
  CardBundle,
  TradeCardType,
  TradeOffer,
} from '../../shared/types';
import {
  canBuyDevCard,
  canTradeThisTurn,
  getPlayerBankTradeRatios,
  hasResources,
} from '../../shared/engine/RulesEngine';
import { hasCitiesKnights } from '../../shared/citiesKnightsConfig';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import { AvatarIcon, ResourceIcon } from '../UI/ResourceIcon';

const modalBackdropVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.15, ease: 'easeOut' } },
  exit: { opacity: 0, transition: { duration: 0.12, ease: 'easeOut' } },
};

const modalCardVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.16, ease: 'easeOut' },
  },
  exit: { opacity: 0, y: 6, transition: { duration: 0.12, ease: 'easeOut' } },
};

// 0. PHASE FOR CHOOSING TURN ORDER ("FASE DE ORDEN DE SALIDA")
export const TurnOrderModal: React.FC<{
  gameState: GameState;
  me: PlayerState;
  dispatchAction: (action: GameAction) => void;
}> = ({ gameState, me, dispatchAction }) => {
  const orderRolls = gameState.turn.orderRolls || {};
  const myRoll = orderRolls[me.id];
  const allRolled = gameState.players.every((p) => Boolean(orderRolls[p.id]));

  const movePlayer = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= gameState.players.length) return;
    const ids = gameState.players.map((p) => p.id);
    const temp = ids[index];
    ids[index] = ids[targetIdx];
    ids[targetIdx] = temp;
    dispatchAction({ type: 'SET_CUSTOM_PLAYER_ORDER', playerIds: ids });
  };

  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <motion.div
        variants={modalCardVariants}
        className="w-full max-w-2xl bg-[#1a130d] border border-[#c89b3c]/45 rounded-2xl p-5 md:p-6 shadow-xl space-y-5 max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2b2017] pb-3">
          <div className="flex items-center gap-2.5">
            <Dices className="w-5 h-5 text-[#c89b3c] shrink-0" />
            <div>
              <h2 className="font-display text-base md:text-xl font-bold text-amber-100">
                Orden de turno
              </h2>
              <p className="hidden md:block text-xs text-stone-400">
                Lanzad los dados o ajustad el orden antes de colocar los primeros poblados.
              </p>
            </div>
          </div>
        </div>

        {/* My Initiative Roll Call-To-Action */}
        <div className="p-4 rounded-xl bg-[#140e09] border border-[#33261b] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-9 h-9">
              <AvatarIcon avatar={me.avatar} className="w-7 h-7" />
            </span>
            <div>
              <div className="text-sm font-semibold text-amber-100">
                Tu tirada ({me.name})
              </div>
              <div className="text-xs text-stone-400">
                {myRoll
                  ? `Resultado ${myRoll[0] + myRoll[1]} (${myRoll[0]} + ${myRoll[1]})`
                  : 'Lanza 2 dados para tu posición de salida.'}
              </div>
            </div>
          </div>

          {!myRoll ? (
            <button
              type="button"
              onClick={() => dispatchAction({ type: 'ROLL_FOR_ORDER' })}
              className="px-5 py-2.5 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] font-bold text-sm flex items-center gap-2 transition-colors duration-150 cursor-pointer"
            >
              <Dices className="w-4 h-4" />
              <span>Lanzar dados</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#241a12] border border-[#c89b3c]/45 text-amber-200 font-bold text-sm tabular-nums">
              <span>{myRoll[0]}</span>
              <span>+</span>
              <span>{myRoll[1]}</span>
              <span className="ml-1 px-2 py-0.5 rounded bg-[#c89b3c] text-[#110c08] text-xs font-bold">
                = {myRoll[0] + myRoll[1]}
              </span>
            </div>
          )}
        </div>

        {/* Live Ranking & Host Reorder List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#e5c26b] px-0.5">
            <span>Orden actual</span>
            {me.isHost && (
              <span className="text-[11px] text-stone-400 font-normal">
                Usa las flechas para reordenar
              </span>
            )}
          </div>

          <div className="space-y-2">
            {gameState.players.map((p, idx) => {
              const roll = orderRolls[p.id];
              const sum = roll ? roll[0] + roll[1] : null;

              return (
                <motion.div
                  layout
                  key={p.id}
                  className="flex items-center justify-between p-3 rounded-xl border transition-colors duration-150"
                  style={playerCardStyle(p.color, idx === 0)}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-lg font-display font-bold text-sm flex items-center justify-center tabular-nums ${
                        idx === 0
                          ? 'bg-[#c89b3c] text-[#110c08]'
                          : 'bg-black/45 text-stone-200'
                      }`}
                    >
                      {idx + 1}.º
                    </div>

                    <span className="w-8 h-8 flex items-center justify-center bg-transparent text-white shrink-0">
                      <AvatarIcon avatar={p.avatar} className="w-6 h-6" />
                    </span>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-amber-100">{p.name}</span>
                        {p.id === me.id && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/50 text-amber-200 font-semibold">
                            Tú
                          </span>
                        )}
                        {idx === 0 && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/45 border border-[#c89b3c]/50 text-amber-200 font-semibold">
                            Sale primero
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-stone-200">
                        {p.isBot ? 'Bot' : 'Jugador'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Initiative Dice Badge */}
                    {roll ? (
                      <div className="px-3 py-1.5 rounded-lg bg-[#0d0906] border border-[#c89b3c]/40 text-xs font-semibold text-amber-200 flex items-center gap-1.5 tabular-nums">
                        <Dices className="w-3.5 h-3.5 text-[#c89b3c]" />
                        <span>
                          {roll[0]} + {roll[1]} =
                        </span>
                        <strong className="text-sm font-bold text-[#e5c26b]">{sum}</strong>
                      </div>
                    ) : (
                      <span className="px-3 py-1.5 rounded-lg bg-black/45 border border-white/10 text-xs text-stone-300">
                        Sin lanzar
                      </span>
                    )}

                    {/* Host Manual Up/Down Order Controls */}
                    {me.isHost && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => movePlayer(idx, -1)}
                          className="p-1.5 rounded-lg bg-black/45 hover:bg-black/65 disabled:opacity-30 text-amber-200 transition-colors duration-150 cursor-pointer"
                          title="Subir puesto"
                          aria-label={`Subir a ${p.name}`}
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === gameState.players.length - 1}
                          onClick={() => movePlayer(idx, 1)}
                          className="p-1.5 rounded-lg bg-black/45 hover:bg-black/65 disabled:opacity-30 text-amber-200 transition-colors duration-150 cursor-pointer"
                          title="Bajar puesto"
                          aria-label={`Bajar a ${p.name}`}
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Visual Snake Draft Preview */}
        <div className="p-3.5 rounded-xl bg-[#140e09] border border-[#33261b] space-y-2">
          <div className="text-[11px] font-semibold text-[#e5c26b]">
            Colocación inicial (ida y vuelta)
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {gameState.players.map((p, i) => (
              <React.Fragment key={`r1_${p.id}`}>
                <span className="px-2 py-1 rounded-md bg-[#1f1710] border border-[#3a2c20] text-amber-100 font-semibold">
                  {i + 1}.º {p.name}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#c89b3c]" />
              </React.Fragment>
            ))}
            {[...gameState.players].reverse().map((p, i) => (
              <React.Fragment key={`r2_${p.id}`}>
                <span className="px-2 py-1 rounded-md bg-[#2a1f14] border border-[#c89b3c]/35 text-amber-200 font-semibold">
                  Vuelta {p.name}
                </span>
                {i < gameState.players.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-[#c89b3c]" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Host Action Footer */}
        {me.isHost ? (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => dispatchAction({ type: 'AUTO_ROLL_ALL_ORDER' })}
              className="px-4 py-2.5 rounded-lg bg-[#261c14] hover:bg-[#33251a] border border-[#c89b3c]/45 text-amber-200 font-semibold text-xs flex items-center gap-2 transition-colors duration-150 cursor-pointer"
            >
              <Dices className="w-4 h-4 text-[#c89b3c]" />
              <span>{allRolled ? 'Sortear de nuevo' : 'Tirar por todos'}</span>
            </button>

            <button
              type="button"
              onClick={() => dispatchAction({ type: 'CONFIRM_TURN_ORDER' })}
              className="flex-1 py-2.5 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Confirmar orden y empezar</span>
            </button>
          </div>
        ) : (
          <div className="text-center py-2.5 px-4 rounded-xl bg-[#140e09] border border-[#33261b] text-xs text-stone-300">
            Esperando a que el anfitrión confirme el orden de salida.
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};

// 0.5 FLOATING LIVE TRADE BANNER ON THE TABLETOP (1-CLICK ACCEPT / COUNTER / REJECT + COMPLETED TRADE SUMMARY)
export const ActiveTradeFloatingBanner: React.FC<{
  gameState: GameState;
  me: PlayerState;
  dispatchAction: (action: GameAction) => void;
  onOpenCounterOffer: () => void;
}> = ({ gameState, me, dispatchAction, onOpenCounterOffer }) => {
  const isMobile = useIsMobileViewport();
  const [completedTrade, setCompletedTrade] = useState<
    NonNullable<GameState['lastCompletedTrade']> | null
  >(null);
  const lastSeenTradeNonceRef = useRef<number>(
    gameState.lastCompletedTrade?.nonce ?? 0
  );

  useEffect(() => {
    const trade = gameState.lastCompletedTrade;
    if (trade && trade.nonce !== lastSeenTradeNonceRef.current) {
      lastSeenTradeNonceRef.current = trade.nonce;
      setCompletedTrade(trade);
    }
  }, [gameState.lastCompletedTrade]);

  useEffect(() => {
    if (!completedTrade) return;
    const timer = setTimeout(() => {
      setCompletedTrade(null);
    }, 7500);
    return () => clearTimeout(timer);
  }, [completedTrade?.nonce]);

  if (gameState.activeTradeOffers.length === 0 && !completedTrade) return null;

  if (isMobile) {
    return (
      <div
        className="mobile-trade-banner fixed z-30 space-y-1.5 pointer-events-none"
        style={{
          top: 'calc(max(6px, env(safe-area-inset-top)) + 44px)',
          left: 'max(8px, env(safe-area-inset-left))',
          maxWidth: 'min(260px, calc(100vw - 16px - env(safe-area-inset-left) - env(safe-area-inset-right)))',
        }}
      >
        <AnimatePresence>
          {completedTrade && (
            <motion.div
              key={`m-completed-trade-${completedTrade.nonce}`}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="p-2 rounded-xl bg-[#0e1f14] border border-emerald-500/75 shadow-lg space-y-1.5 pointer-events-auto"
            >
              <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold text-emerald-300">
                <span className="flex items-center gap-1 truncate">
                  <Check className="w-3 h-3 shrink-0" />
                  <span className="truncate">{completedTrade.proposerName} ↔ {completedTrade.accepterName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setCompletedTrade(null)}
                  className="p-0.5 rounded text-stone-400 hover:text-white cursor-pointer"
                  aria-label="Cerrar"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-1.5 bg-black/45 px-2 py-1 rounded-lg border border-emerald-500/30">
                <div className="flex items-center gap-1 flex-wrap">
                  {ALL_TRADE_CARDS.map(
                    (r) =>
                      (completedTrade.offered[r] || 0) > 0 && (
                        <span
                          key={r}
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-200 tabular-nums"
                        >
                          <span>{completedTrade.offered[r]}</span>
                          <ResourceIcon resource={r} size={13} />
                        </span>
                      )
                  )}
                </div>
                <ArrowLeftRight className="w-3 h-3 text-emerald-400 shrink-0" />
                <div className="flex items-center gap-1 flex-wrap justify-end">
                  {ALL_TRADE_CARDS.map(
                    (r) =>
                      (completedTrade.requested[r] || 0) > 0 && (
                        <span
                          key={r}
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-sky-200 tabular-nums"
                        >
                          <span>{completedTrade.requested[r]}</span>
                          <ResourceIcon resource={r} size={13} />
                        </span>
                      )
                  )}
                </div>
              </div>
              <div className="w-full h-0.5 bg-black/50 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: '100%' }}
                  animate={{ width: '0%' }}
                  transition={{ duration: 7.5, ease: 'linear' }}
                  className="h-full bg-emerald-400"
                />
              </div>
            </motion.div>
          )}

          {gameState.activeTradeOffers.map((tOffer) => {
            const sender = gameState.players.find((p) => p.id === tOffer.fromPlayerId);
            const isMine = tOffer.fromPlayerId === me.id;
            const canAfford = hasResources(me.resources, tOffer.request);
            const myStatus = tOffer.responses[me.id];

            return (
              <motion.div
                key={tOffer.id}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className="p-2 rounded-xl bg-[#18110b] border border-[#c89b3c]/80 shadow-lg space-y-1.5 pointer-events-auto"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AvatarIcon avatar={sender?.avatar} className="w-4 h-4 shrink-0" />
                    <span className="text-[10px] font-bold text-amber-100 truncate">
                      {isMine ? 'Tu oferta' : sender?.name}
                    </span>
                  </div>
                  {isMine && (
                    <button
                      type="button"
                      onClick={() => dispatchAction({ type: 'CANCEL_TRADE_OFFER', offerId: tOffer.id })}
                      className="px-1.5 py-0.5 rounded bg-[#2e1417] border border-red-500/40 text-red-200 text-[9px] font-semibold cursor-pointer"
                      aria-label="Cancelar oferta"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {sender?.isBot && (
                  <div className="w-full h-1 bg-black/60 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: '100%' }}
                      animate={{ width: '0%' }}
                      transition={{ duration: 7.5, ease: 'linear' }}
                      className="h-full bg-[#c89b3c]"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between gap-1.5 bg-[#0e0a06] px-2 py-1 rounded-lg border border-[#c89b3c]/25">
                  <div className="flex items-center gap-1 flex-wrap">
                    {ALL_TRADE_CARDS.map(
                      (r) =>
                        (tOffer.offer[r] || 0) > 0 && (
                          <span
                            key={r}
                            className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#12261b] border border-emerald-500/40 text-emerald-100 text-[10px] font-semibold tabular-nums"
                          >
                            <span>{tOffer.offer[r]}</span>
                            <ResourceIcon resource={r} size={13} />
                          </span>
                        )
                    )}
                  </div>
                  <ArrowLeftRight className="w-3 h-3 text-[#c89b3c] shrink-0" />
                  <div className="flex items-center gap-1 flex-wrap justify-end">
                    {ALL_TRADE_CARDS.map(
                      (r) =>
                        (tOffer.request[r] || 0) > 0 && (
                          <span
                            key={r}
                            className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#2a1f14] border border-[#c89b3c]/40 text-amber-100 text-[10px] font-semibold tabular-nums"
                          >
                            <span>{tOffer.request[r]}</span>
                            <ResourceIcon resource={r} size={13} />
                          </span>
                        )
                    )}
                  </div>
                </div>

                {!isMine ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={!canAfford || myStatus === 'ACCEPTED'}
                      onClick={() =>
                        dispatchAction({
                          type: 'RESPOND_TRADE_OFFER',
                          offerId: tOffer.id,
                          response: 'ACCEPT',
                        })
                      }
                      className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-bold transition-colors duration-150 ${
                        myStatus === 'ACCEPTED'
                          ? 'bg-emerald-800 text-emerald-200'
                          : canAfford
                          ? 'bg-emerald-600 text-stone-950 cursor-pointer'
                          : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                      }`}
                    >
                      {myStatus === 'ACCEPTED' ? 'Aceptada' : canAfford ? 'Aceptar' : 'Faltan'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenCounterOffer}
                      className="px-2 py-1 rounded-lg bg-[#2a1f14] border border-[#c89b3c]/45 text-amber-200 text-[10px] font-semibold cursor-pointer"
                      title="Contraofertar"
                    >
                      ⇄
                    </button>
                    {myStatus !== 'REJECTED' && (
                      <button
                        type="button"
                        onClick={() =>
                          dispatchAction({
                            type: 'RESPOND_TRADE_OFFER',
                            offerId: tOffer.id,
                            response: 'REJECT',
                          })
                        }
                        className="px-2 py-1 rounded-lg bg-[#2e1417] border border-red-500/40 text-red-200 text-[10px] font-semibold cursor-pointer"
                        title="Rechazar"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1">
                    {Object.entries(tOffer.responses).map(([pId, status]) => {
                      const partner = gameState.players.find((pl) => pl.id === pId);
                      if (!partner) return null;
                      return (
                        <div
                          key={pId}
                          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0e0a06] border border-[#2b2017] text-[9.5px]"
                        >
                          <span className="truncate max-w-[54px]">{partner.name}</span>
                          {status === 'ACCEPTED' ? (
                            <button
                              type="button"
                              onClick={() =>
                                dispatchAction({
                                  type: 'EXECUTE_TRADE_OFFER',
                                  offerId: tOffer.id,
                                  partnerPlayerId: pId,
                                })
                              }
                              className="px-1.5 py-0.5 rounded bg-emerald-600 text-stone-950 font-bold cursor-pointer"
                            >
                              ✓
                            </button>
                          ) : status === 'REJECTED' ? (
                            <span className="text-red-400 font-semibold">✕</span>
                          ) : (
                            <span className="text-stone-400">…</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="absolute top-3 left-3 z-25 max-w-xl w-full space-y-2 pointer-events-none">
      <AnimatePresence>
        {/* Summary Popup for Accepted Trade */}
        {completedTrade && (
          <motion.div
            key={`completed-trade-${completedTrade.nonce}`}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="p-3.5 rounded-xl bg-[#112417] border border-emerald-500/75 shadow-xl space-y-2.5 pointer-events-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-200">
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Intercambio completado</span>
              </div>
              <button
                type="button"
                onClick={() => setCompletedTrade(null)}
                className="p-1 rounded-lg hover:bg-black/30 text-stone-400 hover:text-white transition-colors duration-150 cursor-pointer"
                title="Cerrar resumen"
                aria-label="Cerrar resumen"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 bg-[#08100a] p-2.5 rounded-lg border border-emerald-500/30 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200">
                  <AvatarIcon avatar={completedTrade.proposerAvatar} className="w-4 h-4" />
                  <span>{completedTrade.proposerName}</span>
                </span>
                <div className="flex items-center gap-1 flex-wrap">
                  {ALL_TRADE_CARDS.map(
                    (r) =>
                      (completedTrade.offered[r] || 0) > 0 && (
                        <span
                          key={r}
                          className="px-2 py-0.5 rounded-md bg-[#12261b] border border-emerald-500/40 text-emerald-100 text-xs font-semibold inline-flex items-center gap-1 tabular-nums"
                        >
                          <span>{completedTrade.offered[r]}x</span>
                          <ResourceIcon resource={r} size={14} />
                        </span>
                      )
                  )}
                </div>
              </div>

              <div className="px-2 py-1 rounded-md bg-[#12261b] border border-emerald-500/35 text-emerald-300 flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-4 h-4" />
              </div>

              <div className="flex items-center gap-2 flex-wrap justify-end">
                <div className="flex items-center gap-1 flex-wrap">
                  {ALL_TRADE_CARDS.map(
                    (r) =>
                      (completedTrade.requested[r] || 0) > 0 && (
                        <span
                          key={r}
                          className="px-2 py-0.5 rounded-md bg-[#163447] border border-sky-400/40 text-sky-100 text-xs font-semibold inline-flex items-center gap-1 tabular-nums"
                        >
                          <span>{completedTrade.requested[r]}x</span>
                          <ResourceIcon resource={r} size={14} />
                        </span>
                      )
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 font-semibold text-sky-200">
                  <AvatarIcon avatar={completedTrade.accepterAvatar} className="w-4 h-4" />
                  <span>{completedTrade.accepterName}</span>
                </span>
              </div>
            </div>

            <div className="w-full h-1 bg-black/50 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: '100%' }}
                animate={{ width: '0%' }}
                transition={{ duration: 7.5, ease: 'linear' }}
                className="h-full bg-emerald-400"
              />
            </div>
          </motion.div>
        )}

        {gameState.activeTradeOffers.map((tOffer) => {
          const sender = gameState.players.find((p) => p.id === tOffer.fromPlayerId);
          const isMine = tOffer.fromPlayerId === me.id;
          const canAfford = hasResources(me.resources, tOffer.request);
          const myStatus = tOffer.responses[me.id];

          return (
            <motion.div
              key={tOffer.id}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="p-3.5 rounded-xl bg-[#18110b] border border-[#c89b3c]/80 shadow-xl space-y-2.5 pointer-events-auto"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex items-center justify-center w-6 h-6">
                    <AvatarIcon avatar={sender?.avatar} className="w-5 h-5" />
                  </span>
                  <span className="text-xs font-bold text-amber-100">
                    {isMine ? 'Tu oferta activa' : `${sender?.name} propone un cambio`}
                  </span>
                  {sender?.isBot && (
                    <span className="px-2 py-0.5 rounded-full bg-[#2a1f14] border border-[#c89b3c]/45 text-[10px] font-semibold text-[#e5c26b] tabular-nums">
                      Oferta bot · 7,5s
                    </span>
                  )}
                </div>
                {isMine && (
                  <button
                    type="button"
                    onClick={() =>
                      dispatchAction({ type: 'CANCEL_TRADE_OFFER', offerId: tOffer.id })
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#2e1417] hover:bg-[#3f1b1f] border border-red-500/40 text-red-200 text-[11px] font-semibold transition-colors duration-150 cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              {/* Animated 7.5-second countdown progress bar for Bot Trade Offers */}
              {sender?.isBot && (
                <div className="w-full h-1.5 bg-black/60 rounded-full overflow-hidden border border-[#c89b3c]/20">
                  <motion.div
                    initial={{ width: '100%' }}
                    animate={{ width: '0%' }}
                    transition={{ duration: 7.5, ease: 'linear' }}
                    className="h-full bg-[#c89b3c]"
                  />
                </div>
              )}

              {/* Visual Cards Offered vs Requested */}
              <div className="flex items-center justify-between gap-2 bg-[#110c08] p-2.5 rounded-lg border border-[#c89b3c]/25">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-semibold text-emerald-400 mr-1">
                    Da
                  </span>
                  {ALL_TRADE_CARDS.map(
                    (r) =>
                      (tOffer.offer[r] || 0) > 0 && (
                        <span
                          key={r}
                          className="px-2 py-1 rounded-md bg-[#12261b] border border-emerald-500/40 text-emerald-100 text-xs font-semibold flex items-center gap-1 tabular-nums"
                        >
                          <span>{tOffer.offer[r]}x</span>
                          <ResourceIcon resource={r} size={14} />
                          <span className="text-[10px]">{RESOURCE_META[r].name}</span>
                        </span>
                      )
                  )}
                </div>

                <ArrowLeftRight className="w-4 h-4 text-[#c89b3c] shrink-0" />

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-semibold text-[#e5c26b] mr-1">
                    Pide
                  </span>
                  {ALL_TRADE_CARDS.map(
                    (r) =>
                      (tOffer.request[r] || 0) > 0 && (
                        <span
                          key={r}
                          className="px-2 py-1 rounded-md bg-[#2a1f14] border border-[#c89b3c]/40 text-amber-100 text-xs font-semibold flex items-center gap-1 tabular-nums"
                        >
                          <span>{tOffer.request[r]}x</span>
                          <ResourceIcon resource={r} size={14} />
                          <span className="text-[10px]">{RESOURCE_META[r].name}</span>
                        </span>
                      )
                  )}
                </div>
              </div>

              {/* Direct 1-Click Actions */}
              {!isMine ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canAfford || myStatus === 'ACCEPTED'}
                    onClick={() =>
                      dispatchAction({
                        type: 'RESPOND_TRADE_OFFER',
                        offerId: tOffer.id,
                        response: 'ACCEPT',
                      })
                    }
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors duration-150 ${
                      myStatus === 'ACCEPTED'
                        ? 'bg-emerald-800 text-emerald-200 cursor-default'
                        : canAfford
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-stone-950 cursor-pointer'
                        : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                    }`}
                  >
                    {myStatus === 'ACCEPTED'
                      ? 'Aceptada (esperando cierre)'
                      : canAfford
                      ? 'Aceptar cambio'
                      : 'Te faltan recursos'}
                  </button>

                  <button
                    type="button"
                    onClick={onOpenCounterOffer}
                    className="px-3 py-2 rounded-lg bg-[#2a1f14] hover:bg-[#38291b] border border-[#c89b3c]/45 text-amber-200 text-xs font-semibold transition-colors duration-150 cursor-pointer"
                  >
                    Negociar
                  </button>

                  {myStatus !== 'REJECTED' && (
                    <button
                      type="button"
                      onClick={() =>
                        dispatchAction({
                          type: 'RESPOND_TRADE_OFFER',
                          offerId: tOffer.id,
                          response: 'REJECT',
                        })
                      }
                      className="px-3 py-2 rounded-lg bg-[#2e1417] hover:bg-[#3f1b1f] text-red-200 text-xs font-semibold transition-colors duration-150 cursor-pointer"
                    >
                      Rechazar
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {Object.entries(tOffer.responses).map(([pId, status]) => {
                    const partner = gameState.players.find((pl) => pl.id === pId);
                    if (!partner) return null;
                    return (
                      <div
                        key={pId}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#110c08] border border-[#2b2017] text-xs"
                      >
                        <span>{partner.name}</span>
                        {status === 'ACCEPTED' ? (
                          <button
                            type="button"
                            onClick={() =>
                              dispatchAction({
                                type: 'EXECUTE_TRADE_OFFER',
                                offerId: tOffer.id,
                                partnerPlayerId: pId,
                              })
                            }
                            className="px-2.5 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold transition-colors duration-150 cursor-pointer"
                          >
                            Cerrar trato
                          </button>
                        ) : status === 'REJECTED' ? (
                          <span className="text-red-400 font-semibold">Rechazó</span>
                        ) : (
                          <span className="text-stone-400">Pensando…</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

// 1. MANDATORY ROBBER DISCARD MODAL (MANUAL MODE - VISUAL CLICKABLE CARDS)
export const RobberDiscardModal: React.FC<{
  me: PlayerState;
  onDiscard: (resources: CardBundle) => void;
}> = ({ me, onDiscard }) => {
  const [selected, setSelected] = useState<CardBundle>(createEmptyResources);
  const currentSum = countTotalResources(selected);
  const target = me.mustDiscardCount;

  const adjust = (res: TradeCardType, delta: number) => {
    setSelected((prev) => {
      const nextVal = (prev[res] || 0) + delta;
      if (nextVal < 0 || nextVal > (me.resources[res] || 0)) return prev;
      if (delta > 0 && currentSum >= target) return prev;
      return { ...prev, [res]: nextVal };
    });
  };

  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <motion.div
        variants={modalCardVariants}
        className="w-full max-w-lg bg-[#1a130d] border border-red-500/60 rounded-2xl p-4 md:p-6 shadow-xl space-y-3 md:space-y-5"
      >
        <div className="flex items-center gap-2.5 text-red-400">
          <ShieldAlert className="w-6 h-6 shrink-0" />
          <div>
            <h3 className="font-display text-base md:text-lg font-bold text-amber-100">
              Descarta {target} carta{target === 1 ? '' : 's'}
            </h3>
            <p className="hidden md:block text-xs text-stone-300">
              Tu mano supera el límite permitido. Elige {target} carta{target === 1 ? '' : 's'}.
            </p>
          </div>
        </div>

        <div className={`grid ${me.citiesKnights ? 'grid-cols-4 gap-1.5 md:gap-2.5' : 'grid-cols-5 gap-1.5 md:gap-2.5'}`}>
          {(me.citiesKnights ? ALL_TRADE_CARDS : ALL_RESOURCES).map((res) => {
            const owned = (me.resources[res] || 0);
            const picked = selected[res] || 0;
            const meta = RESOURCE_META[res];
            return (
              <div
                key={res}
                className={`p-1.5 md:p-3 rounded-lg border text-center flex flex-col items-center justify-between gap-1 md:gap-2 ${
                  picked > 0
                    ? 'bg-[#2e1417] border-red-400/75 text-amber-100'
                    : 'bg-[#140e09] border-[#33261b] text-stone-300'
                }`}
              >
                <ResourceIcon resource={res} size={22} />
                <div className="text-[10px] md:text-xs font-semibold truncate max-w-full">{meta.name}</div>
                <div className="text-[10px] md:text-[11px] text-stone-400 tabular-nums">{owned}</div>
                <div className="flex items-center gap-1 mt-0.5">
                  <button
                    type="button"
                    onClick={() => adjust(res, -1)}
                    disabled={picked <= 0}
                    aria-label={`Quitar 1 ${meta.name}`}
                    className="w-6 h-6 md:w-8 md:h-8 rounded-md bg-[#261c14] hover:bg-[#33251a] disabled:opacity-30 font-semibold text-xs md:text-sm cursor-pointer flex items-center justify-center transition-colors duration-150"
                  >
                    −
                  </button>
                  <span className="w-4 md:w-6 text-center font-mono text-xs md:text-sm font-bold text-red-300 tabular-nums">
                    {picked}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjust(res, 1)}
                    disabled={picked >= owned || currentSum >= target}
                    aria-label={`Añadir 1 ${meta.name}`}
                    className="w-6 h-6 md:w-8 md:h-8 rounded-md bg-[#261c14] hover:bg-[#33251a] disabled:opacity-30 font-semibold text-xs md:text-sm cursor-pointer flex items-center justify-center transition-colors duration-150"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={currentSum !== target}
          onClick={() => onDiscard(selected)}
          className={`w-full py-3 rounded-xl font-bold text-sm transition-colors duration-150 cursor-pointer tabular-nums ${
            currentSum === target
              ? 'bg-red-700 hover:bg-red-600 text-white'
              : 'bg-[#261c14] text-stone-500 cursor-not-allowed'
          }`}
        >
          Confirmar descarte ({currentSum}/{target})
        </button>
      </motion.div>
    </motion.div>
  );
};

// 2. ROBBER STEAL VICTIM SELECTOR MODAL
export const RobberStealModal: React.FC<{
  candidates: PlayerState[];
  onSelectVictim: (victimId: string) => void;
}> = ({ candidates, onSelectVictim }) => {
  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <motion.div
        variants={modalCardVariants}
        className="w-full max-w-md bg-[#1a130d] border border-[#c89b3c]/50 rounded-2xl p-6 shadow-xl space-y-4"
      >
        <div className="flex items-center gap-2.5 text-amber-200">
          <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
          <div>
            <h3 className="font-display text-base font-bold text-amber-100">
              Robar carta
            </h3>
            <p className="hidden md:block text-xs text-stone-400">
              Elige a quién robarle 1 carta al azar.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {candidates.map((victim) => {
            const totalCards = countTotalResources(victim.resources);
            return (
              <button
                key={victim.id}
                type="button"
                onClick={() => onSelectVictim(victim.id)}
                className="w-full flex items-center justify-between p-3.5 rounded-xl border hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 transition-[filter] duration-150 cursor-pointer"
                style={playerCardStyle(victim.color)}
              >
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 flex items-center justify-center bg-transparent text-white shrink-0">
                    <AvatarIcon avatar={victim.avatar} className="w-6 h-6" />
                  </span>
                  <div className="text-left">
                    <div className="text-sm font-semibold text-amber-100">{victim.name}</div>
                    <div className="text-xs text-stone-200 tabular-nums">
                      {totalCards} carta{totalCards === 1 ? '' : 's'} en mano
                    </div>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-lg bg-[#c89b3c] text-[#110c08] text-xs font-bold">
                  Robar
                </span>
              </button>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
};

// 2.5. SEAFARERS GOLD RIVER CLAIM MODAL
export const GoldClaimModal: React.FC<{
  remainingClaims: number;
  bank: Record<ResourceType, number>;
  onClaim: (resource: ResourceType) => void;
}> = ({ remainingClaims, bank, onClaim }) => {
  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <motion.div
        variants={modalCardVariants}
        className="w-full max-w-md bg-[#1a130d] border border-[#c89b3c]/60 rounded-2xl p-6 shadow-xl space-y-5"
      >
        <div className="flex items-center gap-2.5 text-amber-200">
          <Sparkles className="w-5 h-5 text-[#c89b3c] shrink-0" />
          <div>
            <h3 className="font-display text-lg font-bold text-amber-100">
              Río de oro
            </h3>
            <p className="text-xs text-stone-300">
              Elige 1 recurso de la banca ({remainingClaims} restante{remainingClaims > 1 ? 's' : ''}).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {ALL_RESOURCES.map((res) => {
            const stock = bank[res] ?? 0;
            const disabled = stock <= 0;
            return (
              <button
                key={res}
                type="button"
                disabled={disabled}
                onClick={() => onClaim(res)}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-colors duration-150 ${
                  disabled
                    ? 'opacity-40 bg-[#140e09] border-[#2b2017] cursor-not-allowed'
                    : 'bg-[#241a12] hover:bg-[#312317] border-[#c89b3c]/45 hover:border-[#c89b3c] cursor-pointer'
                }`}
              >
                <ResourceIcon resource={res} size={34} />
                <span className="text-[11px] font-semibold text-amber-100 mt-1">
                  {RESOURCE_META[res].name}
                </span>
                <span className="text-[10px] text-stone-400 tabular-nums">
                  {stock} disp.
                </span>
              </button>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
};

// 3. VISUAL & EASY INTERACTIVE TRADE & "QUEMAR CARTAS" (BANK/PORTS) MODAL
export const TradeModal: React.FC<{
  gameState: GameState;
  me: PlayerState;
  initialTab?: 'PLAYERS' | 'BANK';
  onClose: () => void;
  dispatchAction: (action: GameAction) => void;
}> = ({ gameState, me, initialTab = 'BANK', onClose, dispatchAction }) => {
  const isMobile = useIsMobileViewport();
  const isCitiesKnightsGame = hasCitiesKnights(gameState.config) || Boolean(me.citiesKnights);
  const tradeCards = isCitiesKnightsGame ? ALL_TRADE_CARDS : ALL_RESOURCES;
  const cardGridClass = isCitiesKnightsGame ? 'grid-cols-4 gap-1.5' : 'grid-cols-5 gap-1.5';
  const [tab, setTab] = useState<'PLAYERS' | 'BANK'>(initialTab);
  const [offer, setOffer] = useState<CardBundle>(createEmptyResources);
  const [request, setRequest] = useState<CardBundle>(createEmptyResources);
  const [targetPlayerId, setTargetPlayerId] = useState<string | null>(null);
  const [parentOfferId, setParentOfferId] = useState<string | undefined>(undefined);

  // Maritime Bank / Port trade ("Quemar Cartas") states
  const [giveRes, setGiveRes] = useState<TradeCardType>('WOOD');
  const [receiveRes, setReceiveRes] = useState<TradeCardType>('WHEAT');
  const [receiveMultiple, setReceiveMultiple] = useState<number>(1);

  const ratios = getPlayerBankTradeRatios(gameState, me.id);
  const tradePermission = canTradeThisTurn(gameState, me.id);
  const isMyTurn = gameState.turn.activePlayerId === me.id;

  // Detect all ports owned by this player on the board
  const ownedPorts = React.useMemo(() => {
    const found = new Set<PortType>();
    for (const v of Object.values(gameState.board.vertices)) {
      if (v.playerId === me.id && v.building !== null && v.port) {
        found.add(v.port.type);
      }
    }
    return Array.from(found);
  }, [gameState.board.vertices, me.id]);

  // Add/Remove 1 card by clicking directly on visual cards!
  const addOfferCard = (res: TradeCardType) => {
    setOffer((prev) => {
      if ((prev[res] || 0) >= (me.resources[res] || 0)) return prev;
      return { ...prev, [res]: (prev[res] || 0) + 1 };
    });
  };

  const removeOfferCard = (res: TradeCardType) => {
    setOffer((prev) => {
      if ((prev[res] || 0) <= 0) return prev;
      return { ...prev, [res]: (prev[res] || 0) - 1 };
    });
  };

  const addRequestCard = (res: TradeCardType) => {
    setRequest((prev) => {
      if ((prev[res] || 0) >= 19) return prev;
      return { ...prev, [res]: (prev[res] || 0) + 1 };
    });
  };

  const removeRequestCard = (res: TradeCardType) => {
    setRequest((prev) => {
      if ((prev[res] || 0) <= 0) return prev;
      return { ...prev, [res]: (prev[res] || 0) - 1 };
    });
  };

  const handleSendPlayerOffer = () => {
    dispatchAction({
      type: 'CREATE_TRADE_OFFER',
      targetPlayerId,
      offer,
      request,
      parentOfferId,
    });
    setOffer(createEmptyResources());
    setRequest(createEmptyResources());
    setParentOfferId(undefined);
    onClose();
  };

  const handlePrepareCounterOffer = (existingOffer: TradeOffer) => {
    const counterGive: CardBundle = createEmptyResources();
    for (const r of tradeCards) {
      counterGive[r] = Math.min((me.resources[r] || 0), (existingOffer.request[r] || 0) || 0);
    }
    setOffer(counterGive);
    setRequest({ ...existingOffer.offer });
    setTargetPlayerId(existingOffer.fromPlayerId);
    setParentOfferId(existingOffer.id);
    setTab('PLAYERS');
  };

  const requiredGiveAmount = ratios[giveRes] * receiveMultiple;
  const canExecuteBankTrade =
    tradePermission.allowed &&
    giveRes !== receiveRes &&
    (me.resources[giveRes] || 0) >= requiredGiveAmount &&
    (gameState.bank[receiveRes] || 0) >= receiveMultiple;

  const handleBankTrade = () => {
    if (!canExecuteBankTrade) return;
    dispatchAction({
      type: 'BANK_TRADE',
      giveResource: giveRes,
      giveAmount: requiredGiveAmount,
      receiveResource: receiveRes,
      receiveAmount: receiveMultiple,
    });
  };

  const otherPlayers = gameState.players.filter((p) => p.id !== me.id);

  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 cursor-pointer"
    >
      <motion.div
        variants={modalCardVariants}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-[#1a130d] border border-[#c89b3c]/45 rounded-2xl p-4 md:p-6 shadow-xl space-y-3.5 md:space-y-5 max-h-[90dvh] overflow-y-auto cursor-default"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2b2017] pb-2.5 md:pb-3">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-[#c89b3c] shrink-0" />
            <h3 className="font-display text-base md:text-lg font-bold text-amber-100">
              Comercio
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar comercio"
            className="p-2 rounded-lg bg-[#261c14] hover:bg-[#33251a] text-amber-200 transition-colors duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* House Rule Restriction Warning */}
        {isMyTurn && !tradePermission.allowed && (
          <div className="p-2.5 md:p-3 rounded-xl bg-[#2e1417] border border-red-500/45 text-red-200 text-xs font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{tradePermission.reason}</span>
          </div>
        )}

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 gap-1.5 bg-[#120d09] p-1 rounded-xl border border-[#33261b]">
          <button
            type="button"
            onClick={() => setTab('BANK')}
            className={`py-2 md:py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
              tab === 'BANK'
                ? 'bg-[#c89b3c] text-[#110c08]'
                : 'text-stone-400 hover:text-amber-200'
            }`}
          >
            <Flame className="w-3.5 h-3.5 md:w-4 md:h-4" />
            <span>Banca y puertos</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('PLAYERS')}
            className={`py-2 md:py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer ${
              tab === 'PLAYERS'
                ? 'bg-[#c89b3c] text-[#110c08]'
                : 'text-stone-400 hover:text-amber-200'
            }`}
          >
            <Users className="w-3.5 h-3.5 md:w-4 md:h-4" />
            <span className="tabular-nums">Jugadores ({gameState.activeTradeOffers.length})</span>
          </button>
        </div>

        {tab === 'PLAYERS' ? (
          /* TAB 1: VISUAL PLAYER-TO-PLAYER TRADE */
          <div className="space-y-3 md:space-y-5">
            {/* Active Offers on Table */}
            {gameState.activeTradeOffers.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-[#e5c26b]">
                  Ofertas activas
                </h4>
                {gameState.activeTradeOffers.map((tOffer) => {
                  const sender = gameState.players.find((p) => p.id === tOffer.fromPlayerId);
                  const isMine = tOffer.fromPlayerId === me.id;
                  const canAfford = hasResources(me.resources, tOffer.request);

                  return (
                    <div
                      key={tOffer.id}
                      className="p-2.5 md:p-3.5 rounded-xl bg-[#140e09] border border-[#33261b] flex flex-wrap items-center justify-between gap-2 md:gap-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="flex items-center justify-center">
                          <AvatarIcon avatar={sender?.avatar} className="w-5 h-5" />
                        </span>
                        <div>
                          <div className="text-xs font-semibold text-amber-100">{sender?.name}</div>
                          <div className="hidden md:block text-[10px] text-stone-400">
                            {tOffer.parentOfferId ? 'Contraoferta' : 'Oferta abierta'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 md:gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#12261b] border border-emerald-500/35 text-xs font-semibold text-emerald-200 tabular-nums">
                          <span>Da</span>
                          {ALL_TRADE_CARDS.map(
                            (r) =>
                              (tOffer.offer[r] || 0) > 0 && (
                                <span key={r} className="inline-flex items-center gap-0.5">
                                  <span>{(tOffer.offer[r] || 0)}x</span>
                                  <ResourceIcon resource={r} size={13} />
                                </span>
                              )
                          )}
                        </div>
                        <ArrowLeftRight className="w-3.5 h-3.5 text-[#c89b3c]" />
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#2a1f14] border border-[#c89b3c]/35 text-xs font-semibold text-amber-200 tabular-nums">
                          <span>Pide</span>
                          {ALL_TRADE_CARDS.map(
                            (r) =>
                              (tOffer.request[r] || 0) > 0 && (
                                <span key={r} className="inline-flex items-center gap-0.5">
                                  <span>{(tOffer.request[r] || 0)}x</span>
                                  <ResourceIcon resource={r} size={13} />
                                </span>
                              )
                          )}
                        </div>
                      </div>

                      {!isMine ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() =>
                              dispatchAction({
                                type: 'RESPOND_TRADE_OFFER',
                                offerId: tOffer.id,
                                response: 'ACCEPT',
                              })
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors duration-150 ${
                              canAfford
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-stone-950 cursor-pointer'
                                : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                            }`}
                          >
                            Aceptar
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrepareCounterOffer(tOffer)}
                            className="px-3 py-1.5 rounded-lg bg-[#2a1f14] hover:bg-[#38291b] border border-[#c89b3c]/45 text-amber-200 text-xs font-semibold transition-colors duration-150 cursor-pointer"
                          >
                            Contraofertar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            dispatchAction({
                              type: 'CANCEL_TRADE_OFFER',
                              offerId: tOffer.id,
                            })
                          }
                          className="text-xs text-red-400 hover:underline cursor-pointer"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Visual Two-Tray Trade Builder */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* LEFT TRAY: WHAT I GIVE (FROM MY HAND) */}
              <div className="p-4 rounded-xl bg-[#140e09] border border-emerald-500/35 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-300">
                    Entregas
                  </span>
                  {countTotalResources(offer) > 0 && (
                    <button
                      type="button"
                      onClick={() => setOffer(createEmptyResources())}
                      className="text-[11px] text-stone-400 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Limpiar
                    </button>
                  )}
                </div>

                {/* Selected Cards on the Offer Tray */}
                <div className="min-h-[52px] md:min-h-[64px] p-2 md:p-2.5 rounded-lg bg-[#0d0906] border border-emerald-500/20 flex items-center justify-center flex-wrap gap-1.5 md:gap-2">
                  {countTotalResources(offer) === 0 ? (
                    <span className="text-[11px] md:text-xs text-stone-500">
                      {isMobile ? 'Sin cartas' : 'Selecciona cartas de tu mano'}
                    </span>
                  ) : (
                    ALL_TRADE_CARDS.map(
                      (r) =>
                        (offer[r] || 0) > 0 && (
                          <button
                            key={r}
                            type="button"
                            onClick={() => removeOfferCard(r)}
                            className="px-2.5 py-1 rounded-lg bg-[#12261b] hover:bg-[#2e1417] border border-emerald-500/60 text-emerald-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors duration-150 tabular-nums"
                            title="Quitar 1"
                          >
                            <ResourceIcon resource={r} size={15} />
                            <span>
                              {(offer[r] || 0)}x {RESOURCE_META[r].name}
                            </span>
                          </button>
                        )
                    )
                  )}
                </div>

                {/* Clickable Hand Resource Cards */}
                <div className={`grid ${cardGridClass}`}>
                  {tradeCards.map((r) => {
                    const remainingInHand = (me.resources[r] || 0) - (offer[r] || 0);
                    return (
                      <button
                        key={r}
                        type="button"
                        disabled={remainingInHand <= 0}
                        onClick={() => addOfferCard(r)}
                        className={`p-2 rounded-lg border text-center transition-colors duration-150 flex flex-col items-center ${
                          remainingInHand > 0
                            ? 'bg-[#1f1610] hover:bg-[#12261b] border-[#3a2c20] hover:border-emerald-500/60 text-amber-100 cursor-pointer'
                            : 'bg-[#110c08] border-[#261c14] text-stone-600 cursor-not-allowed'
                        }`}
                      >
                        <ResourceIcon resource={r} size={22} />
                        <span className="text-[10px] font-semibold mt-1">{RESOURCE_META[r].name}</span>
                        <span className="text-[10px] font-mono font-semibold text-emerald-300 mt-0.5 tabular-nums">
                          {remainingInHand}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT TRAY: WHAT I WANT IN RETURN */}
              <div className="p-4 rounded-xl bg-[#140e09] border border-[#c89b3c]/35 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#e5c26b]">
                    Solicitas
                  </span>
                  {countTotalResources(request) > 0 && (
                    <button
                      type="button"
                      onClick={() => setRequest(createEmptyResources())}
                      className="text-[11px] text-stone-400 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Limpiar
                    </button>
                  )}
                </div>

                {/* Selected Cards on the Request Tray */}
                <div className="min-h-[52px] md:min-h-[64px] p-2 md:p-2.5 rounded-lg bg-[#0d0906] border border-[#c89b3c]/20 flex items-center justify-center flex-wrap gap-1.5 md:gap-2">
                  {countTotalResources(request) === 0 ? (
                    <span className="text-[11px] md:text-xs text-stone-500">
                      {isMobile ? 'Sin cartas' : 'Selecciona cartas a cambio'}
                    </span>
                  ) : (
                    ALL_TRADE_CARDS.map(
                      (r) =>
                        (request[r] || 0) > 0 && (
                          <button
                            key={r}
                            type="button"
                            onClick={() => removeRequestCard(r)}
                            className="px-2.5 py-1 rounded-lg bg-[#2a1f14] hover:bg-[#2e1417] border border-[#c89b3c] text-amber-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors duration-150 tabular-nums"
                            title="Quitar 1"
                          >
                            <ResourceIcon resource={r} size={15} />
                            <span>
                              {(request[r] || 0)}x {RESOURCE_META[r].name}
                            </span>
                          </button>
                        )
                    )
                  )}
                </div>

                {/* Clickable Desired Resource Cards */}
                <div className={`grid ${cardGridClass}`}>
                  {tradeCards.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => addRequestCard(r)}
                      className="p-2 rounded-lg border bg-[#1f1610] hover:bg-[#2a1f14] border-[#3a2c20] hover:border-[#c89b3c] text-amber-100 text-center transition-colors duration-150 flex flex-col items-center cursor-pointer"
                    >
                      <ResourceIcon resource={r} size={22} />
                      <span className="text-[10px] font-semibold mt-1">{RESOURCE_META[r].name}</span>
                      <span className="text-[10px] font-semibold text-[#e5c26b] mt-0.5">+1</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Recipient Player Filter (All or Specific Player) */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#140e09] border border-[#33261b]">
              <span className="text-xs font-semibold text-stone-300">Destinatario</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTargetPlayerId(null)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                    targetPlayerId === null
                      ? 'bg-[#c89b3c] text-[#110c08]'
                      : 'bg-[#261c14] text-stone-300 hover:text-white'
                  }`}
                >
                  Todos
                </button>
                {otherPlayers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setTargetPlayerId(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                      targetPlayerId === p.id
                        ? 'bg-[#c89b3c] text-[#110c08]'
                        : 'bg-[#261c14] text-stone-300 hover:text-white'
                    }`}
                  >
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Submit Offer Button */}
            <button
              type="button"
              disabled={
                countTotalResources(offer) === 0 ||
                countTotalResources(request) === 0 ||
                (!parentOfferId && !tradePermission.allowed)
              }
              onClick={handleSendPlayerOffer}
              className="w-full py-3 rounded-xl bg-[#c89b3c] hover:bg-[#d6aa4b] disabled:bg-[#261c14] disabled:text-stone-500 text-[#110c08] font-bold text-sm transition-colors duration-150 cursor-pointer"
            >
              {parentOfferId ? 'Enviar contraoferta' : 'Publicar oferta'}
            </button>
          </div>
        ) : (
          /* TAB 2: VISUAL "QUEMAR CARTAS" (MARITIME PORTS & BANK EXCHANGE) */
          <div className="space-y-4">
            {/* Active Ports Banner */}
            <div className="p-3 rounded-xl bg-[#140e09] border border-[#33261b] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#e5c26b] flex items-center gap-1.5">
                <Anchor className="w-4 h-4" />
                <span>Tasas de intercambio</span>
              </span>
              {ownedPorts.length === 0 ? (
                <span className="text-xs text-stone-400">
                  Sin puertos (4:1 con la banca)
                </span>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {ownedPorts.map((pt) => (
                    <span
                      key={pt}
                      className="px-2.5 py-0.5 rounded-full bg-[#2a1f14] border border-[#c89b3c]/45 text-amber-200 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      {pt === 'GENERIC' ? (
                        <span>Puerto general 3:1</span>
                      ) : (
                        <>
                          <ResourceIcon resource={pt} size={12} />
                          <span>Puerto {RESOURCE_META[pt].name} 2:1</span>
                        </>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Step 1: Click Resource Card to Burn */}
            <div className="space-y-1.5 md:space-y-2">
              <span className="block text-xs font-semibold text-orange-300">
                Entregas
              </span>
              <div className={`grid ${cardGridClass}`}>
                {tradeCards.map((r) => {
                  const needed = ratios[r] * receiveMultiple;
                  const canAfford = (me.resources[r] || 0) >= needed;
                  const isSelected = giveRes === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setGiveRes(r)}
                      className={`p-2.5 rounded-xl border text-center transition-colors duration-150 flex flex-col items-center gap-1 cursor-pointer ${
                        isSelected
                          ? 'bg-[#2d1a0f] border-orange-400 text-amber-100'
                          : 'bg-[#140e09] border-[#33261b] text-stone-300 hover:border-[#4d3a2a]'
                      }`}
                    >
                      <ResourceIcon resource={r} size={28} />
                      <span className="text-xs font-semibold">{RESOURCE_META[r].name}</span>
                      <span className="text-[11px] text-stone-400 tabular-nums">Tienes {(me.resources[r] || 0)}</span>
                      <span
                        className={`mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-semibold tabular-nums ${
                          canAfford
                            ? 'bg-[#12261b] text-emerald-300 border border-emerald-500/40'
                            : 'bg-[#1f1610] text-stone-500'
                        }`}
                      >
                        {needed} ({ratios[r]}:1)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Click Resource Card to Receive */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="block text-xs font-semibold text-[#e5c26b]">
                  Recibes de la banca
                </span>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-stone-400">Cantidad</span>
                  {[1, 2, 3].map((mult) => (
                    <button
                      key={mult}
                      type="button"
                      onClick={() => setReceiveMultiple(mult)}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer tabular-nums transition-colors duration-150 ${
                        receiveMultiple === mult
                          ? 'bg-[#c89b3c] text-[#110c08]'
                          : 'bg-[#261c14] text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      +{mult}
                    </button>
                  ))}
                </div>
              </div>

              <div className={`grid ${cardGridClass}`}>
                {tradeCards.map((r) => {
                  const isSelected = receiveRes === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setReceiveRes(r)}
                      className={`p-2.5 rounded-xl border text-center transition-colors duration-150 flex flex-col items-center gap-1 cursor-pointer ${
                        isSelected
                          ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-100'
                          : 'bg-[#140e09] border-[#33261b] text-stone-300 hover:border-[#4d3a2a]'
                      }`}
                    >
                      <ResourceIcon resource={r} size={28} />
                      <span className="text-xs font-semibold">{RESOURCE_META[r].name}</span>
                      <span className="text-[11px] text-[#e5c26b] font-semibold tabular-nums">
                        +{receiveMultiple}
                      </span>
                      <span className="text-[10px] text-stone-500 tabular-nums">
                        Banca {gameState.bank[r]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Visual Burn Summary & Execute Button */}
            <button
              type="button"
              disabled={!canExecuteBankTrade}
              onClick={handleBankTrade}
              className={`w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2.5 transition-colors duration-150 cursor-pointer tabular-nums ${
                canExecuteBankTrade
                  ? 'bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08]'
                  : 'bg-[#261c14] text-stone-500 cursor-not-allowed'
              }`}
            >
              <Flame className="w-4 h-4" />
              <span>
                Cambiar {requiredGiveAmount} {RESOURCE_META[giveRes].name} ({ratios[giveRes]}:1)
              </span>
              <ArrowRight className="w-4 h-4" />
              <span>
                +{receiveMultiple} {RESOURCE_META[receiveRes].name}
              </span>
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};

// 4. VISUAL DEVELOPMENT CARDS ("CARTAS DE DESARROLLO") MODAL
export const DevCardModal: React.FC<{
  gameState: GameState;
  me: PlayerState;
  onClose: () => void;
  dispatchAction: (action: GameAction) => void;
}> = ({ gameState, me, onClose, dispatchAction }) => {
  const [selectedCard, setSelectedCard] = useState<DevCard | null>(null);
  const [monopolyRes, setMonopolyRes] = useState<ResourceType>('WHEAT');
  const [plentyRes1, setPlentyRes1] = useState<ResourceType>('WHEAT');
  const [plentyRes2, setPlentyRes2] = useState<ResourceType>('ORE');
  const [justBoughtCount, setJustBoughtCount] = useState<number>(0);

  const unplayedCards = me.devCards.filter((c) => !c.played);
  const buyCheck = canBuyDevCard(gameState, me.id);

  const handleBuyDevCard = () => {
    if (!buyCheck.allowed) return;
    dispatchAction({ type: 'BUY_DEV_CARD' });
    setJustBoughtCount((c) => c + 1);
  };

  const handlePlayCard = (card: DevCard) => {
    if (card.type === 'KNIGHT' || card.type === 'ROAD_BUILDING') {
      dispatchAction({ type: 'PLAY_DEV_CARD', cardId: card.id });
      onClose();
    } else {
      setSelectedCard(card);
    }
  };

  const handleConfirmSpecialCard = () => {
    if (!selectedCard) return;
    if (selectedCard.type === 'MONOPOLY') {
      dispatchAction({
        type: 'PLAY_DEV_CARD',
        cardId: selectedCard.id,
        monopolyResource: monopolyRes,
      });
    } else if (selectedCard.type === 'YEAR_OF_PLENTY') {
      dispatchAction({
        type: 'PLAY_DEV_CARD',
        cardId: selectedCard.id,
        yearOfPlentyResources: [plentyRes1, plentyRes2],
      });
    }
    onClose();
  };

  const cardArt: Record<
    DevCard['type'],
    { badge: string; desc: string; border: string; bg: string }
  > = {
    KNIGHT: {
      badge: 'Caballero',
      desc: 'Mueve al ladrón y roba 1 carta al azar a un jugador adyacente.',
      border: 'border-red-500/45',
      bg: 'bg-[#21100e]',
    },
    VICTORY_POINT: {
      badge: '+1 punto de victoria',
      desc: 'Permanece oculta en tu mano y suma 1 PV para ganar la partida.',
      border: 'border-[#c89b3c]/55',
      bg: 'bg-[#22190e]',
    },
    ROAD_BUILDING: {
      badge: 'Progreso',
      desc: 'Construye gratis hasta dos carreteras o barcos en Navegantes.',
      border: 'border-emerald-500/45',
      bg: 'bg-[#102017]',
    },
    YEAR_OF_PLENTY: {
      badge: 'Progreso',
      desc: 'Toma 2 materias primas a tu elección de la banca.',
      border: 'border-sky-500/45',
      bg: 'bg-[#101c26]',
    },
    MONOPOLY: {
      badge: 'Progreso',
      desc: 'Elige 1 materia prima y recoge todas las cartas de ese tipo de los rivales.',
      border: 'border-purple-500/45',
      bg: 'bg-[#1e1226]',
    },
  };

  const devCardRecipe: ResourceType[] = ['SHEEP', 'WHEAT', 'ORE'];

  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 cursor-pointer"
    >
      <motion.div
        variants={modalCardVariants}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dev-cards-title"
        className="w-full max-w-4xl bg-[#1a130d] border border-[#c89b3c]/45 rounded-2xl p-4 sm:p-6 shadow-xl space-y-5 max-h-[92vh] overflow-y-auto cursor-default"
      >
        <div className="flex items-center justify-between border-b border-[#2b2017] pb-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#c89b3c] shrink-0" />
            <div>
              <h3 id="dev-cards-title" className="font-display text-lg font-bold text-amber-100">
                Cartas de desarrollo ({unplayedCards.length})
              </h3>
              <p className="text-xs text-stone-400 tabular-nums">
                Coste 1 oveja, 1 trigo y 1 mineral · Quedan {gameState.devDeck.length} en el mazo.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar cartas de desarrollo"
            className="p-2 rounded-lg bg-[#261c14] hover:bg-[#33251a] text-amber-200 transition-colors duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* BUY DEVELOPMENT CARD SECTION */}
        <div className="p-4 rounded-xl bg-[#140e09] border border-[#33261b] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#e5c26b] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#c89b3c]" />
              <span>Comprar carta</span>
            </span>
            {!buyCheck.allowed && buyCheck.reason && (
              <span className="text-[11px] text-amber-200/80">{buyCheck.reason}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* The 3 Ingredient Cards */}
            <div className="flex items-center gap-2 flex-wrap">
              {devCardRecipe.map((res, idx) => {
                const hasIt = me.resources[res] >= 1;
                const meta = RESOURCE_META[res];
                return (
                  <React.Fragment key={res}>
                    <div
                      className={`px-3 py-2 rounded-xl border flex items-center gap-2 ${
                        hasIt
                          ? 'bg-[#12261b] border-emerald-500/50 text-emerald-100'
                          : 'bg-[#2e1417]/70 border-red-500/35 text-red-200 opacity-75'
                      }`}
                    >
                      <ResourceIcon resource={res} size={24} />
                      <div>
                        <div className="text-xs font-semibold">1x {meta.name}</div>
                        <div className="text-[10px] font-medium tabular-nums">
                          {hasIt ? `Tienes ${me.resources[res]}` : 'Falta'}
                        </div>
                      </div>
                    </div>
                    {idx < 2 && <span className="text-[#c89b3c] font-bold text-sm">+</span>}
                  </React.Fragment>
                );
              })}
            </div>

            {/* 1-Click Buy Dev Card Button */}
            <button
              type="button"
              disabled={!buyCheck.allowed}
              onClick={handleBuyDevCard}
              className={`px-5 py-3 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors duration-150 ${
                buyCheck.allowed
                  ? 'bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] cursor-pointer'
                  : 'bg-[#261c14] text-stone-500 cursor-not-allowed'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Comprar carta</span>
            </button>
          </div>

          {justBoughtCount > 0 && unplayedCards.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="p-2.5 rounded-lg bg-[#12261b] border border-emerald-500/50 text-emerald-200 text-xs font-medium flex items-center justify-between"
            >
              <span>
                Nueva carta adquirida:{' '}
                <strong className="text-white">
                  {unplayedCards[unplayedCards.length - 1].title}
                </strong>
              </span>
              <Sparkles className="w-4 h-4 text-[#c89b3c]" />
            </motion.div>
          )}
        </div>

        {Boolean(gameState.config.maxOneDevCardPerTurn) && gameState.turn.devCardPlayedThisTurn && (
          <div className="p-2.5 rounded-lg bg-[#2a1f14] border border-[#c89b3c]/35 text-amber-200 text-xs">
            Ya has jugado 1 carta de desarrollo en este turno.
          </div>
        )}

        {/* PLAYER'S DEVELOPMENT CARDS IN HAND */}
        {!selectedCard ? (
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#e5c26b]">
              En tu mano ({unplayedCards.length})
            </div>

            {unplayedCards.length === 0 ? (
              <div className="text-center py-8 text-sm text-stone-400 bg-[#140e09] rounded-xl border border-[#33261b]">
                No tienes cartas de desarrollo en tu mano.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {unplayedCards.map((card, idx) => {
                  const boughtThisTurnBlocked =
                    !gameState.config.allowInstantDevCards &&
                    card.boughtAtTurn === gameState.turn.turnNumber;
                  const isVP = card.type === 'VICTORY_POINT';
                  const blockedByOnePerTurn =
                    Boolean(gameState.config.maxOneDevCardPerTurn) &&
                    gameState.turn.devCardPlayedThisTurn;
                  const canPlay =
                    !isVP &&
                    !boughtThisTurnBlocked &&
                    !blockedByOnePerTurn &&
                    gameState.turn.activePlayerId === me.id &&
                    gameState.phase === 'MAIN_PHASE';
                  const meta = cardArt[card.type];
                  const cardImgSrc = getDevCardImagePath(card.type, card.title);
                  const isNewest = justBoughtCount > 0 && idx === unplayedCards.length - 1;

                  return (
                    <div
                      key={card.id}
                      role="group"
                      aria-labelledby={`dev-card-${card.id}-name`}
                      aria-describedby={`dev-card-${card.id}-effect`}
                      className={`p-3.5 rounded-xl ${meta.bg} border ${
                        isNewest ? 'border-[#e5c26b] ring-1 ring-[#c89b3c]/50' : meta.border
                      } flex flex-col justify-between gap-3 shadow-lg`}
                    >
                      {/* Authentic Illustrated Catan Development Card */}
                      <div className="flex flex-col items-center">
                        <div className="relative w-full aspect-[2/3] max-w-[200px]">
                          <img
                            src={cardImgSrc}
                            alt={card.title}
                            className="w-full h-full object-contain select-none"
                            draggable={false}
                          />
                        </div>

                        <div className="w-full mt-3 text-center px-1">
                          <h4 id={`dev-card-${card.id}-name`} className="font-display text-sm font-bold text-amber-100">
                            {card.title}
                          </h4>
                          <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full bg-black/45 border border-[#c89b3c]/35 text-amber-200 font-medium">
                            {meta.badge}
                          </span>
                          <p id={`dev-card-${card.id}-effect`} className="text-xs text-stone-300 mt-2 leading-relaxed bg-black/30 p-2.5 rounded-lg border border-white/10">
                            {meta.desc}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                        {isVP ? (
                          <span className="w-full text-center py-2 rounded-lg bg-[#2a1f14] border border-[#c89b3c]/40 text-amber-200 text-xs font-semibold">
                            +1 punto de victoria activo
                          </span>
                        ) : boughtThisTurnBlocked ? (
                          <span className="w-full text-center py-2 rounded-lg bg-[#140e09] border border-[#33261b] text-stone-400 text-[11px] font-medium">
                            Disponible el próximo turno
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canPlay}
                            onClick={() => handlePlayCard(card)}
                            className={`w-full py-2.5 rounded-lg text-xs font-bold transition-colors duration-150 ${
                              canPlay
                                ? 'bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] cursor-pointer'
                                : 'bg-[#261c14] text-stone-500 cursor-not-allowed'
                            }`}
                          >
                            Jugar carta
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Sub-selector for Year of Plenty (Invento) or Monopoly */
          <div className="space-y-4 bg-[#140e09] p-4 rounded-xl border border-[#c89b3c]/40">
            <div className="flex items-center gap-4">
              <img
                src={getDevCardImagePath(selectedCard.type, selectedCard.title)}
                alt={selectedCard.title}
                className="w-20 aspect-[2/3] object-contain shrink-0"
              />
              <div>
                <h4 className="font-display text-base font-bold text-amber-100">
                  {selectedCard.title}
                </h4>
                <p className="text-xs text-stone-300 mt-1">
                  {cardArt[selectedCard.type]?.desc}
                </p>
              </div>
            </div>

            {selectedCard.type === 'MONOPOLY' ? (
              <div className="space-y-2">
                <p className="text-xs text-stone-300 font-medium">
                  Elige el recurso que deberán entregarte los demás jugadores.
                </p>
                <div className="grid grid-cols-5 gap-2">
                  {ALL_RESOURCES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setMonopolyRes(r)}
                      className={`p-3 rounded-lg border text-center transition-colors duration-150 flex flex-col items-center cursor-pointer ${
                        monopolyRes === r
                          ? 'bg-[#2a1f14] border-[#c89b3c] text-amber-200 font-semibold'
                          : 'bg-[#1a130d] border-[#33261b] text-stone-400'
                      }`}
                    >
                      <ResourceIcon resource={r} size={28} />
                      <div className="text-xs font-semibold mt-1.5">{RESOURCE_META[r].name}</div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-stone-300 font-medium">
                  Elige los 2 recursos que quieres tomar de la banca.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#e5c26b] mb-1.5">Primer recurso</div>
                    <div className="grid grid-cols-5 gap-1">
                      {ALL_RESOURCES.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setPlentyRes1(r)}
                          className={`p-2 rounded-lg border text-center flex flex-col items-center transition-colors duration-150 cursor-pointer ${
                            plentyRes1 === r
                              ? 'bg-[#12261b] border-emerald-500/70 text-emerald-200 font-semibold'
                              : 'bg-[#1a130d] border-[#33261b] text-stone-400'
                          }`}
                        >
                          <ResourceIcon resource={r} size={20} />
                          <div className="text-[10px] mt-1">{RESOURCE_META[r].name}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#e5c26b] mb-1.5">Segundo recurso</div>
                    <div className="grid grid-cols-5 gap-1">
                      {ALL_RESOURCES.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setPlentyRes2(r)}
                          className={`p-2 rounded-lg border text-center flex flex-col items-center transition-colors duration-150 cursor-pointer ${
                            plentyRes2 === r
                              ? 'bg-[#12261b] border-emerald-500/70 text-emerald-200 font-semibold'
                              : 'bg-[#1a130d] border-[#33261b] text-stone-400'
                          }`}
                        >
                          <ResourceIcon resource={r} size={20} />
                          <div className="text-[10px] mt-1">{RESOURCE_META[r].name}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedCard(null)}
                className="flex-1 py-2.5 rounded-lg bg-[#261c14] hover:bg-[#33251a] text-stone-200 text-xs font-semibold transition-colors duration-150 cursor-pointer"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={handleConfirmSpecialCard}
                className="flex-1 py-2.5 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] text-xs font-bold transition-colors duration-150 cursor-pointer"
              >
                Confirmar carta
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};

// 5. ABANDON GAME CONFIRMATION MODAL
export const AbandonConfirmModal: React.FC<{
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ onConfirm, onCancel }) => {
  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 cursor-pointer"
    >
      <motion.div
        variants={modalCardVariants}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#1a130d] border border-red-500/45 rounded-2xl p-6 shadow-xl space-y-4 cursor-default"
      >
        <div className="flex items-center gap-2.5 text-red-400">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <h3 className="font-display text-base font-bold text-amber-100">
            ¿Abandonar la partida?
          </h3>
        </div>
        <p className="text-xs text-stone-300 leading-relaxed">
          Tus turnos quedarán en espera y podrás volver a unirte con el código de la sala.
        </p>
        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-lg bg-[#261c14] hover:bg-[#33251a] text-stone-200 text-xs font-semibold cursor-pointer transition-colors duration-150"
          >
            <span>Seguir jugando</span>
            <span className="ml-1.5 opacity-60 text-[10px] font-mono">(Esc)</span>
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs font-bold cursor-pointer transition-colors duration-150"
          >
            <span>Abandonar</span>
            <span className="ml-1.5 opacity-75 text-[10px] font-mono">(Enter)</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

// 6. DISCONNECTED PLAYER RESOLUTION BANNER
export const DisconnectResolutionBanner: React.FC<{
  gameState: GameState;
  currentPlayerId?: string;
  dispatchAction: (action: GameAction) => void;
}> = ({ gameState, currentPlayerId, dispatchAction }) => {
  const [dismissedPlayerIds, setDismissedPlayerIds] = useState<string[]>([]);
  const [secondsElapsed, setSecondsElapsed] = useState(0);

  const me = gameState.players.find((p) => p.id === currentPlayerId);
  const isHost = Boolean(me?.isHost);

  const disconnectedHumans = gameState.players.filter(
    (p) => !p.connected && !p.isBot && p.status === 'DISCONNECTED_WAITING'
  );

  const pendingTargets = disconnectedHumans.filter(
    (p) => p.id !== currentPlayerId && !dismissedPlayerIds.includes(p.id)
  );
  const target = pendingTargets[0];

  useEffect(() => {
    if (disconnectedHumans.length === 0 && dismissedPlayerIds.length > 0) {
      setDismissedPlayerIds([]);
    }
  }, [disconnectedHumans.length, dismissedPlayerIds.length]);

  useEffect(() => {
    if (!target?.id) {
      setSecondsElapsed(0);
      return;
    }
    setSecondsElapsed(0);
    const interval = setInterval(() => {
      setSecondsElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [target?.id]);

  if (disconnectedHumans.length === 0) {
    if (gameState.phase === 'PAUSED_DISCONNECT' && !dismissedPlayerIds.includes('PAUSE_CARD')) {
      return (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-full max-w-lg px-4 pointer-events-none">
          <div className="bg-[#18110c] border border-emerald-500/70 rounded-xl p-4 shadow-xl flex items-center justify-between gap-3 pointer-events-auto">
            <div className="flex items-center gap-2 text-emerald-200 text-xs font-semibold">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Todos los jugadores están conectados.</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => dispatchAction({ type: 'RESUME_GAME' })}
                className="py-2 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-stone-950 text-xs font-bold transition-colors duration-150 cursor-pointer"
              >
                Reanudar
              </button>
              <button
                type="button"
                onClick={() => {
                  setDismissedPlayerIds((prev) => [...prev, 'PAUSE_CARD']);
                  dispatchAction({ type: 'RESUME_GAME' });
                }}
                className="p-1.5 rounded-lg hover:bg-[#261c14] text-stone-400 hover:text-emerald-300 transition-colors duration-150 cursor-pointer"
                title="Cerrar y reanudar"
                aria-label="Cerrar y reanudar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      );
    }
    return null;
  }

  if (!target) {
    return null;
  }

  const canDismiss = !isHost || secondsElapsed >= 10;

  return (
    <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-full max-w-xl px-4 pointer-events-none">
      <div className="bg-[#18110c] border border-[#c89b3c] rounded-xl p-4 shadow-xl space-y-3 pointer-events-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-amber-200 text-xs font-semibold">
            <PauseCircle className="w-4 h-4 shrink-0 text-[#c89b3c]" />
            <span>
              {target.name} se ha desconectado.
            </span>
          </div>

          {canDismiss ? (
            <button
              type="button"
              onClick={() => setDismissedPlayerIds((prev) => [...prev, target.id])}
              className="p-1.5 rounded-lg bg-[#261c14] hover:bg-[#33251a] text-stone-300 hover:text-amber-200 transition-colors duration-150 cursor-pointer border border-[#3a2c20]"
              title="Cerrar aviso"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#120d09] border border-[#33261b] text-[10px] text-stone-400 font-mono shrink-0 tabular-nums">
              <span>Cerrar en</span>
              <span className="text-[#e5c26b] font-semibold">{10 - secondsElapsed}s</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          {gameState.phase === 'PAUSED_DISCONNECT' ? (
            <button
              type="button"
              onClick={() => dispatchAction({ type: 'RESUME_GAME' })}
              className="py-2 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold text-xs transition-colors duration-150 cursor-pointer"
            >
              Reanudar partida
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                dispatchAction({
                  type: 'HANDLE_DISCONNECTED_PLAYER',
                  targetPlayerId: target.id,
                  resolution: 'WAIT_PAUSE',
                })
              }
              className="py-2 px-2.5 rounded-lg bg-[#2a1f14] hover:bg-[#38291b] border border-[#c89b3c]/45 text-amber-200 text-xs font-semibold transition-colors duration-150 cursor-pointer"
            >
              Pausar y esperar
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              dispatchAction({
                type: 'HANDLE_DISCONNECTED_PLAYER',
                targetPlayerId: target.id,
                resolution: 'FREEZE_SKIP',
              })
            }
            className="py-2 px-2.5 rounded-lg bg-[#163447] hover:bg-[#1c4259] border border-sky-400/45 text-sky-200 text-xs font-semibold transition-colors duration-150 cursor-pointer"
          >
            Omitir turnos
          </button>
          <button
            type="button"
            onClick={() =>
              dispatchAction({
                type: 'HANDLE_DISCONNECTED_PLAYER',
                targetPlayerId: target.id,
                resolution: 'CONVERT_TO_BOT',
              })
            }
            className="py-2 px-2.5 rounded-lg bg-[#221d38] hover:bg-[#2c2548] border border-indigo-400/45 text-indigo-200 text-xs font-semibold transition-colors duration-150 cursor-pointer"
          >
            Sustituir por bot
          </button>
          {canDismiss ? (
            <button
              type="button"
              onClick={() => setDismissedPlayerIds((prev) => [...prev, target.id])}
              className="py-2 px-2.5 rounded-lg bg-[#261c14] hover:bg-[#33251a] border border-[#3a2c20] text-stone-300 text-xs font-semibold transition-colors duration-150 cursor-pointer"
            >
              Cerrar
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="py-2 px-2.5 rounded-lg bg-[#140e09] border border-[#2b2017] text-stone-500 text-xs font-semibold cursor-not-allowed tabular-nums"
            >
              Cerrar ({10 - secondsElapsed}s)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

// 7. VICTORY MODAL (GAME OVER)
export const VictoryModal: React.FC<{
  gameState: GameState;
  onExitToMenu: () => void;
}> = ({ gameState, onExitToMenu }) => {
  const [isViewingMap, setIsViewingMap] = useState(false);
  const winner = gameState.players.find((p) => p.id === gameState.winnerId);
  const sortedPlayers = [...gameState.players].sort(
    (a, b) => b.totalVictoryPoints - a.totalVictoryPoints
  );

  if (isViewingMap) {
    return (
      <div className="fixed top-4 inset-x-0 z-50 flex justify-center pointer-events-none px-4">
        <motion.div
          initial={{ y: -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -12, opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#160f0a] border border-[#c89b3c] shadow-xl text-amber-100 max-w-2xl w-full"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="w-5 h-5 text-[#c89b3c] shrink-0" />
            <div className="text-sm font-bold truncate tabular-nums">
              Victoria de {winner?.name} ({winner?.totalVictoryPoints} PV)
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsViewingMap(false)}
              className="px-3.5 py-2 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] font-bold text-xs cursor-pointer flex items-center gap-1.5 transition-colors duration-150"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Ver resumen</span>
            </button>
            <button
              type="button"
              onClick={onExitToMenu}
              className="px-3.5 py-2 rounded-lg bg-[#261c14] hover:bg-[#33251a] text-stone-200 font-semibold text-xs cursor-pointer transition-colors duration-150"
            >
              Salir al menú
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
    >
      <motion.div
        variants={modalCardVariants}
        className="w-full max-w-xl bg-[#1a130d] border border-[#c89b3c]/60 rounded-2xl p-6 sm:p-7 shadow-xl space-y-6 text-center"
      >
        <Trophy className="w-10 h-10 text-[#e5c26b] mx-auto" />

        <div>
          <h2 className="font-display text-3xl font-bold text-amber-100">
            {winner?.name}
          </h2>
          <p className="text-xs text-stone-300 mt-1 tabular-nums">
            Ha alcanzado{' '}
            <strong className="text-[#e5c26b]">{winner?.totalVictoryPoints} PV</strong>{' '}
            (meta {gameState.config.victoryPointsTarget} PV).
          </p>
        </div>

        <div className="space-y-2 text-left">
          {sortedPlayers.map((p, idx) => {
            const hiddenVP = p.devCards.filter((c) => c.type === 'VICTORY_POINT').length;
            const hasLongest = gameState.longestRoadPlayerId === p.id;
            const hasArmy = gameState.largestArmyPlayerId === p.id;
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between px-4 py-3 rounded-xl border ${
                  idx === 0
                    ? 'bg-[#2a1f14] border-[#c89b3c]'
                    : 'bg-[#140e09] border-[#33261b]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-bold text-[#e5c26b] tabular-nums">#{idx + 1}</span>
                  <div>
                    <div className="text-sm font-semibold text-amber-100">{p.name}</div>
                    <div className="text-[11px] text-stone-400 flex flex-wrap gap-2 tabular-nums">
                      <span>Ruta {p.longestRoadLength}</span>
                      <span>Caballeros {p.knightsPlayed}</span>
                      {hasLongest && <span className="text-[#e5c26b]">Gran Ruta (+2)</span>}
                      {hasArmy && <span className="text-[#e5c26b]">Gran Ejército (+2)</span>}
                      {hiddenVP > 0 && (
                        <span className="text-amber-200">Cartas PV +{hiddenVP}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-lg font-bold text-[#e5c26b] tabular-nums">
                  {p.totalVictoryPoints} PV
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setIsViewingMap(true)}
            className="flex-1 py-3 rounded-xl bg-[#261c14] hover:bg-[#33251a] border border-[#c89b3c]/50 text-amber-200 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150"
          >
            <Map className="w-4 h-4 text-[#c89b3c]" />
            <span>Ver mapa final</span>
          </button>
          <button
            type="button"
            onClick={onExitToMenu}
            className="flex-1 py-3 rounded-xl bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] font-bold text-sm cursor-pointer transition-colors duration-150"
          >
            Volver al menú
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
