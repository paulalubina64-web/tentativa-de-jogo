/* Athena · Review Engine — repetição espaçada de flashcards e revisões de assuntos.
 * Intervalos de referência (0, 1, 3, 7, 15, 30 dias) adaptados ao desempenho; nunca aplicados às cegas.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.review = (function () {
  'use strict';
  const U = Athena.util;

  const RATINGS = { again: 'Errei', hard: 'Difícil', good: 'Bom', easy: 'Fácil' };

  function newCard(front, back, extra) {
    return Object.assign({
      id: U.uid('card'), front, back, topicId: null, subjectId: null, origin: 'manual', tags: [],
      ease: 2.5, interval: 0, reps: 0, lapses: 0, due: null, lastReviewed: null, log: [], createdAt: new Date().toISOString()
    }, extra || {});
  }

  /* Variante do SM-2: devolve o NOVO cartão (não muta). today = 'AAAA-MM-DD'. */
  function rateCard(card, rating, today) {
    const c = U.clone(card);
    const gapDays = c.lastReviewed ? U.diffDays(c.lastReviewed, today) : 0;
    let { ease, interval, reps, lapses } = c;
    if (rating === 'again') {
      lapses += 1;
      reps = 0;
      interval = 0; // revê ainda hoje/amanhã
      ease = Math.max(1.3, ease - 0.2);
    } else if (rating === 'hard') {
      reps += 1;
      interval = Math.max(1, Math.round((interval || 1) * 1.2));
      ease = Math.max(1.3, ease - 0.15);
    } else if (rating === 'good') {
      reps += 1;
      interval = reps === 1 ? 1 : reps === 2 ? 3 : Math.round(interval * ease);
    } else if (rating === 'easy') {
      reps += 1;
      interval = reps === 1 ? 3 : Math.round(Math.max(interval, 1) * ease * 1.3);
      ease += 0.15;
    }
    c.ease = U.round(ease, 2);
    c.interval = interval;
    c.reps = reps;
    c.lapses = lapses;
    c.due = U.addDays(today, Math.max(interval, rating === 'again' ? 0 : 1));
    c.lastReviewed = today;
    c.log = (c.log || []).concat([{ at: new Date().toISOString(), date: today, rating, gapDays }]).slice(-50);
    return c;
  }

  function dueCards(state, today, filter) {
    return state.flashcards
      .filter((c) => !c.suspended && (!c.due || c.due <= today))
      .filter((c) => !filter || ((!filter.subjectId || c.subjectId === filter.subjectId) && (!filter.topicId || c.topicId === filter.topicId)))
      .sort(U.byKey((c) => c.due || '', (c) => c.createdAt));
  }

  /* Revisão de assunto: estágio → próximo intervalo. Resultado: 'good' | 'hard' | 'fail'. */
  function nextTopicReview(topic, result, today, settings, opts) {
    const intervals = (settings && settings.reviewIntervals) || [0, 1, 3, 7, 15, 30];
    const r = Object.assign({ stage: 0, nextDue: null, history: [] }, topic.review || {});
    if (result === 'learned') r.stage = 1;
    else if (result === 'good') r.stage = Math.min(intervals.length - 1, r.stage + 1);
    else if (result === 'hard') r.stage = Math.max(1, r.stage);
    else if (result === 'fail') r.stage = 1;
    let days = intervals[Math.min(r.stage, intervals.length - 1)] || 1;
    // Antecipa quando há dificuldades registradas; espaça quando a recuperação é consistente.
    if (opts && opts.struggling) days = Math.max(1, Math.floor(days / 2));
    r.nextDue = U.addDays(today, Math.max(1, days));
    r.history = (r.history || []).concat([{ date: today, result }]).slice(-30);
    r.lastAt = today;
    return r;
  }

  /* Datas de revisão de um assunto aprendido em learnDate, antes do prazo (excluindo a véspera, que já tem revisão geral). */
  function plannedReviewOffsets(settings, learnDate, deadlineDate, struggling) {
    const iv = ((settings && settings.reviewIntervals) || [0, 1, 3, 7, 15, 30]).filter((d) => d > 0);
    const out = [];
    iv.forEach((d) => {
      const dd = struggling ? Math.max(1, Math.floor(d / 2)) : d;
      if (U.addDays(learnDate, dd) < U.addDays(deadlineDate, -1)) out.push(dd);
    });
    return Array.from(new Set(out));
  }

  // Exportação Anki (TSV: frente, verso, etiquetas)
  function toAnkiTSV(cards, state) {
    const clean = (s) => String(s || '').replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
    const lines = cards.map((c) => {
      const sub = c.subjectId && state.subjects.find((x) => x.id === c.subjectId);
      const tags = (c.tags || []).concat(sub ? [U.norm(sub.name).replace(/ /g, '_')] : []).join(' ');
      return [clean(c.front), clean(c.back), tags].join('\t');
    });
    return '#separator:tab\n#html:true\n#tags column:3\n' + lines.join('\n') + '\n';
  }

  return { RATINGS, newCard, rateCard, dueCards, nextTopicReview, plannedReviewOffsets, toAnkiTSV };
})();
