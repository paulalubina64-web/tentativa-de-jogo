/* Athena · calendário da vida real e cálculo de disponibilidade.
 * Classes de evento: fixo, flexível, protegido, acadêmico (todos bloqueiam o estudo;
 * eventos flexíveis NÃO são movidos automaticamente — só pela própria pessoa).
 * Diferencia tempo bruto (janelas livres), líquido (blocos sem pausas), planejado e realizado.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.availability = (function () {
  'use strict';
  const U = Athena.util;

  const ENERGY = {
    alta: { label: 'Energia alta', factor: 1, allowHeavy: true },
    normal: { label: 'Energia normal', factor: 1, allowHeavy: true },
    reduzida: { label: 'Energia reduzida', factor: 0.6, allowHeavy: true, preferLight: true },
    'muito-reduzida': { label: 'Energia muito reduzida', factor: 0.3, allowHeavy: false, preferLight: true },
    indisponivel: { label: 'Indisponível', factor: 0, allowHeavy: false }
  };

  function occursOn(c, date) {
    if (c.date) return c.date === date;
    const r = c.recurrence;
    if (!r || !r.weekdays || !r.weekdays.length) return false;
    if (r.from && date < r.from) return false;
    if (r.until && date > r.until) return false;
    if ((r.exceptions || []).includes(date)) return false;
    return r.weekdays.map(Number).includes(U.weekday(date));
  }

  // Todos os eventos que ocupam o dia (para o calendário e para o planejador).
  function eventsOn(state, date) {
    const out = [];
    state.commitments.forEach((c) => {
      if (!occursOn(c, date)) return;
      const s = U.toMin(c.start);
      const e = U.toMin(c.end);
      if (s == null || e == null) return;
      out.push({ id: c.id, label: c.title, kind: c.kind || 'fixed', start: s - (Number(c.travelBefore) || 0), end: e + (Number(c.travelAfter) || 0), realStart: s, realEnd: e, source: 'commitment' });
    });
    state.subjects.forEach((sub) => {
      const sem = sub.semesterId ? state.semesters.find((x) => x.id === sub.semesterId) : null;
      if (sem && ((sem.start && date < sem.start) || (sem.end && date > sem.end))) return;
      (sub.classes || []).forEach((cl, i) => {
        if (Number(cl.weekday) !== U.weekday(date)) return;
        const s = U.toMin(cl.start);
        const e = U.toMin(cl.end);
        if (s == null || e == null) return;
        out.push({ id: `${sub.id}:aula:${i}`, label: `Aula · ${sub.name}`, kind: 'academic', start: s - (Number(cl.travelBefore) || 0), end: e + (Number(cl.travelAfter) || 0), realStart: s, realEnd: e, source: 'class', subjectId: sub.id });
      });
    });
    state.assessments.forEach((a) => {
      if (a.date !== date) return;
      const s = U.toMin(a.time || '08:00');
      out.push({ id: a.id, label: `Avaliação · ${a.name}`, kind: 'academic', start: s, end: s + (Number(a.durationMin) || 120), realStart: s, realEnd: s + (Number(a.durationMin) || 120), source: 'assessment', subjectId: a.subjectId });
    });
    const ov = state.dayOverrides[date];
    (ov && ov.blocks ? ov.blocks : []).forEach((b, i) => {
      out.push({ id: `ov:${date}:${i}`, label: b.label || 'Imprevisto', kind: 'fixed', start: U.toMin(b.start), end: U.toMin(b.end), realStart: U.toMin(b.start), realEnd: U.toMin(b.end), source: 'override' });
    });
    return out.sort(U.byKey((e) => e.start, (e) => e.label));
  }

  function subtract(windows, blocks) {
    let out = windows.map((w) => ({ start: w.start, end: w.end }));
    blocks.forEach((b) => {
      const next = [];
      out.forEach((w) => {
        if (b.end <= w.start || b.start >= w.end) next.push(w);
        else {
          if (b.start > w.start) next.push({ start: w.start, end: b.start });
          if (b.end < w.end) next.push({ start: b.end, end: w.end });
        }
      });
      out = next;
    });
    return out.filter((w) => w.end - w.start > 0);
  }
  function intersect(a, b) {
    const out = [];
    a.forEach((x) => b.forEach((y) => {
      const s = Math.max(x.start, y.start);
      const e = Math.min(x.end, y.end);
      if (e > s) out.push({ start: s, end: e });
    }));
    return out.sort(U.byKey((w) => w.start));
  }

  // Estudo líquido possível numa janela com blocos de foco + pausas (pausa não conta como estudo).
  function netOfWindow(len, focus, brk) {
    if (len <= 0) return 0;
    const n = Math.floor((len + brk) / (focus + brk));
    const rest = len - n * (focus + brk) + (n > 0 ? brk : 0);
    // sobra útil vira um bloco curto (≥10 min) após mais uma pausa
    const tail = n > 0 ? rest - brk : rest;
    return n * focus + (tail >= 10 ? tail : 0);
  }

  function dayInfo(state, date, opts) {
    opts = opts || {};
    const p = state.profile;
    const ov = state.dayOverrides[date] || {};
    const wake = U.toMin(p.wake || '07:00');
    let sleep = U.toMin(p.sleep || '23:00');
    if (sleep <= wake) sleep = 1440; // dorme depois da meia-noite
    let windows = [{ start: wake, end: sleep }];
    const sw = p.studyWindows && p.studyWindows[U.weekday(date)];
    if (sw && sw.length) windows = intersect(windows, sw.map((w) => ({ start: U.toMin(w.start), end: U.toMin(w.end) })));
    const gross = U.sum(windows, (w) => w.end - w.start);
    const events = eventsOn(state, date);
    let free = subtract(windows, events);
    if (opts.occupied) free = subtract(free, opts.occupied);
    if (opts.fromMin != null) free = subtract(free, [{ start: 0, end: opts.fromMin }]);
    if (ov.cutoff) free = subtract(free, [{ start: U.toMin(ov.cutoff), end: 1440 }]);
    free = free.filter((w) => w.end - w.start >= 10);
    const energyKey = ov.unavailable ? 'indisponivel' : ov.energy || 'normal';
    const energy = ENERGY[energyKey] || ENERGY.normal;
    const baseLimit = p.limitByWeekday && p.limitByWeekday[U.weekday(date)] != null ? Number(p.limitByWeekday[U.weekday(date)]) : Number(p.dailyLimitMin) || 240;
    let limitMin = ov.limitMin != null ? Number(ov.limitMin) : baseLimit;
    limitMin = Math.floor(limitMin * energy.factor);
    let goalMin = Math.min(limitMin, Math.floor((Number(p.dailyGoalMin) || limitMin) * energy.factor));
    if (energyKey === 'indisponivel') {
      free = [];
      limitMin = 0;
      goalMin = 0;
    }
    const focus = Number(p.focusMin) || 40;
    const brk = Number(p.breakMin) || 5;
    const netFree = U.sum(free, (w) => netOfWindow(w.end - w.start, focus, brk));
    return {
      date, weekday: U.weekday(date), wake, sleep, grossMin: gross, events, free,
      freeMin: U.sum(free, (w) => w.end - w.start), netFreeMin: netFree,
      capacityMin: Math.min(netFree, limitMin), limitMin, goalMin, energyKey, energy
    };
  }

  function inRanges(min, ranges) {
    return (ranges || []).some((r) => min >= U.toMin(r.start) && min < U.toMin(r.end));
  }

  return { ENERGY, occursOn, eventsOn, subtract, intersect, netOfWindow, dayInfo, inRanges };
})();
