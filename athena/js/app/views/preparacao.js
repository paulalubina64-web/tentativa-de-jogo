/* Athena · Preparação — auditoria A–F por avaliação, lista de pendências (visão pré-prova), plano corretivo,
 * Operação Nota Máxima, histórico de auditorias e painel de desempenho (projeções só com dados suficientes). */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;
  const EX = () => A.excellence;

  const gradeBox = (au) => (au.grade ? `<div class="grade-letter g-${au.grade}" title="${au.status === 'preliminar' ? 'Classificação preliminar' : 'Classificação de preparação'}">${au.status === 'preliminar' ? '~' : ''}${au.grade}</div>` : '<div class="grade-letter na">Ainda não avaliada</div>');

  function indexView(s) {
    const now = new Date();
    const asm = s.assessments.filter((a) => A.model.isUpcoming(a, now)).sort(U.byKey((a) => a.date));
    return `${asm.length ? `<div class="grid g3">${asm.map((a) => {
        const au = EX().audit(s, a.id, now);
        return `<a class="card paper" href="#preparacao/${a.id}" style="text-decoration:none;color:inherit;--c:${esc((ui.subjectOf(a.subjectId) || {}).color || '')}"><div class="row between"><div><h3>${esc(a.name)}</h3><div class="t-meta">${ui.chipSubject(a.subjectId)}<span>${U.fmtDate(a.date, 'short')} · em ${U.diffDays(app.today(), a.date)} dia(s)</span>${a.hard ? '<span class="chip bad">Nota Máxima</span>' : ''}</div></div>${gradeBox(au)}</div>
          <p class="muted">${au.pending.length} pendência(s) · cobertura integral ${au.coverage.full}/${au.coverage.total}</p></a>`;
      }).join('')}</div>` : ui.empty('🎯', 'Nenhuma avaliação futura', 'Cadastre uma avaliação com seus assuntos para receber auditoria, pendências e plano corretivo.', '<button class="btn primary" data-action="assessment-form">Cadastrar avaliação</button>')}
      <div class="row" style="margin-top:14px"><a class="btn" href="#preparacao/painel">📈 Painel de desempenho</a></div>
      <p class="note">A classificação A–F é <b>interna</b>: mede a qualidade da preparação, não prevê a nota da faculdade. Sem dados ela fica "ainda não avaliada" — nunca F.</p>`;
  }

  function detail(s, a) {
    const now = new Date();
    const au = EX().audit(s, a.id, now);
    const sub = s.subjects.find((x) => x.id === a.subjectId);
    const W = s.settings.prepWeights;
    const hist = s.audits.filter((x) => x.assessmentId === a.id).sort(U.byKey((x) => x.date));
    const eve = s.tasks.filter((t) => t.assessmentId === a.id && t.stage === 'eve');
    const risks = sub ? A.grades.risks(s, sub) : null;
    return `<div class="topbar"><div><a href="#preparacao" class="muted">← Preparação</a><h1>${esc(a.name)}</h1><div class="sub">${sub ? esc(sub.name) + ' · ' : ''}${U.fmtDate(a.date, 'long')} ${esc(a.time || '')} · faltam ${au.planning.daysLeft} dia(s)</div></div>
        <div class="row"><label class="inline"><input type="checkbox" data-change="hard-mode" value="${a.id}" ${a.hard ? 'checked' : ''}> Operação Nota Máxima</label>${['pdf', 'docx', 'xlsx'].map((f) => `<button class="btn small" data-action="pending-export" data-id="${a.id}" data-fmt="${f}">Pendências ${f.toUpperCase()}</button>`).join('')}</div></div>
      ${a.hard ? '<div class="card accent"><b>Operação Nota Máxima ativa:</b> prioridade extra no cronograma, aprofundamento até o nível de excelência quando houver tempo, mais questões avançadas e de pegadinhas, e chefão recomendado antes da prova.</div>' : ''}
      <div class="grid g2" style="margin-top:12px">
        <div class="card"><div class="row between"><h3>Classificação de preparação</h3>${gradeBox(au)}</div>
          ${au.reasons.length ? `<ul>${au.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
          ${ui.meter(`Domínio (${W.mastery})`, au.score.mastery)}${ui.meter(`Cobertura (${W.coverage})`, au.score.coverage)}${ui.meter(`Aplicação (${W.application})`, au.score.application)}${ui.meter(`Retenção (${W.retention})`, au.score.retention)}${ui.meter(`Recuperação (${W.recovery})`, au.score.recovery)}
          <p><b>Pontuação ponderada:</b> ${U.num(au.score.total, 1)} / 100</p><small class="muted">Base: ${esc(au.dataRefs)}</small></div>
        <div class="card"><h3>Auditoria</h3><table>
          <tr><td>Cobertura</td><td>${au.coverage.full} integral · ${au.coverage.superficial} superficial · ${au.coverage.notStudied} não estudado(s) de ${au.coverage.total}</td></tr>
          <tr><td>Conhecimento</td><td>médio ${U.pct(au.knowledge.mastery)} · menor ${U.pct(au.knowledge.min)} · ${au.knowledge.unevaluated} sem avaliação${au.knowledge.critical.length ? ` · <b>lacunas críticas:</b> ${au.knowledge.critical.map(esc).join(', ')}` : ''}</td></tr>
          <tr><td>Aplicação</td><td>${au.application.advancedTopics} assunto(s) com aplicação avançada comprovada · ${au.application.basicOnly} só no básico</td></tr>
          <tr><td>Retenção</td><td>${au.retention.reviewed} revisado(s) · ${au.retention.forgetting} com sinais de esquecimento</td></tr>
          <tr><td>Erros</td><td>${au.errors.open} em aberto de ${au.errors.total}</td></tr>
          <tr><td>Planejamento</td><td>${au.planning.plannedTasks} tarefa(s) · ${U.fmtDur(au.planning.plannedMin)} planejados · ${au.planning.schedulePending} item(ns) sem espaço${au.planning.interventionNeeded ? ' · <span class="chip bad">intervenção necessária</span>' : ''}</td></tr>
          ${risks ? `<tr><td>Riscos de nota</td><td>${ui.risk(risks.pass, 'média')} ${ui.risk(risks.target, 'meta')}</td></tr>` : ''}
        </table>
        <p>${eve.length ? `Revisão geral de véspera: ${eve.map((t) => `${U.fmtDate(t.date, 'short')} ${esc(t.start)}${t.status !== 'planned' ? ' (' + esc(A.shared.STATUS_LABEL[t.status]) + ')' : ''}`).join(', ')}` : '<span class="muted">Revisão de véspera ainda não agendada.</span>'}</p></div>
      </div>
      <div class="card" style="margin-top:16px"><div class="card-head"><h3>📋 O que ainda falta (lista de pendências)</h3><span class="chip ${au.pending.length ? 'warn' : 'ok'}">${au.pending.length}</span></div>
        ${au.pending.length ? `<div class="table-wrap"><table><tr><th>Assunto</th><th>Pendência</th><th>Ação</th><th>Tempo</th><th>Domínio</th></tr>${au.pending.map((p) => `<tr><td><a href="#conhecimento/${a.subjectId}/${p.topicId}">${esc(p.name)}</a></td><td><span class="chip">${esc(EX().PENDING_TYPES[p.type])}</span>${p.detail ? `<br><small class="muted">${esc(p.detail)}</small>` : ''}</td><td>${esc(p.action)}</td><td>${p.timeMin ? U.fmtDur(p.timeMin) : '—'}</td><td>${p.mastery == null ? '—' : U.pct(p.mastery)}</td></tr>`).join('')}</table></div>
        <p class="muted">Tempo total estimado: <b>${U.fmtDur(U.sum(au.pending, (p) => p.timeMin || 0))}</b>.</p>` : '<p>Nenhuma pendência identificada com os dados atuais. 🌿</p>'}</div>
      <div class="card" style="margin-top:16px"><h3>Plano corretivo</h3>${au.corrective.length ? `<table><tr><th>Assunto</th><th>Problema</th><th>Intervenção</th><th>No cronograma</th></tr>${au.corrective.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.problem)}</td><td>${esc(c.intervention)}</td><td>${c.scheduled ? `<span class="chip ok">${esc(c.scheduled)}</span>` : '<span class="chip warn">sem horário</span>'}</td></tr>`).join('')}</table>
        <div class="row" style="margin-top:8px"><button class="btn primary" data-action="replan">Inserir as intervenções no cronograma (reorganizar)</button></div><p class="note">As intervenções são geradas a partir das vulnerabilidades e entram no cronograma pelo planejador; "sem horário" indica falta de espaço — veja a Central de pendências.</p>` : '<p class="muted">Nenhuma intervenção necessária agora.</p>'}</div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h3>Histórico de auditorias</h3>${hist.length ? `<table><tr><th>Data</th><th>Classificação</th><th>Pontuação</th></tr>${hist.slice(-12).map((h) => `<tr><td>${U.fmtDate(h.date, 'short')}</td><td>${h.grade ? (h.status === 'preliminar' ? '~' : '') + h.grade : 'não avaliada'}</td><td>${U.num(h.total, 1)}</td></tr>`).join('')}</table>` : '<p class="muted">A primeira auditoria é registrada hoje.</p>'}<small class="muted">Uma auditoria automática é registrada por dia em que você abre esta página.</small></div>
        <div class="card"><h3>Simulação final</h3><p>Antes da prova, enfrente o chefão desta avaliação: 6 fases, critério de vitória exigente.</p><a class="btn" href="#praticar/chefoes">🐉 Chefões</a> <a class="btn" href="#praticar/simulados">Simulado</a></div>
      </div>`;
  }

  /* ---------- painel de desempenho ---------- */
  function weekKey(date) {
    const d = U.parseDate(date);
    return U.addDays(U.dateStr(d), -((d.getDay() + 6) % 7));
  }
  function panel(s) {
    const today = app.today();
    const days = Array.from({ length: 14 }, (_, i) => U.addDays(today, i - 13));
    const minutesOn = (d) => U.sum(s.tasks.filter((t) => t.date === d && ['done', 'partial'].includes(t.status)), (t) => t.actualMin || t.durationMin) + U.sum(s.sessions.filter((x) => !x.taskId && x.startedAt.slice(0, 10) === d), (x) => x.netMin);
    const mins = days.map(minutesOn);
    const maxMin = Math.max(60, ...mins);
    const pastTasks = s.tasks.filter((t) => t.date < today || ['done', 'partial', 'missed', 'dismissed'].includes(t.status));
    const weeks = U.groupBy(pastTasks.filter((t) => t.date >= U.addDays(today, -56)), (t) => weekKey(t.date));
    const weekRows = Object.keys(weeks).sort().map((w) => {
      const l = weeks[w].filter((t) => t.status !== 'planned' || t.date < today);
      const done = l.filter((t) => t.status === 'done').length;
      return { w, n: l.length, rate: l.length ? done / l.length : null };
    });
    const att = U.groupBy(s.attempts, (a) => weekKey(a.at.slice(0, 10)));
    const accWeeks = Object.keys(att).sort().map((w) => {
      const l = att[w];
      return { w, n: l.length, secure: l.filter((a) => a.correct && a.confidence !== 'guess' && a.confidence !== 'elimination').length / l.length };
    });
    const valid = accWeeks.filter((x) => x.n >= 5);
    let projection = '<p class="muted">Projeção indisponível: são necessárias pelo menos 3 semanas com 5 ou mais questões cada. A Athena não projeta tendências sem dados.</p>';
    if (valid.length >= 3) {
      const xs = valid.map((_, i) => i);
      const ys = valid.map((x) => x.secure);
      const mx = U.sum(xs) / xs.length;
      const my = U.sum(ys) / ys.length;
      const slope = U.sum(xs, (x, i) => (x - mx) * (ys[i] - my)) / (U.sum(xs, (x) => (x - mx) ** 2) || 1);
      const nextVal = U.clamp(my + slope * (xs.length - mx), 0, 1);
      projection = `<p>Tendência do acerto seguro: <b>${slope >= 0 ? '+' : ''}${U.num(slope * 100, 1)} p.p./semana</b> (regressão linear sobre ${valid.length} semanas). Se o ritmo se mantiver, a próxima semana fica perto de <b>${U.pct(nextVal * 100)}</b>.</p><p class="note">Projeção simples, não promessa: muda com o tipo e a dificuldade das questões que você escolher.</p>`;
    }
    const subj = s.subjects.map((x) => {
      const leaves = s.topics.filter((t) => t.subjectId === x.id && !s.topics.some((c) => c.parentId === t.id));
      const ag = A.mastery.aggregate(s, leaves);
      return { label: x.name, value: ag.value, color: x.color };
    });
    const todayTasks = s.tasks.filter((t) => t.date === today);
    const goals = [
      ['Tarefas concluídas', todayTasks.filter((t) => t.status === 'done').length, todayTasks.length],
      ['Minutos líquidos', minutesOn(today), Math.min(s.profile.dailyGoalMin, U.sum(todayTasks, (t) => t.durationMin)) || s.profile.dailyGoalMin],
      ['Exercícios', s.attempts.filter((a) => a.at.slice(0, 10) === today).length, U.sum(todayTasks, (t) => t.exerciseCount || 0)],
      ['Flashcards revisados', s.flashcards.reduce((n, c) => n + (c.log || []).filter((l) => (l.at || '').slice(0, 10) === today).length, 0), A.review.dueCards(s, today).length + s.flashcards.reduce((n, c) => n + (c.log || []).filter((l) => (l.at || '').slice(0, 10) === today).length, 0)]
    ];
    return `<div class="topbar"><div><a href="#preparacao" class="muted">← Preparação</a><h1>Painel de desempenho</h1><div class="sub">Somente dados registrados. Onde não há dados, isso é dito.</div></div></div>
      <div class="card"><h3>Metas mensuráveis de hoje</h3>${goals.map(([l, v, g]) => ui.meter(l, g ? (v / g) * 100 : null, '', `${v}/${g || '—'}`)).join('')}</div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h3>Tempo líquido de estudo — últimos 14 dias</h3>${U.sum(mins) ? ui.bars(days.map((d, i) => ({ label: U.fmtDate(d, 'short').slice(0, 5), value: (mins[i] / maxMin) * 100 })), { label: 'Minutos por dia' }) + `<p class="muted">Total: ${U.fmtDur(U.sum(mins))} · média ${U.fmtDur(Math.round(U.sum(mins) / 14))}/dia · escala: barra cheia = ${U.fmtDur(maxMin)}</p>` : '<p class="muted">Sem tempo de estudo registrado nos últimos 14 dias.</p>'}</div>
        <div class="card"><h3>Domínio por disciplina</h3>${subj.length ? ui.bars(subj, { label: 'Domínio por disciplina' }) + '<p class="muted">Média dos assuntos avaliados; barras vazias = sem evidências.</p>' : '<p class="muted">Sem disciplinas.</p>'}</div>
        <div class="card"><h3>Cumprimento do planejamento por semana</h3>${weekRows.length ? `<table><tr><th>Semana de</th><th>Tarefas</th><th>Concluídas</th></tr>${weekRows.map((r) => `<tr><td>${U.fmtDate(r.w, 'short')}</td><td>${r.n}</td><td>${U.pct(r.rate * 100)}</td></tr>`).join('')}</table>` : '<p class="muted">Sem tarefas passadas.</p>'}</div>
        <div class="card"><h3>Acerto seguro por semana</h3>${accWeeks.length ? `<table><tr><th>Semana de</th><th>Questões</th><th>Acerto seguro</th></tr>${accWeeks.map((r) => `<tr><td>${U.fmtDate(r.w, 'short')}</td><td>${r.n}</td><td>${U.pct(r.secure * 100)}${r.n < 5 ? ' <small class="muted">(amostra pequena)</small>' : ''}</td></tr>`).join('')}</table>` : '<p class="muted">Nenhuma questão resolvida.</p>'}${projection}</div>
      </div>
      <div class="card" style="margin-top:16px"><h3>O que a Athena observou (padrões com evidência)</h3>${(A.memory.observed(s) || []).filter((o) => !o.dismissed).slice(0, 8).map((o) => `<p><b>${esc(o.label)}:</b> ${esc(o.value)} <small class="muted">(${esc(o.evidence || '')}${o.n != null ? ` · n=${o.n}` : ''} · confiança ${esc(o.confidence || '')})</small></p>`).join('') || '<p class="muted">Ainda não há observações suficientes.</p>'}<a href="#config/memoria">Ver tudo em "O que a Athena sabe sobre mim"</a></div>`;
  }

  A.views.preparacao = {
    render(parts) {
      const s = app.state;
      if (parts[0] === 'painel') return panel(s);
      const a = parts[0] && s.assessments.find((x) => x.id === parts[0]);
      if (a) return detail(s, a);
      return `<div class="topbar"><div><h1>Preparação</h1><div class="sub">Auditoria automática, pendências e plano corretivo de cada avaliação.</div></div><div class="row"><button class="btn menu-toggle" data-action="menu">☰</button></div></div>${indexView(s)}`;
    },
    after(parts) {
      const s = app.state;
      const a = parts[0] && s.assessments.find((x) => x.id === parts[0]);
      if (!a) return;
      const today = app.today();
      if (s.audits.some((x) => x.assessmentId === a.id && x.date === today)) return;
      const au = EX().audit(s, a.id, new Date());
      s.audits.push({ id: U.uid('aud'), assessmentId: a.id, date: today, grade: au.grade, status: au.status, total: au.score.total, pending: au.pending.length });
      A.db.saveState(s);
    }
  };

  app.changes['hard-mode'] = (el) => app.commit((s) => (s.assessments.find((a) => a.id === el.value).hard = el.checked), { replan: true, reason: el.checked ? 'Operação Nota Máxima' : 'fim da Operação Nota Máxima' });
  app.actions['pending-export'] = (d) => {
    const s = app.state;
    const a = s.assessments.find((x) => x.id === d.id);
    const au = EX().audit(s, a.id, new Date());
    const rows = au.pending.map((p) => [p.name, EX().PENDING_TYPES[p.type], p.detail || '', p.action, p.timeMin || 0, p.mastery == null ? 'não avaliado' : Math.round(p.mastery) + '%']);
    A.shared.exportTable(d.fmt, 'athena-pendencias', `Pendências — ${a.name}`, ['Assunto', 'Pendência', 'Detalhe', 'Ação', 'Tempo (min)', 'Domínio'], rows, [`Classificação de preparação: ${au.grade || 'ainda não avaliada'}${au.status === 'preliminar' ? ' (preliminar)' : ''}. Data da avaliação: ${U.fmtDate(a.date)}.`].concat(au.reasons));
  };
})();
