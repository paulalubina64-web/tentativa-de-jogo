/* Athena · Praticar — banco de questões reais, Laboratório de aprendizagem (autorais), resolução com
 * confiança declarada, simulados por assunto, flashcards com revisão espaçada, caderno de erros, pegadinhas e chefões. */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;
  const Q = () => A.questions;

  const TABS = [['', 'Visão geral'], ['banco', 'Banco de questões reais'], ['laboratorio', 'Laboratório de aprendizagem'], ['simulados', 'Simulados'], ['flashcards', 'Flashcards'], ['erros', 'Caderno de erros'], ['pegadinhas', 'Pegadinhas'], ['chefoes', 'Chefões']];
  const CONF = [['sure', 'Tenho certeza'], ['doubt', 'Com dúvida'], ['elimination', 'Por eliminação'], ['guess', 'Chutei']];
  const LETTER = 'ABCDE';
  const TRAP = 'pegad|exce|prazo';

  const topicName = (s, id) => (s.topics.find((t) => t.id === id) || {}).name || '—';
  const leafOptions = (s, subjectId) => s.topics.filter((t) => (!subjectId || t.subjectId === subjectId) && !s.topics.some((c) => c.parentId === t.id)).map((t) => [t.id, `${(s.subjects.find((x) => x.id === t.subjectId) || {}).name || ''} · ${t.name}`]);

  /* =================== visão geral =================== */
  function overview(s) {
    const st = Q().stats(s);
    const topics = s.topics.filter((t) => s.attempts.some((a) => a.topicId === t.id));
    return `<div class="grid g4">
        <div class="kpi"><b>${st.total}</b><span>tentativas registradas</span></div>
        <div class="kpi"><b>${st.raw == null ? '—' : U.pct(st.raw * 100)}</b><span>acerto bruto</span></div>
        <div class="kpi"><b>${st.secure == null ? '—' : U.pct(st.secure * 100)}</b><span>acerto seguro (evidência de domínio)</span></div>
        <div class="kpi"><b>${st.insecure}</b><span>acertos inseguros (chute/eliminação)</span></div></div>
      <p class="note">Acerto por chute ou por eliminação conta no acerto bruto, mas <b>não</b> como domínio. Por isso os dois números aparecem separados.</p>
      <div class="card" style="margin-top:12px"><h3>Começar a praticar</h3><form data-form="practice-start" class="form three">
        <label>Disciplina<select name="subjectId">${ui.subjectOptions('', 'Todas')}</select></label>
        <label>Assunto<select name="topicId">${ui.options(leafOptions(s), '', 'Todos')}</select></label>
        <label>Origem<select name="origin">${ui.options([['', 'Todas (rotuladas)'], ['real', 'Somente reais'], ['authored', 'Somente autorais']], '')}</select></label>
        <label>Quantidade<input type="number" name="count" min="1" max="100" value="10"></label>
        <label>Seleção<select name="mode">${ui.options([['', 'Todas'], ['new', 'Só inéditas'], ['wrong', 'Só erradas/inseguras']], '')}</select></label>
        <label>Dificuldade<select name="difficulty">${ui.options([['', 'Escalada automática'], ...[1, 2, 3, 4, 5].map((d) => [d, Q().DIFF_LABEL[d]])], '')}</select></label>
        <div class="modal-actions full"><button class="btn primary">Resolver</button></div></form></div>
      <div class="card" style="margin-top:16px"><h3>Por assunto</h3>${topics.length ? `<div class="table-wrap"><table><tr><th>Assunto</th><th>Tentativas</th><th>Bruto</th><th>Seguro</th><th>Nível atual</th><th>Estagnação</th><th></th></tr>${topics.map((t) => {
        const x = Q().stats(s, { topicId: t.id });
        const sg = Q().stagnation(s, t.id);
        return `<tr><td>${esc(t.name)}</td><td>${x.total}</td><td>${U.pct(x.raw * 100)}</td><td>${U.pct(x.secure * 100)}</td><td>${Q().DIFF_LABEL[Q().currentLevel(s, t.id)]}</td><td>${sg.stagnant ? `<span class="chip bad" title="${esc(sg.reason)}">estagnado</span>` : `<small class="muted">${esc(sg.n < 12 ? 'poucos dados' : 'evoluindo')}</small>`}</td><td><button class="btn small" data-action="practice-topic" data-id="${t.id}">Praticar</button></td></tr>`;
      }).join('')}</table></div><p class="note">Estagnação (≥ 12 tentativas sem evolução do acerto seguro) muda o método e aumenta os exercícios do assunto no cronograma.</p>` : '<p class="muted">Nenhuma tentativa ainda.</p>'}</div>`;
  }

  /* =================== listas de questões =================== */
  function bankList(s, origins, parts) {
    const subj = parts[1] || '';
    const list = s.questions.filter((q) => origins.includes(q.origin) && (!subj || q.subjectId === subj));
    return `<div class="row" style="margin-bottom:12px"><select data-change="bank-filter" data-tab="${parts[0]}">${ui.options(s.subjects.map((x) => [x.id, x.name]), subj, 'Todas as disciplinas')}</select>
        <button class="btn primary" data-action="question-form" data-origin="${origins[0]}">＋ ${origins[0] === 'real' ? 'Cadastrar questão real' : 'Criar questão autoral'}</button>
        <button class="btn" data-action="question-import" data-origin="${origins[0]}">Importar CSV/TSV</button>
        ${origins.includes('ai') ? `<button class="btn" data-action="ai-questions">Gerar com IA ${A.ai && A.ai.ready() ? '' : '(não configurada)'}</button>` : ''}</div>
      ${origins[0] === 'real' ? '<p class="note">Questões reais exigem fonte (banca, instituição ou referência). A Athena nunca inventa questões reais, bancas ou anos — tudo entra por digitação ou importação, com status de verificação.</p>' : '<p class="note">Questões autorais (suas ou geradas por IA) ficam separadas das reais e sempre rotuladas. Servem para treinar, não como prova de padrão de banca.</p>'}
      ${list.length ? `<ul class="list">${list.slice(0, 300).map((q) => {
        const last = Q().lastAttempt(s, q.id);
        return `<li class="item"><div class="grow"><div class="t-title">${esc(String(q.stem).slice(0, 180))}${q.stem.length > 180 ? '…' : ''}</div>
          <div class="t-meta"><span class="chip ${q.origin === 'real' ? 'info' : 'accent'}">${esc(Q().ORIGIN_LABEL[q.origin])}</span>${q.origin === 'real' ? `<span class="chip ${q.verification === 'verificada' ? 'ok' : 'warn'}">${q.verification === 'verificada' ? 'verificada' : 'não verificada'}</span><span>${esc([q.banca, q.institution, q.year, q.exam].filter(Boolean).join(' · ') || q.source)}</span>` : ''}
          <span>${esc(topicName(s, q.topicId))}</span><span>${Q().DIFF_LABEL[q.difficulty]}</span>${q.annulled ? '<span class="chip bad">anulada</span>' : ''}${q.outdated ? '<span class="chip warn">desatualizada</span>' : ''}${last ? `<span class="chip ${last.correct ? 'ok' : 'bad'}">${last.correct ? 'acertou' : 'errou'}</span>` : ''}</div></div>
          <div class="row"><button class="btn small" data-action="practice-one" data-id="${q.id}">Resolver</button><button class="btn small ghost" data-action="question-form" data-id="${q.id}">Editar</button></div></li>`;
      }).join('')}</ul>${list.length > 300 ? `<p class="muted">Mostrando 300 de ${list.length}.</p>` : ''}` : '<p class="muted">Nenhuma questão aqui ainda.</p>'}`;
  }

  /* =================== resolução (prática, simulado, chefão) =================== */
  function runner(s) {
    const r = app.ui.run;
    if (!r) return ui.empty('✍️', 'Nenhuma resolução em andamento', '', '<a class="btn primary" href="#praticar">Escolher questões</a>');
    if (r.i >= r.ids.length) return runSummary(s, r);
    const q = s.questions.find((x) => x.id === r.ids[r.i]);
    if (!q) {
      r.i++;
      return runner(s);
    }
    const fb = r.feedback;
    const phase = r.phases && A.game.PHASES.find((p) => p.id === r.phases[r.i]);
    const opts = q.type === 'mc' ? q.options.map((o, i) => [i, `${LETTER[i]}) ${o}`]) : q.type === 'tf' ? [['true', 'Certo'], ['false', 'Errado']] : [];
    const optCls = (v) => (!fb ? '' : String(v) === String(q.answer) ? 'right' : String(v) === String(fb.chosen) ? 'wrong' : '');
    return `<div class="card"><div class="card-head"><h3>${esc(r.title)}</h3><span class="chip">${r.i + 1} / ${r.ids.length}</span></div>
      ${phase ? `<p><span class="chip accent">Fase ${phase.id}: ${esc(phase.name)}</span> <small class="muted">${esc(phase.desc)}</small></p>` : ''}
      ${ui.bar((r.i / r.ids.length) * 100)}
      <div class="t-meta" style="margin:10px 0"><span class="chip ${q.origin === 'real' ? 'info' : 'accent'}">${esc(Q().ORIGIN_LABEL[q.origin])}</span>${q.origin === 'real' ? `<span>${esc([q.banca, q.institution, q.year].filter(Boolean).join(' · ') || q.source)}</span>` : ''}<span>${esc(topicName(s, q.topicId))}</span><span>${Q().DIFF_LABEL[q.difficulty]}</span></div>
      <form data-form="answer" class="stack"><p class="q-stem">${esc(q.stem)}</p>
        ${q.type === 'open' ? `${fb ? `<div class="card soft"><b>Resposta esperada:</b><p style="white-space:pre-wrap">${esc(q.answer || q.explanation || '—')}</p></div>` : '<textarea name="text" rows="5" placeholder="Escreva sua resposta antes de conferir"></textarea>'}` : opts.map(([v, l]) => `<label class="opt ${optCls(v)}"><input type="radio" name="chosen" value="${v}" ${fb ? 'disabled' : ''} ${fb && String(fb.chosen) === String(v) ? 'checked' : ''} required> ${esc(l)}</label>`).join('')}
        ${!fb ? `<fieldset><legend>Quão segura você está?</legend><div class="radio-cards">${CONF.map(([v, l], i) => `<label><input type="radio" name="confidence" value="${v}" ${i === 0 ? 'checked' : ''}> ${l}</label>`).join('')}</div></fieldset>
          <div class="modal-actions">${q.type === 'open' ? '<button class="btn primary">Conferir resposta</button>' : '<button class="btn primary">Responder</button>'}</div>` : ''}
      </form>
      ${fb ? feedbackBlock(s, q, fb, r) : ''}</div>`;
  }
  function feedbackBlock(s, q, fb, r) {
    if (q.type === 'open' && fb.pendingSelf) {
      return `<div class="row" style="margin-top:10px"><span>Compare com a resposta esperada. Você acertou?</span><button class="btn" data-action="open-self" data-ok="1">Acertei</button><button class="btn" data-action="open-self" data-ok="0">Errei / incompleto</button></div>`;
    }
    const hide = r.hideFeedback;
    const err = fb.errorId && s.errors.find((e) => e.id === fb.errorId);
    return `${hide ? '<p class="muted">Resposta registrada. O gabarito aparece no fim.</p>' : `<div class="card ${fb.correct ? 'ok' : 'bad'}" style="margin-top:10px"><b>${fb.correct ? (fb.confidence === 'guess' || fb.confidence === 'elimination' ? 'Acertou — mas de forma insegura (não conta como domínio)' : 'Acertou com segurança') : 'Errou'}</b>
        ${q.explanation ? `<p style="white-space:pre-wrap">${esc(q.explanation)}</p>` : ''}${q.trap ? `<p><b>A pegadinha:</b> ${esc(q.trap)}</p>` : ''}
        ${err ? `<form data-form="error-cause" class="row"><input type="hidden" name="id" value="${err.id}"><span>Causa provável:</span><select name="cause">${ui.options(Object.entries(Q().CAUSES), err.cause)}</select><button class="btn small">Confirmar causa</button></form>` : ''}
        ${fb.recovered ? '<p><span class="chip ok">Erro do caderno recuperado</span></p>' : ''}</div>`}
      <div class="modal-actions">${!hide && !fb.correct ? `<button class="btn" data-action="card-from-question" data-id="${q.id}">Criar flashcard</button>` : ''}<button class="btn primary" data-action="run-next">${r.i + 1 < r.ids.length ? 'Próxima' : 'Ver resultado'}</button></div>`;
  }
  function runSummary(s, r) {
    const ans = r.answers;
    const secure = ans.filter((a) => a.correct && a.confidence !== 'guess' && a.confidence !== 'elimination').length;
    const raw = ans.filter((a) => a.correct).length;
    let extra = '';
    if (r.kind === 'boss' && r.result) {
      const ev = r.result;
      extra = `<div class="card ${ev.win ? 'ok' : 'warn'}"><h3>${ev.win ? '🐉 Chefão vencido!' : 'O chefão resistiu desta vez'}</h3><p>Pontuação: <b>${U.pct(ev.pct * 100)}</b></p><ul>${ev.criteria.map((c) => `<li>${c.ok ? '✓' : '✕'} ${esc(c.label)}</li>`).join('')}</ul>${ev.win ? '' : '<p>Os erros foram para o caderno e entram na próxima tentativa, na Fase 6 (Recuperação).</p>'}</div>`;
    }
    const wrong = ans.filter((a) => !a.correct);
    return `<div class="card"><h3>Resultado — ${esc(r.title)}</h3>
      <div class="grid g4"><div class="kpi"><b>${ans.length}</b><span>respondidas</span></div><div class="kpi"><b>${raw}</b><span>acertos (bruto)</span></div><div class="kpi"><b>${secure}</b><span>acertos seguros</span></div><div class="kpi"><b>${ans.length ? U.pct((secure / ans.length) * 100) : '—'}</b><span>aproveitamento seguro</span></div></div>
      ${extra}
      ${r.hideFeedback ? `<h4>Gabarito</h4><ol>${ans.map((a) => {
        const q = s.questions.find((x) => x.id === a.questionId);
        return q ? `<li>${a.correct ? '✓' : '✕'} ${esc(q.stem.slice(0, 120))} — <b>resposta: ${q.type === 'mc' ? LETTER[q.answer] : q.type === 'tf' ? (String(q.answer) === 'true' ? 'Certo' : 'Errado') : '(aberta)'}</b>${q.explanation ? `<br><small>${esc(q.explanation)}</small>` : ''}</li>` : '';
      }).join('')}</ol>` : ''}
      ${wrong.length ? `<p>${wrong.length} erro(s) registrados no <a href="#praticar/erros">caderno de erros</a> com causa provável.</p>` : ''}
      <div class="modal-actions"><a class="btn" href="#praticar">Voltar</a>${wrong.length ? '<button class="btn primary" data-action="run-retry-wrong">Refazer os erros</button>' : ''}</div></div>`;
  }

  function startRun(kind, title, ids, extra) {
    if (!ids.length) return ui.toast('Nenhuma questão disponível com esses filtros.', 'bad');
    app.ui.run = Object.assign({ kind, title, ids, i: 0, answers: [], feedback: null, startedAt: Date.now(), qStart: Date.now() }, extra || {});
    app.go('praticar/resolver');
  }

  /* =================== simulados =================== */
  function simuladosTab(s) {
    const list = s.simulados.slice().reverse();
    return `<div class="card"><h3>Novo simulado por assunto</h3><form data-form="simulado" class="form three">
        <label>Nome<input name="name" value="Simulado ${s.simulados.length + 1}"></label>
        <label>Avaliação (usa seus assuntos)<select name="assessmentId">${ui.options(s.assessments.map((a) => [a.id, a.name]), '', '— escolher assuntos abaixo —')}</select></label>
        <label>Origem<select name="origin">${ui.options([['real', 'Somente questões reais'], ['', 'Reais + autorais (rotuladas)'], ['authored', 'Somente autorais']], 'real')}</select></label>
        <label class="full">Assuntos (se não escolher avaliação)<select name="topics[]" multiple size="5">${ui.options(leafOptions(s))}</select></label>
        <label>Quantidade<input type="number" name="count" min="3" max="120" value="20"></label>
        <label>Tempo limite (min, opcional)<input type="number" name="timeMin" min="0" max="600"></label>
        <label class="inline"><input type="checkbox" name="progressive"> Dificuldade progressiva</label>
        <div class="modal-actions full"><button class="btn primary">Montar e iniciar</button></div></form>
        <p class="note">No modo "somente reais", se não houver questões suficientes a Athena avisa quantas faltam — não completa com questões inventadas.</p></div>
      <div class="card" style="margin-top:16px"><h3>Histórico</h3>${list.length ? `<table><tr><th>Data</th><th>Simulado</th><th>Questões</th><th>Acerto seguro</th><th>Tempo</th></tr>${list.map((x) => `<tr><td>${new Date(x.createdAt).toLocaleDateString('pt-BR')}</td><td>${esc(x.name)}</td><td>${(x.answers || []).length}/${x.questionIds.length}</td><td>${x.finishedAt ? U.pct(x.secureRate * 100) : '<span class="muted">não concluído</span>'}</td><td>${x.finishedAt ? U.fmtDur(Math.round((new Date(x.finishedAt) - new Date(x.createdAt)) / 60000)) : '—'}</td></tr>`).join('')}</table>` : '<p class="muted">Nenhum simulado.</p>'}</div>`;
  }

  /* =================== flashcards =================== */
  function flashTab(s, parts) {
    const today = app.today();
    const due = A.review.dueCards(s, today);
    const rev = app.ui.flash || {};
    const card = due[0];
    return `<div class="grid g2"><div class="card"><div class="card-head"><h3>Revisão de hoje</h3><span class="chip ${due.length ? 'warn' : 'ok'}">${due.length} pendente(s)</span></div>
        ${card ? `<div class="flashcard"><div><div class="side">${rev.show ? 'verso' : 'frente'} · ${esc(topicName(s, card.topicId))}</div><p class="q-stem">${esc(rev.show ? card.back : card.front)}</p></div></div>
          <div class="row center" style="margin-top:12px">${rev.show ? Object.entries(A.review.RATINGS).map(([k, l]) => `<button class="btn ${k === 'good' ? 'primary' : ''}" data-action="card-rate" data-id="${card.id}" data-r="${k}">${l}</button>`).join('') : '<button class="btn primary big" data-action="card-show">Mostrar resposta</button>'}</div>
          <p class="note">Tente lembrar antes de virar: é o esforço de recordar que fortalece a memória. XP só na primeira revisão do dia por cartão, com teto diário.</p>` : '<p class="muted">Nenhum cartão para hoje. 🌿</p>'}</div>
      <div class="card"><h3>Novo flashcard</h3><form data-form="card" class="stack">
        <label>Frente (pergunta)<textarea name="front" rows="2" required></textarea></label><label>Verso (resposta)<textarea name="back" rows="3" required></textarea></label>
        <label>Assunto<select name="topicId">${ui.options(leafOptions(s), '', '— nenhum —')}</select></label><button class="btn primary">Criar</button></form>
        <hr><div class="row"><span class="muted">Exportar ${s.flashcards.length} cartão(ões):</span><button class="btn small" data-action="cards-export" data-fmt="anki">Anki (TSV)</button><button class="btn small" data-action="cards-export" data-fmt="csv">CSV</button></div>
        <p class="note">No Anki: Arquivo → Importar → escolha o .txt; campos separados por tabulação; campo 3 = etiquetas.</p></div></div>
      <div class="card" style="margin-top:16px"><h3>Todos os cartões (${s.flashcards.length})</h3>${s.flashcards.length ? `<div class="table-wrap"><table><tr><th>Frente</th><th>Assunto</th><th>Próxima</th><th>Intervalo</th><th>Lapsos</th><th></th></tr>${s.flashcards.slice(0, 400).map((c) => `<tr><td>${esc(c.front.slice(0, 90))}</td><td>${esc(topicName(s, c.topicId))}</td><td>${c.due ? U.fmtDate(c.due, 'short') : 'nova'}</td><td>${c.interval} d</td><td>${c.lapses}</td><td><button class="btn small ghost" data-action="delete" data-kind="flashcard" data-id="${c.id}">Excluir</button></td></tr>`).join('')}</table></div>` : '<p class="muted">Nenhum cartão.</p>'}</div>`;
  }

  /* =================== caderno de erros =================== */
  function errorsTab(s, parts) {
    const showAll = parts[1] === 'todos';
    const list = s.errors.filter((e) => showAll || !e.resolved).sort(U.byKey((e) => e.at)).reverse();
    const byCause = U.groupBy(s.errors.filter((e) => !e.resolved), (e) => e.cause);
    return `<div class="row" style="margin-bottom:12px">${Object.entries(byCause).sort((a, b) => b[1].length - a[1].length).map(([c, l]) => `<span class="chip warn">${esc(Q().CAUSES[c] || c)}: ${l.length}</span>`).join('') || '<span class="chip ok">Nenhum erro em aberto</span>'}
        <a class="btn small" href="#praticar/erros${showAll ? '' : '/todos'}">${showAll ? 'Só em aberto' : 'Mostrar resolvidos também'}</a>${list.some((e) => !e.resolved) ? '<button class="btn small primary" data-action="errors-retry">Refazer erros em aberto</button>' : ''}</div>
      <p class="note">A causa é uma <b>classificação provável</b> feita por regras (ex.: errou com certeza → confusão conceitual; já tinha acertado antes → esquecimento). Confirme ou corrija. Um erro é resolvido quando você acerta a mesma questão com segurança.</p>
      ${list.length ? `<ul class="list">${list.map((e) => {
        const q = s.questions.find((x) => x.id === e.questionId);
        return `<li class="item ${e.resolved ? 'done' : ''}"><div class="grow"><div class="t-title">${q ? esc(q.stem.slice(0, 160)) : '<i>questão excluída</i>'}</div>
          <div class="t-meta"><span>${new Date(e.at).toLocaleDateString('pt-BR')}</span><span>${esc(topicName(s, e.topicId))}</span>${q && q.type === 'mc' ? `<span>marcou ${LETTER[e.chosen] || '?'} · correta ${LETTER[q.answer]}</span>` : ''}<span class="chip ${e.causeConfirmed ? 'accent' : 'warn'}">${esc(Q().CAUSES[e.cause] || e.cause)}${e.causeConfirmed ? '' : ' (provável)'}</span>${e.resolved ? '<span class="chip ok">resolvido</span>' : ''}</div>
          ${e.note ? `<small>${esc(e.note)}</small>` : ''}</div>
          <div class="row">${q && !e.resolved ? `<button class="btn small" data-action="practice-one" data-id="${q.id}">Refazer</button>` : ''}<button class="btn small ghost" data-action="error-edit" data-id="${e.id}">Causa/nota</button></div></li>`;
      }).join('')}</ul>` : ''}`;
  }

  /* =================== pegadinhas =================== */
  function trapsTab(s) {
    const traps = s.questions.filter((q) => q.trap || (q.tags || []).some((t) => new RegExp(TRAP, 'i').test(t)));
    const regraExc = s.errors.filter((e) => e.cause === 'regra-excecao' && !e.resolved).length;
    return `<div class="card"><h3>Treino de pegadinhas</h3><p>Questões marcadas com pegadinha, exceção ou prazo: <b>${traps.length}</b>. Erros em aberto por confusão entre regra e exceção: <b>${regraExc}</b>.</p>
        <button class="btn primary" data-action="traps-start" ${traps.length ? '' : 'disabled'}>Treinar pegadinhas</button>
        <p class="note">Para uma questão entrar aqui, preencha o campo "Pegadinha" ou use etiquetas como "exceção", "prazo", "pegadinha" ao cadastrá-la.</p></div>
      ${traps.filter((q) => q.trap).length ? `<div class="card" style="margin-top:16px"><h3>Pegadinhas registradas (para copiar no caderno)</h3><ul>${traps.filter((q) => q.trap).map((q) => `<li><b>${esc(topicName(s, q.topicId))}:</b> ${esc(q.trap)}</li>`).join('')}</ul></div>` : ''}`;
  }

  /* =================== chefões =================== */
  function bossTab(s) {
    const asm = s.assessments.filter((a) => (a.topicIds || []).length).sort(U.byKey((a) => a.date));
    if (!asm.length) return ui.empty('🐉', 'Nenhuma avaliação com assuntos', 'Cada avaliação vira um chefão de 6 fases, montado com as questões do banco ligadas aos assuntos dela.');
    return `<p class="note">Vitória = ≥ ${s.settings.bossWinPct}% dos pontos (chute vale 0, eliminação vale metade) + fundamentos ≥ 70% + nenhum erro com certeza na Fase 1 + recuperação dos erros ≥ 50%. Pontuação total sozinha não basta.</p>
      <div class="grid g2">${asm.map((a) => {
        const b = A.game.buildBoss(s, a.id, { perPhase: 3 });
        const rec = s.bosses.find((x) => x.assessmentId === a.id);
        const won = rec && rec.attempts.some((x) => x.win);
        return `<div class="card"><div class="card-head"><h3>🐉 ${esc(a.name)}</h3>${won ? '<span class="chip ok">vencido</span>' : ''}</div>
          <ol>${b.phases.map((p) => `<li>${esc(p.name)} — ${p.questionIds.length} questão(ões)${p.shortfall && p.id !== 6 ? ` <small class="muted">(faltam ${p.shortfall})</small>` : ''}</li>`).join('')}</ol>
          ${rec && rec.attempts.length ? `<p class="muted">Tentativas: ${rec.attempts.length} · melhor: ${U.pct(Math.max(...rec.attempts.map((x) => x.pct)) * 100)}</p>` : ''}
          ${b.playable ? `<button class="btn primary" data-action="boss-start" data-id="${a.id}">Enfrentar</button>` : `<p class="muted">Precisa de pelo menos 6 questões ligadas aos assuntos (há ${b.poolSize}) e de questões básicas para a Fase 1.</p>`}</div>`;
      }).join('')}</div>`;
  }

  A.views.praticar = {
    render(parts) {
      const s = app.state;
      const tab = parts[0] || '';
      let body;
      if (tab === 'resolver') body = runner(s);
      else if (tab === 'banco') body = bankList(s, ['real'], parts);
      else if (tab === 'laboratorio') body = bankList(s, ['authored', 'ai'], parts);
      else if (tab === 'simulados') body = simuladosTab(s);
      else if (tab === 'flashcards') body = flashTab(s, parts);
      else if (tab === 'erros') body = errorsTab(s, parts);
      else if (tab === 'pegadinhas') body = trapsTab(s);
      else if (tab === 'chefoes') body = bossTab(s);
      else body = overview(s);
      const due = A.review.dueCards(s, app.today()).length;
      const errs = s.errors.filter((e) => !e.resolved).length;
      return `<div class="topbar"><div><h1>Praticar</h1><div class="sub">Comprovar o aprendizado: questões, recordação, flashcards e chefões.</div></div><div class="row"><button class="btn menu-toggle" data-action="menu">☰</button></div></div>
        <nav class="tabs">${TABS.map(([k, l]) => `<a href="#praticar${k ? '/' + k : ''}" class="${tab === k ? 'active' : ''}">${l}${k === 'flashcards' && due ? ` <span class="chip warn">${due}</span>` : ''}${k === 'erros' && errs ? ` <span class="chip warn">${errs}</span>` : ''}</a>`).join('')}${tab === 'resolver' ? '<a class="active" href="#praticar/resolver">Resolvendo</a>' : ''}</nav>${body}`;
    }
  };

  /* =================== ações: seleção e resolução =================== */
  app.forms['practice-start'] = (f) => {
    const s = app.state;
    let difficulty = f.difficulty;
    if (!difficulty && f.topicId) difficulty = null; // escalada: ordena por nível a partir do atual
    const r = Q().select(s, { subjectId: f.subjectId || null, topicIds: f.topicId ? [f.topicId] : null, origin: f.origin || null, mode: f.mode || null, difficulty: difficulty || null, count: Number(f.count) || 10, seed: Date.now(), progressive: !difficulty });
    if (f.topicId && !difficulty) {
      const lv = Q().currentLevel(s, f.topicId);
      r.questions.sort(U.byKey((q) => Math.abs(Number(q.difficulty) - lv), (q) => Number(q.difficulty)));
    }
    if (r.shortfall && r.questions.length) ui.toast(`Só há ${r.available} questão(ões) com esses filtros.`);
    startRun('practice', 'Prática', r.questions.map((q) => q.id));
  };
  app.actions['practice-topic'] = (d) => app.forms['practice-start']({ topicId: d.id, count: 10 });
  app.actions['practice-one'] = (d) => startRun('practice', 'Questão avulsa', [d.id]);
  app.actions['traps-start'] = () => {
    const r = Q().select(app.state, { tagPattern: TRAP, count: 15, seed: Date.now() });
    startRun('practice', 'Treino de pegadinhas', r.questions.map((q) => q.id));
  };
  app.actions['errors-retry'] = () => {
    const ids = Array.from(new Set(app.state.errors.filter((e) => !e.resolved).map((e) => e.questionId))).filter((id) => app.state.questions.some((q) => q.id === id));
    startRun('practice', 'Recuperação de erros', Q().seededShuffle(ids, Date.now()).slice(0, 20));
  };
  app.actions['run-retry-wrong'] = () => {
    const r = app.ui.run;
    startRun('practice', 'Refazendo erros', r.answers.filter((a) => !a.correct).map((a) => a.questionId));
  };

  function record(chosen, confidence) {
    const r = app.ui.run;
    const qid = r.ids[r.i];
    const timeSec = Math.round((Date.now() - r.qStart) / 1000);
    let res;
    app.commit((s) => {
      res = A.actions.answer(s, qid, chosen, confidence, { timeSec, simuladoId: r.simId || null, timedOut: r.deadline ? Date.now() > r.deadline : false });
    }, { noRender: true });
    if (!res) return;
    const a = { questionId: qid, chosen, confidence, correct: res.attempt.correct, phaseId: r.phases ? r.phases[r.i] : null };
    r.answers.push(a);
    r.feedback = { chosen, confidence, correct: res.attempt.correct, errorId: res.error && res.error.id, recovered: (res.recovered || []).length > 0 };
    app.render();
  }
  app.forms.answer = (f) => {
    const r = app.ui.run;
    const q = app.state.questions.find((x) => x.id === r.ids[r.i]);
    if (q.type === 'open') {
      r.feedback = { pendingSelf: true, confidence: f.confidence, text: f.text };
      return app.render();
    }
    if (f.chosen == null) return ui.toast('Escolha uma alternativa.', 'bad');
    record(q.type === 'mc' ? Number(f.chosen) : f.chosen, f.confidence);
  };
  app.actions['open-self'] = (d) => {
    const r = app.ui.run;
    record(d.ok === '1', r.feedback.confidence);
  };
  app.actions['run-next'] = () => {
    const r = app.ui.run;
    r.i++;
    r.feedback = null;
    r.qStart = Date.now();
    if (r.i >= r.ids.length) finishRun(r);
    app.render();
  };
  function finishRun(r) {
    if (r.kind === 'simulado') {
      app.commit((s) => {
        const sim = s.simulados.find((x) => x.id === r.simId);
        if (!sim) return;
        sim.answers = r.answers;
        sim.finishedAt = new Date().toISOString();
        const secure = r.answers.filter((a) => a.correct && a.confidence !== 'guess' && a.confidence !== 'elimination').length;
        sim.secureRate = r.answers.length ? secure / r.answers.length : 0;
        // Desafio: simulado com ≥ 10 questões e ≥ 70% de acerto seguro.
        if (r.answers.length >= 10 && sim.secureRate >= 0.7) A.game.grant(s, `challenge:sim:${sim.id}`, s.settings.xp.challenge, 'Desafio: simulado com ≥ 70% de acerto seguro', sim.id);
      }, { noRender: true });
    } else if (r.kind === 'boss') {
      app.commit((s) => (r.result = A.actions.finishBoss(s, r.assessmentId, r.answers)), { noRender: true });
    }
  }
  app.forms['error-cause'] = (f) => {
    app.commit((s) => Object.assign(s.errors.find((e) => e.id === f.id), { cause: f.cause, causeConfirmed: true }));
    ui.toast('Causa confirmada.');
  };
  app.actions['error-edit'] = (d) => {
    const e = app.state.errors.find((x) => x.id === d.id);
    ui.modal('Erro: causa e anotação', `<form data-form="error-edit" class="stack"><input type="hidden" name="id" value="${e.id}"><label>Causa<select name="cause">${ui.options(Object.entries(Q().CAUSES), e.cause)}</select></label><label>O que aprendi com este erro<textarea name="note" rows="3">${esc(e.note || '')}</textarea></label><div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  };
  app.forms['error-edit'] = (f) => {
    app.commit((s) => Object.assign(s.errors.find((e) => e.id === f.id), { cause: f.cause, causeConfirmed: true, note: f.note }));
    ui.close();
  };

  /* simulado */
  app.forms.simulado = (f) => {
    const s = app.state;
    const a = f.assessmentId && s.assessments.find((x) => x.id === f.assessmentId);
    const topicIds = a ? A.model.leafTopics(s, a.topicIds || []).map((t) => t.id) : f.topics || [];
    if (!topicIds.length) return ui.toast('Escolha uma avaliação ou assuntos.', 'bad');
    const r = Q().select(s, { topicIds, origin: f.origin || null, count: Number(f.count) || 20, seed: Date.now(), progressive: !!f.progressive });
    if (!r.questions.length) return ui.toast(`Nenhuma questão ${f.origin === 'real' ? 'real ' : ''}cadastrada para esses assuntos.`, 'bad');
    if (r.shortfall) ui.toast(`Pedido: ${r.requested}. Disponíveis: ${r.available}. O simulado terá ${r.questions.length} questão(ões) — nada foi inventado para completar.`);
    const sim = { id: U.uid('sim'), name: f.name || 'Simulado', createdAt: new Date().toISOString(), filter: { topicIds, origin: f.origin || null }, questionIds: r.questions.map((q) => q.id), timeMin: Number(f.timeMin) || null, answers: [], finishedAt: null };
    app.commit((st) => st.simulados.push(sim), { noRender: true });
    startRun('simulado', sim.name, sim.questionIds, { simId: sim.id, hideFeedback: true, deadline: sim.timeMin ? Date.now() + sim.timeMin * 60000 : null });
  };

  /* chefão */
  app.actions['boss-start'] = (d) => {
    const s = app.state;
    const a = s.assessments.find((x) => x.id === d.id);
    const b = A.game.buildBoss(s, d.id, { perPhase: 3, seed: String(Date.now()) });
    const ids = [];
    const phases = [];
    b.phases.forEach((p) => p.questionIds.forEach((q) => {
      ids.push(q);
      phases.push(p.id);
    }));
    startRun('boss', 'Chefão: ' + a.name, ids, { phases, assessmentId: d.id });
  };

  /* =================== cadastro de questões =================== */
  app.changes['bank-filter'] = (el) => app.go(`praticar/${el.dataset.tab}${el.value ? '/' + el.value : ''}`);
  app.actions['question-form'] = (d) => {
    const s = app.state;
    const q = d.id ? s.questions.find((x) => x.id === d.id) : Q().newQuestion({ origin: d.origin || 'authored' });
    const real = q.origin === 'real';
    ui.modal(d.id ? 'Editar questão' : real ? 'Cadastrar questão real' : 'Criar questão autoral', `<form data-form="question" class="form"><input type="hidden" name="id" value="${esc(d.id || '')}"><input type="hidden" name="origin" value="${esc(q.origin)}">
      <label>Tipo<select name="type">${ui.options([['mc', 'Múltipla escolha'], ['tf', 'Certo/errado'], ['open', 'Discursiva']], q.type)}</select></label>
      <label>Assunto<select name="topicId">${ui.options(leafOptions(s), q.topicId, '— escolha —')}</select></label>
      <label class="full">Enunciado<textarea name="stem" rows="4" required>${esc(q.stem)}</textarea></label>
      ${[0, 1, 2, 3, 4].map((i) => `<label>Alternativa ${LETTER[i]}<input name="o${i}" value="${esc(q.options[i] || '')}"></label>`).join('')}
      <label>Gabarito<input name="answer" value="${esc(q.type === 'mc' && q.answer != null ? LETTER[q.answer] : q.type === 'tf' ? (q.answer === true || q.answer === 'true' ? 'C' : q.answer === false || q.answer === 'false' ? 'E' : '') : q.answer || '')}" placeholder="A–E · C/E · texto esperado"></label>
      <label>Dificuldade<select name="difficulty">${ui.options([1, 2, 3, 4, 5].map((x) => [x, Q().DIFF_LABEL[x]]), q.difficulty)}</select></label>
      <label>Etiquetas (vírgula)<input name="tags" value="${esc((q.tags || []).join(', '))}" placeholder="ex.: exceção, prazo, caso"></label>
      <label class="full">Comentário / explicação<textarea name="explanation" rows="2">${esc(q.explanation)}</textarea></label>
      <label class="full">Pegadinha (o que costuma confundir)<input name="trap" value="${esc(q.trap)}"></label>
      ${real ? `<label>Banca<input name="banca" value="${esc(q.banca)}"></label><label>Ano<input name="year" value="${esc(q.year)}"></label><label>Prova<input name="exam" value="${esc(q.exam)}"></label><label>Instituição<input name="institution" value="${esc(q.institution)}"></label><label class="full">Fonte / referência<input name="source" value="${esc(q.source)}"></label><label class="full">Link<input name="link" value="${esc(q.link)}"></label>
        <label>Verificação<select name="verification">${ui.options([['nao-verificada', 'Não verificada'], ['verificada', 'Verificada por mim na fonte']], q.verification)}</select></label>
        <label class="inline"><input type="checkbox" name="annulled" ${q.annulled ? 'checked' : ''}> Anulada</label><label class="inline"><input type="checkbox" name="outdated" ${q.outdated ? 'checked' : ''}> Desatualizada</label>` : ''}
      <div class="modal-actions full">${d.id ? `<button type="button" class="btn danger" data-action="delete" data-kind="question" data-id="${q.id}">Excluir</button>` : ''}<span class="spacer"></span><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Salvar</button></div></form>`, { wide: true });
  };
  app.forms.question = (f) => {
    const s = app.state;
    const options = [0, 1, 2, 3, 4].map((i) => f['o' + i]).filter((x) => x);
    const g = String(f.answer || '').trim();
    let answer = g;
    if (f.type === 'mc') answer = LETTER.indexOf(g.toUpperCase().charAt(0));
    else if (f.type === 'tf') answer = /^(c|certo|v|verdadeiro)$/i.test(g) ? true : /^(e|errado|f|falso)$/i.test(g) ? false : null;
    const topic = s.topics.find((t) => t.id === f.topicId);
    const fields = {
      origin: f.origin, type: f.type, topicId: f.topicId || null, subjectId: topic ? topic.subjectId : null, stem: f.stem, options: f.type === 'mc' ? options : [], answer: answer === -1 ? null : answer,
      difficulty: Number(f.difficulty), tags: String(f.tags || '').split(',').map((x) => x.trim()).filter(Boolean), explanation: f.explanation, trap: f.trap,
      banca: f.banca || '', year: f.year || '', exam: f.exam || '', institution: f.institution || '', source: f.source || '', link: f.link || '', verification: f.verification || 'n/a', annulled: !!f.annulled, outdated: !!f.outdated
    };
    const existing = f.id && s.questions.find((x) => x.id === f.id);
    const q = existing ? Object.assign({}, existing, fields) : Q().newQuestion(fields);
    const errs = Q().validateQuestion(q);
    if (Q().findDuplicate(s, q)) errs.push('Já existe uma questão com o mesmo enunciado.');
    if (errs.length) return ui.toast(errs.join(' '), 'bad');
    app.commit((st) => {
      if (existing) Object.assign(st.questions.find((x) => x.id === f.id), q);
      else st.questions.push(q);
    });
    ui.close();
    ui.toast('Questão salva.');
  };
  app.actions['question-import'] = (d) => {
    ui.modal('Importar questões (CSV/TSV)', `<form data-form="question-import" class="stack"><input type="hidden" name="origin" value="${esc(d.origin)}">
      <p class="note">Cabeçalhos aceitos: tipo, origem, enunciado, a, b, c, d, e, gabarito, comentario, dificuldade, banca, ano, prova, instituicao, fonte, link, assunto, tags, pegadinha, verificada. Linhas inválidas ou duplicadas são rejeitadas com o motivo. Questões reais sem fonte são rejeitadas.</p>
      <label>Arquivo<input type="file" name="file" accept=".csv,.tsv,.txt" required></label>
      <label>Disciplina padrão (para casar o "assunto")<select name="subjectId">${ui.subjectOptions('', '— qualquer —')}</select></label>
      <div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Importar</button></div></form>`);
  };
  app.forms['question-import'] = async (f, form) => {
    const file = form.querySelector('input[type=file]').files[0];
    if (!file) return;
    const text = await file.text();
    const r = Q().importRows(app.state, text.replace(/^﻿/, ''), { origin: f.origin, subjectId: f.subjectId || null });
    if (r.added.length) app.commit((s) => r.added.forEach((q) => s.questions.push(q)));
    ui.modal('Resultado da importação', `<p><b>${r.added.length}</b> questão(ões) importada(s). <b>${r.rejected.length}</b> rejeitada(s).</p>${r.rejected.length ? `<ul>${r.rejected.slice(0, 30).map((x) => `<li>Linha ${x.line}: ${x.errors.map(esc).join(' ')}</li>`).join('')}</ul>` : ''}<div class="modal-actions"><button class="btn primary" data-action="modal-close">OK</button></div>`);
  };

  /* =================== flashcards =================== */
  app.actions['card-show'] = () => {
    app.ui.flash = { show: true };
    app.render();
  };
  app.actions['card-rate'] = (d) => {
    app.ui.flash = { show: false };
    app.commit((s) => A.actions.rateCard(s, d.id, d.r));
  };
  app.forms.card = (f) => {
    const s = app.state;
    const t = s.topics.find((x) => x.id === f.topicId);
    app.commit((st) => st.flashcards.push(A.review.newCard(f.front, f.back, { topicId: f.topicId || null, subjectId: t ? t.subjectId : null })));
    ui.toast('Flashcard criado.');
  };
  app.actions['card-from-question'] = (d) => {
    const s = app.state;
    const q = s.questions.find((x) => x.id === d.id);
    const back = (q.type === 'mc' ? `${LETTER[q.answer]}) ${q.options[q.answer]}` : q.type === 'tf' ? (String(q.answer) === 'true' ? 'Certo' : 'Errado') : q.answer || '') + (q.explanation ? '\n' + q.explanation : '');
    app.commit((st) => st.flashcards.push(A.review.newCard(q.stem, back, { topicId: q.topicId, subjectId: q.subjectId, origin: 'erro' })), { noRender: true });
    ui.toast('Flashcard criado a partir da questão.');
  };
  app.actions['cards-export'] = (d) => {
    const s = app.state;
    if (!s.flashcards.length) return ui.toast('Nenhum cartão para exportar.');
    if (d.fmt === 'anki') ui.download(A.review.toAnkiTSV(s.flashcards, s), `athena-flashcards-anki-${app.today()}.txt`, 'text/plain;charset=utf-8');
    else ui.download(A.exporters.csv([['Frente', 'Verso', 'Assunto', 'Próxima revisão', 'Intervalo (dias)', 'Lapsos']].concat(s.flashcards.map((c) => [c.front, c.back, topicName(s, c.topicId), c.due || '', c.interval, c.lapses]))), `athena-flashcards-${app.today()}.csv`, ui.MIME.csv);
  };

  /* geração por IA (somente se configurada) */
  app.actions['ai-questions'] = () => {
    if (!(A.ai && A.ai.ready())) return ui.toast('IA não configurada. Veja Configurações → Inteligência artificial. Sem IA, crie questões autorais manualmente.');
    A.ai.questionDialog();
  };
})();
