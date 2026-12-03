/* Athena · Excellence Engine — auditoria acadêmica, pendências, classificação de preparação (A–F) e plano corretivo.
 * A classificação é INTERNA e independente da nota da faculdade. Ausência de dados ≠ F.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.excellence = (function () {
  'use strict';
  const U = Athena.util;
  const M = () => Athena.model;
  const MS = () => Athena.mastery;

  const PENDING_TYPES = {
    'nao-estudado': 'Não estudado', superficial: 'Estudado superficialmente', 'sem-comprovacao': 'Falta de comprovação', dificuldade: 'Dificuldade',
    revisao: 'Revisão necessária', 'questoes-pendentes': 'Questões pendentes', excecoes: 'Exceções não consolidadas', material: 'Material indisponível'
  };

  function letter(score) {
    return score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : score >= 40 ? 'E' : 'F';
  }
  const ORDER = ['A', 'B', 'C', 'D', 'E', 'F'];
  const capAt = (g, cap) => (ORDER.indexOf(g) < ORDER.indexOf(cap) ? cap : g);

  function topicFacts(state, t, now) {
    const tasks = state.tasks.filter((x) => x.topicId === t.id);
    const done = (re) => tasks.some((x) => x.status === 'done' && re.test(x.stage));
    const m = MS().topicMastery(state, t.id, now);
    const I = MS().index(state)[t.id] || { attempts: [], evidence: [] };
    const secureHard = I.attempts.filter((x) => x.a.correct && !['guess', 'elimination'].includes(x.a.confidence) && Number((x.q && x.q.difficulty) || 0) >= 3).length
      + I.evidence.filter((e) => e.kind === 'questions' && Number(e.difficulty) >= 3 && Number(e.score) >= 0.7).length;
    const secureBasic = I.attempts.filter((x) => x.a.correct && !['guess', 'elimination'].includes(x.a.confidence)).length + I.evidence.filter((e) => e.kind === 'questions' && Number(e.score) >= 0.7).length;
    const learnedFull = done(/^(learn|deep)$/) && !tasks.some((x) => ['learn', 'deep'].includes(x.stage) && x.status === 'planned') || (t.selfAssessment === 5 && m.status === 'estimado' && m.value >= 75);
    const learnedEssential = done(/^learnE$/);
    return {
      t, m, tasks, signals: MS().signals(state, t.id), learnedFull, learnedEssential,
      studied: learnedFull || learnedEssential || t.selfAssessment >= 4,
      advancedDone: done(/^advanced$/) || secureHard >= 2, proofDone: done(/^proof$/), recallDone: done(/^recall$/) || !!m.parts.recall,
      reviewDone: done(/^review$/) || !!m.parts.retention, secureHard, secureBasic, fundamental: MS().isFundamental(state, t)
    };
  }

  function audit(state, assessmentId, nowArg) {
    const now = nowArg || new Date();
    const a = M().get(state, 'assessments', assessmentId);
    if (!a) return null;
    const leaves = M().leafTopics(state, a.topicIds || []);
    const S = state.settings;
    const facts = leaves.map((t) => topicFacts(state, t, now));
    const n = facts.length || 1;
    const agg = MS().aggregate(state, leaves, now);

    const coverageScore = (U.sum(facts, (f) => (f.learnedFull ? 1 : f.studied ? 0.5 : 0)) / n) * 100;
    const applicationScore = (U.sum(facts, (f) => (f.secureHard >= 2 ? 1 : f.secureHard === 1 ? 0.75 : f.secureBasic >= 2 ? 0.5 : f.secureBasic ? 0.25 : 0)) / n) * 100;
    const retentionScore = (U.sum(facts, (f) => (f.m.parts.retention ? f.m.parts.retention.score : f.reviewDone ? 0.6 : 0)) / n) * 100;
    const errs = state.errors.filter((e) => leaves.some((t) => t.id === e.topicId));
    const vulnTopics = facts.filter((f) => f.signals.length);
    const recoveryScore = errs.length ? (errs.filter((e) => e.resolved).length / errs.length) * 100 : vulnTopics.length ? (1 - vulnTopics.length / n) * 100 : facts.some((f) => f.m.nObs) ? 100 : 0;
    const masteryScore = agg.value || 0;
    const W = S.prepWeights;
    const Wsum = W.mastery + W.coverage + W.application + W.retention + W.recovery;
    const total = (W.mastery * masteryScore + W.coverage * coverageScore + W.application * applicationScore + W.retention * retentionScore + W.recovery * recoveryScore) / Wsum;

    const totalObs = U.sum(facts, (f) => f.m.nObs);
    const anyStudy = facts.some((f) => f.tasks.some((x) => ['done', 'partial'].includes(x.status)));
    let grade = letter(total);
    const reasons = [];
    let status = 'avaliada';
    if (!leaves.length) {
      status = 'nao-avaliada';
      reasons.push('A avaliação ainda não tem conteúdos cadastrados.');
    } else if (!totalObs && !anyStudy) {
      status = 'nao-avaliada';
      reasons.push('Ainda não há estudo nem evidências registradas: a classificação não é F, ela simplesmente ainda não existe.');
    } else if (totalObs < S.minEvidenceSample * Math.max(1, Math.ceil(n / 2))) {
      status = 'preliminar';
      reasons.push(`Poucas evidências (${totalObs} observação(ões)); classificação preliminar.`);
    }
    // Requisitos para A
    const critical = facts.filter((f) => f.fundamental && (!f.studied || (f.m.value != null && f.m.value < 40)));
    const unstudiedFund = facts.filter((f) => f.fundamental && !f.studied);
    const fullCoverage = facts.every((f) => f.learnedFull);
    const allExcellence = facts.every((f) => MS().excellenceCriteria(state, f.t.id, now).met);
    if (grade === 'A') {
      const miss = [];
      if (!fullCoverage) miss.push('cobertura integral');
      if ((agg.value || 0) < S.masteryTarget) miss.push(`domínio estimado ≥ ${S.masteryTarget}%`);
      if (!allExcellence) miss.push('critérios de excelência em todos os assuntos (evidências suficientes e diversificadas)');
      if (applicationScore < 70) miss.push('aplicação satisfatória');
      if (critical.length) miss.push('ausência de lacunas críticas');
      if (miss.length) {
        grade = 'B';
        reasons.push(`Pontuação permitiria A, mas faltam: ${miss.join(', ')}.`);
      }
    }
    if (unstudiedFund.length) {
      const g2 = capAt(grade, 'D');
      if (g2 !== grade) reasons.push(`Assunto(s) fundamental(is) ainda não estudado(s): ${unstudiedFund.map((f) => f.t.name).join(', ')} — classificação limitada a D.`);
      grade = g2;
    } else if (critical.length) {
      const g2 = capAt(grade, 'C');
      if (g2 !== grade) reasons.push('Lacuna crítica em assunto fundamental: classificação limitada a C.');
      grade = g2;
    }

    // Lista de pendências (cada uma com ação executável)
    const pending = [];
    const fixed = (t) => Athena.planner.topicMinutes(state, t);
    facts.forEach((f) => {
      const t = f.t;
      const base = { topicId: t.id, name: t.name, mastery: f.m.value, status: f.m.status };
      if (t.waitingMaterial) pending.push(Object.assign({}, base, { type: 'material', timeMin: 0, action: 'Adicionar o material na Biblioteca e vincular ao assunto' }));
      if (!f.studied) pending.push(Object.assign({}, base, { type: 'nao-estudado', timeMin: fixed(t).learn, action: 'Sessão de aprendizagem' }));
      else if (!f.learnedFull) pending.push(Object.assign({}, base, { type: 'superficial', timeMin: fixed(t).learn - fixed(t).essential, action: 'Aprofundamento + exercícios' }));
      if (f.studied && f.m.nObs < S.minEvidenceSample) pending.push(Object.assign({}, base, { type: 'sem-comprovacao', timeMin: fixed(t).proof, action: 'Exercícios de comprovação' }));
      f.signals.forEach((s) => {
        if (['erros-recorrentes', 'dificuldade-explicar', 'nao-entendi', 'confianca-desempenho', 'comparacao'].includes(s.type))
          pending.push(Object.assign({}, base, { type: 'dificuldade', detail: s.label, timeMin: 25, action: s.type === 'erros-recorrentes' ? 'Recuperar erros do caderno' : 'Nova abordagem + recordação ativa' }));
        if (s.type === 'esquecimento') pending.push(Object.assign({}, base, { type: 'revisao', detail: s.label, timeMin: fixed(t).review, action: 'Revisão com recuperação ativa' }));
        if (s.type === 'acerto-inseguro') pending.push(Object.assign({}, base, { type: 'questoes-pendentes', detail: s.label, timeMin: 15, action: 'Recordação ativa e novas aplicações' }));
        if (s.type === 'so-basico') pending.push(Object.assign({}, base, { type: 'excecoes', detail: s.label, timeMin: fixed(t).practice, action: 'Questões avançadas, exceções e pegadinhas' }));
      });
      if (f.studied && !f.advancedDone && !f.signals.some((s) => s.type === 'so-basico')) pending.push(Object.assign({}, base, { type: 'excecoes', timeMin: fixed(t).practice, action: 'Treino de exceções, casos e pegadinhas' }));
      if (t.review && t.review.nextDue && t.review.nextDue <= U.nowParts(now).date) pending.push(Object.assign({}, base, { type: 'revisao', timeMin: fixed(t).review, action: 'Revisão programada vencida' }));
    });
    const prio = state.schedule.priority || {};
    pending.forEach((p) => (p.priority = prio[p.topicId] != null ? prio[p.topicId] : 50));
    const typeRank = ['material', 'nao-estudado', 'superficial', 'dificuldade', 'sem-comprovacao', 'revisao', 'questoes-pendentes', 'excecoes'];
    pending.sort(U.byKey((p) => typeRank.indexOf(p.type), (p) => -p.priority, (p) => p.name));

    // Plano corretivo (as intervenções são inseridas pelo Planning Engine no cronograma)
    const corrective = [];
    facts.forEach((f) => f.signals.forEach((s) => {
      const map = {
        'erros-recorrentes': 'Revisão direcionada e refazer as questões erradas (recuperação de erros)',
        'acerto-inseguro': 'Recordação ativa e novas aplicações',
        'so-basico': 'Treinamento progressivo com questões avançadas',
        esquecimento: 'Revisão e prática de recuperação',
        'dificuldade-explicar': 'Método alternativo (Feynman/exemplos) + explicação oral',
        'confianca-desempenho': 'Comprovação com questões variadas antes de considerar aprendido',
        comparacao: 'Quadro comparativo + questões de diferenciação',
        'nao-entendi': 'Nova abordagem com outro método'
      };
      const scheduled = state.tasks.find((x) => x.topicId === f.t.id && x.status === 'planned' && (x.extra || /fix-|relearn|recovery|recall|advanced/.test(x.key)));
      corrective.push({ topicId: f.t.id, name: f.t.name, problem: s.label, intervention: map[s.type] || 'Recuperação', scheduled: scheduled ? `${U.fmtDate(scheduled.date, 'short')} ${scheduled.start}` : null });
    }));
    facts.filter((f) => !f.studied).forEach((f) => {
      const sch = state.tasks.find((x) => x.topicId === f.t.id && x.status === 'planned' && /^learn/.test(x.stage));
      corrective.push({ topicId: f.t.id, name: f.t.name, problem: 'Conteúdo não estudado', intervention: 'Sessão de aprendizagem', scheduled: sch ? `${U.fmtDate(sch.date, 'short')} ${sch.start}` : null });
    });

    const days = U.diffDays(U.nowParts(now).date, a.date);
    const plannedFor = state.tasks.filter((x) => x.assessmentId === a.id && x.status === 'planned');
    const pendSched = (state.schedule.pending || []).filter((p) => p.assessmentId === a.id);
    const planning = {
      daysLeft: days, plannedTasks: plannedFor.length, plannedMin: U.sum(plannedFor, (x) => x.durationMin), schedulePending: pendSched.length,
      interventionNeeded: pendSched.some((p) => p.type === 'sem-cobertura') || (days <= 2 && coverageScore < 60)
    };

    return {
      assessmentId, at: new Date(now).toISOString(), status, grade: status === 'nao-avaliada' ? null : grade, reasons,
      score: { total, mastery: masteryScore, coverage: coverageScore, application: applicationScore, retention: retentionScore, recovery: recoveryScore },
      coverage: { total: leaves.length, full: facts.filter((f) => f.learnedFull).length, superficial: facts.filter((f) => f.studied && !f.learnedFull).length, notStudied: facts.filter((f) => !f.studied).length, withoutMaterial: leaves.filter((t) => !(t.materialRefs || []).length).length },
      knowledge: { mastery: agg.value, min: agg.min, evaluated: agg.evaluated, unevaluated: agg.unevaluated, critical: critical.map((f) => f.t.name), exceptionsStudied: facts.filter((f) => f.advancedDone).length },
      application: { advancedTopics: facts.filter((f) => f.secureHard >= 1).length, basicOnly: facts.filter((f) => f.secureBasic && !f.secureHard).length },
      retention: { reviewed: facts.filter((f) => f.reviewDone).length, forgetting: facts.filter((f) => f.signals.some((s) => s.type === 'esquecimento')).length },
      vulnerabilities: facts.flatMap((f) => f.signals.map((s) => ({ topicId: f.t.id, name: f.t.name, type: s.type, label: s.label }))),
      errors: { total: errs.length, open: errs.filter((e) => !e.resolved).length },
      planning, pending, corrective, observations: totalObs,
      dataRefs: `${leaves.length} assunto(s), ${totalObs} observação(ões) de domínio, ${errs.length} erro(s) registrados, ${state.tasks.filter((x) => x.assessmentId === a.id && x.status === 'done').length} tarefa(s) concluída(s).`
    };
  }

  return { audit, letter, PENDING_TYPES, topicFacts };
})();
