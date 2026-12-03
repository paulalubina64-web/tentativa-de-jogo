/* Athena · utilitários puros (datas, horários, ids, matemática).
 * Sem dependência do navegador: também roda no Node (testes).
 * Datas = 'AAAA-MM-DD' (horário local). Horários = minutos desde 00:00.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.util = (function () {
  'use strict';

  const pad = (n) => String(n).padStart(2, '0');

  function dateStr(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function parseDate(s) {
    const [y, m, d] = String(s).split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function addDays(s, n) {
    const d = parseDate(s);
    d.setDate(d.getDate() + n);
    return dateStr(d);
  }
  function diffDays(a, b) {
    // b - a em dias inteiros (ambos 'AAAA-MM-DD')
    return Math.round((parseDate(b) - parseDate(a)) / 86400000);
  }
  function weekday(s) {
    return parseDate(s).getDay(); // 0 = domingo
  }
  function toMin(hhmm) {
    if (hhmm == null || hhmm === '') return null;
    if (typeof hhmm === 'number') return hhmm;
    const [h, m] = String(hhmm).split(':').map(Number);
    return h * 60 + (m || 0);
  }
  function fromMin(m) {
    m = Math.max(0, Math.round(m));
    if (m >= 1440) return '24:00';
    return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  }
  function nowParts(now) {
    const d = now instanceof Date ? now : new Date(now);
    return { date: dateStr(d), min: d.getHours() * 60 + d.getMinutes() };
  }
  function dt(date, min) {
    // combina data e minutos num número comparável (minutos absolutos locais)
    const d = parseDate(date);
    return d.getTime() / 60000 + min;
  }
  function ceilTo(m, step) {
    return Math.ceil(m / step) * step;
  }
  function clamp(x, lo, hi) {
    return Math.max(lo, Math.min(hi, x));
  }
  function round(x, dec) {
    const f = Math.pow(10, dec || 0);
    return Math.round(x * f) / f;
  }

  // Hash determinístico (FNV-1a) → ids estáveis para tarefas regeneradas.
  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
  }

  let counter = 0;
  function uid(prefix) {
    counter = (counter + 1) % 1679616;
    const rnd = Math.floor(Math.random() * 1679616).toString(36).padStart(4, '0');
    return `${prefix || 'id'}_${Date.now().toString(36)}${counter.toString(36)}${rnd}`;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function norm(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Similaridade de Jaccard entre conjuntos de palavras (para deduplicação).
  function similarity(a, b) {
    const stop = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'as', 'os', 'em', 'na', 'no']);
    const A = new Set(norm(a).split(' ').filter((w) => w && !stop.has(w)));
    const B = new Set(norm(b).split(' ').filter((w) => w && !stop.has(w)));
    if (!A.size || !B.size) return 0;
    let inter = 0;
    A.forEach((w) => B.has(w) && inter++);
    return inter / (A.size + B.size - inter);
  }

  function sum(arr, f) {
    return arr.reduce((s, x) => s + (f ? f(x) : x), 0);
  }
  function groupBy(arr, f) {
    const out = {};
    arr.forEach((x) => {
      const k = f(x);
      (out[k] = out[k] || []).push(x);
    });
    return out;
  }
  function byKey(...fns) {
    // comparador composto, determinístico
    return (a, b) => {
      for (const f of fns) {
        const x = f(a);
        const y = f(b);
        if (x < y) return -1;
        if (x > y) return 1;
      }
      return 0;
    };
  }
  function clone(o) {
    return o == null ? o : JSON.parse(JSON.stringify(o));
  }

  const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  function fmtDate(s, opts) {
    if (!s) return '';
    const d = parseDate(s);
    if (opts === 'long') return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
    if (opts === 'short') return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }
  function fmtDur(min) {
    min = Math.round(min || 0);
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h}h${pad(m)}` : `${h}h`;
  }
  function pct(x) {
    return x == null || isNaN(x) ? '—' : `${Math.round(x)}%`;
  }
  function num(x, dec) {
    if (x == null || isNaN(x)) return '—';
    return Number(x).toLocaleString('pt-BR', { maximumFractionDigits: dec == null ? 2 : dec });
  }

  return {
    pad, dateStr, parseDate, addDays, diffDays, weekday, toMin, fromMin, nowParts, dt, ceilTo,
    clamp, round, hash, uid, esc, norm, similarity, sum, groupBy, byKey, clone,
    WEEKDAYS, WEEKDAYS_SHORT, MONTHS, fmtDate, fmtDur, pct, num
  };
})();
