/* Athena · Planning Engine — cronograma inteligente, único e reprodutível.
 *
 * Estratégia (heurística determinística, testável; NÃO se declara globalmente ótima):
 *  1. Carrega avaliações futuras e seus assuntos-folha (assunto compartilhado = planejado uma vez, prazo = avaliação mais próxima).
 *     Pré-requisitos não estudados entram no plano com o prazo do dependente.
 *  2. Mede a capacidade líquida real de cada dia (janelas livres, blocos + pausas, limite diário, energia).
 *  3. Calcula prioridades (soma ponderada) e o trabalho por nível de profundidade (1 essencial, 2 completo, 3 excelência).
 *  4. Escolhe a profundidade por assunto com checagem de viabilidade por prazo (EDF):
 *     primeiro cobertura essencial de TODOS; se nem isso couber, os de menor prioridade viram pendência explícita;
 *     depois aprofunda por ordem de prioridade enquanto for viável.
 *  5. Distribui dia a dia: unidades "urgentes" (folga do prazo menor que a capacidade do dia) primeiro;
 *     depois prioridade, equilíbrio entre disciplinas, continuidade e estabilidade (evita mudanças desnecessárias).
 *     Dentro do dia: ordem pedagógica, assuntos densos nos horários produtivos, leves nos de menor energia.
 *  6. Se algo essencial não couber, reduz a profundidade de forma planejada e recalcula (até 4 vezes).
 *  7. Valida conflitos, limites, prazos e dependências; gera relatório de viabilidade e pendências.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.planner = (function () {
  'use strict';
  const U = Athena.util;
  const M = () => Athena.model;
  const L = () => Athena.learning;
  const AV = () => Athena.availability;

  const LEARN_STAGES = ['learnE', 'learn', 'deep'];
  const CONSUMED = ['done', 'partial', 'dismissed'];
  const HORIZON_MAX = 150;

  function chunk(total, focus) {
    if (total <= 0) return [];
    const parts = Math.ceil(total / focus);
    const base = Math.round(total / parts / 5) * 5 || total;
    const out = [];
    let left = total;
    for (let i = 0; i < parts; i++) {
      const m = i === parts - 1 ? left : Math.min(base, left);
      out.push(m);
      left -= m;
    }
    return out.filter((m) => m > 0);
  }

  function topicMinutes(state, t) {
    const base = state.settings.topicMinutes[t.size || 'medium'] || state.settings.topicMinutes.medium;
    const f = Object.assign({}, base, t.fixedMinutes || {});
    if (f.essential == null) f.essential = Math.max(20, Math.round((f.learn * (state.settings.essentialShare || 0.5)) / 5) * 5);
    return f;
  }

  /* ================== contexto ================== */
  function buildContext(state, now) {
    const N = U.nowParts(now);
    const startMin = U.ceilTo(N.min, 5);
    const S = state.settings;
    const P = state.profile;
    const active = state.activeSession && state.activeSession.taskId;

    const missedIds = [];
    const kept = [];
    state.tasks.forEach((t) => {
      if (t.status !== 'planned') return;
      const endDt = U.dt(t.date, U.toMin(t.end));
      const past = endDt <= U.dt(N.date, N.min);
      if (t.id === active) kept.push(t);
      else if (past) missedIds.push(t.id);
      else if (t.locked) kept.push(t);
    });
    const consumedKeys = new Set(state.dismissedKeys || []);
    state.tasks.forEach((t) => t.key && CONSUMED.includes(t.status) && consumedKeys.add(t.key));
    const keptKeys = new Set(kept.map((t) => t.key));
    const prevDate = {};
    state.tasks.forEach((t) => t.status === 'planned' && t.key && (prevDate[t.key] = t.date));

    // Avaliações futuras
    const assessments = state.assessments.filter((a) => M().isUpcoming(a, now)).sort(U.byKey((a) => U.dt(a.date, U.toMin(a.time || '08:00')), (a) => a.id));
    // Prazo de cada assunto-folha
    const deadline = {};
    assessments.forEach((a) => {
      M().leafTopics(state, a.topicIds || []).forEach((t) => {
        const d = { assessment: a, date: a.date, min: U.toMin(a.time || '08:00'), dt: U.dt(a.date, U.toMin(a.time || '08:00')) };
        if (!deadline[t.id] || d.dt < deadline[t.id].dt) deadline[t.id] = d;
      });
    });
    // Pré-requisitos não estudados entram com o prazo do dependente
    let grew = true;
    const prereqAdded = new Set();
    while (grew) {
      grew = false;
      Object.keys(deadline).forEach((tid) => {
        const t = M().get(state, 'topics', tid);
        (t && t.prereqIds ? t.prereqIds : []).forEach((pid) => {
          M().leafTopics(state, [pid]).forEach((p) => {
            const learned = state.tasks.some((x) => x.topicId === p.id && x.status === 'done' && LEARN_STAGES.includes(x.stage)) || p.selfAssessment === 5;
            if (learned) return;
            if (!deadline[p.id] || deadline[p.id].dt > deadline[tid].dt) {
              deadline[p.id] = Object.assign({}, deadline[tid], { viaPrereq: tid });
              prereqAdded.add(p.id);
              grew = true;
            }
          });
        });
      });
    }

    const lastDate = assessments.length ? assessments[assessments.length - 1].date : null;
    const extraHorizon = state.extraUnits.length ? U.addDays(N.date, 13) : N.date;
    let endDate = lastDate && lastDate > extraHorizon ? lastDate : extraHorizon;
    if (U.diffDays(N.date, endDate) > HORIZON_MAX) endDate = U.addDays(N.date, HORIZON_MAX);

    // Dias e capacidade
    const keptByDate = U.groupBy(kept, (t) => t.date);
    const studiedToday = U.sum(state.tasks.filter((t) => t.date === N.date && ['done', 'partial'].includes(t.status)), (t) => Number(t.actualMin) || Number(t.durationMin) || 0);
    // Tempo liberado por conclusão antecipada continua livre (não é preenchido automaticamente).
    const freedByEarly = state.tasks.filter((t) => ['done', 'partial'].includes(t.status) && t.date >= N.date);
    const days = [];
    for (let d = N.date; d <= endDate; d = U.addDays(d, 1)) {
      const occ = (keptByDate[d] || []).map((t) => ({ start: U.toMin(t.start), end: U.toMin(t.end) }))
        .concat(freedByEarly.filter((t) => t.date === d).map((t) => ({ start: U.toMin(t.start), end: U.toMin(t.end) })));
      const info = AV().dayInfo(state, d, { occupied: occ, fromMin: d === N.date ? startMin : null });
      const keptMin = U.sum(keptByDate[d] || [], (t) => t.durationMin);
      const already = d === N.date ? studiedToday : 0;
      const limit = Math.max(0, info.limitMin - keptMin - already);
      const goal = Math.max(0, Math.min(limit, info.goalMin - keptMin - already));
      days.push({ date: d, info, free: info.free, limit, goal, capacity: Math.min(info.netFreeMin, limit) });
    }

    const productive = (P.productiveHours && P.productiveHours.length ? P.productiveHours : (Athena.memory ? Athena.memory.inferredProductive(state) : null)) || [];
    return { state, now, N, startMin, S, P, kept, keptKeys, consumedKeys, missedIds, prevDate, assessments, deadline, prereqAdded, days, productive, endDate };
  }

  // Capacidade até (exclusive) um instante, a partir do dia di.
  function capUntil(ctx, date, min, fromIdx) {
    let cap = 0;
    for (let i = fromIdx || 0; i < ctx.days.length; i++) {
      const day = ctx.days[i];
      if (day.date > date) break;
      if (day.date < date) cap += day.capacity;
      else {
        const before = AV().subtract(day.free, [{ start: min, end: 1440 }]);
        const f = ctx.P.focusMin || 40;
        const b = ctx.P.breakMin || 5;
        cap += Math.min(day.limit, U.sum(before, (w) => AV().netOfWindow(w.end - w.start, f, b)));
      }
    }
    return cap;
  }

  /* ================== unidades de trabalho ================== */
  function interventions(state, topic, now) {
    // Plano corretivo automático derivado das vulnerabilidades (Excellence ↔ Planning).
    const out = [];
    const sig = Athena.mastery.signals(state, topic.id);
    const learned = state.tasks.some((x) => x.topicId === topic.id && x.status === 'done' && LEARN_STAGES.includes(x.stage));
    const find = (t) => sig.find((s) => s.type === t);
    const openErrors = state.errors.filter((e) => e.topicId === topic.id && !e.resolved).length;
    if (openErrors >= 2) out.push({ suffix: `fix-err|${openErrors}`, stage: 'recovery', minutes: 25, objective: `Recuperar ${openErrors} erro(s) em aberto de ${topic.name}.`, instructions: ['Abra o Caderno de erros filtrado por este assunto.', 'Para cada erro: releia a regra, escreva por que a alternativa marcada estava errada.', 'Refaça as questões sem olhar a resposta.'], criterion: 'Acertar com segurança as questões antes erradas.', reason: 'Erros recorrentes' });
    const ins = find('acerto-inseguro');
    if (ins && ins.weight >= 2) out.push({ suffix: `fix-ins|${ins.weight}`, stage: 'recall', minutes: 15, objective: `Transformar acertos inseguros de ${topic.name} em conhecimento: recordação ativa e novas aplicações.`, reason: 'Acertos inseguros' });
    const fg = find('esquecimento');
    if (fg && learned) out.push({ suffix: `fix-fgt|${fg.weight}`, stage: 'review', minutes: 15, objective: `Revisão de recuperação de ${topic.name} (sinais de esquecimento).`, reason: 'Esquecimento' });
    const st = Athena.questions.stagnation(state, topic.id);
    if (st.stagnant) {
      out.push({ suffix: `fix-stg|${st.n}`, stage: 'practice', minutes: 30, stagnant: true, objective: `Protocolo de estagnação em ${topic.name}: conjunto ampliado e variado de exercícios.`, reason: 'Estagnação' });
      (topic.prereqIds || []).forEach((pid) => {
        const pm = Athena.mastery.topicMastery(state, pid, now);
        if (pm.value != null && pm.value < 60) out.push({ suffix: `fix-pre|${pid}`, stage: 'recovery', minutes: 25, objective: `Recuperar fundamentos: ${M().get(state, 'topics', pid).name} (pré-requisito com domínio baixo).`, reason: 'Fundamentos frágeis' });
      });
    }
    return learned ? out : out.filter((x) => x.stage !== 'review');
  }

  function buildTopicUnits(ctx, t, depth, emergency) {
    const { state, S, P } = ctx;
    const dl = ctx.deadline[t.id];
    const fixed = topicMinutes(state, t);
    const focus = Number(P.focusMin) || 40;
    const units = [];
    const key = (stage, i) => `${t.id}|${stage}|${i}`;
    const has = (k) => ctx.consumedKeys.has(k) || ctx.keptKeys.has(k);
    const tasksOf = state.tasks.filter((x) => x.topicId === t.id);
    const doneLearnMin = U.sum(tasksOf.filter((x) => LEARN_STAGES.includes(x.stage) && ['done', 'partial'].includes(x.status)), (x) => x.durationMin);
    const doneEssential = tasksOf.some((x) => x.stage === 'learnE' && x.status === 'done');
    const m = Athena.mastery.topicMastery(state, t.id, ctx.now);
    const masteryHigh = m.status === 'estimado' && m.value >= 75;
    const needLearn = !(t.selfAssessment === 5 || masteryHigh);
    const base = { topicId: t.id, subjectId: t.subjectId, assessmentId: dl.assessment.id, deadlineDate: dl.date, deadlineMin: dl.min, deadlineDt: dl.dt };
    const mk = (stage, i, minutes, extra) => Object.assign({}, base, { key: key(stage, i), stage, minutes, after: [], gapDays: 0, layer: 1 }, extra || {});

    // Pré-requisitos: aprender depois do último bloco de aprendizagem do pré-requisito
    const prereqLast = (t.prereqIds || []).flatMap((pid) => M().leafTopics(state, [pid]).map((p) => `@last:${p.id}`));

    let lastLearn = null;
    if (t.waitingMaterial) return { units: [], waiting: true };
    if (needLearn) {
      let stage;
      let rem;
      if (depth === 1) {
        stage = 'learnE';
        rem = fixed.essential - doneLearnMin;
      } else {
        stage = doneEssential ? 'deep' : 'learn';
        rem = fixed.learn - doneLearnMin;
      }
      const offset = tasksOf.filter((x) => x.stage === stage && ['done', 'partial'].includes(x.status)).length;
      const parts = rem >= 10 ? chunk(rem, focus) : [];
      parts.forEach((mins, i) => {
        const u = mk(stage, offset + i + 1, mins, { part: offset + i + 1, parts: offset + parts.length, layer: stage === 'learnE' ? 1 : 2 });
        u.after = i === 0 ? prereqLast.slice() : [key(stage, offset + i)];
        if (!has(u.key)) units.push(u);
        lastLearn = u.key;
      });
    }
    if (lastLearn || (needLearn && doneLearnMin > 0)) {
      const r = mk('recall', 1, S.recallMinutes || 10, { after: lastLearn ? [lastLearn] : [] });
      if (!has(r.key)) units.push(r);
    }
    const recallKey = key('recall', 1);
    const afterRecall = units.some((u) => u.key === recallKey) ? [recallKey] : lastLearn ? [lastLearn] : [];

    if (emergency && depth === 1) {
      const s = mk('strategic', 1, 15, { after: afterRecall });
      if (!has(s.key)) units.push(s);
    }
    if (depth >= 2) {
      const total = fixed.practice + fixed.correction;
      chunk(total, focus + 10).forEach((mins, i, arr) => {
        const u = mk('practice', i + 1, mins, { layer: 2, part: i + 1, parts: arr.length, after: i === 0 ? afterRecall : [key('practice', i)] });
        if (!has(u.key)) units.push(u);
      });
      // Revisões espaçadas: offsets relativos ao dia em que a aprendizagem for concluída
      if (!emergency) {
        if (lastLearn) {
          const offs = Athena.review.plannedReviewOffsets(S, ctx.N.date, dl.date, t.struggles > 0);
          offs.forEach((o, i) => {
            const u = mk('review', i + 1, fixed.review, { layer: 2, after: [lastLearn], gapDays: o, optional: true });
            if (!has(u.key)) units.push(u);
          });
        } else if (doneLearnMin > 0 || t.selfAssessment >= 4) {
          const due = (t.review && t.review.nextDue) || ctx.N.date;
          if (due < U.addDays(dl.date, -1) || U.diffDays(ctx.N.date, dl.date) <= 2) {
            const u = mk('review', `due-${due}`, fixed.review, { layer: 2, earliest: due < ctx.N.date ? ctx.N.date : due, optional: true });
            if (!has(u.key)) units.push(u);
          }
        }
      }
    }
    if (depth >= 3) {
      const lastPractice = units.filter((u) => u.stage === 'practice').map((u) => u.key).pop();
      const adv = mk('advanced', 1, fixed.practice, { layer: 3, after: lastPractice ? [lastPractice] : afterRecall.slice() });
      if (!has(adv.key)) units.push(adv);
      const crit = Athena.mastery.excellenceCriteria(state, t.id, ctx.now);
      // Comprovação ≥ 1 dia depois da aprendizagem quando há tempo (mede retenção, não só memória imediata).
      const roomy = U.diffDays(ctx.N.date, dl.date) >= 4;
      const pr = mk('proof', 1, fixed.proof, { layer: 3, after: (has(adv.key) ? [] : [adv.key]).concat(roomy && lastLearn ? [lastLearn] : []), gapDays: roomy && lastLearn ? 1 : 0 });
      if (!has(pr.key) && !crit.met) units.push(pr);
    }
    // Demandas persistentes (resíduos, "ainda não entendi", comprovação pedida) e intervenções corretivas
    state.extraUnits.filter((x) => x.topicId === t.id).forEach((x) => {
      if (has(x.key)) return;
      units.push(Object.assign({}, base, { key: x.key, stage: x.stage, minutes: x.minutes, after: [], gapDays: 0, layer: 1, objective: x.objective, instructions: x.instructions, criterion: x.criterion, method: x.method, extra: true, reason: x.reason, earliest: x.earliest }));
    });
    interventions(state, t, ctx.now).forEach((iv) => {
      const k = `${t.id}|${iv.stage}|${iv.suffix}`;
      if (has(k)) return;
      units.push(Object.assign({}, base, { key: k, stage: iv.stage, minutes: iv.minutes, after: [], gapDays: 0, layer: 1, objective: iv.objective, instructions: iv.instructions, criterion: iv.criterion, stagnant: iv.stagnant, extra: true, reason: iv.reason }));
    });
    return { units, needLearn, lastLearn };
  }

  function unitsWork(units) {
    return U.sum(units, (u) => u.minutes);
  }

  /* ================== plano ================== */
  function plan(state, opts) {
    opts = opts || {};
    const now = opts.now || new Date();
    const ctx = buildContext(state, now);
    const { S, N } = ctx;
    const log = [];

    // Modo emergência: prova em ≤ 1 dia com assuntos majoritariamente não estudados.
    const emergency = new Set();
    ctx.assessments.forEach((a) => {
      const days = U.diffDays(N.date, a.date);
      const leaves = M().leafTopics(state, a.topicIds || []);
      if (!leaves.length) return;
      const studied = leaves.filter((t) => state.tasks.some((x) => x.topicId === t.id && x.status === 'done' && LEARN_STAGES.includes(x.stage)) || t.selfAssessment >= 4).length;
      if ((days <= 1 && studied / leaves.length < 0.5) || (opts.emergencyFor || []).concat(state.schedule.manualEmergency || []).includes(a.id)) emergency.add(a.id);
    });
    if (emergency.size) log.push(`Modo emergência ativo para: ${ctx.assessments.filter((a) => emergency.has(a.id)).map((a) => a.name).join(', ')}.`);

    const topics = Object.keys(ctx.deadline).map((id) => M().get(state, 'topics', id)).filter(Boolean).sort(U.byKey((t) => ctx.deadline[t.id].dt, (t) => t.id));

    // Prioridades
    const maxDependents = Math.max(0, ...topics.map((t) => Athena.priority.transitiveDependents(state, t.id).size));
    const valueOf = (a) => Number(a.weight || a.maxScore || 0);
    const maxVal = Math.max(0, ...ctx.assessments.map(valueOf));
    const gradeCache = {};
    const prio = {};
    const prioFactors = {};
    const work2 = {};
    topics.forEach((t) => (work2[t.id] = unitsWork(buildTopicUnits(ctx, t, 2, false).units)));
    topics.forEach((t) => {
      const dl = ctx.deadline[t.id];
      const sub = M().get(state, 'subjects', t.subjectId);
      if (sub && !gradeCache[sub.id]) gradeCache[sub.id] = Athena.grades.compute(state, sub);
      const workUntil = U.sum(topics.filter((x) => ctx.deadline[x.id].dt <= dl.dt), (x) => work2[x.id]);
      const f = Athena.priority.factors(state, t, {
        now, today: N.date, daysLeft: U.diffDays(N.date, dl.date), capacityUntil: capUntil(ctx, dl.date, dl.min), workUntil,
        assessmentShare: maxVal ? valueOf(dl.assessment) / maxVal : null, grade: sub ? gradeCache[sub.id] : null, maxDependents
      });
      let p = Athena.priority.score(S.priorityWeights, f.values);
      if (dl.assessment.hard) p = Math.min(100, p + 8); // Operação Nota Máxima
      prio[t.id] = U.round(p, 1);
      prioFactors[t.id] = f;
    });

    // ---------- escolha de profundidade (viabilidade por prazo) ----------
    const groups = Array.from(new Set(topics.map((t) => ctx.deadline[t.id].dt))).sort((a, b) => a - b);
    const groupInfo = groups.map((g) => {
      const t = topics.find((x) => ctx.deadline[x.id].dt === g);
      const dl = ctx.deadline[t.id];
      return { dt: g, date: dl.date, min: dl.min, cap: capUntil(ctx, dl.date, dl.min) * (S.capacitySafety || 0.9) };
    });
    const eveMin = (a) => (emergency.has(a.id) ? 40 : S.eveReviewMinutes || 80);
    const eveWork = {};
    ctx.assessments.forEach((a) => (eveWork[a.id] = ctx.consumedKeys.has(`eve|${a.id}|1`) ? 0 : eveMin(a)));

    const depth = {};
    const dropped = new Set();
    const waiting = new Set();
    const workCache = {};
    const workAt = (t, d) => {
      const k = `${t.id}:${d}`;
      if (workCache[k] == null) {
        const r = buildTopicUnits(ctx, t, d, emergency.has(ctx.deadline[t.id].assessment.id));
        if (r.waiting) waiting.add(t.id);
        workCache[k] = unitsWork(r.units.filter((u) => !u.optional)) + U.sum(r.units.filter((u) => u.optional), (u) => u.minutes) * 0.5;
      }
      return workCache[k];
    };
    const violation = () => {
      let cum = 0;
      const counted = new Set();
      for (const g of groupInfo) {
        topics.forEach((t) => {
          if (ctx.deadline[t.id].dt <= g.dt && !counted.has(t.id) && !dropped.has(t.id)) {
            counted.add(t.id);
            cum += workAt(t, depth[t.id]);
          }
        });
        ctx.assessments.forEach((a) => {
          const adt = U.dt(a.date, U.toMin(a.time || '08:00'));
          if (adt <= g.dt && !counted.has('eve:' + a.id)) {
            counted.add('eve:' + a.id);
            cum += eveWork[a.id];
          }
        });
        if (cum > g.cap + 0.01) return g;
      }
      return null;
    };
    topics.forEach((t) => (depth[t.id] = 1));
    let v;
    while ((v = violation())) {
      const cands = topics.filter((t) => ctx.deadline[t.id].dt <= v.dt && !dropped.has(t.id) && workAt(t, 1) > 0);
      if (!cands.length) break;
      const worst = cands.sort(U.byKey((t) => prio[t.id], (t) => t.id))[0];
      dropped.add(worst.id);
      log.push(`Sem tempo nem para a cobertura essencial de "${worst.name}" antes de ${ctx.deadline[worst.id].assessment.name}.`);
    }
    const order = topics.filter((t) => !dropped.has(t.id)).sort(U.byKey((t) => (ctx.deadline[t.id].assessment.hard ? 0 : 1), (t) => -prio[t.id], (t) => t.id));
    [2, 3].forEach((level) => {
      if (level === 3 && !S.aimExcellence) return;
      order.forEach((t) => {
        if (level === 3 && emergency.has(ctx.deadline[t.id].assessment.id)) return;
        const prev = depth[t.id];
        depth[t.id] = level;
        if (violation()) depth[t.id] = prev;
      });
    });

    // ---------- distribuição ----------
    let result;
    for (let iter = 0; iter < 5; iter++) {
      result = place(ctx, topics, depth, dropped, prio, emergency, eveMin);
      const reduce = new Set();
      result.unplaced.forEach((u) => {
        if (u.optional || !u.topicId) return;
        if (depth[u.topicId] > 1 && u.layer <= 2) reduce.add(u.topicId);
      });
      if (!reduce.size) break;
      reduce.forEach((id) => {
        depth[id] -= 1;
        log.push(`"${M().get(state, 'topics', id).name}": profundidade reduzida para o nível ${depth[id]} (redução planejada por falta de espaço nas janelas).`);
      });
    }

    // ---------- tarefas, pendências e viabilidade ----------
    const tasks = result.placed.map((u) => toTask(state, u, prio[u.topicId]));
    const pending = [];
    topics.forEach((t) => {
      const dl = ctx.deadline[t.id];
      if (waiting.has(t.id)) pending.push({ topicId: t.id, assessmentId: dl.assessment.id, type: 'material', label: 'Aguardando material', missingMin: work2[t.id], priority: prio[t.id] });
      else if (dropped.has(t.id)) pending.push({ topicId: t.id, assessmentId: dl.assessment.id, type: 'sem-cobertura', label: 'Sem tempo nem para cobertura essencial', missingMin: workAt(t, 1), priority: prio[t.id] });
    });
    const unplacedByTopic = U.groupBy(result.unplaced.filter((u) => !u.optional), (u) => u.topicId || u.assessmentId);
    Object.keys(unplacedByTopic).forEach((k) => {
      const list = unplacedByTopic[k];
      const u0 = list[0];
      if (u0.stage === 'eve') {
        pending.push({ topicId: null, assessmentId: u0.assessmentId, type: 'revisao-vespera', label: 'Revisão geral de véspera não coube', missingMin: unitsWork(list), priority: 100 });
        return;
      }
      if (dropped.has(k)) return;
      const core = list.some((u) => u.layer === 1);
      pending.push({ topicId: k, assessmentId: u0.assessmentId, type: core ? 'sem-cobertura' : 'parcial', label: core ? 'Cobertura essencial não coube antes do prazo' : 'Aprofundamento não coube', missingMin: unitsWork(list), priority: prio[k], keys: list.map((u) => u.key) });
    });

    const coverage = {};
    topics.forEach((t) => {
      if (dropped.has(t.id) || waiting.has(t.id)) coverage[t.id] = 0;
      else {
        const miss = result.unplaced.filter((u) => u.topicId === t.id && !u.optional);
        coverage[t.id] = miss.some((u) => u.layer === 1) ? 0 : miss.some((u) => u.layer === 2) ? 1 : miss.length ? Math.min(2, depth[t.id]) : depth[t.id];
      }
    });

    const netAvailable = U.sum(ctx.days, (d) => d.capacity);
    const plannedMin = U.sum(tasks, (t) => t.durationMin);
    const eveTotal = U.sum(ctx.assessments, (a) => eveWork[a.id]);
    const needComplete = U.sum(topics, (t) => workAt(t, 2)) + eveTotal;
    const needExcellence = U.sum(topics, (t) => workAt(t, 3)) + eveTotal;
    const counts = { excelencia: 0, completa: 0, essencial: 0, pendente: 0 };
    topics.forEach((t) => counts[['pendente', 'essencial', 'completa', 'excelencia'][coverage[t.id]]]++);
    let classification = 'viavel';
    if (counts.pendente) classification = 'critico';
    else if (counts.essencial) classification = 'parcial';
    else if (netAvailable > 0 && (netAvailable - plannedMin) / netAvailable < 0.15) classification = 'margem-reduzida';
    const risks = [];
    if (counts.pendente) risks.push(`${counts.pendente} assunto(s) sem cobertura antes da prova.`);
    if (counts.essencial) risks.push(`${counts.essencial} assunto(s) apenas com cobertura essencial.`);
    if (pending.some((p) => p.type === 'material')) risks.push('Há assuntos aguardando material.');
    if (emergency.size) risks.push('Modo emergência ativo: prioridade para cobertura essencial ampla.');
    ctx.assessments.forEach((a) => {
      const lt = tasks.filter((t) => t.assessmentId === a.id && LEARN_STAGES.includes(t.stage) && t.date === U.addDays(a.date, -1));
      if (lt.length) log.push(`Conteúdo novo de "${a.name}" ficou na véspera por falta de espaço antes; a revisão geral foi preservada.`);
    });

    const feasibility = {
      classification, netAvailableMin: netAvailable, plannedMin, needCompleteMin: needComplete, needExcellenceMin: needExcellence,
      counts, reviews: tasks.filter((t) => t.stage === 'review').length, exercises: U.sum(tasks, (t) => t.exerciseCount || 0),
      risks, topics: topics.length, assessments: ctx.assessments.length
    };
    const violations = validate(state, tasks.concat(ctx.kept), { now });
    if (violations.length) log.push(`ATENÇÃO: ${violations.length} violação(ões) de restrição detectada(s) — ver detalhes.`);

    return {
      tasks, keptIds: ctx.kept.map((t) => t.id), missedIds: ctx.missedIds, pending: pending.sort(U.byKey((p) => -(p.priority || 0))),
      feasibility, coverage, depth, priority: prio, priorityFactors: prioFactors, log, violations,
      emergency: emergency.size ? Array.from(emergency) : null, generatedAt: new Date(now).toISOString()
    };
  }

  function place(ctx, topics, depth, dropped, prio, emergency, eveMin) {
    const { state, P, N } = ctx;
    // Unidades
    let units = [];
    const lastLearnOf = {};
    topics.forEach((t) => {
      if (dropped.has(t.id)) return;
      const r = buildTopicUnits(ctx, t, depth[t.id], emergency.has(ctx.deadline[t.id].assessment.id));
      r.units.forEach((u) => (u.priority = prio[t.id] + (u.extra ? 10 : 0)));
      if (r.lastLearn) lastLearnOf[t.id] = r.lastLearn;
      units = units.concat(r.units);
    });
    // Revisão geral de véspera
    ctx.assessments.forEach((a) => {
      const total = eveMin(a);
      const eveDay = U.addDays(a.date, -1) < N.date ? N.date : U.addDays(a.date, -1);
      chunk(total, Number(P.focusMin) || 40).forEach((mins, i, arr) => {
        const key = `eve|${a.id}|${i + 1}`;
        if (ctx.consumedKeys.has(key) || ctx.keptKeys.has(key)) return;
        units.push({ key, stage: 'eve', minutes: mins, assessmentId: a.id, subjectId: a.subjectId, topicId: null, deadlineDate: a.date, deadlineMin: U.toMin(a.time || '08:00'), deadlineDt: U.dt(a.date, U.toMin(a.time || '08:00')), earliest: eveDay, after: i ? [`eve|${a.id}|${i}`] : [], gapDays: 0, layer: 1, priority: 100, eve: true, part: i + 1, parts: arr.length, title: a.name });
      });
    });
    // Resolve dependências entre assuntos (@last:topicId)
    const keys = new Set(units.map((u) => u.key));
    units.forEach((u) => {
      u.after = u.after.map((k) => (k.startsWith('@last:') ? lastLearnOf[k.slice(6)] : k)).filter((k) => k && keys.has(k));
      const def = state.deferrals[u.key];
      if (def && (!u.earliest || def > u.earliest)) u.earliest = def;
    });
    units.sort(U.byKey((u) => u.deadlineDt, (u) => -u.priority, (u) => u.key));

    const byKey = {};
    units.forEach((u) => (byKey[u.key] = u));
    const placedAt = {}; // key → {date, start, end}
    let pool = units.slice();
    const placed = [];
    const focus = Number(P.focusMin) || 40;
    const brk = Number(P.breakMin) || 5;
    const longBrk = Number(P.longBreakMin) || 15;
    const longEvery = Number(P.longBreakEvery) || 4;
    const groups = Array.from(new Set(units.map((u) => u.deadlineDt))).sort((a, b) => a - b);

    ctx.days.forEach((day, di) => {
      if (!pool.length || day.limit <= 0 || !day.free.length) return;
      // Folga por prazo (EDF): se a folga é menor que a capacidade do dia, as unidades até aquele prazo são urgentes.
      let urgentUntil = -Infinity;
      groups.forEach((g) => {
        const u0 = units.find((u) => u.deadlineDt === g);
        const remWork = U.sum(pool.filter((u) => u.deadlineDt <= g && !u.optional), (u) => u.minutes);
        const remCap = capUntil(ctx, u0.deadlineDate, u0.deadlineMin, di);
        if (remCap - remWork < day.capacity) urgentUntil = Math.max(urgentUntil, g);
      });
      const isUrgent = (u) => (u.eve && u.earliest <= day.date) || (u.deadlineDt <= urgentUntil && !u.optional);
      const predOk = (u, selected) => u.after.every((k) => {
        if (placedAt[k]) return U.addDays(placedAt[k].date, u.gapDays || 0) <= day.date;
        if (byKey[k] && pool.includes(byKey[k])) return (u.gapDays || 0) === 0 && selected.has(k);
        return true;
      });
      const avail = (u, selected) => (!u.earliest || u.earliest <= day.date) && day.date <= u.deadlineDate && predOk(u, selected) &&
        !(u.deadlineDate === day.date && !day.free.some((w) => w.start + u.minutes <= Math.min(w.end, u.deadlineMin)));
      const heavyOk = day.info.energy.allowHeavy;
      const preferLight = day.info.energy.preferLight;

      // seleção do dia
      const selected = new Set();
      const sel = [];
      let used = 0;
      const subjMin = {};
      for (;;) {
        const cands = pool.filter((u) => !selected.has(u.key) && avail(u, selected) && used + u.minutes <= day.limit &&
          (heavyOk || L().STAGES[u.stage].energy !== 'heavy'));
        if (!cands.length) break;
        const score = (u) => {
          let s = u.priority;
          if (isUrgent(u)) s += 1000;
          if (u.after.some((k) => placedAt[k] || selected.has(k))) s += 10; // continuidade
          if (ctx.prevDate[u.key] === day.date) s += 6; // estabilidade
          s -= 8 * ((subjMin[u.subjectId] || 0) / 60); // equilíbrio
          if (preferLight && L().STAGES[u.stage].energy === 'light') s += 15;
          return s;
        };
        cands.sort((a, b) => score(b) - score(a) || (a.key < b.key ? -1 : 1));
        const pick = cands.find((u) => isUrgent(u) || used + u.minutes <= day.goal);
        if (!pick) break;
        selected.add(pick.key);
        sel.push(pick);
        used += pick.minutes;
        subjMin[pick.subjectId] = (subjMin[pick.subjectId] || 0) + pick.minutes;
      }
      if (!sel.length) return;

      // horários
      const rank = {};
      sel.forEach((u, i) => (rank[u.key] = i));
      let remaining = sel.slice();
      let blocks = 0;
      day.free.forEach((w) => {
        let cur = w.start;
        for (;;) {
          const fits = remaining.filter((u) => cur + u.minutes <= w.end && (u.deadlineDate !== day.date || cur + u.minutes <= u.deadlineMin) &&
            u.after.every((k) => {
              if (placedAt[k]) return placedAt[k].date < day.date || placedAt[k].end <= cur;
              return !(byKey[k] && pool.includes(byKey[k]));
            }));
          if (!fits.length) break;
          const prod = AV().inRanges(cur, ctx.productive);
          const low = AV().inRanges(cur, ctx.P.lowEnergyHours);
          const match = (u) => {
            const e = L().STAGES[u.stage].energy;
            if (prod) return e === 'heavy' ? 2 : e === 'medium' ? 1 : 0;
            if (low) return e === 'light' ? 2 : e === 'medium' ? 1 : 0;
            return 0;
          };
          fits.sort((a, b) => (isUrgent(b) - isUrgent(a)) || (match(b) - match(a)) || (rank[a.key] - rank[b.key]));
          const u = fits[0];
          placedAt[u.key] = { date: day.date, start: cur, end: cur + u.minutes };
          placed.push(Object.assign({}, u, { date: day.date, start: cur, end: cur + u.minutes }));
          remaining = remaining.filter((x) => x !== u);
          pool = pool.filter((x) => x !== u);
          cur += u.minutes;
          if (u.minutes >= 20) blocks++;
          cur += blocks && blocks % longEvery === 0 && u.minutes >= 20 ? longBrk : brk;
        }
      });
    });
    return { placed, unplaced: pool };
  }

  function toTask(state, u, prio) {
    const st = L().STAGES[u.stage] || L().STAGES.learn;
    const d = L().details(state, u);
    const xpKey = st.xp;
    const topic = u.topicId ? M().get(state, 'topics', u.topicId) : null;
    return {
      id: 't_' + U.hash(u.key), key: u.key, date: u.date, start: U.fromMin(u.start), end: U.fromMin(u.end), durationMin: u.end - u.start,
      subjectId: u.subjectId, assessmentId: u.assessmentId, topicId: u.topicId || null, stage: u.stage, stageLabel: st.label, layer: u.layer,
      title: topic ? topic.name : `Revisão geral · ${u.title || ''}`, part: u.part || null, parts: u.parts || null,
      method: d.method, methodLabel: d.methodLabel, methodWhy: d.methodWhy, objective: d.objective, instructions: d.instructions, criterion: d.criterion,
      exerciseCount: d.exercises, materials: d.materials, priority: prio == null ? u.priority : prio, energy: st.energy,
      xp: (state.settings.xp[xpKey] || 10), status: 'planned', locked: false, reason: u.reason || null, stagnant: !!u.stagnant, createdAt: new Date().toISOString()
    };
  }

  /* ================== validação de restrições ================== */
  function validate(state, tasks, opts) {
    const out = [];
    const byDate = U.groupBy(tasks.filter((t) => t.status === 'planned'), (t) => t.date);
    Object.keys(byDate).forEach((date) => {
      const list = byDate[date].slice().sort(U.byKey((t) => U.toMin(t.start)));
      const info = AV().dayInfo(state, date);
      for (let i = 1; i < list.length; i++) if (U.toMin(list[i].start) < U.toMin(list[i - 1].end)) out.push({ type: 'sobreposicao', date, a: list[i - 1].id, b: list[i].id });
      list.forEach((t) => {
        const s = U.toMin(t.start);
        const e = U.toMin(t.end);
        if (e - s !== t.durationMin || t.durationMin <= 0) out.push({ type: 'duracao', id: t.id });
        if (s < info.wake || e > info.sleep) out.push({ type: 'fora-do-horario', id: t.id, date });
        info.events.forEach((ev) => {
          if (s < ev.end && e > ev.start) out.push({ type: 'conflito-compromisso', id: t.id, event: ev.label, date });
        });
        if (t.assessmentId) {
          const a = M().get(state, 'assessments', t.assessmentId);
          if (a && U.dt(t.date, e) > U.dt(a.date, U.toMin(a.time || '08:00'))) out.push({ type: 'apos-avaliacao', id: t.id });
        }
      });
      if (!(opts && opts.ignoreLimit)) {
        const total = U.sum(list, (t) => t.durationMin);
        if (total > info.limitMin) out.push({ type: 'limite-diario', date, total, limit: info.limitMin });
      }
    });
    // ordem pedagógica dentro do assunto
    const byTopic = U.groupBy(tasks.filter((t) => t.topicId && t.status === 'planned'), (t) => t.topicId);
    Object.values(byTopic).forEach((list) => {
      const at = (t) => U.dt(t.date, U.toMin(t.start));
      const learn = list.filter((t) => LEARN_STAGES.includes(t.stage));
      const lastLearn = learn.length ? Math.max(...learn.map(at)) : null;
      list.forEach((t) => {
        if (lastLearn != null && ['recall', 'practice', 'advanced', 'proof', 'review'].includes(t.stage) && at(t) < lastLearn && !t.key.includes('fix-')) out.push({ type: 'ordem-pedagogica', id: t.id });
      });
    });
    return out;
  }

  /* ================== aplicação ao estado (único cronograma ativo + versões) ================== */
  function apply(state, result, reason) {
    const snapshot = state.tasks.filter((t) => t.status === 'planned').map((t) => ({ key: t.key, date: t.date, start: t.start, end: t.end, locked: t.locked }));
    if (snapshot.length || state.schedule.generatedAt) {
      state.schedule.versions = (state.schedule.versions || []).concat([{
        id: U.uid('ver'), at: new Date().toISOString(), reason: state.schedule.lastReason || 'plano anterior', tasks: snapshot,
        feasibility: state.schedule.feasibility ? { classification: state.schedule.feasibility.classification, plannedMin: state.schedule.feasibility.plannedMin } : null
      }]).slice(-15);
    }
    const missed = new Set(result.missedIds);
    const kept = new Set(result.keptIds);
    state.tasks.forEach((t) => missed.has(t.id) && (t.status = 'missed'));
    const prev = {};
    state.tasks.forEach((t) => (prev[t.id] = t));
    state.tasks = state.tasks.filter((t) => t.status !== 'planned' || kept.has(t.id));
    const existing = new Set(state.tasks.map((t) => t.id));
    result.tasks.forEach((t) => {
      let id = t.id;
      if (existing.has(id)) id = 't_' + U.hash(t.key + '|' + t.date + '|' + t.start);
      // preserva microetapas já iniciadas se a tarefa só mudou de horário
      if (prev[t.id] && prev[t.id].steps) t.steps = prev[t.id].steps;
      existing.add(id);
      state.tasks.push(Object.assign(t, { id }));
    });
    state.schedule.generatedAt = result.generatedAt;
    state.schedule.feasibility = result.feasibility;
    state.schedule.pending = result.pending;
    state.schedule.coverage = result.coverage;
    state.schedule.depth = result.depth;
    state.schedule.priority = result.priority;
    state.schedule.priorityFactors = {};
    Object.keys(result.priorityFactors || {}).forEach((k) => (state.schedule.priorityFactors[k] = { values: result.priorityFactors[k].values, uncertain: result.priorityFactors[k].uncertain }));
    state.schedule.log = result.log;
    state.schedule.violations = result.violations;
    state.schedule.emergency = result.emergency;
    state.schedule.lastReason = reason || 'replanejamento';
    return state;
  }

  function replan(state, opts) {
    const r = plan(state, opts);
    apply(state, r, opts && opts.reason);
    return r;
  }

  /* Restaura uma versão anterior (desfazer): recoloca as tarefas daquela versão que ainda não passaram. */
  function restoreVersion(state, versionId, now) {
    const v = (state.schedule.versions || []).find((x) => x.id === versionId);
    if (!v) return false;
    const current = plan(state, { now });
    const byKey = {};
    current.tasks.forEach((t) => (byKey[t.key] = t));
    const N = U.nowParts(now || new Date());
    const restored = [];
    v.tasks.forEach((s) => {
      if (U.dt(s.date, U.toMin(s.start)) < U.dt(N.date, N.min)) return;
      const base = byKey[s.key];
      if (!base) return;
      restored.push(Object.assign({}, base, { date: s.date, start: s.start, end: s.end, durationMin: U.toMin(s.end) - U.toMin(s.start), locked: !!s.locked }));
    });
    const result = Object.assign({}, current, { tasks: restored });
    apply(state, result, 'versão restaurada');
    return true;
  }

  return { plan, apply, replan, validate, restoreVersion, buildContext, topicMinutes, chunk, LEARN_STAGES };
})();
