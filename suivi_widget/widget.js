// Suivi des deux notes structurées (SG Phoenix Schneider/Danone, Barclays Phoenix Euro Stoxx 50 / S&P 500 / SMI).
// Niveaux initiaux: Barclays = KID, SG = recalculés depuis les cours Yahoo (à confirmer sur l'avis d'opéré).
const NOMINAL = 100000, API = "https://query1.finance.yahoo.com/v8/finance/chart/";
const obs = s => s.split(" ").map(x => { const [d, b] = x.split(":"); return { d, b: b ? +b : null }; });
const PRODUCTS = [
  { k: "sg", short: "SG", tag: "SG", title: "SG Schneider/Danone", cpn: 2.5, cb: 60, kb: 60,
    under: [{ n: "Schneider", s: "Schneider", sym: "SU.PA", ini: 247.0818 }, { n: "Danone", s: "Danone", sym: "BN.PA", ini: 58.76 }],
    obs: obs("2027-01-27 2027-04-27 2027-07-27 2027-10-27:100 2028-01-27:95 2028-04-27:90 2028-07-27:85 2028-10-27:85 2029-01-29:85 2029-04-27:85 2029-07-27:85 2029-10-29:85 2030-01-28:85 2030-04-29:85 2030-07-29:85 2030-10-28:85 2031-01-27:85 2031-04-28:85 2031-07-28:85 2031-10-27") },
  { k: "bx", short: "Barclays", tag: "Barc.", title: "Barclays 3 indices", cpn: 3.16, cb: 75, kb: 50,
    under: [{ n: "Euro Stoxx 50", s: "Stoxx", sym: "^STOXX50E", ini: 6221.55 }, { n: "S&P 500", s: "S&P", sym: "^GSPC", ini: 7354.02 }, { n: "SMI", s: "SMI", sym: "^SSMI", ini: 14172.71 }],
    obs: obs("2026-12-28 2027-06-28:100 2027-12-27:95 2028-06-26:90 2028-12-27:85 2029-06-26:85 2029-12-27:85 2030-06-26:85 2030-12-27:85 2031-06-26:85") }];
const GAP = 15;   // points au-dessus de la barrière de coupon: zone verte
const P = (light, dark) => ({ light, dark });
const GROUND = P("#FFFFFF", "#15181F"), INK = P("#14181F", "#F2F4F8"), GRAY = P("#14181FB3", "#F2F4F8B3"), ACCENT = P("#2F5D8A", "#8DB6E0");
const ZC = [P("#1E7B34", "#5BD67A"), P("#A85200", "#FFB454"), P("#B3261E", "#FF8A80")];
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: ACCENT, color: INK, lineGap: 3, padding: 4, ...FULL };
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const second = (s, font = 13, o = {}) => t(s, font, "regular", { color: GRAY, ...o });
const nf = d => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const f0 = nf(0), f1 = nf(1);
const pct = v => f1.format(v) + " %", eur = v => f0.format(v) + " €";
// from start.js, as it is
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const isoDay = (ms, tz) => { const p = {}; for (const { type, value } of formatOf("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms))) p[type] = value; return p.year + "-" + p.month + "-" + p.day; };
const on = (s, d) => { let c = null; for (const [x, v] of s) if (x <= d) c = v; return c; };   // dernière clôture au plus tard à la date d
const lv = (p, c) => c.map((v, i) => v / p.under[i].ini * 100);

// Ce que disent les cours: niveau du pire, coupons à effet mémoire, rappel ou échéance, valeur si la formule finale s'appliquait.
function sum(p, st) {
  const L = st.last?.[p.k]; if (!L) return null;
  const levels = lv(p, L.c), w = Math.min(...levels), wi = levels.indexOf(w), past = st.past?.[p.k] || {};
  let paid = 0, done = null, fw = null;
  p.obs.forEach((o, i) => { const c = past[o.d]; if (!c || done) return;
    const x = Math.min(...lv(p, c));
    if (x >= p.cb) paid = p.cpn / 100 * NOMINAL * (i + 1);
    if (o.b != null && x >= o.b) done = { d: o.d, call: true };
    else if (i === p.obs.length - 1) { done = { d: o.d, call: false }; fw = x; } });
  const base = fw ?? w, z = done?.call ? 0 : w >= p.cb + GAP ? 0 : w >= p.cb ? 1 : 2;
  return { p, levels, w, wi, z, paid, done, d: L.d, next: done ? null : p.obs.find(o => !past[o.d]),
    marge: (1 - p.cb / w) * 100, value: done?.call || base >= p.kb ? NOMINAL : NOMINAL * base / 100 };
}
const ZW = s => s.done ? (s.done.call ? "Remboursée" : "Échue") : ["Loin des barrières", "Près de la barrière", "Sous la barrière"][s.z];
const nextTxt = (s, ctx) => {
  if (!s.next) return s.done ? sayDay(dayOf(s.done.d), "fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—";
  const n = dayOf(s.next.d) - dayOf(ctx.now, ctx.timeZone);
  return sayDay(dayOf(s.next.d), "fr-FR", { day: "numeric", month: "short" }) + " · " + (n <= 0 ? "aujourd'hui" : n === 1 ? "demain" : "dans " + n + " j");
};
const margeTxt = s => s.done ? ZW(s) : s.marge <= 0 ? "Sous le coupon" : "Coupon à \u2212" + f0.format(s.marge) + " %";

const mark = s => Icon(s.done ? "seal-check" : ["check-circle", "warning", "warning-circle"][s.z], { font: 17, color: ZC[s.z], label: ZW(s) });
const hero = (s, font) => HStack({ spacing: 4, align: "center" }, t(pct(s.w), font, "bold", { color: ZC[s.z], contentTransition: "numericText", accentable: true, minScale: 0.7 }), mark(s));
// L'échelle: 0 à 120 % du niveau initial; trait plein = barrière de coupon, trait fin = 100 %.
const scale = (s, w) => { const x = v => w * Math.min(v, 120) / 120;
  return ZStack({ align: "leading", width: w, height: 12 },
    Capsule({ fill: { color: INK, opacity: 0.15 }, width: w, height: 8 }),
    Capsule({ fill: ZC[s.z], width: Math.max(8, x(s.w)), height: 8 }),
    Rectangle({ fill: GRAY, width: 1, height: 8, offset: { x: x(100), y: 0 } }),
    Rectangle({ fill: INK, width: 2, height: 12, offset: { x: x(s.p.cb) - 1, y: 0 } })); };
const row = (label, value, o = {}) => HStack({ spacing: 8, maxWidth: "infinity" }, second(label, 15, LEFT), t(value, 15, "semibold", { frameAlign: "trailing", ...o }));
const mini = s => VStack({ align: "leading", spacing: 2, ...LEFT }, second(s.p.short + " · " + s.p.under[s.wi].s, 13, { minScale: 0.8 }), hero(s, 28));
const col = (s, w) => VStack({ align: "leading", spacing: 4, width: w },
  t(s.p.short, 15, "semibold"), hero(s, 28), VStack({ align: "leading", spacing: 8 }, second(s.p.under[s.wi].s, 15), second(margeTxt(s), 15)), scale(s, w));
const refresh = () => Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "Actualiser", font: 17, color: GRAY, width: 32, height: 32, frameAlign: "trailing" }));
const block = (s, w, ctx, lvl, corner) => VStack({ align: "leading", spacing: lvl ? 6 : 8, width: w },
  corner ? HStack({ spacing: 8, height: 32, align: "center", maxWidth: "infinity" }, t(s.p.title, 15, "semibold", LEFT), second(sayDay(dayOf(s.d), "fr-FR", { day: "numeric", month: "short" })), refresh()) : t(s.p.title, 15, "semibold", LEFT),
  HStack({ spacing: 12, align: "center" }, hero(s, 28), VStack({ align: "leading", spacing: 8, ...LEFT }, second("Pire : " + s.p.under[s.wi].s, 15), second(ZW(s), 15))),
  scale(s, w),
  lvl ? s.p.under.map((u, i) => HStack({ spacing: 8, maxWidth: "infinity" }, t(u.n, 15, "regular", LEFT), t(pct(s.levels[i]), 15, "semibold", { width: 70, frameAlign: "trailing" }),
    second(f0.format(u.ini * s.p.cb / 100), 15, { width: 60, frameAlign: "trailing" }))) : null,
  row("Coupons encaissés", eur(s.paid), { privacy: true }),
  row("Prochaine", nextTxt(s, ctx)),
  lvl ? row("Valeur indicative", eur(s.value), { privacy: true }) : null,
  lvl > 1 ? row("Barrière de capital", s.p.kb + " %") : null,
  lvl > 1 ? row("Rappel dès", s.next?.b != null ? s.next.b + " %" : "aucun") : null);
const header = (ctx, S) => HStack({ spacing: 8, height: 32, align: "center", maxWidth: "infinity" }, t("Notes structurées", 17, "semibold", LEFT),
  second(sayDay(dayOf(S[0].d), "fr-FR", { day: "numeric", month: "short" })),
  refresh());
const sums = ctx => PRODUCTS.map(p => sum(p, ctx.state));

widget = {
  layout: 2,
  initialState: { last: null, past: null },
  refreshMinutes: 60,
  async load(ctx) {
    const cache = {}, get = sym => cache[sym] ??= (async () => {
      const r = await fetch(API + encodeURIComponent(sym) + "?range=1y&interval=1d", { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) throw new Error("HTTP " + r.status + " for yahoo chart: " + (await r.text()).slice(0, 200));
      const x = (await r.json()).chart.result[0], q = x.indicators.quote[0].close, out = [];
      (x.timestamp || []).forEach((s, i) => { if (q[i] != null) out.push([isoDay(s * 1000, x.meta.exchangeTimezoneName), Math.round(q[i] * 1e4) / 1e4]); });
      if (!out.length) throw new Error("no data for yahoo chart");
      return out; })();
    const last = {}, past = {};
    for (const p of PRODUCTS) {
      const ss = await Promise.all(p.under.map(u => get(u.sym)));
      const d = ss.map(s => s[s.length - 1][0]).reduce((a, b) => (a < b ? a : b));
      last[p.k] = { d, c: ss.map(s => on(s, d)) }; past[p.k] = {};
      for (const o of p.obs) if (o.d <= d) { const c = ss.map(s => on(s, o.d)); if (c.every(v => v != null)) past[p.k][o.d] = c; }
    }
    ctx.state.last = last; ctx.state.past = { ...(ctx.state.past || {}), ...Object.fromEntries(Object.entries(past).map(([k, v]) => [k, { ...(ctx.state.past?.[k] || {}), ...v }])) };
  },
  timeline(ctx) { return midnights(ctx.now); },
  leftOut: { small: ["refresh"], medium: ["refresh"] },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  render(ctx) {
    const f = ctx.family, S = sums(ctx), cw = ctx.width - 40, col2 = { ...root, align: "leading" };
    if (!S[0] || !S[1]) return VStack({ ...col2, align: "center", spacing: 12 }, Icon("chart-line", { font: 28, color: ACCENT, label: "Cours" }), t(ctx.loadError ? "Cours indisponibles" : "Chargement des cours", 17, "semibold", { lineLimit: 2, textAlign: "center" }));
    if (f === "small") return VStack({ ...col2, spacing: 8 }, S.map(mini));
    if (f === "medium") return VStack({ ...col2 }, HStack({ spacing: 16, align: "top", maxWidth: "infinity" }, S.map(s => col(s, (cw - 16) / 2))));
    if (f === "extraWide") return VStack({ ...col2, spacing: 8 }, header(ctx, S), HStack({ spacing: 32, align: "top", maxWidth: "infinity" }, S.map(s => block(s, (cw - 32) / 2, ctx, 2))));
    if (f === "large") return VStack({ ...col2, spacing: 8 }, S.map((s, i) => block(s, cw, ctx, 0, i === 0)));
    return VStack({ ...col2, spacing: 8 }, header(ctx, S), S.map((s, i) => VStack({ align: "leading", padding: { top: i ? 8 : 0 } }, block(s, cw, ctx, 1))));
  },
  lockScreen: {
    circular: ctx => { const S = sums(ctx).filter(Boolean).sort((a, b) => a.marge - b.marge), s = S[0];
      return s ? Gauge({ value: Math.max(0, Math.min(s.w, 120)), min: 0, max: 120, valueLabel: f0.format(s.w), label: s.p.tag, style: "circularCapacity" }) : Icon("chart-line", { font: 20, label: "Notes" }); },
    rectangular: ctx => VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text("Niveau du pire", { font: 15, weight: "semibold", lineLimit: 1 }),
      sums(ctx).map((s, i) => Text(s ? PRODUCTS[i].tag + " " + pct(s.w) : PRODUCTS[i].tag + " —", { font: 15, lineLimit: 1 }))),
    inline: ctx => Text(sums(ctx).map((s, i) => PRODUCTS[i].tag + " " + (s ? f0.format(s.w) + " %" : "—")).join(" · "), { lineLimit: 1 }),
  },
  extraWide: ctx => widget.render(ctx),
};
