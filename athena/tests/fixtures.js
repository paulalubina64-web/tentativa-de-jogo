/* Construtores de cenários para os testes. */
function build(A, opts) {
  opts = opts || {};
  const s = A.model.emptyState();
  s.meta.rev = 1;
  Object.assign(s.profile, { wake: '07:00', sleep: '23:00', dailyLimitMin: 240, dailyGoalMin: 200, focusMin: 40, breakMin: 5 }, opts.profile || {});
  return s;
}
let seq = 0;
function subject(s, name, extra) {
  const sub = Object.assign({ id: 'sub' + ++seq, name, color: '#b8a6d9', grading: { type: 'cumulative', scale: 100, passMark: 70, target: 90 }, classes: [] }, extra || {});
  s.subjects.push(sub);
  return sub;
}
function topics(A, s, sub, names, extra) {
  return names.map((n, i) => {
    const t = A.model.newTopic(sub.id, n, Object.assign({ id: `${sub.id}_t${++seq}`, order: i }, extra || {}));
    s.topics.push(t);
    return t;
  });
}
function assessment(s, sub, name, date, topicList, extra) {
  const a = Object.assign({ id: 'asm' + ++seq, subjectId: sub.id, name, date, time: '19:00', durationMin: 120, weight: 1, maxScore: 30, score: null, topicIds: topicList.map((t) => t.id), status: 'scheduled' }, extra || {});
  s.assessments.push(a);
  return a;
}
module.exports = { build, subject, topics, assessment };
