/* Athena · Gamification Engine — XP, níveis, missões, desafios, chefões, conquistas e biblioteca de recompensas.
 * Cada recompensa nasce de um evento verificável com chave única (sem duplicidade, sem "farm" de XP).
 * XP nunca é retirado: descansar, errar ou adaptar metas não pune.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.game = (function () {
  'use strict';
  const U = Athena.util;

  const LEVELS = [
    [0, 'Aprendiz'], [200, 'Exploradora'], [600, 'Investigadora'], [1200, 'Acadêmica'],
    [2200, 'Pesquisadora'], [3600, 'Estrategista'], [5500, 'Erudita'], [8000, 'Mestre do conhecimento']
  ];

  function grant(state, key, amount, reason, refId) {
    if (!key || !(amount > 0)) return false;
    if (state.xpEvents.some((e) => e.key === key)) return false;
    state.xpEvents.push({ key, amount: Math.round(amount), reason, refId: refId || null, at: new Date().toISOString() });
    return true;
  }
  function total(state) {
    return U.sum(state.xpEvents, (e) => e.amount);
  }
  function level(state) {
    const xp = total(state);
    let i = 0;
    LEVELS.forEach(([min], k) => xp >= min && (i = k));
    const next = LEVELS[i + 1];
    return { index: i, name: LEVELS[i][1], xp, floor: LEVELS[i][0], next: next ? next[0] : null, nextName: next ? next[1] : null, remaining: next ? next[0] - xp : 0, progress: next ? (xp - LEVELS[i][0]) / (next[0] - LEVELS[i][0]) : 1 };
  }
  function xpOn(state, date) {
    return U.sum(state.xpEvents.filter((e) => e.at.slice(0, 10) === date || (e.date && e.date === date)), (e) => e.amount);
  }

  /* ---------- conquistas (eventos verificáveis) ---------- */
  const doneTasks = (s) => s.tasks.filter((t) => t.status === 'done');
  const ACHIEVEMENTS = [
    { id: 'primeira-missao', name: 'Primeira missão', icon: '🎓', desc: 'Concluir a primeira tarefa do cronograma.', test: (s) => doneTasks(s).length >= 1 },
    { id: 'exploradora', name: 'Exploradora do conhecimento', icon: '🧭', desc: 'Estudar assuntos de 3 disciplinas diferentes.', test: (s) => new Set(doneTasks(s).map((t) => t.subjectId)).size >= 3 },
    { id: 'memoria-elefante', name: 'Memória de elefante', icon: '🐘', desc: '50 revisões de flashcards lembradas após ≥ 1 dia.', test: (s) => U.sum(s.flashcards, (c) => (c.log || []).filter((l) => l.gapDays >= 1 && (l.rating === 'good' || l.rating === 'easy')).length) >= 50 },
    { id: 'rainha-conceitos', name: 'Rainha dos conceitos', icon: '👑', desc: '10 recordações ativas com ≥ 80%.', test: (s) => s.evidence.filter((e) => e.kind === 'recall' && e.score >= 0.8).length >= 10 },
    { id: 'fenix', name: 'Fênix acadêmica', icon: '🔥', desc: 'Recuperar um assunto: de domínio < 40% para ≥ 75% (estimado).', test: (s) => s.topics.some((t) => t.lowWatermark != null && t.lowWatermark < 40 && Athena.mastery.topicMastery(s, t.id).status === 'estimado' && Athena.mastery.topicMastery(s, t.id).value >= 75) },
    { id: 'cacadora-pegadinhas', name: 'Caçadora de pegadinhas', icon: '🕵️', desc: '10 acertos com certeza em questões de pegadinha/exceção.', test: (s) => s.attempts.filter((a) => a.correct && a.confidence === 'sure' && (() => { const q = s.questions.find((x) => x.id === a.questionId); return q && (q.trap || (q.tags || []).some((t) => /pegad|exce/i.test(t))); })()).length >= 10 },
    { id: 'estrategista', name: 'Estrategista acadêmica', icon: '♟️', desc: 'Concluir 20 tarefas planejadas.', test: (s) => doneTasks(s).length >= 20 },
    { id: 'mente-juridica', name: 'Mente analítica', icon: '⚖️', desc: '5 casos/questões de aplicação (dificuldade ≥ 3) acertados com segurança.', test: (s) => s.attempts.filter((a) => a.correct && ['sure', null].includes(a.confidence) && (s.questions.find((q) => q.id === a.questionId) || {}).difficulty >= 3).length >= 5 },
    { id: 'mestre-excecoes', name: 'Mestre das exceções', icon: '🗝️', desc: 'Concluir 5 tarefas de excelência (exceções e pegadinhas).', test: (s) => doneTasks(s).filter((t) => t.stage === 'advanced').length >= 5 },
    { id: 'excelencia', name: 'Conquista da excelência', icon: '🏛️', desc: 'Um assunto cumprindo todos os critérios da meta de 95%.', test: (s) => s.topics.some((t) => Athena.mastery.excellenceCriteria(s, t.id).met) },
    { id: 'semana-provas', name: 'Semana de provas concluída', icon: '📜', desc: 'Três avaliações com nota registrada em até 7 dias.', test: (s) => { const d = s.assessments.filter((a) => a.score != null).map((a) => a.date).sort(); for (let i = 0; i + 2 < d.length; i++) if (U.diffDays(d[i], d[i + 2]) <= 7) return true; return false; } },
    { id: 'chefao', name: 'Vitória sobre um chefão', icon: '🐉', desc: 'Vencer um chefão acadêmico.', test: (s) => s.bosses.some((b) => (b.attempts || []).some((a) => a.win)) },
    { id: 'recomeco', name: 'Recomeço inteligente', icon: '🌱', desc: 'Usar "Preciso adaptar meu dia" e concluir uma tarefa no mesmo dia.', test: (s) => Object.keys(s.dayOverrides).some((d) => s.dayOverrides[d].adapted && doneTasks(s).some((t) => t.date === d)) }
  ];

  const REWARDS = [
    { id: 'marcador-lavanda', name: 'Marcador de lavanda', icon: '🔖', unlock: { level: 1 } },
    { id: 'planta-samambaia', name: 'Samambaia de estante', icon: '🪴', unlock: { level: 2 } },
    { id: 'luminaria', name: 'Luminária de leitura', icon: '💡', unlock: { level: 3 } },
    { id: 'caneca', name: 'Caneca de café da biblioteca', icon: '☕', unlock: { achievement: 'primeira-missao' } },
    { id: 'livros-classicos', name: 'Coleção de clássicos', icon: '📚', unlock: { level: 4 } },
    { id: 'moldura-diploma', name: 'Moldura dourada', icon: '🖼️', unlock: { achievement: 'excelencia' } },
    { id: 'papelaria', name: 'Estojo de papelaria', icon: '✏️', unlock: { achievement: 'estrategista' } },
    { id: 'globo', name: 'Globo antigo', icon: '🌍', unlock: { achievement: 'exploradora' } },
    { id: 'tulipas', name: 'Vaso de tulipas', icon: '🌷', unlock: { achievement: 'fenix' } },
    { id: 'lupa', name: 'Lupa de detetive', icon: '🔍', unlock: { achievement: 'cacadora-pegadinhas' } },
    { id: 'pena', name: 'Pena e tinteiro', icon: '🪶', unlock: { level: 5 } },
    { id: 'relogio', name: 'Relógio de bolso', icon: '⏱️', unlock: { level: 6 } },
    { id: 'coruja', name: 'Coruja de porcelana', icon: '🦉', unlock: { level: 7 } },
    { id: 'escudo', name: 'Brasão da biblioteca', icon: '🛡️', unlock: { achievement: 'chefao' } },
    { id: 'cartas', name: 'Cartas amarradas com fita', icon: '💌', unlock: { achievement: 'memoria-elefante' } },
    { id: 'balanca', name: 'Balança de bronze', icon: '⚖️', unlock: { achievement: 'mente-juridica' } }
  ];

  function checkUnlocks(state) {
    const now = new Date().toISOString();
    const fresh = [];
    ACHIEVEMENTS.forEach((a) => {
      if (state.achievements[a.id]) return;
      let ok = false;
      try { ok = a.test(state); } catch (e) { ok = false; }
      if (ok) {
        state.achievements[a.id] = now;
        fresh.push({ type: 'achievement', item: a });
      }
    });
    const lv = level(state).index;
    REWARDS.forEach((r) => {
      if (state.rewards[r.id]) return;
      const ok = (r.unlock.level != null && lv >= r.unlock.level) || (r.unlock.achievement && state.achievements[r.unlock.achievement]);
      if (ok) {
        state.rewards[r.id] = now;
        fresh.push({ type: 'reward', item: r });
      }
    });
    return fresh;
  }

  /* ---------- missões ---------- */
  function mainMissions(state, now) {
    const today = U.nowParts(now || new Date()).date;
    const byTopic = U.groupBy(state.tasks.filter((t) => t.topicId && t.key && ['planned', 'done', 'partial'].includes(t.status)), (t) => t.topicId);
    const out = [];
    Object.keys(byTopic).forEach((tid) => {
      const list = byTopic[tid].sort(U.byKey((t) => t.date, (t) => t.start));
      const topic = state.topics.find((t) => t.id === tid);
      if (!topic || !list.some((t) => t.status === 'planned')) return;
      const done = list.filter((t) => t.status === 'done').length;
      const a = state.assessments.find((x) => x.id === list[0].assessmentId);
      out.push({
        id: `m:${tid}`, title: `Dominar ${topic.name}`, topicId: tid, objective: `Aprender, praticar e comprovar ${topic.name}.`,
        steps: list.map((t) => ({ label: t.stageLabel + (t.parts > 1 ? ` ${t.part}/${t.parts}` : ''), status: t.status, date: t.date, taskId: t.id })),
        progress: done / list.length, deadline: a ? a.date : null, assessment: a ? a.name : null,
        criterion: 'Todas as etapas concluídas e comprovação registrada.', reward: U.sum(list, (t) => t.xp || 0), urgent: a && U.diffDays(today, a.date) <= 3
      });
    });
    return out.sort(U.byKey((m) => m.deadline || '9999', (m) => -m.progress));
  }

  function sideMissions(state, now) {
    const today = U.nowParts(now || new Date()).date;
    const due = Athena.review.dueCards(state, today).length;
    const reviewedToday = U.sum(state.flashcards, (c) => (c.log || []).filter((l) => l.date === today).length);
    const attemptsToday = state.attempts.filter((a) => a.at.slice(0, 10) === today);
    const retried = attemptsToday.some((a) => state.errors.some((e) => e.questionId === a.questionId && e.at.slice(0, 10) < today));
    const oralToday = state.evidence.some((e) => e.kind === 'oral' && e.at.slice(0, 10) === today);
    const list = [];
    if (due >= 5 || reviewedToday >= 5) list.push({ id: 'flash5', title: 'Revisar 5 flashcards', done: reviewedToday >= 5, progress: Math.min(1, reviewedToday / 5) });
    if (state.questions.length) list.push({ id: 'q1', title: 'Resolver uma questão', done: attemptsToday.length >= 1, progress: Math.min(1, attemptsToday.length) });
    if (state.errors.some((e) => !e.resolved)) list.push({ id: 'erro1', title: 'Recuperar um erro do caderno', done: retried, progress: retried ? 1 : 0 });
    if (state.topics.length) list.push({ id: 'oral1', title: 'Explicar um conceito em voz alta', done: oralToday, progress: oralToday ? 1 : 0 });
    return list.map((m) => Object.assign(m, { key: `side:${today}:${m.id}`, optional: true }));
  }

  function settleSideMissions(state, now) {
    const xp = state.settings.xp.side || 10;
    return sideMissions(state, now).filter((m) => m.done && grant(state, m.key, xp, `Missão secundária: ${m.title}`)).length;
  }

  /* ---------- chefões ---------- */
  const PHASES = [
    { id: 1, name: 'Fundamentos', desc: 'Conceitos básicos', pick: (q) => Number(q.difficulty) <= 2 },
    { id: 2, name: 'Compreensão', desc: 'Diferenças e classificações', pick: (q) => Number(q.difficulty) >= 2 && Number(q.difficulty) <= 3 },
    { id: 3, name: 'Aplicação', desc: 'Questões intermediárias e casos', pick: (q) => Number(q.difficulty) === 3 || (q.tags || []).some((t) => /caso|aplica/i.test(t)) },
    { id: 4, name: 'Armadilhas', desc: 'Regras, exceções e pegadinhas', pick: (q) => !!q.trap || (q.tags || []).some((t) => /pegad|exce|prazo/i.test(t)) },
    { id: 5, name: 'Excelência', desc: 'Questões difíceis e situações inesperadas', pick: (q) => Number(q.difficulty) >= 4 },
    { id: 6, name: 'Recuperação', desc: 'Refazer os erros', pick: null }
  ];
  const CREDIT = { sure: 1, doubt: 0.75, elimination: 0.5, guess: 0, null: 1 };

  function buildBoss(state, assessmentId, opts) {
    const a = state.assessments.find((x) => x.id === assessmentId);
    const leaves = Athena.model.leafTopics(state, a.topicIds || []).map((t) => t.id);
    const per = (opts && opts.perPhase) || 3;
    const pool = state.questions.filter((q) => leaves.includes(q.topicId) && !q.annulled);
    const used = new Set();
    const phases = PHASES.map((p) => {
      let cands;
      if (p.pick) cands = pool.filter((q) => p.pick(q) && !used.has(q.id));
      else cands = pool.filter((q) => state.errors.some((e) => e.questionId === q.id && !e.resolved) && !used.has(q.id));
      cands = Athena.questions.seededShuffle(cands.sort(U.byKey((q) => q.id)), assessmentId + p.id + ((opts && opts.seed) || ''));
      // reais primeiro, autorais depois — sempre rotuladas
      cands.sort(U.byKey((q) => (q.origin === 'real' ? 0 : 1)));
      const chosen = cands.slice(0, per);
      chosen.forEach((q) => used.add(q.id));
      return { id: p.id, name: p.name, desc: p.desc, questionIds: chosen.map((q) => q.id), shortfall: per - chosen.length };
    });
    const totalQ = U.sum(phases, (p) => p.questionIds.length);
    return { phases, totalQ, playable: totalQ >= 6 && phases[0].questionIds.length > 0, poolSize: pool.length };
  }

  function evaluateBoss(state, boss, answers) {
    // answers: [{phaseId, questionId, correct, confidence}]
    const S = state.settings;
    const byPhase = U.groupBy(answers, (x) => x.phaseId);
    const pts = (list) => U.sum(list || [], (x) => (x.correct ? CREDIT[x.confidence == null ? 'null' : x.confidence] : 0));
    const total = answers.length;
    const pct = total ? pts(answers) / total : 0;
    const f1 = byPhase[1] && byPhase[1].length ? pts(byPhase[1]) / byPhase[1].length : 0;
    const f6list = byPhase[6] || [];
    const recovery = f6list.length ? pts(f6list) / f6list.length : 1;
    const criteria = [
      { label: `Pelo menos ${S.bossWinPct}% dos pontos elegíveis`, ok: pct * 100 >= S.bossWinPct, value: pct },
      { label: 'Compreensão dos fundamentos (Fase 1 ≥ 70%)', ok: f1 >= 0.7, value: f1 },
      { label: 'Sem lacuna fundamental impeditiva (nenhum erro com certeza na Fase 1)', ok: !(byPhase[1] || []).some((x) => !x.correct && x.confidence === 'sure') },
      { label: 'Recuperação dos erros prioritários (Fase 6 ≥ 50%)', ok: recovery >= 0.5, value: recovery }
    ];
    return { pct, criteria, win: total > 0 && criteria.every((c) => c.ok), phaseScores: Object.keys(byPhase).map((k) => ({ phaseId: Number(k), score: pts(byPhase[k]) / byPhase[k].length, n: byPhase[k].length })) };
  }

  return { LEVELS, grant, total, level, xpOn, ACHIEVEMENTS, REWARDS, checkUnlocks, mainMissions, sideMissions, settleSideMissions, PHASES, buildBoss, evaluateBoss };
})();
