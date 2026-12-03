/* Athena · Planejamento — cronograma único, viabilidade, versões, rotina/disponibilidade, compromissos e Central de pendências. */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;
  const W = U.WEEKDAYS_SHORT;

  const TABS = [['', 'Cronograma'], ['pendencias', 'Central de pendências'], ['rotina', 'Rotina e disponibilidade'], ['compromissos', 'Compromissos'], ['versoes', 'Versões']];

  /* ---------- exportação genérica (CSV, XLSX, PDF, DOCX) — reutilizada por outras telas ---------- */
  A.shared.exportTable = function (fmt, base, title, header, rows, intro) {
    const all = [header].concat(rows);
    const stamp = U.dateStr(new Date());
    const name = `${base}-${stamp}.${fmt}`;
    const blocks = [{ type: 'h1', text: title }].concat((intro || []).map((t) => ({ type: 'p', text: t })), [{ type: 'table', rows: all }]);
    if (fmt === 'csv') ui.download(A.exporters.csv(all), name, ui.MIME.csv);
    else if (fmt === 'xlsx') ui.download(A.exporters.xlsx([{ name: title.slice(0, 31), rows: all }]), name, ui.MIME.xlsx);
    else if (fmt === 'pdf') ui.download(A.exporters.pdf(blocks, title), name, ui.MIME.pdf);
    else if (fmt === 'docx') ui.download(A.exporters.docx(blocks, title), name, ui.MIME.docx);
    ui.toast(`Arquivo ${name} gerado.`);
  };

  const scheduleRows = (s) => s.tasks.filter((t) => t.status === 'planned').sort(U.byKey((t) => t.date, (t) => t.start)).map((t) => {
    const sub = s.subjects.find((x) => x.id === t.subjectId);
    const a = s.assessments.find((x) => x.id === t.assessmentId);
    return [U.fmtDate(t.date, 'short'), t.start, t.end, t.durationMin, sub ? sub.name : '', a ? a.name : '', t.title, t.stageLabel, t.methodLabel || '', t.objective || '', t.criterion || '', t.exerciseCount || '', t.locked ? 'sim' : ''];
  });
  const SCHED_HEAD = ['Data', 'Início', 'Fim', 'Min', 'Disciplina', 'Avaliação', 'Assunto', 'Etapa', 'Método', 'Objetivo', 'Critério de conclusão', 'Exercícios', 'Bloqueada'];

  function feasibilityCard(s) {
    const f = s.schedule.feasibility;
    if (!f) return `<div class="card"><h3>Viabilidade</h3><p class="muted">Ainda não há cronograma. Cadastre avaliações com assuntos e clique em <b>Reorganizar meus estudos</b>.</p></div>`;
    const c = f.counts || {};
    return `<div class="card"><div class="card-head"><h3>Análise de viabilidade</h3>${ui.feas(f.classification)}</div>
      <div class="grid g4">
        <div class="kpi"><b>${U.fmtDur(f.netAvailableMin)}</b><span>tempo líquido disponível até a última prova</span></div>
        <div class="kpi"><b>${U.fmtDur(f.plannedMin)}</b><span>tempo planejado</span></div>
        <div class="kpi"><b>${U.fmtDur(f.needCompleteMin)}</b><span>necessário p/ preparação completa</span></div>
        <div class="kpi"><b>${U.fmtDur(f.needExcellenceMin)}</b><span>necessário p/ excelência</span></div>
      </div>
      <div class="row" style="margin-top:10px"><span class="chip ok">Excelência: ${c.excelencia || 0}</span><span class="chip">Completa: ${c.completa || 0}</span><span class="chip warn">Só essencial: ${c.essencial || 0}</span><span class="chip bad">Sem cobertura: ${c.pendente || 0}</span><span class="chip">Revisões: ${f.reviews}</span><span class="chip">Exercícios previstos: ${f.exercises}</span></div>
      ${(f.risks || []).length ? `<ul>${f.risks.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : '<p class="muted">Nenhum risco de planejamento detectado.</p>'}
      ${f.classification === 'critico' || f.classification === 'parcial' ? `<div class="card warn"><b>O tempo disponível não comporta tudo.</b> A Athena não esconde isso: priorizou a cobertura essencial dos assuntos mais importantes. Opções reais: aumentar o limite diário em <a href="#planejamento/rotina">Rotina</a>, liberar janelas, reduzir compromissos flexíveis ou ativar o modo emergência.</div>` : ''}
      <small class="muted">Gerado em ${s.schedule.generatedAt ? new Date(s.schedule.generatedAt).toLocaleString('pt-BR') : '—'} · motivo: ${esc(s.schedule.lastReason || '—')}</small></div>`;
  }

  function scheduleTab(s) {
    const today = app.today();
    const planned = s.tasks.filter((t) => t.status === 'planned').sort(U.byKey((t) => t.date, (t) => t.start));
    const byDate = U.groupBy(planned, (t) => t.date);
    const dates = Object.keys(byDate).sort();
    const upcoming = s.assessments.filter((a) => A.model.isUpcoming(a, new Date())).sort(U.byKey((a) => a.date));
    const manual = s.schedule.manualEmergency || [];
    const prioRows = Object.entries(s.schedule.priority || {}).sort((a, b) => b[1] - a[1]).slice(0, 12);
    return `<div class="grid g2">${feasibilityCard(s)}
      <div class="card"><h3>Comandos</h3>
        <div class="stack">
          <button class="btn primary big" data-action="replan">🧭 REORGANIZAR MEUS ESTUDOS</button>
          <button class="btn" data-action="adapt-day">Preciso adaptar meu dia</button>
          ${(s.schedule.versions || []).length ? `<button class="btn" data-action="version-undo">↶ Desfazer última reorganização</button>` : ''}
          ${upcoming.length ? `<details><summary>Modo emergência</summary><p class="note">Use quando a prova estiver muito próxima e grande parte do conteúdo não foi estudada: prioriza cobertura essencial ampla, recordação e véspera curta. É ativado automaticamente com ≤ 1 dia e menos de 50% estudado.</p>${upcoming.map((a) => `<label class="inline"><input type="checkbox" data-change="emergency" value="${a.id}" ${manual.includes(a.id) ? 'checked' : ''}> ${esc(a.name)} (${U.fmtDate(a.date, 'short')})</label>`).join('<br>')}</details>` : ''}
          <div class="row"><span class="muted">Exportar cronograma:</span>${['pdf', 'xlsx', 'csv', 'docx'].map((f) => `<button class="btn small" data-action="export-schedule" data-fmt="${f}">${f.toUpperCase()}</button>`).join('')}</div>
        </div></div></div>
      ${(s.schedule.violations || []).length ? `<div class="card bad" style="margin-top:16px"><b>Violações de restrição detectadas pelo verificador:</b><ul>${s.schedule.violations.slice(0, 10).map((v) => `<li>${esc(v.type)} ${esc(v.date || '')} ${esc(v.event || '')}</li>`).join('')}</ul></div>` : ''}
      <div class="card" style="margin-top:16px"><div class="card-head"><h3>Cronograma ativo</h3><span class="muted">${planned.length} tarefa(s) · ${U.fmtDur(U.sum(planned, (t) => t.durationMin))}</span></div>
        ${dates.length ? dates.map((d) => {
          const info = A.availability.dayInfo(s, d);
          const list = byDate[d];
          const exams = s.assessments.filter((a) => a.date === d);
          return `<h4 class="day-head">${d === today ? 'Hoje · ' : ''}${U.fmtDate(d, 'long')} <small class="muted">${U.fmtDur(U.sum(list, (t) => t.durationMin))} de ${U.fmtDur(info.limitMin)} (limite)${info.energyKey !== 'normal' ? ' · energia ' + esc(info.energy.label) : ''}</small>${exams.map((a) => ` <span class="chip bad">🎯 ${esc(a.name)} ${esc(a.time || '')}</span>`).join('')}</h4><ul class="list">${list.map((t) => A.shared.taskItem(t)).join('')}</ul>`;
        }).join('') : ui.empty('🧭', 'Nenhuma tarefa planejada', 'O cronograma nasce das avaliações cadastradas com seus assuntos, da sua disponibilidade real e do seu domínio atual.', '<button class="btn primary" data-action="replan">Gerar cronograma</button>')}</div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h3>Por que esta ordem? (prioridade)</h3>${prioRows.length ? `<table><tr><th>Assunto</th><th>Pontuação</th><th>Profundidade</th></tr>${prioRows.map(([id, sc]) => {
          const t = s.topics.find((x) => x.id === id);
          const dep = (s.schedule.depth || {})[id];
          return t ? `<tr><td><a href="#" data-action="prio-why" data-id="${id}">${esc(t.name)}</a></td><td>${Math.round(sc)}</td><td>${dep ? ['—', 'Essencial', 'Completa', 'Excelência'][dep] : '<span class="chip bad">pendente</span>'}</td></tr>` : '';
        }).join('')}</table><small class="muted">Clique num assunto para ver os fatores. Pesos editáveis em Configurações → Parâmetros.</small>` : '<p class="muted">—</p>'}</div>
        <div class="card"><h3>Registro do planejador</h3>${(s.schedule.log || []).length ? `<ul>${s.schedule.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '<p class="muted">Sem observações.</p>'}</div>
      </div>`;
  }

  function pendingTab(s) {
    const today = app.today();
    const pend = s.schedule.pending || [];
    const missed = s.tasks.filter((t) => t.status === 'missed' && U.diffDays(t.date, today) <= 21).sort(U.byKey((t) => t.date));
    const plannedKeys = new Set(s.tasks.filter((t) => t.status === 'planned').map((t) => t.key));
    const extras = s.extraUnits || [];
    const waiting = s.topics.filter((t) => t.waitingMaterial);
    const topicName = (id) => (s.topics.find((t) => t.id === id) || {}).name || '—';
    const asmName = (id) => (s.assessments.find((a) => a.id === id) || {}).name || '—';
    const total = pend.length + missed.length + extras.length + waiting.length;
    return `<p class="note">Tudo o que ficou para trás aparece aqui — nada some. Cada item mostra se já foi reinserido no cronograma.</p>
      ${total ? '' : ui.empty('🌿', 'Nenhuma pendência', 'Tudo o que foi planejado está em dia.')}
      ${pend.length ? `<div class="card"><h3>Não couberam no planejamento atual (${pend.length})</h3><div class="table-wrap"><table><tr><th>Assunto</th><th>Avaliação</th><th>Situação</th><th>Tempo faltante</th></tr>${pend.map((p) => `<tr><td>${p.topicId ? esc(topicName(p.topicId)) : '<i>Revisão geral</i>'}</td><td>${esc(asmName(p.assessmentId))}</td><td><span class="chip ${p.type === 'sem-cobertura' ? 'bad' : 'warn'}">${esc(p.label)}</span></td><td>${U.fmtDur(p.missingMin || 0)}</td></tr>`).join('')}</table></div>
        <p class="muted">Para encaixá-los: aumente o limite diário, libere janelas em <a href="#planejamento/rotina">Rotina</a> ou ative o modo emergência.</p></div>` : ''}
      ${missed.length ? `<div class="card" style="margin-top:16px"><h3>Não realizadas (${missed.length})</h3><ul class="list">${missed.map((t) => `<li class="item"><div class="t-time">${U.fmtDate(t.date, 'short')}<br>${esc(t.start)}</div><div class="grow"><b>${esc(t.title)}</b><div class="t-meta">${ui.chipSubject(t.subjectId)}<span class="chip">${esc(t.stageLabel)}</span>${plannedKeys.has(t.key) ? '<span class="chip ok">reinserida no cronograma</span>' : '<span class="chip warn">não reinserida (ver acima)</span>'}</div></div><button class="btn small ghost" data-action="pending-dismiss" data-key="${esc(t.key)}" title="Dispensar definitivamente">Dispensar</button></li>`).join('')}</ul></div>` : ''}
      ${extras.length ? `<div class="card" style="margin-top:16px"><h3>Tarefas residuais e intervenções (${extras.length})</h3><ul class="list">${extras.map((u) => `<li class="item"><div class="grow"><b>${esc(u.title || topicName(u.topicId))}</b><div class="t-meta">${ui.chipSubject(u.subjectId)}<span class="chip">${esc((A.learning.STAGES[u.stage] || {}).label || u.stage)}</span><span>${U.fmtDur(u.minutes || 0)}</span>${u.reason ? `<span class="chip warn">${esc(u.reason)}</span>` : ''}${plannedKeys.has(u.key) ? '<span class="chip ok">agendada</span>' : '<span class="chip warn">sem horário ainda</span>'}</div></div><button class="btn small ghost" data-action="extra-remove" data-key="${esc(u.key)}">Remover</button></li>`).join('')}</ul></div>` : ''}
      ${waiting.length ? `<div class="card" style="margin-top:16px"><h3>Aguardando material (${waiting.length})</h3><ul class="list">${waiting.map((t) => `<li class="item"><div class="grow"><b>${esc(t.name)}</b><div class="t-meta">${ui.chipSubject(t.subjectId)}</div></div><button class="btn small" data-action="material-arrived" data-id="${t.id}">Material chegou</button></li>`).join('')}</ul></div>` : ''}`;
  }

  const rangesTxt = (r) => (r || []).map((x) => `${x.start}-${x.end}`).join(', ');
  function parseRanges(txt) {
    return String(txt || '').split(/[,;\n]/).map((p) => p.trim()).filter(Boolean).map((p) => {
      const m = p.match(/^(\d{1,2}:\d{2})\s*[-–a]\s*(\d{1,2}:\d{2})$/);
      if (!m) throw new Error(`Faixa inválida: "${p}". Use o formato 08:00-12:00.`);
      const st = U.fromMin(U.toMin(m[1]));
      const en = U.fromMin(U.toMin(m[2]));
      if (U.toMin(en) <= U.toMin(st)) throw new Error(`Faixa invertida: "${p}".`);
      return { start: st, end: en };
    });
  }

  function routineTab(s) {
    const p = s.profile;
    const today = app.today();
    const days = Array.from({ length: 7 }, (_, i) => U.addDays(today, i));
    const ovs = Object.keys(s.dayOverrides).filter((d) => d >= today).sort();
    return `<form data-form="routine" class="card"><h3>Rotina</h3><div class="form three">
        <label>Acordo às<input type="time" name="wake" value="${esc(p.wake)}"></label>
        <label>Durmo às<input type="time" name="sleep" value="${esc(p.sleep)}"></label>
        <label>Limite diário de estudo (min)<input type="number" min="0" max="900" name="dailyLimitMin" value="${p.dailyLimitMin}"></label>
        <label>Meta diária de tempo líquido (min)<input type="number" min="0" max="900" name="dailyGoalMin" value="${p.dailyGoalMin}"></label>
        <label>Bloco de foco (min)<input type="number" min="10" max="120" name="focusMin" value="${p.focusMin}"></label>
        <label>Pausa curta (min)<input type="number" min="0" max="30" name="breakMin" value="${p.breakMin}"></label>
        <label>Pausa longa (min)<input type="number" min="0" max="60" name="longBreakMin" value="${p.longBreakMin}"></label>
        <label>Pausa longa a cada (blocos)<input type="number" min="2" max="8" name="longBreakEvery" value="${p.longBreakEvery}"></label>
      </div>
      <label class="full">Horários de maior rendimento (ex.: 08:00-11:00, 19:00-21:00)<input name="productiveHours" value="${esc(rangesTxt(p.productiveHours))}"></label>
      <label class="full">Horários de menor energia<input name="lowEnergyHours" value="${esc(rangesTxt(p.lowEnergyHours))}"></label>
      <h4>Por dia da semana</h4><p class="note">Janela de estudo vazia = de acordar a dormir, menos compromissos. Limite vazio = limite diário geral.</p>
      <div class="table-wrap"><table><tr><th>Dia</th><th>Janelas de estudo</th><th>Limite (min)</th></tr>${W.map((w, i) => `<tr><td>${w}</td><td><input name="win${i}" value="${esc(rangesTxt((p.studyWindows || {})[i]))}" placeholder="ex.: 14:00-18:00, 20:00-22:00"></td><td><input type="number" min="0" max="900" name="lim${i}" value="${(p.limitByWeekday || {})[i] != null ? p.limitByWeekday[i] : ''}" style="max-width:110px"></td></tr>`).join('')}</table></div>
      <div class="modal-actions"><button class="btn primary">Salvar e replanejar</button></div></form>
      <div class="card" style="margin-top:16px"><h3>Disponibilidade real dos próximos 7 dias</h3>
        <p class="note">Tempo líquido = janelas livres − compromissos − deslocamentos − pausas. Ex.: uma janela de 180 min com blocos de ${p.focusMin}/${p.breakMin} rende <b>${A.availability.netOfWindow(180, p.focusMin, p.breakMin)} min</b> líquidos.</p>
        <div class="table-wrap"><table><tr><th>Dia</th><th>Janela bruta</th><th>Compromissos</th><th>Livre</th><th>Líquido</th><th>Limite</th><th>Capacidade</th><th></th></tr>${days.map((d) => {
          const i = A.availability.dayInfo(s, d);
          return `<tr><td>${U.fmtDate(d, 'short')}</td><td>${U.fmtDur(i.grossMin)}</td><td>${i.events.length ? i.events.map((e) => esc(e.label)).join(', ') : '—'}</td><td>${U.fmtDur(i.freeMin)}</td><td>${U.fmtDur(i.netFreeMin)}</td><td>${U.fmtDur(i.limitMin)}${i.energyKey !== 'normal' ? ` <span class="chip warn">${esc(i.energy.label)}</span>` : ''}</td><td><b>${U.fmtDur(i.capacityMin)}</b></td><td><button class="btn small ghost" data-action="day-off" data-date="${d}">${i.energyKey === 'indisponivel' ? 'Disponível' : 'Indisponível'}</button></td></tr>`;
        }).join('')}</table></div></div>
      ${ovs.length ? `<div class="card" style="margin-top:16px"><h3>Ajustes pontuais de dias</h3><ul class="list">${ovs.map((d) => {
        const o = s.dayOverrides[d];
        return `<li class="item"><div class="grow"><b>${U.fmtDate(d, 'long')}</b><div class="t-meta">${o.energy ? `<span>energia: ${esc((A.availability.ENERGY[o.energy] || {}).label || o.energy)}</span>` : ''}${o.limitMin != null ? `<span>limite ${o.limitMin} min</span>` : ''}${o.cutoff ? `<span>encerrar às ${esc(o.cutoff)}</span>` : ''}${(o.blocks || []).map((b) => `<span>${esc(b.label || 'bloqueio')} ${esc(b.start)}–${esc(b.end)}</span>`).join('')}</div></div><button class="btn small ghost" data-action="override-clear" data-date="${d}">Desfazer ajuste</button></li>`;
      }).join('')}</ul></div>` : ''}`;
  }

  function commitmentsTab(s) {
    const list = s.commitments.slice().sort(U.byKey((c) => (c.recurrence ? '0' : '1' + c.date), (c) => c.start));
    const KL = Object.fromEntries(A.shared.KINDS.map(([k, l]) => [k, l.split(' (')[0]]));
    const classes = s.subjects.filter((x) => (x.classes || []).length);
    return `<div class="row" style="margin-bottom:10px">${A.shared.KINDS.map(([k, l]) => `<button class="btn small" data-action="commitment-form" data-kind="${k}">＋ ${esc(l.split(' (')[0])}</button>`).join('')}</div>
      ${list.length ? `<ul class="list">${list.map((c) => `<li class="item"><div class="t-time">${esc(c.start)}–${esc(c.end)}</div><div class="grow"><b>${esc(c.title)}</b><div class="t-meta"><span class="chip">${esc(KL[c.kind] || c.kind)}</span><span>${c.recurrence ? 'toda ' + c.recurrence.weekdays.map((w) => W[w]).join(', ') : U.fmtDate(c.date)}</span>${c.travelBefore || c.travelAfter ? `<span>deslocamento ${c.travelBefore || 0}+${c.travelAfter || 0} min</span>` : ''}</div></div><button class="btn small ghost" data-action="commitment-form" data-id="${c.id}">Editar</button></li>`).join('')}</ul>` : '<p class="muted">Nenhum compromisso cadastrado. Inclua estágio, trabalho, refeições, deslocamentos e descanso: o planejador nunca agenda estudo por cima deles.</p>'}
      ${classes.length ? `<div class="card" style="margin-top:16px"><h3>Aulas (cadastradas nas disciplinas)</h3><ul>${classes.map((x) => `<li>${esc(x.name)}: ${x.classes.map((c) => `${W[c.weekday]} ${esc(c.start)}–${esc(c.end)}`).join(', ')}</li>`).join('')}</ul></div>` : ''}`;
  }

  function versionsTab(s) {
    const v = (s.schedule.versions || []).slice().reverse();
    return `<p class="note">Existe um único cronograma ativo. Cada reorganização guarda a versão anterior (últimas 15). Restaurar recoloca as tarefas daquela versão que ainda não passaram — o que já foi feito continua registrado.</p>
      ${v.length ? `<ul class="list">${v.map((x, i) => `<li class="item"><div class="grow"><b>${new Date(x.at).toLocaleString('pt-BR')}</b><div class="t-meta"><span>substituída por: ${esc(x.reason)}</span><span>${x.tasks.length} tarefa(s)</span>${x.feasibility ? ui.feas(x.feasibility.classification) : ''}${i === 0 ? '<span class="chip accent">mais recente</span>' : ''}</div></div><button class="btn small" data-action="version-restore" data-id="${x.id}">Restaurar</button></li>`).join('')}</ul>` : '<p class="muted">Nenhuma versão anterior.</p>'}`;
  }

  A.views.planejamento = {
    render(parts) {
      const s = app.state;
      const tab = parts[0] || '';
      const body = tab === 'pendencias' ? pendingTab(s) : tab === 'rotina' ? routineTab(s) : tab === 'compromissos' ? commitmentsTab(s) : tab === 'versoes' ? versionsTab(s) : scheduleTab(s);
      const nPend = (s.schedule.pending || []).length + (s.extraUnits || []).length;
      return `<div class="topbar"><div><h1>Planejamento</h1><div class="sub">Um único cronograma ativo, recalculado a partir dos seus dados reais.</div></div>
        <div class="row"><button class="btn menu-toggle" data-action="menu">☰</button><button class="btn primary" data-action="replan">Reorganizar meus estudos</button></div></div>
        <nav class="tabs">${TABS.map(([k, l]) => `<a href="#planejamento${k ? '/' + k : ''}" class="${tab === k ? 'active' : ''}">${l}${k === 'pendencias' && nPend ? ` <span class="chip warn">${nPend}</span>` : ''}</a>`).join('')}</nav>${body}`;
    }
  };

  /* ---------- ações ---------- */
  app.actions['export-schedule'] = (d) => {
    const s = app.state;
    const rows = scheduleRows(s);
    if (!rows.length) return ui.toast('Não há tarefas planejadas para exportar.');
    const f = s.schedule.feasibility;
    A.shared.exportTable(d.fmt, 'athena-cronograma', 'Cronograma Athena', SCHED_HEAD, rows, f ? [`Situação: ${f.classification}. Planejado ${f.plannedMin} min de ${f.netAvailableMin} min líquidos.`] : []);
  };
  app.actions['version-restore'] = (d) => ui.confirmBox('Restaurar esta versão do cronograma? A versão atual também fica guardada.', () => {
    app.commit((s) => {
      if (!A.planner.restoreVersion(s, d.id, new Date())) throw new Error('Versão não encontrada.');
    });
    ui.toast('Versão restaurada.');
  }, 'Restaurar');
  app.actions['version-undo'] = () => {
    const v = app.state.schedule.versions || [];
    if (!v.length) return;
    app.actions['version-restore']({ id: v[v.length - 1].id });
  };
  app.actions['prio-why'] = (d) => {
    const s = app.state;
    const t = s.topics.find((x) => x.id === d.id);
    const f = (s.schedule.priorityFactors || {})[d.id];
    if (!t || !f) return ui.toast('Fatores indisponíveis: reorganize o cronograma.');
    const w = s.settings.priorityWeights;
    const wsum = U.sum(Object.values(w), (x) => Number(x) || 0) || 1;
    ui.modal('Fatores de prioridade: ' + t.name, `<table><tr><th>Fator</th><th>Valor (0–1)</th><th>Peso</th><th>Contribuição (pontos)</th></tr>${Object.keys(w).map((k) => `<tr><td>${esc(A.priority.FACTOR_LABEL[k] || k)}${(f.uncertain || []).includes(k) ? ' <span class="chip warn">estimado</span>' : ''}</td><td>${U.num(f.values[k] || 0, 2)}</td><td>${w[k]}</td><td>${U.num((100 * (Number(w[k]) || 0) * (f.values[k] || 0)) / wsum, 1)}</td></tr>`).join('')}</table>
      <p><b>Pontuação final:</b> ${U.num((s.schedule.priority || {})[d.id], 1)} (avaliações em Operação Nota Máxima recebem +8).</p>
      <p class="note">"Estimado" = sem dados suficientes; a Athena usa um valor neutro (0,5) e avisa, em vez de inventar.</p>`);
  };
  app.changes.emergency = (el) => {
    app.commit((s) => {
      const list = new Set(s.schedule.manualEmergency || []);
      if (el.checked) list.add(el.value);
      else list.delete(el.value);
      s.schedule.manualEmergency = Array.from(list);
    }, { replan: true, reason: el.checked ? 'modo emergência' : 'fim do modo emergência' });
  };
  app.actions['pending-dismiss'] = (d) => ui.confirmBox('Dispensar esta atividade definitivamente? Ela não voltará ao cronograma.', () => {
    app.commit((s) => {
      if (!s.dismissedKeys.includes(d.key)) s.dismissedKeys.push(d.key);
      s.tasks.filter((t) => t.key === d.key && t.status === 'missed').forEach((t) => (t.status = 'dismissed'));
    }, { replan: true, reason: 'pendência dispensada', silent: true });
  }, 'Dispensar');
  app.actions['extra-remove'] = (d) => app.commit((s) => (s.extraUnits = s.extraUnits.filter((u) => u.key !== d.key)), { replan: true, reason: 'pendência removida', silent: true });
  app.actions['material-arrived'] = (d) => app.commit((s) => {
    const t = s.topics.find((x) => x.id === d.id);
    t.waitingMaterial = false;
    s.tasks.filter((x) => x.topicId === t.id && x.status === 'waiting').forEach((x) => (x.status = 'missed'));
  }, { replan: true, reason: 'material disponível' });
  app.actions['day-off'] = (d) => app.commit((s) => {
    const o = Object.assign({}, s.dayOverrides[d.date] || {});
    if (o.unavailable) {
      delete o.unavailable;
      delete o.energy;
    } else {
      o.unavailable = true;
      o.energy = 'indisponivel';
    }
    if (Object.keys(o).length) s.dayOverrides[d.date] = o;
    else delete s.dayOverrides[d.date];
  }, { replan: true, reason: 'disponibilidade alterada' });
  app.actions['override-clear'] = (d) => app.commit((s) => delete s.dayOverrides[d.date], { replan: true, reason: 'ajuste desfeito' });

  app.forms.routine = (f) => {
    let windows = {};
    const limits = {};
    let productive;
    let low;
    try {
      for (let i = 0; i < 7; i++) {
        const r = parseRanges(f['win' + i]);
        if (r.length) windows[i] = r;
        if (f['lim' + i] !== '' && f['lim' + i] != null) limits[i] = Number(f['lim' + i]);
      }
      productive = parseRanges(f.productiveHours);
      low = parseRanges(f.lowEnergyHours);
    } catch (e) {
      return ui.toast(e.message, 'bad');
    }
    if (U.toMin(f.wake) === U.toMin(f.sleep)) return ui.toast('Horário de acordar e dormir não podem ser iguais.', 'bad');
    app.commit((s) => {
      const p = s.profile;
      Object.assign(p, {
        wake: f.wake, sleep: f.sleep, dailyLimitMin: Number(f.dailyLimitMin) || 0, dailyGoalMin: Math.min(Number(f.dailyGoalMin) || 0, Number(f.dailyLimitMin) || 0),
        focusMin: Number(f.focusMin) || 40, breakMin: Number(f.breakMin) || 0, longBreakMin: Number(f.longBreakMin) || 0, longBreakEvery: Number(f.longBreakEvery) || 4,
        studyWindows: windows, limitByWeekday: limits, productiveHours: productive, lowEnergyHours: low
      });
    }, { replan: true, reason: 'rotina alterada' });
  };
})();
