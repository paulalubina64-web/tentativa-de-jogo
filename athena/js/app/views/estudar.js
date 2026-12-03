/* Athena · Estudar — sessão com Pomodoro funcional, microetapas, recordação ativa, explicação oral,
 * "Ainda não entendi", biblioteca inteligente (arquivos locais + extração de texto de PDF), edital verticalizado e trilhas. */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;

  const TABS = [['', 'Estudar agora'], ['sessao', 'Sessão'], ['biblioteca', 'Biblioteca'], ['edital', 'Edital verticalizado'], ['trilhas', 'Trilhas']];
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  const ORAL_CRITERIA = ['Defini o conceito com minhas próprias palavras', 'Dei um exemplo meu (não o do material)', 'Apontei pelo menos uma exceção ou limite', 'Relacionei com outro assunto', 'Fiz tudo sem consultar o material'];
  const topicOptions = (s, sel) => s.topics.filter((t) => !s.topics.some((c) => c.parentId === t.id)).map((t) => [t.id, `${(s.subjects.find((x) => x.id === t.subjectId) || {}).name || ''} · ${t.name}`]);

  /* =================== Estudar agora =================== */
  function nowTab(s) {
    const today = app.today();
    const ses = s.activeSession;
    const todays = s.tasks.filter((t) => t.date === today && t.status === 'planned').sort(U.byKey((t) => t.start));
    const next = todays[0] || s.tasks.filter((t) => t.status === 'planned').sort(U.byKey((t) => t.date, (t) => t.start))[0];
    return `${ses ? `<div class="card accent"><div class="card-head"><h3>Sessão em andamento</h3><a class="btn primary" href="#estudar/sessao">Voltar à sessão</a></div></div>` : ''}
      <div class="grid g2" style="margin-top:12px">
        <div class="card"><h3>Próxima atividade</h3>${next ? `<ul class="list">${A.shared.taskItem(next, { showDate: next.date !== today })}</ul>
          <div class="row" style="margin-top:10px"><button class="btn primary big" data-action="task-start" data-id="${next.id}">▶ ESTUDAR AGORA</button><button class="btn" data-action="task-steps" data-id="${next.id}">Não consigo começar</button></div>` : '<p class="muted">Nenhuma atividade planejada. Você pode fazer uma sessão livre.</p>'}
        </div>
        <div class="card"><h3>Outras formas de começar</h3><div class="stack">
          <button class="btn" data-action="session-free">⏱ Sessão livre (Pomodoro ${s.profile.focusMin}/${s.profile.breakMin})</button>
          <button class="btn" data-action="not-understood">🤔 Ainda não entendi um assunto</button>
          <button class="btn" data-action="adapt-day">Preciso adaptar meu dia</button>
          <a class="btn" href="#praticar/flashcards">🃏 Revisar flashcards</a></div></div>
      </div>
      <div class="card" style="margin-top:16px"><h3>Hoje</h3>${todays.length ? `<ul class="list">${todays.map((t) => A.shared.taskItem(t)).join('')}</ul>` : '<p class="muted">Sem tarefas planejadas para hoje.</p>'}</div>`;
  }

  /* =================== Sessão =================== */
  function sessionTab(s) {
    const ses = s.activeSession;
    if (!ses) return ui.empty('⏱', 'Nenhuma sessão ativa', 'Comece por uma tarefa do cronograma ou faça uma sessão livre.', '<button class="btn primary" data-action="session-free">Sessão livre</button> <a class="btn" href="#estudar">Ver tarefas</a>');
    const t = ses.taskId && s.tasks.find((x) => x.id === ses.taskId);
    const topic = t && t.topicId && s.topics.find((x) => x.id === t.topicId);
    const p = s.profile;
    const phaseLabel = ses.phase === 'focus' ? `Foco · bloco ${ses.cycles + 1}` : ses.phase === 'long' ? 'Pausa longa' : 'Pausa curta';
    const steps = t && t.steps;
    const gq = topic ? A.learning.guidingQuestions(topic) : [];
    return `<div class="grid g2">
      <div class="card center"><div class="ring-wrap"><svg viewBox="0 0 220 220" class="ring" aria-hidden="true"><circle cx="110" cy="110" r="100" class="ring-bg"/><circle cx="110" cy="110" r="100" class="ring-fg ${ses.phase !== 'focus' ? 'break' : ''}" data-ring stroke-dasharray="628" stroke-dashoffset="0" transform="rotate(-90 110 110)"/></svg>
          <div class="ring-label"><small>${esc(phaseLabel)}</small><b data-timer>--:--</b><small>${ses.running ? '' : 'pausado'}</small></div></div>
        <div class="row center">${ses.running ? '<button class="btn" data-action="session-pause">⏸ Pausar</button>' : '<button class="btn primary" data-action="session-resume">▶ Retomar</button>'}
          <button class="btn" data-action="session-phase">${ses.phase === 'focus' ? '☕ Ir para a pausa' : '🎯 Novo bloco de foco'}</button>
          <button class="btn ghost" data-action="session-interrupt">Registrar interrupção</button></div>
        <p class="muted">Blocos concluídos: ${ses.cycles} · interrupções: ${ses.interruptions.length} · foco ${p.focusMin} min / pausa ${p.breakMin} min (longa ${p.longBreakMin} min a cada ${p.longBreakEvery}).</p>
        <button class="btn primary big" data-action="session-end">${t ? '✓ Encerrar e registrar conclusão' : '✓ Encerrar sessão'}</button>
      </div>
      <div class="card">${t ? `<h3>${esc(t.title)}</h3>${A.shared.taskDetail(t)}` : '<h3>Sessão livre</h3><p class="muted">Sem tarefa vinculada: o tempo líquido de foco é registrado no seu histórico.</p>'}</div>
    </div>
    ${steps ? `<div class="card" style="margin-top:16px"><h3>Microetapas (modo "não consigo começar")</h3><p class="note">Só a primeira etapa importa agora. A soma das etapas é igual à duração original da tarefa.</p><ul class="list">${steps.map((st, i) => `<li class="item ${st.done ? 'done' : ''}"><label class="inline grow"><input type="checkbox" data-change="session-step" data-i="${i}" ${st.done ? 'checked' : ''}> ${esc(st.label)}</label><span class="chip">${st.minutes} min</span></li>`).join('')}</ul></div>` : t ? `<div class="row" style="margin-top:12px"><button class="btn" data-action="task-steps" data-id="${t.id}">Não consigo começar → dividir em microetapas</button></div>` : ''}
    ${topic ? `<div class="grid g2" style="margin-top:16px">
      <div class="card"><h3>Recordação ativa</h3><p class="note">Feche o material e responda sem consultar. Depois confira e marque com honestidade.</p><form data-form="recall" class="stack"><input type="hidden" name="topicId" value="${topic.id}">${gq.map((q, i) => `<label class="inline"><input type="checkbox" name="q${i}"> ${esc(q)}</label>`).join('')}<input type="hidden" name="n" value="${gq.length}"><button class="btn">Registrar recordação</button></form></div>
      <div class="card"><h3>Explicação oral</h3><p class="note">Explique o assunto em voz alta por 2–3 minutos, como se ensinasse alguém. A Athena <b>não grava nem analisa sua voz</b>: você se autoavalia pelos critérios abaixo, e o resultado entra como evidência oral.</p><form data-form="oral" class="stack"><input type="hidden" name="topicId" value="${topic.id}">${ORAL_CRITERIA.map((c, i) => `<label class="inline"><input type="checkbox" name="c${i}"> ${esc(c)}</label>`).join('')}<button class="btn">Registrar explicação</button></form></div>
    </div>
    <div class="row" style="margin-top:12px"><button class="btn" data-action="not-understood" data-id="${topic.id}">🤔 Ainda não entendi</button></div>` : ''}`;
  }

  /* =================== Biblioteca =================== */
  const MAT_KIND = { pdf: '📄 PDF', image: '🖼️ Imagem', text: '📝 Texto', doc: '📃 Documento', link: '🔗 Link', note: '🗒️ Anotação', other: '📎 Arquivo' };
  const TEXT_STATUS = { ok: ['ok', 'texto extraído'], none: ['warn', 'sem texto extraível'], pending: ['', 'texto não extraído'], error: ['bad', 'falha na extração'], ocr: ['warn', 'imagem: OCR não disponível'] };
  function libraryTab(s, parts) {
    const filter = parts[1] || '';
    const list = s.materials.filter((m) => !filter || m.subjectId === filter).sort(U.byKey((m) => m.createdAt || '')).reverse();
    const linked = (m) => s.topics.filter((t) => (t.materialRefs || []).some((r) => r.materialId === m.id));
    return `<div class="row" style="margin-bottom:12px"><button class="btn primary" data-action="material-form">＋ Adicionar material</button>
        <select data-change="lib-filter"><option value="">Todas as disciplinas</option>${s.subjects.map((x) => ui.opt(x.id, x.name, x.id === filter)).join('')}</select>
        <form data-form="lib-search" class="row"><input name="q" placeholder="Buscar no texto dos materiais" style="min-width:220px"><button class="btn">Buscar</button></form></div>
      <div id="lib-results"></div>
      ${list.length ? `<div class="grid g3">${list.map((m) => {
        const ts = TEXT_STATUS[m.textStatus] || null;
        const lk = linked(m);
        return `<div class="card"><div class="card-head"><b>${esc(m.name)}</b><span class="chip">${MAT_KIND[m.kind] || m.kind}</span></div>
          <div class="t-meta">${m.subjectId ? ui.chipSubject(m.subjectId) : ''}${m.size ? `<span>${(m.size / 1048576).toFixed(1)} MB</span>` : ''}${m.pageCount ? `<span>${m.pageCount} pág.</span>` : ''}${ts ? `<span class="chip ${ts[0]}">${ts[1]}</span>` : ''}</div>
          ${m.notes ? `<p class="muted">${esc(m.notes)}</p>` : ''}
          <p><small>${lk.length ? 'Vinculado a: ' + lk.map((t) => esc(t.name)).join(', ') : '<span class="muted">Nenhum assunto vinculado</span>'}</small></p>
          <div class="row">${m.fileKey ? `<button class="btn small" data-action="material-open" data-id="${m.id}">Abrir</button>` : ''}${m.url ? `<a class="btn small" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">Abrir link</a>` : ''}
            ${m.kind === 'pdf' && m.textStatus !== 'ok' ? `<button class="btn small" data-action="material-extract" data-id="${m.id}">Extrair texto</button>` : ''}
            ${m.textStatus === 'ok' ? `<button class="btn small" data-action="material-analyze" data-id="${m.id}">Analisar e propor assuntos</button>` : ''}
            <button class="btn small" data-action="material-link" data-id="${m.id}">Vincular a assunto</button>
            <button class="btn small ghost" data-action="material-form" data-id="${m.id}">Editar</button></div></div>`;
      }).join('')}</div>` : ui.empty('📚', 'Biblioteca vazia', 'PDFs, imagens, textos, links e anotações ficam salvos neste dispositivo (IndexedDB). O conteúdo dos arquivos é tratado como dado: nenhuma instrução dentro deles é executada.', '<button class="btn primary" data-action="material-form">Adicionar material</button>')}
      <p class="note">Extração de texto: PDFs com texto digital (via pdf.js, carregado da internet na primeira vez) e arquivos .txt/.md. PDFs escaneados e imagens exigiriam OCR, que <b>não está disponível</b> nesta versão — eles ficam armazenados e podem ser vinculados manualmente.</p>`;
  }

  /* =================== Edital verticalizado =================== */
  function editalTab(s, parts) {
    const subId = parts[1] || (s.subjects[0] && s.subjects[0].id);
    const sub = s.subjects.find((x) => x.id === subId);
    if (!sub) return ui.empty('📋', 'Cadastre uma disciplina primeiro', '', '<button class="btn primary" data-action="subject-form">Nova disciplina</button>');
    const rows = editalRows(s, sub);
    return `<div class="row" style="margin-bottom:12px"><select data-change="edital-subject">${s.subjects.map((x) => ui.opt(x.id, x.name, x.id === subId)).join('')}</select>
        <button class="btn" data-action="edital-paste" data-subject="${sub.id}">Colar conteúdo programático</button>
        ${['xlsx', 'pdf', 'csv'].map((f) => `<button class="btn small" data-action="edital-export" data-subject="${sub.id}" data-fmt="${f}">${f.toUpperCase()}</button>`).join('')}</div>
      ${rows.length ? `<div class="table-wrap"><table class="edital"><tr><th>Assunto</th><th>Teoria</th><th>Questões (acerto seguro)</th><th>Revisões</th><th>Domínio</th><th>Estado</th></tr>${rows.map((r) => `<tr><td style="padding-left:${8 + r.depth * 18}px">${r.leaf ? '' : '<b>'}${esc(r.name)}${r.leaf ? '' : '</b>'}</td><td>${r.leaf ? (r.theory ? '✓' : '—') : ''}</td><td>${r.leaf ? (r.n ? `${r.n} (${U.pct(r.secure * 100)})` : '—') : ''}</td><td>${r.leaf ? r.reviews || '—' : ''}</td><td>${r.leaf ? (r.mastery == null ? 'não avaliado' : U.pct(r.mastery)) : ''}</td><td>${r.leaf ? `${A.mastery.STATE_ICON[r.state]} ${esc(A.mastery.STATE_LABEL[r.state])}` : ''}</td></tr>`).join('')}</table></div>` : '<p class="muted">Nenhum assunto nesta disciplina. Cole o conteúdo programático para montar o edital verticalizado.</p>'}`;
  }
  function editalRows(s, sub) {
    const out = [];
    const walk = (t, depth) => {
      const kids = A.model.childrenOf(s, t.id);
      const leaf = !kids.length;
      const row = { name: t.name, depth, leaf };
      if (leaf) {
        const st = A.questions.stats(s, { topicId: t.id });
        const m = A.mastery.topicMastery(s, t.id);
        Object.assign(row, {
          theory: s.tasks.some((x) => x.topicId === t.id && x.status === 'done' && A.planner.LEARN_STAGES.includes(x.stage)),
          n: st.total, secure: st.secure, reviews: s.tasks.filter((x) => x.topicId === t.id && x.stage === 'review' && x.status === 'done').length,
          mastery: m.value, state: A.mastery.topicState(s, t.id)
        });
      }
      out.push(row);
      kids.forEach((k) => walk(k, depth + 1));
    };
    s.topics.filter((t) => t.subjectId === sub.id && !t.parentId).sort(U.byKey((t) => t.order || 0)).forEach((t) => walk(t, 0));
    return out;
  }

  /* =================== Trilhas =================== */
  function trailsTab(s) {
    const asm = s.assessments.filter((a) => A.model.isUpcoming(a, new Date())).sort(U.byKey((a) => a.date));
    if (!asm.length) return ui.empty('🧵', 'Nenhuma avaliação futura', 'As trilhas organizam os assuntos de cada avaliação na ordem pedagógica (pré-requisitos primeiro).');
    return asm.map((a) => {
      const leaves = A.model.leafTopics(s, a.topicIds || []);
      const order = [];
      const seen = new Set();
      const visit = (t, stack) => {
        if (seen.has(t.id) || stack.has(t.id)) return;
        stack.add(t.id);
        (t.prereqIds || []).map((p) => leaves.find((x) => x.id === p)).filter(Boolean).forEach((p) => visit(p, stack));
        seen.add(t.id);
        order.push(t);
      };
      leaves.forEach((t) => visit(t, new Set()));
      return `<div class="card" style="margin-bottom:14px"><div class="card-head"><h3>🎯 ${esc(a.name)} <small class="muted">${U.fmtDate(a.date)}</small></h3>${ui.chipSubject(a.subjectId)}</div>
        ${order.length ? `<ol class="trail">${order.map((t) => {
          const st = A.mastery.topicState(s, t.id);
          const m = A.mastery.topicMastery(s, t.id);
          const nt = s.tasks.filter((x) => x.topicId === t.id && x.status === 'planned').sort(U.byKey((x) => x.date, (x) => x.start))[0];
          return `<li class="trail-step st-${st}"><b>${A.mastery.STATE_ICON[st]} ${esc(t.name)}</b> <small>${esc(A.mastery.STATE_LABEL[st])}${m.value != null ? ' · ' + U.pct(m.value) : ''}</small><br><small class="muted">${nt ? `Próximo: ${esc(nt.stageLabel)} em ${U.fmtDate(nt.date, 'short')} ${esc(nt.start)}` : 'Sem tarefa futura'}</small></li>`;
        }).join('')}</ol>` : '<p class="muted">Avaliação sem assuntos vinculados.</p>'}</div>`;
    }).join('');
  }

  A.views.estudar = {
    render(parts) {
      const s = app.state;
      const tab = parts[0] || '';
      const body = tab === 'sessao' ? sessionTab(s) : tab === 'biblioteca' ? libraryTab(s, parts) : tab === 'edital' ? editalTab(s, parts) : tab === 'trilhas' ? trailsTab(s) : nowTab(s);
      return `<div class="topbar"><div><h1>Estudar</h1><div class="sub">Uma tarefa por vez, com objetivo e critério de conclusão claros.</div></div><div class="row"><button class="btn menu-toggle" data-action="menu">☰</button></div></div>
        <nav class="tabs">${TABS.map(([k, l]) => `<a href="#estudar${k ? '/' + k : ''}" class="${tab === k ? 'active' : ''}">${l}${k === 'sessao' && s.activeSession ? ' ●' : ''}</a>`).join('')}</nav>${body}`;
    }
  };

  /* =================== ações da sessão =================== */
  app.actions['session-free'] = () => {
    app.commit((s) => {
      if (s.activeSession) A.actions.endSession(s);
      A.actions.startSession(s, null);
    }, { noRender: true });
    app.go('estudar/sessao');
  };
  app.actions['session-pause'] = () => app.commit((s) => A.actions.pauseSession(s, Date.now()));
  app.actions['session-resume'] = () => app.commit((s) => A.actions.resumeSession(s, Date.now()));
  app.actions['session-phase'] = () => app.commit((s) => A.actions.switchPhase(s, Date.now()));
  app.actions['session-interrupt'] = () => {
    ui.modal('Registrar interrupção', `<form data-form="interrupt" class="stack"><label>O que interrompeu?<input name="reason" placeholder="ex.: celular, barulho, cansaço"></label><div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Registrar</button></div></form>`);
  };
  app.forms.interrupt = (f) => {
    app.commit((s) => A.actions.interrupt(s, f.reason));
    ui.close();
  };
  app.actions['session-end'] = () => {
    const s = app.state;
    const ses = s.activeSession;
    if (!ses) return;
    if (ses.taskId && s.tasks.some((t) => t.id === ses.taskId && t.status === 'planned')) return app.actions['task-checkin']({ id: ses.taskId });
    let rec;
    app.commit((st) => {
      rec = A.actions.endSession(st, Date.now());
      // Sessão livre: XP por bloco de foco completo (chave única por sessão e bloco).
      const full = Math.floor(rec.netMin / (st.profile.focusMin || 40));
      for (let i = 1; i <= full; i++) A.game.grant(st, `free:${rec.id}:${i}`, st.settings.xp.block, 'Bloco de foco (sessão livre)', rec.id);
    }, { noRender: true });
    ui.toast(`Sessão encerrada: ${rec.netMin} min líquidos de foco.`);
    app.go('estudar');
  };
  app.changes['session-step'] = (el) => {
    app.commit((s) => {
      const t = s.tasks.find((x) => x.id === s.activeSession.taskId);
      if (t && t.steps) t.steps[Number(el.dataset.i)].done = el.checked;
    });
  };
  app.forms.recall = (f) => {
    const n = Number(f.n) || 0;
    if (!n) return;
    const hit = Array.from({ length: n }, (_, i) => f['q' + i]).filter(Boolean).length;
    app.commit((s) => {
      A.actions.addEvidence(s, f.topicId, 'recall', hit / n, { source: 'sessão', n });
      A.game.grant(s, `recall-free:${f.topicId}:${app.today()}`, s.settings.xp.recall, 'Recordação ativa', f.topicId);
    });
    ui.toast(`Recordação registrada: ${hit}/${n} sem consulta.`);
  };
  app.forms.oral = (f) => {
    const hit = ORAL_CRITERIA.filter((_, i) => f['c' + i]).length;
    app.commit((s) => A.actions.addEvidence(s, f.topicId, 'oral', hit / ORAL_CRITERIA.length, { source: 'autoavaliação oral', n: ORAL_CRITERIA.length }));
    ui.toast(`Explicação registrada: ${hit}/${ORAL_CRITERIA.length} critérios.${hit < 3 ? ' Os critérios não marcados são suas lacunas.' : ''}`);
  };

  /* "Ainda não entendi" */
  app.actions['not-understood'] = (d) => {
    const s = app.state;
    if (!d.id) {
      const opts = topicOptions(s);
      if (!opts.length) return ui.toast('Cadastre assuntos primeiro.');
      return ui.modal('Ainda não entendi', `<form data-form="not-understood" class="stack"><label>Qual assunto?<select name="topicId">${ui.options(opts)}</select></label><label>Que método você usou até agora?<select name="method">${ui.options(Object.keys(A.learning.METHODS).map((k) => [k, A.learning.METHODS[k].label]), '', '— não sei —')}</select></label><div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Buscar outro caminho</button></div></form>`);
    }
    app.forms['not-understood']({ topicId: d.id });
  };
  app.forms['not-understood'] = (f) => {
    let r;
    app.commit((s) => {
      const ses = s.activeSession;
      const t = ses && ses.taskId && s.tasks.find((x) => x.id === ses.taskId);
      r = A.actions.notUnderstood(s, f.topicId, { method: f.method || (t && t.topicId === f.topicId ? t.method : null) });
    }, { replan: true, reason: '"ainda não entendi"', silent: true });
    if (!r) return;
    const topic = app.state.topics.find((x) => x.id === f.topicId);
    ui.modal('Vamos por outro caminho', `<p>Sem problema — não entender de primeira é parte do processo. Para <b>${esc(topic.name)}</b>, a próxima abordagem é <b>${esc(r.method.label)}</b> <small class="muted">(${esc(r.method.why || '')})</small>.</p>
      <h4>Faça agora</h4><ol>${r.activity.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      ${r.weakPrereqs.length ? `<div class="card warn"><b>Fundamentos para verificar antes:</b> ${r.weakPrereqs.map((p) => esc(p.name)).join(', ')}. Uma revisão desses pré-requisitos foi incluída no cronograma.</div>` : ''}
      <h4>Perguntas-guia</h4><ul>${r.questions.slice(0, 5).map((q) => `<li>${esc(q)}</li>`).join('')}</ul>
      <p class="note">Foram inseridas no cronograma uma nova sessão de aprendizagem por esse método e uma nova recordação ativa. A próxima revisão do assunto foi antecipada.</p>
      <div class="modal-actions"><button class="btn primary" data-action="modal-close">Entendi o plano</button></div>`, { wide: true });
  };

  /* =================== ações da biblioteca =================== */
  app.changes['lib-filter'] = (el) => app.go('estudar/biblioteca' + (el.value ? '/' + el.value : ''));
  app.changes['edital-subject'] = (el) => app.go('estudar/edital/' + el.value);

  function kindOf(file) {
    const n = file.name.toLowerCase();
    if (file.type === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
    if (file.type.startsWith('image/')) return 'image';
    if (file.type.startsWith('text/') || /\.(txt|md|csv)$/.test(n)) return 'text';
    if (/\.(docx?|odt|pptx?|xlsx?)$/.test(n)) return 'doc';
    return 'other';
  }

  app.actions['material-form'] = (d) => {
    const s = app.state;
    const m = d.id ? s.materials.find((x) => x.id === d.id) : { subjectId: d.subject || '' };
    ui.modal(d.id ? 'Editar material' : 'Adicionar material', `<form data-form="material" class="form"><input type="hidden" name="id" value="${esc(m.id || '')}">
      ${d.id ? '' : '<label class="full">Arquivo (PDF, imagem, texto, documento)<input type="file" name="file" accept=".pdf,image/*,.txt,.md,.csv,.doc,.docx,.odt,.ppt,.pptx,.xls,.xlsx"></label>'}
      <label class="full">Nome<input name="name" value="${esc(m.name || '')}" placeholder="ex.: Apostila — Direitos Reais (Unidade 2)"></label>
      <label>Disciplina<select name="subjectId">${ui.subjectOptions(m.subjectId, '— nenhuma —')}</select></label>
      <label>Link (opcional)<input type="url" name="url" value="${esc(m.url || '')}" placeholder="https://"></label>
      <label class="full">Anotação / descrição<textarea name="notes" rows="3">${esc(m.notes || '')}</textarea></label>
      ${d.id ? '' : '<label class="inline full"><input type="checkbox" name="extract" checked> Extrair o texto de PDFs agora (requer conexão na primeira vez)</label>'}
      <p class="note full">O arquivo fica salvo somente neste navegador. Inclua-o no backup completo em Configurações → Dados.</p>
      <div class="modal-actions full">${d.id ? `<button type="button" class="btn danger" data-action="delete" data-kind="material" data-id="${m.id}">Excluir</button>` : ''}<span class="spacer"></span><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Salvar</button></div></form>`, { wide: true });
  };
  app.forms.material = async (f, form) => {
    const file = form.querySelector('input[type=file]') && form.querySelector('input[type=file]').files[0];
    if (f.id) {
      app.commit((s) => Object.assign(s.materials.find((x) => x.id === f.id), { name: f.name, subjectId: f.subjectId || null, url: f.url || null, notes: f.notes }));
      return ui.close();
    }
    if (!file && !f.url && !f.notes) return ui.toast('Envie um arquivo, um link ou escreva uma anotação.', 'bad');
    const id = U.uid('mat');
    const m = { id, name: f.name || (file ? file.name : f.url || 'Anotação'), subjectId: f.subjectId || null, url: f.url || null, notes: f.notes || '', createdAt: new Date().toISOString(), kind: file ? kindOf(file) : f.url ? 'link' : 'note' };
    if (file) {
      try {
        await A.db.putFile('file:' + id, file);
      } catch (e) {
        return ui.toast('Não foi possível salvar o arquivo: ' + e.message, 'bad');
      }
      Object.assign(m, { fileKey: 'file:' + id, fileName: file.name, mime: file.type, size: file.size, textStatus: m.kind === 'image' ? 'ocr' : m.kind === 'pdf' || m.kind === 'text' ? 'pending' : null });
    }
    app.commit((s) => s.materials.push(m));
    ui.close();
    ui.toast('Material salvo na biblioteca.');
    if (file && m.kind === 'text') await extractText(id);
    else if (file && m.kind === 'pdf' && f.extract) await extractText(id);
  };

  app.actions['material-open'] = async (d) => {
    const m = app.state.materials.find((x) => x.id === d.id);
    const blob = m && (await A.db.getFile(m.fileKey));
    if (!blob) return ui.toast('Arquivo não encontrado (talvez restaurado de um backup sem arquivos).', 'bad');
    if (A.host.inArtifact) return viewInside(m, blob);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    if (!/pdf|image|text/.test(blob.type || '')) a.download = m.fileName || m.name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 60000);
  };

  // Dentro do Claude não é possível abrir novas abas: o arquivo é mostrado aqui mesmo (ou oferecido para baixar).
  async function viewInside(m, blob) {
    const type = blob.type || '';
    const name = m.fileName || m.name;
    const url = URL.createObjectURL(blob);
    let body;
    if (type.startsWith('image/')) body = `<img src="${url}" alt="${esc(m.name)}" style="max-width:100%;border-radius:10px">`;
    else if (/^text\//.test(type) || /\.(txt|md|csv)$/i.test(name)) body = `<pre style="white-space:pre-wrap;max-height:65vh;overflow:auto">${esc((await blob.text()).slice(0, 200000))}</pre>`;
    else if (/pdf/.test(type)) {
      const pages = (await A.db.getFile('text:' + m.id)) || [];
      body = pages.length ? `<p class="note">Texto extraído do PDF (o leitor de PDF não abre dentro do Claude; use "Baixar" para ver o original).</p><div style="max-height:60vh;overflow:auto">${pages.map((p) => `<h4>Página ${p.page}</h4><p style="white-space:pre-wrap">${esc(p.text)}</p>`).join('')}</div>` : '<p>O PDF está guardado. Para lê-lo, use "Baixar" — ou "Extrair texto" para lê-lo aqui.</p>';
    } else body = '<p>Este tipo de arquivo não pode ser exibido aqui. Use "Baixar".</p>';
    app.ui.viewing = { blob, name };
    ui.modal(m.name, `${body}<div class="modal-actions"><button class="btn" data-action="modal-close">Fechar</button><button class="btn primary" data-action="material-download">Baixar</button></div>`, { wide: true });
    setTimeout(() => URL.revokeObjectURL(url), 600000);
  }
  app.actions['material-download'] = () => app.ui.viewing && ui.download(app.ui.viewing.blob, app.ui.viewing.name);

  let pdfjsPromise = null;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfjsPromise) return pdfjsPromise;
    pdfjsPromise = new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = PDFJS + 'pdf.min.js';
      sc.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
        if (!A.host.inArtifact) return resolve(window.pdfjsLib);
        const w = document.createElement('script');
        w.src = PDFJS + 'pdf.worker.min.js';
        w.onload = () => resolve(window.pdfjsLib);
        w.onerror = sc.onerror;
        document.head.appendChild(w);
      };
      sc.onerror = () => {
        pdfjsPromise = null;
        reject(new Error('Não foi possível carregar o leitor de PDF (pdf.js). Verifique a conexão e tente "Extrair texto" de novo.'));
      };
      document.head.appendChild(sc);
    });
    return pdfjsPromise;
  }
  async function pdfPages(blob) {
    const lib = await loadPdfJs();
    const doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i);
      const tc = await pg.getTextContent();
      let text = '';
      let lastY = null;
      tc.items.forEach((it) => {
        const y = it.transform ? Math.round(it.transform[5]) : null;
        if (lastY != null && y != null && Math.abs(y - lastY) > 2 && !text.endsWith('\n')) text += '\n';
        text += it.str;
        if (it.hasEOL) text += '\n';
        lastY = y;
      });
      pages.push({ page: i, text });
    }
    return pages;
  }
  async function extractText(id) {
    const m = app.state.materials.find((x) => x.id === id);
    if (!m || !m.fileKey) return;
    const blob = await A.db.getFile(m.fileKey);
    if (!blob) return ui.toast('Arquivo não encontrado.', 'bad');
    ui.toast('Extraindo texto…');
    let pages;
    try {
      pages = m.kind === 'pdf' ? await pdfPages(blob) : [{ page: 1, text: await blob.text() }];
    } catch (e) {
      console.error(e);
      app.commit((s) => (s.materials.find((x) => x.id === id).textStatus = 'error'));
      return ui.toast(e.message || 'Falha ao ler o arquivo.', 'bad');
    }
    await A.db.putFile('text:' + id, pages);
    const chars = U.sum(pages, (p) => p.text.replace(/\s/g, '').length);
    const illegible = pages.filter((p) => p.text.replace(/\s/g, '').length < 25).map((p) => p.page);
    app.commit((s) => Object.assign(s.materials.find((x) => x.id === id), { textStatus: chars > 50 ? 'ok' : 'none', pageCount: pages.length, illegiblePages: illegible }));
    ui.toast(chars > 50 ? `Texto extraído de ${pages.length - illegible.length} de ${pages.length} página(s).${illegible.length ? ` Sem texto: pág. ${illegible.slice(0, 8).join(', ')}${illegible.length > 8 ? '…' : ''}.` : ''}` : 'Este arquivo não tem texto digital (provavelmente escaneado). Seria necessário OCR, que não está disponível.', chars > 50 ? '' : 'bad');
  }
  app.actions['material-extract'] = (d) => extractText(d.id);

  app.actions['material-analyze'] = async (d) => {
    const s = app.state;
    const m = s.materials.find((x) => x.id === d.id);
    const pages = await A.db.getFile('text:' + d.id);
    if (!pages) return ui.toast('Texto não encontrado: extraia novamente.', 'bad');
    const an = A.docs.analyze(pages);
    const existing = s.topics.filter((t) => !m.subjectId || t.subjectId === m.subjectId);
    const props = A.docs.proposeTopics(an, existing).slice(0, 80);
    app.ui.analysis = { materialId: m.id, props };
    const list = (arr, f) => (arr.length ? `<ul>${arr.slice(0, 8).map((x) => `<li>${f(x)}</li>`).join('')}</ul>${arr.length > 8 ? `<small class="muted">+${arr.length - 8}</small>` : ''}` : '<p class="muted">Nenhum encontrado.</p>');
    ui.modal('Análise do material: ' + m.name, `<p class="note">Análise local e determinística (títulos, definições, exceções, artigos, exercícios). <b>Nada é criado sem sua confirmação.</b> Páginas processadas: ${an.processed.length}/${an.pageCount}${an.illegible.length ? ` · sem texto: ${an.illegible.slice(0, 12).join(', ')}` : ''}.</p>
      <form data-form="analysis" class="stack">
        <div class="form"><label>Disciplina<select name="subjectId" required>${ui.subjectOptions(m.subjectId)}</select></label><label>Vincular à avaliação (opcional)<select name="assessmentId">${ui.options(s.assessments.map((a) => [a.id, a.name]), '', '— nenhuma —')}</select></label></div>
        ${props.length ? `<div class="table-wrap"><table><tr><th></th><th>Assunto proposto</th><th>Nível</th><th>Páginas</th><th>Possível duplicata</th></tr>${props.map((p, i) => `<tr><td><input type="checkbox" name="p${i}" ${p.duplicateOf ? '' : 'checked'}></td><td><input name="n${i}" value="${esc(p.name)}"></td><td>${p.level}</td><td><input name="pg${i}" value="${esc(p.pages)}" style="max-width:90px"></td><td>${p.duplicateOf ? `<span class="chip warn">já existe: ${esc(p.duplicateName)} — será vinculado</span>` : ''}</td></tr>`).join('')}</table></div>` : '<p class="muted">Nenhum título reconhecido. Vincule o material manualmente a um assunto.</p>'}
        <details><summary>Definições (${an.definitions.length}), exceções (${an.exceptions.length}), artigos (${an.articles.length}), exercícios (${an.exercises.length}), exemplos (${an.examples.length})</summary>
          <h4>Definições</h4>${list(an.definitions, (x) => `${esc(x.text)} <small>(p. ${x.page})</small>`)}<h4>Exceções</h4>${list(an.exceptions, (x) => `${esc(x.text)} <small>(p. ${x.page})</small>`)}<h4>Artigos citados</h4>${list(an.articles, (x) => `${esc(x.ref)} <small>(p. ${x.page})</small>`)}<h4>Exercícios</h4>${list(an.exercises, (x) => `${esc(x.text)} <small>(p. ${x.page})</small>`)}</details>
        <div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button>${props.length ? '<button class="btn primary">Criar/vincular assuntos selecionados</button>' : ''}</div></form>`, { wide: true });
  };
  app.forms.analysis = (f) => {
    const an = app.ui.analysis;
    if (!an) return;
    let created = 0;
    let linked = 0;
    app.commit((s) => {
      const a = f.assessmentId && s.assessments.find((x) => x.id === f.assessmentId);
      const parents = [];
      an.props.forEach((p, i) => {
        if (!f['p' + i]) return;
        let t = p.duplicateOf && s.topics.find((x) => x.id === p.duplicateOf);
        if (!t) {
          const parent = p.level > 1 ? parents[p.level - 2] : null;
          t = A.model.newTopic(f.subjectId, f['n' + i] || p.name, { parentId: parent ? parent.id : null, order: s.topics.length });
          s.topics.push(t);
          created++;
          if (a && !parent) a.topicIds = Array.from(new Set((a.topicIds || []).concat([t.id])));
        } else linked++;
        parents[p.level - 1] = t;
        parents.length = p.level;
        t.materialRefs = (t.materialRefs || []).filter((r) => r.materialId !== an.materialId).concat([{ materialId: an.materialId, pages: f['pg' + i] || p.pages, confirmed: true }]);
      });
    }, { replan: true, reason: 'assuntos do material', silent: true });
    ui.close();
    ui.toast(`${created} assunto(s) criado(s), ${linked} vinculado(s) ao material.`);
  };

  app.actions['material-link'] = (d) => {
    const s = app.state;
    const m = s.materials.find((x) => x.id === d.id);
    const opts = s.topics.filter((t) => !m.subjectId || t.subjectId === m.subjectId).map((t) => [t.id, t.name]);
    if (!opts.length) return ui.toast('Não há assuntos para vincular nesta disciplina.');
    ui.modal('Vincular material a assunto', `<form data-form="material-link" class="form"><input type="hidden" name="materialId" value="${m.id}">
      <label class="full">Assunto<select name="topicId">${ui.options(opts)}</select></label><label>Páginas<input name="pages" placeholder="ex.: 12-25"></label>
      <div class="modal-actions full"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Vincular</button></div></form>`);
  };
  app.forms['material-link'] = (f) => {
    app.commit((s) => {
      const t = s.topics.find((x) => x.id === f.topicId);
      t.materialRefs = (t.materialRefs || []).filter((r) => r.materialId !== f.materialId).concat([{ materialId: f.materialId, pages: f.pages || null, confirmed: true }]);
      if (t.waitingMaterial) t.waitingMaterial = false;
    }, { replan: true, reason: 'material vinculado', silent: true });
    ui.close();
    ui.toast('Material vinculado: aparecerá nas tarefas desse assunto.');
  };

  app.forms['lib-search'] = async (f) => {
    const q = U.norm(f.q || '');
    const box = document.getElementById('lib-results');
    if (!box) return;
    if (q.length < 3) {
      box.innerHTML = '<p class="muted">Digite ao menos 3 letras.</p>';
      return;
    }
    const mats = app.state.materials.filter((m) => m.textStatus === 'ok');
    const hits = [];
    for (const m of mats) {
      const pages = await A.db.getFile('text:' + m.id);
      (pages || []).forEach((p) => {
        const nt = U.norm(p.text);
        const i = nt.indexOf(q);
        if (i >= 0) hits.push({ m, page: p.page, snippet: p.text.slice(Math.max(0, i - 80), i + 120).replace(/\s+/g, ' ') });
      });
    }
    box.innerHTML = `<div class="card" style="margin-bottom:12px"><h3>Resultados para "${esc(f.q)}" (${hits.length})</h3>${hits.length ? `<ul>${hits.slice(0, 40).map((h) => `<li><b>${esc(h.m.name)}</b>, p. ${h.page}: …${esc(h.snippet)}…</li>`).join('')}</ul>` : `<p class="muted">Nada encontrado nos ${mats.length} material(is) com texto extraído.</p>`}</div>`;
  };

  /* =================== edital =================== */
  app.actions['edital-paste'] = (d) => {
    const s = app.state;
    ui.modal('Colar conteúdo programático', `<form data-form="edital" class="stack"><input type="hidden" name="subjectId" value="${d.subject}">
      <label>Conteúdo (numeração "1.", "1.1", marcadores "-" ou "Tema: a, b e c" viram hierarquia)<textarea name="text" rows="12" placeholder="1. Posse&#10;1.1 Conceito e teorias&#10;1.2 Classificação&#10;2. Propriedade: aquisição, perda e função social"></textarea></label>
      <label>Vincular os assuntos principais à avaliação (opcional)<select name="assessmentId">${ui.options(s.assessments.filter((a) => a.subjectId === d.subject).map((a) => [a.id, a.name]), '', '— nenhuma —')}</select></label>
      <div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Criar estrutura</button></div></form>`, { wide: true });
  };
  app.forms.edital = (f) => {
    let n = 0;
    app.commit((s) => {
      const a = f.assessmentId && s.assessments.find((x) => x.id === f.assessmentId);
      const before = s.topics.length;
      A.shared.createTopicsFromText(s, f.subjectId, f.text, a);
      n = s.topics.length - before;
    }, { replan: true, reason: 'edital', silent: true });
    ui.close();
    ui.toast(`${n} assunto(s) criado(s). Itens com o mesmo nome não foram duplicados.`);
  };
  app.actions['edital-export'] = (d) => {
    const s = app.state;
    const sub = s.subjects.find((x) => x.id === d.subject);
    const rows = editalRows(s, sub).map((r) => ['  '.repeat(r.depth) + r.name, r.leaf ? (r.theory ? 'sim' : 'não') : '', r.leaf ? r.n || 0 : '', r.leaf && r.n ? Math.round(r.secure * 100) + '%' : '', r.leaf ? r.reviews || 0 : '', r.leaf ? (r.mastery == null ? 'não avaliado' : Math.round(r.mastery) + '%') : '', r.leaf ? A.mastery.STATE_LABEL[r.state] : '']);
    A.shared.exportTable(d.fmt, 'athena-edital-' + U.norm(sub.name).replace(/\s+/g, '-'), 'Edital verticalizado — ' + sub.name, ['Assunto', 'Teoria', 'Questões', 'Acerto seguro', 'Revisões', 'Domínio', 'Estado'], rows);
  };
})();
