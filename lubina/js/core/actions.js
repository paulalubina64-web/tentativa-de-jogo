/* Lúbina Planner · todas as operações que alteram dados. Cada função recebe o estado e o modifica diretamente. */
L.actions = (function () {
  'use strict';
  const T = L.time;
  const M = L.model;
  const P = L.planner;
  const iso = () => new Date(T.nowMs()).toISOString();
  const now = (s) => T.now(s.settings.tz);
  const touch = (x) => {
    x.updatedAt = iso();
    return x;
  };
  const clone = (x) => JSON.parse(JSON.stringify(x));

  /* ======================= replanejamento + histórico ======================= */
  function snapshot(s, label) {
    const parts = {};
    s.activities.forEach((a) => {
      if (!a.rec) parts[a.id] = clone(a.parts || []);
    });
    s.history.unshift({ id: M.uid('h'), at: iso(), label, parts, unplaced: clone(s.schedule.unplaced || []) });
    s.history = s.history.slice(0, 15);
  }
  function replan(s, mode, label, opts) {
    snapshot(s, label || (mode === 'full' ? 'Planejamento refeito' : 'Replanejamento automático'));
    const r = P.plan(s, Object.assign({ mode: mode || 'stable' }, opts || {}));
    s.schedule.options = null; // recalculadas sob demanda
    return r;
  }
  function undoReplan(s) {
    const h = s.history.shift();
    if (!h) return { ok: false };
    let restored = 0;
    s.activities.forEach((a) => {
      if (a.rec || !h.parts[a.id] || M.done(a) || a.status === 'andamento' || a.archived) return;
      const done = (a.parts || []).filter((p) => p.done);
      const prev = h.parts[a.id].filter((p) => !p.done);
      a.parts = done.concat(prev);
      restored++;
    });
    s.schedule.unplaced = h.unplaced || [];
    const conflicts = P.audit(s).filter((x) => x.type === 'sobreposicao');
    return { ok: true, restored, conflicts: conflicts.length, label: h.label };
  }

  /* ======================= atividades ======================= */
  function blank(o) {
    const t = iso();
    return Object.assign({
      id: M.uid('a'), title: '', subjectId: null, topicIds: [], subtopic: '', type: 'tarefa', dur: 30, doneMin: 0, priority: 'media', status: 'pendente',
      subtasks: [], instr: '', origin: 'manual', parts: [], pinned: false, archived: false, rec: null, due: null, createdAt: t, updatedAt: t
    }, o || {});
  }
  function createActivity(s, d) {
    const a = blank({
      title: String(d.title || '').trim() || 'Nova atividade', subjectId: d.subjectId || null, topicIds: d.topicIds || [], subtopic: d.subtopic || '', type: d.type || 'tarefa',
      dur: Math.max(5, Math.round(d.dur || 30)), priority: d.priority || 'media', instr: d.instr || '', due: d.due || null,
      subtasks: (d.subtasks || []).filter((x) => x && x.t).map((x) => ({ id: M.uid('st'), t: x.t, done: !!x.done }))
    });
    if (d.rec && d.date && d.start != null) {
      Object.assign(a, { rec: d.rec, date: d.date, start: d.start, exdates: [], occ: {} });
    } else if (d.date && d.start != null) {
      a.parts = [{ date: d.date, start: d.start, dur: a.dur }];
      a.pinned = true;
    } else {
      a.plan = { role: 'manual', auto: !!d.autoPlace, deps: [], afterDay: [] };
    }
    s.activities.push(a);
    return a;
  }

  // Edição geral. Para atividades recorrentes: scope = 'one' | 'next' | 'all' e occDate.
  function updateActivity(s, id, patch, scope, occDate) {
    const a = M.activity(s, id);
    if (!a) return null;
    if (a.rec && scope && scope !== 'all' && occDate) {
      if (scope === 'one') {
        a.exdates = (a.exdates || []).concat(occDate);
        const occ = (a.occ || {})[occDate];
        const copy = blank(Object.assign(clone(a), { id: M.uid('a'), rec: null, exdates: null, occ: null, parts: [], recOf: a.id }));
        delete copy.date;
        delete copy.start;
        Object.assign(copy, patch);
        const date = patch.date || occDate;
        const start = patch.start != null ? patch.start : a.start;
        copy.parts = [{ date, start, dur: copy.dur }];
        copy.pinned = true;
        if (occ) Object.assign(copy, { status: occ.status || 'pendente' });
        s.activities.push(copy);
        return copy;
      }
      if (scope === 'next') {
        const next = blank(Object.assign(clone(a), { id: M.uid('a'), exdates: [], occ: {}, recOf: a.id }));
        a.rec = Object.assign({}, a.rec, { until: T.addDays(occDate, -1) });
        Object.assign(next, patch, { date: patch.date || occDate });
        next.rec = Object.assign({}, a.rec, patch.rec || {}, { until: (patch.rec && patch.rec.until) || (a.rec.until && a.rec.until !== T.addDays(occDate, -1) ? a.rec.until : null) });
        s.activities.push(next);
        return next;
      }
    }
    const prevDur = a.dur;
    const timeChanged = patch.date !== undefined || patch.start !== undefined;
    const fields = ['title', 'subjectId', 'topicIds', 'subtopic', 'type', 'priority', 'instr', 'due', 'subtasks', 'status', 'rec'];
    fields.forEach((f) => patch[f] !== undefined && (a[f] = patch[f]));
    if (patch.dur != null) a.dur = Math.max(5, Math.round(patch.dur));
    if (a.rec) {
      if (patch.date) a.date = patch.date;
      if (patch.start != null) a.start = patch.start;
    } else if (timeChanged) {
      if (patch.date && patch.start != null) {
        a.parts = (a.parts || []).filter((p) => p.done).concat([{ date: patch.date, start: patch.start, dur: M.remaining(a) }]);
        a.pinned = true;
        if (a.plan) a.plan.auto = false;
      } else if (patch.date === null) {
        a.parts = (a.parts || []).filter((p) => p.done);
        a.pinned = false;
      }
    } else if (patch.dur != null && patch.dur !== prevDur) {
      resizeParts(a);
    }
    if (patch.dur != null && a.plan) a.plan.userDur = true;
    if (patch.pinned !== undefined) a.pinned = !!patch.pinned;
    if (patch.status === 'concluida' && !a.doneAt) a.doneAt = iso();
    if (patch.status && patch.status !== 'concluida') a.doneAt = null;
    return touch(a);
  }
  // Ajusta as partes agendadas ao novo restante (mantém o início, muda o fim).
  function resizeParts(a) {
    const sp = M.scheduledParts(a);
    if (!sp.length) return;
    let rem = M.remaining(a);
    const sorted = sp.sort((x, y) => T.stamp(x.date, x.start) - T.stamp(y.date, y.start));
    const keep = [];
    sorted.forEach((p, i) => {
      if (rem <= 0) return;
      const d = i === sorted.length - 1 ? rem : Math.min(p.dur, rem);
      keep.push(Object.assign(p, { dur: d }));
      rem -= d;
    });
    a.parts = (a.parts || []).filter((p) => p.done).concat(keep);
  }
  function setDuration(s, id, dur) {
    return updateActivity(s, id, { dur });
  }

  function complete(s, id, occDate) {
    const a = M.activity(s, id);
    if (!a) return null;
    if (a.rec) {
      a.occ = a.occ || {};
      a.occ[occDate] = Object.assign({}, a.occ[occDate], { status: 'concluida', doneAt: iso() });
      return a;
    }
    a.status = 'concluida';
    a.doneAt = iso();
    a.subtasks.forEach((t) => (t.done = true));
    return touch(a);
  }
  function reopen(s, id, occDate) {
    const a = M.activity(s, id);
    if (!a) return null;
    if (a.rec) {
      if (a.occ && a.occ[occDate]) delete a.occ[occDate];
      return a;
    }
    a.status = a.doneMin > 0 ? 'parcial' : 'pendente';
    a.doneAt = null;
    return touch(a);
  }
  // Conclusão parcial: registra o que foi feito, preserva o progresso e deixa só o restante para remarcar.
  function partial(s, id, doneNow) {
    const a = M.activity(s, id);
    if (!a || a.rec) return null;
    doneNow = Math.max(1, Math.round(doneNow));
    if (a.doneMin + doneNow >= a.dur) return complete(s, id);
    const n = now(s);
    const nowSt = n.stamp;
    const sp = M.scheduledParts(a).sort((x, y) => T.stamp(x.date, x.start) - T.stamp(y.date, y.start));
    const started = sp.filter((p) => T.stamp(p.date, p.start) <= nowSt);
    const anchor = started[0] || { date: n.date, start: Math.max(0, n.min - doneNow) };
    const rest = sp.filter((p) => !started.includes(p));
    a.doneMin += doneNow;
    a.parts = (a.parts || []).filter((p) => p.done).concat([{ date: anchor.date, start: anchor.start, dur: doneNow, done: true }]).concat(rest);
    a.status = 'parcial';
    resizeParts(a);
    return touch(a);
  }
  function setStatus(s, id, status) {
    const a = M.activity(s, id);
    if (!a) return null;
    if (status === 'concluida') return complete(s, id);
    a.status = status;
    if (status !== 'concluida') a.doneAt = null;
    return touch(a);
  }

  function duplicate(s, id) {
    const a = M.activity(s, id);
    if (!a) return null;
    const c = clone(a);
    Object.assign(c, {
      id: M.uid('a'), title: a.title + ' (cópia)', origin: 'manual', status: 'pendente', doneMin: 0, doneAt: null, parts: [], pinned: false, archived: false,
      createdAt: iso(), updatedAt: iso(), plan: { role: 'manual', auto: false, deps: [], afterDay: [] }, recOf: null, lessonId: null
    });
    if (c.rec) Object.assign(c, { occ: {}, exdates: [] });
    c.subtasks = (c.subtasks || []).map((t) => ({ id: M.uid('st'), t: t.t, done: false }));
    s.activities.push(c);
    return c;
  }
  // Marcar horário de uma pendência: o planejamento procura o primeiro horário livre que respeite tudo.
  function autoPlace(s, id) {
    const a = M.activity(s, id);
    if (!a) return null;
    a.plan = Object.assign({ role: 'manual', deps: [], afterDay: [] }, a.plan || {}, { auto: true });
    a.pinned = false;
    return a;
  }
  function unpin(s, id) {
    const a = M.activity(s, id);
    if (!a) return null;
    a.pinned = false;
    if (a.origin !== 'auto') a.plan = Object.assign({ role: 'manual', deps: [], afterDay: [] }, a.plan || {}, { auto: true });
    return a;
  }

  /* ---------- lote ---------- */
  function batch(s, ids, op, value) {
    const out = [];
    ids.forEach((id) => {
      const a = M.activity(s, id);
      if (!a) return;
      if (op === 'priority') {
        a.priority = value;
        touch(a);
      } else if (op === 'type') {
        a.type = value;
        touch(a);
      } else if (op === 'archive') {
        a.archived = true;
        touch(a);
      } else if (op === 'unarchive') {
        a.archived = false;
        touch(a);
      } else if (op === 'trash') trash(s, 'activity', id);
      else if (op === 'duplicate') out.push(duplicate(s, id));
      else if (op === 'complete') complete(s, id);
      else if (op === 'date') {
        // value = { date } (mesma hora, nova data) ou { shift: n } dias
        if (a.rec) return;
        const sp = M.scheduledParts(a);
        if (!sp.length) {
          if (value.date) {
            a.parts = (a.parts || []).filter((p) => p.done).concat([{ date: value.date, start: s.settings.dayStart, dur: M.remaining(a) }]);
            a.pinned = true;
          }
        } else {
          sp.forEach((p) => (p.date = value.date || T.addDays(p.date, value.shift || 0)));
          a.pinned = true;
        }
        touch(a);
      }
    });
    return out;
  }

  /* ======================= lixeira ======================= */
  function suppress(s, a) {
    if (a.plan && a.plan.key && !s.meta.suppressed.includes(a.plan.key)) s.meta.suppressed.push(a.plan.key);
  }
  function trash(s, kind, id, extra) {
    const t = { id: M.uid('tr'), kind, deletedAt: iso(), items: {} };
    const take = (coll, pred) => {
      const keep = [];
      const gone = [];
      s[coll].forEach((x) => (pred(x) ? gone : keep).push(x));
      s[coll] = keep;
      if (gone.length) t.items[coll] = (t.items[coll] || []).concat(gone);
      return gone;
    };
    if (kind === 'activity') {
      const gone = take('activities', (a) => a.id === id);
      gone.forEach((a) => suppress(s, a));
      t.title = gone[0] ? gone[0].title : 'Atividade';
    } else if (kind === 'event') {
      t.title = (take('events', (e) => e.id === id)[0] || {}).title || 'Compromisso';
    } else if (kind === 'assessment') {
      t.title = (take('assessments', (e) => e.id === id)[0] || {}).name || 'Avaliação';
    } else if (kind === 'topic') {
      const ids = new Set([id].concat(s.topics.filter((x) => x.parentId === id).map((x) => x.id)));
      const gone = take('topics', (x) => ids.has(x.id));
      t.title = gone[0] ? gone[0].name : 'Assunto';
      t.topicLinks = {};
      s.activities.forEach((a) => {
        const before = a.topicIds || [];
        const after = before.filter((x) => !ids.has(x));
        if (after.length !== before.length) {
          t.topicLinks[a.id] = before;
          a.topicIds = after;
        }
      });
      s.lessons.forEach((l) => (l.topicIds = (l.topicIds || []).filter((x) => !ids.has(x))));
    } else if (kind === 'subject') {
      const sub = take('subjects', (x) => x.id === id)[0];
      t.title = sub ? sub.name : 'Matéria';
      take('topics', (x) => x.subjectId === id);
      take('lessons', (x) => x.subjectId === id);
      take('assessments', (x) => x.subjectId === id);
      take('activities', (x) => x.subjectId === id).forEach((a) => suppress(s, a));
    }
    if (extra) Object.assign(t, extra);
    s.trash.unshift(t);
    M.repair(s);
    return t;
  }
  function restore(s, trashId) {
    const i = s.trash.findIndex((t) => t.id === trashId);
    if (i < 0) return null;
    const t = s.trash[i];
    Object.keys(t.items).forEach((coll) => {
      const have = new Set(s[coll].map((x) => x.id));
      t.items[coll].forEach((x) => !have.has(x.id) && s[coll].push(x));
    });
    (t.items.activities || []).forEach((a) => {
      if (a.plan && a.plan.key) s.meta.suppressed = s.meta.suppressed.filter((k) => k !== a.plan.key);
    });
    if (t.topicLinks) {
      Object.keys(t.topicLinks).forEach((aid) => {
        const a = M.activity(s, aid);
        if (a) a.topicIds = t.topicLinks[aid];
      });
    }
    s.trash.splice(i, 1);
    return t;
  }
  function purge(s, trashId) {
    s.trash = s.trash.filter((t) => t.id !== trashId);
    M.repair(s);
  }
  function emptyTrash(s) {
    s.trash = [];
    M.repair(s);
  }

  /* ======================= eventos (compromissos, refeições, pausas) ======================= */
  function createEvent(s, d) {
    const e = { id: M.uid('ev'), type: d.type || 'compromisso', title: String(d.title || '').trim() || M.EVENT_TYPES[d.type || 'compromisso'], date: d.date, start: d.start, end: d.end, rec: d.rec || null, exdates: [], note: d.note || '' };
    s.events.push(e);
    return e;
  }
  function updateEvent(s, id, patch, scope, occDate) {
    const e = M.byId(s.events, id);
    if (!e) return null;
    if (e.rec && scope === 'one' && occDate) {
      e.exdates = (e.exdates || []).concat(occDate);
      const c = Object.assign(clone(e), { id: M.uid('ev'), rec: null, exdates: [], recOf: e.id, date: occDate }, patch);
      s.events.push(c);
      return c;
    }
    if (e.rec && scope === 'next' && occDate) {
      const c = Object.assign(clone(e), { id: M.uid('ev'), exdates: [], recOf: e.id }, patch, { date: patch.date || occDate });
      c.rec = Object.assign({}, e.rec, patch.rec || {});
      e.rec = Object.assign({}, e.rec, { until: T.addDays(occDate, -1) });
      s.events.push(c);
      return c;
    }
    ['type', 'title', 'date', 'start', 'end', 'note', 'rec'].forEach((f) => patch[f] !== undefined && (e[f] = patch[f]));
    return e;
  }
  function deleteEvent(s, id, scope, occDate) {
    const e = M.byId(s.events, id);
    if (!e) return null;
    if (e.rec && scope === 'one' && occDate) {
      e.exdates = (e.exdates || []).concat(occDate);
      return { kind: 'exdate', id, occDate };
    }
    if (e.rec && scope === 'next' && occDate && occDate > e.date) {
      const prev = e.rec.until;
      e.rec = Object.assign({}, e.rec, { until: T.addDays(occDate, -1) });
      return { kind: 'until', id, prev };
    }
    return trash(s, 'event', id);
  }
  function deleteActivity(s, id, scope, occDate) {
    const a = M.activity(s, id);
    if (!a) return null;
    if (a.rec && scope === 'one' && occDate) {
      a.exdates = (a.exdates || []).concat(occDate);
      return { kind: 'exdate', id, occDate };
    }
    if (a.rec && scope === 'next' && occDate && occDate > a.date) {
      const prev = a.rec.until;
      a.rec = Object.assign({}, a.rec, { until: T.addDays(occDate, -1) });
      return { kind: 'until', id, prev };
    }
    return trash(s, 'activity', id);
  }
  function undoDelete(s, r) {
    if (!r) return;
    if (r.kind === 'exdate') {
      const x = M.activity(s, r.id) || M.byId(s.events, r.id);
      if (x) x.exdates = (x.exdates || []).filter((d) => d !== r.occDate);
    } else if (r.kind === 'until') {
      const x = M.activity(s, r.id) || M.byId(s.events, r.id);
      if (x) x.rec = Object.assign({}, x.rec, { until: r.prev || null });
    } else if (r.id) restore(s, r.id);
  }

  /* ======================= matérias, assuntos, avaliações ======================= */
  function createSubject(s, d) {
    const used = new Set(s.subjects.map((x) => x.color));
    const sub = {
      id: M.uid('sub'), name: String(d.name || '').trim() || 'Nova matéria', color: d.color || M.PALETTE.find((c) => !used.has(c)) || M.PALETTE[0], cover: null,
      gradeRule: d.gradeRule || 'soma', passing: d.passing != null ? d.passing : 70, goal: d.goal || '', archived: false, createdAt: iso()
    };
    s.subjects.push(sub);
    return sub;
  }
  function updateSubject(s, id, patch) {
    const sub = M.subject(s, id);
    if (!sub) return null;
    ['name', 'color', 'gradeRule', 'passing', 'goal', 'scale'].forEach((f) => patch[f] !== undefined && (sub[f] = patch[f]));
    return sub;
  }
  function archiveSubject(s, id, on) {
    const sub = M.subject(s, id);
    if (!sub) return null;
    sub.archived = !!on;
    s.activities.forEach((a) => {
      if (a.subjectId !== id) return;
      if (on && !M.done(a) && !a.archived) {
        a.archived = true;
        a.archivedBy = 'materia';
      } else if (!on && a.archivedBy === 'materia') {
        a.archived = false;
        a.archivedBy = null;
      }
    });
    return sub;
  }
  function createTopic(s, d) {
    const order = s.topics.filter((t) => t.subjectId === d.subjectId).length;
    const t = { id: M.uid('t'), subjectId: d.subjectId, name: String(d.name || '').trim() || 'Novo assunto', official: d.official !== false, complementary: d.official === false, module: false,
      parentId: d.parentId || null, difficulty: d.difficulty || 'media', order, note: d.note || '' };
    s.topics.push(t);
    return t;
  }
  function updateTopic(s, id, patch) {
    const t = M.topic(s, id);
    if (!t) return null;
    ['name', 'parentId', 'note', 'official'].forEach((f) => patch[f] !== undefined && (t[f] = patch[f]));
    if (patch.official !== undefined) t.complementary = !patch.official && !t.module;
    if (patch.difficulty && patch.difficulty !== t.difficulty) {
      t.difficulty = patch.difficulty;
      applyDifficulty(s, t.subjectId);
    }
    return t;
  }
  // Dificuldade → prioridade, tempo de revisão, quantidade de questões e revisão extra (recuperação).
  const DIFF_W = { facil: 1, media: 2, dificil: 3 };
  function groupDifficulty(s, a) {
    const ts = (a.topicIds || []).map((id) => M.topic(s, id)).filter(Boolean);
    if (!ts.length) return 'media';
    const w = Math.max(...ts.map((t) => DIFF_W[t.difficulty] || 2));
    return w === 3 ? 'dificil' : ts.every((t) => t.difficulty === 'facil') ? 'facil' : 'media';
  }
  function applyDifficulty(s, subjectId) {
    s.activities.forEach((a) => {
      if (a.subjectId !== subjectId || a.origin !== 'auto' || M.done(a) || !a.plan) return;
      const d = groupDifficulty(s, a);
      const r = a.plan.role;
      if (['read', 'flash'].includes(r) && !a.plan.userDur) {
        const base = a.plan.baseDur || a.dur;
        a.dur = Math.max(5, Math.round((base * (d === 'dificil' ? 1.5 : d === 'facil' ? 0.75 : 1)) / 5) * 5);
        resizeParts(a);
      }
      if (r === 'learnq' && !a.plan.userDur) {
        const q = d === 'dificil' ? 7 : 5;
        a.dur = q * (s.settings.questionMin || 2) + 5;
        a.title = a.title.replace(/— \d+ questões de aprendizagem/, '— ' + q + ' questões de aprendizagem');
        if (a.subtasks[0]) a.subtasks[0].t = 'Resolver ' + q + ' questões (≈ ' + q * (s.settings.questionMin || 2) + ' min)';
        resizeParts(a);
      }
      if (['video', 'learnq', 'consol'].includes(r)) a.priority = d === 'dificil' ? 'alta' : r === 'video' ? 'alta' : 'media';
    });
    // revisão extra para assuntos difíceis (recuperação), criada uma vez e nunca recriada se você excluir
    s.topics.filter((t) => t.subjectId === subjectId).forEach((t) => {
      const key = subjectId + ':extra:' + t.id;
      const have = s.activities.find((a) => a.plan && a.plan.key === key);
      if (t.difficulty === 'dificil' && !have && !s.meta.suppressed.includes(key)) {
        const vids = s.activities.filter((a) => a.plan && a.plan.role === 'video' && (a.topicIds || []).includes(t.id));
        if (!vids.length) return;
        const exam = vids[0].plan.examId;
        s.activities.push(blank({
          title: t.name + ' — Revisão extra (assunto difícil)', subjectId, topicIds: [t.id], type: 'revisao', dur: 20, priority: 'alta', origin: 'auto',
          subtasks: [{ id: M.uid('st'), t: 'Reler o resumo e refazer as questões erradas', done: false }],
          plan: { role: 'extra', seq: 600, afterDay: vids.map((v) => v.id), examId: exam, key }
        }));
      } else if (t.difficulty !== 'dificil' && have && !M.done(have) && !have.doneMin) {
        s.activities = s.activities.filter((a) => a !== have);
      }
    });
  }
  function createAssessment(s, d) {
    const a = { id: M.uid('as'), subjectId: d.subjectId, name: String(d.name || '').trim() || 'Avaliação', kind: d.kind || 'prova', date: d.date || null, period: d.period || null,
      start: d.start != null ? d.start : null, end: d.end != null ? d.end : null, max: d.max != null && d.max !== '' ? +d.max : null, score: d.score != null && d.score !== '' ? +d.score : null,
      weight: d.weight != null && d.weight !== '' ? +d.weight : 1, goal: d.goal || null, provisional: !!d.provisional, note: d.note || '' };
    s.assessments.push(a);
    return a;
  }
  function updateAssessment(s, id, patch) {
    const a = M.assessment(s, id);
    if (!a) return null;
    ['name', 'kind', 'date', 'period', 'start', 'end', 'max', 'score', 'weight', 'goal', 'provisional', 'note', 'subjectId'].forEach((f) => patch[f] !== undefined && (a[f] = patch[f]));
    return a;
  }
  function archiveAssessment(s, id, on) {
    const a = M.assessment(s, id);
    if (!a) return null;
    a.archivedAt = on ? iso() : null;
    s.activities.forEach((x) => {
      if (!x.plan || x.plan.examId !== id) return;
      if (on && !M.done(x) && !x.archived) {
        x.archived = true;
        x.archivedBy = 'prova';
      } else if (!on && x.archivedBy === 'prova') {
        x.archived = false;
        x.archivedBy = null;
      }
    });
    return a;
  }
  // Depois da prova: o ciclo de preparação sai da agenda principal (arquivado, nunca apagado).
  function archivePastExams(s) {
    const n = now(s);
    let count = 0;
    s.assessments.forEach((a) => {
      if (a.kind !== 'prova' || !a.date || a.doneAuto) return;
      const t = M.assessTime(a);
      if (T.stamp(t.date, t.end) > n.stamp) return;
      a.doneAuto = true;
      s.activities.forEach((x) => {
        if (x.plan && x.plan.examId === a.id && !M.done(x) && !x.archived) {
          x.archived = true;
          x.archivedBy = 'prova';
          count++;
        }
      });
    });
    return count;
  }
  // Conferência de cobertura: "não foi abordado" cria o estudo complementar (sem inventar videoaula).
  function notCovered(s, id) {
    const a = M.activity(s, id);
    if (!a) return null;
    const key = (a.plan && a.plan.key ? a.plan.key : a.id) + ':complementar';
    if (s.activities.some((x) => x.plan && x.plan.key === key)) return null;
    complete(s, id);
    a.coverResult = 'nao-abordado';
    const name = a.title.split(' — ')[0];
    const n = blank({
      title: name + ' — Estudo por material complementar', subjectId: a.subjectId, topicIds: a.topicIds.slice(), type: 'resumo', dur: 30, priority: 'alta', origin: 'auto',
      instr: 'O assunto não foi abordado nas videoaulas selecionadas. Estude por material complementar (livro, resumo ou lei seca) e produza o resumo.',
      subtasks: [{ id: M.uid('st'), t: 'Estudar o tema por material complementar', done: false }, { id: M.uid('st'), t: 'Produzir resumo manuscrito', done: false }],
      plan: { role: 'complementar', seq: (a.plan && a.plan.seq ? a.plan.seq + 0.5 : 50), deps: [a.id], examId: a.plan && a.plan.examId, key }
    });
    s.activities.push(n);
    return n;
  }
  function covered(s, id) {
    const a = complete(s, id);
    if (a) a.coverResult = 'abordado';
    return a;
  }

  /* ======================= tempo estudado ======================= */
  function spentOf(s, id) {
    const sec = s.sessions.filter((x) => x.kind === 'foco' && x.activityId === id).reduce((x, y) => x + y.sec, 0);
    const man = s.timeLog.filter((x) => x.activityId === id).reduce((x, y) => x + y.min, 0);
    return Math.max(0, Math.round(sec / 60 + man));
  }
  // Correção manual: grava só a diferença, para que manual + automático nunca contem duas vezes.
  function setSpent(s, id, min) {
    const cur = spentOf(s, id);
    const delta = Math.round(min) - cur;
    if (!delta) return 0;
    s.timeLog.push({ id: M.uid('tl'), activityId: id, min: delta, date: now(s).date, at: iso() });
    return delta;
  }
  function studiedOn(s, date) {
    const sec = s.sessions.filter((x) => x.kind === 'foco' && x.date === date).reduce((x, y) => x + y.sec, 0);
    const man = s.timeLog.filter((x) => x.date === date).reduce((x, y) => x + y.min, 0);
    return Math.max(0, Math.round(sec / 60 + man));
  }
  function studiedBetween(s, from, to) {
    return T.range(from, to).reduce((x, d) => x + studiedOn(s, d), 0);
  }
  function studiedBySubject(s) {
    const out = {};
    const sid = (aid) => {
      const a = M.activity(s, aid);
      return a ? a.subjectId || '_' : '_';
    };
    s.sessions.forEach((x) => x.kind === 'foco' && (out[sid(x.activityId)] = (out[sid(x.activityId)] || 0) + x.sec / 60));
    s.timeLog.forEach((x) => (out[sid(x.activityId)] = (out[sid(x.activityId)] || 0) + x.min));
    return out;
  }
  // Progresso do dia: atividades acadêmicas (refeições e compromissos não contam).
  function dayProgress(s, date) {
    const items = L.cal.activitiesOn(s, date);
    const ids = new Map();
    items.forEach((it) => {
      const key = it.a.id + (it.occ ? '@' + it.occ : '');
      const doneIt = it.occ ? it.status === 'concluida' : M.done(it.a) || it.partDone;
      const prev = ids.get(key);
      ids.set(key, { done: prev ? prev.done && doneIt : doneIt, min: (prev ? prev.min : 0) + it.dur });
    });
    let done = 0;
    let planned = 0;
    ids.forEach((v) => {
      if (v.done) done++;
      planned += v.min;
    });
    return { done, total: ids.size, pct: ids.size ? Math.round((done / ids.size) * 100) : 0, plannedMin: planned, studiedMin: studiedOn(s, date) };
  }

  /* ======================= opções de ampliação ======================= */
  function applyOption(s, opt) {
    if (opt.overrides) Object.keys(opt.overrides).forEach((d) => (s.availability[d] = Object.assign({}, opt.overrides[d], { note: (opt.overrides[d].note ? opt.overrides[d].note + ' ' : '') + '(ampliado por você)' })));
    if (opt.breakMin != null) s.settings.breakMin = opt.breakMin;
    return replan(s, 'full', 'Ampliação aplicada: ' + opt.desc);
  }

  /* ======================= restaurações ======================= */
  function restoreInitial(s) {
    const isSeedAct = (a) => a.subjectId === 'sub_dr' || a.subjectId === 'sub_pc';
    s.activities = s.activities.filter((a) => !(isSeedAct(a) && (a.origin === 'auto' || a.lessonId)));
    s.lessons = s.lessons.filter((l) => !l.seed);
    s.topics = s.topics.filter((t) => !t.seed);
    s.assessments = s.assessments.filter((a) => !['sub_dr', 'sub_pc'].includes(a.subjectId));
    s.subjects = s.subjects.filter((x) => !x.seed);
    s.events = s.events.filter((e) => !e.seed);
    ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'].forEach((d) => delete s.availability[d]);
    s.meta.suppressed = s.meta.suppressed.filter((k) => !/^sub_(dr|pc):/.test(k));
    s.templates = s.templates.filter((t) => !/^tpl_(integral|manha|pos_prova)$/.test(t.id));
    s.trash = s.trash.filter((t) => !Object.values(t.items).some((arr) => arr.some((x) => x.seed || ['sub_dr', 'sub_pc'].includes(x.subjectId) || ['sub_dr', 'sub_pc'].includes(x.id))));
    // atividades manuais ligadas às matérias iniciais continuam, religadas às matérias recriadas (mesmos identificadores)
    L.seed.build(s);
    return replan(s, 'full', 'Planejamento inicial restaurado');
  }
  function restoreSettings(s) {
    const tz = s.settings.tz;
    s.settings = M.defaultSettings();
    s.settings.tz = tz;
  }

  // Aplica um modelo de rotina a uma data (janelas, limite e refeições).
  function applyTemplate(s, tplId, date) {
    const t = s.templates.find((x) => x.id === tplId);
    if (!t) return null;
    s.availability[date] = { windows: clone(t.windows), cap: t.cap, note: 'Modelo: ' + t.name };
    (t.meals || []).forEach((m) => {
      if (!s.events.some((e) => e.date === date && e.type === 'refeicao' && e.start === m.s)) createEvent(s, { type: 'refeicao', title: m.title, date, start: m.s, end: m.e });
    });
    return s.availability[date];
  }

  return {
    snapshot, replan, undoReplan, createActivity, updateActivity, setDuration, complete, reopen, partial, setStatus, duplicate, autoPlace, unpin, batch,
    trash, restore, purge, emptyTrash, createEvent, updateEvent, deleteEvent, deleteActivity, undoDelete,
    createSubject, updateSubject, archiveSubject, createTopic, updateTopic, applyDifficulty, groupDifficulty, createAssessment, updateAssessment, archiveAssessment,
    archivePastExams, notCovered, covered, spentOf, setSpent, studiedOn, studiedBetween, studiedBySubject, dayProgress, applyOption, restoreInitial, restoreSettings, applyTemplate
  };
})();
