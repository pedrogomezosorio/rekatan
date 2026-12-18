import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Compass,
  Crown,
  Globe,
  LogIn,
  PlusCircle,
  SlidersHorizontal,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { AVATAR_LIST, PLAYER_COLORS } from '../../shared/constants';
import { PlayerColor } from '../../shared/types';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import { AvatarIcon } from '../UI/ResourceIcon';

export const MainMenu: React.FC = () => {
  const isMobile = useIsMobileViewport();
  const {
    playerName,
    setPlayerName,
    playerColor,
    setPlayerColor,
    playerAvatar,
    setPlayerAvatar,
    lowEndPcMode,
    setLowEndPcMode,
    serverUrl,
    updateServerUrl,
    connected,
    createRoom,
    createOfflineBotRoom,
    joinRoom,
  } = useGame();

  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [customUrlInput, setCustomUrlInput] = useState<string>(serverUrl);
  const [showServerConfig, setShowServerConfig] = useState<boolean>(false);

  useEffect(() => {
    setCustomUrlInput(serverUrl);
  }, [serverUrl]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      setJoinCodeInput(code.toUpperCase());
    }
  }, []);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createRoom();
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    joinRoom(joinCodeInput);
  };

  if (isMobile) {
    return (
      <div
        className="mobile-main-menu relative h-[100dvh] w-full overflow-hidden bg-[#110c08] text-stone-100 flex flex-col justify-between"
        style={{
          paddingTop: 'max(10px, env(safe-area-inset-top))',
          paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
          paddingLeft: 'max(12px, env(safe-area-inset-left))',
          paddingRight: 'max(12px, env(safe-area-inset-right))',
        }}
      >
        {/* Compact Top Bar: Small Logo + Connection Status */}
        <div className="relative z-10 flex items-center justify-between gap-2 shrink-0 pb-1">
          <h1 className="font-display text-xl font-bold tracking-widest text-[#e5c26b]">
            CATAN
          </h1>
          <button
            type="button"
            onClick={() => setShowServerConfig((v) => !v)}
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border cursor-pointer transition-colors duration-150 ${
              connected
                ? 'bg-[#12261b] border-emerald-500/40 text-emerald-300'
                : 'bg-[#2a1c0e] border-[#c89b3c]/60 text-[#f0d084]'
            }`}
          >
            {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            <span>{connected ? 'En línea' : 'Servidor'}</span>
          </button>
        </div>

        {/* Main Compact Zero-Scroll Content (adapts to Portrait 1-col & Landscape 2-col) */}
        <div className="mobile-main-grid relative z-10 flex-1 min-h-0 flex flex-col justify-center gap-2.5 max-w-md w-full mx-auto">
          {/* Profile Card: Name + Emblem + Color */}
          <div className="p-3 rounded-xl bg-[#1a130d] border border-[#c89b3c]/25 shadow-lg space-y-2.5">
            <div>
              <label
                htmlFor="mobile-player-name"
                className="block text-[11px] font-medium text-[#c9bba9] mb-1"
              >
                Nombre
              </label>
              <input
                id="mobile-player-name"
                type="text"
                maxLength={33}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Ana"
                className="w-full px-3 py-1.5 rounded-lg bg-[#120d09] border border-[#3a2c20] focus:border-[#c89b3c] focus:outline-none text-stone-100 font-medium text-base"
              />
            </div>

            <div>
              <span className="block text-[11px] font-medium text-[#c9bba9] mb-1">
                Emblema
              </span>
              <div className="grid grid-cols-8 gap-1">
                {AVATAR_LIST.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setPlayerAvatar(av)}
                    className={`h-8 rounded-lg flex items-center justify-center text-sm transition-colors duration-150 cursor-pointer overflow-hidden p-0.5 ${
                      playerAvatar === av
                        ? 'bg-[#c89b3c]/20 border border-[#c89b3c] ring-1 ring-[#c89b3c]/50'
                        : 'bg-[#241b13] border border-[#3a2c20]'
                    }`}
                  >
                    <AvatarIcon avatar={av} className="w-5 h-5" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-[#c9bba9] mb-1">
                Color
              </span>
              <div className="grid grid-cols-6 gap-1.5">
                {(Object.keys(PLAYER_COLORS) as PlayerColor[]).map((colorKey) => {
                  const cfg = PLAYER_COLORS[colorKey];
                  const selected = playerColor === colorKey;
                  return (
                    <button
                      key={colorKey}
                      type="button"
                      onClick={() => setPlayerColor(colorKey)}
                      aria-label={cfg.name}
                      className={`h-9 rounded-lg border flex items-center justify-center transition-colors duration-150 cursor-pointer ${
                        selected
                          ? 'bg-[#281e15] border-[#c89b3c] ring-1 ring-[#c89b3c]/40'
                          : 'bg-[#120d09] border-[#33261b]'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full border flex items-center justify-center"
                        style={{
                          backgroundColor: cfg.primary,
                          borderColor: cfg.stroke,
                        }}
                      >
                        {selected && <Check className="w-3 h-3 text-white" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Room Actions Card: Create Room / Offline Bots + Join Code */}
          <div className="p-3 rounded-xl bg-[#1a130d] border border-[#c89b3c]/25 shadow-lg space-y-2">
            {connected ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCreate}
                  className="w-full py-2.5 px-3 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 shrink-0" />
                  <span>Crear sala</span>
                </button>
                <button
                  type="button"
                  onClick={() => createOfflineBotRoom()}
                  className="w-full py-2.5 px-2.5 rounded-lg bg-[#221912] hover:bg-[#2c2017] border border-[#c89b3c]/40 text-amber-100 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                >
                  <Bot className="w-4 h-4 text-[#e5c26b] shrink-0" />
                  <span>Solo bots offline</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => createOfflineBotRoom()}
                className="w-full py-2.5 px-4 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] font-bold text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
              >
                <Bot className="w-4 h-4 shrink-0" />
                <span>Jugar sin conexión (bots)</span>
              </button>
            )}

            <form onSubmit={handleJoin} className="flex items-center gap-2">
              <label htmlFor="mobile-room-code" className="sr-only">
                Código de sala
              </label>
              <input
                id="mobile-room-code"
                type="text"
                maxLength={6}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="CAT42X"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#120d09] border border-[#3a2c20] focus:border-[#4b9bc4] focus:outline-none text-center font-mono text-base font-semibold tracking-widest uppercase text-sky-200"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#245c7a] hover:bg-[#2c6e91] text-white font-semibold text-sm flex items-center gap-1.5 shrink-0 transition-colors duration-150 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Unirse</span>
              </button>
            </form>
          </div>
        </div>

        <div className="shrink-0 h-1" />

        {/* Optional Server Config Popover (only when user taps status pill) */}
        {showServerConfig && (
          <div
            onClick={() => setShowServerConfig(false)}
            className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm p-4 rounded-xl bg-[#1a130d] border border-[#c89b3c]/35 space-y-2.5 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#e5c26b] flex items-center gap-1.5">
                  <Globe className="w-4 h-4" />
                  Servidor de partida
                </span>
                <button
                  type="button"
                  onClick={() => setShowServerConfig(false)}
                  className="text-xs text-stone-400 hover:text-stone-200 px-2 py-0.5 rounded-md bg-[#261c14] transition-colors duration-150"
                >
                  Cerrar
                </button>
              </div>
              <div className="flex gap-2">
                <label htmlFor="mobile-server-url" className="sr-only">
                  Dirección del servidor
                </label>
                <input
                  id="mobile-server-url"
                  type="text"
                  value={customUrlInput}
                  onChange={(e) => setCustomUrlInput(e.target.value)}
                  placeholder="https://...ngrok-free.dev"
                  className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-[#120d09] border border-[#3a2c20] text-sm font-mono text-amber-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    updateServerUrl(customUrlInput);
                    setShowServerConfig(false);
                  }}
                  className="px-3 py-2 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] font-semibold text-xs shrink-0 transition-colors duration-150"
                >
                  Conectar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative min-h-screen min-h-[100dvh] w-full flex items-center justify-center p-4 overflow-y-auto bg-[#110c08] text-stone-100">
      {/* Main Tabletop Container */}
      <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-[#1a130d] border border-[#c89b3c]/25 rounded-2xl shadow-xl overflow-hidden">
        {/* Left Branding Column */}
        <div className="lg:col-span-5 p-8 flex flex-col justify-between bg-[#140e09] border-b lg:border-b-0 lg:border-r border-[#33261b]">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-wide text-[#e5c26b]">
              CATAN
            </h1>
            <p className="text-sm text-[#c9bba9] mt-2 leading-relaxed">
              Un proyecto hecho con fines lúdicos y educativos en honor al gran juego de mesa, creado por gomesixio.
            </p>

            <div className="mt-6 space-y-3 text-xs text-stone-300 leading-relaxed">
              <div className="flex items-start gap-2.5">
                <Compass className="w-4 h-4 text-[#c89b3c] shrink-0 mt-0.5" />
                <span>Tablero con losetas ilustradas y partidas de 2 a 6 jugadores.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Crown className="w-4 h-4 text-[#c89b3c] shrink-0 mt-0.5" />
                <span>
                  Incluye <em>Navegantes</em>, <em>Ciudades y Caballeros</em>,{' '}
                  <em>Mercaderes y Bárbaros</em>, <em>Piratas y Exploradores</em> y editor de mapas.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <SlidersHorizontal className="w-4 h-4 text-[#c89b3c] shrink-0 mt-0.5" />
                <span>
                  Reglas de la casa configurables, temporizador de turno y partidas en línea.
                </span>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-[#2b2017] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#c89b3c]" />
                <span>Servidor</span>
              </span>
              <button
                type="button"
                onClick={() => setShowServerConfig(!showServerConfig)}
                className={`inline-flex items-center gap-1.5 font-semibold text-xs px-2.5 py-1 rounded-lg border transition-colors duration-150 cursor-pointer ${
                  connected
                    ? 'text-emerald-300 bg-[#12261b] border-emerald-500/30 hover:border-emerald-500/60'
                    : 'text-[#f0d084] bg-[#2a1c0e] border-[#c89b3c]/50 hover:border-[#c89b3c]'
                }`}
                title="Configurar dirección del servidor"
              >
                {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                <span>{connected ? 'Conectado' : 'Sin conexión'}</span>
              </button>
            </div>

            {/* Server Configuration Drawer */}
            {showServerConfig && (
              <div className="p-3 rounded-xl bg-[#110c08] border border-[#3a2c20] text-xs space-y-2">
                <div className="flex items-center gap-1.5 text-[#e5c26b] font-semibold">
                  <Globe className="w-3.5 h-3.5" />
                  <span>Dirección del servidor</span>
                </div>
                <p className="text-[11px] text-stone-400 leading-snug">
                  Pega la URL o IP local del anfitrión si juegas en remoto.
                </p>
                <div className="flex gap-2">
                  <label htmlFor="desktop-server-url" className="sr-only">
                    Dirección del servidor
                  </label>
                  <input
                    id="desktop-server-url"
                    type="text"
                    value={customUrlInput}
                    onChange={(e) => setCustomUrlInput(e.target.value)}
                    placeholder="https://...ngrok-free.dev"
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#1a130d] border border-[#3a2c20] text-xs font-mono text-amber-100 focus:outline-none focus:border-[#c89b3c]"
                  />
                  <button
                    type="button"
                    onClick={() => updateServerUrl(customUrlInput)}
                    className="px-3 py-1.5 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] font-semibold text-xs flex items-center gap-1 transition-colors duration-150 cursor-pointer shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Conectar</span>
                  </button>
                </div>
                <div className="text-[10px] text-stone-400 flex items-center justify-between pt-1">
                  <span className="truncate max-w-[170px]" title={serverUrl}>
                    Actual <span className="text-stone-200 font-mono">{serverUrl}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomUrlInput('http://localhost:3000');
                      updateServerUrl('http://localhost:3000');
                    }}
                    className="text-[#e5c26b] hover:underline cursor-pointer ml-2"
                  >
                    Usar servidor local
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 p-8 space-y-6">
          {/* Player Identity */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-stone-100">Perfil</h2>

            <div>
              <label
                htmlFor="desktop-player-name"
                className="block text-xs font-medium text-[#c9bba9] mb-1.5"
              >
                Nombre
              </label>
              <input
                id="desktop-player-name"
                type="text"
                maxLength={33}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Ana"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#120d09] border border-[#3a2c20] focus:border-[#c89b3c] focus:outline-none text-stone-100 font-medium text-sm"
              />
            </div>

            {/* Avatar Selector */}
            <div>
              <span className="block text-xs font-medium text-[#c9bba9] mb-1.5">
                Emblema
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {AVATAR_LIST.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setPlayerAvatar(av)}
                    className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg transition-colors duration-150 cursor-pointer overflow-hidden p-1 ${
                      playerAvatar === av
                        ? 'bg-[#c89b3c]/20 border border-[#c89b3c] ring-1 ring-[#c89b3c]/50'
                        : 'bg-[#241b13] border border-[#3a2c20] hover:border-[#5c4633]'
                    }`}
                  >
                    <AvatarIcon avatar={av} className="w-7 h-7" />
                  </button>
                ))}
              </div>
            </div>

            {/* Color Selector */}
            <div>
              <span className="block text-xs font-medium text-[#c9bba9] mb-1.5">
                Color
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {(Object.keys(PLAYER_COLORS) as PlayerColor[]).map((colorKey) => {
                  const cfg = PLAYER_COLORS[colorKey];
                  const selected = playerColor === colorKey;
                  return (
                    <button
                      key={colorKey}
                      type="button"
                      onClick={() => setPlayerColor(colorKey)}
                      className={`flex flex-col items-center gap-1 p-2 rounded-lg border transition-colors duration-150 cursor-pointer ${
                        selected
                          ? 'bg-[#281e15] border-[#c89b3c] ring-1 ring-[#c89b3c]/40'
                          : 'bg-[#140e09] border-[#33261b] hover:border-[#4d3a2a]'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-full border"
                        style={{
                          backgroundColor: cfg.primary,
                          borderColor: cfg.stroke,
                        }}
                      />
                      <span className="text-[10px] font-medium text-stone-300 truncate max-w-full">
                        {cfg.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="h-px bg-[#2b2017]" />

          {/* Create or Join Room */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-stone-100">Sala</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Create Room Card */}
              <div className="p-4 rounded-xl bg-[#221912] border border-[#c89b3c]/30 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#e5c26b]">Nueva partida</h3>
                  <p className="text-xs text-stone-300 mt-1 leading-relaxed">
                    {connected
                      ? 'Configura expansiones, mapa y reglas de la casa.'
                      : 'Sin conexión: juega contra bots en local con todas las expansiones.'}
                  </p>
                </div>
                <div className="space-y-2">
                  {connected ? (
                    <>
                      <button
                        type="button"
                        onClick={handleCreate}
                        className="w-full py-2.5 px-4 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] font-bold text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>Crear sala</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => createOfflineBotRoom()}
                        className="w-full py-2 px-3 rounded-lg bg-[#18110c] hover:bg-[#241a12] border border-[#c89b3c]/35 text-amber-100 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                      >
                        <Bot className="w-3.5 h-3.5 text-[#e5c26b]" />
                        <span>Jugar sin conexión (solo bots)</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => createOfflineBotRoom()}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#c89b3c] hover:bg-[#d6aa4b] text-[#110c08] font-bold text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
                    >
                      <Bot className="w-4 h-4" />
                      <span>Jugar sin conexión (bots)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Join Room Card */}
              <form
                onSubmit={handleJoin}
                className="p-4 rounded-xl bg-[#140e09] border border-[#33261b] flex flex-col justify-between"
              >
                <div>
                  <label
                    htmlFor="desktop-room-code"
                    className="block text-sm font-semibold text-sky-300"
                  >
                    Código de invitación
                  </label>
                  <input
                    id="desktop-room-code"
                    type="text"
                    maxLength={6}
                    value={joinCodeInput}
                    disabled={!connected}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="CAT42X"
                    className="mt-2.5 w-full px-3 py-2 rounded-lg bg-[#1c140e] border border-[#3a2c20] focus:border-[#4b9bc4] focus:outline-none text-center font-mono text-base font-semibold tracking-widest uppercase text-sky-200 disabled:opacity-45"
                  />
                </div>
                <div className="mt-3 space-y-1.5">
                  <button
                    type="submit"
                    disabled={!connected}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#245c7a] hover:bg-[#2c6e91] disabled:bg-[#1a2832] disabled:text-stone-400 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Unirse a la sala</span>
                  </button>
                  {!connected && (
                    <p className="text-[11px] text-stone-400 text-center">
                      Unirse a otra sala requiere conexión
                    </p>
                  )}
                </div>
              </form>
            </div>

            {/* Performance Mode Switch */}
            <div className="p-3.5 rounded-xl bg-[#140e09] border border-[#33261b] flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#e5c26b]">
                  Animaciones simplificadas
                </div>
                <div className="text-[11px] text-stone-400">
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
        </div>
      </div>
    </div>
  );
};
