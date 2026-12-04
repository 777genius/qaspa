import { useEffect, useRef, useState } from "react";

interface AnimatedValueProps {
  value: string;
  className?: string;
  highlightColor?: string;
  duration?: number;
}

/**
 * A text component that animates when its value changes.
 * Shows a brief highlight animation with glow, bold weight, and color change.
 * Matches Flutter's AnimatedValueText implementation exactly.
 */
export function AnimatedValue({
  value,
  className = "",
  highlightColor = "#9333ea",
  duration = 1500,
}: AnimatedValueProps) {
  const [style, setStyle] = useState<React.CSSProperties>({});
  const previousValueRef = useRef<string>(value);
  const isFirstRenderRef = useRef(true);
  const animationRef = useRef<number | null>(null);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      previousValueRef.current = value;
      return;
    }

    if (value !== previousValueRef.current) {
      previousValueRef.current = value;

      // Cancel any running animation
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }

      const startTime = performance.now();

      const animate = (currentTime: number) => {
        const elapsed = currentTime - startTime;
        const t = Math.min(elapsed / duration, 1);
        // easeOut curve: 1 - (1 - t)^3
        const eased = 1 - Math.pow(1 - t, 3);
        // progress goes from 1 (start) to 0 (end)
        const progress = 1 - eased;

        if (progress > 0.01) {
          // Color interpolation (base color to highlight)
          const colorMix = progress * 0.7;

          // Font weight interpolation (400 to 900)
          const weight = Math.round(400 + progress * 500);

          // Glow effect
          const glowAlpha = progress * 0.6;
          const blur1 = 8 * progress;
          const blur2 = 16 * progress;

          setStyle({
            color: `color-mix(in srgb, ${highlightColor} ${colorMix * 100}%, currentColor)`,
            fontWeight: weight,
            textShadow: `0 0 ${blur1}px rgba(147, 51, 234, ${glowAlpha}), 0 0 ${blur2}px rgba(147, 51, 234, ${glowAlpha * 0.6})`,
          });

          animationRef.current = requestAnimationFrame(animate);
        } else {
          setStyle({});
          animationRef.current = null;
        }
      };

      animationRef.current = requestAnimationFrame(animate);
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [value, duration, highlightColor]);

  return (
    <span className={className} style={style}>
      {value}
    </span>
  );
}

/**
 * A compact version that only animates color (no weight change)
 */
export function AnimatedValueCompact({
  value,
  className = "",
  highlightColor = "#9333ea",
  duration = 800,
}: AnimatedValueProps) {
  const [style, setStyle] = useState<React.CSSProperties>({});
  const previousValueRef = useRef<string>(value);
  const isFirstRenderRef = useRef(true);
  const animationRef = useRef<number | null>(null);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      previousValueRef.current = value;
      return;
    }

    if (value !== previousValueRef.current) {
      previousValueRef.current = value;

      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }

      const startTime = performance.now();

      const animate = (currentTime: number) => {
        const elapsed = currentTime - startTime;
        const t = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        const progress = 1 - eased;

        if (progress > 0.01) {
          const colorMix = progress * 0.7;
          const glowAlpha = progress * 0.5;
          const blur1 = 6 * progress;
          const blur2 = 12 * progress;

          setStyle({
            color: `color-mix(in srgb, ${highlightColor} ${colorMix * 100}%, currentColor)`,
            textShadow: `0 0 ${blur1}px rgba(147, 51, 234, ${glowAlpha}), 0 0 ${blur2}px rgba(147, 51, 234, ${glowAlpha * 0.6})`,
          });

          animationRef.current = requestAnimationFrame(animate);
        } else {
          setStyle({});
          animationRef.current = null;
        }
      };

      animationRef.current = requestAnimationFrame(animate);
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [value, duration, highlightColor]);

  return (
    <span className={className} style={style}>
      {value}
    </span>
  );
}

export default AnimatedValue;
