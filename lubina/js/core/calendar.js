/* Lúbina Planner · calendário: recorrência, disponibilidade, ocupação e itens de cada dia. */
L.cal = (function () {
  'use strict';
  const T = L.time;
  const M = L.model;

  /* ---------- recorrência ---------- */
  // rec = { freq: 'daily'|'weekly'|'interval', days: [0..6], every: n, until: 'AAAA-MM-DD'|null }
  function occurs(item, date) {
    if (!item.rec) return item.date === date;
    if (date < item.date) return false;
    if (item.rec.until && date > item.rec.until) return false;
    if ((item.exdates || []).includes(date)) return false;
    const r = item.rec;
    if (r.freq === 'daily') return true;
    if (r.freq === 'weekly') return (r.days && r.days.length ? r.days : [T.weekday(item.date)]).includes(T.weekday(date));
    if (r.freq === 'interval') return T.diffDays(item.date, date) % Math.max(1, r.every || 1) === 0;
    return item.date === date;
  }
  function recLabel(rec) {
    if (!rec) return '';
    let t = rec.freq === 'daily' ? 'Todos os dias' : rec.freq === 'weekly' ? 'Toda semana: ' + (rec.days || []).map((d) => T.WD_SHORT[d]).join(', ') : 'A cada ' + rec.every + ' dias';
    if (rec.until) t += ' · até ' + T.ddmm(rec.until);
    return t;
  }

  /* ---------- disponibilidade ---------- */
  function availability(s, date, overrides) {
    const o = overrides && overrides[date];
    if (o) return Object.assign({ source: 'simulação' }, o);
    const ex = s.availability[date];
    if (ex) return Object.assign({ source: 'data' }, ex);
    const w = s.settings.weekly[T.weekday(date)];
    if (w && w.on) return { windows: w.windows, cap: w.cap, source: 'semana' };
    return { windows: [], cap: 0, source: 'nenhuma' };
  }

  /* ---------- itens de um dia ---------- */
  // Eventos fixos (compromissos, refeições, descansos, indisponibilidades) + provas.
  function eventsOn(s, date) {
    const out = [];
    s.events.forEach((e) => {
      if (!occurs(e, date)) return;
      out.push({ kind: 'event', id: e.id, ev: e, type: e.type, title: e.title, date, start: e.start, end: e.end, occ: e.rec ? date : null });
    });
    s.assessments.forEach((a) => {
      if (a.archivedAt || a.date !== date) return;
      const t = M.assessTime(a);
      if (!t) return;
      if (a.kind === 'prova') out.push({ kind: 'exam', id: a.id, as: a, type: 'prova', title: a.name, date, start: t.start, end: t.end, tbd: t.tbd, period: t.period });
      else out.push({ kind: 'due', id: a.id, as: a, type: a.kind, title: a.name, date, start: a.start != null ? a.start : null, end: a.end != null ? a.end : null });
    });
    return out;
  }
  // Partes de atividades no dia (inclui ocorrências de atividades recorrentes).
  function activitiesOn(s, date, opts) {
    const out = [];
    s.activities.forEach((a) => {
      if (a.archived && !(opts && opts.archived)) return;
      if (a.rec) {
        if (!occurs(a, date)) return;
        const o = (a.occ && a.occ[date]) || {};
        out.push({ kind: 'act', id: a.id, a, date, start: a.start, end: a.start + a.dur, dur: a.dur, occ: date, status: o.status || 'pendente', part: null });
        return;
      }
      (a.parts || []).forEach((p, i) => {
        if (p.date !== date) return;
        out.push({ kind: 'act', id: a.id, a, date, start: p.start, end: p.start + p.dur, dur: p.dur, part: p, partIndex: i, partCount: a.parts.length, status: a.status, partDone: !!p.done });
      });
    });
    return out;
  }
  const isStudy = (it) => it.kind === 'act';

  // Intervalos derivados: espaço curto entre dois blocos de estudo = pausa planejada.
  function breaksOn(s, items) {
    const acts = items.filter(isStudy).sort((x, y) => x.start - y.start);
    const fixed = items.filter((x) => x.kind !== 'act' && x.start != null);
    const out = [];
    for (let i = 1; i < acts.length; i++) {
      const g = acts[i].start - acts[i - 1].end;
      if (g > 0 && g <= Math.max(15, s.settings.breakMin + 5)) {
        const a = acts[i - 1].end;
        const b = acts[i].start;
        if (fixed.some((f) => f.start < b && f.end > a)) continue;
        out.push({ kind: 'break', date: acts[i].date, start: a, end: b, title: 'Intervalo' });
      }
    }
    return out;
  }

  function dayItems(s, date) {
    const ev = eventsOn(s, date);
    const ac = activitiesOn(s, date);
    const all = ev.concat(ac);
    const br = breaksOn(s, all);
    return all.concat(br).sort((x, y) => (x.start == null ? -1 : x.start) - (y.start == null ? -1 : y.start) || (x.kind === 'exam' ? -1 : 1));
  }

  // Intervalos ocupados (para conflitos e para o planejamento).
  function busy(s, date, opts) {
    const out = [];
    eventsOn(s, date).forEach((e) => e.start != null && e.end != null && e.kind !== 'due' && out.push({ s: e.start, e: e.end, item: e, study: false }));
    activitiesOn(s, date).forEach((a) => {
      if (opts && opts.skip && opts.skip(a)) return;
      out.push({ s: a.start, e: a.end, item: a, study: true });
    });
    return out.sort((x, y) => x.s - y.s);
  }

  // Sobreposições de um intervalo com o que já existe no dia.
  function conflicts(s, date, start, end, ignoreId) {
    return busy(s, date).filter((b) => b.item.id !== ignoreId && b.s < end && b.e > start);
  }

  // Todas as sobreposições existentes (para avisos).
  function allConflicts(s, from, to) {
    const out = [];
    T.range(from, to).forEach((d) => {
      const b = busy(s, d);
      for (let i = 0; i < b.length; i++) {
        for (let j = i + 1; j < b.length; j++) {
          if (b[j].s >= b[i].e) break;
          const x = b[i].item;
          const y = b[j].item;
          if (x.id === y.id) continue;
          const allowed = (x.kind === 'event' && y.kind === 'event' && x.type !== 'indisponivel' && y.type !== 'indisponivel') || (x.kind === 'act' && x.partDone) || (y.kind === 'act' && y.partDone);
          if (!allowed) out.push({ date: d, a: x, b: y, start: Math.max(b[i].s, b[j].s), end: Math.min(b[i].e, b[j].e) });
        }
      }
    });
    return out;
  }

  return { occurs, recLabel, availability, eventsOn, activitiesOn, breaksOn, dayItems, busy, conflicts, allConflicts };
})();
