/* Athena · ações de domínio (mutações do estado que integram os motores).
 * Uma ação registra o fato UMA vez e cada motor tira suas conclusões (sem registros duplicados):
 * check-in → evidências (Mastery) → revisão (Review) → XP (Gamification) → demandas (Planning).
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.actions = (function () {
  'use strict';
  const U = Athena.util;
  const M = () => Athena.model;
  const G = () => Athena.game;

  function addEvidence(state, topicId, kind, score, extra) {
    const e = Object.assign({ id: U.uid('ev'), topicId, kind, score: U.clamp(Number(score) || 0, 0, 1), weight: 1, at: new Date().toISOString(), source: 'manual' }, extra || {});
    state.evidence.push(e);
    trackWatermark(state, topicId);
    return e;
  }
  function trackWatermark(state, topicId) {
    const t = M().get(state, 'topics', topicId);
    if (!t) return;
    bump(state);
    const m = Athena.mastery.topicMastery(state, topicId);
    if (m.status === 'estimado' && m.value != null) t.lowWatermark = t.lowWatermark == null ? m.value : Math.min(t.lowWatermark, m.value);
  }
  function bump(state) {
    state.meta.rev = (state.meta.rev || 0) + 1;
  }
  function addExtraUnit(state, unit) {
    if (state.extraUnits.some((u) => u.key === unit.key)) return false;
    state.extraUnits.push(Object.assign({ createdAt: new Date().toISOString() }, unit));
    return true;
  }

  /* ---------- check-in de conclusão ---------- */
  function checkIn(state, taskId, r) {
    r = r || {};
    const task = M().get(state, 'tasks', taskId);
    if (!task) return { ok: false };
    const now = r.now ? new Date(r.now) : new Date();
    const today = U.dateStr(now);
    const topic = task.topicId ? M().get(state, 'topics', task.topicId) : null;
    const S = state.settings;
    const focus = state.profile.focusMin || 40;
    const out = { ok: true, xp: 0, needsReplan: false, messages: [] };
    const give = (key, amount, reason) => G().grant(state, key, amount, reason, task.id) && (out.xp += amount);
    task.actualMin = r.actualMin != null ? Number(r.actualMin) : task.actualMin || task.durationMin;
    task.note = r.note || task.note || '';
    task.checkedAt = now.toISOString();

    // Evidências registradas no check-in
    if (topic && r.exercises && Number(r.exercises.total) > 0) {
      addEvidence(state, topic.id, 'questions', Number(r.exercises.correct) / Number(r.exercises.total), { weight: Number(r.exercises.total), difficulty: Number(r.exercises.difficulty) || 2, source: 'check-in', taskId: task.id });
    }
    if (topic && r.recallScore != null) addEvidence(state, topic.id, 'recall', r.recallScore, { source: 'check-in', taskId: task.id });
    if (topic && r.oralScore != null) addEvidence(state, topic.id, 'oral', r.oralScore, { source: 'check-in (autodeclarado)', taskId: task.id });

    const status = r.status || 'done';
    if (status === 'done' || status === 'partial') {
      const achieved = status === 'done' ? 1 : U.clamp(Number(r.achieved == null ? 0.5 : r.achieved), 0, 0.95);
      task.status = status;
      task.completedAt = now.toISOString();
      task.achieved = achieved;
      // Esforço preservado: blocos de estudo concluídos contam em ambos os casos
      const blocks = Math.max(1, Math.round(Math.min(task.actualMin, task.durationMin * 1.5) / focus));
      for (let i = 1; i <= blocks; i++) give(`block:${task.key}:${i}`, S.xp.block, 'Bloco de estudo concluído');
      if (status === 'done') {
        const stageXp = { learnE: 'mission', learn: 'mission', deep: 'mission', recall: 'recall', review: 'review', eve: 'review', recovery: 'recovery', relearn: 'recovery', advanced: 'challenge' }[task.stage];
        if (stageXp) give(`task:${task.key}`, S.xp[stageXp], Athena.learning.STAGES[task.stage].label);
      }
      if (status === 'partial') {
        const remaining = Math.max(10, Math.round((task.durationMin * (1 - achieved)) / 5) * 5);
        const missing = (r.missingItems || []).filter(Boolean);
        addExtraUnit(state, {
          key: `${task.key}|res`, topicId: task.topicId, stage: /learn|deep|relearn/.test(task.stage) ? 'recovery' : task.stage === 'recall' ? 'recall' : 'residual', minutes: remaining,
          objective: missing.length ? `Concluir o que faltou: ${missing.join('; ')}.` : `Concluir o restante de "${task.title}" (${Math.round((1 - achieved) * 100)}% do objetivo).`,
          criterion: task.criterion, reason: 'Tarefa parcialmente concluída', fromTask: task.id
        });
        out.messages.push('Tarefa registrada como parcialmente concluída. Uma tarefa residual com somente o que falta foi criada.');
        out.needsReplan = true;
      }
      if (topic) {
        if (/^(learnE|learn|deep|relearn)$/.test(task.stage)) {
          topic.methodHistory = (topic.methodHistory || []).concat([task.method]).slice(-6);
          const last = !state.tasks.some((x) => x.topicId === topic.id && x.status === 'planned' && x.stage === task.stage && x.id !== task.id);
          if (status === 'done' && last) topic.review = Athena.review.nextTopicReview(topic, 'learned', today, S, { struggling: topic.struggles > 0 });
          out.messages.push('Leitura concluída não é domínio: a próxima etapa é a recordação ativa e, depois, a comprovação.');
        }
        if (task.stage === 'review' || task.stage === 'eve') {
          const res = r.reviewResult || 'good';
          topic.review = Athena.review.nextTopicReview(topic, res, today, S, { struggling: topic.struggles > 0 });
          const learnedAt = state.tasks.filter((x) => x.topicId === topic.id && x.status === 'done' && /learn/.test(x.stage)).map((x) => x.completedAt).sort()[0];
          if (learnedAt && (now - new Date(learnedAt)) / 86400000 >= 1) addEvidence(state, topic.id, 'retention', { good: 1, hard: 0.6, fail: 0 }[res], { source: 'revisão' });
        }
        if (task.stage === 'proof') {
          const okRecall = r.recallScore == null || r.recallScore >= 0.8;
          const okQ = !r.exercises || !r.exercises.total || r.exercises.correct / r.exercises.total >= 0.8;
          if (okRecall && okQ && status === 'done') give(`proof:${task.key}`, S.xp.proof, 'Comprovação de domínio');
          else {
            addExtraUnit(state, { key: `${topic.id}|recovery|proof-${task.id}`, topicId: topic.id, stage: 'recovery', minutes: 25, objective: `A comprovação de ${topic.name} não atingiu o critério: recuperar os pontos que falharam.`, reason: 'Comprovação insuficiente' });
            out.messages.push('A comprovação não atingiu o critério: a aprendizagem fica registrada como parcial e a recuperação entrou no plano.');
            out.needsReplan = true;
          }
        }
        if (r.declaredLearned) {
          addEvidence(state, topic.id, 'declared', 1, { weight: 0, source: 'declaração' });
          const proofKey = `${topic.id}|proof|1`;
          const already = state.tasks.some((x) => x.key === proofKey && ['planned', 'done'].includes(x.status));
          if (!already) {
            addExtraUnit(state, { key: `${topic.id}|proof|req-${today}`, topicId: topic.id, stage: 'proof', minutes: Athena.planner.topicMinutes(state, topic).proof, objective: `Você declarou que aprendeu ${topic.name}. Agora: comprovar.`, reason: 'Declaração de aprendizagem' });
            out.needsReplan = true;
          }
          out.messages.push('Sua declaração foi registrada. Ela não consolida o assunto sozinha: a comprovação foi solicitada.');
        }
        trackWatermark(state, topic.id);
      }
      // demanda persistente atendida
      state.extraUnits = state.extraUnits.filter((u) => u.key !== task.key);
      // atrasou além do previsto → reorganiza o restante do dia
      if (task.actualMin > task.durationMin + 5 && task.date === today) out.needsReplan = true;
    } else if (status === 'missed') {
      task.status = 'missed';
      out.needsReplan = true;
    } else if (status === 'rescheduled') {
      task.status = 'rescheduled';
      state.deferrals[task.key] = r.toDate || U.addDays(today, 1);
      out.needsReplan = true;
    } else if (status === 'dismissed') {
      task.status = 'dismissed';
      if (!state.dismissedKeys.includes(task.key)) state.dismissedKeys.push(task.key);
      out.needsReplan = true;
    } else if (status === 'waiting') {
      task.status = 'waiting';
      if (topic) topic.waitingMaterial = true;
      out.needsReplan = true;
    }
    task.reason = r.reason || task.reason;
    bump(state);
    G().settleSideMissions(state, now);
    out.unlocked = G().checkUnlocks(state);
    return out;
  }

  /* ---------- "Ainda não entendi" ---------- */
  function notUnderstood(state, topicId, ctx) {
    const topic = M().get(state, 'topics', topicId);
    if (!topic) return null;
    topic.struggles = (topic.struggles || 0) + 1;
    if (ctx && ctx.method) topic.methodHistory = (topic.methodHistory || []).concat([ctx.method]).slice(-6);
    const method = Athena.learning.chooseMethod(state, topic, 'relearn');
    const n = topic.struggles;
    const weakPrereqs = (topic.prereqIds || []).map((p) => M().get(state, 'topics', p)).filter(Boolean).filter((p) => {
      const m = Athena.mastery.topicMastery(state, p.id);
      return m.value == null || m.value < 60;
    });
    addExtraUnit(state, { key: `${topic.id}|relearn|${n}`, topicId, stage: 'relearn', minutes: 30, method: method.id, objective: `Entender ${topic.name} por outro caminho: ${method.label}.`, reason: '"Ainda não entendi"' });
    addExtraUnit(state, { key: `${topic.id}|recall|re-${n}`, topicId, stage: 'recall', minutes: 10, objective: `Nova recordação ativa de ${topic.name} após a nova abordagem.`, reason: '"Ainda não entendi"' });
    weakPrereqs.forEach((p) => addExtraUnit(state, { key: `${topic.id}|recovery|pre-${p.id}-${n}`, topicId: p.id, stage: 'recovery', minutes: 25, objective: `Verificar fundamentos: ${p.name} (pré-requisito de ${topic.name}).`, reason: 'Fundamentos para "ainda não entendi"' }));
    // dificuldade antecipa a próxima revisão
    if (topic.review && topic.review.nextDue) topic.review.nextDue = U.dateStr(new Date());
    bump(state);
    return { method, activity: Athena.learning.alternativeActivity(state, topic, method.id), weakPrereqs, questions: Athena.learning.guidingQuestions(topic) };
  }

  /* ---------- "Preciso adaptar meu dia" ---------- */
  function adaptDay(state, date, opts) {
    const ov = Object.assign({}, state.dayOverrides[date] || {});
    ov.adapted = true;
    if (opts.energy) ov.energy = opts.energy;
    if (opts.energy === 'indisponivel') ov.unavailable = true;
    else delete ov.unavailable;
    if (opts.remainingMin != null && opts.remainingMin !== '') {
      const done = U.sum(state.tasks.filter((t) => t.date === date && ['done', 'partial'].includes(t.status)), (t) => t.actualMin || t.durationMin);
      ov.limitMin = done + Number(opts.remainingMin);
    }
    if (opts.cutoff) ov.cutoff = opts.cutoff;
    if (opts.block && opts.block.start && opts.block.end) ov.blocks = (ov.blocks || []).concat([opts.block]);
    state.dayOverrides[date] = ov;
    bump(state);
    return ov;
  }

  /* ---------- sessões (Pomodoro) ---------- */
  function startSession(state, taskId, now) {
    const t = taskId ? M().get(state, 'tasks', taskId) : null;
    const n = now ? new Date(now) : new Date();
    state.activeSession = {
      id: U.uid('ses'), taskId: taskId || null, startedAt: n.toISOString(), startClock: U.fromMin(n.getHours() * 60 + n.getMinutes()),
      plannedMin: t ? t.durationMin : state.profile.focusMin, phase: 'focus', running: true, phaseStartedAt: n.getTime(), elapsedMs: 0,
      focusMsTotal: 0, interruptions: [], cycles: 0, steps: t && t.steps ? t.steps : null
    };
    bump(state);
    return state.activeSession;
  }
  function sessionElapsed(s, nowMs) {
    return s.elapsedMs + (s.running ? (nowMs || Date.now()) - s.phaseStartedAt : 0);
  }
  function pauseSession(state, nowMs) {
    const s = state.activeSession;
    if (!s || !s.running) return;
    s.elapsedMs = sessionElapsed(s, nowMs);
    s.running = false;
    bump(state);
  }
  function resumeSession(state, nowMs) {
    const s = state.activeSession;
    if (!s || s.running) return;
    s.running = true;
    s.phaseStartedAt = nowMs || Date.now();
    bump(state);
  }
  function switchPhase(state, nowMs) {
    const s = state.activeSession;
    if (!s) return;
    const el = sessionElapsed(s, nowMs);
    if (s.phase === 'focus') {
      s.focusMsTotal += el;
      s.cycles += 1;
      s.phase = s.cycles % (state.profile.longBreakEvery || 4) === 0 ? 'long' : 'break';
    } else s.phase = 'focus';
    s.elapsedMs = 0;
    s.phaseStartedAt = nowMs || Date.now();
    s.running = true;
    bump(state);
  }
  function interrupt(state, reason) {
    const s = state.activeSession;
    if (!s) return;
    s.interruptions.push({ at: new Date().toISOString(), reason: reason || '' });
    bump(state);
  }
  function endSession(state, nowMs) {
    const s = state.activeSession;
    if (!s) return null;
    const el = sessionElapsed(s, nowMs);
    const focusMs = s.focusMsTotal + (s.phase === 'focus' ? el : 0);
    const rec = {
      id: s.id, taskId: s.taskId, startedAt: s.startedAt, endedAt: new Date(nowMs || Date.now()).toISOString(), startClock: s.startClock,
      plannedMin: s.plannedMin, netMin: Math.round(focusMs / 60000), interruptions: s.interruptions, cycles: s.cycles
    };
    state.sessions.push(rec);
    state.activeSession = null;
    bump(state);
    return rec;
  }

  /* ---------- flashcards ---------- */
  function rateCard(state, cardId, rating, now) {
    const i = state.flashcards.findIndex((c) => c.id === cardId);
    if (i < 0) return null;
    const today = U.dateStr(now ? new Date(now) : new Date());
    const before = state.flashcards[i];
    const after = Athena.review.rateCard(before, rating, today);
    state.flashcards[i] = after;
    // XP: só a primeira revisão do cartão no dia, cartões ainda não maduros, com teto diário
    const S = state.settings.xp;
    const todayXp = U.sum(state.xpEvents.filter((e) => e.key.startsWith(`card:${today}:`)), (e) => e.amount);
    if (before.interval < 21 && todayXp < S.flashcardDailyCap) G().grant(state, `card:${today}:${cardId}`, S.flashcard, 'Revisão de flashcard', cardId);
    if (after.topicId) trackWatermark(state, after.topicId);
    bump(state);
    G().settleSideMissions(state, now);
    G().checkUnlocks(state);
    return after;
  }

  /* ---------- questões ---------- */
  function answer(state, questionId, chosen, confidence, extra) {
    const q = M().get(state, 'questions', questionId);
    if (!q) return null;
    const openBefore = state.errors.filter((e) => e.questionId === questionId && !e.resolved).map((e) => e.id);
    const r = Athena.questions.recordAttempt(state, q, chosen, confidence, extra);
    // Erro do caderno recuperado com acerto seguro → XP de recuperação (uma vez por erro).
    r.recovered = openBefore.filter((id) => state.errors.some((e) => e.id === id && e.resolved));
    r.recovered.forEach((id) => G().grant(state, `recovery:${id}`, state.settings.xp.recovery, 'Erro recuperado', id));
    if (q.topicId) trackWatermark(state, q.topicId);
    bump(state);
    G().settleSideMissions(state);
    G().checkUnlocks(state);
    return r;
  }

  /* ---------- chefão ---------- */
  function finishBoss(state, assessmentId, answers) {
    let boss = state.bosses.find((b) => b.assessmentId === assessmentId);
    if (!boss) {
      boss = { id: U.uid('boss'), assessmentId, attempts: [] };
      state.bosses.push(boss);
    }
    const ev = G().evaluateBoss(state, boss, answers);
    boss.attempts.push({ at: new Date().toISOString(), pct: ev.pct, win: ev.win, phaseScores: ev.phaseScores, criteria: ev.criteria });
    let xp = 0;
    if (ev.win && G().grant(state, `boss:${boss.id}:win`, state.settings.xp.boss, 'Chefão acadêmico vencido', boss.id)) xp = state.settings.xp.boss;
    bump(state);
    G().checkUnlocks(state);
    return Object.assign(ev, { xp });
  }

  function registerGrade(state, assessmentId, score) {
    const a = M().get(state, 'assessments', assessmentId);
    if (!a) return;
    a.score = score === '' || score == null ? null : Number(score);
    a.status = a.score != null ? 'done' : 'scheduled';
    bump(state);
    G().checkUnlocks(state);
  }

  return { addEvidence, addExtraUnit, checkIn, notUnderstood, adaptDay, startSession, sessionElapsed, pauseSession, resumeSession, switchPhase, interrupt, endSession, rateCard, answer, finishBoss, registerGrade, bump };
})();
