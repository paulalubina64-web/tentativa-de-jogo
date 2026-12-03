/* Athena · formulários e modais compartilhados entre as telas. */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;
  const S = () => app.state;
  const W = U.WEEKDAYS_SHORT;

  const ICONS = ['📘', '⚖️', '🏛️', '📜', '🧠', '🔬', '🧮', '🌍', '💼', '🩺', '🎨', '🧬', '✍️', '💡', '📐', '🗂️'];
  const COLORS = ['#b9a7da', '#cfa9cf', '#d4a3a8', '#a8b89a', '#a9c3da', '#e3c79f', '#c9b99a', '#9fc5b8', '#e0b1c8', '#b5b0d9'];
  const ASSESS_TYPES = [['objetiva', 'Objetiva'], ['discursiva', 'Discursiva'], ['mista', 'Mista'], ['oral', 'Oral'], ['pratica', 'Prática'], ['seminario', 'Seminário'], ['trabalho', 'Trabalho'], ['projeto', 'Projeto'], ['atividade', 'Atividade acadêmica']];
  const NATURES = [['conceitual', 'Conceitual'], ['memorizacao', 'Memorização (prazos, listas, requisitos)'], ['procedimental', 'Procedimental'], ['calculo', 'Cálculo'], ['casos', 'Casos / aplicação']];
  const SIZES = [['short', 'Curto (≈ 40 min)'], ['medium', 'Médio (≈ 80 min)'], ['long', 'Extenso (≈ 120 min)']];
  const KINDS = [['fixed', 'Fixo (não pode ser deslocado)'], ['flexible', 'Flexível (você pode mover)'], ['protected', 'Protegido (sono, refeição, descanso, lazer)'], ['academic', 'Acadêmico (aula, atividade)']];

  A.shared = { ICONS, COLORS, ASSESS_TYPES, NATURES, SIZES, KINDS };

  /* ---------- tarefa ---------- */
  const STATUS_LABEL = { planned: 'Planejada', done: 'Concluída', partial: 'Parcial', missed: 'Não realizada', rescheduled: 'Reagendada', dismissed: 'Dispensada', waiting: 'Aguardando material' };
  A.shared.STATUS_LABEL = STATUS_LABEL;

  A.shared.taskItem = function (t, opts) {
    opts = opts || {};
    const s = S();
    const cur = s.activeSession && s.activeSession.taskId === t.id;
    const done = ['done', 'partial', 'dismissed'].includes(t.status);
    const st = t.status !== 'planned' ? `<span class="chip ${t.status === 'done' ? 'ok' : t.status === 'partial' ? 'warn' : 'bad'}">${STATUS_LABEL[t.status]}</span>` : '';
    return `<li class="item ${done ? 'done' : ''} ${cur ? 'current' : ''}">
      <div class="t-time">${opts.showDate ? U.fmtDate(t.date, 'short') + '<br>' : ''}${esc(t.start)}–${esc(t.end)}</div>
      <div class="grow">
        <div class="t-title">${esc(t.title)}${t.parts > 1 ? ` <small>(${t.part}/${t.parts})</small>` : ''}</div>
        <div class="t-meta">${ui.chipSubject(t.subjectId)} <span class="chip">${esc(t.stageLabel)}</span> <span>${U.fmtDur(t.durationMin)}</span> ${t.locked ? '<span class="chip info" title="Bloqueada: o replanejamento não a move">🔒</span>' : ''} ${t.reason ? `<span class="chip warn">${esc(t.reason)}</span>` : ''} ${st}</div>
      </div>
      <div class="row">
        ${t.status === 'planned' ? `<button class="btn small" data-action="task-start" data-id="${t.id}" title="Estudar agora">▶</button><button class="btn small" data-action="task-checkin" data-id="${t.id}" title="Registrar conclusão">✓</button>` : ''}
        <button class="btn small ghost" data-action="task-open" data-id="${t.id}" title="Detalhes">⋯</button>
      </div></li>`;
  };

  function taskDetail(t) {
    const s = S();
    const a = t.assessmentId && s.assessments.find((x) => x.id === t.assessmentId);
    return `<div class="stack">
      <div class="row">${ui.chipSubject(t.subjectId)}<span class="chip accent">${esc(t.stageLabel)}</span>${a ? `<span class="chip">🎯 ${esc(a.name)} · ${U.fmtDate(a.date, 'short')}</span>` : ''}<span class="chip">Prioridade ${Math.round(t.priority || 0)}</span><span class="chip">${t.xp} XP</span></div>
      <p><b>${U.fmtDate(t.date, 'long')}</b>, ${esc(t.start)}–${esc(t.end)} (${U.fmtDur(t.durationMin)})</p>
      <div class="card soft"><b>Objetivo:</b> ${esc(t.objective)}</div>
      <p><b>Método:</b> ${esc(t.methodLabel || '')} <small class="muted">${esc(t.methodWhy || '')}</small></p>
      <p><b>Material:</b> ${t.materials && t.materials.length ? t.materials.map((m) => esc(m.text)).join('; ') : '<span class="muted">nenhum material vinculado</span>'}</p>
      ${t.exerciseCount ? `<p><b>Exercícios:</b> ${t.exerciseCount}</p>` : ''}
      <div><b>Instruções</b><ol class="instructions">${(t.instructions || []).map((i) => `<li>${esc(i)}</li>`).join('')}</ol></div>
      <p><b>Critério de conclusão:</b> ${esc(t.criterion || '')}</p>
      <small class="muted">Identificador: ${esc(t.id)} · etapa pedagógica: ${esc(t.stage)} · nível ${t.layer || 1}</small>
    </div>`;
  }
  A.shared.taskDetail = taskDetail;

  app.actions['task-open'] = (d) => {
    const t = S().tasks.find((x) => x.id === d.id);
    if (!t) return;
    ui.modal(t.title, taskDetail(t) + `<div class="modal-actions">
      ${t.status === 'planned' ? `<button class="btn" data-action="task-lock" data-id="${t.id}">${t.locked ? '🔓 Desbloquear' : '🔒 Bloquear horário'}</button>
      <button class="btn" data-action="task-steps" data-id="${t.id}">Não consigo começar</button>
      <button class="btn" data-action="task-checkin" data-id="${t.id}">Registrar conclusão</button>
      <button class="btn primary" data-action="task-start" data-id="${t.id}">▶ Estudar agora</button>` : ''}</div>`, { wide: true });
  };
  app.actions['task-lock'] = (d) => {
    app.commit((s) => {
      const t = s.tasks.find((x) => x.id === d.id);
      t.locked = !t.locked;
    });
    ui.close();
    ui.toast('Bloqueio atualizado. Tarefas bloqueadas não são movidas pelo replanejamento.');
  };
  app.actions['task-start'] = (d) => {
    app.commit((s) => {
      if (s.activeSession && s.activeSession.taskId !== d.id) A.actions.endSession(s);
      if (!s.activeSession) A.actions.startSession(s, d.id);
    }, { noRender: true });
    ui.close();
    app.go('estudar/sessao');
  };
  app.actions['task-steps'] = (d) => {
    app.commit((s) => {
      const t = s.tasks.find((x) => x.id === d.id);
      if (!t.steps) t.steps = A.learning.microSteps(t);
      if (s.activeSession && s.activeSession.taskId !== d.id) A.actions.endSession(s);
      if (!s.activeSession) A.actions.startSession(s, d.id);
      s.activeSession.stepsMode = true;
    }, { noRender: true });
    ui.close();
    app.go('estudar/sessao');
  };

  /* ---------- check-in ---------- */
  app.actions['task-checkin'] = (d) => {
    const s = S();
    const t = s.tasks.find((x) => x.id === d.id);
    if (!t) return;
    const ses = s.activeSession && s.activeSession.taskId === t.id ? s.activeSession : null;
    const net = ses ? Math.round((ses.focusMsTotal + (ses.phase === 'focus' ? A.actions.sessionElapsed(ses) : 0)) / 60000) : t.durationMin;
    const topic = t.topicId && s.topics.find((x) => x.id === t.topicId);
    const isLearn = /^(learnE|learn|deep|relearn)$/.test(t.stage);
    const hasEx = /practice|strategic|advanced|proof|residual|recovery/.test(t.stage);
    const hasRecall = /recall|proof/.test(t.stage);
    const isReview = /review|eve/.test(t.stage);
    const gq = topic ? A.learning.guidingQuestions(topic) : [];
    ui.modal('Check-in de conclusão', `<form data-form="checkin" class="stack">
      <input type="hidden" name="id" value="${t.id}">
      <p><b>${esc(t.title)}</b> · ${esc(t.stageLabel)}<br><small class="muted">Objetivo: ${esc(t.objective)}</small></p>
      <div class="radio-cards">
        ${[['done', '✓ Concluída'], ['partial', '◐ Parcialmente concluída'], ['missed', '✕ Não realizada'], ['rescheduled', '↷ Reagendar'], ['dismissed', '⊘ Dispensar'], ['waiting', '⧗ Aguardando material']].map(([v, l], i) => `<label><input type="radio" name="status" value="${v}" ${i === 0 ? 'checked' : ''}> ${l}</label>`).join('')}
      </div>
      <div class="form">
        <label>Tempo líquido real (min)<input type="number" name="actualMin" min="0" max="600" value="${net || t.durationMin}"></label>
        <label>Quanto do objetivo foi atingido? (se parcial)<input type="range" name="achieved" min="0" max="95" step="5" value="50" oninput="this.nextElementSibling.textContent=this.value+'%'"><small>50%</small></label>
        <label class="full">O que faltou? (um item por linha — vira a tarefa residual)<textarea name="missing" placeholder="ex.: requisitos da servidão&#10;exceções do art. 1.378"></textarea></label>
        ${hasEx ? `<label>Exercícios resolvidos<input type="number" name="exTotal" min="0" max="300"></label><label>Acertos com segurança<input type="number" name="exCorrect" min="0" max="300"></label>
        <label>Dificuldade predominante<select name="exDiff">${A.ui.options([[1, 'Básico'], [2, 'Intermediário'], [3, 'Avançado'], [4, 'Difícil'], [5, 'Extremamente difícil']], t.stage === 'advanced' ? 3 : 2)}</select></label>` : ''}
        ${hasRecall && gq.length ? `<fieldset class="full"><legend><b>Recordação ativa:</b> marque o que você conseguiu responder SEM consultar</legend><div class="stack">${gq.map((q, i) => `<label class="inline"><input type="checkbox" name="rq${i}"> ${esc(q)}</label>`).join('')}</div></fieldset>` : ''}
        ${isReview ? `<label class="full">Como foi a revisão?<select name="reviewResult">${A.ui.options([['good', 'Lembrei bem'], ['hard', 'Lembrei com dificuldade'], ['fail', 'Esqueci boa parte']], 'good')}</select></label>` : ''}
        ${isLearn ? '<label class="inline full"><input type="checkbox" name="declaredLearned"> Declaro que aprendi este assunto (a Athena vai pedir comprovação)</label>' : ''}
        <label class="full">Anotação (opcional)<input name="note" maxlength="300"></label>
      </div>
      <p class="note">Nada aqui retira XP. Concluir uma leitura não é domínio: o domínio vem das evidências.</p>
      <div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Registrar</button></div>
    </form>`, { wide: true });
  };
  app.forms.checkin = (f) => {
    const s = S();
    const t = s.tasks.find((x) => x.id === f.id);
    const topic = t.topicId && s.topics.find((x) => x.id === t.topicId);
    const gq = topic ? A.learning.guidingQuestions(topic) : [];
    const rqTotal = gq.length;
    const rqMarked = gq.filter((_, i) => f['rq' + i]).length;
    const hasRecall = /recall|proof/.test(t.stage) && rqTotal;
    let out;
    app.commit((st) => {
      if (st.activeSession && st.activeSession.taskId === t.id) A.actions.endSession(st);
      out = A.actions.checkIn(st, t.id, {
        status: f.status, actualMin: Number(f.actualMin) || t.durationMin, achieved: Number(f.achieved) / 100,
        missingItems: String(f.missing || '').split('\n').map((x) => x.trim()).filter(Boolean),
        exercises: f.exTotal ? { total: Number(f.exTotal), correct: Math.min(Number(f.exCorrect) || 0, Number(f.exTotal)), difficulty: Number(f.exDiff) || 2 } : null,
        recallScore: hasRecall ? rqMarked / rqTotal : null, reviewResult: f.reviewResult, declaredLearned: !!f.declaredLearned, note: f.note
      });
      if (out.needsReplan) A.planner.replan(st, { now: new Date(), reason: 'check-in' });
    });
    ui.close();
    if (out) (out.messages || []).forEach((m) => ui.toast(m));
    if (f.status === 'done') ui.celebrate('🌿');
  };

  /* ---------- disciplina ---------- */
  function parseClasses(text) {
    const map = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6, sáb: 6 };
    return String(text || '').split('\n').map((l) => l.trim().toLowerCase()).filter(Boolean).map((l) => {
      const m = l.match(/^(dom|seg|ter|qua|qui|sex|s[áa]b)\w*\s+(\d{1,2}:\d{2})\s*[-–a]\s*(\d{1,2}:\d{2})/);
      if (!m) return null;
      return { weekday: map[m[1].replace('á', 'a')] != null ? map[m[1].replace('á', 'a')] : map[m[1]], start: m[2].padStart(5, '0'), end: m[3].padStart(5, '0') };
    }).filter(Boolean);
  }
  A.shared.parseClasses = parseClasses;

  app.actions['subject-form'] = (d) => {
    const s = S();
    const x = d.id ? s.subjects.find((y) => y.id === d.id) : { color: COLORS[s.subjects.length % COLORS.length], icon: ICONS[s.subjects.length % ICONS.length], grading: {} };
    const g = A.grades.gradingOf(x);
    ui.modal(d.id ? 'Editar disciplina' : 'Nova disciplina', `<form data-form="subject" class="form">
      <input type="hidden" name="id" value="${esc(x.id || '')}">
      <label class="full">Nome<input name="name" required value="${esc(x.name || '')}"></label>
      <label>Ícone<select name="icon">${ICONS.map((i) => `<option ${i === x.icon ? 'selected' : ''}>${i}</option>`).join('')}</select></label>
      <label>Cor<input type="color" name="color" value="${esc(x.color)}"></label>
      <label>Semestre<select name="semesterId">${ui.options(s.semesters.map((y) => [y.id, y.name]), x.semesterId, '—')}</select></label>
      <label>Professor(a)<select name="teacherId">${ui.options(s.teachers.map((y) => [y.id, y.name]), x.teacherId, '—')}</select></label>
      <label>Unidade / turma<input name="unit" value="${esc(x.unit || '')}"></label>
      <label>Carga horária (h)<input type="number" name="workloadH" min="0" value="${esc(x.workloadH || '')}"></label>
      <label>Dificuldade (1–5)<input type="number" name="difficulty" min="1" max="5" value="${esc(x.difficulty || 3)}"></label>
      <fieldset class="full"><legend><b>Sistema de avaliação</b></legend><div class="form">
        <label>Tipo<select name="gType">${ui.options([['cumulative', 'Cumulativo (soma de pontos)'], ['weighted', 'Média ponderada'], ['arithmetic', 'Média aritmética']], g.type)}</select></label>
        <label>Escala final (ex.: 100 ou 10)<input type="number" step="any" name="gScale" value="${g.scale}"></label>
        <label>Média mínima para aprovação<input type="number" step="any" name="gPass" value="${g.passMark}"></label>
        <label>Minha meta pessoal<input type="number" step="any" name="gTarget" value="${g.target}"></label>
        <label class="inline"><input type="checkbox" name="gRec" ${g.recovery.enabled ? 'checked' : ''}> Há recuperação</label>
        <label>Regra da recuperação<select name="gRecType">${ui.options([['average', '(média + recuperação) ÷ 2'], ['replace-lowest', 'Substitui a menor nota']], g.recovery.type)}</select></label>
        <label>Média exigida após recuperação<input type="number" step="any" name="gRecPass" value="${g.recovery.passMark}"></label>
        <label>Regra de arredondamento (se houver)<input name="gRounding" value="${esc(g.rounding || '')}" placeholder="não informada"></label>
      </div></fieldset>
      <label class="full">Horários de aula (um por linha: "seg 19:00-22:00")<textarea name="classes" placeholder="seg 19:00-22:00&#10;qua 19:00-20:40">${esc((x.classes || []).map((c) => `${W[c.weekday]} ${c.start}-${c.end}`).join('\n'))}</textarea></label>
      <label class="full">Ementa<textarea name="syllabus">${esc(x.syllabus || '')}</textarea></label>
      <label class="full">Bibliografia<textarea name="bibliography">${esc(x.bibliography || '')}</textarea></label>
      <label class="full">Conteúdo programático (cole aqui; você pode transformá-lo em assuntos)<textarea name="program">${esc(x.program || '')}</textarea></label>
      <label class="inline full"><input type="checkbox" name="programToTopics"> Criar assuntos a partir do conteúdo programático (você poderá revisar)</label>
      <label class="full">Observações<textarea name="notes">${esc(x.notes || '')}</textarea></label>
      <div class="modal-actions full">${d.id ? `<button type="button" class="btn danger" data-action="delete" data-kind="subject" data-id="${x.id}">Excluir</button>` : ''}<span class="spacer"></span><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Salvar</button></div>
    </form>`, { wide: true });
  };
  app.forms.subject = (f) => {
    let id = f.id;
    app.commit((s) => {
      let x = s.subjects.find((y) => y.id === id);
      if (!x) {
        x = { id: U.uid('sub'), createdAt: new Date().toISOString() };
        s.subjects.push(x);
        id = x.id;
      }
      Object.assign(x, {
        name: f.name, icon: f.icon, color: f.color, semesterId: f.semesterId || null, teacherId: f.teacherId || null, unit: f.unit,
        workloadH: f.workloadH ? Number(f.workloadH) : null, difficulty: Number(f.difficulty) || 3, classes: parseClasses(f.classes),
        syllabus: f.syllabus, bibliography: f.bibliography, program: f.program, notes: f.notes,
        grading: { type: f.gType, scale: Number(f.gScale) || 100, passMark: Number(f.gPass) || 0, target: Number(f.gTarget) || 0, recovery: { enabled: !!f.gRec, type: f.gRecType, passMark: Number(f.gRecPass) || 0 }, rounding: f.gRounding || null }
      });
      if (f.programToTopics && f.program) createTopicsFromText(s, x.id, f.program);
    }, { replan: true, reason: 'disciplina atualizada', silent: true });
    ui.close();
    app.go('faculdade/disciplina/' + id);
  };

  function createTopicsFromText(s, subjectId, text, assessment) {
    const items = A.docs.parseSyllabus(text);
    const created = [];
    let parent = null;
    items.forEach((it, i) => {
      const existing = s.topics.find((t) => t.subjectId === subjectId && U.norm(t.name) === U.norm(it.name));
      if (existing) {
        if (it.level === 1) parent = existing;
        created.push(existing);
        return;
      }
      const t = A.model.newTopic(subjectId, it.name, { order: s.topics.filter((x) => x.subjectId === subjectId).length + i, parentId: it.level > 1 && parent ? parent.id : null });
      s.topics.push(t);
      created.push(t);
      if (it.level === 1) parent = t;
    });
    if (assessment) {
      const roots = created.filter((t) => !t.parentId || !created.some((p) => p.id === t.parentId));
      assessment.topicIds = Array.from(new Set((assessment.topicIds || []).concat(roots.map((t) => t.id))));
    }
    return created;
  }
  A.shared.createTopicsFromText = createTopicsFromText;

  /* ---------- avaliação ---------- */
  app.actions['assessment-form'] = (d) => {
    const s = S();
    if (!s.subjects.length) {
      ui.toast('Cadastre primeiro uma disciplina.');
      app.actions['subject-form']({});
      return;
    }
    const x = d.id ? s.assessments.find((y) => y.id === d.id) : { subjectId: d.subject || s.subjects[0].id, date: U.addDays(app.today(), 14), time: '19:00', durationMin: 120, type: 'objetiva', topicIds: [] };
    const bySub = U.groupBy(s.topics.filter((t) => !t.parentId), (t) => t.subjectId);
    ui.modal(d.id ? 'Editar avaliação' : 'Cadastrar avaliação', `<form data-form="assessment" class="form">
      <input type="hidden" name="id" value="${esc(x.id || '')}">
      <label>Nome<input name="name" required value="${esc(x.name || '')}" placeholder="ex.: P1"></label>
      <label>Disciplina<select name="subjectId" required>${ui.subjectOptions(x.subjectId, '')}</select></label>
      <label>Data<input type="date" name="date" required value="${esc(x.date)}"></label>
      <label>Horário<input type="time" name="time" value="${esc(x.time || '19:00')}"></label>
      <label>Duração (min)<input type="number" name="durationMin" min="10" value="${esc(x.durationMin || 120)}"></label>
      <label>Tipo<select name="type">${ui.options(ASSESS_TYPES, x.type)}</select></label>
      <label>Valor máximo (pontos)<input type="number" step="any" name="maxScore" value="${esc(x.maxScore == null ? '' : x.maxScore)}"></label>
      <label>Peso<input type="number" step="any" name="weight" value="${esc(x.weight == null ? '' : x.weight)}"></label>
      <label>Nota desejada<input type="number" step="any" name="desiredScore" value="${esc(x.desiredScore == null ? '' : x.desiredScore)}"></label>
      <label>Nº de questões (se conhecido)<input type="number" name="questionCount" value="${esc(x.questionCount || '')}"></label>
      <label>Dificuldade esperada (1–5)<input type="number" min="1" max="5" name="expectedDifficulty" value="${esc(x.expectedDifficulty || 3)}"></label>
      <label class="inline"><input type="checkbox" name="hard" ${x.hard ? 'checked' : ''}> Prova particularmente difícil → <b>Operação Nota Máxima</b></label>
      <label class="inline"><input type="checkbox" name="countsForGrade" ${x.countsForGrade === false ? '' : 'checked'}> Conta para a nota da disciplina</label>
      <fieldset class="full"><legend><b>Conteúdos cobrados</b> (um assunto pode estar em várias avaliações, sem duplicar)</legend>
        ${Object.keys(bySub).length ? Object.keys(bySub).map((sid) => `<div><small class="muted">${esc((s.subjects.find((y) => y.id === sid) || {}).name || '')}</small><div class="checks">${bySub[sid].map((t) => `<label class="inline"><input type="checkbox" name="topicIds[]" value="${t.id}" ${(x.topicIds || []).includes(t.id) ? 'checked' : ''}> ${esc(t.name)}</label>`).join('')}</div></div>`).join('') : '<p class="muted">Nenhum assunto cadastrado ainda: use o campo abaixo.</p>'}
      </fieldset>
      <label class="full">Novos conteúdos — digite um por linha ou cole o conteúdo/edital (numeração 1., 1.1 vira hierarquia)<textarea name="newTopics" placeholder="1. Direitos reais&#10;1.1 Propriedade&#10;1.2 Superfície"></textarea></label>
      <label class="full">Materiais indicados<textarea name="materialsText">${esc(x.materialsText || '')}</textarea></label>
      <label class="full">Orientações do professor<textarea name="guidance">${esc(x.guidance || '')}</textarea></label>
      <div class="modal-actions full">${d.id ? `<button type="button" class="btn danger" data-action="delete" data-kind="assessment" data-id="${x.id}">Excluir</button>` : ''}<span class="spacer"></span>
        <button type="button" class="btn" data-action="modal-close">Cancelar</button>
        <button class="btn" name="mode" value="save">Salvar</button>
        <button class="btn primary" name="mode" value="generate">✨ GERAR MINHA PREPARAÇÃO COMPLETA</button></div>
    </form>`, { wide: true });
  };
  app.forms.assessment = (f, form, submitter) => {
    const mode = submitter && submitter.value;
    let id = f.id;
    const prevDate = id && (S().assessments.find((a) => a.id === id) || {}).date;
    app.commit((s) => {
      let x = s.assessments.find((y) => y.id === id);
      if (!x) {
        x = { id: U.uid('asm'), status: 'scheduled', score: null, createdAt: new Date().toISOString() };
        s.assessments.push(x);
        id = x.id;
      }
      Object.assign(x, {
        name: f.name, subjectId: f.subjectId, date: f.date, time: f.time || '08:00', durationMin: Number(f.durationMin) || 120, type: f.type,
        maxScore: f.maxScore === '' ? null : Number(f.maxScore), weight: f.weight === '' ? null : Number(f.weight), desiredScore: f.desiredScore === '' ? null : Number(f.desiredScore),
        questionCount: f.questionCount ? Number(f.questionCount) : null, expectedDifficulty: Number(f.expectedDifficulty) || 3, hard: !!f.hard, countsForGrade: !!f.countsForGrade,
        topicIds: f.topicIds || [], materialsText: f.materialsText, guidance: f.guidance
      });
      if (f.newTopics) createTopicsFromText(s, x.subjectId, f.newTopics, x);
    }, { replan: true, reason: prevDate && prevDate !== f.date ? 'data da avaliação alterada' : 'avaliação cadastrada', silent: mode === 'generate' });
    ui.close();
    if (mode === 'generate') A.shared.preparationSummary(id);
  };

  /* Resultado do botão GERAR MINHA PREPARAÇÃO COMPLETA */
  A.shared.preparationSummary = function (assessmentId) {
    const s = S();
    const a = s.assessments.find((x) => x.id === assessmentId);
    if (!a) return;
    const leaves = A.model.leafTopics(s, a.topicIds || []);
    const tasks = s.tasks.filter((t) => t.assessmentId === a.id && t.status === 'planned').sort(U.byKey((t) => t.date, (t) => t.start));
    const au = A.excellence.audit(s, a.id, new Date());
    const f = s.schedule.feasibility || {};
    const net = A.planner.buildContext(s, new Date()).days.filter((d) => d.date < a.date).reduce((x, d) => x + d.capacity, 0);
    const qs = s.questions.filter((q) => leaves.some((t) => t.id === q.topicId));
    const cards = s.flashcards.filter((c) => leaves.some((t) => t.id === c.topicId));
    const boss = A.game.buildBoss(s, a.id);
    const noSelf = leaves.filter((t) => t.selfAssessment == null);
    const pend = (s.schedule.pending || []).filter((p) => p.assessmentId === a.id);
    const stageCount = U.groupBy(tasks, (t) => t.stageLabel);
    ui.modal(`Preparação completa · ${a.name}`, `<div class="stack">
      <div class="row">${ui.chipSubject(a.subjectId)}<span class="chip">📅 ${U.fmtDate(a.date, 'long')} · ${esc(a.time)}</span>${a.hard ? '<span class="chip bad">Operação Nota Máxima</span>' : ''}${ui.feas(f.classification)}</div>
      ${s.schedule.emergency && s.schedule.emergency.includes(a.id) ? '<div class="card bad"><b>Modo emergência ativo.</b> A prioridade é a cobertura essencial ampla, com revisão preservada e sono respeitado.</div>' : ''}
      <div class="grid g3">
        <div class="card"><h4>1 · Diagnóstico inicial</h4><p>${leaves.length} assunto(s) a preparar. ${noSelf.length ? `<b>${noSelf.length}</b> sem autoavaliação.` : 'Todos autoavaliados.'}</p>${noSelf.length ? `<button class="btn small" data-action="self-assess" data-id="${a.id}">Fazer autoavaliação inicial</button>` : ''}</div>
        <div class="card"><h4>2 · Disponibilidade</h4><p>${U.fmtDur(net)} líquidas até a prova (blocos de ${s.profile.focusMin} min, pausas excluídas).</p></div>
        <div class="card"><h4>3 · Estratégia e cronograma</h4><p>${tasks.length} tarefa(s) no cronograma único: ${Object.keys(stageCount).map((k) => `${stageCount[k].length} ${esc(k.toLowerCase())}`).join(', ') || '—'}.</p>${tasks[0] ? `<small>Primeira: ${U.fmtDate(tasks[0].date, 'short')} ${tasks[0].start} — ${esc(tasks[0].title)}</small>` : ''}</div>
        <div class="card"><h4>4 · Mapa de conteúdos</h4><ul>${leaves.slice(0, 8).map((t) => `<li>${esc(A.model.topicPath(s, t))} <small class="muted">nível ${(s.schedule.depth || {})[t.id] || '—'}</small></li>`).join('')}${leaves.length > 8 ? `<li>… e mais ${leaves.length - 8}</li>` : ''}</ul></div>
        <div class="card"><h4>5 · Materiais, aulas e questões</h4><p>${leaves.filter((t) => (t.materialRefs || []).length).length}/${leaves.length} assuntos com material vinculado. ${qs.length} questão(ões) no banco (${qs.filter((q) => q.origin === 'real').length} reais, ${qs.filter((q) => q.origin !== 'real').length} autorais). ${cards.length} flashcard(s).</p>${A.ai && A.ai.ready() ? '<small>A IA está configurada: gere aulas e questões autorais em Estudar → assunto.</small>' : '<small>Aulas automáticas exigem a IA configurada (Configurações → IA). Sem ela, a Athena usa seus materiais e suas anotações.</small>'}</div>
        <div class="card"><h4>6 · Missões, revisões e desafio</h4><p>${tasks.filter((t) => t.stage === 'review' || t.stage === 'eve').length} revisão(ões) programada(s), incluindo a revisão geral de véspera. ${boss.playable ? 'Chefão acadêmico disponível.' : `Chefão indisponível: o banco tem ${boss.poolSize} questão(ões) destes assuntos (mínimo 6).`}</p></div>
      </div>
      <div class="card soft"><h4>Critérios de comprovação (meta ${s.settings.masteryTarget}%)</h4><p>Domínio só é reconhecido com evidências diversificadas: questões (incluindo dificuldade ≥ 3), recordação ativa ≥ 80%, retenção e ausência de vulnerabilidades. Ler não é dominar.</p></div>
      <div class="card"><h4>Auditoria inicial</h4><p>${au.status === 'nao-avaliada' ? 'Classificação de preparação: <b>ainda não avaliada</b> (não é F — ainda não há evidências).' : `Classificação ${au.status === 'preliminar' ? 'preliminar ' : ''}<b>${au.grade}</b> (${Math.round(au.score.total)} pontos).`}</p>
      ${pend.length ? `<p><b>Pendências do planejamento:</b></p><ul>${pend.map((p) => `<li>${esc(p.topicId ? (s.topics.find((t) => t.id === p.topicId) || {}).name || '' : '')} — ${esc(p.label)} (${U.fmtDur(p.missingMin)})</li>`).join('')}</ul>` : '<p>Sem pendências de cobertura no planejamento.</p>'}</div>
      <div class="modal-actions"><a class="btn" href="#preparacao/${a.id}" data-action="modal-close-go" data-to="preparacao/${a.id}">Ver auditoria</a><button class="btn primary" data-action="modal-close-go" data-to="hoje">Ver meu cronograma</button></div>
    </div>`, { wide: true });
  };
  app.actions['modal-close-go'] = (d) => {
    ui.close();
    app.go(d.to);
  };

  /* Autoavaliação inicial (diagnóstico) */
  app.actions['self-assess'] = (d) => {
    const s = S();
    const a = s.assessments.find((x) => x.id === d.id);
    const leaves = a ? A.model.leafTopics(s, a.topicIds || []) : s.topics.filter((t) => t.subjectId === d.subject);
    ui.modal('Autoavaliação inicial', `<form data-form="self-assess" class="stack">
      <p class="note">É o ponto de partida do primeiro cronograma. Depois, a percepção é complementada por evidências reais.</p>
      ${leaves.map((t) => `<label>${esc(A.model.topicPath(s, t))}<select name="sa_${t.id}">${ui.options(A.mastery.SELF_LABELS.map((l, i) => [i, l]), t.selfAssessment, '— não informado —')}</select></label>`).join('')}
      <div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Salvar e replanejar</button></div></form>`);
  };
  app.forms['self-assess'] = (f) => {
    app.commit((s) => Object.keys(f).forEach((k) => {
      if (!k.startsWith('sa_')) return;
      const t = s.topics.find((x) => x.id === k.slice(3));
      if (t) t.selfAssessment = f[k] === '' ? null : Number(f[k]);
    }), { replan: true, reason: 'autoavaliação' });
    ui.close();
  };

  /* ---------- assunto ---------- */
  app.actions['topic-form'] = (d) => {
    const s = S();
    const x = d.id ? s.topics.find((y) => y.id === d.id) : A.model.newTopic(d.subject, '', { parentId: d.parent || null });
    const siblings = s.topics.filter((t) => t.subjectId === x.subjectId && t.id !== x.id);
    const fm = x.fixedMinutes || {};
    const def = A.planner.topicMinutes(s, Object.assign({}, x, { fixedMinutes: null }));
    const refs = (x.materialRefs || []).concat([{}, {}]).slice(0, 3);
    const mats = s.materials.filter((m) => !m.subjectId || m.subjectId === x.subjectId);
    ui.modal(d.id ? 'Editar assunto' : 'Novo assunto', `<form data-form="topic" class="form">
      <input type="hidden" name="id" value="${esc(d.id || '')}"><input type="hidden" name="subjectId" value="${esc(x.subjectId)}">
      <label class="full">Nome<input name="name" required value="${esc(x.name)}"></label>
      <label>Assunto pai (para subassunto)<select name="parentId">${ui.options(siblings.filter((t) => !t.parentId).map((t) => [t.id, t.name]), x.parentId, '— nenhum —')}</select></label>
      <label>Autoavaliação<select name="selfAssessment">${ui.options(A.mastery.SELF_LABELS.map((l, i) => [i, l]), x.selfAssessment, '— não informado —')}</select></label>
      <label>Extensão<select name="size">${ui.options(SIZES, x.size)}</select></label>
      <label>Natureza<select name="nature">${ui.options(NATURES, x.nature)}</select></label>
      <label>Relevância (1–5, se confirmada)<input type="number" min="1" max="5" name="relevance" value="${esc(x.relevance == null ? '' : x.relevance)}" placeholder="desconhecida"></label>
      <label>Dificuldade (1–5)<input type="number" min="1" max="5" name="difficulty" value="${esc(x.difficulty || 3)}"></label>
      <fieldset class="full"><legend><b>Tempos fixos (min)</b> — vazio usa o padrão; a Athena nunca altera silenciosamente</legend><div class="three">
        ${[['learn', 'Aprendizagem'], ['essential', 'Aprendizagem essencial'], ['practice', 'Exercícios'], ['correction', 'Correção'], ['review', 'Revisão'], ['proof', 'Comprovação']].map(([k, l]) => `<label>${l}<input type="number" min="5" max="600" name="fm_${k}" value="${esc(fm[k] == null ? '' : fm[k])}" placeholder="${def[k]}"></label>`).join('')}
      </div></fieldset>
      <fieldset class="full"><legend><b>Pré-requisitos</b> (relações pedagógicas reais — não invente)</legend><div class="checks">${siblings.map((t) => `<label class="inline"><input type="checkbox" name="prereqIds[]" value="${t.id}" ${(x.prereqIds || []).includes(t.id) ? 'checked' : ''}> ${esc(t.name)}</label>`).join('') || '<span class="muted">sem outros assuntos</span>'}</div></fieldset>
      <label class="inline"><input type="checkbox" name="fundamental" ${x.fundamental ? 'checked' : ''}> Fundamento (lacuna aqui é crítica)</label>
      <label class="inline"><input type="checkbox" name="waitingMaterial" ${x.waitingMaterial ? 'checked' : ''}> Aguardando material</label>
      <fieldset class="full"><legend><b>Material e páginas</b> (marque "confirmadas" somente se você conferiu)</legend>
        ${refs.map((r, i) => `<div class="three"><select name="mr_m${i}">${ui.options(mats.map((m) => [m.id, m.name]), r.materialId, '— material —')}</select><input name="mr_p${i}" value="${esc(r.pages || '')}" placeholder="páginas, ex.: 12-18"><label class="inline"><input type="checkbox" name="mr_c${i}" ${r.confirmed ? 'checked' : ''}> confirmadas</label></div>`).join('')}
      </fieldset>
      <label class="full">Minha aula / resumo deste assunto<textarea name="notes" rows="5">${esc(x.notes || '')}</textarea></label>
      <label class="full">Resposta de referência (usada na recordação ativa e na explicação oral)<textarea name="reference" rows="4">${esc(x.reference || '')}</textarea></label>
      <div class="modal-actions full">${d.id ? `<button type="button" class="btn danger" data-action="delete" data-kind="topic" data-id="${x.id}">Excluir</button>` : ''}<span class="spacer"></span><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Salvar</button></div>
    </form>`, { wide: true });
  };
  app.forms.topic = (f) => {
    app.commit((s) => {
      let t = f.id && s.topics.find((x) => x.id === f.id);
      if (!t) {
        t = A.model.newTopic(f.subjectId, f.name, { order: s.topics.filter((x) => x.subjectId === f.subjectId).length });
        s.topics.push(t);
      }
      const fm = {};
      ['learn', 'essential', 'practice', 'correction', 'review', 'proof'].forEach((k) => f['fm_' + k] !== '' && f['fm_' + k] != null && (fm[k] = Number(f['fm_' + k])));
      const refs = [0, 1, 2].filter((i) => f['mr_m' + i]).map((i) => ({ materialId: f['mr_m' + i], pages: f['mr_p' + i] || null, confirmed: !!f['mr_c' + i] }));
      Object.assign(t, {
        name: f.name, parentId: f.parentId || null, selfAssessment: f.selfAssessment === '' ? null : Number(f.selfAssessment), size: f.size, nature: f.nature,
        relevance: f.relevance === '' ? null : Number(f.relevance), difficulty: Number(f.difficulty) || 3, fixedMinutes: Object.keys(fm).length ? fm : null,
        prereqIds: (f.prereqIds || []).filter((p) => p !== t.id), fundamental: !!f.fundamental, waitingMaterial: !!f.waitingMaterial, materialRefs: refs, notes: f.notes, reference: f.reference
      });
      if (t.parentId === t.id) t.parentId = null;
    }, { replan: true, reason: 'conteúdo atualizado', silent: true });
    ui.close();
    ui.toast('Assunto salvo e cronograma recalculado.');
  };

  /* ---------- compromisso ---------- */
  app.actions['commitment-form'] = (d) => {
    const s = S();
    const x = d.id ? s.commitments.find((y) => y.id === d.id) : { kind: d.kind || 'fixed', date: d.date || app.today(), start: '12:00', end: '13:00' };
    const rec = !!(x.recurrence && x.recurrence.weekdays);
    ui.modal(d.id ? 'Editar compromisso' : 'Adicionar compromisso', `<form data-form="commitment" class="form">
      <input type="hidden" name="id" value="${esc(x.id || '')}">
      <label class="full">Título<input name="title" required value="${esc(x.title || '')}" placeholder="ex.: Estágio, almoço, consulta"></label>
      <label class="full">Tipo<select name="kind">${ui.options(KINDS, x.kind)}</select></label>
      <label>Início<input type="time" name="start" required value="${esc(x.start)}"></label>
      <label>Fim<input type="time" name="end" required value="${esc(x.end)}"></label>
      <label>Deslocamento antes (min)<input type="number" min="0" name="travelBefore" value="${esc(x.travelBefore || 0)}"></label>
      <label>Deslocamento depois (min)<input type="number" min="0" name="travelAfter" value="${esc(x.travelAfter || 0)}"></label>
      <label class="inline full"><input type="checkbox" name="recurring" ${rec ? 'checked' : ''}> Repete toda semana</label>
      <label>Data (se não repete)<input type="date" name="date" value="${esc(x.date || app.today())}"></label>
      <div class="full"><b>Dias da semana (se repete)</b><div class="checks">${W.map((w, i) => `<label class="inline"><input type="checkbox" name="wd[]" value="${i}" ${rec && x.recurrence.weekdays.includes(i) ? 'checked' : ''}> ${w}</label>`).join('')}</div></div>
      <label>A partir de<input type="date" name="from" value="${esc((x.recurrence && x.recurrence.from) || '')}"></label>
      <label>Até<input type="date" name="until" value="${esc((x.recurrence && x.recurrence.until) || '')}"></label>
      <label class="full">Observações<input name="notes" value="${esc(x.notes || '')}"></label>
      <div class="modal-actions full">${d.id ? `<button type="button" class="btn danger" data-action="delete" data-kind="commitment" data-id="${x.id}">Excluir</button>` : ''}<span class="spacer"></span><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Salvar e replanejar</button></div>
    </form>`, { wide: true });
  };
  app.forms.commitment = (f) => {
    if (U.toMin(f.end) <= U.toMin(f.start)) return ui.toast('O fim deve ser depois do início.', 'bad');
    app.commit((s) => {
      let x = f.id && s.commitments.find((y) => y.id === f.id);
      if (!x) {
        x = { id: U.uid('com') };
        s.commitments.push(x);
      }
      Object.assign(x, { title: f.title, kind: f.kind, start: f.start, end: f.end, travelBefore: Number(f.travelBefore) || 0, travelAfter: Number(f.travelAfter) || 0, notes: f.notes });
      if (f.recurring && (f.wd || []).length) {
        x.recurrence = { weekdays: f.wd.map(Number), from: f.from || null, until: f.until || null };
        delete x.date;
      } else {
        x.date = f.date;
        delete x.recurrence;
      }
    }, { replan: true, reason: 'compromisso' });
    ui.close();
  };

  /* ---------- nota ---------- */
  app.actions['grade-form'] = (d) => {
    const s = S();
    const list = s.assessments.slice().sort(U.byKey((a) => a.date));
    if (!list.length) return ui.toast('Cadastre uma avaliação primeiro.');
    const sel = d.id || (list.find((a) => a.score == null && a.date <= app.today()) || list[0]).id;
    ui.modal('Registrar nota', `<form data-form="grade" class="form">
      <label class="full">Avaliação<select name="id">${ui.options(list.map((a) => [a.id, `${a.name} · ${(s.subjects.find((x) => x.id === a.subjectId) || {}).name || ''} · ${U.fmtDate(a.date, 'short')}`]), sel)}</select></label>
      <label>Nota obtida (pontos brutos)<input type="number" step="any" name="score" required></label>
      <p class="note full">A nota entra na calculadora da disciplina: média, pontos restantes e nota necessária são recalculados.</p>
      <div class="modal-actions full"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Registrar</button></div></form>`);
  };
  app.forms.grade = (f) => {
    app.commit((s) => A.actions.registerGrade(s, f.id, f.score), { replan: true, reason: 'nota registrada', silent: true });
    ui.close();
    ui.toast('Nota registrada.');
  };

  /* ---------- Preciso adaptar meu dia ---------- */
  app.actions['adapt-day'] = () => {
    const today = app.today();
    const info = A.availability.dayInfo(S(), today);
    ui.modal('Preciso adaptar meu dia', `<form data-form="adapt" class="stack">
      <p class="note">Sem julgamento: o dia é reorganizado e nenhuma conquista é retirada.</p>
      <div class="radio-cards">${Object.keys(A.availability.ENERGY).map((k) => `<label><input type="radio" name="energy" value="${k}" ${k === (info.energyKey || 'normal') ? 'checked' : ''}> ${A.availability.ENERGY[k].label}</label>`).join('')}</div>
      <div class="form">
        <label>Tempo que ainda tenho hoje (min)<input type="number" min="0" name="remainingMin" placeholder="opcional"></label>
        <label>Encerrar os estudos às<input type="time" name="cutoff"></label>
        <label>Compromisso inesperado — início<input type="time" name="bStart"></label>
        <label>Fim<input type="time" name="bEnd"></label>
        <label class="full">Descrição<input name="bLabel" placeholder="ex.: imprevisto"></label>
      </div>
      <div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Recalcular o restante do dia</button></div></form>`);
  };
  app.forms.adapt = (f) => {
    app.commit((s) => A.actions.adaptDay(s, app.today(), { energy: f.energy, remainingMin: f.remainingMin, cutoff: f.cutoff, block: f.bStart && f.bEnd ? { start: f.bStart, end: f.bEnd, label: f.bLabel || 'Imprevisto' } : null }), { replan: true, reason: 'dia adaptado' });
    ui.close();
  };

  /* ---------- exclusões ---------- */
  app.actions.delete = (d) => {
    const names = { subject: 'esta disciplina (e seus assuntos/avaliações; o histórico de estudo é preservado)', assessment: 'esta avaliação', topic: 'este assunto e seus subassuntos', commitment: 'este compromisso', material: 'este material', teacher: 'este perfil de professor', semester: 'este semestre', question: 'esta questão do banco', flashcard: 'este flashcard' };
    ui.confirmBox(`Excluir ${names[d.kind] || 'este item'}?`, () => {
      if (d.kind === 'material') {
        const m = S().materials.find((x) => x.id === d.id);
        if (m && m.fileKey) A.db.deleteFile(m.fileKey);
        if (m) A.db.deleteFile('text:' + m.id);
      }
      app.commit((s) => A.model.deleteEntity(s, d.kind, d.id), { replan: ['subject', 'assessment', 'topic', 'commitment'].includes(d.kind), reason: 'exclusão', silent: true });
      ui.toast('Excluído.');
      if (d.kind === 'subject') app.go('faculdade');
    }, 'Excluir');
  };
})();
