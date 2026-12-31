// Family Hub for Home Assistant: dashboard strategy + cards.
// Installed through HACS (Dashboard repo aerothopter/family-hub-dashboard).
// Colors use Material Design 3 variables only (from Material You Theme), so a new seed color restyles everything.

const LANG = () => document.documentElement.lang || undefined;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (name, fallback) => `var(--md-sys-color-${name}, var(${fallback}))`;
// Person colors: the seed's primary color rotated around the hue wheel (CSS relative color, Chrome 119+).
const HUES = [0, 120, 240, 60, 180, 300];
const personColor = i => `hsl(from ${md('primary', '--primary-color')} calc(h + ${HUES[i % HUES.length]}) s l)`;
const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const avatar = (p, size) => p.picture
  ? `<img class="av" style="width:${size}px;height:${size}px" src="${esc(p.picture)}" alt="">`
  : `<span class="av" style="width:${size}px;height:${size}px;background:${p.color};font-size:${size * 0.4}px">${esc(initials(p.name))}</span>`;
const WX_ICON = { 'clear-night': 'weather-night', cloudy: 'weather-cloudy', exceptional: 'alert-circle-outline', fog: 'weather-fog',
  hail: 'weather-hail', lightning: 'weather-lightning', 'lightning-rainy': 'weather-lightning-rainy', partlycloudy: 'weather-partly-cloudy',
  pouring: 'weather-pouring', rainy: 'weather-rainy', snowy: 'weather-snowy', 'snowy-rainy': 'weather-snowy-rainy', sunny: 'weather-sunny',
  windy: 'weather-windy', 'windy-variant': 'weather-windy-variant' };
const wxIcon = c => `mdi:${WX_ICON[c] || 'weather-cloudy'}`;
// Moon phase from the date alone (no Moon integration needed): days since a known new moon, modulo the synodic month.
const SYNODIC = 29.530588853, NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const MOON = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
function moonPhase(date) {
  const age = (((date - NEW_MOON) / 864e5) % SYNODIC + SYNODIC) % SYNODIC;
  const name = MOON[Math.round(age / SYNODIC * 8) % 8];
  const toFull = (SYNODIC / 2 - age + SYNODIC) % SYNODIC, toNew = SYNODIC - age;
  const frac = (1 - Math.cos(2 * Math.PI * age / SYNODIC)) / 2;
  return { name, frac, waxing: age < SYNODIC / 2, lit: Math.round(frac * 100),
           next: toFull < toNew ? ['Full moon', Math.round(toFull)] : ['New moon', Math.round(toNew)] };
}
// Moonrise and moonset in the 24 h from t0 (a midnight), from HA's home location. Port of SunCalc's getMoonTimes
// (github.com/mourner/suncalc, BSD-2, low-precision lunar position, about a minute off). Either may be null: some days have none.
function moonTimes(t0, lat, lng) {
  const rad = Math.PI / 180, e = rad * 23.4397, phi = rad * lat, hc = 0.133 * rad;
  const alt = t => {
    const d = t / 864e5 - 10957.5, L = rad * (218.316 + 13.176396 * d), M = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.22935 * d);
    const l = L + rad * 6.289 * Math.sin(M), b = rad * 5.128 * Math.sin(F);
    const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
    const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
    const H = rad * (280.16 + 360.9856235 * d) + rad * lng - ra;
    let h = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
    const hr = Math.max(h, 0); h += 0.0002967 / Math.tan(hr + 0.00312536 / (hr + 0.08901179)); // refraction
    return h - hc;
  };
  const at = hrs => alt(+t0 + hrs * 36e5);
  let h0 = at(0), rise = null, set = null;
  for (let i = 1; i <= 24 && (rise === null || set === null); i += 2) {
    const h1 = at(i), h2 = at(i + 1), a = (h0 + h2) / 2 - h1, b = (h2 - h0) / 2, xe = -b / (2 * a), ye = (a * xe + b) * xe + h1, D = b * b - 4 * a * h1;
    if (D >= 0) {
      const dx = Math.sqrt(D) / (Math.abs(a) * 2); let x1 = xe - dx; const x2 = xe + dx;
      const n = (Math.abs(x1) <= 1) + (Math.abs(x2) <= 1); if (x1 < -1) x1 = x2;
      if (n === 1) { if (h0 < 0) rise ??= i + x1; else set ??= i + x1; }
      else if (n === 2) { rise ??= i + (ye < 0 ? x2 : x1); set ??= i + (ye < 0 ? x1 : x2); }
    }
    h0 = h2;
  }
  const toDate = x => x === null ? null : new Date(+t0 + x * 36e5);
  return { rise: toDate(rise), set: toDate(set) };
}
// Big piggy bank for the bank sheet: drawn outline, filled from the bottom with bills and quarters up to frac (0..1),
// with a line every 20% of the goal labeled in points. Fill band: PIG_BOTTOM (empty) up PIG_SPAN (full).
const PIG_BOTTOM = 440, PIG_SPAN = 335; // fill band: feet (empty) to top of the back (full)
const PIG_BODY = 'M250 150 C330 90 520 90 580 140 C610 130 640 150 650 185 L690 185 Q705 185 705 200 L705 270 Q705 285 690 285 L655 285 '
  + 'C645 330 610 360 570 372 L560 430 Q558 440 548 440 L510 440 Q500 440 500 430 L498 385 C440 395 380 395 330 385 '
  + 'L328 430 Q326 440 316 440 L278 440 Q268 440 268 430 L262 368 C200 340 175 290 180 240 C185 190 210 165 250 150 Z';
function pigSvg(goal, frac, fmt, icon) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // fixed pile, same every render
  const pile = [];
  for (let y = PIG_BOTTOM; y > PIG_BOTTOM - PIG_SPAN - 40; y -= 26) for (let x = 170 + rnd() * 40; x < 720; x += 60 + rnd() * 30) {
    const r = Math.round(rnd() * 70 - 35), cx = x.toFixed(0), cy = (y - rnd() * 14).toFixed(0);
    pile.push(rnd() < 0.55
      ? `<g transform="translate(${cx} ${cy}) rotate(${r})"><rect class="bill" x="-40" y="-20" width="80" height="40" rx="5"/><circle class="bill-in" r="10"/></g>`
      : `<g transform="translate(${cx} ${cy})"><circle class="coin" r="22"/><circle class="coin-in" r="15"/></g>`);
  }
  const ys = goal ? Array.from({ length: 5 }, (_, k) => [PIG_BOTTOM - PIG_SPAN * (k + 1) / 5, goal.cost * (k + 1) / 5]) : [];
  const lines = ys.map(([y]) => `<line class="tick" x1="110" x2="720" y1="${y}" y2="${y}"/>`).join('');
  const labels = ys.map(([y, v]) => `<span class="lbl" style="top:${(y / 470 * 100).toFixed(2)}%">${fmt(v)}${icon}</span>`).join('');
  return `<div class="pigwrap"><div class="scale">${labels}</div><svg class="bigpig" viewBox="110 0 610 470" role="img" aria-label="${Math.round(frac * 100)}% of the goal">
    <defs><clipPath id="pigbody"><path d="${PIG_BODY}"/></clipPath><clipPath id="piglevel"><rect class="level" x="0" y="0" width="760" height="470"
      style="transform: translateY(${PIG_BOTTOM - PIG_SPAN * frac}px)"/></clipPath></defs>
    <g clip-path="url(#pigbody)"><g clip-path="url(#piglevel)">${pile.join('')}</g></g>
    <g class="outline"><path d="${PIG_BODY}"/><path d="M522 112 L550 52 L586 136"/><path d="M182 236 C140 232 128 192 158 186 C184 182 182 214 160 212"/>
      <line x1="360" y1="128" x2="470" y2="128"/><path d="M655 200 L655 270"/>
      <circle class="dot" cx="590" cy="190" r="10"/><circle class="dot" cx="680" cy="220" r="7"/><circle class="dot" cx="680" cy="250" r="7"/></g>${lines}</svg></div>`;
}
// Drawn moon: a dark disc, then the lit part as a half circle on the lit side closed by an elliptical terminator arc
// whose width follows the exact fraction lit. Northern hemisphere: lit on the right while waxing, left while waning.
function moonSvg({ frac, waxing }, size) {
  const R = 44, c = 50, rx = Math.abs(1 - 2 * frac) * R;
  const side = waxing ? 1 : 0, term = (frac < 0.5) === waxing ? 0 : 1;
  const lit = frac < 0.005 ? '' : frac > 0.995 ? `<circle class="lit" cx="${c}" cy="${c}" r="${R}"/>`
    : `<path class="lit" d="M${c} ${c - R} A${R} ${R} 0 0 ${side} ${c} ${c + R} A${rx.toFixed(2)} ${R} 0 0 ${term} ${c} ${c - R}Z"/>`;
  return `<svg class="moonpic" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><circle class="dark" cx="${c}" cy="${c}" r="${R}"/>${lit}<circle class="ring" cx="${c}" cy="${c}" r="${R}"/></svg>`;
}
const navigate = path => {
  const base = location.pathname.split('/').slice(0, 2).join('/'); // "/family-hub"
  history.pushState(null, '', `${base}/${path}`);
  window.dispatchEvent(new CustomEvent('location-changed'));
};

const BASE_CSS = `
  /* One spacing and type scale for every card: 24 px card padding and gaps, 12 px between rows, 28/20 px corners. */
  :host { --ease: cubic-bezier(0.2, 0, 0, 1); --pad: 24px; --row-gap: 12px;
          --card-bg: ${md('surface-container-high', '--card-background-color')};
          --row-bg: ${md('surface-container-lowest', '--primary-background-color')};
          --muted: ${md('on-surface-variant', '--secondary-text-color')}; font-family: var(--md-ref-typeface-plain, var(--ha-font-family-body, inherit)); }
  .av { display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; object-fit: cover;
        box-sizing: border-box; color: ${md('on-primary', '--text-primary-color')}; flex: none; }
  button { font: inherit; color: inherit; border: none; background: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
`;
// Large pop-up sheet (forecast, settings, a kid's bank), shared by the view and the chore card.
const SHEET_CSS = `
      .scrim { position: fixed; inset: 0; z-index: 10; display: flex; align-items: center; justify-content: center;
               background: color-mix(in srgb, ${md('scrim', '--primary-text-color')} 40%, transparent); }
      .scrim[hidden] { display: none; }
      .sheet { position: relative; width: 960px; max-height: 1600px; overflow: auto; box-sizing: border-box; padding: 48px;
               border-radius: 28px; background: ${md('surface-container-high', '--card-background-color')}; animation: pop 300ms var(--ease); }
      @keyframes pop { from { opacity: 0; transform: scale(0.92); } }
      .close { position: absolute; top: 24px; right: 24px; width: 64px; height: 64px; border-radius: 32px; font-size: 48px;
               background: ${md('surface-container-highest', '--secondary-background-color')}; }
`;

/* ---------------- Strategy: builds every view from person.* entities ---------------- */
class FamilyHubStrategy extends HTMLElement {
  static async generate(config, hass) {
    const has = e => e in hass.states;
    const kids = config.kids || [];
    const exclude = config.exclude || []; // e.g. the kiosk login's own person entry
    const all = Object.keys(hass.states).filter(e => e.startsWith('person.') && !exclude.includes(e));
    const ordered = [...all.filter(e => !kids.includes(e)).sort(), ...kids.filter(k => all.includes(k))];
    const people = ordered.map((id, i) => {
      const s = hass.states[id], slug = id.slice('person.'.length);
      return { id, slug, kid: kids.includes(id), name: s.attributes.friendly_name || slug,
               picture: s.attributes.entity_picture || null, color: (config.colors || {})[slug] || personColor(i) };
    });
    const weather = config.weather || Object.keys(hass.states).find(e => e.startsWith('weather.'));
    const cal = p => ({ entity: `calendar.${p.slug}`, name: p.name, color: p.color, picture: p.picture });
    const view = (path, title, layout, content) =>
      ({ path, title, type: 'panel', cards: [{ type: 'custom:family-hub-view', path, layout, people, weather, content }] });

    // Shared calendar: on the Overview, and on any person view that has no calendar.<person> of its own.
    const shared = has(config.family_calendar || 'calendar.family')
      ? { entity: config.family_calendar || 'calendar.family', name: 'Family', color: md('outline', '--divider-color') } : null;
    const famCals = people.filter(p => has(`calendar.${p.slug}`)).map(cal);
    if (shared) famCals.push(shared);
    const lists = [['To-do', 'todo.family_todo'], ['Groceries', 'todo.groceries']].filter(([, e]) => has(e));

    const home = [];
    if (famCals.length) home.push({ type: 'custom:family-calendar-card', calendars: famCals, default_view: 'day', views: ['day'], simple: true });
    const tabs = ls => ({ type: 'custom:family-hub-tabs', tabs: ls.map(([label, card]) => ({ label, card: typeof card === 'string' ? { type: 'todo-list', entity: card, hide_create: true } : card })) });
    if (lists.length) home.push(tabs(lists));
    const chores = p => ({ type: 'custom:family-chore-card', name: p.name, slug: p.slug, picture: p.picture, color: p.color });
    for (const p of people) if (p.kid) home.push(chores(p));

    const views = [view('home', 'Family', 'overview', home)];
    for (const p of people) {
      const c = [];
      const own = has(`calendar.${p.slug}`) ? cal(p) : shared;
      if (own) c.push({ type: 'custom:family-calendar-card', calendars: [own], default_view: 'week',
                        views: p.kid ? ['day', 'week'] : ['day', 'week', 'month'] });
      if (p.kid) c.push(chores(p));
      const mine = [['To-do', `todo.${p.slug}`], ['Groceries', 'todo.groceries']].filter(([, e]) => has(e));
      // Adults also get a tab per kid to lock (or unlock) chores for today.
      if (!p.kid) mine.push(...people.filter(k => k.kid).map(k => [k.name, { ...chores(k), lock: true }]));
      if (!p.kid && mine.length) c.push(tabs(mine));
      // Hidden from HA's view tabs: with only Home visible, HA draws no tab bar. The photo bar navigates instead.
      views.push({ ...view(p.slug, p.name, 'person', c), visible: false });
    }
    // Phone page for adults (/family-hub/manage, via an HA app shortcut): nothing on the Hearth links to it.
    // /skip is its old address, kept so an existing shortcut still opens it.
    const kidsList = people.filter(p => p.kid);
    if (kidsList.length) for (const path of ['manage', 'skip']) views.push({ path, title: 'Manage', type: 'panel', subview: true, // subview: no view tab bar
      cards: [{ type: 'custom:family-skip-page', kids: kidsList.map(k => ({ ...chores(k), lock: true })) }] });
    return { title: config.title || 'Family Hub', views };
  }
}

/* ---------------- View frame: top bar, content grid, photo bar ---------------- */
class FamilyHubView extends HTMLElement {
  setConfig(c) { this._c = c; }
  getCardSize() { return 20; }

  set hass(h) {
    this._hass = h;
    if (!this._built) this._build();
    (this._cards || []).forEach(el => { el.hass = h; });
    this._sun();
    this._renderWeather();
  }

  connectedCallback() {
    this._clock = setInterval(() => this._renderClock(), 10000);
    this._onTouch = () => this._armIdle();
    window.addEventListener('pointerdown', this._onTouch, true);
    this._armIdle();
  }
  disconnectedCallback() {
    clearInterval(this._clock); clearTimeout(this._idle);
    window.removeEventListener('pointerdown', this._onTouch, true);
    if (this._unsubForecast) { this._unsubForecast.then(u => u()).catch(() => {}); this._unsubForecast = null; }
    if (this.shadowRoot) this._closeWeather();
  }
  // Person views return to the Overview after 2 minutes without a touch.
  _armIdle() {
    clearTimeout(this._idle);
    if (this._c && this._c.path !== 'home') this._idle = setTimeout(() => navigate('home'), 120000);
  }
  _kioskSwitch() {
    const dash = location.pathname.split('/')[1];
    const mine = Object.values(this._hass.entities || {}).filter(e => e.platform === 'simple_kiosk' && e.translation_key === 'kiosk_mode');
    const hit = mine.find(e => (this._hass.devices || {})[e.device_id]?.model === `Dashboard (${dash})`) || (mine.length === 1 ? mine[0] : null);
    return hit?.entity_id;
  }
  _kioskButton() {
    const b = this.shadowRoot.querySelector('.kiosk'), eid = this._kioskSwitch();
    b.hidden = !eid; b.disabled = false;
    if (!eid) return;
    const on = this._hass.states[eid]?.state === 'on';
    b.querySelector('ha-icon').setAttribute('icon', on ? 'mdi:fullscreen-exit' : 'mdi:fullscreen');
    b.lastChild.textContent = on ? 'Show sidebar (kiosk off)' : 'Hide sidebar (kiosk on)';
  }
  // Light while the sun is up, dark after sunset. 'settheme' is HA's internal frontend event (undocumented).
  // Checked on every update, not just when the sun changes: HA can re-apply the saved theme choice later (after a
  // reconnect, or when its theme settings load after us), which used to leave the Hearth dark all day.
  _sun() {
    const s = this._hass.states['sun.sun']?.state;
    if (!s) return;
    const dark = s === 'below_horizon';
    if (this._hass.themes?.darkMode === dark || Date.now() - (this._sunAt || 0) < 30000) return; // at most every 30 s
    this._sunAt = Date.now();
    this.dispatchEvent(new CustomEvent('settheme', { detail: { dark }, bubbles: true, composed: true }));
  }

  async _build() {
    this._built = true;
    const c = this._c, root = this.attachShadow({ mode: 'open' });
    const me = c.layout === 'person' && c.people.find(x => x.slug === c.path);
    root.innerHTML = `<style>${BASE_CSS}${SHEET_CSS}
      .frame { display: grid; grid-template-rows: auto 1fr 168px; height: 100vh; box-sizing: border-box;
               background: ${md('surface', '--primary-background-color')}; color: ${md('on-surface', '--primary-text-color')}; }
      .top { display: flex; align-items: center; justify-content: space-between; padding: var(--pad) var(--pad) 0 calc(var(--pad) + 8px);
              box-sizing: border-box; min-height: calc(var(--pad) + 168px); } /* same height on every view, whatever sits in it */
      .time { font-size: 120px; font-weight: 400; line-height: 1; letter-spacing: -2px; white-space: nowrap; }
      .date { font-size: 32px; color: ${md('on-surface-variant', '--secondary-text-color')}; margin-top: 8px; }
      .wx { text-align: right; border-radius: 28px; padding: 20px 32px; background: var(--card-bg); }
      .wx:active { background: ${md('surface-container-highest', '--secondary-background-color')}; }
      .wx .t { font-size: 72px; line-height: 1; display: flex; align-items: center; justify-content: flex-end; gap: 12px; }
      .wx .t ha-icon { --mdc-icon-size: 72px; color: ${md('primary', '--primary-color')}; }
      .right { display: flex; align-items: center; gap: var(--pad); }
      .gear { flex: none; width: 64px; height: 64px; border-radius: 32px; display: flex; align-items: center; justify-content: center; background: var(--card-bg); }
      .gear ha-icon { --mdc-icon-size: 36px; color: var(--muted); }
      .sheet.small { width: 720px; }
      .sheet h2 { margin: 0 0 40px; font-size: 40px; font-weight: 500; }
      .actions { display: flex; gap: var(--row-gap); }
      .actions + .actions { margin-top: var(--row-gap); } .kiosk[hidden] { display: none; }
      .logout, .refresh, .kiosk { flex: 1; display: flex; align-items: center; justify-content: center; gap: 16px; min-height: 112px; border-radius: 56px;
                font-size: 32px; font-weight: 500; background: var(--row-bg); transition: background 200ms; }
      .logout ha-icon, .refresh ha-icon, .kiosk ha-icon { --mdc-icon-size: 40px; }
      .logout.confirm { background: ${md('error', '--error-color')}; color: ${md('on-error', '--text-primary-color')}; }
      .now { display: flex; align-items: center; gap: 24px; }
      .now ha-icon { --mdc-icon-size: 140px; color: ${md('primary', '--primary-color')}; }
      .now .big { font-size: 128px; line-height: 1; }
      .now .cond { font-size: 40px; }
      .moon { display: flex; align-items: center; gap: 24px; } .moon .cond { font-size: 32px; } .moon .facts { margin-top: 4px; }
      .moonpic .dark { fill: ${md('outline-variant', '--divider-color')}; } .moonpic .lit { fill: ${md('primary', '--primary-color')}; }
      .moonpic .ring { fill: none; stroke-width: 7; stroke: ${md('primary', '--primary-color')}; } /* outline like the MDI moon icons */
      .facts { font-size: 28px; color: ${md('on-surface-variant', '--secondary-text-color')}; margin-top: 8px; }
      .sheet h3 { font-size: 30px; font-weight: 500; margin: 40px 0 16px; color: ${md('primary', '--primary-color')}; }
      .hours { display: flex; gap: 16px; overflow-x: auto; padding-bottom: 8px; }
      .hour { flex: none; width: 112px; padding: 16px 0; border-radius: 20px; text-align: center; font-size: 26px;
              background: ${md('surface-container', '--secondary-background-color')}; }
      .hour ha-icon { --mdc-icon-size: 52px; margin: 8px 0; }
      .rain { font-size: 22px; color: ${md('tertiary', '--secondary-text-color')}; }
      .drow { display: grid; grid-template-columns: 180px 64px 1fr 90px 180px; align-items: center; gap: 16px; min-height: 96px;
              font-size: 30px; border-bottom: 1px solid ${md('outline-variant', '--divider-color')}; }
      .drow ha-icon { --mdc-icon-size: 56px; }
      .drow .c { color: ${md('on-surface-variant', '--secondary-text-color')}; }
      .drow .hl { text-align: right; }
      .wx .d { white-space: nowrap; font-size: 28px; color: ${md('on-surface-variant', '--secondary-text-color')}; margin-top: 8px; }
      .content { display: grid; gap: var(--pad); padding: var(--pad); min-height: 0; overflow: hidden; }
      /* Top row 58/42 (calendar, lists); bottom row two equal kids' cards: column 1 = columns 2 + 3 + gap. */
      .content.overview { grid-template: "a a b" 1fr "c d d" 1fr / calc((100% - var(--pad)) / 2) 1fr calc((100% - var(--pad)) * 0.42); }
      .content.overview > :nth-child(1) { grid-area: a; } .content.overview > :nth-child(2) { grid-area: b; }
      .content.overview > :nth-child(3) { grid-area: c; } .content.overview > :nth-child(4) { grid-area: d; }
      .content.person { grid-template-columns: 1fr; grid-auto-rows: minmax(0, 1fr); }
      .content > * { min-height: 0; overflow: auto; }
      .left { display: flex; align-items: center; gap: 28px; }
      .left .av + div .time { font-size: 88px; } /* room for the photo and gear beside 12:59 PM */
      .nav { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; background: ${md('surface-container', '--card-background-color')}; }
      .nav button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; font-size: 24px; } /* the selected fifth fills edge to edge */
      .nav button.on { background: ${md('secondary-container', '--secondary-background-color')}; }
      .nav .home { width: 96px; height: 96px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
                   background: ${md('primary-container', '--secondary-background-color')}; }
      .nav .home ha-icon { --mdc-icon-size: 56px; }
    </style>
    <div class="frame">
      <div class="top"><div class="left">${me ? avatar(me, 120) : ''}<div><div class="time"></div><div class="date"></div></div></div><div class="right">${me && !me.kid ? '<button class="gear" aria-label="Settings"><ha-icon icon="mdi:cog"></ha-icon></button>' : ''}<button class="wx" aria-label="Weather forecast"><div class="t"><ha-icon></ha-icon><span></span></div><div class="d"></div></button></div></div>
      <div class="content ${esc(c.layout)}"></div>
      <div class="nav">
        <button data-go="home" class="${c.path === 'home' ? 'on' : ''}"><span class="home"><ha-icon icon="mdi:account-group"></ha-icon></span>Family</button>
        ${c.people.map(p => `<button data-go="${esc(p.slug)}" class="${c.path === p.slug ? 'on' : ''}">${avatar(p, 96)}${esc(p.name.split(' ')[0])}</button>`).join('')}
      </div>
      <div class="scrim" hidden><div class="sheet"></div></div>
      <div class="scrim settings" hidden><div class="sheet small"><button class="close" aria-label="Close">×</button>
        <h2>Settings</h2><div class="actions"><button class="refresh"><ha-icon icon="mdi:refresh"></ha-icon><span>Refresh</span></button>
        <button class="logout"><ha-icon icon="mdi:logout"></ha-icon><span>Log out</span></button></div>
        <div class="actions"><button class="kiosk" hidden><ha-icon></ha-icon><span></span></button></div></div></div>
    </div>`;
    root.querySelector('.wx').addEventListener('click', () => this._openWeather());
    // Adult views only. Logging out needs the Hub password to undo, so it takes a second tap within 5 s.
    const set = root.querySelector('.settings'), out = set.querySelector('.logout');
    const closeSet = () => { set.hidden = true; clearTimeout(this._outTimer); out.classList.remove('confirm'); out.lastChild.textContent = 'Log out'; };
    root.querySelector('.gear')?.addEventListener('click', () => { this._kioskButton(); set.hidden = false; clearTimeout(this._setTimer); this._setTimer = setTimeout(closeSet, 60000); });
    set.addEventListener('click', e => { if (e.target === set || e.target.closest('.close')) closeSet(); });
    // Refresh: ask HA to re-poll the calendars now (Google otherwise polls every 15 min), then reload the page,
    // which also loads a new family-hub.js after a HACS update. update_entity is not admin-only, so the Hub user may call it.
    set.querySelector('.refresh').addEventListener('click', e => {
      e.currentTarget.lastChild.textContent = 'Refreshing…';
      const cals = Object.keys(this._hass.states).filter(id => id.startsWith('calendar.'));
      const ask = cals.length ? this._hass.callService('homeassistant', 'update_entity', { entity_id: cals }) : Promise.resolve();
      // Hard refresh: drop the service worker's Cache Storage so nothing stale is served; the login lives in localStorage and stays.
      // HACS gives family-hub.js a new ?hacstag= on every update, so the browser's HTTP cache can't serve the old file either.
      const clear = window.caches ? caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).catch(() => {}) : Promise.resolve();
      Promise.race([Promise.all([ask.catch(() => {}), clear]), new Promise(ok => setTimeout(ok, 10000))]).then(() => location.reload());
    });
    // Simple Kiosk's own "Kiosk mode" switch for this dashboard. The Kiosk login doesn't get Simple Kiosk's live update event,
    // so reload the page to apply it. Switches aren't admin-only, so the Kiosk login may flip it.
    set.querySelector('.kiosk').addEventListener('click', e => {
      const eid = this._kioskSwitch(), on = this._hass.states[eid]?.state === 'on';
      if (!eid) return;
      e.currentTarget.disabled = true;
      this._hass.callService('switch', on ? 'turn_off' : 'turn_on', { entity_id: eid })
        .then(() => setTimeout(() => location.reload(), 500), err => { console.error('family-hub: kiosk switch failed', err); e.currentTarget.disabled = false; });
    });
    out.addEventListener('click', () => {
      if (!out.classList.contains('confirm')) {
        out.classList.add('confirm'); out.lastChild.textContent = 'Confirm log out';
        this._outTimer = setTimeout(() => { out.classList.remove('confirm'); out.lastChild.textContent = 'Log out'; }, 5000);
        return;
      }
      this.dispatchEvent(new CustomEvent('hass-logout', { bubbles: true, composed: true })); // HA's own logout, as in the profile page
    });
    root.querySelector('.scrim').addEventListener('click', e => {
      if (e.target.classList.contains('scrim') || e.target.closest('.close')) this._closeWeather();
    });
    root.querySelector('.nav').addEventListener('click', e => { const b = e.target.closest('button[data-go]'); if (b) navigate(b.dataset.go); });
    this._renderClock();

    const content = root.querySelector('.content');
    const helpers = await window.loadCardHelpers();
    this._cards = c.content.map(cfg => { const el = helpers.createCardElement(cfg); el.hass = this._hass; return el; });
    content.append(...this._cards);
    this._renderWeather();
  }

  _renderClock() {
    if (!this.shadowRoot) return;
    const now = new Date();
    this.shadowRoot.querySelector('.time').textContent = now.toLocaleTimeString(LANG(), { hour: 'numeric', minute: '2-digit' });
    this.shadowRoot.querySelector('.date').textContent = now.toLocaleDateString(LANG(), { weekday: 'long', month: 'long', day: 'numeric' });
  }

  _renderWeather() {
    const h = this._hass, id = this._c?.weather, s = id && h?.states[id];
    if (!s || !this.shadowRoot) return;
    if (!this._unsubForecast && h.connection) {
      this._unsubForecast = h.connection.subscribeMessage(m => { this._daily = m.forecast || []; this._fc = this._daily[0]; this._renderWeather(); },
        { type: 'weather/subscribe_forecast', forecast_type: 'daily', entity_id: id });
      this._unsubForecast.catch(err => console.warn('family-hub forecast', err));
    }
    const u = s.attributes.temperature_unit || '°';
    const cond = h.formatEntityState ? h.formatEntityState(s) : s.state;
    this.shadowRoot.querySelector('.wx .t ha-icon').setAttribute('icon', wxIcon(s.state));
    this.shadowRoot.querySelector('.wx .t span').textContent = `${Math.round(s.attributes.temperature)}${u}`;
    this.shadowRoot.querySelector('.wx .d').textContent = this._fc
      ? `${cond} · ${Math.round(this._fc.temperature)}° / ${Math.round(this._fc.templow)}°` : cond;
    if (!this.shadowRoot.querySelector('.scrim').hidden) this._renderSheet();
  }

  // Full forecast: a large centered sheet sized for the 27" screen. Closes on the X, a tap outside, or after 60 s.
  _openWeather() {
    const h = this._hass, id = this._c.weather;
    if (!id || !h.states[id]) return;
    this.shadowRoot.querySelector('.scrim').hidden = false;
    if (!this._unsubHourly && h.connection) {
      this._unsubHourly = h.connection.subscribeMessage(m => { this._hourly = m.forecast || []; this._renderSheet(); },
        { type: 'weather/subscribe_forecast', forecast_type: 'hourly', entity_id: id });
      this._unsubHourly.catch(err => console.warn('family-hub hourly forecast', err)); // not every weather integration has hourly
    }
    this._renderSheet();
    clearTimeout(this._wxTimer);
    this._wxTimer = setTimeout(() => this._closeWeather(), 60000);
  }
  _closeWeather() {
    clearTimeout(this._wxTimer);
    this.shadowRoot.querySelector('.scrim').hidden = true;
    if (this._unsubHourly) { this._unsubHourly.then(u => u()).catch(() => {}); this._unsubHourly = null; }
  }
  _renderSheet() {
    const h = this._hass, s = h.states[this._c.weather], a = s.attributes, u = a.temperature_unit || '°';
    const condText = c => (h.localize && h.localize(`component.weather.entity_component._.state.${c}`)) || c;
    const r = v => (v == null ? '' : Math.round(v));
    const facts = [a.apparent_temperature != null && `Feels like ${r(a.apparent_temperature)}°`, a.humidity != null && `Humidity ${r(a.humidity)}%`,
                   a.wind_speed != null && `Wind ${r(a.wind_speed)} ${a.wind_speed_unit || ''}`].filter(Boolean).join(' · ');
    const rain = f => (f.precipitation_probability ? `<div class="rain">${r(f.precipitation_probability)}%</div>` : '<div class="rain">&nbsp;</div>');
    const hours = (this._hourly || []).slice(0, 12).map(f => `<div class="hour">${esc(new Date(f.datetime).toLocaleTimeString(LANG(), { hour: 'numeric' }))}
        <div><ha-icon icon="${wxIcon(f.condition)}"></ha-icon></div>${r(f.temperature)}°${rain(f)}</div>`).join('');
    const days = (this._daily || []).slice(0, 7).map((f, i) => `<div class="drow">
        <span>${i === 0 ? 'Today' : esc(new Date(f.datetime).toLocaleDateString(LANG(), { weekday: 'long' }))}</span>
        <ha-icon icon="${wxIcon(f.condition)}"></ha-icon><span class="c">${esc(condText(f.condition))}</span>
        <span class="rain">${f.precipitation_probability ? `${r(f.precipitation_probability)}%` : ''}</span>
        <span class="hl">${r(f.templow)}° / ${r(f.temperature)}°</span></div>`).join('');
    const moon = moonPhase(new Date()), mt = moonTimes(new Date().setHours(0, 0, 0, 0), h.config.latitude, h.config.longitude);
    const hm = (d, what) => d ? `${what}s ${d.toLocaleTimeString(LANG(), { hour: 'numeric', minute: '2-digit' })}` : `No moon${what.toLowerCase()} today`;
    this.shadowRoot.querySelector('.sheet').innerHTML = `<button class="close" aria-label="Close">×</button>
      <div class="now"><ha-icon icon="${wxIcon(s.state)}"></ha-icon><div><div class="big">${r(a.temperature)}${esc(u)}</div>
      <div class="cond">${esc(h.formatEntityState ? h.formatEntityState(s) : s.state)}</div></div></div>
      ${facts ? `<div class="facts">${esc(facts)}</div>` : ''}
      ${hours ? `<h3>Next 12 hours</h3><div class="hours">${hours}</div>` : ''}
      ${days ? `<h3>7 days</h3>${days}` : ''}
      <h3>Moon</h3><div class="moon">${moonSvg(moon, 96)}<div><div class="cond">${moon.name}</div>
        <div class="facts">${moon.lit}% lit · ${moon.next[0] === moon.name ? 'Peaks' : moon.next[0]} ${moon.next[1] === 0 ? 'today' : moon.next[1] === 1 ? 'tomorrow' : `in ${moon.next[1]} days`}</div>
        <div class="facts">${hm(mt.rise, 'Rise')} · ${hm(mt.set, 'Set')}</div></div></div>`;
  }
}

/* ---------------- Tabs card (To-do / Groceries) ---------------- */
class FamilyHubTabs extends HTMLElement {
  setConfig(c) { this._c = c; this._i = (c.default_tab || 0); }
  getCardSize() { return 8; }
  set hass(h) { this._hass = h; if (!this._built) this._build(); (this._els || []).forEach(el => { el.hass = h; }); }
  async _build() {
    this._built = true;
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${BASE_CSS}
      ha-card { height: 100%; display: flex; flex-direction: column; overflow: hidden; border-radius: 28px; background: var(--card-bg); }
      .tabs { display: flex; gap: var(--row-gap); padding: var(--pad) var(--pad) 16px; }
      .tabs button { flex: 1; min-height: 56px; border-radius: 28px; font-size: 28px; font-weight: 500; background: var(--row-bg); }
      .tabs button.on { background: ${md('secondary-container', '--primary-color')}; color: ${md('on-secondary-container', '--text-primary-color')}; }
      .body { flex: 1; overflow: auto; padding: 0 var(--pad) var(--pad); }
      .body > * { display: none; } .body > .on { display: block; }
      /* HA's to-do card is sized for phones: blend it into our card, and zoom it to touch size (text ~25 px, rows ~84 px). */
      .body > :not(family-chore-card) { zoom: 1.75; border-radius: 11px; overflow: hidden; --ha-card-background: var(--row-bg); --card-background-color: var(--row-bg);
                  --ha-card-border-width: 0; --ha-card-box-shadow: none; --ha-card-border-radius: 11px; }
    </style><ha-card><div class="tabs">${this._c.tabs.map((t, i) => `<button data-i="${i}">${esc(t.label)}</button>`).join('')}</div><div class="body"></div></ha-card>`;
    root.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { this._i = +b.dataset.i; this._show(); } });
    const helpers = await window.loadCardHelpers();
    this._els = this._c.tabs.map(t => { const el = helpers.createCardElement(t.card); el.hass = this._hass; return el; });
    root.querySelector('.body').append(...this._els);
    this._show();
  }
  _show() {
    this.shadowRoot.querySelectorAll('.tabs button').forEach((b, i) => b.classList.toggle('on', i === this._i));
    (this._els || []).forEach((el, i) => el.classList.toggle('on', i === this._i));
  }
}

/* ---------------- Manage page: phone-sized list of each kid's chores for today (Lock/Unlock) and point totals ---------------- */
class FamilySkipPage extends HTMLElement {
  setConfig(c) { this._c = c; }
  getCardSize() { return 10; }
  set hass(h) {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>${BASE_CSS}
        :host { display: block; min-height: 100vh; background: ${md('surface', '--primary-background-color')}; color: ${md('on-surface', '--primary-text-color')}; }
        .page { max-width: 640px; margin: 0 auto; padding: 16px; box-sizing: border-box; }
        h1 { font-size: 28px; font-weight: 500; margin: 8px 4px 16px; }
        .kid { display: flex; align-items: center; gap: 12px; font-size: 20px; font-weight: 500; margin: 24px 4px 12px; }
        /* The chore rows are sized for the 27" Hearth; scale them to phone touch size (rows ~68 px, checks ~54 px, text ~22 px). */
        family-chore-card { display: block; zoom: 0.85; }
        .kid .n { flex: 1; }
        .pts { display: flex; align-items: center; gap: 8px; } .pts ha-icon { --mdc-icon-size: 28px; color: ${md('tertiary', '--accent-color')}; }
        .pts input { width: 96px; height: 48px; box-sizing: border-box; padding: 0 12px; border-radius: 12px; font: inherit; font-size: 20px; text-align: right;
                     border: 2px solid ${md('outline', '--divider-color')}; background: var(--row-bg); color: inherit; }
        .pts input:focus { outline: none; border-color: ${md('primary', '--primary-color')}; }
        .pts button { height: 48px; padding: 0 16px; border-radius: 24px; font-size: 18px; font-weight: 500;
                      background: ${md('primary', '--primary-color')}; color: ${md('on-primary', '--text-primary-color')}; }
        .pts button[hidden], .pts[hidden] { display: none; } .pts.nope { animation: nope 400ms; }
        @keyframes nope { 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
      </style><div class="page"><h1>Manage</h1>${this._c.kids.map((k, i) =>
        `<div class="kid">${avatar(k, 40)}<span class="n">${esc(k.name)}</span>
           <span class="pts" data-i="${i}"><ha-icon></ha-icon><input type="number" inputmode="decimal" step="any" aria-label="${esc(k.name)}'s total"><button hidden>Save</button></span></div>
         <family-chore-card data-i="${i}"></family-chore-card>`).join('')}</div>`;
      this._cards = [...this.shadowRoot.querySelectorAll('family-chore-card')];
      this._cards.forEach((el, i) => el.setConfig(this._c.kids[i]));
      this.shadowRoot.querySelectorAll('.pts').forEach(box => {
        const input = box.querySelector('input'), save = box.querySelector('button');
        input.addEventListener('input', () => { save.hidden = input.value === '' || +input.value === this._data[box.dataset.i]?.value; });
        input.addEventListener('keydown', e => { if (e.key === 'Enter' && !save.hidden) save.click(); });
        save.addEventListener('click', () => this._setTotal(+box.dataset.i, box));
      });
    }
    this._hass = h;
    this._cards.forEach(el => { el.hass = h; });
    this._data = this._c.kids.map(k => choreData(h.states, [k.name, k.slug]));
    this.shadowRoot.querySelectorAll('.pts').forEach(box => {
      const d = this._data[box.dataset.i], input = box.querySelector('input');
      box.hidden = !d;
      if (!d) return;
      box.querySelector('ha-icon').setAttribute('icon', d.icon);
      if (this.shadowRoot.activeElement !== input && box.querySelector('button').hidden) input.value = d.value; // don't clobber typing
    });
  }
  // ChoreOps only adjusts by an amount, so send the difference between the typed total and the current one.
  _setTotal(i, box) {
    const d = this._data[i], input = box.querySelector('input'), save = box.querySelector('button');
    const delta = Math.round((+input.value - d.value) * 100) / 100;
    if (!d || !Number.isFinite(delta) || !delta) { save.hidden = true; return; }
    save.disabled = true;
    this._hass.callService('choreops', 'manual_adjust_points', { user_name: d.user, amount: delta, reason: 'Total set on Family Hub',
      approver_name: this._hass.user?.name || 'Family Hub' })
      .then(() => { save.hidden = true; input.blur(); },
            err => { console.error('family-skip-page: adjust failed', err); box.classList.add('nope'); setTimeout(() => box.classList.remove('nope'), 400); })
      .finally(() => { save.disabled = false; });
  }
}

/* ---------------- Family Calendar card: many calendars, four views, inline accordion ---------------- */
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseWhen = w => (w.dateTime ? new Date(w.dateTime) : new Date(`${w.date}T00:00:00`)); // all-day = local midnight
const VIEW_DAYS = { day: 1, '3day': 3, week: 7 };
const VIEW_LABEL = { day: 'Day', '3day': '3 days', week: 'Week', month: 'Month' };

// Pure helpers, exported for the self-check.
function viewRange(view, anchor) {
  if (view === 'month') {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const gridStart = addDays(first, -first.getDay());
    return [gridStart, addDays(gridStart, 42)];
  }
  return [anchor, addDays(anchor, VIEW_DAYS[view] || 1)];
}
// One entry per event; an event on several calendars (same title and start) keeps every owner.
function mergeEvents(perCalendar) {
  const m = new Map();
  perCalendar.forEach((evs, cal) => evs.forEach(ev => {
    const k = `${ev.summary}|${ev.start.dateTime || ev.start.date}`;
    if (m.has(k)) { if (!m.get(k).cals.includes(cal)) m.get(k).cals.push(cal); }
    else m.set(k, { ...ev, k, cals: [cal], s: parseWhen(ev.start), e: parseWhen(ev.end), allDay: !ev.start.dateTime });
  }));
  return [...m.values()];
}
const eventsOn = (events, day) => {
  const next = addDays(day, 1);
  return events.filter(ev => ev.s < next && ev.e > day).sort((a, b) => (b.allDay - a.allDay) || (a.s - b.s));
};
// "9 – 10:30 AM": minutes only when not on the hour; the AM/PM shows once when both ends share it.
function timeRange(s, e, lang) {
  const parts = d => new Intl.DateTimeFormat(lang, d.getMinutes() ? { hour: 'numeric', minute: '2-digit' } : { hour: 'numeric' }).formatToParts(d);
  const a = parts(s), b = parts(e), period = p => p.find(x => x.type === 'dayPeriod')?.value;
  const join = p => p.map(x => x.value).join('').trim();
  const start = period(a) && period(a) === period(b) ? join(a.filter(x => x.type !== 'dayPeriod')) : join(a);
  return `${start} – ${join(b)}`;
}
const plainText = html => (html ? new DOMParser().parseFromString(html, 'text/html').body.textContent : '');

class FamilyCalendarCard extends HTMLElement {
  setConfig(c) {
    if (!c.calendars?.length) throw new Error('family-calendar-card: calendars is required');
    this._c = { views: ['day', 'week', 'month'], default_view: 'day', ...c };
    this._hidden = new Set();
    this._reset();
  }
  getCardSize() { return 10; }
  _reset() { this._view = this._c.default_view; this._anchor = startOfDay(new Date()); this._sel = null; this._open = null; }

  set hass(h) { const first = !this._hass; this._hass = h; if (first) { this._skeleton(); this._load(); } }
  connectedCallback() { this._poll = setInterval(() => this._tick(), 300000); }
  disconnectedCallback() { clearInterval(this._poll); clearTimeout(this._idle); clearTimeout(this._collapse); }

  _tick() { // every 5 min: refresh, and roll over to the new day when idle on the default view
    if (this._view === this._c.default_view && ymd(this._anchor) !== ymd(new Date())) this._anchor = startOfDay(new Date());
    this._load();
  }
  _touched() { // back to the default view after 2 minutes without a touch
    clearTimeout(this._idle);
    this._idle = setTimeout(() => { this._reset(); this._load(); }, 120000);
  }

  async _load() {
    if (!this._hass) return;
    const [s, e] = viewRange(this._view, this._anchor), key = `${this._view}|${s.toISOString()}`;
    this._key = key;
    const q = `start=${encodeURIComponent(s.toISOString())}&end=${encodeURIComponent(e.toISOString())}`;
    const per = await Promise.all(this._c.calendars.map(cal =>
      this._hass.callApi('GET', `calendars/${cal.entity}?${q}`).catch(err => { console.warn('family-calendar-card', cal.entity, err); return []; })));
    if (key !== this._key) return; // a newer request replaced this one
    this._events = mergeEvents(per);
    this._render();
  }

  _skeleton() {
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${BASE_CSS}
      ha-card { height: 100%; display: flex; flex-direction: column; overflow: hidden; border-radius: 28px;
                background: var(--card-bg); color: ${md('on-surface', '--primary-text-color')}; }
      .bar { display: flex; align-items: center; gap: var(--row-gap); min-height: 72px; padding: var(--pad) var(--pad) 16px; flex-wrap: wrap; } /* same height as the tabs */
      .title { flex: 1; font-size: 32px; font-weight: 500; min-width: 200px; }
      .seg { display: flex; border-radius: 36px; overflow: hidden; border: 1px solid ${md('outline', '--divider-color')}; }
      .seg button { min-height: 64px; min-width: 96px; padding: 0 16px; font-size: 24px; }
      .seg button.on { background: ${md('secondary-container', '--primary-color')}; color: ${md('on-secondary-container', '--text-primary-color')}; }
      .icon { min-width: 64px; min-height: 64px; border-radius: 32px; font-size: 28px; background: var(--row-bg); }
      .today { padding: 0 20px; }
      .chips { display: flex; gap: var(--row-gap); padding: 0 var(--pad) 16px; flex-wrap: wrap; } .chips:empty { display: none; }
      .chip { display: flex; align-items: center; gap: 10px; min-height: 64px; padding: 0 20px 0 8px; border-radius: 32px; font-size: 24px;
              border: 1px solid ${md('outline-variant', '--divider-color')}; }
      .chip.off { opacity: 0.45; }
      .body { flex: 1; overflow: auto; padding: 0 var(--pad) var(--pad); }
      .day { font-size: 24px; font-weight: 500; color: ${md('primary', '--primary-color')}; margin: 16px 4px var(--row-gap); }
      .day:first-child { margin-top: 0; }
      .none { font-size: 24px; color: var(--muted); padding: 12px 4px; }
      .ev { border-radius: 20px; margin-bottom: var(--row-gap); background: var(--row-bg); overflow: hidden; }
      .ev > button { display: flex; align-items: center; gap: 16px; width: 100%; min-height: 88px; padding: 12px 20px; text-align: left; box-sizing: border-box; }
      .when { flex: none; width: 172px; font-size: 22px; white-space: nowrap; font-variant-numeric: tabular-nums; color: var(--muted); }
      .what { flex: 1; min-width: 0; font-size: 26px; font-weight: 500; line-height: 1.25; }
      .avs { display: flex; flex: none; } .avs .av + .av { margin-left: -16px; }
      .more { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 300ms var(--ease); }
      .ev.open .more { grid-template-rows: 1fr; }
      .more > div { overflow: hidden; }
      .more p { margin: 0 20px 12px 92px; font-size: 22px; white-space: pre-line; color: var(--muted); } /* lines up with the time */
      .more p:first-child { margin-top: 4px; } .more p:last-child { margin-bottom: 20px; }
      .grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
      .grid .dow { text-align: center; font-size: 22px; color: ${md('on-surface-variant', '--secondary-text-color')}; padding: 8px 0; }
      .cell { min-height: 88px; border-radius: 16px; display: flex; flex-direction: column; align-items: center; gap: 6px; padding-top: 8px; font-size: 24px; }
      .cell.out { opacity: 0.4; }
      .cell.now span:first-child { background: ${md('primary', '--primary-color')}; color: ${md('on-primary', '--text-primary-color')}; border-radius: 20px; padding: 0 10px; }
      .cell.sel { background: ${md('secondary-container', '--secondary-background-color')}; }
      .dots { display: flex; gap: 4px; flex-wrap: wrap; justify-content: center; max-width: 64px; }
      .dot { display: inline-block; width: 10px; height: 10px; border-radius: 5px; }
    </style><ha-card><div class="bar"></div><div class="chips"></div><div class="body"></div></ha-card>`;
    root.addEventListener('click', e => this._click(e));
  }

  _click(e) {
    this._touched();
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const { act, v } = t.dataset;
    if (act === 'view') { this._view = v; this._sel = null; this._open = null; this._load(); }
    else if (act === 'step') { this._step(+v); this._load(); }
    else if (act === 'today') { this._anchor = startOfDay(new Date()); this._sel = null; this._load(); }
    else if (act === 'chip') { const i = +v; this._hidden.has(i) ? this._hidden.delete(i) : this._hidden.add(i); this._render(); }
    else if (act === 'day') { this._sel = v; this._open = null; this._render(); }
    else if (act === 'ev') this._toggle(v);
  }
  _step(n) {
    if (this._view === 'month') this._anchor = new Date(this._anchor.getFullYear(), this._anchor.getMonth() + n, 1);
    else this._anchor = addDays(this._anchor, n * VIEW_DAYS[this._view]);
    this._sel = null; this._open = null;
  }
  // Accordion: one open event at a time, toggled in place so the expand animates; auto-collapse after 60 s.
  _toggle(k) {
    this._open = this._open === k ? null : k;
    this.shadowRoot.querySelectorAll('.ev').forEach(el => el.classList.toggle('open', el.dataset.k === this._open));
    clearTimeout(this._collapse);
    if (this._open) this._collapse = setTimeout(() => this._toggle(this._open), 60000);
  }

  _render() {
    const root = this.shadowRoot, c = this._c, cals = c.calendars;
    const visible = (this._events || []).filter(ev => ev.cals.some(i => !this._hidden.has(i)));
    if (c.simple) { // just today's list: title only, no arrows, view buttons or chips
      root.querySelector('.bar').innerHTML = `<div class="title">${esc(this._title())}</div>`;
      root.querySelector('.chips').innerHTML = '';
      root.querySelector('.body').innerHTML = this._days(visible);
      return;
    }
    root.querySelector('.bar').innerHTML = `
      <div class="title">${esc(this._title())}</div>
      <button class="icon" data-act="step" data-v="-1" aria-label="Previous">‹</button>
      <button class="icon today" data-act="today">Today</button>
      <button class="icon" data-act="step" data-v="1" aria-label="Next">›</button>
      ${c.views.length > 1 ? `<div class="seg">${c.views.map(v => `<button data-act="view" data-v="${v}" class="${v === this._view ? 'on' : ''}">${VIEW_LABEL[v]}</button>`).join('')}</div>` : ''}`;
    root.querySelector('.chips').innerHTML = cals.length > 1 ? cals.map((cal, i) =>
      `<button class="chip ${this._hidden.has(i) ? 'off' : ''}" data-act="chip" data-v="${i}">${avatar(cal, 48)}${esc(cal.name)}</button>`).join('') : '';
    root.querySelector('.body').innerHTML = this._view === 'month' ? this._month(visible) : this._days(visible);
  }

  _title() {
    const a = this._anchor;
    if (this._view === 'month') return a.toLocaleDateString(LANG(), { month: 'long', year: 'numeric' });
    if (this._view === 'day') return ymd(a) === ymd(new Date()) ? 'Today' : a.toLocaleDateString(LANG(), { weekday: 'long', month: 'long', day: 'numeric' });
    const end = addDays(a, VIEW_DAYS[this._view] - 1);
    return new Intl.DateTimeFormat(LANG(), { month: 'short', day: 'numeric' }).formatRange(a, end); // "Dec 23 – 29" fits beside the buttons
  }

  _days(events) {
    const n = VIEW_DAYS[this._view];
    return Array.from({ length: n }, (_, i) => addDays(this._anchor, i)).map(d =>
      `${n > 1 ? `<div class="day">${esc(d.toLocaleDateString(LANG(), { weekday: 'long', month: 'short', day: 'numeric' }))}</div>` : ''}${this._list(eventsOn(events, d))}`).join('');
  }

  _list(evs) {
    if (!evs.length) return '<div class="none">Nothing scheduled</div>';
    const cals = this._c.calendars;
    return evs.map(ev => {
      const owners = ev.cals.map(i => cals[i]);
      const range = ev.allDay ? 'All day' : timeRange(ev.s, ev.e, LANG());
      const desc = plainText(ev.description).trim();
      return `<div class="ev ${ev.k === this._open ? 'open' : ''}" data-k="${esc(ev.k)}">
        <button data-act="ev" data-v="${esc(ev.k)}" aria-expanded="${ev.k === this._open}">
          <span class="avs">${owners.map(o => avatar(o, 56)).join('')}</span>
          <span class="when">${esc(range)}</span>
          <span class="what">${esc(ev.summary || '(No title)')}</span>
        </button>
        <div class="more"><div>
          <p>${esc(owners.map(o => o.name).join(', '))}</p>
          ${ev.location ? `<p>${esc(ev.location)}</p>` : ''}
          ${desc ? `<p>${esc(desc)}</p>` : ''}
        </div></div></div>`;
    }).join('');
  }

  _month(events) {
    const [start] = viewRange('month', this._anchor), month = this._anchor.getMonth(), today = ymd(new Date());
    const sel = this._sel || (new Date().getMonth() === month ? today : null);
    const dow = Array.from({ length: 7 }, (_, i) => addDays(start, i).toLocaleDateString(LANG(), { weekday: 'narrow' }));
    const cells = Array.from({ length: 42 }, (_, i) => {
      const d = addDays(start, i), key = ymd(d), evs = eventsOn(events, d);
      const dots = evs.slice(0, 6).map(ev => `<span class="dot" style="background:${this._c.calendars[ev.cals[0]].color}"></span>`).join('');
      return `<button class="cell ${d.getMonth() !== month ? 'out' : ''} ${key === today ? 'now' : ''} ${key === sel ? 'sel' : ''}" data-act="day" data-v="${key}">
        <span>${d.getDate()}</span><span class="dots">${dots}</span></button>`;
    }).join('');
    const list = sel ? `<div class="day">${esc(new Date(`${sel}T00:00:00`).toLocaleDateString(LANG(), { weekday: 'long', month: 'long', day: 'numeric' }))}</div>${this._list(eventsOn(events, new Date(`${sel}T00:00:00`)))}` : '';
    return `<div class="grid">${dow.map(x => `<div class="dow">${esc(x)}</div>`).join('')}${cells}</div>${list}`;
  }
}

/* ---------------- Chore card: one kid's ChoreOps chores for today, stars and savings goal ---------------- */
// Claimed = waiting for ChoreOps' midnight auto-approval: shown as done (points counted), with Undo until then.
const CHORE_PENDING = ['claimed', 'claimed_in_part'];
const CHORE_DONE = ['approved', 'completed', 'approved_in_part', 'completed_in_part', 'completed_by_other'];
// Reads ChoreOps' per-kid dashboard helper (matched by name), as its dashboard templates do. Pure, exported for the self-check.
// Points as ChoreOps' "Dashboard points precision" option shows them (same rules as its own dashboard templates).
function fmtPoints(v, precision) {
  // Python rounds halves to even (2.5 -> 2), so match it or a 0.25-point chore could show differently than in ChoreOps.
  const even = (x, d) => { const m = 10 ** d, y = x * m, r = Math.round(y); return (Math.abs(y % 1) === 0.5 && r % 2 ? r - 1 : r) / m; };
  v = even(+v || 0, 2);
  if (precision === 'fixed_1') return even(v, 1).toFixed(1);
  if (precision === 'fixed_2') return v.toFixed(2);
  if (precision === 'adaptive') return String(v); // 3, 2.5 or 2.25
  return String(even(v, 0)); // fixed_0, ChoreOps' default
}
// "Locked" is a dashboard status for today only: ChoreOps has no per-chore field for it, so Lock and Unlock write a
// logbook line on the chore's sensor and every screen follows today's lines live. ChoreOps' due date is never touched.
const LOCK_MSG = 'locked for today (Family Hub)', UNLOCK_MSG = 'unlocked (Family Hub)';
// Latest Lock/Unlock line per chore sensor wins. Pure, exported for the self-check.
function lockedFrom(events) {
  const out = new Set();
  [...events].sort((a, b) => a.when - b.when).forEach(e => (e.message === LOCK_MSG ? out.add(e.entity_id) : e.message === UNLOCK_MSG && out.delete(e.entity_id)));
  return out;
}
function choreData(states, names, locked = new Set()) {
  const want = names.map(n => String(n).toLowerCase());
  const helper = Object.values(states).find(s => s.attributes.purpose === 'purpose_dashboard_helper'
    && want.includes(String(s.attributes.user_name).toLowerCase()));
  if (!helper) return null;
  const a = helper.attributes;
  const rows = [...(a.chores || []), ...((a.dashboard_helpers || {}).chore_helper_eids || []).flatMap(e => states[e]?.attributes.chores || [])];
  const prec = String((a.dashboard_config || {}).points_precision || 'fixed_0').toLowerCase();
  const chores = rows.filter(r => r.primary_group === 'today' || r.state === 'overdue' || locked.has(r.eid)).map(r => {
    const at = states[r.eid]?.attributes || {};
    return { eid: r.eid, name: r.name, icon: at.icon || 'mdi:checkbox-marked-circle-outline', points: fmtPoints(at.default_points, prec),
             done: CHORE_DONE.includes(r.state) || CHORE_PENDING.includes(r.state),
             undo: CHORE_PENDING.includes(r.state) ? at.disapprove_button_eid || null : null, locked: locked.has(r.eid) && !CHORE_DONE.includes(r.state), button: at.can_claim ? at.claim_button_eid : null,
             lock: !CHORE_DONE.includes(r.state) }; // a claimed (pending) chore may be locked: its claim is undone first
  }).map(ch => (ch.locked ? { ...ch, done: false, undo: null, button: null, lock: false } : ch)); // keep ChoreOps' order: rows don't jump when done
  const pointsEid = (a.core_sensors || {}).points_eid;
  const pts = states[pointsEid];
  const value = +pts?.state || 0; // ChoreOps' own total (the Manage page edits this one)
  const pending = rows.filter(r => CHORE_PENDING.includes(r.state)).reduce((t, r) => t + (+states[r.eid]?.attributes.default_points || 0), 0);
  const shown = value + pending, points = fmtPoints(shown, prec);
  // Savings goal: the kid's most expensive ChoreOps reward.
  const goal = (a.rewards || []).reduce((g, r) => (+r.cost > +(g?.cost || 0) ? r : g), null);
  // Icon and name chosen in ChoreOps' points settings; with no icon set, ChoreOps' own default is a star.
  return { user: a.user_name, eids: rows.map(r => r.eid).filter(Boolean), value, shown, points, prec, icon: pts?.attributes.icon || 'mdi:star', unit: pts?.attributes.unit_of_measurement || 'Points', chores, goal: goal && { name: goal.name, cost: +goal.cost } };
}

class FamilyChoreCard extends HTMLElement {
  setConfig(c) { this._c = c; }
  getCardSize() { return 8; }
  set hass(h) {
    this._hass = h;
    const d = choreData(h.states, [this._c.name, this._c.slug], this._locks);
    const day = ymd(new Date());
    if (d) this._watchLocks(`${day}|${d.eids.join()}`, d.eids);
    const sig = JSON.stringify(d);
    if (sig === this._sig) return;
    this._sig = sig; this._d = d;
    if (!this._party) this._render(); // re-render after the celebration ends
  }
  _render() {
    if (!this.shadowRoot) {
      this.toggleAttribute('lock', !!this._c.lock); // inside an adult's tabs: just the rows, with Lock
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.addEventListener('click', e => {
        if (e.target.closest('.bank')) return this._showBank(true);
        if (e.target.classList.contains('scrim') || e.target.closest('.close')) return this._showBank(false);
        const b = e.target.closest('button[data-i]');
        if (b) (b.classList.contains('undo') ? this._undo : b.classList.contains('lock') ? this._lock : this._done).call(this, +b.dataset.i, b);
      });
    }
    const c = this._c, d = this._d, icon = esc(d?.icon || 'mdi:star');
    const p = { name: c.name, picture: c.picture, color: c.color };
    const pct = d?.goal ? Math.min(100, Math.round(d.shown / d.goal.cost * 100)) : 0;
    // Piggy bank: MDI's filled pig over its outline, revealed from the bottom by the share of the goal (no numbers).
    // The pig spans y 2..21 of the icon's 24-unit box, so the reveal maps 0..100% onto that band.
    const inset = p => `inset(${((2 + 19 * (1 - p / 100)) / 24 * 100).toFixed(1)}% 0 0 0)`;
    const pig = d?.goal ? `<span class="pig" role="img" aria-label="${pct}% of ${esc(d.goal.name)}"><ha-icon icon="mdi:piggy-bank-outline"></ha-icon>
        <ha-icon class="fill" icon="mdi:piggy-bank" style="clip-path:${inset(this._pct ?? 0)}"></ha-icon></span>` : '';
    const total = `<span class="stars" aria-label="${esc(d?.unit || '')}"><ha-icon icon="${icon}"></ha-icon>${d ? d.points : '–'}</span>`;
    // The kid's bank sheet. Re-rendered with the card (so the total stays live); its content comes later.
    const bank = `<div class="scrim" ${this._bankOpen ? '' : 'hidden'}><div class="sheet"><button class="close" aria-label="Close">×</button>
      <div class="top">${avatar(p, 96)}<div class="who"><div class="n">${esc(c.name)}</div>
        <div class="goal">${d?.goal ? `Saving for <b>${esc(d.goal.name)}</b>` : 'Add a reward in ChoreOps to set a goal.'}</div></div>${total}</div>
      ${pigSvg(d?.goal, d?.goal ? Math.min(1, d.shown / d.goal.cost) : 0, v => fmtPoints(v, d.prec), `<ha-icon icon="${icon}"></ha-icon>`)}</div></div>`;
    const body = !d ? `<div class="empty">Add ${esc(c.name)} as a user in ChoreOps to see chores here.</div>`
      : !d.chores.length ? `<div class="empty">No chores today 🎉</div>`
      : d.chores.map((ch, i) => `<div class="row ${ch.done ? 'done' : ch.locked ? 'locked' : ''}">
          <ha-icon icon="${esc(ch.icon)}"></ha-icon><span class="n">${esc(ch.name)}</span>
          ${ch.done || ch.locked ? '' : `<span class="pts">+${ch.points} <ha-icon icon="${icon}"></ha-icon></span>`}
          ${ch.undo ? `<button class="check on undo" data-i="${i}" aria-label="Done, tap to undo"><ha-icon icon="mdi:check"></ha-icon></button>`
            : ch.done ? '<span class="check on" role="img" aria-label="Done"><ha-icon icon="mdi:check"></ha-icon></span>'
            : !c.lock && ch.button ? `<button class="check" data-i="${i}" aria-label="Done"><ha-icon icon="mdi:check"></ha-icon></button>` : ''}
          ${!c.lock ? '' : ch.locked ? `<button class="lock" data-i="${i}">Unlock</button>` : ch.lock ? `<button class="lock" data-i="${i}">Lock</button>` : ''}
        </div>`).join('');
    this.shadowRoot.innerHTML = `<style>${BASE_CSS}${SHEET_CSS}
      ha-card { height: 100%; box-sizing: border-box; overflow: auto; border-radius: 28px; padding: var(--pad); background: var(--card-bg); }
      .head { display: flex; align-items: center; gap: 16px; font-size: 32px; font-weight: 500; margin-bottom: 16px; }
      .stars { display: flex; align-items: center; gap: 6px; font-size: 36px; color: ${md('tertiary', '--accent-color')}; }
      .stars ha-icon { --mdc-icon-size: 40px; }
      .head .n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .bank { display: flex; align-items: center; gap: 12px; padding: 4px 20px 4px 12px; border-radius: 40px;
              border: 2px solid ${md('outline', '--divider-color')}; }
      .bank:active { background: var(--row-bg); }
      .sheet .top { display: flex; align-items: center; gap: 20px; font-size: 44px; font-weight: 500; padding-right: 80px; }
      .pigwrap { position: relative; margin-top: 32px; padding-left: 140px; }
      .bigpig { display: block; width: 100%; height: auto; overflow: visible; }
      .scale { position: absolute; left: 0; top: 0; bottom: 0; width: 128px; }
      .scale .lbl { position: absolute; right: 0; transform: translateY(-50%); display: flex; align-items: center; gap: 4px;
                    font-size: 26px; line-height: 1; color: var(--muted); --mdc-icon-size: 28px; }
      .scale .lbl ha-icon { color: ${md('tertiary', '--accent-color')}; }
      .bigpig .outline > *, .bigpig .tick { fill: none; stroke: ${md('on-surface-variant', '--secondary-text-color')}; stroke-width: 8; stroke-linecap: round; stroke-linejoin: round; }
      .bigpig .tick { stroke-width: 3; stroke: ${md('outline', '--divider-color')}; } .bigpig .outline .dot { fill: ${md('on-surface-variant', '--secondary-text-color')}; stroke: none; }
      .bigpig .bill { fill: ${md('tertiary-container', '--accent-color')}; stroke: ${md('tertiary', '--accent-color')}; stroke-width: 3; }
      .bigpig .bill-in { fill: none; stroke: ${md('tertiary', '--accent-color')}; stroke-width: 3; }
      .bigpig .coin { fill: ${md('surface-container-highest', '--secondary-background-color')}; stroke: ${md('outline', '--divider-color')}; stroke-width: 3; }
      .bigpig .coin-in { fill: none; stroke: ${md('outline', '--divider-color')}; stroke-width: 2; stroke-dasharray: 3 3; }
      .sheet .goal { font-size: 32px; font-weight: 400; color: var(--muted); margin-top: 4px; } .sheet .goal b { font-weight: 500; color: ${md('on-surface', '--primary-text-color')}; }
      .sheet .top .who { flex: 1; min-width: 0; }
      .sheet .top .stars { font-size: 48px; } .sheet .top .stars ha-icon { --mdc-icon-size: 52px; }
      .pig { position: relative; flex: none; width: 80px; height: 80px; --mdc-icon-size: 80px; }
      .pig ha-icon { position: absolute; inset: 0; display: block; color: var(--muted); }
      .pig .fill { color: ${md('tertiary', '--accent-color')}; transition: clip-path 2500ms var(--ease); }
      ha-card { display: block; container-type: inline-size; }
      .row { position: relative; display: flex; align-items: center; gap: 16px; min-height: 80px; padding: 8px 8px 8px 20px; box-sizing: border-box;
             margin-bottom: var(--row-gap); border-radius: 20px; font-size: 26px; font-weight: 500; background: var(--row-bg); }
      .row > ha-icon { flex: none; --mdc-icon-size: 44px; color: ${md('primary', '--primary-color')}; }
      .row .n { flex: 1; min-width: 0; }
      .pts { display: flex; align-items: center; gap: 4px; padding-right: 12px; font-size: 22px; font-weight: 400; white-space: nowrap; color: var(--muted); }
      .pts ha-icon { --mdc-icon-size: 26px; color: ${md('tertiary', '--accent-color')}; }
      .row button { flex: none; min-width: 112px; min-height: 64px; border-radius: 32px; font-size: 26px; font-weight: 500;
                    background: ${md('primary', '--primary-color')}; color: ${md('on-primary', '--text-primary-color')}; }
      /* One round check per chore: outlined = ready to tap, filled green = done. While ChoreOps' midnight approval is pending, tapping the filled one undoes it. */
      .row .check { flex: none; box-sizing: border-box; width: 64px; min-width: 64px; height: 64px; padding: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center;
                    --mdc-icon-size: 40px; background: none; border: 3px solid ${md('primary', '--primary-color')}; color: ${md('primary', '--primary-color')}; }
      .row .check.on { border-color: var(--success-color, var(--green-color)); background: var(--success-color, var(--green-color)); color: white; } /* M3 has no green; HA's success color */
      .row.done > ha-icon { color: var(--success-color, var(--green-color)); }
      .row button.lock { background: ${md('secondary-container', '--secondary-background-color')}; color: ${md('on-secondary-container', '--primary-text-color')}; }
      :host([lock]) ha-card { padding: 0; background: none; overflow: visible; } :host([lock]) .head { display: none; }
      .row.locked { opacity: 0.55; } .row.locked .n { text-decoration: line-through; }
      .empty { font-size: 24px; padding: 12px 4px; color: var(--muted); }
      .row.nope { animation: nope 400ms; } @keyframes nope { 25% { transform: translateX(-8px); } 75% { transform: translateX(8px); } }
      .party { animation: bounce 600ms var(--ease); z-index: 1; }
      @keyframes bounce { 30% { transform: scale(1.08); } 60% { transform: scale(0.97); } }
      /* Celebration layer: outside ha-card (whose containment would clip it), in screen coordinates. */
      .fx { position: fixed; inset: 0; z-index: 5; pointer-events: none; overflow: hidden; }
      .fx > * { position: absolute; color: ${md('tertiary', '--accent-color')}; }
      @container (max-width: 560px) { /* half-width Overview card: shrink the header so it stays on one line */
        .head { gap: 12px; font-size: 28px; } .head .av { width: 56px !important; height: 56px !important; font-size: 22px !important; }
        .pig { width: 64px; height: 64px; --mdc-icon-size: 64px; }
        .stars { font-size: 30px; gap: 4px; } .stars ha-icon { --mdc-icon-size: 32px; }
        .row { gap: 12px; padding-left: 16px; } .row > ha-icon { --mdc-icon-size: 40px; } .row button.lock { min-width: 120px; }
        .row .check { width: 56px; min-width: 56px; height: 56px; min-height: 56px; --mdc-icon-size: 34px; } }
      @media (prefers-reduced-motion: reduce) { .party { animation: none; } }
    </style><ha-card>
      <div class="head">${avatar(p, 64)}<span class="n">${esc(c.name)}</span><button class="bank" aria-label="${esc(c.name)}'s bank">${pig}${total}</button></div>
      ${body}
    </ha-card>${bank}<div class="fx"></div>`;
    // Re-render starts the pig at its old level, then it fills slowly to the new one.
    const fill = this.shadowRoot.querySelector('.pig .fill');
    if (fill) requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.clipPath = inset(pct); }));
    this._pct = pct;
  }
  _showBank(open) {
    this._bankOpen = open;
    clearTimeout(this._bankT);
    if (open) this._bankT = setTimeout(() => this._showBank(false), 120000); // don't leave it up on the hub
    this.shadowRoot.querySelector('.scrim').hidden = !open;
    const lvl = open && this.shadowRoot.querySelector('.bigpig .level'); // fill slowly from empty each time it opens
    if (lvl) lvl.animate([{ transform: `translateY(${PIG_BOTTOM}px)` }, { transform: lvl.style.transform }], { duration: 2500, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  }
  _done(i, btn) {
    const ch = this._d.chores[i];
    if (!ch?.button || this._party) return;
    const row = btn.closest('.row');
    btn.disabled = true;
    this._hass.callService('button', 'press', { entity_id: ch.button }).then(() => this._celebrate(row, ch), err => {
      console.error('family-chore-card: claim failed', err); // e.g. ChoreOps refuses the Hub user (see Kiosk mode)
      btn.disabled = false; row.classList.add('nope'); setTimeout(() => row.classList.remove('nope'), 400);
    });
  }
  // Follows today's Lock/Unlock lines live, including ones made on another screen. Re-subscribes at midnight or when chores change.
  _watchLocks(key, eids) {
    if (key === this._lockKey) return;
    this._lockKey = key;
    this._unwatchLocks();
    const events = [];
    this._lockSub = this._hass.connection.subscribeMessage(msg => {
      events.push(...(msg.events || []).filter(e => e.message === LOCK_MSG || e.message === UNLOCK_MSG));
      this._locks = lockedFrom(events);
      this._sig = null; this.hass = this._hass;
    }, { type: 'logbook/event_stream', start_time: startOfDay(new Date()).toISOString(), entity_ids: eids });
    this._lockSub.catch(err => console.error('family-chore-card: logbook stream failed', err));
  }
  _unwatchLocks() { if (this._lockSub) this._lockSub.then(u => u()).catch(() => {}); this._lockSub = null; }
  disconnectedCallback() { this._unwatchLocks(); this._lockKey = null; }
  // Undo a claim before the midnight approval: ChoreOps' disapprove button, which removes the kid's own claim (Kiosk mode lets the Hub do it).
  _undo(i, btn) {
    const ch = this._d.chores[i];
    if (!ch?.undo || btn.disabled) return;
    btn.disabled = true;
    this._hass.callService('button', 'press', { entity_id: ch.undo }).catch(err => {
      console.error('family-chore-card: undo failed', err);
      btn.disabled = false; const row = btn.closest('.row'); row.classList.add('nope'); setTimeout(() => row.classList.remove('nope'), 400);
    });
  }
  // Lock undoes a pending claim first, so ChoreOps just sees the chore as not done.
  async _lock(i, btn) {
    const ch = this._d.chores[i];
    if (!ch || btn.disabled) return;
    btn.disabled = true;
    try {
      if (ch.undo) await this._hass.callService('button', 'press', { entity_id: ch.undo });
      await this._hass.callService('logbook', 'log', { name: 'Family Hub', message: ch.locked ? UNLOCK_MSG : LOCK_MSG, entity_id: ch.eid });
    } catch (err) {
      console.error('family-chore-card: lock failed', err);
      btn.disabled = false; const row = btn.closest('.row'); row.classList.add('nope'); setTimeout(() => row.classList.remove('nope'), 400);
    }
  }
  // Burst at the check, then the row's points icon flies into the total, like a deposit, with a smaller burst there.
  _celebrate(row, ch) {
    const fx = this.shadowRoot.querySelector('.fx'), icon = esc(this._d.icon), total = this.shadowRoot.querySelector('.head .stars');
    const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const put = (html, x, y, size) => {
      fx.insertAdjacentHTML('beforeend', html);
      const el = fx.lastElementChild;
      Object.assign(el.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px` });
      el.style.setProperty('--mdc-icon-size', `${size}px`);
      return el;
    };
    const spray = (x, y, n, reach, size) => { for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI + Math.random() * 0.4, r = reach * (0.7 + Math.random() * 0.5);
      put(`<ha-icon icon="${icon}"></ha-icon>`, x, y, size).animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1 }, { opacity: 1, offset: 0.7 },
        { transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) scale(0.5) rotate(200deg)`, opacity: 0 }],
      { duration: 1000, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'forwards' });
    } };
    const [x0, y0] = mid(row.querySelector('.check') || row);
    row.classList.add('party', 'done'); row.querySelector('.check')?.classList.add('on'); // done look now; the real state renders after
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      spray(x0, y0, 14, 260, 64);
      if (total) {
        // The row's points icon lifts off into the total while the row's number fades out.
        const pts = row.querySelector('.pts'), from = pts?.querySelector('ha-icon') || row.querySelector('.check') || row;
        const [xs, ys] = mid(from), [x1, y1] = mid(total.querySelector('ha-icon') || total), dx = x1 - xs, dy = y1 - ys;
        pts?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, delay: 250, fill: 'forwards' });
        const star = put(`<ha-icon icon="${icon}"></ha-icon>`, xs, ys, 52);
        star.animate([ // arcs up and over on its way to the total
          { transform: 'translate(0, 0) scale(0.5)' },
          { transform: `translate(${dx * 0.4}px, ${dy * 0.6 - 140}px) scale(1.4)`, offset: 0.5 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.6)` }],
        { duration: 900, delay: 250, easing: 'cubic-bezier(0.5, 0, 0.6, 1)', fill: 'both' }).finished.then(() => {
          star.remove();
          spray(x1, y1, 10, 90, 32);
          total.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 450, easing: 'ease-out' });
        });
      }
    }
    this._party = setTimeout(() => { this._party = null; this._render(); }, 2200);
  }
}

if (typeof customElements !== 'undefined') {
  customElements.define('ll-strategy-dashboard-family-hub', FamilyHubStrategy);
  customElements.define('family-hub-view', FamilyHubView);
  customElements.define('family-hub-tabs', FamilyHubTabs);
  customElements.define('family-calendar-card', FamilyCalendarCard);
  customElements.define('family-chore-card', FamilyChoreCard);
  customElements.define('family-skip-page', FamilySkipPage);
}
if (typeof module !== 'undefined') module.exports = { FamilyHubStrategy, viewRange, mergeEvents, eventsOn, choreData, lockedFrom, fmtPoints, moonPhase, moonSvg, moonTimes, timeRange };
