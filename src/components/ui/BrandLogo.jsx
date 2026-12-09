// Animated MealTracker Brand Logo (emerald squircle + rising golden Taka coin + ceramic bowl + steam wisps)
import React, { useId, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const SIZE_CLASSES = {
  xs: 'w-7 h-7',
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
  xl: 'w-24 h-24',
};

const ORBIT_PADDING = {
  xs: '-inset-1 rounded-[10px]',
  sm: '-inset-1 rounded-xl',
  md: '-inset-1.5 rounded-2xl',
  lg: '-inset-2 rounded-[22px]',
  xl: '-inset-2.5 rounded-[30px]',
};

const BrandLogo = ({
  size = 'sm',
  variant = 'navbar',
  animated = true,
  className = '',
}) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const shouldReduceMotion = useReducedMotion();
  const isAnimated = animated && !shouldReduceMotion;
  const [hovered, setHovered] = useState(false);

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.sm;
  const orbitClass = ORBIT_PADDING[size] || ORBIT_PADDING.sm;

  const tileGradId = `mt-tile-${uid}`;
  const glassGradId = `mt-glass-${uid}`;
  const coinGradId = `mt-coin-${uid}`;
  const bowlGradId = `mt-bowl-${uid}`;
  const tileClipId = `mt-clip-${uid}`;
  const sheenGradId = `mt-sheen-${uid}`;

  const isHero = variant === 'hero';
  const isLoader = variant === 'loader';
  const isNavbar = variant === 'navbar';

  return (
    <motion.div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${sizeClass} ${className}`}
      initial={
        isHero && isAnimated
          ? { opacity: 0, scale: 0.86 }
          : false
      }
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, type: 'spring', stiffness: 240, damping: 20 }}
      whileHover={isAnimated && !isLoader ? { scale: 1.06, rotate: -2 } : undefined}
      whileTap={isAnimated && !isLoader ? { scale: 0.95 } : undefined}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
    >
      {/* Orbital Spinner Ring for Loader Variant */}
      {isLoader && (
        <motion.span
          aria-hidden="true"
          className={`pointer-events-none absolute ${orbitClass} border-2 border-primary/20 border-t-primary border-r-emerald-400/70`}
          animate={isAnimated ? { rotate: 360 } : undefined}
          transition={
            isAnimated
              ? { duration: 1.25, repeat: Infinity, ease: 'linear' }
              : undefined
          }
        />
      )}

      <motion.svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-sm"
        role="img"
        aria-label="MealTracker logo"
        animate={
          isLoader && isAnimated
            ? { scale: [1, 1.04, 1] }
            : undefined
        }
        transition={
          isLoader && isAnimated
            ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
            : undefined
        }
      >
        <defs>
          <linearGradient id={tileGradId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="55%" stopColor="#059669" />
            <stop offset="100%" stopColor="#0f766e" />
          </linearGradient>

          <radialGradient id={glassGradId} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(18 14) rotate(45) scale(44)">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={coinGradId} x1="24" y1="13" x2="40" y2="33" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="55%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>

          <linearGradient id={bowlGradId} x1="32" y1="33" x2="32" y2="51" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#e6f4f1" />
          </linearGradient>

          <linearGradient id={sheenGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          <clipPath id={tileClipId}>
            <rect x="2" y="2" width="60" height="60" rx="15" />
          </clipPath>
        </defs>

        {/* Tile Background + Clipped Specular & Sheen */}
        <g clipPath={`url(#${tileClipId})`}>
          <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${tileGradId})`} />
          <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${glassGradId})`} />

          {/* Diagonal glass sheen sweep */}
          {isAnimated && (isHero || isNavbar) && (
            <motion.polygon
              points="-24,0 -6,0 -28,64 -46,64"
              fill={`url(#${sheenGradId})`}
              initial={{ x: -20, opacity: 0 }}
              animate={
                isHero
                  ? { x: [0, 120], opacity: [0, 1, 1, 0] }
                  : hovered
                  ? { x: [0, 120], opacity: [0, 1, 1, 0] }
                  : { x: -20, opacity: 0 }
              }
              transition={
                isHero
                  ? { duration: 1.3, repeat: Infinity, repeatDelay: 5.5, ease: 'easeInOut' }
                  : { duration: 0.75, ease: 'easeOut' }
              }
            />
          )}
        </g>

        {/* Crisp inner rim border */}
        <rect
          x="2.75"
          y="2.75"
          width="58.5"
          height="58.5"
          rx="14.25"
          stroke="#ffffff"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />

        {/* Dual Warm Steam Wisps */}
        <motion.path
          d="M19 27.5C17.2 25 20.5 22.5 18.6 19.5C17.6 17.9 18.2 16.5 19.2 15.8"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeLinecap="round"
          initial={isAnimated ? { y: 1.5, opacity: 0.4 } : false}
          animate={
            isAnimated
              ? { y: [1.5, -2.5, 1.5], opacity: [0.35, 0.9, 0.35] }
              : { y: 0, opacity: 0.85 }
          }
          transition={
            isAnimated
              ? { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
        />
        <motion.path
          d="M45 27.5C46.8 25 43.5 22.5 45.4 19.5C46.4 17.9 45.8 16.5 44.8 15.8"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeLinecap="round"
          initial={isAnimated ? { y: 1.5, opacity: 0.4 } : false}
          animate={
            isAnimated
              ? { y: [1.5, -2.5, 1.5], opacity: [0.35, 0.9, 0.35] }
              : { y: 0, opacity: 0.85 }
          }
          transition={
            isAnimated
              ? { duration: 2.6, delay: 0.9, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
        />

        {/* Rising Golden Taka Coin (behind bowl rim) */}
        <motion.g
          initial={isHero && isAnimated ? { y: 8, opacity: 0 } : false}
          animate={
            isAnimated
              ? hovered && !isLoader
                ? { y: -2.2, opacity: 1 }
                : { y: [0, -1.5, 0], opacity: 1 }
              : { y: 0, opacity: 1 }
          }
          transition={
            hovered && !isLoader && isAnimated
              ? { type: 'spring', stiffness: 320, damping: 16 }
              : isHero && isAnimated
              ? {
                  y: {
                    duration: 3.2,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: 0.35,
                  },
                  opacity: { duration: 0.35, delay: 0.1 },
                }
              : isAnimated
              ? {
                  y: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' },
                }
              : undefined
          }
        >
          {/* Coin shadow halo */}
          <circle cx="32" cy="23.5" r="10.2" fill="#064e3b" fillOpacity="0.18" />
          {/* Amber-gold coin body */}
          <circle cx="32" cy="23" r="10" fill={`url(#${coinGradId})`} />
          {/* Inner embossed coin ring */}
          <circle
            cx="32"
            cy="23"
            r="8.1"
            stroke="#ffffff"
            strokeOpacity="0.45"
            strokeWidth="0.9"
          />
          {/* Pure-vector Bengali Taka symbol (৳) in deep emerald (#064e3b) */}
          <path
            d="M30.1 17.6C29.4 17.2 28.5 17.6 28.5 18.4C28.5 19.0 29.0 19.3 29.7 19.4V25.5C29.7 27.6 31.1 28.9 33.1 28.9C34.9 28.9 36.2 27.5 36.2 25.6C36.2 24.0 35.1 23.0 33.8 23.0C32.9 23.0 32.3 23.6 32.3 24.3C32.3 24.9 32.7 25.3 33.3 25.3C33.8 25.3 34.1 25.0 34.3 24.7C34.5 25.0 34.6 25.4 34.5 25.9C34.3 26.8 33.7 27.3 33.0 27.3C31.9 27.3 31.3 26.5 31.3 25.3V19.1C31.3 18.3 30.8 17.8 30.1 17.6ZM27.3 21.6H35.7"
            stroke="#064e3b"
            strokeWidth="1.95"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </motion.g>

        {/* Sculpted White Ceramic Meal Bowl (Foreground) */}
        <motion.g
          initial={isHero && isAnimated ? { y: 4, opacity: 0.7 } : false}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.4, type: 'spring', stiffness: 260, damping: 20 }}
        >
          {/* Bowl body shadow */}
          <path
            d="M14.5 35.5H49.5C49.5 44.5 42.3 50.6 32 50.6C21.7 50.6 14.5 44.5 14.5 35.5Z"
            fill="#064e3b"
            fillOpacity="0.16"
            transform="translate(0 1.2)"
          />
          {/* Ceramic bowl body */}
          <path
            d="M14.5 35H49.5C49.5 44.1 42.3 50.2 32 50.2C21.7 50.2 14.5 44.1 14.5 35Z"
            fill={`url(#${bowlGradId})`}
          />
          {/* Subtle inner curvature accent */}
          <path
            d="M18.5 38.2C19.8 43.5 24.8 46.8 32 46.8"
            stroke="#0f766e"
            strokeOpacity="0.16"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Bowl rim bar */}
          <rect x="12" y="32" width="40" height="3.8" rx="1.9" fill="#ffffff" />
          {/* Bowl base foot */}
          <rect x="24" y="51" width="16" height="2.6" rx="1.3" fill="#ffffff" fillOpacity="0.92" />
        </motion.g>
      </motion.svg>
    </motion.div>
  );
};

export default BrandLogo;

