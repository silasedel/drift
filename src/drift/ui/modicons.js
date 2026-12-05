// [modshop] The MOD SHOP's icons: an original line set (24 x 24, 1.7 px strokes in currentColor, round joins), one per
// system, with variants drawn so the difference reads at a glance (three turbo sizes, four wing silhouettes, three tires).
// MI(name, color?) returns the SVG markup; color fills the swatch-style icons (wheel finish, tips, underglow).
const S = (body, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;
// a turbo snail: the volute (a spiral housing) of radius R, the compressor wheel inside, the outlet to the right
const snail = (R) => {
  const cx = 10.5, cy = 13.5, r2 = R * 0.42;
  return `<path d="M${cx} ${cy - R}A${R} ${R} 0 1 0 ${cx + R} ${cy}"/><path d="M${cx} ${cy - R}H${Math.min(22, cx + R + 4.5)}V${cy - R + Math.max(2.4, R * 0.55)}H${cx + R}"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${r2.toFixed(2)}"/><path d="M${cx} ${(cy - r2).toFixed(2)}v${(-R * 0.25).toFixed(2)}M${(cx + r2).toFixed(2)} ${cy}h${(R * 0.25).toFixed(2)}M${cx} ${(cy + r2).toFixed(2)}v${(R * 0.25).toFixed(2)}M${(cx - r2).toFixed(2)} ${cy}h${(-R * 0.25).toFixed(2)}"/>`;
};
// a gear of n teeth (outer R, root r)
const gear = (cx, cy, R, r, n) => { let d = ''; for (let i = 0; i < n * 2; i++) { const a0 = (i / (n * 2)) * Math.PI * 2, a1 = ((i + 1) / (n * 2)) * Math.PI * 2, rr = i % 2 ? r : R; d += `${i ? 'L' : 'M'}${(cx + Math.cos(a0) * rr).toFixed(2)} ${(cy + Math.sin(a0) * rr).toFixed(2)}L${(cx + Math.cos(a1) * rr).toFixed(2)} ${(cy + Math.sin(a1) * rr).toFixed(2)}`; } return `<path d="${d}Z"/>`; };
const spokes = (n, r0, r1) => { let d = ''; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2; d += `M${(12 + Math.cos(a) * r0).toFixed(2)} ${(12 + Math.sin(a) * r0).toFixed(2)}L${(12 + Math.cos(a) * r1).toFixed(2)} ${(12 + Math.sin(a) * r1).toFixed(2)}`; } return `<path d="${d}"/>`; };
// the rear of a car seen from the side: roof, rear window, trunk deck, tail; wings sit on the deck (x 13..21, y 13)
const REAR = '<path d="M2 11.5 6 6.5h4.5l3 5H21l1 2.5v3H2z" opacity=".55"/><circle cx="17" cy="17.5" r="1.8" opacity=".55"/>';
const ICONS = {
  engine: () => S('<rect x="6.5" y="3" width="11" height="8" rx="1.6"/><path d="M6.5 6.5h11M12 11v5"/><circle cx="12" cy="18.5" r="2.6"/><path d="M9.5 18.5h-5M14.5 18.5h5"/>'),
  chip: () => S('<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx=".6"/><path d="M9 3v3M12 3v3M15 3v3M9 18v3M12 18v3M15 18v3M3 9h3M3 12h3M3 15h3M18 9h3M18 12h3M18 15h3"/>'),
  swap: () => S('<path d="M4 9h3l1.5-2h6L16 9h3v8h-3l-1.5 2h-6L7 17H4z"/><path d="M9 4.5h6M12 4.5V7M1.8 11v4M22.2 11v4M19 13h3.2M1.8 13H4"/>'),
  turbo1: () => S(snail(4.2)),
  turbo2: () => S(snail(5.6)),
  turbo3: () => S(snail(7.2)),
  blower: () => S('<rect x="3" y="9" width="13" height="9" rx="2"/><path d="M5.5 12h8M5.5 15h8"/><circle cx="19.5" cy="13.5" r="2.5"/><path d="M16 11.5l3.5-.5M16 15.5l3.5.5"/><path d="M6.5 9V6.5h6V9"/>'),
  diff: () => S(gear(9.5, 12, 6.5, 5, 10) + '<circle cx="9.5" cy="12" r="2"/><path d="M16 12h6M19 9.5v5"/>'),
  spring: () => S('<path d="M12 2.5v3M12 19v2.5"/><rect x="8" y="5.5" width="8" height="1.6" rx=".5"/><rect x="8" y="17.4" width="8" height="1.6" rx=".5"/><path d="M8.5 8.5 15.5 10 8.5 11.5 15.5 13 8.5 14.5 15.5 16"/>'),
  brake: () => S('<circle cx="11" cy="13" r="7.5"/><circle cx="11" cy="13" r="2.2"/><path d="M11 7.5v1M16.5 13h-1M11 18.5v-1M5.5 13h1"/><path d="M14.5 4.2a9.6 9.6 0 0 1 6 5.6" stroke-width="3.6"/>'),
  tire: () => S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>'),
  tireDrift: () => S('<circle cx="13" cy="12" r="8"/><circle cx="13" cy="12" r="4"/><path d="M2 8.5h3M1 12h3M2 15.5h3" opacity=".8"/><path d="M13 4v2M13 18v2M5 12h2M19 12h2"/>'),
  tireSlick: () => S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M6.5 6.5a7.8 7.8 0 0 1 4-2.2" opacity=".7"/>'),
  weight: () => S('<path d="M6.5 9h11l2.2 11H4.3z"/><circle cx="12" cy="6" r="2.6"/><path d="M9.5 13.5l2.5 2.5 2.5-2.5M12 16v-5"/>'),
  wingStreet: () => S(REAR + '<path d="M14.5 11.5V9.8M19.5 11.5V9.8"/><path d="M13 9.6c2.8-.6 5.5-.6 8.3 0" stroke-width="2.3"/>'),
  wingGT: () => S(REAR + '<path d="M14.8 11.5V6M19.2 11.5V6"/><path d="M12.5 5.8c3.2-.9 6.4-.9 9.7 0" stroke-width="2.3"/><path d="M12.5 4.5v3M22.2 4.5v3"/>'),
  wingSwan: () => S(REAR + '<path d="M14.8 11.5V5.2a1.3 1.3 0 0 1 2.6 0v1.2M18.4 11.5V5.2a1.3 1.3 0 0 1 2.6 0v1.2"/><path d="M12.5 7.2c3.2-.9 6.4-.9 9.7 0" stroke-width="2.3"/>'),
  wingRoof: () => S(REAR + '<path d="M9 6.2l3.8 1.2" stroke-width="2.3"/>'),
  lip: () => S('<path d="M22 7.5h-9.5L6 10.5H2.5v5.5H22" opacity=".55"/><path d="M2 18.5h11.5" stroke-width="2.4"/><path d="M13.5 18.5l2-2.3"/>'),
  skirts: () => S('<path d="M2 14V10l4-3.5h8l4 3.5h3.5v4" opacity=".55"/><circle cx="6" cy="15" r="2.3" opacity=".55"/><circle cx="17.5" cy="15" r="2.3" opacity=".55"/><path d="M8.8 17.5h6" stroke-width="2.4"/>'),
  diffuser: () => S('<path d="M2.5 7h19v6h-19z" opacity=".55"/><path d="M3.5 15h17" stroke-width="2"/><path d="M6.5 15l-1.4 4.5M10 15v4.5M14 15v4.5M17.5 15l1.4 4.5"/>'),
  hood: () => S('<path d="M5 20 7.5 4h9L19 20z"/><path d="M9 8.5h6M8.6 11h6.8M8.2 13.5h7.6M7.8 16h8.4"/>'),
  wheel: (c) => S(`<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="7" ${c ? `fill="${c}" fill-opacity=".85"` : ''}/><circle cx="12" cy="12" r="1.8"/>` + spokes(10, 2.4, 6.6)),
  wheel5: (c) => S(`<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="7" ${c ? `fill="${c}" fill-opacity=".85"` : ''}/><circle cx="12" cy="12" r="2"/>` + spokes(5, 2.5, 6.8).replace('<path', '<path stroke-width="2.6"')),
  tips: (c) => S(`<path d="M2 10.5h10M2 16h10" opacity=".6"/><ellipse cx="15.5" cy="10.5" rx="2.2" ry="3" ${c ? `fill="${c}"` : ''}/><ellipse cx="15.5" cy="16" rx="2.2" ry="3" ${c ? `fill="${c}"` : ''}/><path d="M18.5 8.8c1.5.5 2.5 1.2 3 1.7M18.5 14.3c1.5.5 2.5 1.2 3 1.7" opacity=".6"/>`),
  hooks: () => S('<path d="M3 9h7v6H3z" opacity=".55"/><path d="M10 12h4.5a3.5 3.5 0 1 1 0 4H13" stroke-width="2.2"/>'),
  flaps: () => S('<path d="M3 13a6 6 0 0 1 12 0" opacity=".55"/><circle cx="9" cy="14.5" r="4" opacity=".55"/><path d="M16.5 11v9h3.5v-9z"/>'),
  tails: () => S('<rect x="2.5" y="8" width="19" height="8" rx="2"/><circle cx="7" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="17" cy="12" r="2"/>'),
  tint: () => S('<path d="M4 17V9l4-4.5h11V17z"/><path d="M7 15l6-7M11 15.5l6-7M15 16l3.5-4" opacity=".7"/>'),
  glow: (c) => S(`<path d="M2.5 13V10l3.5-3.5h11L21 10h.5v3z"/><circle cx="6.5" cy="13.5" r="1.8"/><circle cx="17.5" cy="13.5" r="1.8"/><path d="M4 18h16M6 20.5h12" stroke="${c || 'currentColor'}" stroke-width="2"/>`),
  paint: () => S('<path d="M12 3c3.5 4.5 6 7.8 6 10.8a6 6 0 0 1-12 0C6 10.8 8.5 7.5 12 3z"/><path d="M9.2 14.5a3 3 0 0 0 2 2.6" opacity=".7"/>'),
  tune: () => S('<path d="M5 3v18M12 3v18M19 3v18"/><rect x="3" y="13" width="4" height="3" rx="1" fill="currentColor"/><rect x="10" y="6" width="4" height="3" rx="1" fill="currentColor"/><rect x="17" y="15" width="4" height="3" rx="1" fill="currentColor"/>'),
  wrench: () => S('<path d="M14.7 6.3a4 4 0 0 0 5 5L21 13l-3 3-1.6-1.6-6.8 6.8a2.1 2.1 0 0 1-3-3l6.8-6.8L11.8 9.8l3-3z"/>'),
  lock: () => S('<rect x="5" y="11" width="14" height="10" rx="1.6"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 'stroke-width="2.2"'),
  check: () => S('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="2.8"'),
  stock: () => S('<circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/>'),
  speaker: () => S('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'),
  play: () => '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
};
export function MI(name, color) { const f = ICONS[name] || ICONS.wrench; return f(color); }
export const ICON_NAMES = Object.keys(ICONS);
