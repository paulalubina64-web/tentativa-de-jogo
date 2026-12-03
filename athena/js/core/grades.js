/* Athena · calculadora de notas (determinística).
 * Sistemas: cumulativo (pontos brutos), média ponderada, média aritmética; recuperação opcional.
 * Nunca mistura porcentagem com ponto bruto e nunca presume regra de arredondamento.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.grades = (function () {
  'use strict';
  const U = Athena.util;

  function gradingOf(subject) {
    return Object.assign({ type: 'cumulative', scale: 100, passMark: 70, target: 90, recovery: { enabled: false, type: 'average', passMark: 50 }, rounding: null }, subject.grading || {});
  }

  function components(state, subjectId) {
    return state.assessments
      .filter((a) => a.subjectId === subjectId && a.countsForGrade !== false)
      .map((a) => ({
        id: a.id, name: a.name, date: a.date,
        max: a.maxScore == null || a.maxScore === '' ? null : Number(a.maxScore),
        weight: a.weight == null || a.weight === '' ? null : Number(a.weight),
        score: a.score == null || a.score === '' ? null : Number(a.score)
      }));
  }

  /* Calcula a situação da disciplina. Retorna também o que falta para aprovação e para a meta. */
  function compute(state, subject) {
    const g = gradingOf(subject);
    const comps = components(state, subject.id);
    const graded = comps.filter((c) => c.score != null);
    const pending = comps.filter((c) => c.score == null);
    const missing = [];
    const out = { type: g.type, scale: g.scale, passMark: g.passMark, target: g.target, components: comps, warnings: [], rounding: g.rounding };
    if (g.rounding == null) out.warnings.push('Regra de arredondamento não informada: os valores aparecem sem arredondar.');

    if (g.type === 'cumulative') {
      comps.forEach((c) => c.max == null && missing.push(`Valor máximo de "${c.name}"`));
      if (missing.length) return Object.assign(out, { insufficient: true, missing });
      const obtained = U.sum(graded, (c) => c.score);
      const gradedMax = U.sum(graded, (c) => c.max);
      const remainingMax = U.sum(pending, (c) => c.max);
      Object.assign(out, {
        obtained, gradedMax, remainingMax,
        maxPossible: obtained + remainingMax,
        current: obtained,
        performance: gradedMax ? obtained / gradedMax : null,
        needPass: Math.max(0, g.passMark - obtained),
        needTarget: Math.max(0, g.target - obtained),
        needPassFraction: remainingMax ? Math.max(0, g.passMark - obtained) / remainingMax : (obtained >= g.passMark ? 0 : Infinity),
        needTargetFraction: remainingMax ? Math.max(0, g.target - obtained) / remainingMax : (obtained >= g.target ? 0 : Infinity)
      });
      out.finalIfAllPending = (f) => obtained + remainingMax * f;
    } else {
      const arithmetic = g.type === 'arithmetic';
      comps.forEach((c) => {
        if (c.max == null) missing.push(`Valor máximo de "${c.name}"`);
        if (!arithmetic && c.weight == null) missing.push(`Peso de "${c.name}"`);
      });
      if (missing.length) return Object.assign(out, { insufficient: true, missing });
      const w = (c) => (arithmetic ? 1 : c.weight);
      const W = U.sum(comps, w);
      if (!W) return Object.assign(out, { insufficient: true, missing: ['Pesos das avaliações'] });
      const gw = U.sum(graded, w);
      const pw = U.sum(pending, w);
      const acc = U.sum(graded, (c) => w(c) * (c.score / c.max));
      const contributed = (g.scale * acc) / W;
      const fracNeeded = (goal) => (pw ? (goal / g.scale * W - acc) / pw : (contributed >= goal ? 0 : Infinity));
      Object.assign(out, {
        contributed, // pontos (na escala final) já garantidos
        current: gw ? (g.scale * acc) / gw : null, // média parcial das avaliações já feitas
        remainingWeightShare: pw / W,
        maxPossible: contributed + (g.scale * pw) / W,
        needPassFraction: Math.max(0, fracNeeded(g.passMark)),
        needTargetFraction: Math.max(0, fracNeeded(g.target))
      });
      out.needPass = out.needPassFraction; // fração exigida em cada avaliação restante
      out.needTarget = out.needTargetFraction;
      out.finalIfAllPending = (f) => (g.scale * (acc + pw * f)) / W;
    }

    // Pontos exigidos em cada avaliação restante (mesmo desempenho relativo em todas)
    out.pendingNeeds = pending.map((c) => ({
      id: c.id, name: c.name, max: c.max,
      forPass: Number.isFinite(out.needPassFraction) ? Math.min(out.needPassFraction, Infinity) * c.max : null,
      forTarget: Number.isFinite(out.needTargetFraction) ? out.needTargetFraction * c.max : null
    }));
    out.scenarios = pending.length ? [0.5, 0.6, 0.7, 0.8, 0.9, 1].map((f) => ({ fraction: f, final: out.finalIfAllPending(f) })) : [];
    out.final = pending.length ? null : out.finalIfAllPending(0);
    out.passed = out.final != null ? out.final >= g.passMark : null;

    // Recuperação
    if (g.recovery && g.recovery.enabled) {
      const base = out.final != null ? out.final : null;
      if (base != null && base < g.passMark) {
        if (g.recovery.type === 'average') {
          // média final = (média + recuperação) / 2 ≥ passMark da recuperação
          out.recoveryNeed = Math.max(0, 2 * g.recovery.passMark - base);
          out.recoveryNote = `Na recuperação, a média final é (${U.num(base)} + nota da recuperação) ÷ 2.`;
        } else if (g.recovery.type === 'replace-lowest') {
          out.recoveryNote = 'A recuperação substitui a menor nota (proporcionalmente ao valor da avaliação).';
          out.recoveryNeed = recoveryReplaceNeed(comps, g);
        }
        out.recoveryPossible = out.recoveryNeed != null && out.recoveryNeed <= g.scale;
      }
    }
    return out;
  }

  // Nota mínima (na escala da avaliação substituída, em fração) para atingir a média substituindo a menor nota.
  function recoveryReplaceNeed(comps, g) {
    const graded = comps.filter((c) => c.score != null && c.max);
    if (!graded.length) return null;
    const norm = (c) => c.score / c.max;
    const lowest = graded.slice().sort(U.byKey(norm))[0];
    for (let f = 0; f <= 1.0001; f += 0.01) {
      const replaced = graded.map((c) => (c === lowest ? Object.assign({}, c, { score: Math.max(c.score, f * c.max) }) : c));
      let final;
      if (g.type === 'cumulative') final = U.sum(replaced, (c) => c.score);
      else {
        const w = (c) => (g.type === 'arithmetic' ? 1 : c.weight);
        final = (g.scale * U.sum(replaced, (c) => w(c) * norm(c))) / U.sum(replaced, w);
      }
      if (final >= g.passMark - 1e-9) return U.round(f * lowest.max, 2);
    }
    return Infinity;
  }

  /* Estado de risco de nota (sem probabilidades inventadas). */
  function riskFromFraction(fr, hasPending, achieved) {
    if (!hasPending) return achieved ? 'confortavel' : 'critico';
    if (fr == null || isNaN(fr)) return 'insuficiente';
    if (fr <= 0) return 'confortavel';
    if (fr > 1) return 'critico';
    if (fr > 0.85) return 'elevado';
    if (fr > 0.65) return 'atencao';
    return 'confortavel';
  }

  function risks(state, subject, extra) {
    const r = compute(state, subject);
    if (r.insufficient) return { pass: 'insuficiente', target: 'insuficiente', coverage: (extra && extra.coverage) || 'insuficiente', depth: (extra && extra.depth) || 'insuficiente', detail: r };
    const hasPending = r.components.some((c) => c.score == null);
    return {
      pass: riskFromFraction(r.needPassFraction, hasPending, r.final != null && r.final >= r.passMark),
      target: riskFromFraction(r.needTargetFraction, hasPending, r.final != null && r.final >= r.target),
      coverage: (extra && extra.coverage) || 'insuficiente',
      depth: (extra && extra.depth) || 'insuficiente',
      detail: r
    };
  }

  const RISK_LABEL = { confortavel: 'Confortável', atencao: 'Atenção', elevado: 'Elevado', critico: 'Crítico', insuficiente: 'Dados insuficientes' };

  return { gradingOf, compute, risks, riskFromFraction, RISK_LABEL };
})();
