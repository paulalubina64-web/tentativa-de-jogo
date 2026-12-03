/* Lúbina Planner · pesquisa rápida (ignora maiúsculas e acentos). */
L.search = (function () {
  'use strict';
  const M = L.model;
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function run(s, q, limit) {
    const n = norm(q).trim();
    if (n.length < 2) return [];
    const words = n.split(/\s+/);
    const hit = (txt) => {
      const h = norm(txt);
      return words.every((w) => h.includes(w));
    };
    const out = [];
    const subName = (id) => (M.subject(s, id) || {}).name || '';
    s.subjects.forEach((x) => hit(x.name) && out.push({ kind: 'materia', id: x.id, title: x.name, sub: x.archived ? 'Matéria arquivada' : 'Matéria' }));
    s.topics.forEach((x) => hit(x.name) && out.push({ kind: 'assunto', id: x.id, title: x.name, sub: 'Assunto · ' + subName(x.subjectId) }));
    s.assessments.forEach((x) => hit(x.name + ' ' + subName(x.subjectId)) && out.push({ kind: 'avaliacao', id: x.id, title: x.name, sub: subName(x.subjectId) + (x.date ? ' · ' + L.time.ddmm(x.date) : '') }));
    s.activities.forEach((x) => {
      if (!hit(x.title + ' ' + subName(x.subjectId) + ' ' + (x.subtopic || ''))) return;
      const p = M.firstPart(x);
      const when = x.rec ? L.cal.recLabel(x.rec) : p ? L.time.shortDate(p.date) + ' · ' + L.time.hm(p.start) : 'Sem horário';
      out.push({ kind: 'atividade', id: x.id, title: x.title, sub: (x.archived ? 'Arquivada · ' : M.done(x) ? 'Concluída · ' : '') + when, date: p ? p.date : null });
    });
    s.events.forEach((x) => hit(x.title + ' ' + (x.note || '')) && out.push({ kind: 'evento', id: x.id, title: x.title, sub: (M.EVENT_TYPES[x.type] || '') + ' · ' + L.time.shortDate(x.date) + ' · ' + L.time.hm(x.start), date: x.date }));
    return out.slice(0, limit || 40);
  }
  return { norm, run };
})();
