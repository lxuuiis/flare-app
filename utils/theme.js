/**
 * flare — Design System v2
 * Key color: Electric Violet #6D28D9 → #8B5CF6
 * Targeting Gen Z / young adults (16–28)
 */

export const COLORS = {
  // ─── Backgrounds ──────────────────────────────
  bg:          '#06060B',        // near-black, slight violet undertone
  surface:     '#0D0D1A',        // elevated surface
  card:        '#12121F',        // card background
  card2:       '#17172B',        // slightly lighter card

  // ─── Primary — Electric Violet ─────────────────
  primary:     '#6D28D9',        // deep violet
  primaryMid:  '#7C3AED',        // main violet
  primaryLight:'#8B5CF6',        // bright violet
  primaryDim:  'rgba(109,40,217,0.15)',
  primaryGlow: 'rgba(109,40,217,0.40)',
  primaryPop:  'rgba(139,92,246,0.25)',

  // ─── Accent — Hot Magenta (CTAs, trending) ─────
  accent:      '#EC4899',        // hot pink / magenta
  accentDim:   'rgba(236,72,153,0.15)',
  accentGlow:  'rgba(236,72,153,0.35)',

  // ─── Semantic ──────────────────────────────────
  success:     '#10B981',
  warning:     '#F59E0B',
  danger:      '#EF4444',
  info:        '#3B82F6',

  // ─── Text ─────────────────────────────────────
  text:        '#FFFFFF',
  text2:       '#A1A1B5',        // secondary text
  textMuted:   '#4B4B6A',        // muted/placeholder
  textInverse: '#06060B',

  // ─── Borders ──────────────────────────────────
  border:      'rgba(255,255,255,0.07)',
  border2:     'rgba(255,255,255,0.12)',
  borderAccent:'rgba(109,40,217,0.35)',
};

export const GRADIENTS = {
  // Main brand gradient
  brand:        ['#6D28D9', '#EC4899'],
  brandSoft:    ['#7C3AED', '#A78BFA'],

  // Button gradients
  cta:          ['#7C3AED', '#EC4899'],
  ctaReverse:   ['#EC4899', '#7C3AED'],

  // Card overlays
  cardOverlay:  ['transparent', 'rgba(6,6,11,0.95)'],
  cardOverlay2: ['rgba(6,6,11,0)', 'rgba(13,13,26,0.98)'],

  // Header overlay
  header:       ['rgba(6,6,11,0.85)', 'transparent'],

  // Spot panel
  panel:        ['rgba(13,13,26,0.97)', 'rgba(18,18,31,0.97)'],
};

export const RADIUS = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  xxl: 32,
  pill: 999,
};

export const SHADOW = {
  primary: {
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 16,
    elevation: 10,
  },
  accent: {
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  soft: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  cta: {
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 12,
  },
};

// Map style — ultra dark with violet accent
export const DARK_MAP_STYLE = [
  { elementType: 'geometry',            stylers: [{ color: '#080810' }] },
  { elementType: 'labels.icon',         stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill',    stylers: [{ color: '#4B4B6A' }] },
  { elementType: 'labels.text.stroke',  stylers: [{ color: '#06060B' }] },
  { featureType: 'road',          elementType: 'geometry',        stylers: [{ color: '#141425' }] },
  { featureType: 'road.arterial', elementType: 'geometry',        stylers: [{ color: '#1A1A30' }] },
  { featureType: 'road.highway',  elementType: 'geometry',        stylers: [{ color: '#1F1F3A' }] },
  { featureType: 'water',         elementType: 'geometry',        stylers: [{ color: '#03030A' }] },
  { featureType: 'poi',                                           stylers: [{ visibility: 'off' }] },
  { featureType: 'transit',                                       stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative',elementType: 'geometry',        stylers: [{ color: '#1A1A30' }] },
  { featureType: 'administrative', elementType: 'labels.text.fill', stylers: [{ color: '#6D28D9' }] },
];
