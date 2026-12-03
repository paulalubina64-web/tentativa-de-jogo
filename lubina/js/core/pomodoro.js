/* Lúbina Planner · Pomodoro. Tudo calculado por carimbos de tempo reais (não por contagem de "ticks"):
 * navegar, recarregar, fechar e voltar mantém o tempo correto. Excedente e período com a página fechada só
 * entram no registro com a sua confirmação. Nunca conclui atividade sozinho. */
L.pomo = (function () {
  'use strict';
  const T = L.time;
  const M = L.model;
  function get(s) {
    if (!s.pomo) s.pomo = { phase: 'idle', next: 'foco', cycles: 0, mode: s.settings.pomodoro.mode || 'regressivo' };
    return s.pomo;
  }
  const elapsedMs = (p, ms) => (p.acc || 0) + (p.running ? Math.max(0, ms - p.startedAt) : 0);
  function view(s, ms) {
    const p = get(s);
    const el = elapsedMs(p, ms) / 1000;
    const target = p.targetSec || 0;
    const countdown = p.mode === 'regressivo' && p.phase !== 'idle';
    const reached = countdown && el >= target;
    const away = p.running && p.lastSeen && ms - p.lastSeen > 120000 ? { from: p.lastSeen, sec: (ms - p.lastSeen) / 1000 } : p.away || null;
    return {
      phase: p.phase, next: p.next, breakKind: p.breakKind, mode: p.mode, running: !!p.running, activityId: p.activityId || null, cycles: p.cycles || 0,
      elapsed: el, target, remaining: countdown ? Math.max(0, target - el) : null, over: countdown ? Math.max(0, el - target) : 0, reached,
      progress: countdown ? Math.min(1, target ? el / target : 0) : (el % 3600) / 3600, away, startedFirst: p.firstStartAt || null
    };
  }
  function nextBreakKind(s) {
    const p = get(s);
    const every = Math.max(1, s.settings.pomodoro.every || 2);
    return p.cycles > 0 && p.cycles % every === 0 ? 'longa' : 'curta';
  }
  function start(s, o, ms) {
    const p = get(s);
    const cfg = s.settings.pomodoro;
    const kind = o.kind || 'foco';
    let minutes = o.minutes;
    let breakKind = null;
    if (kind === 'pausa') {
      breakKind = o.breakKind || nextBreakKind(s);
      if (minutes == null) minutes = breakKind === 'longa' ? cfg.long : cfg.short;
    } else if (minutes == null) minutes = cfg.focus;
    Object.assign(p, {
      phase: kind, breakKind, mode: kind === 'pausa' ? 'regressivo' : o.mode || p.mode || cfg.mode, running: true, startedAt: ms, acc: 0,
      targetSec: Math.max(60, Math.round(minutes * 60)), firstStartAt: ms, lastSeen: ms, away: null,
      activityId: kind === 'foco' ? o.activityId || null : p.activityId || null
    });
    if (kind === 'foco' && p.activityId) {
      const a = M.activity(s, p.activityId);
      if (a && !a.rec && !M.done(a)) a.status = 'andamento';
    }
    return p;
  }
  function pause(s, ms) {
    const p = get(s);
    if (!p.running) return p;
    p.acc = elapsedMs(p, ms);
    p.running = false;
    p.startedAt = null;
    p.lastSeen = ms;
    return p;
  }
  function resume(s, ms) {
    const p = get(s);
    if (p.running || p.phase === 'idle') return p;
    p.running = true;
    p.startedAt = ms;
    p.lastSeen = ms;
    return p;
  }
  function seen(s, ms) {
    const p = get(s);
    if (p.running) {
      if (p.lastSeen && ms - p.lastSeen > 120000 && !p.away) p.away = { from: p.lastSeen, sec: (ms - p.lastSeen) / 1000 };
      p.lastSeen = ms;
    }
  }
  // Ajuste da duração durante a sessão (sem valores negativos; mínimo 1 min).
  function adjust(s, deltaMin) {
    const p = get(s);
    if (p.phase === 'idle') return p;
    p.targetSec = Math.max(60, (p.targetSec || 0) + Math.round(deltaMin * 60));
    return p;
  }
  function setTarget(s, minutes) {
    const p = get(s);
    p.targetSec = Math.max(60, Math.round(minutes * 60));
    return p;
  }
  function setMode(s, mode) {
    const p = get(s);
    p.mode = mode === 'livre' ? 'livre' : 'regressivo';
    return p;
  }
  // Opções de quanto contar ao finalizar (o usuário escolhe; nada é presumido).
  function choices(s, ms) {
    const v = view(s, ms);
    const p = get(s);
    const out = { all: Math.round(v.elapsed) };
    if (v.mode === 'regressivo' && v.over > 0) out.target = Math.round(v.target);
    if (p.away) out.untilAway = Math.round(Math.max(0, (p.away.from - (p.startedAt || p.away.from)) / 1000 + (p.acc || 0) / 1000));
    return out;
  }
  // Encerra a fase atual e registra a sessão. countSec = segundos confirmados pelo usuário.
  function finish(s, ms, countSec) {
    const p = get(s);
    if (p.phase === 'idle') return null;
    const v = view(s, ms);
    const sec = Math.max(0, Math.round(countSec != null ? countSec : v.mode === 'regressivo' ? Math.min(v.elapsed, v.target) : v.elapsed));
    const tz = s.settings.tz;
    const rec = {
      id: M.uid('ss'), kind: p.phase, breakKind: p.breakKind || null, activityId: p.phase === 'foco' ? p.activityId : null, mode: p.mode,
      startAt: new Date(p.firstStartAt).toISOString(), endAt: new Date(ms).toISOString(), date: T.at(p.firstStartAt, tz).date,
      sec, overSec: p.mode === 'regressivo' ? Math.max(0, sec - Math.round(v.target)) : 0, plannedSec: p.mode === 'regressivo' ? Math.round(v.target) : null
    };
    if (sec > 0) s.sessions.push(rec);
    if (p.phase === 'foco') {
      p.cycles = (p.cycles || 0) + (sec > 0 ? 1 : 0);
      p.next = 'pausa';
      p.breakKind = nextBreakKind(s);
    } else {
      if (p.breakKind === 'longa') p.cycles = 0;
      p.next = 'foco';
    }
    Object.assign(p, { phase: 'idle', running: false, startedAt: null, acc: 0, firstStartAt: null, away: null, lastSeen: null });
    return rec;
  }
  function skipBreak(s) {
    const p = get(s);
    if (p.phase === 'pausa') Object.assign(p, { phase: 'idle', running: false, startedAt: null, acc: 0, firstStartAt: null });
    if (p.breakKind === 'longa') p.cycles = 0;
    p.next = 'foco';
    return p;
  }
  // Descarta a fase atual sem registrar (com confirmação na interface quando há tempo contado).
  function reset(s) {
    const p = get(s);
    const aid = p.activityId;
    Object.assign(p, { phase: 'idle', running: false, startedAt: null, acc: 0, firstStartAt: null, away: null, targetSec: null });
    p.next = 'foco';
    const a = aid && M.activity(s, aid);
    if (a && a.status === 'andamento') a.status = a.doneMin > 0 ? 'parcial' : 'pendente';
    return p;
  }
  function detach(s) {
    const p = get(s);
    const a = p.activityId && M.activity(s, p.activityId);
    if (a && a.status === 'andamento') a.status = a.doneMin > 0 ? 'parcial' : 'pendente';
    p.activityId = null;
  }
  return { get, view, start, pause, resume, seen, adjust, setTarget, setMode, choices, finish, skipBreak, reset, detach, nextBreakKind };
})();
