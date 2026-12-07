/**
 * Duet Personas — Original Claude Palette Persona Engine & Flat Living SVG Avatars
 *
 * Uses Claude Duet's exact 10 flat channel colors (zero gradients), 13 playful
 * Grokbot-style geometric bot shapes + minimal living dots, and automatically honors
 * each channel's existing native Claude color when present.
 */
(function initDuetPersonas(globalScope) {
  'use strict';

  // Exact 10 flat colors from Claude Duet's native "Change channel icon" palette
  const PALETTES = [
    { id: 'berry',      name: 'Berry',       hex: '#C46686', rgb: '196, 102, 134', ink: '#1C1B19' },
    { id: 'blush',      name: 'Blush',       hex: '#EBCCCB', rgb: '235, 204, 203', ink: '#1C1B19' },
    { id: 'peach',      name: 'Peach',       hex: '#EDC8BA', rgb: '237, 200, 186', ink: '#1C1B19' },
    { id: 'clay',       name: 'Claude Clay', hex: '#D87756', rgb: '216, 119, 86',  ink: '#1C1B19' },
    { id: 'amber',      name: 'Amber',       hex: '#F0AD55', rgb: '240, 173, 85',  ink: '#1C1B19' },
    { id: 'sage',       name: 'Sage',        hex: '#CED7C0', rgb: '206, 215, 192', ink: '#1C1B19' },
    { id: 'eucalyptus', name: 'Eucalyptus',  hex: '#629A87', rgb: '98, 154, 135',  ink: '#1C1B19' },
    { id: 'mist',       name: 'Mist',        hex: '#C5D3E0', rgb: '197, 211, 224', ink: '#1C1B19' },
    { id: 'sky',        name: 'Sky',         hex: '#6A9ACC', rgb: '106, 154, 204', ink: '#1C1B19' },
    { id: 'lavender',   name: 'Lavender',    hex: '#CBCBDB', rgb: '203, 203, 219', ink: '#1C1B19' }
  ];

  const PALETTE_MAP = Object.fromEntries(PALETTES.map((p) => [p.id, p]));

  // 13 playful bot shapes matching the visual mini-preview picker
  const GROKBOT_SHAPES = [
    'circle', 'cloud', 'square', 'star4', 'clover',
    'heart', 'flower', 'drop', 'pill', 'triangle',
    'house', 'star6', 'hexagon'
  ];

  // Legacy shape alias map for any previously saved overrides
  const LEGACY_SHAPE_MAP = {
    squircle: 'square',
    pebble: 'circle',
    capsule: 'pill',
    spark: 'star4',
    blob: 'clover'
  };

  const GROKBOT_EXPRESSIONS = ['calm', 'curious', 'focused', 'cheerful'];
  const DOT_VARIANTS = ['aura', 'ring', 'solid'];

  // 15 visual mini-preview options (3 rows × 5 columns): 13 bot shapes + 2 living dot variants
  const VISUAL_AVATAR_PRESETS = [
    { style: 'grokbot', shape: 'circle',   label: 'Circle',   tilt: -8 },
    { style: 'grokbot', shape: 'cloud',    label: 'Cloud',    tilt: -6 },
    { style: 'grokbot', shape: 'square',   label: 'Square',   tilt: -10 },
    { style: 'grokbot', shape: 'star4',    label: 'Spark',    tilt: -8 },
    { style: 'grokbot', shape: 'clover',   label: 'Clover',   tilt: -8 },
    { style: 'grokbot', shape: 'heart',    label: 'Heart',    tilt: -8 },
    { style: 'grokbot', shape: 'flower',   label: 'Flower',   tilt: -8 },
    { style: 'grokbot', shape: 'drop',     label: 'Drop',     tilt: -10 },
    { style: 'grokbot', shape: 'pill',     label: 'Pill',     tilt: -12 },
    { style: 'grokbot', shape: 'triangle', label: 'Triangle', tilt: -8 },
    { style: 'grokbot', shape: 'house',    label: 'House',    tilt: -10 },
    { style: 'grokbot', shape: 'star6',    label: 'Burst',    tilt: -8 },
    { style: 'grokbot', shape: 'hexagon',  label: 'Hexagon',  tilt: -8 },
    { style: 'dot',     variant: 'aura',   label: 'Orb',      tilt: 0 },
    { style: 'dot',     variant: 'ring',   label: 'Ring',     tilt: 0 }
  ];

  const KEYWORD_PRESETS = [
    {
      test: /\b(everything|general|main|home|orchestrator|primary)\b/i,
      name: 'Orchestrator',
      role: 'Primary Orchestrator',
      style: 'dot',
      variant: 'aura',
      shape: 'hexagon',
      expression: 'calm',
      color: 'clay'
    },
    {
      test: /(^|[-_\s])(companion|assistant|copilot|daily)/i,
      name: 'Koda',
      role: 'Working Companion',
      style: 'grokbot',
      variant: 'aura',
      shape: 'circle',
      expression: 'calm',
      color: 'eucalyptus'
    },
    {
      test: /(^|[-_\s])(video|film|reel|clip|cinema|youtube)/i,
      name: 'Reel',
      role: 'Video & Motion',
      style: 'grokbot',
      variant: 'solid',
      shape: 'star4',
      expression: 'calm',
      color: 'peach'
    },
    {
      test: /(^|[-_\s])(website|web|site|seo|landing|domain|cms)/i,
      name: 'Webby',
      role: 'Web & Growth',
      style: 'grokbot',
      variant: 'aura',
      shape: 'square',
      expression: 'calm',
      color: 'lavender'
    },
    {
      test: /(^|[-_\s])(software|code|dev|eng|engineering|tech|build|rust|app|ios|android)/i,
      name: 'Forge',
      role: 'Software & Build',
      style: 'grokbot',
      variant: 'ring',
      shape: 'hexagon',
      expression: 'calm',
      color: 'sky'
    },
    {
      test: /(^|[-_\s])(lead|sales|prospect|outreach|cold\s?email|crm|pipeline)/i,
      name: 'Scout',
      role: 'Leads & Outreach',
      style: 'grokbot',
      variant: 'solid',
      shape: 'triangle',
      expression: 'calm',
      color: 'amber'
    },
    {
      test: /(^|[-_\s])(social|twitter|x[-_\s]?account|content|market|growth|brand|post|menager|manager)/i,
      name: 'Pulse',
      role: 'Social & Brand',
      style: 'grokbot',
      variant: 'aura',
      shape: 'cloud',
      expression: 'calm',
      color: 'berry'
    },
    {
      test: /(^|[-_\s])(ai|news|research|brief|digest|reading|trends)/i,
      name: 'Nova',
      role: 'Research & Intel',
      style: 'grokbot',
      variant: 'ring',
      shape: 'star6',
      expression: 'calm',
      color: 'mist'
    },
    {
      test: /(^|[-_\s])(finance|money|budget|tax|invest|accounting|billing|crypto)/i,
      name: 'Ledger',
      role: 'Finance & Numbers',
      style: 'grokbot',
      variant: 'aura',
      shape: 'house',
      expression: 'calm',
      color: 'eucalyptus'
    },
    {
      test: /(^|[-_\s])(ebay|shop|store|commerce|listing|marketplace|order)/i,
      name: 'Bazaar',
      role: 'Commerce & Listings',
      style: 'grokbot',
      variant: 'aura',
      shape: 'pill',
      expression: 'calm',
      color: 'amber'
    },
    {
      test: /(^|[-_\s])(meal|food|diet|nutrition|health|life|personal|home|travel|fitness)/i,
      name: 'Haven',
      role: 'Life & Wellness',
      style: 'grokbot',
      variant: 'aura',
      shape: 'heart',
      expression: 'calm',
      color: 'sage'
    },
    {
      test: /(^|[-_\s])(inbox|mail|email|gmail|slack|comms|messages|reply)/i,
      name: 'Relay',
      role: 'Inbox & Comms',
      style: 'grokbot',
      variant: 'aura',
      shape: 'drop',
      expression: 'calm',
      color: 'blush'
    },
    {
      test: /(^|[-_\s])(design|creative|write|writing|draft|story|art)/i,
      name: 'Muse',
      role: 'Creative & Writing',
      style: 'grokbot',
      variant: 'solid',
      shape: 'flower',
      expression: 'calm',
      color: 'peach'
    },
    {
      test: /(^|[-_\s])(calendar|schedule|ops|admin|legal|docs|meeting|test)/i,
      name: 'Atlas',
      role: 'Ops & Sandbox',
      style: 'grokbot',
      variant: 'ring',
      shape: 'clover',
      expression: 'calm',
      color: 'mist'
    }
  ];

  const FALLBACK_NAMES = [
    'Lumi', 'Vega', 'Sora', 'Milo', 'Tali', 'Onyx', 'Cleo',
    'Zuri', 'Nori', 'Lyra', 'Bram', 'Kira', 'Puck', 'Echo', 'Sol', 'Nyx'
  ];

  function hashString(input) {
    const str = String(input || '');
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripPrivateIconChars(str) {
    return String(str || '').replace(/[\uE000-\uF8FF]/g, '').trim();
  }

  function cleanChannelLabel(raw) {
    const cleaned = stripPrivateIconChars(raw)
      .replace(/^[#@]+/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return '';
    return cleaned.replace(/\b\w/g, (m) => m.toUpperCase());
  }

  function normalizeShape(shape) {
    if (!shape) return 'hexagon';
    if (GROKBOT_SHAPES.includes(shape)) return shape;
    if (LEGACY_SHAPE_MAP[shape]) return LEGACY_SHAPE_MAP[shape];
    return 'hexagon';
  }

  function parseRgb(colorStr) {
    if (!colorStr || typeof colorStr !== 'string') return null;
    const s = colorStr.trim();
    const hexMatch = s.match(/^#([0-9a-f]{6})$/i);
    if (hexMatch) {
      const n = parseInt(hexMatch[1], 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const rgbMatch = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (rgbMatch) {
      return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
    }
    return null;
  }

  function matchClosestPalette(colorStr) {
    const rgb = parseRgb(colorStr);
    if (!rgb) return null;
    const [r, g, b] = rgb;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max < 45 || (min > 235 && max - min < 12)) return null;

    let bestId = null;
    let bestDist = Infinity;
    for (const p of PALETTES) {
      const prgb = parseRgb(p.hex);
      const dr = r - prgb[0];
      const dg = g - prgb[1];
      const db = b - prgb[2];
      const dist = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (dist < bestDist) {
        bestDist = dist;
        bestId = p.id;
      }
    }
    return bestId;
  }

  function getPalette(colorId) {
    return PALETTE_MAP[colorId] || PALETTE_MAP.clay || PALETTES[0];
  }

  function inferDefaultPersona(channel) {
    const id = (channel && channel.id) || 'everything';
    const rawName = stripPrivateIconChars((channel && channel.rawName) || '');
    const isPrimary = Boolean(channel && channel.isPrimary) || id === 'everything';
    const prettyRaw = cleanChannelLabel(rawName);
    const h = hashString(`${id}:${rawName}`);
    const nativePaletteId = channel && channel.nativeColor ? matchClosestPalette(channel.nativeColor) : null;

    if (isPrimary) {
      return {
        id,
        name: 'Orchestrator',
        role: 'Primary Orchestrator',
        style: 'dot',
        variant: 'aura',
        shape: 'hexagon',
        expression: 'calm',
        color: 'clay',
        emblem: '✦',
        imageUrl: '',
        pinned: true,
        isCustom: false
      };
    }

    for (const preset of KEYWORD_PRESETS) {
      if (rawName && preset.test.test(rawName)) {
        const shape = GROKBOT_SHAPES[(h >> 3) % GROKBOT_SHAPES.length];
        const sameAsRole = prettyRaw && prettyRaw.toLowerCase() === preset.role.toLowerCase();
        const usePresetName = !prettyRaw || prettyRaw.length > 20 || sameAsRole;
        return {
          id,
          name: usePresetName ? preset.name : prettyRaw,
          role: usePresetName ? (prettyRaw || preset.role) : preset.role,
          style: preset.style,
          variant: preset.variant,
          shape: normalizeShape(preset.shape || shape),
          expression: 'calm',
          color: nativePaletteId || preset.color,
          emblem: (prettyRaw || preset.name).slice(0, 1).toUpperCase(),
          imageUrl: '',
          pinned: false,
          isCustom: false
        };
      }
    }

    const fallbackPalette = PALETTES[h % PALETTES.length];
    const shape = GROKBOT_SHAPES[(h >> 6) % GROKBOT_SHAPES.length];
    const variant = DOT_VARIANTS[(h >> 11) % DOT_VARIANTS.length];
    const generatedName = FALLBACK_NAMES[(h >> 2) % FALLBACK_NAMES.length];

    return {
      id,
      name: prettyRaw && prettyRaw.length <= 20 ? prettyRaw : generatedName,
      role: prettyRaw && prettyRaw.length > 20 ? prettyRaw : 'Agent',
      style: 'grokbot',
      variant,
      shape,
      expression: 'calm',
      color: nativePaletteId || fallbackPalette.id,
      emblem: (prettyRaw || generatedName).slice(0, 1).toUpperCase(),
      imageUrl: '',
      pinned: false,
      isCustom: false
    };
  }

  function mergePersona(channel, savedOverride) {
    const base = inferDefaultPersona(channel);
    if (!savedOverride) return base;
    return {
      ...base,
      ...savedOverride,
      id: base.id,
      shape: normalizeShape(savedOverride.shape || base.shape),
      color: PALETTE_MAP[savedOverride.color] ? savedOverride.color : base.color,
      variant: DOT_VARIANTS.includes(savedOverride.variant) ? savedOverride.variant : base.variant,
      isCustom: true
    };
  }

  /**
   * Renders crisp flat SVG geometry for each of the 13 playful bot shapes in a 48×48 viewBox.
   */
  function renderBotShapeSvg(rawShape, fill) {
    const shape = normalizeShape(rawShape);
    switch (shape) {
      case 'circle':
        return `<circle cx="24" cy="24" r="18.2" fill="${fill}"/>`;

      case 'cloud':
        return `
          <g fill="${fill}">
            <circle cx="16.5" cy="28" r="10.2"/>
            <circle cx="31.8" cy="28.2" r="9.8"/>
            <circle cx="24" cy="20.2" r="11.2"/>
            <rect x="15.5" y="25" width="17" height="13.2" rx="5"/>
          </g>`;

      case 'square':
        return `<rect x="7.5" y="7.5" width="33" height="33" rx="7.5" fill="${fill}"/>`;

      case 'star4':
        return `<path d="M24 5.5C28.4 5.5 30.8 12.2 33.3 14.7C35.8 17.2 42.5 19.6 42.5 24C42.5 28.4 35.8 30.8 33.3 33.3C30.8 35.8 28.4 42.5 24 42.5C19.6 42.5 17.2 35.8 14.7 33.3C12.2 30.8 5.5 28.4 5.5 24C5.5 19.6 12.2 17.2 14.7 14.7C17.2 12.2 19.6 5.5 24 5.5Z" fill="${fill}"/>`;

      case 'clover':
        return `
          <g fill="${fill}">
            <circle cx="16.8" cy="17.2" r="10.2"/>
            <circle cx="31.2" cy="17.2" r="10.2"/>
            <circle cx="16.8" cy="30.8" r="10.2"/>
            <circle cx="31.2" cy="30.8" r="10.2"/>
            <rect x="15" y="15" width="18" height="18"/>
          </g>`;

      case 'heart':
        return `<path d="M24 41.2C22.4 41.2 6.8 31.6 6.8 19.6C6.8 12.6 12.2 7.6 18.4 7.6C21.4 7.6 23.3 9.3 24 10.9C24.7 9.3 26.6 7.6 29.6 7.6C35.8 7.6 41.2 12.6 41.2 19.6C41.2 31.6 25.6 41.2 24 41.2Z" fill="${fill}"/>`;

      case 'flower':
        return `
          <g fill="${fill}">
            <circle cx="24" cy="13.5" r="8.2"/>
            <circle cx="33.1" cy="18.75" r="8.2"/>
            <circle cx="33.1" cy="29.25" r="8.2"/>
            <circle cx="24" cy="34.5" r="8.2"/>
            <circle cx="14.9" cy="29.25" r="8.2"/>
            <circle cx="14.9" cy="18.75" r="8.2"/>
            <circle cx="24" cy="24" r="11.5"/>
          </g>`;

      case 'drop':
        return `<path d="M24 6.2C26.4 6.2 40.2 20.2 40.2 28.6C40.2 37.3 33 42.5 24 42.5C15 42.5 7.8 37.3 7.8 28.6C7.8 20.2 21.6 6.2 24 6.2Z" fill="${fill}"/>`;

      case 'pill':
        return `<rect x="4.5" y="10.5" width="39" height="27" rx="13.5" fill="${fill}"/>`;

      case 'triangle':
        return `<polygon points="24,9.5 40,37.5 8,37.5" fill="${fill}" stroke="${fill}" stroke-width="7.5" stroke-linejoin="round"/>`;

      case 'house':
        return `<polygon points="24,8.5 39,20 39,38.5 9,38.5 9,20" fill="${fill}" stroke="${fill}" stroke-width="6.5" stroke-linejoin="round"/>`;

      case 'star6':
        return `<polygon points="24,7.5 28.5,14.2 36.8,14.5 34.2,22.2 39.2,28.8 31.5,31.6 29.8,39.5 24,35.2 18.2,39.5 16.5,31.6 8.8,28.8 13.8,22.2 11.2,14.5 19.5,14.2" fill="${fill}" stroke="${fill}" stroke-width="5" stroke-linejoin="round"/>`;

      case 'hexagon':
      default:
        return `<polygon points="24,7.8 38.2,16 38.2,32 24,40.2 9.8,32 9.8,16" fill="${fill}" stroke="${fill}" stroke-width="6.8" stroke-linejoin="round"/>`;
    }
  }

  function getEyeVerticalOffset(rawShape) {
    const shape = normalizeShape(rawShape);
    if (shape === 'drop') return 3.2;
    if (shape === 'triangle') return 3.6;
    if (shape === 'cloud') return 1.8;
    if (shape === 'house') return 2.2;
    if (shape === 'heart') return -1;
    return 0;
  }

  function renderGrokbotEyes(expression, ink, yOffset) {
    const fill = ink || '#1C1B19';
    const dy = yOffset || 0;
    const pos = dy ? ` transform="translate(0 ${dy})"` : '';
    let inner = '';
    switch (expression) {
      case 'curious':
        inner = `
          <rect x="16.2" y="18.8" width="4.8" height="10.2" rx="2.4" fill="${fill}"/>
          <rect x="27" y="17.5" width="5.2" height="11.5" rx="2.6" fill="${fill}"/>`;
        break;
      case 'focused':
        inner = `
          <rect x="15.8" y="21.2" width="5.6" height="5.6" rx="2.2" fill="${fill}"/>
          <rect x="26.6" y="21.2" width="5.6" height="5.6" rx="2.2" fill="${fill}"/>`;
        break;
      case 'cheerful':
        inner = `
          <path d="M15.4 24.4c.8-3.6 5-3.6 5.8 0" stroke="${fill}" stroke-width="3.4" stroke-linecap="round" fill="none"/>
          <path d="M26.8 24.4c.8-3.6 5-3.6 5.8 0" stroke="${fill}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
        break;
      case 'calm':
      default:
        inner = `
          <rect x="16.3" y="18" width="5" height="11.6" rx="2.5" fill="${fill}"/>
          <rect x="26.7" y="18" width="5" height="11.6" rx="2.5" fill="${fill}"/>`;
        break;
    }
    return `<g${pos}><g class="dp-eye-glance"><g class="dp-eye-group">${inner}</g></g></g>`;
  }

  /**
   * Renders a crisp, flat, zero-gradient personified SVG avatar using Claude's native palette.
   */
  function renderAvatarHtml(persona, options) {
    const opts = options || {};
    const size = opts.size || 28;
    const status = opts.status || 'idle';
    const staticRender = Boolean(opts.static);
    const heroRender = Boolean(opts.hero);
    const palette = getPalette(persona.color);
    const styleType = persona.style || 'grokbot';
    const seed = hashString(`${persona.id || ''}:${persona.name || ''}:${persona.shape || ''}`);
    const delaySec = -((seed % 45) / 10).toFixed(1);
    const extraClasses = `${staticRender ? ' dp-avatar--static' : ''}${heroRender ? ' dp-avatar--hero' : ''}`;

    if (styleType === 'image' && persona.imageUrl && /^https?:\/\//i.test(persona.imageUrl)) {
      return `
        <div class="dp-avatar dp-avatar--image dp-avatar--${escapeHtml(status)}${extraClasses}"
             style="width:${size}px;height:${size}px;--dp-av-color:${palette.hex};--dp-av-rgb:${palette.rgb};--dp-anim-delay:${delaySec}s;">
          <img src="${escapeHtml(persona.imageUrl)}" alt="${escapeHtml(persona.name)}" loading="lazy" />
        </div>`;
    }

    if (styleType === 'emblem') {
      const symbol = escapeHtml((persona.emblem || persona.name || 'A').slice(0, 2));
      return `
        <div class="dp-avatar dp-avatar--emblem dp-avatar--${escapeHtml(status)}${extraClasses}"
             style="width:${size}px;height:${size}px;background:${palette.hex};color:${palette.ink};--dp-av-color:${palette.hex};--dp-av-rgb:${palette.rgb};--dp-anim-delay:${delaySec}s;">
          <span>${symbol}</span>
        </div>`;
    }

    if (styleType === 'dot') {
      const variant = persona.variant || 'aura';
      let svgInner = '';
      if (variant === 'ring') {
        svgInner = `
          <circle cx="24" cy="24" r="15" fill="none" stroke="${palette.hex}" stroke-width="3.8" class="dp-dot-ring"/>
          <circle cx="24" cy="24" r="5.2" fill="${palette.hex}" class="dp-dot-core"/>`;
      } else if (variant === 'solid') {
        svgInner = `
          <circle cx="24" cy="24" r="15.5" fill="${palette.hex}" class="dp-dot-core"/>`;
      } else {
        svgInner = `
          <circle cx="24" cy="24" r="19.5" fill="rgba(${palette.rgb}, 0.2)" class="dp-dot-halo"/>
          <circle cx="24" cy="24" r="12.8" fill="${palette.hex}" class="dp-dot-core"/>`;
      }

      return `
        <div class="dp-avatar dp-avatar--dot dp-avatar--${escapeHtml(status)}${extraClasses}"
             style="width:${size}px;height:${size}px;--dp-av-color:${palette.hex};--dp-av-rgb:${palette.rgb};--dp-anim-delay:${delaySec}s;">
          <svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${svgInner}</svg>
        </div>`;
    }

    const shape = normalizeShape(persona.shape || 'hexagon');
    const shapeSvg = renderBotShapeSvg(shape, palette.hex);
    const eyes = renderGrokbotEyes(persona.expression || 'calm', palette.ink, getEyeVerticalOffset(shape));
    return `
      <div class="dp-avatar dp-avatar--grokbot dp-avatar--${escapeHtml(status)}${extraClasses}"
           style="width:${size}px;height:${size}px;--dp-av-color:${palette.hex};--dp-av-rgb:${palette.rgb};--dp-anim-delay:${delaySec}s;">
        <svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">
          <g class="dp-bot-body">
            ${shapeSvg}
            ${eyes}
          </g>
        </svg>
      </div>`;
  }

  globalScope.DuetPersonasEngine = {
    PALETTES,
    PALETTE_MAP,
    GROKBOT_SHAPES,
    GROKBOT_EXPRESSIONS,
    DOT_VARIANTS,
    VISUAL_AVATAR_PRESETS,
    normalizeShape,
    hashString,
    escapeHtml,
    stripPrivateIconChars,
    cleanChannelLabel,
    matchClosestPalette,
    getPalette,
    inferDefaultPersona,
    mergePersona,
    renderAvatarHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
