/* Athena · ambiente de DEMONSTRAÇÃO (dados fictícios).
 * Usado SOMENTE no banco separado "athena-demo". A plataforma principal começa vazia.
 * Os dados são construídos passando pelos próprios motores (planejador, check-in, questões, flashcards),
 * para que a demonstração mostre o comportamento real — mas nomes, questões e notas são inventados e rotulados.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.demo = (function () {
  'use strict';
  const U = Athena.util;

  function build(nowArg) {
    const A = Athena;
    const now = nowArg ? new Date(nowArg) : new Date();
    const today = U.dateStr(now);
    const s = A.model.emptyState();
    s.meta.demo = true;
    Object.assign(s.profile, {
      name: 'Estudante (demo)', university: 'Universidade Fictícia', course: 'Direito', semester: '5º período',
      wake: '07:00', sleep: '23:30', dailyLimitMin: 240, dailyGoalMin: 180, focusMin: 40, breakMin: 5,
      productiveHours: [{ start: '08:00', end: '11:00' }], preferredMethods: ['exemplos', 'mapa-mental'], onboarding: { step: 0, done: true, skipped: [] }
    });
    s.profile.motivation.goals = 'Média acima de 9 (exemplo fictício).';
    s.commitments.push(
      { id: 'demo_c1', title: 'Estágio (fictício)', kind: 'fixed', start: '13:00', end: '17:00', travelBefore: 30, travelAfter: 30, recurrence: { weekdays: [1, 3, 5], from: null, until: null } },
      { id: 'demo_c2', title: 'Almoço', kind: 'protected', start: '12:00', end: '13:00', travelBefore: 0, travelAfter: 0, recurrence: { weekdays: [0, 1, 2, 3, 4, 5, 6], from: null, until: null } }
    );
    const grading = { type: 'cumulative', scale: 100, passMark: 60, target: 90, recovery: { enabled: false, type: 'average', passMark: 50 }, rounding: null };
    const sub1 = { id: 'demo_s1', name: 'Direito Civil — Reais (demo)', color: '#b9a7da', icon: '⚖️', difficulty: 4, classes: [{ weekday: 2, start: '19:00', end: '22:00' }], grading };
    const sub2 = { id: 'demo_s2', name: 'Processo Civil (demo)', color: '#a8b89a', icon: '📜', difficulty: 3, classes: [{ weekday: 4, start: '19:00', end: '22:00' }], grading };
    s.subjects.push(sub1, sub2);
    s.teachers.push({ id: 'demo_p1', name: 'Prof. Fictício', style: 'Cobra exceções e prazos (anotação fictícia).' });
    sub1.teacherId = 'demo_p1';
    const mk = (sub, names, extra) => names.map((n, i) => {
      const t = A.model.newTopic(sub.id, n, Object.assign({ id: `${sub.id}_t${i + 1}`, order: i }, extra && extra[i] ? extra[i] : {}));
      s.topics.push(t);
      return t;
    });
    const t1 = mk(sub1, ['Posse: conceito e teorias', 'Classificação da posse', 'Efeitos da posse', 'Propriedade: aquisição', 'Servidões', 'Usufruto'], [{ size: 'medium', relevance: 5 }, { size: 'short' }, { size: 'medium' }, { size: 'long', relevance: 5 }, { size: 'short' }, { size: 'short' }]);
    t1[1].prereqIds = [t1[0].id];
    t1[2].prereqIds = [t1[0].id];
    const t2 = mk(sub2, ['Petição inicial', 'Tutela provisória', 'Contestação', 'Prazos processuais'], [{ size: 'medium' }, { size: 'long', relevance: 5 }, { size: 'medium' }, { size: 'short', nature: 'memorizacao' }]);
    const a1 = { id: 'demo_a1', subjectId: sub1.id, name: 'Prova 2 — Reais (demo)', type: 'mista', date: U.addDays(today, 9), time: '19:00', durationMin: 120, weight: 1, maxScore: 30, score: null, topicIds: t1.map((t) => t.id), status: 'scheduled', hard: true };
    const a0 = { id: 'demo_a0', subjectId: sub1.id, name: 'Prova 1 — Reais (demo)', type: 'objetiva', date: U.addDays(today, -20), time: '19:00', durationMin: 120, weight: 1, maxScore: 30, score: 26.5, topicIds: [], status: 'done' };
    const a2 = { id: 'demo_a2', subjectId: sub2.id, name: 'Prova — Processo (demo)', type: 'objetiva', date: U.addDays(today, 15), time: '19:00', durationMin: 120, weight: 1, maxScore: 40, score: null, topicIds: t2.map((t) => t.id), status: 'scheduled' };
    const w1 = { id: 'demo_a3', subjectId: sub1.id, name: 'Trabalho (demo)', type: 'trabalho', date: U.addDays(today, -5), time: '23:59', weight: 1, maxScore: 10, score: 9, topicIds: [], status: 'done' };
    s.assessments.push(a0, w1, a1, a2);
    t1[0].selfAssessment = 3;
    t1[3].selfAssessment = 1;
    t2[3].selfAssessment = 2;

    // Questões AUTORAIS fictícias (nunca rotuladas como reais).
    const Q = (topic, stem, options, answer, difficulty, extra) => {
      const q = A.questions.newQuestion(Object.assign({ origin: 'authored', type: 'mc', stem: stem + ' (questão fictícia de demonstração)', options, answer, difficulty, topicId: topic.id, subjectId: topic.subjectId, explanation: 'Explicação fictícia de demonstração.', tags: [] }, extra || {}));
      s.questions.push(q);
      return q;
    };
    const qs = [];
    for (let i = 1; i <= 6; i++) qs.push(Q(t1[0], `Sobre a posse, item ${i}: qual alternativa está correta?`, ['Alternativa A', 'Alternativa B', 'Alternativa C', 'Alternativa D'], i % 4, 1 + (i % 4), i % 3 === 0 ? { trap: 'Confundir detenção com posse (exemplo).', tags: ['exceção'] } : {}));
    for (let i = 1; i <= 5; i++) qs.push(Q(t1[1], `Classificação da posse, item ${i}`, ['A', 'B', 'C', 'D'], (i + 1) % 4, 1 + (i % 3)));
    for (let i = 1; i <= 5; i++) qs.push(Q(t2[3], `Prazos processuais, item ${i}`, ['A', 'B', 'C', 'D', 'E'], i % 5, 2 + (i % 2), { tags: ['prazo'] }));

    // Planeja a partir de 6 dias atrás e "vive" os dias passados pelos motores reais.
    const start = new Date(now.getTime() - 6 * 86400000);
    start.setHours(7, 0, 0, 0);
    A.planner.replan(s, { now: start, reason: 'demonstração' });
    const past = s.tasks.filter((t) => t.status === 'planned' && U.dt(t.date, U.toMin(t.end)) < U.dt(today, now.getHours() * 60 + now.getMinutes())).sort(U.byKey((t) => t.date, (t) => t.start));
    past.forEach((t, i) => {
      const when = U.parseDate(t.date);
      when.setHours(0, U.toMin(t.end), 0, 0);
      const r = i % 7;
      if (r === 5) A.actions.checkIn(s, t.id, { status: 'missed', now: when });
      else if (r === 3) A.actions.checkIn(s, t.id, { status: 'partial', achieved: 0.6, actualMin: Math.round(t.durationMin * 0.7), missingItems: ['parte final do conteúdo (demo)'], now: when });
      else A.actions.checkIn(s, t.id, { status: 'done', actualMin: t.durationMin + (i % 3) * 5 - 5, exercises: t.exerciseCount ? { total: t.exerciseCount, correct: Math.round(t.exerciseCount * (0.55 + (i % 4) * 0.1)), difficulty: 2 } : null, recallScore: /recall|proof/.test(t.stage) ? 0.6 + (i % 3) * 0.15 : null, now: when });
      s.sessions.push({ id: 'demo_ses' + i, taskId: t.id, startedAt: new Date(when.getTime() - t.durationMin * 60000).toISOString(), endedAt: when.toISOString(), startClock: t.start, plannedMin: t.durationMin, netMin: r === 5 ? 0 : Math.round(t.durationMin * 0.9), interruptions: i % 4 === 0 ? [{ at: when.toISOString(), reason: 'celular (demo)' }] : [], cycles: 1 });
    });
    // Tentativas em questões (com confiança declarada) e flashcards.
    qs.forEach((q, i) => {
      const chosen = i % 3 === 0 ? (q.answer + 1) % q.options.length : q.answer;
      const conf = ['sure', 'doubt', 'guess', 'sure', 'elimination'][i % 5];
      const at = new Date(now.getTime() - (5 - (i % 5)) * 86400000).toISOString();
      A.questions.recordAttempt(s, q, chosen, conf, { at, timeSec: 40 + i * 3 });
    });
    [['O que é posse? (demo)', 'Exercício de fato de algum dos poderes inerentes à propriedade (resumo fictício).', t1[0]], ['Detenção x posse (demo)', 'Diferença ilustrativa para a demonstração.', t1[0]], ['Prazo de contestação (demo)', 'Resposta fictícia de demonstração.', t2[3]]].forEach(([f, b, t], i) => {
      const c = A.review.newCard(f, b, { topicId: t.id, subjectId: t.subjectId, createdAt: new Date(now.getTime() - 4 * 86400000).toISOString() });
      if (i === 0) {
        c.due = today;
        c.interval = 3;
        c.reps = 2;
        c.log = [{ at: new Date(now.getTime() - 3 * 86400000).toISOString(), date: U.addDays(today, -3), rating: 'good', gapDays: 1 }];
      }
      s.flashcards.push(c);
    });
    A.actions.bump(s);
    A.game.settleSideMissions(s, start);
    A.game.checkUnlocks(s);
    A.planner.replan(s, { now, reason: 'demonstração (hoje)' });
    return s;
  }

  return { build };
})();
