import { BRANCH_META } from '../../shared/citiesKnightsConfig';
import {
  EP_TILE_ASSETS,
  EP_TOKEN_ASSETS,
  MB_TILE_ASSETS,
  MB_TOKEN_ASSETS,
  getBridgeToken,
  getCommodityTokenImage,
  getEPCargoToken,
  getEPFishGroundTileImage,
  getEPHarborCityToken,
  getEPShipToken,
  getEPSpiceTileImage,
  getEPUnitToken,
  getWagonPieceToken,
} from '../../shared/expansionsConfig';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ZoomIn, ZoomOut, RotateCcw, ShieldAlert, X } from 'lucide-react';
import {
  BoardState,
  Edge,
  Hex,
  PlayerState,
  PortType,
  ResourceType,
  TerrainType,
  Vertex,
  GameState,
} from '../../shared/types';
import {
  ALL_TRADE_CARDS,
  GENERIC_PORT_ICON_PATH,
  PLAYER_COLORS,
  RESOURCE_ICON_PATHS,
  RESOURCE_META,
  TERRAIN_META,
} from '../../shared/constants';
import {
  DEFAULT_HEX_SIZE,
  getHexCornerPoints,
  getRedNumberConflictHexIds,
} from '../../shared/engine/HexGrid';
import { Hexagon } from './Hexagon';
import { ResourceIcon } from '../UI/ResourceIcon';
import { BoardCamera, BoardCameraBounds, normalizeBoardCamera, zoomBoardCamera } from '../../shared/boardCamera';

export interface EditorToolState {
  active: boolean;
  mode: 'SWAP' | 'PAINT_TERRAIN' | 'SET_NUMBER' | 'SET_PORT';
  selectedTerrain: TerrainType;
  selectedNumber: number;
  selectedPort: PortType | null;
}

export interface HexBoardSVGProps {
  board: BoardState;
  players: PlayerState[];
  validSettlementIds?: string[];
  highlightedVertexId?: string | null;
  validCityIds?: string[];
  validRoadIds?: string[];
  validShipIds?: string[];
  validMovableShipIds?: string[];
  selectedMovableShipId?: string | null;
  isMovingRobber?: boolean;
  isMovingPirate?: boolean;
  producingHexIds?: string[];
  onVertexClick?: (vertexId: string) => void;
  onEdgeClick?: (edgeId: string) => void;
  onHexClick?: (hexId: string) => void;
  editorTool?: EditorToolState;
  onCustomSwapHexes?: (hexIdA: string, hexIdB: string) => void;
  onCustomSetTerrain?: (hexId: string, terrain: TerrainType) => void;
  onCustomSetNumber?: (hexId: string, num: number | null) => void;
  onCustomSetPort?: (edgeId: string, port: PortType | null) => void;
  lowEndPcMode?: boolean;
  lockBoardPan?: boolean;
  lastEvent?: GameState['lastEvent'];
  isCitiesKnights?: boolean;
  validCKVertexIds?: string[];
  validCKEdgeIds?: string[];
  validCKHexIds?: string[];
  onCKVertexClick?: (vertexId: string) => void;
  onCKEdgeClick?: (edgeId: string) => void;
  onCKHexClick?: (hexId: string) => void;
  onMerchantClick?: () => void;
  barbarians?: GameState['barbarians'];
  explorersPirates?: GameState['explorersPirates'];
}

export const HexBoardSVG: React.FC<HexBoardSVGProps> = ({
  board,
  players,
  validSettlementIds = [],
  highlightedVertexId = null,
  validCityIds = [],
  validRoadIds = [],
  validShipIds = [],
  validMovableShipIds = [],
  selectedMovableShipId = null,
  isMovingRobber = false,
  isMovingPirate = false,
  producingHexIds = [],
  onVertexClick,
  onEdgeClick,
  onHexClick,
  editorTool,
  onCustomSwapHexes,
  onCustomSetTerrain,
  onCustomSetNumber,
  onCustomSetPort,
  lowEndPcMode = false,
  lockBoardPan = false,
  lastEvent,
  isCitiesKnights = false,
  validCKVertexIds = [],
  validCKEdgeIds = [],
  validCKHexIds = [],
  onCKVertexClick,
  onCKEdgeClick,
  onCKHexClick,
  onMerchantClick,
  barbarians,
  explorersPirates,
}) => {
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const showCoords = false;
  const [swapSourceHexId, setSwapSourceHexId] = useState<string | null>(null);
  const [robberImpact, setRobberImpact] = useState<boolean>(false);
  const [inspectedHexId, setInspectedHexId] = useState<string | null>(null);
  const [popoverAnchor, setPopoverAnchor] = useState<{
    left: number;
    top: number;
    openDown: boolean;
  } | null>(null);
  const visibleHexes = useMemo(
    () => [...(board.decorativeSeaHexes || []), ...Object.values(board.hexes)],
    [board.hexes, board.decorativeSeaHexes]
  );

  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cameraGroupRef = useRef<SVGGElement | null>(null);
  const lowEndRef = useRef<boolean>(lowEndPcMode);
  const lockPanRef = useRef<boolean>(lockBoardPan);

  useEffect(() => {
    lowEndRef.current = lowEndPcMode;
  }, [lowEndPcMode]);

  // Dynamic SVG viewBox computation based on active board bounding box (fits 19 up to 96 hex layouts)
  const { vbMinX, vbMinY, vbWidth, vbHeight, viewBoxStr, cameraBounds } = useMemo(() => {
    const hexList = visibleHexes;
    if (hexList.length === 0) {
      return {
        vbMinX: -480,
        vbMinY: -420,
        vbWidth: 960,
        vbHeight: 840,
        viewBoxStr: '-480 -420 960 840',
        cameraBounds: { maxX: 680, maxY: 560 } as BoardCameraBounds,
      };
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const h of hexList) {
      minX = Math.min(minX, h.center.x - DEFAULT_HEX_SIZE * 1.15);
      maxX = Math.max(maxX, h.center.x + DEFAULT_HEX_SIZE * 1.15);
      minY = Math.min(minY, h.center.y - DEFAULT_HEX_SIZE * 1.15);
      maxY = Math.max(maxY, h.center.y + DEFAULT_HEX_SIZE * 1.15);
    }
    const width = Math.max(960, Math.round(maxX - minX + 80));
    const height = Math.max(840, Math.round(maxY - minY + 80));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const vx = Math.round(cx - width / 2);
    const vy = Math.round(cy - height / 2);
    return {
      vbMinX: vx,
      vbMinY: vy,
      vbWidth: width,
      vbHeight: height,
      viewBoxStr: `${vx} ${vy} ${width} ${height}`,
      cameraBounds: {
        maxX: Math.max(680, Math.round(width * 0.85)),
        maxY: Math.max(560, Math.round(height * 0.85)),
      } as BoardCameraBounds,
    };
  }, [visibleHexes]);

  const cameraBoundsRef = useRef<BoardCameraBounds>(cameraBounds);
  useEffect(() => {
    cameraBoundsRef.current = cameraBounds;
  }, [cameraBounds]);

  // On-demand Wakeable Smooth Interpolated & Inertial Camera State (0% CPU when idle)
  const targetCamRef = useRef<{ x: number; y: number; zoom: number }>({
    x: 0,
    y: 0,
    zoom: 1,
  });
  const currentCamRef = useRef<{ x: number; y: number; zoom: number }>({
    x: 0,
    y: 0,
    zoom: 1,
  });
  const rafIdRef = useRef<number | null>(null);
  const velocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const isDraggingRef = useRef<boolean>(false);
  const lastPointerRef = useRef<{ x: number; y: number; time: number }>({
    x: 0,
    y: 0,
    time: 0,
  });
  const dragStartClientRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const didMoveRef = useRef<boolean>(false);
  const lastTapTimeRef = useRef<number>(0);

  const commitCameraTransform = useCallback((cam: BoardCamera) => {
    cameraGroupRef.current?.setAttribute(
      'transform',
      `translate(${cam.x.toFixed(2)}, ${cam.y.toFixed(2)}) scale(${cam.zoom.toFixed(4)})`
    );
  }, []);

  const wakeCameraLoop = useCallback(() => {
    if (rafIdRef.current !== null) return;

    const tick = () => {
      const bounds = cameraBoundsRef.current;
      const target = (targetCamRef.current = normalizeBoardCamera(targetCamRef.current, bounds));
      const cur = (currentCamRef.current = normalizeBoardCamera(currentCamRef.current, bounds));
      const vel = velocityRef.current;
      if (!Number.isFinite(vel.vx) || !Number.isFinite(vel.vy)) {
        vel.vx = 0;
        vel.vy = 0;
      }

      if (lockPanRef.current) {
        target.x = 0;
        target.y = 0;
        vel.vx = 0;
        vel.vy = 0;
      } else if (!isDraggingRef.current && (Math.abs(vel.vx) > 0.05 || Math.abs(vel.vy) > 0.05)) {
        target.x += vel.vx;
        target.y += vel.vy;
        vel.vx *= 0.91;
        vel.vy *= 0.91;
      } else if (!isDraggingRef.current) {
        vel.vx = 0;
        vel.vy = 0;
      }

      target.x = Math.max(-bounds.maxX, Math.min(bounds.maxX, target.x));
      target.y = Math.max(-bounds.maxY, Math.min(bounds.maxY, target.y));

      const lerpFactor = isDraggingRef.current ? 0.42 : lowEndRef.current ? 0.36 : 0.2;
      const zoomLerp = lowEndRef.current ? 0.38 : 0.22;
      cur.x += (target.x - cur.x) * lerpFactor;
      cur.y += (target.y - cur.y) * lerpFactor;
      cur.zoom += (target.zoom - cur.zoom) * zoomLerp;

      const settled =
        !isDraggingRef.current &&
        Math.abs(vel.vx) <= 0.05 &&
        Math.abs(vel.vy) <= 0.05 &&
        Math.abs(target.x - cur.x) < 0.08 &&
        Math.abs(target.y - cur.y) < 0.08 &&
        Math.abs(target.zoom - cur.zoom) < 0.0005;

      if (settled) {
        cur.x = target.x;
        cur.y = target.y;
        cur.zoom = target.zoom;
        commitCameraTransform(cur);
        rafIdRef.current = null;
        return;
      }

      commitCameraTransform(cur);
      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, [commitCameraTransform]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  const applyCamera = useCallback(
    (camera: BoardCamera) => {
      const bounds = cameraBoundsRef.current;
      const clamped = normalizeBoardCamera(
        lockPanRef.current ? { ...camera, x: 0, y: 0 } : camera,
        bounds
      );
      targetCamRef.current = { ...clamped };
      currentCamRef.current = { ...clamped };
      commitCameraTransform(clamped);
    },
    [commitCameraTransform]
  );

  useEffect(() => {
    lockPanRef.current = lockBoardPan;
    if (lockBoardPan) {
      velocityRef.current = { vx: 0, vy: 0 };
      applyCamera({ x: 0, y: 0, zoom: targetCamRef.current.zoom });
    }
  }, [lockBoardPan, applyCamera]);

  useEffect(() => {
    applyCamera({ x: 0, y: 0, zoom: 1 });
  }, [
    applyCamera,
    board.mode,
    board.seafarersScenario,
    board.seafarersBoardSize,
    barbarians?.scenario,
    explorersPirates?.scenario,
  ]);

  const prevRobberHexRef = useRef<string>(board.robberHexId);

  // Discreet Highlight for recently built items (Roads, Ships, Settlements, Cities)
  const [highlightedBuiltItem, setHighlightedBuiltItem] = useState<{
    type: 'ROAD' | 'SHIP' | 'SETTLEMENT' | 'CITY';
    vertexId?: string;
    edgeId?: string;
    playerId: string;
  } | null>(null);

  // Track cities downgraded to settlements by Barbarian Attacks
  const [downgradedVertexIds, setDowngradedVertexIds] = useState<string[]>([]);
  const prevVertexBuildingsRef = useRef<Record<string, string | null>>({});

  useEffect(() => {
    const prevMap = prevVertexBuildingsRef.current;
    const newlyDowngraded: string[] = [];
    for (const v of Object.values(board.vertices)) {
      if (prevMap[v.id] === 'CITY' && v.building === 'SETTLEMENT') {
        newlyDowngraded.push(v.id);
      }
      prevMap[v.id] = v.building;
    }
    if (lastEvent?.downgradedCityVertexIds?.length) {
      for (const vid of lastEvent.downgradedCityVertexIds) {
        if (!newlyDowngraded.includes(vid)) newlyDowngraded.push(vid);
      }
    }
    if (newlyDowngraded.length > 0) {
      setDowngradedVertexIds((prev) => Array.from(new Set([...prev, ...newlyDowngraded])));
      const timer = setTimeout(() => {
        setDowngradedVertexIds((prev) => prev.filter((id) => !newlyDowngraded.includes(id)));
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [board.vertices, lastEvent?.nonce, lastEvent?.downgradedCityVertexIds]);

  useEffect(() => {
    if (lastEvent?.builtItem) {
      setHighlightedBuiltItem(lastEvent.builtItem);
      const timer = setTimeout(() => {
        setHighlightedBuiltItem(null);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [lastEvent?.nonce, lastEvent?.builtItem]);

  // Trigger screen shake & impact shockwave whenever the Robber moves OR stays on the same hex
  useEffect(() => {
    if (
      (prevRobberHexRef.current && prevRobberHexRef.current !== board.robberHexId) ||
      Boolean(lastEvent?.robberTargetHexId)
    ) {
      setRobberImpact(true);
      const t = setTimeout(() => setRobberImpact(false), 650);
      prevRobberHexRef.current = board.robberHexId;
      return () => clearTimeout(t);
    }
    prevRobberHexRef.current = board.robberHexId;
  }, [board.robberHexId, lastEvent?.nonce, lastEvent?.robberTargetHexId]);

  // Native non-passive wheel listener for smooth focal-point zoom
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      setInspectedHexId(null);
      const rect = svgEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || !Number.isFinite(e.deltaY)) return;

      const anchor = lockPanRef.current
        ? { x: 0, y: 0 }
        : {
            x: ((e.clientX - rect.left) / rect.width) * vbWidth + vbMinX,
            y: ((e.clientY - rect.top) / rect.height) * vbHeight + vbMinY,
          };

      const zoomIntensity = Math.exp(-e.deltaY * 0.0016);
      applyCamera(zoomBoardCamera(targetCamRef.current, zoomIntensity, anchor, cameraBoundsRef.current));
    };

    svgEl.addEventListener('wheel', onWheelNative, { passive: false });
    return () => svgEl.removeEventListener('wheel', onWheelNative);
  }, [vbMinX, vbMinY, vbWidth, vbHeight, applyCamera]);

  const playerMap = useMemo(() => {
    const map = new Map<string, PlayerState>();
    for (const p of players) map.set(p.id, p);
    return map;
  }, [players]);

  const longestRoadEdgesSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of players) {
      if (p.longestRoadLength >= 5) {
        for (const eId of p.longestRoadEdgeIds) set.add(eId);
      }
    }
    return set;
  }, [players]);

  const redConflictHexIds = useMemo(
    () => new Set(board.seafarersScenario === 'OCEANIA' ? [] : getRedNumberConflictHexIds(board.hexes)),
    [board.hexes, board.seafarersScenario]
  );

  const validSettlementSet = useMemo(() => new Set(validSettlementIds), [validSettlementIds]);
  const validCitySet = useMemo(() => new Set(validCityIds), [validCityIds]);
  const validRoadSet = useMemo(() => new Set(validRoadIds), [validRoadIds]);
  const validShipSet = useMemo(() => new Set(validShipIds), [validShipIds]);
  const validMovableShipSet = useMemo(() => new Set(validMovableShipIds), [validMovableShipIds]);
  const producingSet = useMemo(() => new Set(producingHexIds), [producingHexIds]);
  const validCKVertexSet = useMemo(() => new Set(validCKVertexIds), [validCKVertexIds]);
  const validCKEdgeSet = useMemo(() => new Set(validCKEdgeIds), [validCKEdgeIds]);
  const validCKHexSet = useMemo(() => new Set(validCKHexIds), [validCKHexIds]);

  // Local clipPath polygon points centered at (0, 0)
  const innerClipPoints = useMemo(
    () =>
      getHexCornerPoints(0, 0, board.hexSize * 0.89)
        .map((c) => `${c.x},${c.y}`)
        .join(' '),
    [board.hexSize]
  );

  const outerClipPoints = useMemo(
    () =>
      getHexCornerPoints(0, 0, board.hexSize)
        .map((c) => `${c.x},${c.y}`)
        .join(' '),
    [board.hexSize]
  );

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0 || lockPanRef.current) return;
    setIsDragging(true);
    isDraggingRef.current = true;
    didMoveRef.current = false;
    velocityRef.current = { vx: 0, vy: 0 };
    const now = performance.now();
    lastPointerRef.current = { x: e.clientX, y: e.clientY, time: now };
    dragStartClientRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isDraggingRef.current || !svgRef.current || lockPanRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scaleX = vbWidth / rect.width;
    const scaleY = vbHeight / rect.height;

    const totalDx = e.clientX - dragStartClientRef.current.x;
    const totalDy = e.clientY - dragStartClientRef.current.y;
    if (Math.hypot(totalDx, totalDy) > 6) {
      didMoveRef.current = true;
      setInspectedHexId(null);
    }

    const now = performance.now();
    const dt = Math.max(8, now - lastPointerRef.current.time);
    const stepX = (e.clientX - lastPointerRef.current.x) * scaleX;
    const stepY = (e.clientY - lastPointerRef.current.y) * scaleY;

    targetCamRef.current.x += stepX;
    targetCamRef.current.y += stepY;

    // Track instantaneous velocity for smooth inertia when mouse is released
    const instantVx = (stepX / dt) * 15;
    const instantVy = (stepY / dt) * 15;
    velocityRef.current.vx = velocityRef.current.vx * 0.35 + instantVx * 0.65;
    velocityRef.current.vy = velocityRef.current.vy * 0.35 + instantVy * 0.65;

    lastPointerRef.current = { x: e.clientX, y: e.clientY, time: now };
    wakeCameraLoop();
  };

  const handleMouseUp = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);
    // If the user held the pointer still for >80ms before releasing, zero out momentum
    if (performance.now() - lastPointerRef.current.time > 80) {
      velocityRef.current = { vx: 0, vy: 0 };
    }
    wakeCameraLoop();
  };

  const lastTouchDistRef = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const now = performance.now();
      // Double-tap on empty ocean background resets board camera smoothly
      const targetEl = e.target as Element | null;
      if (targetEl === svgRef.current && now - lastTapTimeRef.current < 320) {
        lastTapTimeRef.current = 0;
        resetView();
        return;
      }
      lastTapTimeRef.current = targetEl === svgRef.current ? now : 0;

      if (lockPanRef.current) return;
      setIsDragging(true);
      isDraggingRef.current = true;
      didMoveRef.current = false;
      velocityRef.current = { vx: 0, vy: 0 };
      lastPointerRef.current = { x: touch.clientX, y: touch.clientY, time: now };
      dragStartClientRef.current = { x: touch.clientX, y: touch.clientY };
      lastTouchDistRef.current = null;
    } else if (e.touches.length === 2) {
      // Two-finger focal pinch-to-zoom
      isDraggingRef.current = false;
      setIsDragging(false);
      velocityRef.current = { vx: 0, vy: 0 };
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      lastTouchDistRef.current = dist;
      didMoveRef.current = true;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;

    if (e.touches.length === 1 && isDraggingRef.current && !lockPanRef.current) {
      const touch = e.touches[0];
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const scaleX = vbWidth / rect.width;
      const scaleY = vbHeight / rect.height;

      const totalDx = touch.clientX - dragStartClientRef.current.x;
      const totalDy = touch.clientY - dragStartClientRef.current.y;
      if (Math.hypot(totalDx, totalDy) > 8) {
        didMoveRef.current = true;
        setInspectedHexId(null);
      }

      const now = performance.now();
      const dt = Math.max(8, now - lastPointerRef.current.time);
      const stepX = (touch.clientX - lastPointerRef.current.x) * scaleX;
      const stepY = (touch.clientY - lastPointerRef.current.y) * scaleY;

      targetCamRef.current.x += stepX;
      targetCamRef.current.y += stepY;

      const instantVx = (stepX / dt) * 15;
      const instantVy = (stepY / dt) * 15;
      velocityRef.current.vx = velocityRef.current.vx * 0.35 + instantVx * 0.65;
      velocityRef.current.vy = velocityRef.current.vy * 0.35 + instantVy * 0.65;

      lastPointerRef.current = { x: touch.clientX, y: touch.clientY, time: now };
      wakeCameraLoop();
    } else if (e.touches.length === 2 && lastTouchDistRef.current) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      if (dist > 10 && lastTouchDistRef.current > 10) {
        const rect = svgRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const midClientX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
          const midClientY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
          const anchor = lockPanRef.current
            ? { x: 0, y: 0 }
            : {
                x: ((midClientX - rect.left) / rect.width) * vbWidth + vbMinX,
                y: ((midClientY - rect.top) / rect.height) * vbHeight + vbMinY,
              };
          const factor = dist / lastTouchDistRef.current;
          const smoothFactor = 1 + (factor - 1) * 0.72;
          applyCamera(zoomBoardCamera(targetCamRef.current, smoothFactor, anchor, cameraBoundsRef.current));
        }
        lastTouchDistRef.current = dist;
      }
      didMoveRef.current = true;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 0) {
      isDraggingRef.current = false;
      setIsDragging(false);
      lastTouchDistRef.current = null;
      if (performance.now() - lastPointerRef.current.time > 80) {
        velocityRef.current = { vx: 0, vy: 0 };
      }
      wakeCameraLoop();
    } else if (e.touches.length === 1) {
      const touch = e.touches[0];
      lastTouchDistRef.current = null;
      lastPointerRef.current = { x: touch.clientX, y: touch.clientY, time: performance.now() };
    }
  };

  const zoomByStep = (factor: number) => {
    setInspectedHexId(null);
    velocityRef.current = { vx: 0, vy: 0 };
    const anchor = lockPanRef.current
      ? { x: 0, y: 0 }
      : { x: vbMinX + vbWidth / 2, y: vbMinY + vbHeight / 2 };
    applyCamera(zoomBoardCamera(targetCamRef.current, factor, anchor, cameraBoundsRef.current));
  };

  const resetView = () => {
    setInspectedHexId(null);
    velocityRef.current = { vx: 0, vy: 0 };
    applyCamera({ x: 0, y: 0, zoom: 1 });
  };

  const isNumberedInspectableHex = useCallback(
    (hex: Hex): boolean => {
      if (!board.hexes[hex.id] || hex.terrain === 'FOG') return false;
      if (hex.numberToken !== null) return true;
      if (barbarians?.lakeHexIds.includes(hex.id)) return true;
      if (explorersPirates?.fishGrounds[hex.id]?.discovered) return true;
      return false;
    },
    [board.hexes, barbarians?.lakeHexIds, explorersPirates?.fishGrounds]
  );

  const computeHexPopoverAnchor = useCallback(
    (hex: Hex) => {
      const container = boardContainerRef.current;
      const svg = svgRef.current;
      const camGroup = cameraGroupRef.current;
      if (!container) return null;

      const cRect = container.getBoundingClientRect();
      const cardWidth = 224;
      const projectBoardPoint = (bx: number, by: number): { px: number; py: number } => {
        if (svg && camGroup && typeof svg.createSVGPoint === 'function') {
          const ctm = camGroup.getScreenCTM();
          if (ctm) {
            const pt = svg.createSVGPoint();
            pt.x = bx;
            pt.y = by;
            const screenPt = pt.matrixTransform(ctm);
            return {
              px: screenPt.x - cRect.left,
              py: screenPt.y - cRect.top,
            };
          }
        }
        const sRect = svg?.getBoundingClientRect() || cRect;
        const cam = currentCamRef.current;
        const vbX = cam.x + bx * cam.zoom;
        const vbY = cam.y + by * cam.zoom;
        const px = sRect.left - cRect.left + ((vbX - vbMinX) / vbWidth) * sRect.width;
        const py = sRect.top - cRect.top + ((vbY - vbMinY) / vbHeight) * sRect.height;
        return { px, py };
      };

      const topPoint = projectBoardPoint(hex.center.x, hex.center.y - board.hexSize * 0.42);
      const bottomPoint = projectBoardPoint(hex.center.x, hex.center.y + board.hexSize * 0.42);
      const openDown = topPoint.py < 175;
      const left = Math.max(10, Math.min(Math.max(10, cRect.width - cardWidth - 10), topPoint.px - cardWidth / 2));
      const top = openDown
        ? Math.min(Math.max(12, cRect.height - 175), bottomPoint.py + 8)
        : Math.max(12, topPoint.py - 8);
      return { left, top, openDown };
    },
    [board.hexSize, vbMinX, vbMinY, vbWidth, vbHeight]
  );

  useEffect(() => {
    if (!inspectedHexId) {
      setPopoverAnchor(null);
      return;
    }
    const hex = board.hexes[inspectedHexId];
    if (!hex || !isNumberedInspectableHex(hex)) {
      setInspectedHexId(null);
      setPopoverAnchor(null);
      return;
    }
    const refresh = () => setPopoverAnchor(computeHexPopoverAnchor(hex));
    refresh();
    window.addEventListener('resize', refresh);
    return () => window.removeEventListener('resize', refresh);
  }, [inspectedHexId, board.hexes, computeHexPopoverAnchor, isNumberedInspectableHex]);

  useEffect(() => {
    if (!inspectedHexId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedHexId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedHexId]);

  const handleHexInteraction = (hex: Hex, e?: React.MouseEvent<SVGGElement>) => {
    if (didMoveRef.current) return;

    const isStatsClick =
      Boolean(e && (e.shiftKey || (e.altKey && !e.ctrlKey && !e.metaKey))) &&
      !editorTool?.active;

    if (isStatsClick) {
      e?.stopPropagation();
      if (isNumberedInspectableHex(hex)) {
        setInspectedHexId((prev) => (prev === hex.id ? null : hex.id));
      } else {
        setInspectedHexId(null);
      }
      return;
    }

    if (inspectedHexId) {
      setInspectedHexId(null);
    }

    if (validCKHexSet.has(hex.id)) {
      onCKHexClick?.(hex.id);
      return;
    }
    if (hex.terrain === 'SEA' && !board.pirateHexId) return;

    if (editorTool?.active) {
      if (hex.terrain === 'SEA') return;
      if (editorTool.mode === 'SWAP') {
        if (!swapSourceHexId) {
          setSwapSourceHexId(hex.id);
        } else {
          if (swapSourceHexId !== hex.id) {
            onCustomSwapHexes?.(swapSourceHexId, hex.id);
          }
          setSwapSourceHexId(null);
        }
      } else if (editorTool.mode === 'PAINT_TERRAIN') {
        onCustomSetTerrain?.(hex.id, editorTool.selectedTerrain);
      } else if (editorTool.mode === 'SET_NUMBER') {
        onCustomSetNumber?.(hex.id, editorTool.selectedNumber);
      }
      return;
    }

    if (isMovingRobber || isMovingPirate) {
      onHexClick?.(hex.id);
    }
  };

  const handleEdgeInteraction = (edge: Edge) => {
    if (didMoveRef.current) return;
    if (inspectedHexId) setInspectedHexId(null);

    if (editorTool?.active && editorTool.mode === 'SET_PORT') {
      if (edge.isCoastal) {
        onCustomSetPort?.(edge.id, editorTool.selectedPort);
      }
      return;
    }

    if (validCKEdgeSet.has(edge.id)) {
      onCKEdgeClick?.(edge.id);
      return;
    }

    if (
      validRoadSet.has(edge.id) ||
      validShipSet.has(edge.id) ||
      validMovableShipSet.has(edge.id)
    ) {
      onEdgeClick?.(edge.id);
    }
  };

  const handleVertexInteraction = (vertex: Vertex) => {
    if (didMoveRef.current) return;
    if (inspectedHexId) setInspectedHexId(null);
    if (validCKVertexSet.has(vertex.id)) {
      onCKVertexClick?.(vertex.id);
      return;
    }
    if (validSettlementSet.has(vertex.id) || validCitySet.has(vertex.id)) {
      onVertexClick?.(vertex.id);
    }
  };

  const hexList = visibleHexes;
  const edgeList = Object.values(board.edges);
  const vertexList = Object.values(board.vertices);
  const robberHex = board.hexes[board.robberHexId];
  const pirateHex = (board.pirateFleetHexId ? board.hexes[board.pirateFleetHexId] : undefined) || visibleHexes.find(h => h.id === board.pirateHexId);
  const portsToRender = [...board.ports, ...Object.values(board.forgottenGifts || {}).flatMap(gift => {
    const edge = gift.edgeId && board.edges[gift.edgeId];
    return gift.type === 'PORT' && !gift.claimed && edge && gift.dockCenter ? [{
      id: gift.id, type: gift.portType || 'GENERIC' as PortType, edgeId: edge.id,
      vertexIds: edge.vertexIds, dockCenter: gift.dockCenter, ratio: gift.portType === 'GENERIC' ? 3 : 2,
    }] : [];
  })];

  return (
    <motion.div
      ref={boardContainerRef}
      animate={
        robberImpact
          ? {
              x: [0, -10, 10, -7, 7, -3, 3, 0],
              y: [0, 6, -6, 4, -4, 2, -2, 0],
            }
          : { x: 0, y: 0 }
      }
      transition={{ duration: 0.55 }}
      className="relative w-full h-full overflow-hidden select-none bg-[radial-gradient(ellipse_at_center,#1b2a38_0%,#0c1722_58%,#060b11_100%)]"
    >
      {/* Warm Candlelight / Tabletop Vignette */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(212,175,55,0.12)_0%,rgba(0,0,0,0.55)_100%)]" />

      {/* Tabletop Camera Controls (Dark Walnut & Antique Brass) */}
      <div
        className={`tablet-zoom-controls absolute z-20 flex items-center gap-1 bg-[#18110c]/95 border border-[#c89b3c]/40 rounded-lg p-1 shadow-[0_8px_24px_rgba(8,5,3,0.85)] ${
          editorTool
            ? 'bottom-4 left-4'
            : isCitiesKnights || Boolean(barbarians) || Boolean(explorersPirates)
            ? 'bottom-3 right-[275px] md:right-[290px] xl:right-[325px]'
            : 'bottom-3 left-[210px] sm:left-[236px]'
        }`}
      >
        <button
          type="button"
          onClick={() => zoomByStep(1.18)}
          className="min-w-[36px] min-h-[36px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center hover:bg-[#292018] rounded-md text-amber-200/85 hover:text-amber-200 transition cursor-pointer"
          title="Acercar zoom"
          aria-label="Acercar zoom"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomByStep(1 / 1.18)}
          className="min-w-[36px] min-h-[36px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center hover:bg-[#292018] rounded-md text-amber-200/85 hover:text-amber-200 transition cursor-pointer"
          title="Alejar zoom"
          aria-label="Alejar zoom"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          className="min-w-[36px] min-h-[36px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center hover:bg-[#292018] rounded-md text-amber-200/85 hover:text-amber-200 transition cursor-pointer"
          title="Centrar tablero"
          aria-label="Centrar tablero"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Red 6/8 Conflict Warning */}
      {redConflictHexIds.size > 0 && (
        <div className="absolute top-3 left-4 z-20 flex items-center gap-2 bg-red-950/95 border border-red-500/60 text-red-200 px-3.5 py-2 rounded-xl text-xs shadow-2xl">
          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
          <span>Aviso: Hay números rojos (6 y 8) en hexágonos adyacentes.</span>
        </div>
      )}

      <svg
        ref={svgRef}
        viewBox={viewBoxStr}
        className={`w-full h-full select-none touch-none ${
          lockBoardPan ? 'cursor-default' : isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ touchAction: 'none' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onClick={(e) => {
          if (e.target === svgRef.current && inspectedHexId) {
            setInspectedHexId(null);
          }
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <defs>
          {/* Local ClipPaths for Hexagon Textures */}
          <clipPath id="hex-inner-surface-clip">
            <polygon points={innerClipPoints} />
          </clipPath>
          <clipPath id="hex-outer-surface-clip">
            <polygon points={outerClipPoints} />
          </clipPath>

          {/* 3D Drop Shadows for Cardboard Tiles, Wooden Pieces & Tokens */}
          <filter id="hex-drop-shadow" x="-30%" y="-30%" width="160%" height="165%">
            <feDropShadow dx="0" dy="6" stdDeviation="4.5" floodColor="#000000" floodOpacity="0.72" />
          </filter>
          <filter id="token-drop-shadow" x="-35%" y="-35%" width="170%" height="170%">
            <feDropShadow dx="0" dy="3.5" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.6" />
          </filter>
          <filter id="piece-drop-shadow" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#000000" floodOpacity="0.75" />
          </filter>
          <filter id="robber-aura" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#7f1d1d" floodOpacity="0.9" />
          </filter>
          <filter id="producing-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Gradients for Vignettes, Parchment Tokens & Sea */}
          <radialGradient id="tile-vignette-grad" cx="50%" cy="45%" r="58%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.06" />
            <stop offset="72%" stopColor="#000000" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.48" />
          </radialGradient>
          <radialGradient id="parchment-token-grad" cx="40%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="65%" stopColor="#f5ebd6" />
            <stop offset="100%" stopColor="#d6c299" />
          </radialGradient>
          <radialGradient id="sea-depth-grad" cx="50%" cy="50%" r="72%">
            <stop offset="0%" stopColor="#113f60" stopOpacity="0.85" />
            <stop offset="62%" stopColor="#0a2d47" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#071e30" stopOpacity="0.62" />
          </radialGradient>
          <marker id="pirate-route-arrow" markerWidth={5} markerHeight={5} refX={4} refY={2.5} orient="auto">
            <path d="M 0 0 L 5 2.5 L 0 5 z" fill="#526b7e" />
          </marker>
        </defs>

        <g ref={cameraGroupRef} data-board-camera transform="translate(0, 0) scale(1)">
          {/* 1. HEXAGONS LAYER (3D Cardboard + High-Res Texture Images) */}
          {hexList.map((hex) => {
            const isSea = hex.terrain === 'SEA';
            const isProducing = producingSet.has(hex.id);
            const isPlayable = Boolean(board.hexes[hex.id]);
            const isRobberTarget = isPlayable && isMovingRobber && !isSea && hex.terrain !== 'FOG';
            const isPirateTarget = isPlayable && (isMovingPirate || (isMovingRobber && board.pirateHexId !== undefined)) && isSea;
            const isCKHexTarget = isPlayable && validCKHexSet.has(hex.id);
            const isSwapSelected = swapSourceHexId === hex.id;
            const isRedConflict = redConflictHexIds.has(hex.id);
            const isInteractive = Boolean(
              isRobberTarget || isPirateTarget || isCKHexTarget || (editorTool?.active && !isSea)
            );

            // Texturas oficiales escaneadas de Mercaderes y Bárbaros (Lago, Ríos, Pantanos, Castillos y Destinos)
            let customTexturePath: string | undefined;
            let hideNumberToken = false;
            if (barbarians && isPlayable) {
              if (barbarians.lakeHexIds.includes(hex.id)) {
                customTexturePath = MB_TILE_ASSETS.LAKE;
                hideNumberToken = true; // La loseta oficial del Lago ya incluye 11, 12, 2 y 3
              } else if (barbarians.swampHexIds.includes(hex.id)) {
                const swampIdx = barbarians.swampHexIds.indexOf(hex.id);
                customTexturePath =
                  swampIdx % 2 === 0 ? MB_TILE_ASSETS.SWAMP_UPPER : MB_TILE_ASSETS.SWAMP_LOWER;
                hideNumberToken = true;
              } else if (barbarians.riverHexIds.includes(hex.id)) {
                if (hex.terrain === 'BRICK') customTexturePath = MB_TILE_ASSETS.RIVER_BRICK;
                else if (hex.terrain === 'SHEEP') customTexturePath = MB_TILE_ASSETS.RIVER_SHEEP;
              } else if (barbarians.castleHexIds.includes(hex.id)) {
                customTexturePath = MB_TILE_ASSETS.CASTLE_ATTACK;
                hideNumberToken = true;
              } else if (barbarians.destinationHexes[hex.id]) {
                const destType = barbarians.destinationHexes[hex.id].type;
                customTexturePath =
                  destType === 'CASTLE'
                    ? MB_TILE_ASSETS.DEST_CASTLE
                    : destType === 'GLASSWORKS'
                    ? MB_TILE_ASSETS.DEST_GLASSWORKS
                    : MB_TILE_ASSETS.DEST_QUARRY;
                hideNumberToken = true;
              }
            } else if (explorersPirates && isPlayable && hex.terrain !== 'FOG') {
              // Texturas oficiales escaneadas de Piratas y Exploradores
              if (explorersPirates.councilHexId === hex.id) {
                customTexturePath = EP_TILE_ASSETS.COUNCIL_OF_CATAN;
                hideNumberToken = true;
              } else if (explorersPirates.pirateLairs[hex.id]) {
                customTexturePath = EP_TILE_ASSETS.PIRATE_LAIR_GOLD_RIVER;
                hideNumberToken = !explorersPirates.pirateLairs[hex.id].conquered;
              } else if (explorersPirates.spiceVillages[hex.id]) {
                customTexturePath = getEPSpiceTileImage(explorersPirates.spiceVillages[hex.id].perk);
                hideNumberToken = true;
              } else if (explorersPirates.fishGrounds[hex.id]) {
                customTexturePath = getEPFishGroundTileImage(explorersPirates.fishGrounds[hex.id].rollNumber);
                hideNumberToken = true;
              }
            }

            return (
              <g key={hex.id}>
                <Hexagon
                  hex={hex}
                  hexSize={board.hexSize}
                  isProducing={isProducing}
                  isRobberTarget={isRobberTarget || isPirateTarget || isCKHexTarget}
                  isSwapSelected={isSwapSelected}
                  isRedConflict={isRedConflict}
                  showCoords={showCoords}
                  isInteractive={isInteractive}
                  lowEndPcMode={lowEndPcMode}
                  customTexturePath={customTexturePath}
                  hideNumberToken={hideNumberToken}
                  onSelect={isPlayable ? handleHexInteraction : () => {}}
                />
                {isCKHexTarget && (
                  <g transform={`translate(${hex.center.x}, ${hex.center.y})`} pointerEvents="none">
                    <circle r={38} fill="rgba(245, 158, 11, 0.25)" stroke="#fbbf24" strokeWidth={3} className={lowEndPcMode ? undefined : 'animate-ping'} />
                    <circle r={30} fill="rgba(245, 158, 11, 0.45)" stroke="#fef3c7" strokeWidth={2.5} />
                    <circle r={11} fill="#b45309" stroke="#fef3c7" strokeWidth={2} />
                    <polygon points="0,-6 6,0 0,6 -6,0" fill="#fef3c7" />
                  </g>
                )}
              </g>
            );
          })}

          {/* 1B. OFFICIAL EXPANSION HEX TERRAIN SURFACES (Mercaderes y Bárbaros / Piratas y Exploradores) */}
          {barbarians && (
            <g className="pointer-events-none" aria-label="Superficies especiales de Mercaderes y Bárbaros">
              {/* Caladeros costeros oficiales en chevrón azul (Los pescadores de Catán) encajados en el mar exterior */}
              {barbarians.fishingGrounds
                .filter((fg) => !fg.isLake)
                .map((fg) => {
                  const hex = board.hexes[fg.hexId];
                  const chevronHref = MB_TOKEN_ASSETS.FISHING_GROUNDS[fg.numberToken];
                  if (!hex || !chevronHref) return null;
                  const cVerts = fg.vertexIds
                    .map((vid) => board.vertices[vid])
                    .filter((v): v is Vertex => Boolean(v));
                  let vx = hex.center.x;
                  let vy = hex.center.y;
                  if (cVerts.length > 0) {
                    const avgX = cVerts.reduce((acc, v) => acc + v.x, 0) / cVerts.length;
                    const avgY = cVerts.reduce((acc, v) => acc + v.y, 0) / cVerts.length;
                    vx = avgX - hex.center.x;
                    vy = avgY - hex.center.y;
                  }
                  const len = Math.hypot(vx, vy) || 1;
                  const ux = vx / len;
                  const uy = vy / len;
                  const angleDeg = (Math.atan2(uy, ux) * 180) / Math.PI;
                  const dist = board.hexSize * 1.12;
                  const cx = hex.center.x + ux * dist;
                  const cy = hex.center.y + uy * dist;
                  const chH = board.hexSize * 1.48;
                  const chW = chH * (318 / 413);
                  return (
                    <g
                      key={`mb-chevron-${fg.id}`}
                      transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}
                      filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                    >
                      <image
                        href={chevronHref}
                        x={-chW / 2}
                        y={-chH / 2}
                        width={chW}
                        height={chH}
                        preserveAspectRatio="xMidYMid meet"
                      />
                    </g>
                  );
                })}

              {/* Enlace sutil del nacimiento fluvial en las montañas de Los ríos de Catán */}
              {barbarians.riverHexIds.length > 1 &&
                barbarians.riverHexIds.flatMap((hidA, i) => {
                  const hexA = board.hexes[hidA];
                  if (!hexA || hexA.terrain !== 'ORE') return [];
                  return barbarians.riverHexIds.slice(i + 1).map((hidB) => {
                    const hexB = board.hexes[hidB];
                    if (!hexB) return null;
                    const dist =
                      (Math.abs(hexA.q - hexB.q) +
                        Math.abs(hexA.r - hexB.r) +
                        Math.abs(hexA.s - hexB.s)) /
                      2;
                    if (dist !== 1) return null;
                    const mx = (hexA.center.x + hexB.center.x) / 2;
                    const my = (hexA.center.y + hexB.center.y) / 2;
                    return (
                      <line
                        key={`mb-river-head-${hidA}-${hidB}`}
                        x1={hexA.center.x}
                        y1={hexA.center.y}
                        x2={mx}
                        y2={my}
                        stroke="#38bdf8"
                        strokeWidth={9}
                        strokeLinecap="round"
                        opacity={0.55}
                      />
                    );
                  });
                })}

              {/* Oasis de La ruta de las caravanas */}
              {barbarians.oasisHexIds.map((hid) => {
                const hex = board.hexes[hid];
                if (!hex) return null;
                const pts = getHexCornerPoints(hex.center.x, hex.center.y, board.hexSize - 2)
                  .map((p) => `${p.x},${p.y}`)
                  .join(' ');
                return (
                  <g key={`mb-oasis-surf-${hid}`}>
                    <polygon points={pts} fill="#d97706" stroke="#fde047" strokeWidth={3} />
                    <circle cx={hex.center.x} cy={hex.center.y} r={board.hexSize * 0.52} fill="#0d9488" stroke="#6ee7b7" strokeWidth={3} />
                    <circle cx={hex.center.x} cy={hex.center.y} r={board.hexSize * 0.34} fill="#14b8a6" opacity={0.85} />
                  </g>
                );
              })}

              {/* Hexágonos costeros conquistados por 3 bárbaros */}
              {barbarians.conqueredHexIds.map((hid) => {
                const hex = board.hexes[hid];
                if (!hex) return null;
                const pts = getHexCornerPoints(hex.center.x, hex.center.y, board.hexSize - 2)
                  .map((p) => `${p.x},${p.y}`)
                  .join(' ');
                return (
                  <polygon
                    key={`mb-conq-surf-${hid}`}
                    points={pts}
                    fill="rgba(185, 28, 28, 0.38)"
                    stroke="#ef4444"
                    strokeWidth={3}
                    strokeDasharray="6 4"
                  />
                );
              })}
            </g>
          )}

          {explorersPirates && (
            <g className="pointer-events-none" aria-label="Superficies especiales de Piratas y Exploradores">
              {/* Marco oceánico exterior oficial (borde azul oscuro pegado al perímetro de los hexágonos, sin anillo extra) */}
              <g aria-label="Marco exterior de Piratas y Exploradores">
                {edgeList
                  .filter((e) => e.hexIds.length === 1)
                  .map((e) => (
                    <g key={`ep-frame-${e.id}`}>
                      <line
                        x1={e.x1}
                        y1={e.y1}
                        x2={e.x2}
                        y2={e.y2}
                        stroke="#1e3a5f"
                        strokeWidth={11}
                        strokeLinecap="round"
                      />
                      <line
                        x1={e.x1}
                        y1={e.y1}
                        x2={e.x2}
                        y2={e.y2}
                        stroke="#38bdf8"
                        strokeWidth={2}
                        strokeOpacity={0.75}
                        strokeLinecap="round"
                      />
                    </g>
                  ))}
              </g>

              {/* Regiones inexploradas Norte (Verde) y Sur (Naranja) — estética calcada al tablero oficial */}
              {Object.entries(explorersPirates.unexploredSecrets).map(([hid, secret]) => {
                const hex = board.hexes[hid];
                if (!hex || hex.terrain !== 'FOG') return null;
                const isNorth = secret.region === 'NORTH_GREEN';
                const pts = getHexCornerPoints(hex.center.x, hex.center.y, board.hexSize - 1.5)
                  .map((p) => `${p.x},${p.y}`)
                  .join(' ');
                return (
                  <g key={`ep-fog-surf-${hid}`}>
                    <polygon
                      points={pts}
                      fill="#cbe9f6"
                      stroke="#1e3a5f"
                      strokeWidth={2}
                    />
                    <circle
                      cx={hex.center.x}
                      cy={hex.center.y}
                      r={14.5}
                      fill={isNorth ? '#16a34a' : '#f59e0b'}
                      stroke={isNorth ? '#14532d' : '#9a3412'}
                      strokeWidth={2.2}
                    />
                  </g>
                );
              })}

              {/* Consejo de Catán (resalte dorado exterior sobre la loseta oficial del Consejo) */}
              {explorersPirates.councilHexId && board.hexes[explorersPirates.councilHexId] && (() => {
                const hex = board.hexes[explorersPirates.councilHexId];
                const pts = getHexCornerPoints(hex.center.x, hex.center.y, board.hexSize - 1.5)
                  .map((p) => `${p.x},${p.y}`)
                  .join(' ');
                return (
                  <polygon
                    key="ep-council-surf"
                    points={pts}
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth={2.8}
                    strokeOpacity={0.9}
                  />
                );
              })()}

              {/* Guaridas Piratas / Ríos Auríferos descubiertos (borde sutil sobre la loseta oficial) */}
              {Object.values(explorersPirates.pirateLairs).map((lair) => {
                const hex = board.hexes[lair.hexId];
                if (!hex || hex.terrain === 'FOG') return null;
                const pts = getHexCornerPoints(hex.center.x, hex.center.y, board.hexSize - 1.5)
                  .map((p) => `${p.x},${p.y}`)
                  .join(' ');
                return (
                  <polygon
                    key={`ep-lair-surf-${lair.hexId}`}
                    points={pts}
                    fill="none"
                    stroke={lair.conquered ? '#facc15' : '#ef4444'}
                    strokeWidth={2.8}
                    strokeOpacity={0.9}
                  />
                );
              })}

              {/* Caladeros de Peces descubiertos (borde celeste sutil sobre la loseta oficial con dado 1-6) */}
              {Object.values(explorersPirates.fishGrounds).map((fg) => {
                const hex = board.hexes[fg.hexId];
                if (!hex || hex.terrain === 'FOG') return null;
                const pts = getHexCornerPoints(hex.center.x, hex.center.y, board.hexSize - 1.5)
                  .map((p) => `${p.x},${p.y}`)
                  .join(' ');
                return (
                  <polygon
                    key={`ep-fish-surf-${fg.hexId}`}
                    points={pts}
                    fill="none"
                    stroke={fg.hasFishShoal ? '#38bdf8' : '#7dd3fc'}
                    strokeWidth={fg.hasFishShoal ? 2.8 : 1.6}
                    strokeOpacity={fg.hasFishShoal ? 0.95 : 0.65}
                  />
                );
              })}

              {/* Aldeas de Especias descubiertas (borde esmeralda sutil sobre la loseta oficial de especias) */}
              {Object.values(explorersPirates.spiceVillages).map((sv) => {
                const hex = board.hexes[sv.hexId];
                if (!hex || hex.terrain === 'FOG') return null;
                const pts = getHexCornerPoints(hex.center.x, hex.center.y, board.hexSize - 1.5)
                  .map((p) => `${p.x},${p.y}`)
                  .join(' ');
                return (
                  <polygon
                    key={`ep-spice-surf-${sv.hexId}`}
                    points={pts}
                    fill="none"
                    stroke="#34d399"
                    strokeWidth={2.4}
                    strokeOpacity={0.85}
                  />
                );
              })}
            </g>
          )}

          {board.seafarersScenario && (
            <g className="pointer-events-none" aria-label="Borde del mapa jugable" stroke="#7eb5cf" strokeWidth={1.6} strokeOpacity={0.6}>
              {edgeList.filter(edge => edge.hexIds.length === 1).map(edge => (
                <line key={edge.id} x1={edge.x1} y1={edge.y1} x2={edge.x2} y2={edge.y2} />
              ))}
            </g>
          )}
          {board.pirateFleetRouteHexIds && (
            <g className="pointer-events-none" aria-label="Recorrido de la flota pirata">
              {board.pirateFleetRouteHexIds.map((id, index, route) => {
                const from = board.hexes[id]?.center;
                const to = board.hexes[route[(index + 1) % route.length]]?.center;
                if (!from || !to) return null;
                return <line key={id} x1={from.x * 0.7 + to.x * 0.3} y1={from.y * 0.7 + to.y * 0.3}
                  x2={from.x * 0.3 + to.x * 0.7} y2={from.y * 0.3 + to.y * 0.7}
                  stroke="#526b7e" strokeWidth={4} markerEnd="url(#pirate-route-arrow)" />;
              })}
            </g>
          )}
          {board.wonderMarkers && (
            <g className="pointer-events-none" aria-label="Lugares reservados para las maravillas">
              {board.wonderMarkers.forbiddenSetupVertexIds.map(id => {
                const v = board.vertices[id];
                if (!v) return null;
                const bridge = board.wonderMarkers!.greatBridgeVertexIds.includes(id) || board.wonderMarkers!.greatNorthBridgeVertexIds?.includes(id);
                const wall = board.wonderMarkers!.greatWallVertexIds.includes(id);
                return bridge || wall ? (
                  <rect key={id} x={v.x - 6} y={v.y - 6} width={12} height={12} fill={bridge ? '#b9328b' : '#8b6537'} stroke="#1e293b" strokeWidth={1.5} />
                ) : (
                  <text key={id} x={v.x} y={v.y + 5} textAnchor="middle" fontSize={18} fontWeight="bold" fill="#fde047">!</text>
                );
              })}
            </g>
          )}

          {/* 2. MARITIME PORTS LAYER (Wooden Docks, Vertex Harbor Rings & Medallions) */}
          {portsToRender.map((port) => {
            const vA = board.vertices[port.vertexIds[0]];
            const vB = board.vertices[port.vertexIds[1]];
            if (!vA || !vB) return null;
            const isGeneric = port.type === 'GENERIC';
            const resMeta = !isGeneric ? RESOURCE_META[port.type as ResourceType] : null;

            return (
              <g
                key={port.id}
                className="pointer-events-none"
                filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
              >
                {/* Wooden Piers from Dock Medallion to the 2 Coastal Vertices */}
                <line
                  x1={port.dockCenter.x}
                  y1={port.dockCenter.y}
                  x2={vA.x}
                  y2={vA.y}
                  stroke="#4a2c11"
                  strokeWidth={5.5}
                  strokeLinecap="round"
                />
                <line
                  x1={port.dockCenter.x}
                  y1={port.dockCenter.y}
                  x2={vB.x}
                  y2={vB.y}
                  stroke="#4a2c11"
                  strokeWidth={5.5}
                  strokeLinecap="round"
                />
                <line
                  x1={port.dockCenter.x}
                  y1={port.dockCenter.y}
                  x2={vA.x}
                  y2={vA.y}
                  stroke="#d4af37"
                  strokeWidth={1.8}
                  strokeDasharray="3 3"
                />
                <line
                  x1={port.dockCenter.x}
                  y1={port.dockCenter.y}
                  x2={vB.x}
                  y2={vB.y}
                  stroke="#d4af37"
                  strokeWidth={1.8}
                  strokeDasharray="3 3"
                />

                {/* Subtle Golden Harbor Ring on the 2 Coastal Vertices */}
                <circle
                  cx={vA.x}
                  cy={vA.y}
                  r={5.5}
                  fill="#1c1917"
                  stroke="#d4af37"
                  strokeWidth={1.6}
                />
                <circle
                  cx={vB.x}
                  cy={vB.y}
                  r={5.5}
                  fill="#1c1917"
                  stroke="#d4af37"
                  strokeWidth={1.6}
                />

                {/* 3D Parchment & Brass Harbor Medallion with Official Game Icon */}
                <g transform={`translate(${port.dockCenter.x}, ${port.dockCenter.y})`}>
                  <circle cx={0} cy={2} r={19} fill="#261409" />
                  <circle
                    cx={0}
                    cy={0}
                    r={19}
                    fill="url(#parchment-token-grad)"
                    stroke={resMeta ? resMeta.color : '#d4af37'}
                    strokeWidth={2.8}
                  />
                  <image
                    href={isGeneric ? GENERIC_PORT_ICON_PATH : RESOURCE_ICON_PATHS[port.type as ResourceType]}
                    x={-11.5}
                    y={-15.5}
                    width={23}
                    height={23}
                    preserveAspectRatio="xMidYMid slice"
                  />
                  <rect
                    x={-14}
                    y={5.5}
                    width={28}
                    height={12}
                    rx={5}
                    fill="#18110c"
                    stroke={resMeta ? resMeta.color : '#c89b3c'}
                    strokeWidth={1.1}
                  />
                  <text
                    x={0}
                    y={14}
                    textAnchor="middle"
                    fill="#f5ebd6"
                    fontWeight="900"
                    fontSize="8.8"
                    fontFamily="Cinzel, Georgia, serif"
                  >
                    {port.ratio}:1
                  </text>
                </g>
              </g>
            );
          })}

          {/* 3. EDGES LAYER (3D Wooden Roads anchored strictly Vertex-to-Vertex) */}
          {edgeList.map((edge) => {
            const v1 = board.vertices[edge.vertexIds[0]];
            const v2 = board.vertices[edge.vertexIds[1]];
            const x1 = v1 ? v1.x : edge.x1;
            const y1 = v1 ? v1.y : edge.y1;
            const x2 = v2 ? v2.x : edge.x2;
            const y2 = v2 ? v2.y : edge.y2;

            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy);
            const halfLen = Math.max(4, (len - 4) / 2);
            const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

            const isValidRoad = validRoadSet.has(edge.id);
            const isValidShip = validShipSet.has(edge.id);
            const isMovableShip = validMovableShipSet.has(edge.id);
            const isSelectedMovableShip = selectedMovableShipId === edge.id;
            const isPortEditTarget = Boolean(
              editorTool?.active && editorTool.mode === 'SET_PORT' && edge.isCoastal
            );
            const isValidCKEdge = validCKEdgeSet.has(edge.id);
            const isInteractiveEdge = isValidRoad || isValidShip || isMovableShip || isPortEditTarget || isValidCKEdge;
            const owner = edge.playerId ? playerMap.get(edge.playerId) : null;
            const colorCfg = owner ? PLAYER_COLORS[owner.color] : null;
            const isLongest = longestRoadEdgesSet.has(edge.id);
            const isJustBuiltRoad = highlightedBuiltItem?.edgeId === edge.id && highlightedBuiltItem?.type === 'ROAD';
            const isJustBuiltShip = highlightedBuiltItem?.edgeId === edge.id && highlightedBuiltItem?.type === 'SHIP';

            return (
              <g
                key={edge.id}
                transform={`translate(${midX}, ${midY}) rotate(${angleDeg})`}
                onClick={() => handleEdgeInteraction(edge)}
                className={isInteractiveEdge ? 'cursor-pointer' : undefined}
                pointerEvents={isInteractiveEdge ? 'all' : undefined}
              >
                {/* Invisible Fat Hit Area for Easy Clicking / Touching on Tablet & PC */}
                {isInteractiveEdge && (
                  <rect
                    x={-len / 2}
                    y={-14}
                    width={len}
                    height={28}
                    fill="rgba(0,0,0,0.001)"
                    pointerEvents="all"
                  />
                )}

                {/* Groove Seam between Hex Tiles */}
                <line
                  x1={-len / 2}
                  y1={0}
                  x2={len / 2}
                  y2={0}
                  stroke="rgba(12, 10, 9, 0.55)"
                  strokeWidth={3.8}
                  strokeLinecap="round"
                />

                {/* Built 3D Wooden Road Piece (Centered at local 0,0 between v1 and v2) */}
                {edge.building === 'ROAD' && colorCfg && (
                  <g filter={lowEndPcMode ? undefined : 'url(#piece-drop-shadow)'}>
                    {isLongest && (
                      <line
                        x1={-halfLen}
                        y1={0}
                        x2={halfLen}
                        y2={0}
                        stroke="#fbbf24"
                        strokeWidth={14}
                        strokeLinecap="round"
                        opacity={0.7}
                      />
                    )}
                    {/* 3D Dark Extrusion Base */}
                    <rect
                      x={-halfLen}
                      y={-3.5}
                      width={halfLen * 2}
                      height={9}
                      rx={3.5}
                      fill="#120904"
                      opacity={0.75}
                    />
                    {/* Outer Bevel / Player Stroke */}
                    <rect
                      x={-halfLen}
                      y={-4.8}
                      width={halfLen * 2}
                      height={9.6}
                      rx={3.5}
                      fill={colorCfg.primary}
                      stroke={colorCfg.stroke}
                      strokeWidth={2}
                    />
                    {/* Top Highlight Plank */}
                    <line
                      x1={-halfLen + 3}
                      y1={-1.5}
                      x2={halfLen - 3}
                      y2={-1.5}
                      stroke={colorCfg.secondary}
                      strokeWidth={2}
                      strokeLinecap="round"
                      opacity={0.85}
                    />
                  </g>
                )}

                {/* Built 3D Wooden Ship Piece for Seafarers */}
                {edge.building === 'SHIP' && colorCfg && (
                  <g filter={lowEndPcMode ? undefined : 'url(#piece-drop-shadow)'}>
                    {isLongest && (
                      <ellipse
                        cx={0}
                        cy={0}
                        rx={halfLen + 3}
                        ry={8}
                        fill="none"
                        stroke="#fbbf24"
                        strokeWidth={4}
                        opacity={0.8}
                      />
                    )}
                    {/* Keel Shadow */}
                    <path
                      d={`M ${-halfLen} 0 Q 0 5, ${halfLen} 0 Q 0 -5, ${-halfLen} 0 Z`}
                      fill="#120904"
                      opacity={0.8}
                    />
                    {/* 3D Wooden Hull */}
                    <path
                      d={`M ${-halfLen + 2} 1 Q 0 6, ${halfLen - 2} 1 Q 0 -4, ${-halfLen + 2} 1 Z`}
                      fill={colorCfg.primary}
                      stroke={colorCfg.stroke}
                      strokeWidth={1.8}
                    />
                    {/* Mast */}
                    <line x1={0} y1={-1} x2={0} y2={-9} stroke="#5c3a18" strokeWidth={1.8} strokeLinecap="round" />
                    {/* Sail */}
                    <path
                      d="M 0 -8 Q 6 -5, 0 -2 Z"
                      fill={colorCfg.secondary}
                      stroke={colorCfg.stroke}
                      strokeWidth={1}
                    />
                  </g>
                )}

                {/* Discreet Glow Pulse for newly built road */}
                {isJustBuiltRoad && (
                  <g className="pointer-events-none">
                    <line
                      x1={-halfLen - 3}
                      y1={0}
                      x2={halfLen + 3}
                      y2={0}
                      stroke="#fbbf24"
                      strokeWidth={14}
                      strokeLinecap="round"
                      opacity={0.8}
                      className="animate-pulse"
                    />
                    <line
                      x1={-halfLen}
                      y1={0}
                      x2={halfLen}
                      y2={0}
                      stroke="#ffffff"
                      strokeWidth={4.5}
                      strokeLinecap="round"
                      opacity={0.9}
                    />
                  </g>
                )}

                {/* Discreet Glow Pulse for newly built ship */}
                {isJustBuiltShip && (
                  <g className="pointer-events-none">
                    <ellipse
                      cx={0}
                      cy={0}
                      rx={halfLen + 4}
                      ry={9}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth={5}
                      opacity={0.85}
                      className="animate-pulse"
                    />
                  </g>
                )}

                {/* Pulsing Highlight for Valid Road Placement */}
                {isValidRoad && (
                  <g>
                    <line
                      x1={-halfLen}
                      y1={0}
                      x2={halfLen}
                      y2={0}
                      stroke="#fbbf24"
                      strokeWidth={11}
                      strokeLinecap="round"
                      opacity={0.85}
                      className={lowEndPcMode ? undefined : 'animate-pulse'}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={6}
                      fill="#fde047"
                      stroke="#1c1917"
                      strokeWidth={1.6}
                    />
                  </g>
                )}

                {/* Pulsing Highlight for Valid Ship Placement (Azure marine trail) */}
                {isValidShip && (
                  <g>
                    <line
                      x1={-halfLen}
                      y1={0}
                      x2={halfLen}
                      y2={0}
                      stroke="#0284c7"
                      strokeWidth={11}
                      strokeLinecap="round"
                      opacity={0.75}
                      className={lowEndPcMode ? undefined : 'animate-pulse'}
                    />
                    <line
                      x1={-halfLen}
                      y1={0}
                      x2={halfLen}
                      y2={0}
                      stroke="#38bdf8"
                      strokeWidth={4.5}
                      strokeLinecap="round"
                    />
                    <circle cx={0} cy={0} r={5.5} fill="#0284c7" stroke="#e0f2fe" strokeWidth={1.6} />
                  </g>
                )}

                {/* Movable Ship Endpoints Highlight (Clear Maritime Selection & Origin Beacon) */}
                {isMovableShip && (
                  <g className="pointer-events-none">
                    {/* Glowing Maritime Corridor */}
                    <line
                      x1={-halfLen - 2}
                      y1={0}
                      x2={halfLen + 2}
                      y2={0}
                      stroke={isSelectedMovableShip ? '#f59e0b' : '#38bdf8'}
                      strokeWidth={13}
                      strokeLinecap="round"
                      opacity={0.45}
                      className={lowEndPcMode ? undefined : 'animate-pulse'}
                    />
                    <rect
                      x={-halfLen - 2}
                      y={-7}
                      width={halfLen * 2 + 4}
                      height={14}
                      rx={7}
                      fill={isSelectedMovableShip ? 'rgba(245, 158, 11, 0.25)' : 'rgba(14, 165, 233, 0.22)'}
                      stroke={isSelectedMovableShip ? '#fde047' : '#7dd3fc'}
                      strokeWidth={2.2}
                      strokeDasharray={isSelectedMovableShip ? undefined : '5 3'}
                    />
                    {/* Upright Floating Badge (Counter-rotated so text/icon is always horizontal) */}
                    <g transform={`rotate(${-angleDeg})`}>
                      <circle
                        cx={0}
                        cy={0}
                        r={12}
                        fill={isSelectedMovableShip ? '#d97706' : '#0284c7'}
                        stroke={isSelectedMovableShip ? '#fef08a' : '#e0f2fe'}
                        strokeWidth={2}
                      />
                      {isSelectedMovableShip ? (
                        <image
                          href={GENERIC_PORT_ICON_PATH}
                          x={-9}
                          y={-9}
                          width={18}
                          height={18}
                          preserveAspectRatio="xMidYMid slice"
                        />
                      ) : (
                        <text
                          x={0}
                          y={4}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="11"
                          fontWeight="900"
                        >
                          ⇄
                        </text>
                      )}
                      <g transform="translate(0, -20)">
                        <rect
                          x={-28}
                          y={-8}
                          width={56}
                          height={15}
                          rx={5}
                          fill={isSelectedMovableShip ? 'rgba(180, 83, 9, 0.95)' : 'rgba(3, 105, 161, 0.95)'}
                          stroke={isSelectedMovableShip ? '#fde047' : '#7dd3fc'}
                          strokeWidth={1.2}
                        />
                        <text
                          x={0}
                          y={2.5}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="7.5"
                          fontWeight="900"
                        >
                          {isSelectedMovableShip ? 'ORIGEN' : 'MOVER'}
                        </text>
                      </g>
                    </g>
                  </g>
                )}

                {/* Pulsing Valid C&K Edge Target (Diplomat / road / ship) */}
                {isValidCKEdge && (
                  <rect
                    x={-halfLen}
                    y={-6}
                    width={halfLen * 2}
                    height={12}
                    rx={6}
                    fill="rgba(52, 211, 153, 0.35)"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    className={lowEndPcMode ? undefined : 'animate-pulse'}
                  />
                )}

                {isPortEditTarget && (
                  <line
                    x1={-halfLen}
                    y1={0}
                    x2={halfLen}
                    y2={0}
                    stroke="#38bdf8"
                    strokeWidth={10}
                    strokeLinecap="round"
                    opacity={0.7}
                  />
                )}
              </g>
            );
          })}

          {board.merchant && board.hexes[board.merchant.hexId] && (
            <g
              transform={`translate(${board.hexes[board.merchant.hexId].center.x + 26}, ${board.hexes[board.merchant.hexId].center.y - 12})`}
              onClick={onMerchantClick}
              className={onMerchantClick ? 'cursor-pointer hover:scale-110 transition' : undefined}
              pointerEvents={onMerchantClick ? 'all' : 'none'}
            >
              <circle r={14} fill="#dbb552" stroke={PLAYER_COLORS[playerMap.get(board.merchant.playerId)?.color || 'WHITE'].primary} strokeWidth={5}/>
              <text textAnchor="middle" y={5} fontSize={16} fill="#332513">M</text>
              <title>Comerciante: {playerMap.get(board.merchant.playerId)?.name}{onMerchantClick ? ' (Clic para reubicar)' : ''}</title>
            </g>
          )}
          {/* 4. VERTICES LAYER (3D Settlements & Cities with Spring Drop Animation) */}
          {vertexList.map((vertex) => {
            const isValidSettlement = validSettlementSet.has(vertex.id);
            const isValidCity = validCitySet.has(vertex.id);
            const isValidCKVertex = validCKVertexSet.has(vertex.id);
            const isInteractiveVertex = isValidSettlement || isValidCity || isValidCKVertex;
            const owner = vertex.playerId ? playerMap.get(vertex.playerId) : null;
            const colorCfg = owner ? PLAYER_COLORS[owner.color] : null;
            const isJustBuiltVertex = highlightedBuiltItem?.vertexId === vertex.id;

            return (
              <g
                key={vertex.id}
                transform={`translate(${vertex.x}, ${vertex.y})`}
                onClick={() => handleVertexInteraction(vertex)}
                className={isInteractiveVertex ? 'cursor-pointer' : undefined}
                pointerEvents={isInteractiveVertex ? 'all' : undefined}
              >
                {/* Invisible Touch / Click Hit Target for Vertices (52px diameter on tablet) */}
                {isInteractiveVertex && (
                  <circle
                    cx={0}
                    cy={0}
                    r={26}
                    fill="rgba(0,0,0,0.001)"
                    pointerEvents="all"
                  />
                )}

                {vertex.cityWall && owner && <image href={`/assets/cities-knights/walls/${owner.color.toLowerCase()}.svg`} x={-26} y={-14} width={52} height={38} pointerEvents="none" />}
                {vertex.knight && (() => {
                  const kp = playerMap.get(vertex.knight.playerId);
                  return kp ? <image href={`/assets/cities-knights/knights/${kp.color.toLowerCase()}_${vertex.knight.rank}_${vertex.knight.active ? 'active' : 'inactive'}.svg`} x={-18} y={-22} width={36} height={36} pointerEvents="none"><title>{kp.name}: caballero {vertex.knight.rank}, {vertex.knight.active ? 'activo' : 'inactivo'}</title></image> : null;
                })()}
                {vertex.metropolis && <g pointerEvents="none"><image href={`/assets/cities-knights/metropolises/${vertex.metropolis.toLowerCase()}.svg`} x={-24} y={-51} width={48} height={38}/><title>Metrópolis de {BRANCH_META[vertex.metropolis].name} (+2 PV)</title></g>}
                {highlightedVertexId === vertex.id && <circle r={28} fill="none" stroke="#fde68a" strokeWidth={4} pointerEvents="none"/>}
                {/* Built 3D Settlement */}
                {vertex.building === 'SETTLEMENT' && colorCfg && (
                  <g filter={lowEndPcMode ? undefined : 'url(#piece-drop-shadow)'}>
                    {/* Base Shadow Rim */}
                    <ellipse cx={0} cy={10} rx={12} ry={4} fill="rgba(0,0,0,0.45)" />
                    {/* House Walls */}
                    <polygon
                      points="0,-13 11,-3 11,10 -11,10 -11,-3"
                      fill={colorCfg.primary}
                      stroke={colorCfg.stroke}
                      strokeWidth={2.2}
                      strokeLinejoin="round"
                    />
                    {/* Pitched 3D Roof */}
                    <polygon
                      points="0,-14 13,-2 -13,-2"
                      fill={colorCfg.secondary}
                      stroke={colorCfg.stroke}
                      strokeWidth={1.6}
                      strokeLinejoin="round"
                    />
                  </g>
                )}

                {/* Built 3D City (Fortified Cathedral) */}
                {vertex.building === 'CITY' && colorCfg && (
                  <g filter={lowEndPcMode ? undefined : 'url(#piece-drop-shadow)'}>
                    <ellipse cx={1} cy={11} rx={16} ry={5} fill="rgba(0,0,0,0.5)" />
                    <polygon
                      points="-14,11 -14,-4 -7,-12 0,-4 0,-16 8,-23 16,-16 16,11"
                      fill={colorCfg.primary}
                      stroke={colorCfg.stroke}
                      strokeWidth={2.4}
                      strokeLinejoin="round"
                    />
                    <polygon
                      points="0,-16 8,-23 16,-16"
                      fill={colorCfg.secondary}
                      stroke={colorCfg.stroke}
                      strokeWidth={1.5}
                    />
                    <circle
                      cx={8}
                      cy={-9}
                      r={4}
                      fill="#fbbf24"
                      stroke="#1c1917"
                      strokeWidth={1.2}
                    />
                  </g>
                )}

                {/* Catan Chits under Settlement / City */}
                {vertex.building && vertex.catanChits && vertex.catanChits > 0 && (
                  <g transform="translate(0, 14)">
                    <image
                      href="/assets/tokens/catan_chit.webp"
                      x={-13}
                      y={-13}
                      width={26}
                      height={26}
                    />
                    <circle
                      cx={8}
                      cy={-6}
                      r={6}
                      fill="#ef4444"
                      stroke="#ffffff"
                      strokeWidth={1.2}
                    />
                    <text
                      x={8}
                      y={-3.5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={8}
                      fontWeight="bold"
                    >
                      +{vertex.catanChits}
                    </text>
                  </g>
                )}

                {/* Forgotten Gift on Vertex (Escenario 5) */}
                {!vertex.building &&
                  (() => {
                    const gift = Object.values(board.forgottenGifts || {}).find(
                      (g) => g.vertexId === vertex.id && !g.claimed && g.type !== 'PORT'
                    );
                    if (!gift) return null;
                    return (
                      <g className="pointer-events-none">
                        <image
                          href="/assets/tokens/catan_chit.webp"
                          x={-13}
                          y={-13}
                          width={26}
                          height={26}
                        />
                        <circle
                          cx={0}
                          cy={0}
                          r={14}
                          fill="none"
                          stroke="#fbbf24"
                          strokeWidth={1.8}
                          strokeDasharray="2 2"
                        />
                        <rect
                          x={-10}
                          y={-5}
                          width={20}
                          height={10}
                          rx={3}
                          fill="rgba(15, 23, 42, 0.85)"
                        />
                        <text
                          x={0}
                          y={3}
                          textAnchor="middle"
                          fill="#fef08a"
                          fontSize={7}
                          fontWeight="bold"
                        >
                          {gift.type === 'CATAN_CHIT_1VP'
                            ? '+1 PV'
                            : gift.type === 'DEV_CARD'
                            ? 'DEV'
                            : 'PORT'}
                        </text>
                      </g>
                    );
                  })()}

                {/* Native Village / Cloth Bales in Escenario 6 */}
                {!vertex.building &&
                  (() => {
                    const village = Object.values(board.nativeVillages || {}).find(
                      (v) => v.vertexId === vertex.id
                    );
                    if (!village) return null;
                    return (
                      <g className="pointer-events-none">
                        <circle
                          cx={0}
                          cy={0}
                          r={14}
                          fill="#78350f"
                          stroke="#fde047"
                          strokeWidth={1.8}
                        />
                        <image
                          href="/assets/tokens/catan_chit.webp"
                          x={-11}
                          y={-11}
                          width={22}
                          height={22}
                          opacity={0.85}
                        />
                        <rect
                          x={-9}
                          y={-7}
                          width={18}
                          height={14}
                          rx={4}
                          fill="rgba(15, 23, 42, 0.9)"
                          stroke="#38bdf8"
                          strokeWidth={1}
                        />
                        <text
                          x={0}
                          y={3}
                          textAnchor="middle"
                          fill="#38bdf8"
                          fontSize={9}
                          fontWeight="bold"
                        >
                          {village.numberToken}
                        </text>
                      </g>
                    );
                  })()}

                {/* Pirate Fortress in Escenario 7 */}
                {!vertex.building &&
                  (() => {
                    const fortress = Object.values(board.pirateFortresses || {}).find(
                      (f) => f.vertexId === vertex.id
                    );
                    if (!fortress) return null;
                    const fColorCfg = PLAYER_COLORS[fortress.targetPlayerColor];
                    return (
                      <g className="pointer-events-none">
                        <polygon
                          points="-12,10 12,10 14,-6 8,-6 8,-12 3,-12 3,-6 -3,-6 -3,-12 -8,-12 -8,-6 -14,-6"
                          fill="#1e1b4b"
                          stroke={fColorCfg?.stroke || '#dc2626'}
                          strokeWidth={2}
                        />
                        <image
                          href="/assets/tokens/catan_chit.webp"
                          x={-9}
                          y={-6}
                          width={18}
                          height={18}
                        />
                        <circle
                          cx={9}
                          cy={-8}
                          r={6}
                          fill="#dc2626"
                          stroke="#ffffff"
                          strokeWidth={1}
                        />
                        <text
                          x={9}
                          y={-5.5}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize={8}
                          fontWeight="bold"
                        >
                          {fortress.chitsRemaining}
                        </text>
                      </g>
                    );
                  })()}

                {/* Pulsing Valid Settlement Target */}
                {isValidSettlement && (
                  <g>
                    <circle
                      cx={0}
                      cy={0}
                      r={14.5}
                      fill="rgba(251, 191, 36, 0.28)"
                      stroke="#fbbf24"
                      strokeWidth={2.5}
                      className={lowEndPcMode ? undefined : 'animate-ping'}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={9.5}
                      fill="#d97706"
                      stroke="#fef3c7"
                      strokeWidth={2.2}
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      fill="#fffbeb"
                      fontSize="11.5"
                      fontWeight="900"
                    >
                      +
                    </text>
                  </g>
                )}

                {/* Pulsing Valid City Upgrade Target */}
                {isValidCity && (
                  <g>
                    <circle
                      cx={0}
                      cy={0}
                      r={19}
                      fill="rgba(250, 204, 21, 0.3)"
                      stroke="#facc15"
                      strokeWidth={2.8}
                      className={lowEndPcMode ? undefined : 'animate-ping'}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={14.5}
                      fill="none"
                      stroke="#fde047"
                      strokeWidth={2.5}
                      strokeDasharray="4 2"
                    />
                  </g>
                )}

                {/* Pulsing Valid C&K Knight / City Loss / Wall Target */}
                {isValidCKVertex && (
                  <g pointerEvents="none">
                    <circle
                      cx={0}
                      cy={0}
                      r={17}
                      fill="rgba(16, 185, 129, 0.28)"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      className={lowEndPcMode ? undefined : 'animate-ping'}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={13}
                      fill="#059669"
                      stroke="#ecfdf5"
                      strokeWidth={2.2}
                      className="shadow-lg"
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      fill="#ecfdf5"
                      fontSize={11}
                      fontWeight="900"
                    >
                      ⚔
                    </text>
                  </g>
                )}

                {/* Discreet Glow Pulse for newly built settlement or city */}
                {isJustBuiltVertex && (
                  <g className="pointer-events-none">
                    <circle
                      cx={0}
                      cy={0}
                      r={24}
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth={2.8}
                      strokeDasharray="4 4"
                      opacity={0.9}
                      className="animate-spin"
                      style={{ animationDuration: '6s' }}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={28}
                      fill="rgba(251, 191, 36, 0.2)"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                      className="animate-ping"
                      style={{ animationDuration: '2s' }}
                    />
                  </g>
                )}

                {/* Barbarian Attack: City Reduced to Settlement Animation */}
                {downgradedVertexIds.includes(vertex.id) && (
                  <g className="pointer-events-none">
                    {/* Expanding Fiery Shockwaves */}
                    <circle
                      cx={0}
                      cy={0}
                      r={30}
                      fill="rgba(239, 68, 68, 0.28)"
                      stroke="#ef4444"
                      strokeWidth={3}
                      className="animate-ping"
                      style={{ animationDuration: '1.2s' }}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={23}
                      fill="none"
                      stroke="#f97316"
                      strokeWidth={2.5}
                      strokeDasharray="5 3"
                      className="animate-spin"
                      style={{ animationDuration: '4s' }}
                    />
                    {/* Crumbling Ghost City Outline */}
                    <polygon
                      points="-14,11 -14,-4 -7,-12 0,-4 0,-16 8,-23 16,-16 16,11"
                      fill="rgba(239, 68, 68, 0.35)"
                      stroke="#fca5a5"
                      strokeWidth={1.8}
                      strokeDasharray="3 2"
                      className="animate-pulse"
                    />
                    {/* Floating Reduction Badge */}
                    <g transform="translate(0, -34)">
                      <rect
                        x={-48}
                        y={-11}
                        width={96}
                        height={20}
                        rx={7}
                        fill="rgba(127, 29, 29, 0.96)"
                        stroke="#f87171"
                        strokeWidth={1.5}
                      />
                      <text
                        x={0}
                        y={3}
                        textAnchor="middle"
                        fill="#fef2f2"
                        fontSize="8.5"
                        fontWeight="900"
                      >
                        CIUDAD → POBLADO
                      </text>
                    </g>
                  </g>
                )}
              </g>
            );
          })}

          {/* 5. THE ROBBER: 3D HOODED OBSIDIAN STATUE WITH DROP IMPACT */}
          {robberHex && (
            <g
              transform={`translate(${robberHex.center.x + (robberHex.numberToken ? 24 : 0)}, ${
                robberHex.center.y + (robberHex.numberToken ? -14 : 0)
              })`}
              className="pointer-events-none"
              filter={lowEndPcMode ? undefined : 'url(#robber-aura)'}
            >
              {robberImpact && !lowEndPcMode && (
                <circle
                  cx={0}
                  cy={10}
                  r={28}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth={3}
                  className="animate-ping"
                />
              )}
              <ellipse
                cx={0}
                cy={15}
                rx={13}
                ry={5.5}
                fill="#090d16"
                stroke="#dc2626"
                strokeWidth={1.6}
              />
              <ellipse cx={0} cy={13.5} rx={10} ry={3.5} fill="#1e293b" />
              <path
                d="M -11 14 L -9 -4 C -9 -10, -4 -14, 0 -14 C 4 -14, 9 -10, 9 -4 L 11 14 Z"
                fill="#0f172a"
                stroke="#94a3b8"
                strokeWidth={1.3}
                strokeLinejoin="round"
              />
              <path d="M -5 13 L -3 -5 L 3 -5 L 5 13 Z" fill="#020617" />
              <path
                d="M -8 -4 C -8 -14, 0 -22, 0 -24 C 0 -22, 8 -14, 8 -4 C 5 -7, -5 -7, -8 -4 Z"
                fill="#1e293b"
                stroke="#cbd5e1"
                strokeWidth={1.2}
              />
              <ellipse cx={0} cy={-9} rx={4.8} ry={5.2} fill="#020617" />
              <circle cx={-2} cy={-9.5} r={1.2} fill="#ef4444" />
              <circle cx={2} cy={-9.5} r={1.2} fill="#ef4444" />
            </g>
          )}

          {/* 6. THE PIRATE SHIP: 3D BLACK GALLEON WITH SKULL EMBLEM ON WATER */}
          {pirateHex && (
            <g
              transform={`translate(${pirateHex.center.x}, ${pirateHex.center.y})`}
              className="pointer-events-none"
              filter={lowEndPcMode ? undefined : 'url(#robber-aura)'}
            >
              {robberImpact && !lowEndPcMode && (
                <circle
                  cx={0}
                  cy={10}
                  r={32}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={3}
                  className="animate-ping"
                />
              )}
              {/* Ominous Dark Water Wake */}
              <ellipse cx={0} cy={14} rx={22} ry={7} fill="#020617" opacity={0.65} />
              {/* Black Galleon Hull */}
              <path
                d="M -18 12 Q 0 18, 18 12 L 14 0 Q 0 4, -14 0 Z"
                fill="#0f172a"
                stroke="#334155"
                strokeWidth={1.6}
              />
              {/* Main Mast */}
              <line x1={0} y1={2} x2={0} y2={-20} stroke="#475569" strokeWidth={2.2} strokeLinecap="round" />
              {/* Black Pirate Sail */}
              <path
                d="M 0 -18 Q 12 -12, 0 -4 Q -12 -12, 0 -18 Z"
                fill="#020617"
                stroke="#64748b"
                strokeWidth={1.4}
              />
              {/* Crimson Pirate Flag */}
              <path d="M 0 -20 L 7 -17 L 0 -14 Z" fill="#dc2626" />
              <circle cx={0} cy={-11} r={2} fill="#e2e8f0" />
            </g>
          )}

          {/* 7. SAFE PIRATE HEX MARK (!) (Escenario 7) */}
          {board.safePirateHexId && board.hexes[board.safePirateHexId] && (
            <g
              transform={`translate(${board.hexes[board.safePirateHexId].center.x}, ${
                board.hexes[board.safePirateHexId].center.y
              })`}
              className="pointer-events-none"
            >
              <circle
                cx={0}
                cy={0}
                r={18}
                fill="rgba(234, 179, 8, 0.25)"
                stroke="#eab308"
                strokeWidth={2.5}
              />
              <text
                x={0}
                y={7}
                textAnchor="middle"
                fill="#fef08a"
                fontSize={20}
                fontWeight="900"
              >
                !
              </text>
            </g>
          )}

          {/* 8. PIRATE FLEET WARSHIP (Escenario 7) */}
          {board.pirateFleetHexId && board.hexes[board.pirateFleetHexId] && (
            <g
              transform={`translate(${board.hexes[board.pirateFleetHexId].center.x}, ${
                board.hexes[board.pirateFleetHexId].center.y
              })`}
              className="pointer-events-none"
            >
              <ellipse cx={0} cy={12} rx={18} ry={6} fill="rgba(0,0,0,0.6)" />
              <polygon
                points="-16,8 16,8 20,-2 -20,-2"
                fill="#0f172a"
                stroke="#dc2626"
                strokeWidth={2}
              />
              <polygon points="0,-2 0,-18 12,-10" fill="#dc2626" />
              <text
                x={0}
                y={6}
                textAnchor="middle"
                fill="#ffffff"
                fontSize={8}
                fontWeight="bold"
              >
                FLOTA
              </text>
            </g>
          )}

          {/* 9. MERCADERES Y BÁRBAROS (TRADERS & BARBARIANS) BOARD OVERLAYS */}
          {barbarians && (
            <g className="pointer-events-none">
              {/* 9a. Ficha doble 2/12 y pasos de puente (Los ríos de Catán) */}
              {barbarians.dualNumberHexId && board.hexes[barbarians.dualNumberHexId] && (
                <g
                  transform={`translate(${
                    board.hexes[barbarians.dualNumberHexId].center.x + 18
                  }, ${board.hexes[barbarians.dualNumberHexId].center.y - 14})`}
                >
                  <circle cx={0} cy={0} r={11} fill="#fef3c7" stroke="#b45309" strokeWidth={1.8} />
                  <text x={0} y={3.5} textAnchor="middle" fill="#1c1917" fontSize="9.5" fontWeight="900">
                    2
                  </text>
                </g>
              )}

              {barbarians.bridgeSiteEdgeIds.map((eid) => {
                const e = board.edges[eid];
                if (!e) return null;
                const mx = (e.x1 + e.x2) / 2;
                const my = (e.y1 + e.y2) / 2;
                const angleDeg = (Math.atan2(e.y2 - e.y1, e.x2 - e.x1) * 180) / Math.PI;
                const ownerId = barbarians.bridgeOwners[eid];
                const owner = players.find((p) => p.id === ownerId);
                if (owner) {
                  return (
                    <g
                      key={`bridge-${eid}`}
                      transform={`translate(${mx}, ${my}) rotate(${angleDeg})`}
                      filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                    >
                      <image
                        href={getBridgeToken(owner.color)}
                        x={-22}
                        y={-12}
                        width={44}
                        height={24}
                        preserveAspectRatio="xMidYMid slice"
                      />
                      <rect
                        x={-22}
                        y={-12}
                        width={44}
                        height={24}
                        rx={4}
                        fill="none"
                        stroke={PLAYER_COLORS[owner.color].stroke}
                        strokeWidth={1.6}
                      />
                    </g>
                  );
                }
                return (
                  <g key={`bridge-${eid}`} transform={`translate(${mx}, ${my})`}>
                    <rect
                      x={-22}
                      y={-8}
                      width={44}
                      height={16}
                      rx={5}
                      fill="rgba(15, 23, 42, 0.85)"
                      stroke="#fbbf24"
                      strokeWidth={1.4}
                      strokeDasharray="3 2"
                    />
                    <text x={0} y={3} textAnchor="middle" fill="#fde68a" fontSize="7.5" fontWeight="900">
                      PASO
                    </text>
                  </g>
                );
              })}

              {/* 9c. Oasis & Camels (La ruta de las caravanas) */}
              {barbarians.oasisHexIds.map((hid) => {
                const hex = board.hexes[hid];
                if (!hex) return null;
                return (
                  <g key={`oasis-${hid}`} transform={`translate(${hex.center.x}, ${hex.center.y})`}>
                    <circle cx={0} cy={0} r={24} fill="#065f46" stroke="#fbbf24" strokeWidth={2.5} />
                    <text x={0} y={4} textAnchor="middle" fill="#fef3c7" fontSize="9.5" fontWeight="900">
                      OASIS
                    </text>
                  </g>
                );
              })}

              {barbarians.camelEdgeIds.map((eid) => {
                const e = board.edges[eid];
                if (!e) return null;
                const mx = (e.x1 + e.x2) / 2;
                const my = (e.y1 + e.y2) / 2;
                return (
                  <g
                    key={`camel-${eid}`}
                    transform={`translate(${mx}, ${my - 4})`}
                    filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                  >
                    <circle cx={0} cy={0} r={14} fill="#78350f" stroke="#fde68a" strokeWidth={1.8} />
                    <image
                      href={MB_TOKEN_ASSETS.CAMEL}
                      x={-13}
                      y={-13}
                      width={26}
                      height={26}
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </g>
                );
              })}

              {/* 9d. Coastal Barbarians & Edge Knights (El ataque de los bárbaros — el Castillo usa su loseta ilustrada) */}
              {Object.entries(barbarians.hexBarbarians).map(([hid, count]) => {
                if (!count || count <= 0) return null;
                const hex = board.hexes[hid];
                if (!hex) return null;
                const isConq = count >= 3;
                return (
                  <g
                    key={`hbarb-${hid}`}
                    transform={`translate(${hex.center.x}, ${hex.center.y + 23})`}
                    filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                  >
                    <rect
                      x={-44}
                      y={-11}
                      width={88}
                      height={22}
                      rx={11}
                      fill={isConq ? '#7f1d1d' : '#1c1917'}
                      stroke={isConq ? '#f87171' : '#d4af37'}
                      strokeWidth={1.6}
                    />
                    <image
                      href={MB_TOKEN_ASSETS.BARBARIAN}
                      x={-42}
                      y={-10}
                      width={20}
                      height={20}
                    />
                    <text x={8} y={3.5} textAnchor="middle" fill="#ffffff" fontSize="8.5" fontWeight="900">
                      {isConq ? 'CONQUISTADO' : `${count}/3 BÁRBAROS`}
                    </text>
                  </g>
                );
              })}

              {Object.values(barbarians.edgeKnights).map((ek) => {
                const e = board.edges[ek.edgeId];
                if (!e) return null;
                const owner = players.find((p) => p.id === ek.playerId);
                const mx = (e.x1 + e.x2) / 2;
                const my = (e.y1 + e.y2) / 2;
                return (
                  <g key={ek.id} transform={`translate(${mx}, ${my})`}>
                    <circle
                      cx={0}
                      cy={0}
                      r={12}
                      fill={owner ? PLAYER_COLORS[owner.color].primary : '#f59e0b'}
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                    <text x={0} y={3.5} textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="900">
                      {ek.mpRemaining}
                    </text>
                  </g>
                );
              })}

              {/* 9e. Wagons & Edge Barbarians (Mercaderes y Bárbaros — fichas oficiales de Carromato, Mercancía y Bárbaro) */}
              {barbarians.edgeBarbarians.map((eid) => {
                const e = board.edges[eid];
                if (!e) return null;
                const mx = (e.x1 + e.x2) / 2;
                const my = (e.y1 + e.y2) / 2;
                return (
                  <g
                    key={`ebarb-${eid}`}
                    transform={`translate(${mx}, ${my})`}
                    filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                  >
                    <circle cx={0} cy={0} r={14} fill="#450a0a" stroke="#f87171" strokeWidth={2} />
                    <image
                      href={MB_TOKEN_ASSETS.BARBARIAN}
                      x={-13}
                      y={-13}
                      width={26}
                      height={26}
                    />
                  </g>
                );
              })}

              {players.map((pl, idx) => {
                const wVid = pl.barbarians?.wagonVertexId;
                const v = wVid ? board.vertices[wVid] : null;
                if (!v || !pl.barbarians) return null;
                const offsetX = (idx - (players.length - 1) / 2) * 14;
                return (
                  <g
                    key={`wagon-${pl.id}`}
                    transform={`translate(${v.x + offsetX}, ${v.y - 22})`}
                    filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                  >
                    <circle
                      cx={0}
                      cy={0}
                      r={16}
                      fill={PLAYER_COLORS[pl.color].primary}
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                    <image
                      href={getWagonPieceToken(pl.color)}
                      x={-14.5}
                      y={-14.5}
                      width={29}
                      height={29}
                    />
                    {/* Nivel del carromato */}
                    <circle cx={12} cy={12} r={7.5} fill="#1c1917" stroke="#fbbf24" strokeWidth={1.4} />
                    <text x={12} y={15} textAnchor="middle" fill="#fef08a" fontSize="8" fontWeight="900">
                      {pl.barbarians.wagonLevel}
                    </text>
                    {/* Ficha de mercancía cargada a bordo */}
                    {pl.barbarians.activeCommodityTile && (
                      <g transform="translate(-12, -12)">
                        <circle cx={0} cy={0} r={8.5} fill="#1c1917" stroke="#ffffff" strokeWidth={1.3} />
                        <image
                          href={getCommodityTokenImage(pl.barbarians.activeCommodityTile)}
                          x={-7.5}
                          y={-7.5}
                          width={15}
                          height={15}
                        />
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* 10. PIRATAS Y EXPLORADORES (EXPLORERS & PIRATES) BOARD OVERLAYS */}
          {explorersPirates && (
            <g className="pointer-events-none">
              {/* 10.0 Círculos Costeros de Fundación en la costa Este de la Isla Inicial */}
              {explorersPirates.startingCoastalCityVertexIds.map((vid) => {
                const v = board.vertices[vid];
                if (!v || v.building !== null) return null;
                return (
                  <g key={`start-harbor-spot-${vid}`} transform={`translate(${v.x}, ${v.y})`}>
                    <circle
                      cx={0}
                      cy={0}
                      r={8}
                      fill="rgba(14, 116, 144, 0.35)"
                      stroke="#38bdf8"
                      strokeWidth={1.5}
                      strokeDasharray="2.5 2"
                    />
                  </g>
                );
              })}

              {/* 10a. Consejo de Catán — la loseta oficial ya muestra la ciudadela y ambos muelles de descarga */}

              {/* 10b. Guaridas de Piratas y Ríos Auríferos (ficha compacta mientras no está conquistada; al conquistarse luce la ficha numérica oficial) */}
              {Object.values(explorersPirates.pirateLairs).map((lair) => {
                const hex = board.hexes[lair.hexId];
                if (!hex || hex.terrain === 'FOG') return null;
                const landedCount = Object.values(lair.unitsByPlayer).reduce((a, b) => a + b, 0);
                const waitingCount = Object.values(lair.waitingPickupByPlayer || {}).reduce(
                  (a, b) => a + b,
                  0
                );
                if (lair.conquered) {
                  if (waitingCount === 0) return null;
                  return (
                    <g
                      key={`lair-pickup-${lair.hexId}`}
                      transform={`translate(${hex.center.x}, ${hex.center.y - 26})`}
                      filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                    >
                      <rect
                        x={-34}
                        y={-9}
                        width={68}
                        height={18}
                        rx={9}
                        fill="#1c1917"
                        stroke="#facc15"
                        strokeWidth={1.4}
                      />
                      <text x={0} y={3} textAnchor="middle" fill="#fef08a" fontSize="8" fontWeight="900">
                        {waitingCount} por recoger
                      </text>
                    </g>
                  );
                }
                const landedTokens: string[] = [];
                for (const [pid, cnt] of Object.entries(lair.unitsByPlayer)) {
                  const pl = playerMap.get(pid);
                  if (!pl || cnt <= 0) continue;
                  for (let i = 0; i < cnt; i++) {
                    landedTokens.push(getEPUnitToken(pl.color));
                  }
                }
                return (
                  <g
                    key={`lair-${lair.hexId}`}
                    transform={`translate(${hex.center.x}, ${hex.center.y + 27})`}
                    filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                  >
                    <rect
                      x={-44}
                      y={-10}
                      width={88}
                      height={20}
                      rx={10}
                      fill="#450a0a"
                      stroke="#f87171"
                      strokeWidth={1.6}
                    />
                    <text x={0} y={3} textAnchor="middle" fill="#fecaca" fontSize="8.2" fontWeight="900">
                      GUARIDA ({landedCount}/3)
                    </text>
                    {landedTokens.length > 0 && (
                      <g transform="translate(0, -18)">
                        {landedTokens.map((href, i) => {
                          const ox = (i - (landedTokens.length - 1) / 2) * 16;
                          return (
                            <g key={i} transform={`translate(${ox}, 0)`}>
                              <circle cx={0} cy={0} r={8.5} fill="#1c1917" stroke="#ffffff" strokeWidth={1.2} />
                              <image href={href} x={-7.5} y={-7.5} width={15} height={15} />
                            </g>
                          );
                        })}
                      </g>
                    )}
                  </g>
                );
              })}

              {/* 10c. Caladeros de Peces — la loseta oficial ya muestra el dado 1-6; ficha oficial de Banco de Peces al aparecer */}
              {Object.values(explorersPirates.fishGrounds).map((fg) => {
                const hex = board.hexes[fg.hexId];
                if (!hex || hex.terrain === 'FOG' || !fg.hasFishShoal) return null;
                return (
                  <g
                    key={`epfish-${fg.hexId}`}
                    transform={`translate(${hex.center.x}, ${hex.center.y})`}
                    filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                  >
                    <circle cx={0} cy={0} r={19} fill="#0c4a6e" stroke="#7dd3fc" strokeWidth={2.2} />
                    <image
                      href={EP_TOKEN_ASSETS.FISH_SHOAL}
                      x={-17.5}
                      y={-17.5}
                      width={35}
                      height={35}
                    />
                    <rect
                      x={-22}
                      y={16}
                      width={44}
                      height={14}
                      rx={7}
                      fill="#082f49"
                      stroke="#38bdf8"
                      strokeWidth={1.2}
                    />
                    <text x={0} y={26} textAnchor="middle" fill="#e0f2fe" fontSize="7.8" fontWeight="900">
                      DADO {fg.rollNumber}
                    </text>
                  </g>
                );
              })}

              {/* 10d. Aldeas de las Especias — la loseta muestra su ventaja abajo; ficha oficial de Saco de Especias arriba */}
              {Object.values(explorersPirates.spiceVillages).map((sv) => {
                const hex = board.hexes[sv.hexId];
                if (!hex || hex.terrain === 'FOG') return null;
                return (
                  <g
                    key={`spice-${sv.hexId}`}
                    transform={`translate(${hex.center.x}, ${hex.center.y - 26})`}
                    filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                  >
                    <rect
                      x={-28}
                      y={-11}
                      width={56}
                      height={22}
                      rx={11}
                      fill="#064e3b"
                      stroke="#34d399"
                      strokeWidth={1.6}
                    />
                    <image
                      href={EP_TOKEN_ASSETS.SPICE_SACK}
                      x={-26}
                      y={-10}
                      width={20}
                      height={20}
                    />
                    <text x={9} y={3.5} textAnchor="middle" fill="#d1fae5" fontSize="9.5" fontWeight="900">
                      ×{sv.sacksRemaining}
                    </text>
                  </g>
                );
              })}

              {/* 10e. Dársenas de Ciudades Portuarias (ficha circular oficial de Ciudad Portuaria + carga en dársena) */}
              {Object.values(explorersPirates.harborBasins).map((basin) => {
                const v = board.vertices[basin.vertexId];
                if (!v) return null;
                const owner = playerMap.get(basin.playerId);
                const color = owner?.color || 'BLUE';
                const ringColor = owner ? PLAYER_COLORS[owner.color].primary : '#38bdf8';
                return (
                  <g
                    key={`basin-${basin.vertexId}`}
                    transform={`translate(${v.x}, ${v.y - 23})`}
                    filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                  >
                    <circle cx={0} cy={0} r={14} fill={ringColor} stroke="#ffffff" strokeWidth={1.8} />
                    <image
                      href={getEPHarborCityToken(color)}
                      x={-12.5}
                      y={-12.5}
                      width={25}
                      height={25}
                    />
                    {basin.cargo.map((item, idx) => (
                      <g key={idx} transform={`translate(${12 + idx * 11}, -10)`}>
                        <circle cx={0} cy={0} r={7.5} fill="#0f172a" stroke="#fef08a" strokeWidth={1.2} />
                        <image
                          href={getEPCargoToken(item, color)}
                          x={-6.5}
                          y={-6.5}
                          width={13}
                          height={13}
                        />
                      </g>
                    ))}
                  </g>
                );
              })}

              {/* 10f. Barcos de la Flota (medallón oficial de Barco por color + bodega oficial + PM disponibles) */}
              {Object.values(explorersPirates.ships).map((ship) => {
                const e = board.edges[ship.edgeId];
                if (!e) return null;
                const owner = playerMap.get(ship.playerId);
                const color = owner?.color || 'BLUE';
                const ringColor = owner ? PLAYER_COLORS[owner.color].primary : '#0284c7';
                const mx = (e.x1 + e.x2) / 2;
                const my = (e.y1 + e.y2) / 2;
                return (
                  <g
                    key={ship.id}
                    transform={`translate(${mx}, ${my - 6})`}
                    filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
                  >
                    <circle cx={0} cy={0} r={15.5} fill={ringColor} stroke="#ffffff" strokeWidth={2} />
                    <image
                      href={getEPShipToken(color)}
                      x={-14}
                      y={-14}
                      width={28}
                      height={28}
                    />
                    {/* Puntos de movimiento disponibles */}
                    <circle cx={12} cy={11} r={7.5} fill="#1c1917" stroke="#fbbf24" strokeWidth={1.4} />
                    <text x={12} y={14} textAnchor="middle" fill="#fef08a" fontSize="8.2" fontWeight="900">
                      {ship.mpRemaining}
                    </text>
                    {/* Carga oficial a bordo (Colono, Unidad, Banco de Peces o Saco de Especias) */}
                    {ship.cargo.map((item, idx) => (
                      <g key={idx} transform={`translate(${-12 - idx * 11}, -11)`}>
                        <circle cx={0} cy={0} r={8} fill="#0f172a" stroke="#ffffff" strokeWidth={1.3} />
                        <image
                          href={getEPCargoToken(item, color)}
                          x={-7}
                          y={-7}
                          width={14}
                          height={14}
                        />
                      </g>
                    ))}
                  </g>
                );
              })}

              {/* 10g. Barco Pirata activo */}
              {explorersPirates.activePirateShip &&
                board.hexes[explorersPirates.activePirateShip.hexId] && (
                  <g
                    transform={`translate(${
                      board.hexes[explorersPirates.activePirateShip.hexId].center.x
                    }, ${board.hexes[explorersPirates.activePirateShip.hexId].center.y - 18})`}
                  >
                    <rect
                      x={-40}
                      y={-11}
                      width={80}
                      height={22}
                      rx={8}
                      fill="#090d16"
                      stroke="#ef4444"
                      strokeWidth={2}
                    />
                    <text x={0} y={4} textAnchor="middle" fill="#fecaca" fontSize="9" fontWeight="900">
                      PIRATA
                    </text>
                  </g>
                )}
            </g>
          )}
        </g>
      </svg>

      {/* Upward-Opening Per-Hex Roll & Resource Yield Popover (Shift + Click / Alt + Click on numbered hexes) */}
      <AnimatePresence>
        {inspectedHexId && popoverAnchor && board.hexes[inspectedHexId] && (() => {
          const hex = board.hexes[inspectedHexId];
          const isLake = Boolean(barbarians?.lakeHexIds.includes(hex.id));
          const fishGround = explorersPirates?.fishGrounds[hex.id];
          const epLair = explorersPirates?.pirateLairs[hex.id];
          const isDualRiver = barbarians?.dualNumberHexId === hex.id;
          const isRedNum = hex.numberToken === 6 || hex.numberToken === 8;
          const stats = board.hexStats?.[hex.id] || {
            timesRolled: 0,
            resourcesYielded: 0,
            byResource: {},
          };
          const resBreakdown = ALL_TRADE_CARDS.filter(
            (r) => (stats.byResource?.[r] || 0) > 0
          ).map((r) => ({ resource: r, amount: stats.byResource![r] || 0 }));

          const numberLabel = isLake
            ? '2·3·11·12'
            : fishGround
            ? `D${fishGround.rollNumber}`
            : isDualRiver && hex.numberToken !== null
            ? `${hex.numberToken}/2`
            : String(hex.numberToken ?? '—');

          const terrainLabel = isLake
            ? 'Lago de Pescadores'
            : fishGround
            ? 'Caladero de Peces'
            : epLair
            ? 'Río Aurífero'
            : TERRAIN_META[hex.terrain]?.name || hex.terrain;

          const specialYieldIcon = isLake
            ? MB_TOKEN_ASSETS.FISH
            : fishGround
            ? EP_TOKEN_ASSETS.FISH_SHOAL
            : hex.terrain === 'GOLD' && explorersPirates
            ? EP_TOKEN_ASSETS.GOLD_COIN_1
            : null;

          return (
            <motion.div
              key={`hex-stats-${hex.id}`}
              initial={{ opacity: 0, y: popoverAnchor.openDown ? -8 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: popoverAnchor.openDown ? -6 : 6 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              style={{
                left: popoverAnchor.left,
                top: popoverAnchor.top,
                transform: popoverAnchor.openDown ? undefined : 'translateY(-100%)',
              }}
              className="absolute z-40 w-[224px] rounded-xl bg-[#18110c] border border-[#c89b3c]/80 p-3 shadow-2xl text-amber-100 pointer-events-auto"
              role="dialog"
              aria-label={`Estadísticas del hexágono ${numberLabel}`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#c89b3c]/25 pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`min-w-[26px] h-[26px] px-1.5 rounded-full flex items-center justify-center text-[11px] font-bold font-serif shrink-0 border ${
                      isRedNum
                        ? 'bg-[#3b0c0c] border-red-400/80 text-red-200'
                        : 'bg-[#2a1f14] border-[#c89b3c]/70 text-[#e5c26b]'
                    }`}
                  >
                    {numberLabel}
                  </span>
                  <span className="text-xs font-bold text-amber-100 truncate">
                    {terrainLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedHexId(null)}
                  aria-label="Cerrar estadísticas del hexágono"
                  className="p-1 rounded-md bg-[#261c14] hover:bg-[#32251a] text-stone-300 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="mt-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-stone-300">Veces que salió</span>
                  <span className="font-mono font-bold text-[#e5c26b] tabular-nums">
                    {stats.timesRolled}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-stone-300">
                    {isLake || fishGround ? 'Fichas generadas' : hex.terrain === 'GOLD' && explorersPirates ? 'Oros producidos' : 'Recursos dados'}
                  </span>
                  <span className="font-mono font-bold text-emerald-300 tabular-nums">
                    {stats.resourcesYielded}
                  </span>
                </div>

                {resBreakdown.length > 0 && (
                  <div className="pt-1.5 flex items-center flex-wrap gap-1.5">
                    {resBreakdown.map((item) => (
                      <span
                        key={item.resource}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#110c08] border border-[#c89b3c]/35 text-[11px] font-bold text-amber-100 tabular-nums"
                      >
                        <ResourceIcon resource={item.resource} size={14} />
                        <span>{item.amount}</span>
                      </span>
                    ))}
                  </div>
                )}

                {resBreakdown.length === 0 && stats.resourcesYielded > 0 && specialYieldIcon && (
                  <div className="pt-1.5 flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#110c08] border border-[#c89b3c]/35 text-[11px] font-bold text-amber-100 tabular-nums">
                      <img src={specialYieldIcon} alt="" className="w-3.5 h-3.5 rounded-full object-cover" />
                      <span>{stats.resourcesYielded}</span>
                    </span>
                  </div>
                )}

                {hex.hasRobber && (
                  <div className="pt-1 text-[10px] font-semibold text-red-300">
                    Bloqueado actualmente por el Ladrón
                  </div>
                )}
              </div>

              <div className="mt-2 pt-1.5 border-t border-[#c89b3c]/15 text-[9.5px] text-stone-400 flex items-center justify-between">
                <span>Shift + clic para alternar</span>
                <span>Esc para cerrar</span>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </motion.div>
  );
};

export const Board = HexBoardSVG;
