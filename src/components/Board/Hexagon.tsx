import React from 'react';
import { motion } from 'framer-motion';
import { Hex } from '../../shared/types';
import {
  PROBABILITY_PIPS,
  TERRAIN_META,
  TILE_TEXTURE_PATHS,
} from '../../shared/constants';
import { getHexCornerPoints } from '../../shared/engine/HexGrid';
// NumberToken component preserved for future use with extracted original tokens
export { NumberToken } from './NumberToken';

export interface HexagonProps {
  hex: Hex;
  hexSize: number;
  isProducing: boolean;
  isRobberTarget: boolean;
  isSwapSelected: boolean;
  isRedConflict: boolean;
  showCoords: boolean;
  isInteractive: boolean;
  lowEndPcMode?: boolean;
  customTexturePath?: string;
  hideNumberToken?: boolean;
  onSelect: (hex: Hex, event?: React.MouseEvent<SVGGElement>) => void;
}

const SEA_RIPPLE_VARIANTS = [
  {
    primary: 'M -24 -12 Q -13 -16, -2 -12 T 16 -13',
    secondary: 'M -10 15 Q 2 11, 14 15 T 27 14',
    tertiary: 'M -22 3 Q -15 0, -8 3',
  },
  {
    primary: 'M -16 -16 Q -4 -20, 8 -16 T 25 -17',
    secondary: 'M -26 9 Q -14 5, -2 9 T 18 8',
    tertiary: 'M 6 -2 Q 14 -5, 22 -2',
  },
  {
    primary: 'M -25 -6 Q -12 -10, 0 -6 T 19 -7',
    secondary: 'M -14 17 Q -2 13, 10 17 T 24 16',
    tertiary: 'M -4 -19 Q 5 -22, 14 -19',
  },
  {
    primary: 'M -18 -13 Q -6 -17, 6 -13 T 24 -14',
    secondary: 'M -23 13 Q -11 9, 1 13 T 20 12',
    tertiary: 'M -15 1 Q -5 -2, 5 1',
  },
] as const;

export const Hexagon: React.FC<HexagonProps> = React.memo(
  ({
    hex,
    hexSize,
    isProducing,
    isRobberTarget,
    isSwapSelected,
    isRedConflict,
    showCoords,
    isInteractive,
    lowEndPcMode = false,
    customTexturePath,
    hideNumberToken = false,
    onSelect,
  }) => {
    const isSea = hex.terrain === 'SEA';
    const seaSeed = Math.abs(hex.q * 17 + hex.r * 31 + hex.q * hex.r * 7);
    const seaRotation = (seaSeed % 6) * 60;
    const seaOffsetX = ((seaSeed % 7) - 3) * 3.5;
    const seaOffsetY = (((seaSeed >> 2) % 7) - 3) * 3.5;
    const seaFlipX = seaSeed % 2 === 0 ? 1 : -1;
    const seaWaveDelaySec = -((seaSeed % 12) * 0.88);
    const seaRippleDelaySec = -(((seaSeed + 5) % 11) * 0.74);
    const seaRipple = SEA_RIPPLE_VARIANTS[seaSeed % SEA_RIPPLE_VARIANTS.length];
    const isFog = hex.terrain === 'FOG';
    const isRedNumber = hex.numberToken === 6 || hex.numberToken === 8;
    const pips = hex.numberToken ? PROBABILITY_PIPS[hex.numberToken] || 0 : 0;

    // Local coordinates centered at (0, 0)
    const outerCorners = getHexCornerPoints(0, 0, hexSize);
    const outerPoints = outerCorners.map((c) => `${c.x},${c.y}`).join(' ');

    // 3D Extruded Cardboard Rim (+6px vertical thickness)
    const extrudedPoints = outerCorners
      .map((c) => `${c.x},${c.y + 6}`)
      .join(' ');

    // Inner Bevel Frame (89% scale — matches classic Catan sandstone border width)
    const innerCorners = getHexCornerPoints(0, 0, hexSize * 0.89);
    const innerPoints = innerCorners.map((c) => `${c.x},${c.y}`).join(' ');

    return (
      <g
        id={`board-hex-${hex.id}`}
        transform={`translate(${hex.center.x}, ${hex.center.y})`}
        onClick={(e) => onSelect(hex, e)}
        className={isInteractive ? 'cursor-pointer group' : undefined}
      >
        {/* 1. 3D EXTRUDED CARDBOARD BASE WITH TABLETOP DROP SHADOW */}
        {!isSea && !isFog && (
          <polygon
            points={extrudedPoints}
            fill="#261409"
            stroke="#120904"
            strokeWidth={1.8}
            filter={lowEndPcMode ? undefined : 'url(#hex-drop-shadow)'}
          />
        )}

        {/* 2. CLASSIC CATAN CARDBOARD BASE RIM */}
        <polygon
          points={outerPoints}
          fill={isFog ? '#1e293b' : isSea ? 'url(#sea-depth-grad)' : '#dac6a0'}
        />

        {/* 3. HIGH-RES AUTHENTIC ORIGINAL CATAN TERRAIN ILLUSTRATION OR FOG */}
        {isFog ? (
          <g clipPath="url(#hex-outer-surface-clip)">
            <rect
              x={-hexSize}
              y={-hexSize}
              width={hexSize * 2}
              height={hexSize * 2}
              fill="#0f172a"
            />
            {/* Ambient mist circles */}
            <circle cx={-14} cy={-10} r={28} fill="rgba(100, 116, 139, 0.35)" />
            <circle cx={14} cy={12} r={32} fill="rgba(148, 163, 184, 0.28)" />
            <circle cx={0} cy={0} r={20} fill="rgba(203, 213, 225, 0.22)" />
            {/* Mystery Emblem */}
            <g transform="translate(0, 0)">
              <circle cx={0} cy={0} r={17} fill="rgba(15, 23, 42, 0.85)" stroke="#64748b" strokeWidth={1.8} />
              <text
                x={0}
                y={6}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#cbd5e1"
                fontSize="18"
                fontWeight="900"
                fontFamily="Cinzel, Georgia, serif"
              >
                ?
              </text>
            </g>
          </g>
        ) : !isSea || Boolean(customTexturePath) ? (
          <g clipPath="url(#hex-outer-surface-clip)">
            {/* Solid Fallback Base */}
            <rect
              x={-hexSize}
              y={-hexSize}
              width={hexSize * 2}
              height={hexSize * 2}
              fill={isSea ? '#2563a6' : TERRAIN_META[hex.terrain].fill}
            />
            {/* High-Resolution Original Terrain Tile from Board Game */}
            <image
              href={customTexturePath || TILE_TEXTURE_PATHS[hex.terrain]}
              x={-hexSize * 0.866025}
              y={-hexSize}
              width={hexSize * 1.73205}
              height={hexSize * 2}
              preserveAspectRatio="none"
            />
            {/* Subtle Inner Edge Shading for Tabletop Cardboard Depth */}
            <rect
              x={-hexSize}
              y={-hexSize}
              width={hexSize * 2}
              height={hexSize * 2}
              fill="url(#tile-vignette-grad)"
              opacity={isSea ? 0.35 : 1}
            />

            {/* Río de Oro (Gold River subtle glint/sparkle overlay) */}
            {hex.terrain === 'GOLD' && !customTexturePath && (
              <g className="pointer-events-none">
                {/* Subtle golden shimmer sparkle along the river canyon */}
                <circle cx={-12} cy={-16} r={2.2} fill="#fef08a" opacity={0.8} />
                <circle cx={8} cy={14} r={2.5} fill="#fde047" opacity={0.85} />
                <circle cx={-4} cy={22} r={2.0} fill="#fef08a" opacity={0.75} />
              </g>
            )}
          </g>
        ) : (
          <g clipPath="url(#hex-outer-surface-clip)">
            <g transform={`translate(${seaOffsetX}, ${seaOffsetY}) rotate(${seaRotation}) scale(${seaFlipX}, 1)`}>
              <image
                href={TILE_TEXTURE_PATHS.SEA}
                x={-hexSize * 1.25}
                y={-hexSize * 1.25}
                width={hexSize * 2.5}
                height={hexSize * 2.5}
                preserveAspectRatio="xMidYMid slice"
                opacity={0.56}
              />
            </g>
            {!lowEndPcMode && (
              <>
                <g
                  className="sea-ocean-swell pointer-events-none"
                  style={{ animationDelay: `${seaWaveDelaySec.toFixed(2)}s` }}
                >
                  <g transform={`rotate(${(seaRotation + 120) % 360})`}>
                    <image
                      href={TILE_TEXTURE_PATHS.SEA}
                      x={-hexSize * 1.25}
                      y={-hexSize * 1.25}
                      width={hexSize * 2.5}
                      height={hexSize * 2.5}
                      preserveAspectRatio="xMidYMid slice"
                      opacity={0.28}
                    />
                  </g>
                </g>
                <g
                  className="sea-ripple-drift pointer-events-none"
                  style={{ animationDelay: `${seaRippleDelaySec.toFixed(2)}s` }}
                >
                  <path
                    d={seaRipple.primary}
                    fill="none"
                    stroke="rgba(186, 224, 248, 0.17)"
                    strokeWidth={1.15}
                    strokeLinecap="round"
                  />
                  <path
                    d={seaRipple.secondary}
                    fill="none"
                    stroke="rgba(147, 197, 253, 0.12)"
                    strokeWidth={1.0}
                    strokeLinecap="round"
                  />
                  <path
                    d={seaRipple.tertiary}
                    fill="none"
                    stroke="rgba(224, 242, 254, 0.14)"
                    strokeWidth={0.9}
                    strokeLinecap="round"
                  />
                </g>
              </>
            )}
            <polygon
              points={outerPoints}
              fill="none"
              stroke="rgba(6, 24, 40, 0.34)"
              strokeWidth={4}
              pointerEvents="none"
            />
          </g>
        )}

        {/* 4. CRISP OUTER STROKE & GLOW HIGHLIGHT OVERLAY */}
        <polygon
          points={outerPoints}
          fill="none"
          stroke={
            isProducing
              ? '#fbbf24'
              : isSwapSelected
                ? '#38bdf8'
                : isRedConflict
                  ? '#ef4444'
                  : isFog
                    ? '#475569'
                    : isSea
                      ? customTexturePath
                        ? 'rgba(125, 211, 252, 0.55)'
                        : 'rgba(148, 197, 232, 0.10)'
                      : '#5c3a18'
          }
          strokeWidth={isProducing || isSwapSelected ? 4.5 : isSea ? (customTexturePath ? 1.8 : 0.85) : 2.2}
          filter={isProducing && !lowEndPcMode ? 'url(#producing-glow)' : undefined}
        />

        {/* Inner Bevel Rim Line between Cardboard Border and Illustration */}
        {!isSea && !isFog && (
          <polygon
            points={innerPoints}
            fill="none"
            stroke="#785937"
            strokeWidth={1.4}
            pointerEvents="none"
          />
        )}

        {/* 4. PRODUCING RESOURCE RADIANT PULSE (Framer Motion) */}
        {isProducing && (
          <>
            {lowEndPcMode ? (
              <polygon
                points={innerPoints}
                fill="rgba(251, 191, 36, 0.35)"
                stroke="#fde047"
                strokeWidth={4}
                pointerEvents="none"
              />
            ) : (
              <>
                <motion.polygon
                  points={innerPoints}
                  fill="rgba(251, 191, 36, 0.32)"
                  stroke="#fde047"
                  strokeWidth={4.5}
                  initial={{ opacity: 0.25, scale: 0.94 }}
                  animate={{ opacity: [0.3, 0.75, 0.3], scale: [0.96, 1.03, 0.96] }}
                  transition={{ duration: 1.0, repeat: Infinity }}
                  pointerEvents="none"
                />
                <circle
                  cx={0}
                  cy={0}
                  r={hexSize * 0.74}
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth={3.5}
                  strokeDasharray="6 4"
                  className="animate-ping"
                  pointerEvents="none"
                />
              </>
            )}
          </>
        )}

        {/* 5. ROBBER PLACEMENT TARGET HIGHLIGHT */}
        {isRobberTarget && (
          <g className="pointer-events-none">
            <circle
              cx={0}
              cy={0}
              r={26}
              fill="rgba(220, 38, 38, 0.26)"
              stroke="#f87171"
              strokeWidth={2.2}
              strokeDasharray="5 3"
            />
          </g>
        )}

        {/* 6. 3D PARCHMENT NUMBER TOKEN WITH CAST SHADOW (Classic Design) */}
        {!isSea && !isFog && !hideNumberToken && hex.numberToken !== null && (
          <g
            transform="translate(0, 12)"
            className="pointer-events-none"
            filter={lowEndPcMode ? undefined : 'url(#token-drop-shadow)'}
          >
            {/* 3D Token Rim Thickness */}
            <circle cx={0} cy={2.2} r={17} fill="#4a2c11" />
            {/* Main Aged Parchment Disc */}
            <circle
              cx={0}
              cy={0}
              r={17}
              fill="url(#parchment-token-grad)"
              stroke={isRedConflict ? '#ef4444' : isRedNumber ? '#b91c1c' : '#78350f'}
              strokeWidth={isRedConflict ? 2.8 : isRedNumber ? 2.2 : 1.8}
            />
            {/* Inner Engraved Ring */}
            <circle
              cx={0}
              cy={0}
              r={14.2}
              fill="none"
              stroke={isRedNumber ? 'rgba(185, 28, 28, 0.35)' : 'rgba(120, 53, 15, 0.28)'}
              strokeWidth={0.8}
            />
            {/* Number Typography */}
            <text
              x={0}
              y={2}
              textAnchor="middle"
              dominantBaseline="alphabetic"
              fill={isRedNumber ? '#b91c1c' : '#1c1917'}
              fontWeight={isRedNumber ? '900' : '800'}
              fontSize={isRedNumber ? '15.5' : '13.5'}
              fontFamily="Cinzel, Georgia, serif"
            >
              {hex.numberToken}
            </text>
            {/* Probability Pips */}
            <g transform="translate(0, 9.5)">
              {Array.from({ length: pips }).map((_, idx) => {
                const totalWidth = (pips - 1) * 3.8;
                const cx = -totalWidth / 2 + idx * 3.8;
                return (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={0}
                    r={1.35}
                    fill={isRedNumber ? '#b91c1c' : '#44403c'}
                  />
                );
              })}
            </g>
          </g>
        )}

        {/* 7. CUBIC COORDINATES OVERLAY (q, r, s) */}
        {showCoords && (
          <g
            transform={`translate(0, ${isSea ? 4 : -32})`}
            className="pointer-events-none"
          >
            <rect
              x={-26}
              y={-8}
              width={52}
              height={14}
              rx={4}
              fill="rgba(12, 10, 9, 0.88)"
              stroke="rgba(212, 175, 55, 0.35)"
              strokeWidth={0.8}
            />
            <text
              x={0}
              y={2}
              textAnchor="middle"
              fill="#e7e5e4"
              fontSize="8.5"
              fontFamily="monospace"
            >
              {hex.q},{hex.r},{hex.s}
            </text>
          </g>
        )}
      </g>
    );
  }
);
