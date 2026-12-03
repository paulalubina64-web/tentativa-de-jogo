/* Lúbina Planner · datas e horários.
 * Datas são textos 'AAAA-MM-DD' (dia do calendário, sem fuso); horários são minutos desde 00:00 (0–1440).
 * "Agora" é calculado no fuso configurado (padrão America/Bahia), nunca no fuso do aparelho por acidente. */
var L = (typeof window !== 'undefined' ? window.L : globalThis.L) || {};
L.time = (function () {
  'use strict';
  const DAY = 86400000;
  const pad = (n) => String(n).padStart(2, '0');
  const WD = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const WD_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  function isDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
  }
  const toUTC = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const fromUTC = (ms) => {
    const t = new Date(ms);
    return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
  };
  const dayIndex = (s) => Math.round(toUTC(s) / DAY);
  const addDays = (s, n) => fromUTC(toUTC(s) + n * DAY);
  const diffDays = (a, b) => dayIndex(b) - dayIndex(a); // b − a
  const weekday = (s) => new Date(toUTC(s)).getUTCDay(); // 0 = domingo
  // Semana começa na segunda-feira.
  const weekStart = (s) => addDays(s, -((weekday(s) + 6) % 7));
  const monthStart = (s) => s.slice(0, 8) + '01';
  const addMonths = (s, n) => {
    const [y, m] = s.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1 + n, 1));
    return fromUTC(t.getTime());
  };
  const daysInMonth = (s) => {
    const [y, m] = s.split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  };
  const range = (a, b) => {
    const out = [];
    for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
    return out;
  };

  // Carimbo absoluto em minutos (para comparar data+hora sem fuso).
  const stamp = (date, min) => dayIndex(date) * 1440 + (min || 0);
  const fromStamp = (st) => ({ date: fromUTC(Math.floor(st / 1440) * DAY), min: ((st % 1440) + 1440) % 1440 });

  function hm(min) {
    if (min == null || isNaN(min)) return '';
    const m = Math.round(min);
    return pad(Math.floor(m / 60)) + 'h' + pad(m % 60);
  }
  const hhmm = (min) => pad(Math.floor(min / 60)) + ':' + pad(Math.round(min) % 60); // valor de <input type=time>
  function parseHM(s) {
    if (typeof s === 'number') return s;
    const m = /^(\d{1,2})[:h](\d{2})$/.exec(String(s || '').trim());
    if (!m) return null;
    const h = +m[1];
    const mi = +m[2];
    if (h > 24 || mi > 59 || (h === 24 && mi > 0)) return null;
    return h * 60 + mi;
  }
  // Duração legível: 44 min · 1h20 · 2h
  function dur(min) {
    min = Math.round(min || 0);
    if (min < 60) return min + ' min';
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h + 'h' + (m ? pad(m) : '');
  }
  function durSec(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return (h ? h + 'h' : '') + (h ? pad(m) + 'min' : m + 'min') + (s && !h ? pad(s) + 's' : '');
  }
  const clock = (sec) => {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600);
    return (h ? h + ':' + pad(Math.floor((sec % 3600) / 60)) : pad(Math.floor(sec / 60))) + ':' + pad(sec % 60);
  };

  function longDate(s, withWeekday) {
    const [y, m, d] = s.split('-').map(Number);
    const wd = WD[weekday(s)];
    return (withWeekday === false ? '' : wd.charAt(0).toUpperCase() + wd.slice(1) + ', ') + d + ' de ' + MONTHS[m - 1] + ' de ' + y;
  }
  function shortDate(s) {
    const [, m, d] = s.split('-').map(Number);
    return WD_SHORT[weekday(s)] + ', ' + pad(d) + '/' + pad(m);
  }
  const ddmm = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
  const monthTitle = (s) => {
    const [y, m] = s.split('-').map(Number);
    return MONTHS[m - 1].charAt(0).toUpperCase() + MONTHS[m - 1].slice(1) + ' de ' + y;
  };

  /* ---------- agora, no fuso configurado ---------- */
  let override = null; // testes
  const fmtCache = {};
  function partsIn(ms, tz) {
    try {
      const f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
      }));
      const p = {};
      f.formatToParts(new Date(ms)).forEach((x) => (p[x.type] = x.value));
      const h = +p.hour === 24 ? 0 : +p.hour;
      return { date: p.year + '-' + p.month + '-' + p.day, min: h * 60 + +p.minute, sec: +p.second };
    } catch (e) {
      const t = new Date(ms);
      return { date: t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()), min: t.getHours() * 60 + t.getMinutes(), sec: t.getSeconds() };
    }
  }
  function nowMs() {
    return override != null ? (typeof override === 'function' ? override() : override) : Date.now();
  }
  function now(tz) {
    const ms = nowMs();
    const p = partsIn(ms, tz || 'America/Bahia');
    return { ms, date: p.date, min: p.min, sec: p.sec, stamp: stamp(p.date, p.min) };
  }
  // Converte um instante (ms) para data/hora no fuso.
  const at = (ms, tz) => partsIn(ms, tz || 'America/Bahia');
  function setNow(v) {
    override = v;
  }

  return {
    DAY, WD, WD_SHORT, MONTHS, pad, isDate, addDays, diffDays, weekday, weekStart, monthStart, addMonths, daysInMonth, range, dayIndex,
    stamp, fromStamp, hm, hhmm, parseHM, dur, durSec, clock, longDate, shortDate, ddmm, monthTitle, now, at, nowMs, setNow
  };
})();
if (typeof window !== 'undefined') window.L = L;
else globalThis.L = L;
