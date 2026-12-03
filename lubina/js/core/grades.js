/* Lúbina Planner · notas e médias. Pesos sempre considerados; registros provisórios ficam sinalizados. */
L.grades = (function () {
  'use strict';
  const M = L.model;
  const num = (x) => (x == null || x === '' || isNaN(+x) ? null : +x);
  function summary(s, subjectId) {
    const sub = M.subject(s, subjectId);
    const list = s.assessments.filter((a) => a.subjectId === subjectId && !a.archivedAt);
    const scored = list.filter((a) => num(a.score) != null);
    const open = list.filter((a) => num(a.score) == null);
    const rule = (sub && sub.gradeRule) || 'soma';
    const passing = sub && sub.passing != null ? +sub.passing : null;
    const provisional = scored.filter((a) => a.provisional).length;
    const out = { rule, passing, scored, open, provisional, total: null, maxScored: null, toPass: null, avg: null, scale: (sub && sub.scale) || 10, missingMax: [] };
    if (rule === 'soma') {
      out.total = Math.round(scored.reduce((x, a) => x + num(a.score), 0) * 100) / 100;
      out.maxScored = scored.reduce((x, a) => x + (num(a.max) || 0), 0);
      if (passing != null) out.toPass = Math.max(0, Math.round((passing - out.total) * 100) / 100);
    } else {
      // média ponderada: Σ(nota/máximo × peso) ÷ Σ pesos, na escala da matéria
      let w = 0;
      let acc = 0;
      scored.forEach((a) => {
        const mx = num(a.max);
        const wt = num(a.weight) == null ? 1 : num(a.weight);
        if (!mx) return out.missingMax.push(a);
        acc += (num(a.score) / mx) * wt;
        w += wt;
      });
      out.avg = w ? Math.round((acc / w) * out.scale * 100) / 100 : null;
      if (passing != null && out.avg != null) out.toPass = Math.max(0, Math.round((passing - out.avg) * 100) / 100);
    }
    return out;
  }
  const fmt = (n) => (n == null ? '—' : String(Math.round(n * 100) / 100).replace('.', ','));
  return { summary, fmt, num };
})();
