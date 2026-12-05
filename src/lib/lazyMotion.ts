export interface WaapiOptions {
  duration?: number;
  delay?: number;
  ease?: string | number[];
  easing?: string | number[];
}

export type AnimateFn = (
  target: Element | Element[],
  keyframes: Record<string, string | number | Array<string | number>>,
  options?: WaapiOptions
) => { finished: Promise<void> };

export function prefersReducedMotion(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-motion') === 'reduced'
  );
}

function toCssEasing(ease?: string | number[]): string {
  if (Array.isArray(ease) && ease.length === 4) {
    return `cubic-bezier(${ease.join(',')})`;
  }
  return typeof ease === 'string' && ease ? ease : 'cubic-bezier(0.22,1,0.36,1)';
}

const waapiAnimate: AnimateFn = (target, keyframes, options) => {
  const els = Array.isArray(target) ? target : [target];
  const duration = Math.max(0, Math.round((options?.duration ?? 0.22) * 1000));
  const delay = Math.max(0, Math.round((options?.delay ?? 0) * 1000));
  const easing = toCssEasing(options?.ease ?? options?.easing);

  const anims: Animation[] = [];
  for (const el of els) {
    if (!el || typeof el.animate !== 'function') continue;
    try {
      const anim = el.animate(keyframes as PropertyIndexedKeyframes, {
        duration,
        delay,
        easing,
        fill: 'none'
      });
      anims.push(anim);
    } catch {}
  }

  const finished =
    anims.length > 0
      ? Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(() => {})
      : Promise.resolve();
  return { finished };
};

/**
 * Returns the lightweight native WAAPI animator when motion is enabled, or null under reduced-motion.
 */
export async function loadMotionMini(): Promise<AnimateFn | null> {
  if (typeof window === 'undefined' || prefersReducedMotion()) return null;
  return waapiAnimate;
}

export async function lazyAnimate(
  target: Element | Element[],
  keyframes: Record<string, string | number | Array<string | number>>,
  options?: WaapiOptions
): Promise<void> {
  const animate = await loadMotionMini();
  if (!animate) return;
  const ctrl = animate(target, keyframes, options);
  await ctrl.finished;
}
