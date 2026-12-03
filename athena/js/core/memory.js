/* Athena · Profile Engine — "O que a Athena sabe sobre mim".
 * Separa: DECLARADO (você informou), OBSERVADO (medido nos registros), INFERIDO (conclusão com evidência e confiança)
 * e HIPÓTESE (poucos dados). Nada de diagnósticos; um dia ruim não vira conclusão permanente;
 * atraso não é tratado como procrastinação. Tudo pode ser corrigido ou excluído.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.memory = (function () {
  'use strict';
  const U = Athena.util;

  const BUCKETS = [
    { id: 'manha', label: 'manhã (6h–12h)', start: '06:00', end: '12:00' },
    { id: 'tarde', label: 'tarde (12h–18h)', start: '12:00', end: '18:00' },
    { id: 'noite', label: 'noite (18h–24h)', start: '18:00', end: '24:00' }
  ];
  const MIN_N = 5;

  function conf(n) {
    return n >= 20 ? 'alta' : n >= 10 ? 'media' : n >= MIN_N ? 'baixa' : 'insuficiente';
  }
  function bucketOf(hhmm) {
    const m = U.toMin(hhmm);
    return BUCKETS.find((b) => m >= U.toMin(b.start) && m < U.toMin(b.end)) || BUCKETS[0];
  }

  function declared(state) {
    const p = state.profile;
    const out = [];
    const add = (key, label, value) => value != null && value !== '' && !(Array.isArray(value) && !value.length) && out.push({ key, label, value: Array.isArray(value) ? value.join(', ') : value, kind: 'declarado' });
    add('universidade', 'Universidade', p.university);
    add('curso', 'Curso', p.course);
    add('semestre', 'Semestre', p.semester);
    add('acorda', 'Horário de acordar', p.wake);
    add('dorme', 'Horário de dormir', p.sleep);
    add('limite', 'Limite diário de estudo', p.dailyLimitMin ? U.fmtDur(p.dailyLimitMin) : null);
    add('meta-liquida', 'Meta diária de horas líquidas', p.dailyGoalMin ? U.fmtDur(p.dailyGoalMin) : null);
    add('blocos', 'Blocos de estudo', `${p.focusMin} min de foco + ${p.breakMin} min de pausa`);
    add('produtivo', 'Horários de maior rendimento', (p.productiveHours || []).map((r) => `${r.start}–${r.end}`));
    add('baixa-energia', 'Horários de menor energia', (p.lowEnergyHours || []).map((r) => `${r.start}–${r.end}`));
    add('metodos', 'Métodos preferidos', (p.preferredMethods || []).map((m) => (Athena.learning.METHODS[m] || { label: m }).label));
    add('dificuldades', 'Dificuldades declaradas', p.difficulties);
    add('conhecimento', 'Conhecimento prévio', p.priorKnowledge);
    (state.memory.declared || []).forEach((d) => out.push(Object.assign({ kind: 'declarado' }, d)));
    return out;
  }

  function observed(state, nowArg) {
    const out = [];
    const now = nowArg ? new Date(nowArg) : new Date();
    const stamp = now.toISOString();
    const finished = state.tasks.filter((t) => ['done', 'partial', 'missed', 'skipped', 'rescheduled'].includes(t.status));
    const done = state.tasks.filter((t) => t.status === 'done' && t.actualMin);

    // Tempo previsto × realizado
    if (done.length) {
      const ratio = U.sum(done, (t) => t.actualMin) / U.sum(done, (t) => t.durationMin);
      out.push({ key: 'previsto-realizado', category: 'Planejamento', label: 'Tempo real ÷ tempo previsto', value: `${Math.round(ratio * 100)}%`, numeric: ratio, evidence: `${done.length} tarefa(s) concluída(s) com tempo registrado`, n: done.length });
    }
    // Tempo efetivamente estudado (líquido)
    const net = U.sum(state.sessions, (s) => s.netMin || 0);
    if (state.sessions.length) out.push({ key: 'tempo-liquido', category: 'Estudo', label: 'Tempo líquido estudado (sessões)', value: U.fmtDur(net), evidence: `${state.sessions.length} sessão(ões) registradas`, n: state.sessions.length });
    // Interrupções
    if (state.sessions.length) {
      const per = U.sum(state.sessions, (s) => (s.interruptions || []).length) / state.sessions.length;
      out.push({ key: 'interrupcoes', category: 'Concentração', label: 'Interrupções por sessão', value: U.num(per, 1), numeric: per, evidence: `${state.sessions.length} sessão(ões)`, n: state.sessions.length });
    }
    // Cumprimento e atrasos (sem rotular como procrastinação)
    if (finished.length) {
      const missed = finished.filter((t) => ['missed', 'rescheduled'].includes(t.status)).length;
      out.push({ key: 'cumprimento', category: 'Planejamento', label: 'Tarefas cumpridas no horário planejado', value: `${Math.round(((finished.length - missed) / finished.length) * 100)}%`, evidence: `${finished.length} tarefa(s) passadas; ${missed} não realizada(s) ou reagendada(s). Motivos não são presumidos.`, n: finished.length });
    }
    // Rendimento por período do dia
    const byB = {};
    state.sessions.forEach((s) => {
      if (!s.plannedMin) return;
      const b = bucketOf(s.startClock || '08:00');
      byB[b.id] = byB[b.id] || { focus: 0, n: 0, b };
      byB[b.id].focus += Math.min(1.2, (s.netMin || 0) / s.plannedMin) - 0.1 * (s.interruptions || []).length;
      byB[b.id].n += 1;
    });
    const scored = Object.values(byB).filter((x) => x.n >= 1).map((x) => ({ b: x.b, score: x.focus / x.n, n: x.n }));
    if (scored.length) {
      scored.sort((a, b) => b.score - a.score);
      const best = scored[0];
      const enough = best.n >= MIN_N && scored.length >= 2 && scored.every((s) => s === best || s.n >= MIN_N);
      out.push({ key: 'periodo-produtivo', category: 'Produtividade', label: 'Período com melhor foco registrado', value: best.b.label, range: best.b, evidence: scored.map((s) => `${s.b.label}: índice ${U.num(s.score, 2)} em ${s.n} sessão(ões)`).join('; '), n: U.sum(scored, (s) => s.n), forceKind: enough ? 'inferido' : 'hipotese' });
      const worst = scored[scored.length - 1];
      if (scored.length >= 2) out.push({ key: 'periodo-menos-produtivo', category: 'Produtividade', label: 'Período com menor foco registrado', value: worst.b.label, evidence: 'Mesma base do item anterior.', n: U.sum(scored, (s) => s.n), forceKind: enough ? 'inferido' : 'hipotese' });
    }
    // Disciplinas: facilidade × dificuldade (a partir do desempenho, não da opinião)
    const subj = state.subjects.map((s) => {
      const topics = state.topics.filter((t) => t.subjectId === s.id);
      const atts = state.attempts.filter((a) => topics.some((t) => t.id === a.topicId));
      return { s, n: atts.length, rate: atts.length ? atts.filter((a) => a.correct && a.confidence !== 'guess').length / atts.length : null };
    }).filter((x) => x.n >= 3);
    if (subj.length >= 2) {
      subj.sort((a, b) => b.rate - a.rate);
      out.push({ key: 'disciplina-facil', category: 'Disciplinas', label: 'Maior facilidade observada', value: subj[0].s.name, evidence: `Acerto seguro ${Math.round(subj[0].rate * 100)}% em ${subj[0].n} questão(ões)`, n: subj[0].n });
      const w = subj[subj.length - 1];
      out.push({ key: 'disciplina-dificil', category: 'Disciplinas', label: 'Maior dificuldade observada', value: w.s.name, evidence: `Acerto seguro ${Math.round(w.rate * 100)}% em ${w.n} questão(ões)`, n: w.n });
    }
    // Métodos associados a melhores resultados (recordação após aprender com o método)
    const methodRes = {};
    state.tasks.filter((t) => t.status === 'done' && /^learn|deep|relearn/.test(t.stage) && t.method).forEach((t) => {
      const ev = state.evidence.filter((e) => e.topicId === t.topicId && (e.kind === 'recall' || e.kind === 'questions') && e.at >= (t.completedAt || ''));
      if (!ev.length) return;
      const m = (methodRes[t.method] = methodRes[t.method] || { sum: 0, n: 0 });
      m.sum += U.sum(ev, (e) => Number(e.score) || 0) / ev.length;
      m.n += 1;
    });
    const mr = Object.keys(methodRes).map((k) => ({ k, avg: methodRes[k].sum / methodRes[k].n, n: methodRes[k].n }));
    if (mr.length) {
      mr.sort((a, b) => b.avg - a.avg);
      out.push({ key: 'metodo-resultado', category: 'Métodos', label: 'Método associado a melhores resultados', value: (Athena.learning.METHODS[mr[0].k] || { label: mr[0].k }).label, evidence: mr.map((x) => `${(Athena.learning.METHODS[x.k] || { label: x.k }).label}: ${Math.round(x.avg * 100)}% (${x.n})`).join('; '), n: U.sum(mr, (x) => x.n) });
    }
    // Retenção demonstrada
    const reviews = state.flashcards.flatMap((c) => (c.log || []).filter((l) => l.gapDays >= 1));
    if (reviews.length) {
      const ok = reviews.filter((l) => l.rating === 'good' || l.rating === 'easy').length / reviews.length;
      out.push({ key: 'retencao', category: 'Memória', label: 'Lembrança em revisões espaçadas', value: `${Math.round(ok * 100)}%`, evidence: `${reviews.length} revisão(ões) de flashcards após ≥ 1 dia`, n: reviews.length });
    }
    // Erros: tipo mais frequente
    const causes = U.groupBy(state.errors, (e) => e.cause);
    const topCause = Object.keys(causes).sort((a, b) => causes[b].length - causes[a].length)[0];
    if (topCause) out.push({ key: 'erro-frequente', category: 'Exercícios', label: 'Causa de erro mais frequente', value: Athena.questions.CAUSES[topCause] || topCause, evidence: `${causes[topCause].length} de ${state.errors.length} erro(s) (classificação ${state.errors.filter((e) => e.causeConfirmed).length ? 'parcialmente confirmada' : 'inferida, não confirmada'})`, n: state.errors.length });
    // Semanas de prova
    const examDates = state.assessments.map((a) => a.date);
    const inExamWeek = (d) => examDates.some((x) => U.diffDays(d, x) >= 0 && U.diffDays(d, x) <= 7);
    const ew = finished.filter((t) => inExamWeek(t.date));
    const ow = finished.filter((t) => !inExamWeek(t.date));
    if (ew.length >= 5 && ow.length >= 5) {
      const r = (arr) => arr.filter((t) => t.status === 'done').length / arr.length;
      out.push({ key: 'semana-provas', category: 'Planejamento', label: 'Cumprimento em semanas de prova × demais', value: `${Math.round(r(ew) * 100)}% × ${Math.round(r(ow) * 100)}%`, evidence: `${ew.length} e ${ow.length} tarefa(s)`, n: Math.min(ew.length, ow.length) });
    }

    return out.map((o) => {
      const c = conf(o.n);
      const kind = o.forceKind || (c === 'insuficiente' ? 'hipotese' : ['previsto-realizado', 'tempo-liquido', 'interrupcoes', 'cumprimento', 'retencao'].includes(o.key) ? 'observado' : 'inferido');
      const ov = state.memory.overrides[o.key];
      return Object.assign(o, { kind, confidence: c, updatedAt: stamp, corrected: ov ? ov.value : null });
    }).filter((o) => !(state.memory.dismissed || []).includes(o.key));
  }

  /* Faixa produtiva inferida (usada pelo planejador só se a pessoa não declarou a sua e houver dados). */
  function inferredProductive(state) {
    const o = observed(state).find((x) => x.key === 'periodo-produtivo');
    if (!o || o.kind !== 'inferido') return null;
    if (o.corrected) {
      const b = BUCKETS.find((x) => x.label === o.corrected || x.id === o.corrected);
      return b ? [{ start: b.start, end: b.end }] : null;
    }
    return [{ start: o.range.start, end: o.range.end }];
  }

  return { BUCKETS, declared, observed, inferredProductive, conf };
})();
