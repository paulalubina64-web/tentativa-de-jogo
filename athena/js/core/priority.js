/* Athena · algoritmo de prioridades (soma ponderada de fatores normalizados 0–1).
 * Prioridade = 100 × Σ(peso × fator) / Σ pesos. Pesos são hipóteses configuráveis.
 * Prioridade NÃO é probabilidade de cair na prova.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.priority = (function () {
  'use strict';
  const U = Athena.util;

  const FACTOR_LABEL = {
    urgency: 'Urgência', gap: 'Lacuna de conhecimento', relevance: 'Relevância acadêmica', gradeNeed: 'Necessidade de nota',
    difficulty: 'Dificuldade', dependency: 'Dependência pedagógica', review: 'Necessidade de revisão'
  };

  function transitiveDependents(state, topicId, seen) {
    seen = seen || new Set();
    state.topics.forEach((t) => {
      if ((t.prereqIds || []).includes(topicId) && !seen.has(t.id)) {
        seen.add(t.id);
        transitiveDependents(state, t.id, seen);
      }
    });
    return seen;
  }

  function factors(state, topic, ctx) {
    const uncertain = [];
    const target = state.settings.masteryTarget || 95;
    // Urgência: proximidade do prazo + razão trabalho/capacidade até o prazo
    const u1 = 1 - U.clamp((ctx.daysLeft || 0) / 21, 0, 1);
    const u2 = ctx.capacityUntil > 0 ? U.clamp(ctx.workUntil / ctx.capacityUntil, 0, 1) : 1;
    const urgency = 0.5 * u1 + 0.5 * u2;

    const m = Athena.mastery.topicMastery(state, topic.id, ctx.now);
    let gap;
    if (m.value == null) {
      gap = 0.5;
      uncertain.push('gap');
    } else gap = U.clamp((target - m.value) / target, 0, 1);

    const rel = [];
    if (topic.relevance != null && topic.relevance !== '') rel.push((Number(topic.relevance) - 1) / 4);
    if (ctx.assessmentShare != null) rel.push(ctx.assessmentShare);
    let relevance = rel.length ? U.sum(rel) / rel.length : 0.5;
    if (!rel.length) uncertain.push('relevance');

    let gradeNeed = 0.5;
    if (ctx.grade && !ctx.grade.insufficient && Number.isFinite(ctx.grade.needTargetFraction)) gradeNeed = U.clamp(ctx.grade.needTargetFraction, 0, 1);
    else if (ctx.grade && Number(ctx.grade.needTargetFraction) === Infinity) gradeNeed = 1;
    else uncertain.push('gradeNeed');

    let difficulty = (Number(topic.difficulty || 3) - 1) / 4;
    if (m.raw.total >= 3) difficulty = 0.5 * difficulty + 0.5 * (1 - m.raw.rate);

    const deps = transitiveDependents(state, topic.id).size;
    const dependency = ctx.maxDependents ? deps / ctx.maxDependents : 0;

    let review = 0;
    if (topic.review && topic.review.nextDue) {
      const d = U.diffDays(ctx.today, topic.review.nextDue);
      review = d <= 0 ? 1 : d <= 2 ? 0.6 : 0.1;
    }
    if (Athena.mastery.signals(state, topic.id).some((s) => s.type === 'esquecimento')) review = Math.max(review, 0.8);

    return { values: { urgency, gap, relevance, gradeNeed, difficulty, dependency, review }, uncertain, mastery: m };
  }

  function score(weights, values) {
    let num = 0;
    let den = 0;
    Object.keys(weights).forEach((k) => {
      num += (Number(weights[k]) || 0) * (values[k] || 0);
      den += Number(weights[k]) || 0;
    });
    return den ? (100 * num) / den : 0;
  }

  return { FACTOR_LABEL, factors, score, transitiveDependents };
})();
