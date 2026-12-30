/**
 * Squelettes de chargement (étape 6) : blocs génériques `.skeleton`
 * (CSS existant, animation shimmer) affichés pendant les appels API,
 * à la place des anciens textes « Chargement… » / spinners.
 * Sous prefers-reduced-motion, l'animation est neutralisée (blocs statiques).
 */

export function posterSkeletons(count: number): string {
  return Array.from({ length: count }, () =>
    '<div class="skel-card" aria-hidden="true"><div class="skeleton skel-poster"></div><div class="skeleton skel-line"></div><div class="skeleton skel-line short"></div></div>',
  ).join("");
}

export function trackSkeletons(count: number): string {
  return Array.from({ length: count }, () =>
    '<div class="skeleton skel-track" aria-hidden="true"></div>',
  ).join("");
}

export function profileSkeletons(count: number): string {
  return Array.from({ length: count }, () =>
    '<div class="skel-profile" aria-hidden="true"><div class="skeleton skel-avatar"></div><div class="skeleton skel-line" style="width:110px;margin-top:0;"></div></div>',
  ).join("");
}

export function heroSkeleton(): string {
  return '<div class="skeleton skel-hero" aria-hidden="true"></div>';
}
