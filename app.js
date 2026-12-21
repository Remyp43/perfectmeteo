/* Météo croisée : prévisions multi-modèles pour toutes les communes de France.
   Données : Open-Meteo (CC BY 4.0) et geo.api.gouv.fr. Aucun serveur nécessaire. */
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = x => String(Math.round(x * 10) / 10).replace('.', ',');
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } },
                set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} } };

/* ---------- Modèles interrogés ---------- */
const MODELS = [
  { id: 'meteofrance_seamless', label: 'Météo-France (AROME + ARPEGE)', main: true },
  { id: 'ecmwf_ifs025', label: 'ECMWF (européen)' },
  { id: 'icon_seamless', label: 'ICON (allemand)' },
  { id: 'gfs_seamless', label: 'GFS (américain)' },
  { id: 'ukmo_seamless', label: 'UKMO (britannique)' }
];
const DAILY = ['temperature_2m_max','temperature_2m_min','precipitation_sum','snowfall_sum','wind_gusts_10m_max','weather_code'];

/* ---------- Codes temps OMM ---------- */
const WMO = c => c == null ? null : c === 0 ? 'sun' : c <= 2 ? 'part' : c === 3 ? 'cloud' : c <= 48 ? 'fog'
  : c <= 57 ? 'rain' : c <= 65 ? 'rain' : c <= 67 ? 'mix' : c <= 77 ? 'snow' : c <= 82 ? 'shower' : c <= 86 ? 'snow' : 'storm';
const TYPE = { sun:'Ensoleillé', part:'Éclaircies', cloud:'Nuageux', fog:'Brume ou brouillard', rain:'Pluie', shower:'Averses', mix:'Pluie et neige', snow:'Neige', storm:'Orages', wind:'Venteux' };
const CONF = ['', 'Simple tendance', 'Modèles en partie divergents', 'Modèles concordants'];
const JOURS = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
const MOIS = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];

/* ---------- Icônes ---------- */
const CL = '<path d="M20 44h26a10 10 0 0 0 0-20 14 14 0 0 0-27-2A11 11 0 0 0 20 44z" fill="#c9d3ce" stroke="#7d8c85" stroke-width="2"/>';
const SUN = '<circle cx="22" cy="20" r="9" fill="#f2b632"/><g stroke="#f2b632" stroke-width="3" stroke-linecap="round"><path d="M22 4v4M22 32v4M6 20h4M34 20h4M10.7 8.7l2.8 2.8M30.5 28.5l2.8 2.8M10.7 31.3l2.8-2.8M30.5 11.5l2.8-2.8"/></g>';
const drops = c => `<g stroke="${c}" stroke-width="3" stroke-linecap="round"><path d="M24 50l-3 7M34 50l-3 7M44 50l-3 7"/></g>`;
const ICO = {
  sun: '<circle cx="32" cy="30" r="13" fill="#f2b632"/><g stroke="#f2b632" stroke-width="3" stroke-linecap="round"><path d="M32 6v6M32 48v6M8 30h6M50 30h6M15 13l4 4M45 43l4 4M15 47l4-4M45 17l4-4"/></g>',
  part: SUN + CL, cloud: CL, rain: CL + drops('#3b7fc4'), shower: SUN + CL + drops('#3b7fc4'),
  mix: CL + '<g stroke="#3b7fc4" stroke-width="3" stroke-linecap="round"><path d="M24 50l-3 7M44 50l-3 7"/></g><circle cx="33" cy="56" r="3" fill="#2f6fb3"/>',
  snow: CL + '<g fill="#2f6fb3"><circle cx="22" cy="54" r="3"/><circle cx="33" cy="58" r="3"/><circle cx="44" cy="54" r="3"/></g>',
  storm: CL + '<path d="M34 44l-6 10h6l-4 9 10-13h-6l4-6z" fill="#f2b632"/>',
  fog: CL + '<g stroke="#9aa8a1" stroke-width="3" stroke-linecap="round"><path d="M14 52h36M18 58h28"/></g>',
  wind: CL + '<g fill="none" stroke="#7d8c85" stroke-width="3" stroke-linecap="round"><path d="M14 52h26a5 5 0 1 0-5-5M10 59h20"/></g>'
};
const ico = k => `<svg viewBox="0 0 64 64" aria-hidden="true">${ICO[k] || CL}</svg>`;

/* ---------- État ---------- */
const DEFAULT_FAVS = [
  { nom: 'Tence', code: '43244', dep: '43', depNom: 'Haute-Loire', lat: 45.1142, lon: 4.291 },
  { nom: 'Le Chambon-sur-Lignon', code: '43051', dep: '43', depNom: 'Haute-Loire', lat: 45.0606, lon: 4.3022 }
];
let favs = store.get('mc-favs', DEFAULT_FAVS);
let place = store.get('mc-place', favs[0] || DEFAULT_FAVS[0]);
let D = [], sel = 0, BULL = null, lastData = null;

/* ---------- Recherche de commune ---------- */
let tq;
$('q').addEventListener('input', e => {
  clearTimeout(tq);
  const v = e.target.value.trim();
  if (v.length < 2) { $('sugg').style.display = 'none'; return }
  tq = setTimeout(() => searchCommune(v), 250);
});
async function searchCommune(v) {
  const isCp = /^\d{5}$/.test(v);
  const url = `https://geo.api.gouv.fr/communes?${isCp ? 'codePostal' : 'nom'}=${encodeURIComponent(v)}&fields=nom,code,codesPostaux,centre,departement&boost=population&limit=8`;
  try {
    const r = await fetch(url); const list = await r.json();
    $('sugg').innerHTML = list.filter(c => c.centre).map((c, i) =>
      `<button role="option" data-i="${i}">${esc(c.nom)} <span class="small">${esc(c.codesPostaux?.[0] || '')} · ${esc(c.departement?.nom || '')}</span></button>`).join('')
      || '<div class="small" style="padding:12px 16px">Aucune commune trouvée</div>';
    $('sugg').style.display = 'block';
    $('sugg').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const c = list.filter(c => c.centre)[+b.dataset.i];
      choose({ nom: c.nom, code: c.code, dep: c.departement?.code, depNom: c.departement?.nom, lat: c.centre.coordinates[1], lon: c.centre.coordinates[0] });
      $('sugg').style.display = 'none'; $('q').value = '';
    };
  } catch { $('sugg').innerHTML = '<div class="small" style="padding:12px 16px">Recherche impossible hors ligne</div>'; $('sugg').style.display = 'block' }
}
document.addEventListener('click', e => { if (!e.target.closest('.search')) $('sugg').style.display = 'none' });

function choose(p) { place = p; store.set('mc-place', p); sel = 0; load() }
function renderFavs() {
  $('favs').innerHTML = favs.map((f, i) => `<button data-i="${i}" aria-pressed="${f.code === place.code}">${esc(f.nom)}</button>`).join('');
  const isFav = favs.some(f => f.code === place.code);
  $('fav').setAttribute('aria-pressed', isFav); $('fav').textContent = isFav ? '★ Favori' : '☆ Favori';
}
$('favs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) choose(favs[+b.dataset.i]) });
$('fav').addEventListener('click', () => {
  favs = favs.some(f => f.code === place.code) ? favs.filter(f => f.code !== place.code) : [...favs, place];
  store.set('mc-favs', favs); renderFavs();
});
$('refresh').addEventListener('click', () => load(true));

/* ---------- Chargement des prévisions ---------- */
async function load(force) {
  renderFavs();
  $('title').textContent = place.nom; $('lede').textContent = 'Interrogation des modèles…';
  const key = 'mc-cache-' + place.code, cached = store.get(key, null);
  if (cached && !force && Date.now() - cached.t < 30 * 60e3 && dayOf(cached.t) === today()) { lastData = cached; build(cached); return }
  try {
    const base = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&timezone=Europe%2FParis`;
    const [multi, cur] = await Promise.all([
      fetch(`${base}&daily=${DAILY.join(',')}&models=${MODELS.map(m => m.id).join(',')}&forecast_days=15`).then(r => { if (!r.ok) throw r; return r.json() }),
      fetch(`${base}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,precipitation&models=meteofrance_seamless`).then(r => r.json()).catch(() => null)
    ]);
    lastData = { t: Date.now(), multi, cur };
    store.set(key, lastData);
    build(lastData);
  } catch (e) {
    if (cached) { lastData = cached; build(cached, true) }
    else { $('lede').textContent = 'Impossible de joindre le service de prévision. Vérifiez la connexion et réessayez.'; $('days').innerHTML = '' }
  }
}

/* ---------- Consensus ---------- */
const med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null };
function series(daily, v, m) { return daily[`${v}_${m}`] || (MODELS.length === 1 ? daily[v] : null) }
// Date du jour à Paris (AAAA-MM-JJ), pour basculer automatiquement à minuit
const dayOf = t => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const today = () => dayOf(Date.now());
function compute(multi) {
  const d = multi.daily, out = [], t0 = today();
  for (let i = 0; i < d.time.length; i++) {
    if (d.time[i] < t0) continue; // jours passés : jamais affichés, même depuis le cache
    const per = MODELS.map(m => {
      const g = v => { const s = series(d, v, m.id); return s ? s[i] : null };
      return { m, tx: g('temperature_2m_max'), tn: g('temperature_2m_min'), p: g('precipitation_sum'), s: g('snowfall_sum'), g: g('wind_gusts_10m_max'), w: g('weather_code') };
    }).filter(x => x.tx != null);
    const txs = per.map(x => x.tx), tns = per.map(x => x.tn), ps = per.map(x => x.p).filter(v => v != null).sort((a, b) => a - b);
    const ss = per.map(x => x.s).filter(v => v != null), gs = per.map(x => x.g).filter(v => v != null);
    const pr = ps.length >= 4 ? ps.slice(1, -1) : ps;
    const day = {
      date: d.time[i], per, n: per.length,
      tx: txs.length ? Math.round(med(txs)) : null, tn: tns.length ? Math.round(med(tns)) : null,
      hi: txs.length ? Math.round(Math.max(...txs)) : null, lo: tns.length ? Math.round(Math.min(...tns)) : null,
      r: pr.length ? [pr[0], pr[pr.length - 1]] : null, rm: ps.length ? med(ps) : 0,
      sn: ss.length ? med(ss) : 0, g: gs.length ? Math.round(med(gs) / 5) * 5 : null, gr: gs.length ? [Math.round(Math.min(...gs)), Math.round(Math.max(...gs))] : null
    };
    const mainW = per.find(x => x.m.main)?.w;
    const codes = per.map(x => x.w).filter(v => v != null);
    let t = WMO(mainW ?? (codes.length ? Math.round(med(codes)) : null)) || 'cloud';
    if (day.rm < 0.3 && ['rain', 'shower', 'mix', 'snow'].includes(t)) t = 'cloud';
    if (day.sn >= 0.5 && !['snow', 'mix', 'storm'].includes(t)) t = day.rm > day.sn * 0.8 ? 'mix' : 'snow';
    if (['cloud', 'part', 'sun'].includes(t) && day.g >= 65) t = 'wind';
    day.t = t;
    const k = out.length; // rang à partir d'aujourd'hui
    let c = k <= 2 ? 3 : k <= 5 ? 2 : 1;
    if (per.length < 3) c = Math.min(c, 1);
    if (txs.length > 1 && Math.max(...txs) - Math.min(...txs) > 5) c--;
    if (ps.length > 1 && ps[ps.length - 1] >= 8 && ps[ps.length - 1] > 2.5 * Math.max(ps[0], 2)) c--;
    day.c = Math.max(1, Math.min(3, c));
    out.push(day);
  }
  return out;
}

/* ---------- Textes automatiques ---------- */
const dLabel = (iso, i) => { const d = new Date(iso + 'T12:00'); return i === 0 ? "Aujourd'hui" : i === 1 ? 'Demain' : JOURS[d.getDay()] };
const dShort = iso => { const d = new Date(iso + 'T12:00'); return d.getDate() + ' ' + MOIS[d.getMonth()] };
const rText = d => !d.r || d.r[1] < 0.3 ? 'sec' : (d.sn >= 0.5 ? '❄ ' : '') + fmt(d.r[0]) + (d.r[1] !== d.r[0] ? '–' + fmt(d.r[1]) : '') + ' mm';
function daySum(d) {
  let s = TYPE[d.t] + '.';
  if (d.r && d.r[1] >= 0.3) s += d.r[0] === d.r[1] ? ` ${fmt(d.r[0])} mm selon les modèles.` : ` ${fmt(d.r[0])} à ${fmt(d.r[1])} mm selon les modèles.`;
  if (d.sn >= 0.5) s += ` Environ ${fmt(d.sn)} cm de neige (médiane des modèles).`;
  if (d.g) s += ` Rafales autour de ${d.g} km/h.`;
  if (d.c === 1) s += ' Les modèles divergent ou vont rarement aussi loin : simple tendance.';
  return s;
}
function headline(D) {
  const next = D.slice(0, 3), later = D.slice(3, 8);
  const parts = [];
  const gust = Math.max(...next.map(d => d.g || 0));
  const rain = next.reduce((a, d) => a + (d.r ? (d.r[0] + d.r[1]) / 2 : 0), 0);
  const snowDay = D.slice(0, 8).find(d => d.sn >= 1);
  if (gust >= 70) parts.push('coup de vent');
  const snow3 = next.reduce((a, d) => a + (d.sn || 0), 0);
  if (snow3 >= 10) parts.push('neige abondante'); else if (rain >= 20) parts.push('pluie abondante'); else if (rain >= 5) parts.push('quelques pluies'); else parts.push('temps plutôt sec');
  let title = (parts.join(' et ')).replace(/^./, c => c.toUpperCase()) + ' d\'ici ' + dLabel(next[2].date, 2).toLowerCase();
  if (snowDay && snow3 < 10) title += `, neige ${dLabel(snowDay.date, D.indexOf(snowDay)).toLowerCase()}`;
  const tNow = med(next.map(d => d.tx)), tLater = med(later.map(d => d.tx));
  let lede = `Entre ${Math.round(rain * 0.7)} et ${Math.round(rain * 1.3)} mm d'eau attendus sur trois jours${snow3 >= 2 ? `, dont environ ${Math.round(snow3)} cm de neige` : ''}, rafales jusqu'à ${gust || '—'} km/h. `;
  lede += tLater < tNow - 3 ? 'Net rafraîchissement ensuite.' : tLater > tNow + 3 ? 'Radoucissement ensuite.' : 'Températures assez stables ensuite.';
  const unsure = D.findIndex(d => d.c === 1);
  if (unsure > 0) lede += ` Au-delà de ${dLabel(D[unsure].date, unsure).toLowerCase()} ${dShort(D[unsure].date)}, ce n'est plus qu'une tendance.`;
  return { title, lede };
}

/* ---------- Rendu ---------- */
function build(data, offline) {
  D = compute(data.multi);
  if (!D.length) return;
  if (sel >= D.length) sel = 0;
  const h = headline(D);
  $('title').textContent = place.nom + ' : ' + h.title.charAt(0).toLowerCase() + h.title.slice(1);
  $('lede').textContent = h.lede;
  const slug = (place.depNom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
  $('chips').innerHTML = `<a class="chip" href="https://vigilance.meteofrance.fr/fr/${esc(slug)}" target="_blank" rel="noopener">Vigilance Météo-France ${esc(place.dep || '')} ↗</a>`
    + `<a class="chip" href="https://meteofrance.com/previsions-meteo-france/${esc(place.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-'))}/${esc(place.code)}" target="_blank" rel="noopener">Page Météo-France ↗</a>`;
  const t = new Date(data.t);
  $('stamp').textContent = (offline ? 'Hors ligne : dernière prévision du ' : 'Prévision calculée le ') + t.toLocaleDateString('fr-FR') + ' à ' + t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ` · ${D[0].n} modèles · altitude ${data.multi.elevation ?? '?'} m`;
  const c = data.cur?.current;
  if (c) {
    $('now').innerHTML = `${ico(WMO(c.weather_code))}<div><div class="small" style="color:#b8c9be">En ce moment (AROME)</div><div class="num t">${Math.round(c.temperature_2m)}°</div><div>${esc(TYPE[WMO(c.weather_code)] || '')}, ressenti ${Math.round(c.apparent_temperature)}°</div></div>
      <div class="facts"><span>Vent <b>${Math.round(c.wind_speed_10m)} km/h</b></span><span>Rafales <b>${Math.round(c.wind_gusts_10m)} km/h</b></span><span>Aujourd'hui <b>${D[0].tn}° / ${D[0].tx}°</b></span><span>Pluie <b>${esc(rText(D[0]))}</b></span></div>`;
  } else {
    const d = D[0];
    $('now').innerHTML = `${ico(d.t)}<div><div class="small" style="color:#b8c9be">Aujourd'hui</div><div class="num t">${d.tx}°</div><div>${TYPE[d.t]}, minimale ${d.tn}°</div></div>`;
  }
  renderDays(); renderDetail(); draw(); renderBulletins();
  document.title = 'Météo croisée · ' + place.nom;
}
function renderDays() {
  $('days').innerHTML = D.map((x, i) => `<button class="day" role="option" id="day-${i}" data-i="${i}" aria-selected="${i === sel}">
    <div><b>${dLabel(x.date, i)}</b></div><div class="dt">${dShort(x.date)}</div>${ico(x.t)}
    <div class="tt">${x.tx ?? '–'}° <span>${x.tn ?? '–'}°</span></div>
    <div class="pr ${x.sn >= 0.5 ? 'sn' : ''}">${esc(rText(x))}</div>
    <div class="conf c${x.c}" title="${CONF[x.c]}"><i></i><i></i><i></i></div></button>`).join('');
}
function renderDetail() {
  const x = D[sel];
  $('d-ico').innerHTML = ico(x.t);
  $('d-title').textContent = dLabel(x.date, sel) + ' ' + dShort(x.date);
  $('d-conf').textContent = CONF[x.c] + ' · ' + x.n + ' modèle' + (x.n > 1 ? 's' : '');
  $('d-sum').textContent = daySum(x);
  $('d-kv').innerHTML = [[`${x.tn}° / ${x.tx}°`, 'Min / max'], [x.r ? fmt(x.r[0]) + '–' + fmt(x.r[1]) : '0', 'mm de précipitations'], [x.g ? x.g + ' km/h' : '—', 'Rafales (médiane)'], [x.gr ? x.gr[0] + '–' + x.gr[1] : '—', 'Rafales (écart)']]
    .map(([b, s]) => `<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
  $('d-tab').innerHTML = MODELS.map(m => {
    const p = x.per.find(q => q.m.id === m.id);
    if (!p) return `<tr><td data-l="Modèle">${esc(m.label)}</td><td data-l="Min / max" class="n" colspan="4">ne va pas aussi loin</td></tr>`;
    return `<tr><td data-l="Modèle">${esc(m.label)}</td><td data-l="Min / max" class="n">${Math.round(p.tn)} / ${Math.round(p.tx)}</td><td data-l="Précip." class="n">${p.p != null ? fmt(p.p) + ' mm' : '—'}</td><td data-l="Neige" class="n">${p.s ? fmt(p.s) + ' cm' : '—'}</td><td data-l="Rafales" class="n">${p.g != null ? Math.round(p.g) + ' km/h' : '—'}</td></tr>`;
  }).join('');
}
function avisFor(dep) { return (BULL?.avis || []).filter(b => b.deps.includes(dep)).sort((a, b) => b.publie.localeCompare(a.publie)) }
function ageText(iso) {
  const h = (Date.now() - new Date(iso)) / 36e5, d = new Date(iso);
  const when = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return { when, old: h > 96 };
}
function renderDayNotes() {
  const x = D[sel]; if (!x) return;
  const notes = avisFor(place.dep).filter(b => !ageText(b.publie).old && b.jours?.[x.date]);
  $('d-ex').innerHTML = notes.map(b => `<div class="ex"><b>L'avis Météo croisée</b>${esc(b.jours[x.date])}</div>`).join('');
}
function renderBulletins() {
  const list = avisFor(place.dep).filter(b => !ageText(b.publie).old);
  $('b-lede').textContent = list.length
    ? 'Notre analyse, au-delà des chiffres bruts : chronologie, limite pluie-neige, vent sur le relief. Mise à jour chaque matin.'
    : 'Pas encore d\'avis rédigé pour ce secteur : seuls les modèles sont disponibles.';
  $('bulls').innerHTML = list.map(b => `<article class="bull"><div class="small">Mis à jour ${esc(ageText(b.publie).when)}</div>
      <h3>${esc(b.titre)}</h3><ul>${b.points.map(l => `<li>${esc(l)}</li>`).join('')}</ul></article>`).join('');
  renderDayNotes();
}
function select(i, focus) { sel = i; renderDays(); renderDetail(); renderDayNotes(); const el = $('day-' + i); if (focus) el.focus(); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }
$('days').addEventListener('click', e => { const b = e.target.closest('.day'); if (b) select(+b.dataset.i) });
$('days').addEventListener('keydown', e => { if (e.key === 'ArrowRight' && sel < D.length - 1) { e.preventDefault(); select(sel + 1, true) } if (e.key === 'ArrowLeft' && sel > 0) { e.preventDefault(); select(sel - 1, true) } });
$('prev').addEventListener('click', () => $('days').scrollBy({ left: -400, behavior: 'smooth' }));
$('next').addEventListener('click', () => $('days').scrollBy({ left: 400, behavior: 'smooth' }));

const svg = $('tchart');
function draw() {
  if (!D.length) return;
  const w = svg.clientWidth || 600, h = 250, p = { l: 34, r: 12, t: 14, b: 28 }, n = D.length - 1;
  const vals = D.flatMap(x => [x.lo, x.hi]).filter(v => v != null);
  const lo = Math.floor((Math.min(...vals) - 2) / 5) * 5, hi = Math.ceil((Math.max(...vals) + 2) / 5) * 5;
  const X = i => p.l + i * (w - p.l - p.r) / n, Y = v => p.t + (hi - v) * (h - p.t - p.b) / (hi - lo);
  let s = '';
  for (let v = lo; v <= hi; v += 5) s += `<line x1="${p.l}" x2="${w - p.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" ${v === 0 ? 'stroke-width="2"' : ''}/><text x="${p.l - 6}" y="${Y(v) + 4}" font-size="13" text-anchor="end" fill="var(--mute)">${v}°</text>`;
  s += `<path d="M${D.map((x, i) => X(i) + ',' + Y(x.hi)).join('L')}L${D.map((x, i) => X(i) + ',' + Y(x.lo)).reverse().join('L')}Z" fill="var(--line)" opacity=".7"/>`;
  const line = (k, c) => `<path d="M${D.map((x, i) => X(i) + ',' + Y(x[k])).join('L')}" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>` + D.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x[k])}" r="3.5" fill="${c}"/>`).join('');
  s += line('tx', 'var(--acc)') + line('tn', 'var(--snow)');
  const step = w < 560 ? 2 : 1;
  s += D.map((x, i) => i % step ? '' : `<text x="${X(i)}" y="${h - 8}" font-size="13" text-anchor="middle" fill="var(--mute)">${new Date(x.date + 'T12:00').getDate()}</text>`).join('');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = s;
}
const ro = new ResizeObserver(draw); ro.observe(svg);


/* ---------- Démarrage ---------- */
function loadBulletins() { fetch('bulletins.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { BULL = j; if (D.length) renderBulletins() }).catch(() => {}) }
loadBulletins();
load();
// Changement de jour : à minuit (heure de Paris), et au retour sur l'appli si la date a changé
let shownDay = today();
function rollover() {
  if (today() === shownDay) return;
  shownDay = today(); sel = 0;
  if (lastData) build(lastData); // retire tout de suite la veille, sans attendre le réseau
  loadBulletins(); load(true);
}
setInterval(rollover, 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rollover(); if (lastData && Date.now() - lastData.t > 30 * 60e3) { loadBulletins(); load() } } });
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
