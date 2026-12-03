/* Athena · Faculdade — semestres, disciplinas, professores, avaliações, notas e histórico. */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;

  const TABS = [['', 'Disciplinas'], ['avaliacoes', 'Avaliações'], ['professores', 'Professores'], ['historico', 'Semestres e histórico']];

  function riskBlock(s, sub) {
    const leaves = s.topics.filter((t) => t.subjectId === sub.id && !s.topics.some((c) => c.parentId === t.id));
    const cov = s.schedule.coverage || {};
    const inPlan = leaves.filter((t) => cov[t.id] != null);
    const coverageRisk = !inPlan.length ? 'insuficiente' : inPlan.some((t) => cov[t.id] === 0) ? 'critico' : inPlan.some((t) => cov[t.id] === 1) ? 'elevado' : inPlan.some((t) => cov[t.id] === 2) ? 'atencao' : 'confortavel';
    const agg = A.mastery.aggregate(s, leaves);
    const depthRisk = !leaves.length || !agg.evaluated ? 'insuficiente' : agg.value >= 85 ? 'confortavel' : agg.value >= 70 ? 'atencao' : agg.value >= 50 ? 'elevado' : 'critico';
    const r = A.grades.risks(s, sub, { coverage: coverageRisk, depth: depthRisk });
    return `<div class="row">${ui.risk(r.pass, 'Não atingir a média')}${ui.risk(r.target, 'Não atingir a meta')}${ui.risk(r.coverage, 'Cobertura insuficiente')}${ui.risk(r.depth, 'Preparação superficial')}</div>`;
  }

  function gradeBlock(s, sub) {
    const r = A.grades.compute(s, sub);
    if (r.insufficient) return `<div class="card warn"><b>Dados insuficientes para calcular a nota.</b><ul>${r.missing.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>`;
    const fmt = (x) => (x == null || !isFinite(x) ? '—' : U.num(x, 2));
    const head = r.type === 'cumulative'
      ? `<div class="grid g4"><div class="kpi"><b>${fmt(r.obtained)}</b><span>pontos acumulados</span></div><div class="kpi"><b>${fmt(r.remainingMax)}</b><span>pontos restantes</span></div><div class="kpi"><b>${fmt(r.needPass)}</b><span>necessário p/ aprovação (${fmt(r.passMark)})</span></div><div class="kpi"><b>${fmt(r.needTarget)}</b><span>necessário p/ sua meta (${fmt(r.target)})</span></div></div>`
      : `<div class="grid g4"><div class="kpi"><b>${fmt(r.current)}</b><span>média parcial (escala ${fmt(r.scale)})</span></div><div class="kpi"><b>${fmt(r.contributed)}</b><span>pontos já garantidos na média final</span></div><div class="kpi"><b>${isFinite(r.needPassFraction) ? U.pct(r.needPassFraction * 100) : 'impossível'}</b><span>aproveitamento necessário p/ aprovação</span></div><div class="kpi"><b>${isFinite(r.needTargetFraction) ? U.pct(r.needTargetFraction * 100) : 'impossível'}</b><span>aproveitamento necessário p/ meta</span></div></div>`;
    return `${head}
      <p class="muted">Pontuação máxima ainda possível: <b>${fmt(r.maxPossible)}</b>. ${r.final != null ? `Resultado final: <b>${fmt(r.final)}</b> (${r.passed ? 'aprovada' : 'abaixo da média'}).` : ''} ${r.warnings.map(esc).join(' ')}</p>
      ${r.pendingNeeds.length ? `<div class="table-wrap"><table><tr><th>Avaliação restante</th><th>Valor</th><th>Nota p/ aprovação</th><th>Nota p/ meta</th></tr>${r.pendingNeeds.map((p) => `<tr><td>${esc(p.name)}</td><td>${fmt(p.max)}</td><td>${p.forPass == null ? 'impossível' : p.forPass > p.max ? `${fmt(p.forPass)} (acima do máximo)` : fmt(p.forPass)}</td><td>${p.forTarget == null ? 'impossível' : p.forTarget > p.max ? `${fmt(p.forTarget)} (acima do máximo)` : fmt(p.forTarget)}</td></tr>`).join('')}</table></div>
      <details><summary>Cenários de desempenho</summary><table><tr><th>Desempenho nas restantes</th><th>Resultado final</th></tr>${r.scenarios.map((c) => `<tr><td>${Math.round(c.fraction * 100)}%</td><td>${fmt(c.final)} ${c.final >= r.target ? '<span class="chip ok">meta</span>' : c.final >= r.passMark ? '<span class="chip">aprovação</span>' : '<span class="chip bad">abaixo</span>'}</td></tr>`).join('')}</table></details>` : ''}
      ${r.recoveryNeed != null ? `<div class="card warn"><b>Recuperação:</b> ${esc(r.recoveryNote || '')} Nota necessária: <b>${fmt(r.recoveryNeed)}</b>${r.recoveryPossible ? '' : ' (acima da escala)'}.</div>` : ''}
      <p class="note">A nota mínima para passar não é tratada como sua meta: a Athena prioriza a meta pessoal.</p>`;
  }

  function topicTree(s, sub) {
    const roots = s.topics.filter((t) => t.subjectId === sub.id && !t.parentId).sort(U.byKey((t) => t.order || 0, (t) => t.name));
    if (!roots.length) return `<p class="muted">Nenhum assunto. Cadastre manualmente, cole o conteúdo programático na disciplina ou numa avaliação.</p>`;
    const row = (t, depth) => {
      const m = A.mastery.topicMastery(s, t.id);
      const st = A.mastery.topicState(s, t.id);
      const kids = A.model.childrenOf(s, t.id);
      return `<li class="item" style="margin-left:${depth * 22}px"><div class="grow"><b>${A.mastery.STATE_ICON[st]} ${esc(t.name)}</b>
        <div class="t-meta"><span class="chip">${esc(A.mastery.STATE_LABEL[st])}</span><span>Domínio ${m.value == null ? 'não avaliado' : U.pct(m.value) + (m.status === 'preliminar' ? ' (preliminar)' : '')}</span>${t.selfAssessment != null ? `<span>Autoavaliação: ${esc(A.mastery.SELF_LABELS[t.selfAssessment])}</span>` : ''}${(t.prereqIds || []).length ? `<span>↳ depende de ${t.prereqIds.map((p) => esc((s.topics.find((x) => x.id === p) || {}).name || '')).join(', ')}</span>` : ''}${t.waitingMaterial ? '<span class="chip warn">aguardando material</span>' : ''}</div></div>
        <div class="row"><button class="btn small" data-action="topic-form" data-subject="${sub.id}" data-parent="${t.id}" title="Adicionar subassunto">＋</button><button class="btn small ghost" data-action="topic-form" data-id="${t.id}">Editar</button></div></li>${kids.map((k) => row(k, depth + 1)).join('')}`;
    };
    return `<ul class="list">${roots.map((t) => row(t, 0)).join('')}</ul>`;
  }

  function subjectPage(s, id) {
    const sub = s.subjects.find((x) => x.id === id);
    if (!sub) return ui.empty('🔎', 'Disciplina não encontrada', '', '<a class="btn" href="#faculdade">Voltar</a>');
    const teacher = s.teachers.find((t) => t.id === sub.teacherId);
    const asm = s.assessments.filter((a) => a.subjectId === sub.id).sort(U.byKey((a) => a.date));
    const leaves = s.topics.filter((t) => t.subjectId === sub.id && !s.topics.some((c) => c.parentId === t.id));
    const agg = A.mastery.aggregate(s, leaves);
    const mats = s.materials.filter((m) => m.subjectId === sub.id);
    const qs = s.questions.filter((q) => q.subjectId === sub.id);
    const errs = s.errors.filter((e) => e.subjectId === sub.id && !e.resolved);
    const cards = s.flashcards.filter((c) => c.subjectId === sub.id);
    const tasks = s.tasks.filter((t) => t.subjectId === sub.id);
    const done = tasks.filter((t) => t.status === 'done').length;
    const past = tasks.filter((t) => t.status !== 'planned').length;
    const nextTasks = tasks.filter((t) => t.status === 'planned').sort(U.byKey((t) => t.date, (t) => t.start)).slice(0, 5);
    const missions = A.game.mainMissions(s).filter((m) => leaves.some((t) => t.id === m.topicId));
    return `<div class="topbar"><div><a href="#faculdade" class="muted">← Faculdade</a><h1>${esc(sub.icon || '📘')} ${esc(sub.name)}</h1><div class="sub">${teacher ? 'Prof. ' + esc(teacher.name) + ' · ' : ''}${sub.workloadH ? sub.workloadH + ' h · ' : ''}dificuldade ${sub.difficulty || 3}/5</div></div>
      <div class="row"><button class="btn" data-action="subject-form" data-id="${sub.id}">Editar</button><button class="btn primary" data-action="assessment-form" data-subject="${sub.id}">Cadastrar avaliação</button></div></div>
      <div class="grid g2">
        <div class="card paper" style="--c:${esc(sub.color)}"><h3>Nota e situação</h3>${gradeBlock(s, sub)}<hr><h4>Indicadores de risco</h4>${riskBlock(s, sub)}</div>
        <div class="card"><h3>Progresso</h3>
          ${ui.meter('Domínio (média)', agg.value)}${ui.meter('Menor domínio', agg.min)}${ui.meter('Assuntos avaliados', leaves.length ? (agg.evaluated / leaves.length) * 100 : null)}${ui.meter('Cumprimento', past ? (done / past) * 100 : null, 'sage')}
          <div class="row" style="margin-top:8px"><a class="btn small" href="#conhecimento/${sub.id}">🧠 Mapa de conhecimentos</a><a class="btn small" href="#praticar/banco/${sub.id}">✍️ Questões (${qs.length})</a><a class="btn small" href="#praticar/flashcards">🃏 Flashcards (${cards.length})</a><a class="btn small" href="#praticar/erros">📕 Caderno de erros (${errs.length})</a><a class="btn small" href="#estudar/biblioteca">📎 Materiais (${mats.length})</a></div></div>
      </div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><div class="card-head"><h3>Avaliações</h3><button class="btn small" data-action="assessment-form" data-subject="${sub.id}">＋</button></div>${asm.length ? `<ul class="list">${asm.map((a) => `<li class="item"><div class="grow"><b>${esc(a.name)}</b><div class="t-meta"><span>${U.fmtDate(a.date)} ${esc(a.time || '')}</span><span>${a.maxScore != null ? 'vale ' + U.num(a.maxScore) : ''}${a.weight != null ? ' · peso ' + U.num(a.weight) : ''}</span>${a.score != null ? `<span class="chip ok">nota ${U.num(a.score)}</span>` : ''}${a.hard ? '<span class="chip bad">Nota Máxima</span>' : ''}</div></div><div class="row"><a class="btn small" href="#preparacao/${a.id}">Auditoria</a><button class="btn small ghost" data-action="assessment-form" data-id="${a.id}">Editar</button></div></li>`).join('')}</ul>` : '<p class="muted">Nenhuma avaliação.</p>'}</div>
        <div class="card"><h3>Próximas tarefas</h3>${nextTasks.length ? `<ul class="list">${nextTasks.map((t) => A.shared.taskItem(t, { showDate: true })).join('')}</ul>` : '<p class="muted">Nada planejado.</p>'}
          ${missions.length ? `<h4 style="margin-top:12px">Missões</h4><ul class="list">${missions.slice(0, 4).map((m) => `<li class="item"><div class="grow"><b>${esc(m.title)}</b>${ui.bar(m.progress * 100)}</div></li>`).join('')}</ul>` : ''}</div>
      </div>
      <div class="card" style="margin-top:16px"><div class="card-head"><h3>Conteúdos (estrutura personalizável)</h3><div class="row"><button class="btn small" data-action="self-assess" data-subject="${sub.id}">Autoavaliação</button><button class="btn small primary" data-action="topic-form" data-subject="${sub.id}">＋ Assunto</button></div></div>${topicTree(s, sub)}</div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h3>Ementa e bibliografia</h3><p style="white-space:pre-wrap">${esc(sub.syllabus || '—')}</p><p style="white-space:pre-wrap" class="muted">${esc(sub.bibliography || '')}</p></div>
        <div class="card"><h3>Professor(a)</h3>${teacher ? teacherCard(teacher) : '<p class="muted">Nenhum perfil vinculado.</p><button class="btn small" data-action="teacher-form">Cadastrar professor</button>'}</div>
      </div>`;
  }

  function teacherCard(t) {
    const f = [['style', 'Estilo de cobrança'], ['demands', 'Exigências'], ['criteria', 'Critérios de avaliação'], ['guidance', 'Orientações'], ['recurring', 'Conteúdos recorrentes (informados por você)'], ['history', 'Histórico de provas'], ['correction', 'Preferências de correção'], ['notes', 'Observações']];
    return `<b>${esc(t.name)}</b>${f.filter(([k]) => t[k]).map(([k, l]) => `<p><small class="muted">${l}</small><br>${esc(t[k])}</p>`).join('')}
      <p class="note">Somente informações cadastradas ou confirmadas por você. A Athena não analisa provas anteriores automaticamente nem prevê questões.</p>
      <button class="btn small" data-action="teacher-form" data-id="${t.id}">Editar</button>`;
  }

  A.views.faculdade = {
    render(parts) {
      const s = app.state;
      if (parts[0] === 'disciplina') return subjectPage(s, parts[1]);
      const tab = parts[0] || '';
      let body = '';
      if (tab === '') {
        body = s.subjects.length ? `<div class="grid g3">${s.subjects.map((sub) => {
          const next = s.assessments.filter((a) => a.subjectId === sub.id && A.model.isUpcoming(a, new Date())).sort(U.byKey((a) => a.date))[0];
          const leaves = s.topics.filter((t) => t.subjectId === sub.id && !s.topics.some((c) => c.parentId === t.id));
          const agg = A.mastery.aggregate(s, leaves);
          const r = A.grades.compute(s, sub);
          const sem = s.semesters.find((x) => x.id === sub.semesterId);
          return `<a class="card paper" style="--c:${esc(sub.color)};text-decoration:none;color:inherit" href="#faculdade/disciplina/${sub.id}"><h3>${esc(sub.icon || '📘')} ${esc(sub.name)}</h3>
            <div class="t-meta">${sem ? esc(sem.name) + ' · ' : ''}${leaves.length} assunto(s)</div>
            ${ui.meter('Domínio', agg.value)}
            <p>${r.insufficient ? '<span class="muted">Nota: dados insuficientes</span>' : r.type === 'cumulative' ? `Acumulado <b>${U.num(r.obtained)}</b> · faltam <b>${U.num(r.needTarget)}</b> p/ meta` : `Média parcial <b>${r.current == null ? '—' : U.num(r.current)}</b>`}</p>
            <p class="muted">${next ? `Próxima: ${esc(next.name)} em ${U.diffDays(app.today(), next.date)} dia(s)` : 'Sem avaliação futura'}</p></a>`;
        }).join('')}</div>` : ui.empty('🏛️', 'Nenhuma disciplina ainda', 'Cadastre sua vida universitária: disciplinas, avaliações e conteúdos.', '<button class="btn primary" data-action="subject-form">Nova disciplina</button>');
      } else if (tab === 'avaliacoes') {
        const list = s.assessments.slice().sort(U.byKey((a) => a.date));
        body = list.length ? `<div class="table-wrap"><table><tr><th>Data</th><th>Avaliação</th><th>Disciplina</th><th>Tipo</th><th>Valor/peso</th><th>Nota</th><th>Preparação</th><th></th></tr>${list.map((a) => {
          const au = A.excellence.audit(s, a.id, new Date());
          return `<tr><td>${U.fmtDate(a.date)} ${esc(a.time || '')}</td><td><b>${esc(a.name)}</b>${a.hard ? ' <span class="chip bad">Nota Máxima</span>' : ''}</td><td>${ui.chipSubject(a.subjectId)}</td><td>${esc(a.type || '')}</td><td>${a.maxScore != null ? U.num(a.maxScore) : '—'} / ${a.weight != null ? U.num(a.weight) : '—'}</td><td>${a.score != null ? U.num(a.score) : `<button class="btn small" data-action="grade-form" data-id="${a.id}">Registrar</button>`}</td><td>${au.grade ? (au.status === 'preliminar' ? '~' : '') + au.grade : '—'}</td><td><a class="btn small" href="#preparacao/${a.id}">Auditoria</a> <button class="btn small ghost" data-action="assessment-form" data-id="${a.id}">Editar</button></td></tr>`;
        }).join('')}</table></div>` : ui.empty('🎯', 'Nenhuma avaliação', 'Provas, trabalhos, seminários, projetos — tudo entra no mesmo planejamento.', '<button class="btn primary" data-action="assessment-form">Cadastrar avaliação</button>');
      } else if (tab === 'professores') {
        body = `<div class="row" style="margin-bottom:10px"><button class="btn primary" data-action="teacher-form">＋ Professor(a)</button></div>` + (s.teachers.length ? `<div class="grid g2">${s.teachers.map((t) => `<div class="card">${teacherCard(t)}<p class="muted">Disciplinas: ${s.subjects.filter((x) => x.teacherId === t.id).map((x) => esc(x.name)).join(', ') || '—'}</p></div>`).join('')}</div>` : '<p class="muted">Nenhum perfil cadastrado.</p>');
      } else if (tab === 'historico') {
        body = `<div class="row" style="margin-bottom:10px"><button class="btn primary" data-action="semester-form">＋ Semestre</button></div>` + (s.semesters.length ? s.semesters.slice().sort(U.byKey((x) => x.start || '', (x) => x.name)).reverse().map((sem) => {
          const subs = s.subjects.filter((x) => x.semesterId === sem.id);
          return `<div class="card" style="margin-bottom:12px"><div class="card-head"><h3>${esc(sem.name)}</h3><div class="row"><span class="muted">${sem.start ? U.fmtDate(sem.start) : ''} – ${sem.end ? U.fmtDate(sem.end) : ''}</span><button class="btn small ghost" data-action="semester-form" data-id="${sem.id}">Editar</button></div></div>
            ${subs.length ? `<table><tr><th>Disciplina</th><th>Resultado</th><th>Domínio médio</th></tr>${subs.map((x) => {
              const r = A.grades.compute(s, x);
              const leaves = s.topics.filter((t) => t.subjectId === x.id);
              return `<tr><td><a href="#faculdade/disciplina/${x.id}">${esc(x.name)}</a></td><td>${r.final != null ? U.num(r.final) + (r.passed ? ' ✓' : '') : r.insufficient ? '—' : 'em andamento'}</td><td>${U.pct(A.mastery.aggregate(s, leaves).value)}</td></tr>`;
            }).join('')}</table>` : '<p class="muted">Sem disciplinas vinculadas.</p>'}</div>`;
        }).join('') : '<p class="muted">Cadastre semestres para organizar o histórico. Disciplinas, notas, materiais e conhecimentos ficam preservados.</p>');
      }
      return `<div class="topbar"><div><h1>Faculdade</h1><div class="sub">Universidade → curso → semestre → disciplina → unidade → avaliação → assunto → subassunto → atividade.</div></div>
        <div class="row"><button class="btn menu-toggle" data-action="menu">☰</button><button class="btn" data-action="grade-form">Registrar nota</button><button class="btn primary" data-action="subject-form">＋ Disciplina</button></div></div>
        <nav class="tabs">${TABS.map(([k, l]) => `<a href="#faculdade${k ? '/' + k : ''}" class="${tab === k ? 'active' : ''}">${l}</a>`).join('')}</nav>${body}`;
    }
  };

  /* ---------- professor ---------- */
  app.actions['teacher-form'] = (d) => {
    const s = app.state;
    const t = d.id ? s.teachers.find((x) => x.id === d.id) : {};
    const f = [['style', 'Estilo de cobrança'], ['demands', 'Exigências'], ['criteria', 'Critérios de avaliação'], ['guidance', 'Orientações'], ['recurring', 'Conteúdos recorrentes (confirmados por você)'], ['history', 'Histórico de provas (suas anotações)'], ['correction', 'Preferências de correção'], ['notes', 'Observações acadêmicas']];
    ui.modal(d.id ? 'Editar professor(a)' : 'Novo professor(a)', `<form data-form="teacher" class="form"><input type="hidden" name="id" value="${esc(t.id || '')}">
      <label class="full">Nome<input name="name" required value="${esc(t.name || '')}"></label>
      ${f.map(([k, l]) => `<label class="full">${l}<textarea name="${k}" rows="2">${esc(t[k] || '')}</textarea></label>`).join('')}
      <div class="modal-actions full">${d.id ? `<button type="button" class="btn danger" data-action="delete" data-kind="teacher" data-id="${t.id}">Excluir</button>` : ''}<span class="spacer"></span><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Salvar</button></div></form>`, { wide: true });
  };
  app.forms.teacher = (f) => {
    app.commit((s) => {
      let t = f.id && s.teachers.find((x) => x.id === f.id);
      if (!t) {
        t = { id: U.uid('prof') };
        s.teachers.push(t);
      }
      Object.assign(t, f, { id: t.id });
    });
    ui.close();
  };
  /* ---------- semestre ---------- */
  app.actions['semester-form'] = (d) => {
    const s = app.state;
    const x = d.id ? s.semesters.find((y) => y.id === d.id) : { university: s.profile.university, course: s.profile.course };
    ui.modal(d.id ? 'Editar semestre' : 'Novo semestre', `<form data-form="semester" class="form"><input type="hidden" name="id" value="${esc(x.id || '')}">
      <label class="full">Nome<input name="name" required value="${esc(x.name || '')}" placeholder="ex.: 2026.2 — 5º período"></label>
      <label>Universidade<input name="university" value="${esc(x.university || '')}"></label><label>Curso<input name="course" value="${esc(x.course || '')}"></label>
      <label>Início<input type="date" name="start" value="${esc(x.start || '')}"></label><label>Fim<input type="date" name="end" value="${esc(x.end || '')}"></label>
      <div class="modal-actions full">${d.id ? `<button type="button" class="btn danger" data-action="delete" data-kind="semester" data-id="${x.id}">Excluir</button>` : ''}<span class="spacer"></span><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  };
  app.forms.semester = (f) => {
    app.commit((s) => {
      let x = f.id && s.semesters.find((y) => y.id === f.id);
      if (!x) {
        x = { id: U.uid('sem') };
        s.semesters.push(x);
      }
      Object.assign(x, f, { id: x.id });
    }, { replan: true, silent: true });
    ui.close();
  };
})();
