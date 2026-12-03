/* Lúbina Planner · janelas de criação e edição. */
(function () {
  'use strict';
  const app = L.app;
  const T = L.time;
  const M = L.model;
  const A = L.actions;
  const U = L.ui;
  const P = L.planner;
  const esc = U.esc;
  const at = U.attr;
  const H = app.handlers;
  const F = app.forms;
  const S = () => app.state;

  const subjOptions = (sel, allowNone) => (allowNone ? `<option value="">Sem matéria</option>` : '') +
    S().subjects.filter((x) => !x.archived || x.id === sel).map((x) => `<option value="${at(x.id)}"${x.id === sel ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
  const catOptions = (sel) => S().settings.categories.map((c) => `<option value="${at(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
  const intOr = (v, d) => (v === '' || v == null || isNaN(+v) ? d : Math.round(+v));

  function topicChecks(sid, sel) {
    const ts = S().topics.filter((t) => t.subjectId === sid && !t.module);
    if (!sid) return '<p class="muted small">Escolha uma matéria para ligar assuntos.</p>';
    if (!ts.length) return '<p class="muted small">Esta matéria ainda não tem assuntos.</p>';
    return ts.map((t) => `<label class="check"><input type="checkbox" name="topicIds" value="${at(t.id)}"${(sel || []).includes(t.id) ? ' checked' : ''}><span>${esc(t.name)}</span></label>`).join('');
  }
  function recFields(rec, baseDate) {
    const r = rec || {};
    const days = r.days || (baseDate ? [T.weekday(baseDate)] : []);
    return `<div class="rec-box">
      <label class="fld"><span>Repetir</span><select name="recFreq" data-c="rec-freq">
        <option value="">Não repetir</option><option value="daily"${r.freq === 'daily' ? ' selected' : ''}>Todos os dias</option>
        <option value="weekly"${r.freq === 'weekly' ? ' selected' : ''}>Em dias da semana</option><option value="interval"${r.freq === 'interval' ? ' selected' : ''}>A cada N dias</option></select></label>
      <div class="rec-days" data-multi ${r.freq === 'weekly' ? '' : 'hidden'}>${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label class="pill-check"><input type="checkbox" name="recDays" value="${d}"${days.includes(d) ? ' checked' : ''}><span>${T.WD_SHORT[d]}</span></label>`).join('')}</div>
      <label class="fld rec-every" ${r.freq === 'interval' ? '' : 'hidden'}><span>Intervalo (dias)</span><input type="number" name="recEvery" min="2" max="60" value="${r.every || 2}"></label>
      <label class="fld rec-until" ${r.freq ? '' : 'hidden'}><span>Até (opcional)</span><input type="date" name="recUntil" value="${r.until || ''}"></label>
    </div>`;
  }
  app.changes['rec-freq'] = (el) => {
    const box = el.closest('.rec-box');
    box.querySelector('.rec-days').hidden = el.value !== 'weekly';
    box.querySelector('.rec-every').hidden = el.value !== 'interval';
    box.querySelector('.rec-until').hidden = !el.value;
  };
  function readRec(d) {
    if (!d.recFreq) return null;
    const days = [].concat(d.recDays || []).map(Number);
    return { freq: d.recFreq, days: d.recFreq === 'weekly' ? (days.length ? days : null) : null, every: d.recFreq === 'interval' ? Math.max(2, intOr(d.recEvery, 2)) : null, until: d.recUntil || null };
  }
  async function askScope(verb) {
    return U.choose({
      title: verb + ' atividade recorrente', text: 'Esta atividade se repete. O que você quer ' + verb.toLowerCase() + '?',
      options: [{ value: 'one', label: 'Somente esta ocorrência' }, { value: 'next', label: 'Esta e as próximas' }, { value: 'all', label: 'Toda a série' }]
    });
  }

  /* ======================= ATIVIDADE ======================= */
  function activityForm(a, occ, defaults) {
    const s = S();
    const isNew = !a;
    const d = defaults || {};
    a = a || { title: '', subjectId: d.subjectId || '', topicIds: d.topicIds || [], type: d.type || 'tarefa', priority: s.settings.categories.find((c) => c.id === (d.type || 'tarefa')).priority || 'media', dur: d.dur || 30, subtasks: [], instr: '', status: 'pendente', doneMin: 0 };
    const sp = a.rec ? [] : M.scheduledParts(a);
    const first = a.rec ? { date: occ || a.date, start: a.start } : sp.length ? sp.sort((x, y) => T.stamp(x.date, x.start) - T.stamp(y.date, y.start))[0] : null;
    const date = d.date !== undefined ? d.date : first ? first.date : '';
    const start = d.start !== undefined ? d.start : first ? first.start : null;
    const role = a.plan ? P.ROLE[a.plan.role] : null;
    const spent = a.id ? A.spentOf(s, a.id) : 0;
    const exam = a.plan && a.plan.examId ? M.assessment(s, a.plan.examId) : null;
    const deps = a.plan ? (a.plan.deps || []).concat(a.plan.afterDay || []).map((id) => M.activity(s, id)).filter(Boolean) : [];
    const late = a.id && !M.done(a) && sp.length && sp.some((p) => T.stamp(p.date, p.start + p.dur) < app.now().stamp);
    const occStatus = a.rec && occ ? ((a.occ || {})[occ] || {}).status || 'pendente' : a.status;
    const remaining = a.id ? M.remaining(a) : a.dur;
    return `<form data-form="activity" class="mform" data-id="${at(a.id || '')}" data-occ="${at(occ || '')}" novalidate>
      <div class="mbody">
        ${a.id && a.origin === 'auto' ? `<p class="note">${U.icon('sparkle')} Gerada pelo planejamento${role ? ' · ' + esc(role.label) : ''}${exam ? ' · preparação para ' + esc(exam.name) : ''}.</p>` : ''}
        ${late ? `<p class="note bad">${U.icon('alert')} Atrasada: o horário planejado já passou e ela não foi concluída.</p>` : ''}
        ${a.coverResult ? `<p class="note">${a.coverResult === 'abordado' ? 'Conferido: o tema foi abordado nas aulas.' : 'Conferido: o tema não foi abordado — estudo complementar criado.'}</p>` : ''}
        <label class="fld"><span>Título</span><input name="title" required maxlength="140" value="${at(a.title)}" ${isNew ? 'autofocus' : ''}></label>
        <div class="grid2">
          <label class="fld"><span>Matéria</span><select name="subjectId" data-c="act-subject">${subjOptions(a.subjectId, true)}</select></label>
          <label class="fld"><span>Tipo</span><select name="type">${catOptions(a.type)}</select></label>
        </div>
        <fieldset class="fld" data-multi><legend>Assuntos</legend><div class="topic-checks">${topicChecks(a.subjectId, a.topicIds)}</div></fieldset>
        <div class="grid2">
          <label class="fld"><span>Subassunto (opcional)</span><input name="subtopic" maxlength="100" value="${at(a.subtopic || '')}"></label>
          <label class="fld"><span>Prioridade</span><select name="priority">${U.opts(M.PRIORITY, a.priority)}</select></label>
        </div>
        <div class="grid3">
          <label class="fld"><span>Data</span><input type="date" name="date" value="${at(date || '')}"></label>
          ${U.timeInput('start', start, 'Início')}
          <label class="fld"><span>Duração (min)</span><input type="number" name="dur" min="5" max="720" step="1" value="${a.dur}" required></label>
        </div>
        <p class="muted small" data-end>${date && start != null ? 'Término: ' + T.hm(start + remaining) : 'Sem data e horário: fica em “Pendências para organizar”.'}${sp.length > 1 ? ` · Dividida em ${sp.length} partes pelo planejamento; salvar com nova data e início junta tudo num bloco só.` : ''}${a.doneMin ? ` · Já realizado: ${T.dur(a.doneMin)} (restam ${T.dur(remaining)}).` : ''}</p>
        ${!a.origin || a.origin === 'manual' ? recFields(a.rec, date) : ''}
        <div class="grid2">
          <label class="fld"><span>Status</span><select name="status">${U.opts(M.STATUS, occStatus)}</select></label>
          <label class="fld"><span>Tempo efetivamente gasto (min)</span><span class="inline"><input type="number" name="spent" min="0" max="1440" value="${spent}"><button type="button" class="btn tiny soft" data-a="use-planned" data-v="${a.dur}">Usar ${T.dur(a.dur)}</button></span></label>
        </div>
        <label class="fld"><span>Instrução curta (opcional)</span><textarea name="instr" rows="2" maxlength="280">${esc(a.instr || '')}</textarea></label>
        <fieldset class="fld"><legend>Subtarefas</legend>
          <ul class="subtasks" data-subtasks>${(a.subtasks || []).map((t) => subtaskRow(t)).join('')}</ul>
          <div class="inline"><input data-newsub placeholder="Nova subtarefa" maxlength="120" aria-label="Nova subtarefa"><button type="button" class="btn tiny soft" data-a="add-subtask">${U.icon('plus')} Adicionar</button></div>
        </fieldset>
        <div class="grid2">
          <label class="fld"><span>Prazo acadêmico (opcional)</span><input type="date" name="dueDate" value="${at(a.due ? a.due.date : '')}"></label>
          ${U.timeInput('dueMin', a.due && a.due.min != null ? a.due.min : null, 'Hora do prazo')}
        </div>
        ${a.id && !a.rec ? `<label class="check"><input type="checkbox" name="pinned" ${a.pinned ? 'checked' : ''}><span>Horário fixo — a reorganização automática não mexe nesta atividade</span></label>` : ''}
        ${deps.length ? `<p class="muted small">Depende de: ${deps.map((x) => esc(x.title)).join(' · ')}</p>` : ''}
      </div>
      <div class="mfoot">
        ${a.id ? `<div class="mfoot-l">
          <button type="button" class="icon-btn danger-ic" data-a="act-delete" title="Excluir" aria-label="Excluir">${U.icon('trash')}</button>
          <button type="button" class="icon-btn" data-a="act-duplicate" title="Duplicar" aria-label="Duplicar">${U.icon('copy')}</button>
          <button type="button" class="icon-btn" data-a="act-archive" title="${a.archived ? 'Desarquivar' : 'Arquivar'}" aria-label="${a.archived ? 'Desarquivar' : 'Arquivar'}">${U.icon('archive')}</button>
        </div>` : ''}
        <div class="mfoot-r">
          ${a.id && a.plan && a.plan.role === 'cover' && !M.done(a) ? `<button type="button" class="btn soft" data-a="cover-no">Não foi abordado</button><button type="button" class="btn soft" data-a="cover-yes">Foi abordado</button>` : ''}
          ${a.id && !M.done(a) && !a.rec ? `<button type="button" class="btn soft" data-a="act-partial">Parcial</button><button type="button" class="btn soft" data-a="pomo-from-act">${U.icon('timer')} Pomodoro</button>` : ''}
          ${a.id && occStatus !== 'concluida' ? `<button type="button" class="btn soft" data-a="act-complete">${U.icon('check')} Concluir</button>` : ''}
          <button class="btn primary">${isNew ? 'Criar' : 'Salvar'}</button>
        </div>
      </div></form>`;
  }
  const subtaskRow = (t) => `<li><label class="check"><input type="checkbox" data-st="${at(t.id || '')}" ${t.done ? 'checked' : ''}><span contenteditable="false">${esc(t.t)}</span></label><input type="hidden" name="stText" value="${at(t.t)}"><input type="hidden" name="stDone" value="${t.done ? '1' : '0'}"><button type="button" class="icon-btn tiny" data-a="del-subtask" aria-label="Remover subtarefa">${U.icon('x')}</button></li>`;
  app.changes['act-subject'] = (el) => {
    const box = el.closest('form').querySelector('.topic-checks');
    box.innerHTML = topicChecks(el.value, []);
  };
  H['add-subtask'] = (el) => {
    const f = el.closest('form');
    const inp = f.querySelector('[data-newsub]');
    const v = inp.value.trim();
    if (!v) return inp.focus();
    f.querySelector('[data-subtasks]').insertAdjacentHTML('beforeend', subtaskRow({ t: v, done: false }));
    inp.value = '';
    inp.focus();
  };
  H['del-subtask'] = (el) => el.closest('li').remove();
  document.addEventListener('change', (e) => {
    const c = e.target.closest('[data-subtasks] input[type=checkbox]');
    if (c) c.closest('li').querySelector('[name=stDone]').value = c.checked ? '1' : '0';
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('[data-newsub]')) {
      e.preventDefault();
      H['add-subtask'](e.target);
    }
  });
  H['use-planned'] = (el) => (el.closest('form').querySelector('[name=spent]').value = el.getAttribute('data-v'));

  app.openActivity = (id, occ, defaults) => {
    const a = id ? M.activity(S(), id) : null;
    if (id && !a) return U.toast('Esta atividade não existe mais.', { kind: 'bad' });
    U.modal(activityForm(a, occ, defaults), { title: a ? 'Atividade' : 'Nova atividade', wide: true });
  };
  H['open-act'] = (el) => app.openActivity(el.getAttribute('data-id'), el.getAttribute('data-occ') || null);

  F.activity = async (d, form) => {
    const s = S();
    const id = form.getAttribute('data-id');
    const occ = form.getAttribute('data-occ') || null;
    const title = String(d.title || '').trim();
    if (!title) return U.toast('Dê um título à atividade.', { kind: 'bad' });
    const dur = intOr(d.dur, 30);
    if (dur < 5 || dur > 720) return U.toast('A duração deve ficar entre 5 e 720 minutos.', { kind: 'bad' });
    const start = d.start ? T.parseHM(d.start) : null;
    if ((d.date && start == null) || (!d.date && start != null)) return U.toast('Informe data e início juntos (ou deixe os dois vazios).', { kind: 'bad' });
    if (start != null && start + dur > 1440) return U.toast('A atividade terminaria depois da meia-noite. Ajuste o início ou a duração.', { kind: 'bad' });
    const subtasks = [].concat(d.stText || []).map((t, i) => ({ id: M.uid('st'), t, done: [].concat(d.stDone || [])[i] === '1' }));
    const topicIds = [].concat(d.topicIds || []);
    const due = d.dueDate ? { date: d.dueDate, min: d.dueMin ? T.parseHM(d.dueMin) : null } : null;
    const rec = readRec(d);
    if (rec && (!d.date || start == null)) return U.toast('Para repetir, defina data e início.', { kind: 'bad' });
    // conflito de horário?
    if (d.date && start != null) {
      const cf = L.cal.conflicts(s, d.date, start, start + dur, id).filter((c) => !(c.item.kind === 'act' && c.item.partDone));
      if (cf.length) {
        const names = cf.map((c) => c.item.title || (c.item.a && c.item.a.title)).slice(0, 3).join(', ');
        const ok = await U.confirm({ title: 'Conflito de horário', text: 'Esse horário se sobrepõe a: ' + names + '. Salvar mesmo assim?', ok: 'Salvar assim mesmo' });
        if (!ok) return;
      }
    }
    if (!id) {
      const res = app.commit((st) => {
        const a = A.createActivity(st, { title, subjectId: d.subjectId || null, topicIds, subtopic: d.subtopic, type: d.type, priority: d.priority, dur, instr: d.instr, subtasks, due, date: d.date || null, start, rec });
        if (d.status && d.status !== 'pendente') A.setStatus(st, a.id, d.status);
        if (+d.spent > 0) A.setSpent(st, a.id, +d.spent);
        return a;
      }, { replan: 'stable', label: 'Nova atividade' });
      U.close();
      U.toast(res.result.parts.length || res.result.rec ? 'Atividade criada.' : 'Atividade criada em “Pendências para organizar”.');
      return;
    }
    const a = M.activity(s, id);
    let scope = null;
    if (a.rec && occ) {
      scope = await askScope('Editar');
      if (!scope) return;
    }
    const first = a.rec ? null : M.scheduledParts(a).sort((x, y) => T.stamp(x.date, x.start) - T.stamp(y.date, y.start))[0];
    const timeChanged = a.rec ? (d.date !== occ || start !== a.start) : (!first && d.date) || (first && (first.date !== d.date || first.start !== start)) || (first && !d.date);
    const relevant = timeChanged || dur !== a.dur || d.priority !== a.priority || (d.subjectId || null) !== a.subjectId || !!d.pinned !== !!a.pinned;
    app.commit((st) => {
      const patch = { title, subjectId: d.subjectId || null, topicIds, subtopic: d.subtopic || '', type: d.type, priority: d.priority, instr: d.instr || '', subtasks, due, dur };
      if (a.rec) {
        Object.assign(patch, { rec, start, date: scope === 'all' ? a.date : d.date });
        if (scope === 'all' && d.date !== occ) patch.date = d.date;
      } else if (timeChanged) Object.assign(patch, d.date ? { date: d.date, start } : { date: null });
      if (!a.rec) patch.pinned = !!d.pinned;
      const x = A.updateActivity(st, id, patch, scope, occ);
      if (!a.rec && d.status !== a.status) {
        if (d.status === 'concluida') A.complete(st, x.id);
        else A.setStatus(st, x.id, d.status);
      } else if (a.rec && occ && d.status) {
        if (d.status === 'concluida') A.complete(st, x.rec ? x.id : x.id, occ);
      }
      if (intOr(d.spent, 0) !== A.spentOf(st, x.id)) A.setSpent(st, x.id, intOr(d.spent, 0));
    }, relevant ? { replan: 'stable', label: 'Atividade editada' } : {});
    U.close();
    U.toast('Alterações salvas.');
  };

  const formAct = (el) => {
    const f = el.closest('form');
    return { id: f.getAttribute('data-id'), occ: f.getAttribute('data-occ') || null };
  };
  H['act-complete'] = (el) => {
    const { id, occ } = formAct(el);
    app.completeActivity(id, occ, el);
    U.close();
  };
  // Conclusão com confirmação do tempo gasto (sem inventar horas estudadas).
  app.completeActivity = (id, occ, srcEl) => {
    const s = S();
    const a = M.activity(s, id);
    if (!a) return;
    const hadTime = A.spentOf(s, id) > 0;
    app.commit((st) => A.complete(st, id, occ));
    U.stars(srcEl);
    if (!hadTime && !a.rec) {
      U.toast('Concluída. Registrar ' + T.dur(a.dur) + ' como tempo estudado?', {
        action: 'Registrar', onAction: () => app.commit((st) => A.setSpent(st, id, a.dur))
      });
    } else U.toast('Concluída.');
  };
  H['toggle-done'] = (el) => {
    const id = el.getAttribute('data-id');
    const occ = el.getAttribute('data-occ') || null;
    const a = M.activity(S(), id);
    if (!a) return;
    const isDone = a.rec ? ((a.occ || {})[occ] || {}).status === 'concluida' : M.done(a);
    if (isDone) {
      app.commit((st) => A.reopen(st, id, occ));
      U.toast('Atividade reaberta.');
    } else app.completeActivity(id, occ, el);
  };
  H['toggle-subtask'] = (el) => {
    const a = M.activity(S(), el.getAttribute('data-id'));
    const t = a && a.subtasks.find((x) => x.id === el.getAttribute('data-st'));
    if (!t) return;
    app.commit(() => {
      t.done = !t.done;
    });
  };
  H['act-delete'] = async (el) => {
    const { id, occ } = formAct(el);
    const a = M.activity(S(), id);
    let scope = null;
    if (a.rec && occ) {
      scope = await askScope('Excluir');
      if (!scope) return;
    }
    U.close();
    app.deleteActivity(id, scope, occ);
  };
  app.deleteActivity = (id, scope, occ) => {
    const r = app.commit((st) => A.deleteActivity(st, id, scope, occ), { replan: 'stable', label: 'Atividade excluída' }).result;
    U.toast('Enviada para a lixeira.', { action: 'Desfazer', onAction: () => app.commit((st) => A.undoDelete(st, r), { replan: 'stable', label: 'Exclusão desfeita' }) });
  };
  H['act-duplicate'] = (el) => {
    const { id } = formAct(el);
    const c = app.commit((st) => A.duplicate(st, id));
    U.close();
    U.toast('Cópia criada em “Pendências para organizar”.', { action: 'Abrir', onAction: () => app.openActivity(c.id) });
  };
  H['act-archive'] = (el) => {
    const { id } = formAct(el);
    const a = M.activity(S(), id);
    app.commit((st) => {
      const x = M.activity(st, id);
      x.archived = !a.archived;
    }, { replan: 'stable', label: a.archived ? 'Atividade desarquivada' : 'Atividade arquivada' });
    U.close();
    U.toast(a.archived ? 'Atividade desarquivada.' : 'Atividade arquivada (continua no histórico).');
  };
  H['cover-yes'] = (el) => {
    const { id } = formAct(el);
    app.commit((st) => A.covered(st, id));
    U.close();
    U.toast('Registrado: o tema foi abordado nas aulas.');
  };
  H['cover-no'] = (el) => {
    const { id } = formAct(el);
    app.commit((st) => A.notCovered(st, id), { replan: 'stable', label: 'Estudo complementar criado' });
    U.close();
    U.toast('Criado “Estudo por material complementar” e replanejado.');
  };

  /* ---------- conclusão parcial ---------- */
  app.askPartial = (id, suggested, fromPomo) => {
    const a = M.activity(S(), id);
    if (!a) return;
    const rem = M.remaining(a);
    const sug = Math.max(5, Math.min(rem - 1, suggested || Math.round(rem / 2)));
    U.modal(`<form data-form="partial" data-id="${at(id)}" data-pomo="${fromPomo ? '1' : ''}"><div class="mbody">
      <p><b>${esc(a.title)}</b></p><p class="muted">Quanto você realizou agora? O que já foi feito fica registrado; só o restante volta para a agenda (a aula não recomeça do zero).</p>
      <label class="fld"><span>Minutos realizados (restam ${T.dur(rem)})</span><input type="number" name="min" min="1" max="${Math.max(1, rem - 1)}" value="${sug}" autofocus required></label>
      <div class="chips">${[25, 50, 75].map((p) => `<button type="button" class="chip-btn" data-a="partial-pct" data-v="${Math.max(1, Math.round((rem * p) / 100))}">${p}% (${T.dur(Math.max(1, Math.round((rem * p) / 100)))})</button>`).join('')}</div>
      ${fromPomo ? '<p class="muted small">O tempo da sessão já foi registrado pelo Pomodoro.</p>' : '<label class="check"><input type="checkbox" name="log" checked><span>Registrar esses minutos como tempo estudado</span></label>'}
    </div><div class="mfoot"><button type="button" class="btn ghost" data-a="modal-close">Cancelar</button><button class="btn primary">Registrar parcial</button></div></form>`, { title: 'Conclusão parcial' });
  };
  H['partial-pct'] = (el) => (el.closest('form').querySelector('[name=min]').value = el.getAttribute('data-v'));
  H['act-partial'] = (el) => {
    const { id } = formAct(el);
    U.close();
    app.askPartial(id);
  };
  F.partial = (d, form) => {
    const id = form.getAttribute('data-id');
    const min = intOr(d.min, 0);
    if (min < 1) return U.toast('Informe quantos minutos foram realizados.', { kind: 'bad' });
    const r = app.commit((st) => {
      const x = A.partial(st, id, min);
      if (d.log && form.getAttribute('data-pomo') !== '1') A.setSpent(st, id, A.spentOf(st, id) + min);
      return x;
    }, { replan: 'stable', label: 'Conclusão parcial' });
    U.close();
    const a = M.activity(S(), id);
    U.toast(M.done(a) ? 'Concluída.' : 'Parcial registrada. O restante (' + T.dur(M.remaining(a)) + ') foi remarcado.' + (M.scheduledParts(a).length ? '' : ' Sem horário disponível: está em Pendências.'));
    return r;
  };

  /* ======================= COMPROMISSO / REFEIÇÃO / PAUSA ======================= */
  app.openEvent = (id, occ, defaults) => {
    const s = S();
    const e = id ? M.byId(s.events, id) : null;
    const d = defaults || {};
    const v = e || { type: d.type || 'compromisso', title: d.title || '', date: d.date || app.ui.agenda.date || app.today(), start: d.start != null ? d.start : 720, end: d.end != null ? d.end : 780, note: '' };
    const date = occ || v.date;
    U.modal(`<form data-form="event" data-id="${at(e ? e.id : '')}" data-occ="${at(occ || '')}"><div class="mbody">
      <p class="note">${U.icon('lock')} Compromissos, refeições, pausas e indisponibilidades são protegidos: o planejamento nunca coloca estudo por cima deles.</p>
      <div class="grid2"><label class="fld"><span>Tipo</span><select name="type">${U.opts(M.EVENT_TYPES, v.type)}</select></label>
      <label class="fld"><span>Título</span><input name="title" maxlength="100" value="${at(v.title)}" ${e ? '' : 'autofocus'}></label></div>
      <div class="grid3"><label class="fld"><span>Data</span><input type="date" name="date" value="${at(date)}" required></label>${U.timeInput('start', v.start, 'Início', true)}${U.timeInput('end', v.end === 1440 ? null : v.end, 'Fim (vazio = meia-noite)')}</div>
      ${recFields(v.rec, date)}
      <label class="fld"><span>Observação (opcional)</span><textarea name="note" rows="2" maxlength="200">${esc(v.note || '')}</textarea></label>
    </div><div class="mfoot">${e ? `<div class="mfoot-l"><button type="button" class="icon-btn danger-ic" data-a="ev-delete" aria-label="Excluir" title="Excluir">${U.icon('trash')}</button></div>` : ''}
      <div class="mfoot-r"><button type="button" class="btn ghost" data-a="modal-close">Cancelar</button><button class="btn primary">${e ? 'Salvar' : 'Criar'}</button></div></div></form>`, { title: e ? M.EVENT_TYPES[e.type] || 'Compromisso' : 'Novo ' + (M.EVENT_TYPES[v.type] || 'compromisso').toLowerCase() });
  };
  H['open-ev'] = (el) => app.openEvent(el.getAttribute('data-id'), el.getAttribute('data-occ') || null);
  F.event = async (d, form) => {
    const id = form.getAttribute('data-id');
    const occ = form.getAttribute('data-occ') || null;
    const start = T.parseHM(d.start);
    const end = d.end ? T.parseHM(d.end) : 1440;
    if (!T.isDate(d.date) || start == null || end == null) return U.toast('Informe data, início e fim válidos.', { kind: 'bad' });
    if (end <= start) return U.toast('O fim precisa ser depois do início.', { kind: 'bad' });
    const rec = readRec(d);
    const data = { type: d.type, title: String(d.title || '').trim() || M.EVENT_TYPES[d.type], date: d.date, start, end, note: d.note || '', rec };
    const ex = L.cal.busy(S(), d.date).filter((b) => b.item.kind === 'event' && b.item.id !== id && b.s < end && b.e > start);
    if (ex.length) {
      const ok = await U.confirm({ title: 'Sobreposição', text: 'Este horário coincide com ' + ex.map((b) => b.item.title).join(', ') + '. Salvar mesmo assim?', ok: 'Salvar' });
      if (!ok) return;
    }
    if (!id) {
      app.commit((st) => A.createEvent(st, data), { replan: 'stable', label: 'Novo compromisso' });
    } else {
      const e = M.byId(S().events, id);
      let scope = null;
      if (e.rec && occ) {
        scope = await askScope('Editar');
        if (!scope) return;
      }
      app.commit((st) => A.updateEvent(st, id, data, scope, occ), { replan: 'stable', label: 'Compromisso alterado' });
    }
    U.close();
    U.toast('Salvo. Atividades em conflito foram reorganizadas.');
  };
  H['ev-delete'] = async (el) => {
    const f = el.closest('form');
    const id = f.getAttribute('data-id');
    const occ = f.getAttribute('data-occ') || null;
    const e = M.byId(S().events, id);
    let scope = null;
    if (e.rec && occ) {
      scope = await askScope('Excluir');
      if (!scope) return;
    }
    U.close();
    const r = app.commit((st) => A.deleteEvent(st, id, scope, occ), { replan: 'stable', label: 'Compromisso excluído' }).result;
    U.toast('Excluído.', { action: 'Desfazer', onAction: () => app.commit((st) => A.undoDelete(st, r), { replan: 'stable', label: 'Exclusão desfeita' }) });
  };

  /* ======================= AVALIAÇÃO / PROVA ======================= */
  app.openAssessment = (id, defaults) => {
    const s = S();
    const a = id ? M.assessment(s, id) : null;
    const d = defaults || {};
    const v = a || { subjectId: d.subjectId || (s.subjects.find((x) => !x.archived) || {}).id, name: '', kind: d.kind || 'prova', date: d.date || '', period: 'manha', start: null, end: null, max: '', score: '', weight: 1, goal: '', provisional: false, note: '' };
    const exact = v.start != null && v.end != null;
    U.modal(`<form data-form="assessment" data-id="${at(a ? a.id : '')}"><div class="mbody">
      ${!s.subjects.length ? '<p class="note bad">Cadastre uma matéria antes.</p>' : ''}
      <div class="grid2"><label class="fld"><span>Matéria</span><select name="subjectId" required>${subjOptions(v.subjectId)}</select></label>
      <label class="fld"><span>Tipo</span><select name="kind">${U.opts(M.ASSESS_KINDS, v.kind)}</select></label></div>
      <label class="fld"><span>Nome</span><input name="name" maxlength="100" value="${at(v.name)}" required ${a ? '' : 'autofocus'}></label>
      <div class="grid2"><label class="fld"><span>Data</span><input type="date" name="date" value="${at(v.date || '')}"></label>
      <label class="fld"><span>Horário</span><select name="period" data-c="as-period"><option value="manha"${!exact && v.period === 'manha' ? ' selected' : ''}>Pela manhã (a confirmar)</option><option value="tarde"${!exact && v.period === 'tarde' ? ' selected' : ''}>À tarde (a confirmar)</option><option value="noite"${!exact && v.period === 'noite' ? ' selected' : ''}>À noite (a confirmar)</option><option value="exato"${exact ? ' selected' : ''}>Horário exato</option></select></label></div>
      <div class="grid2 as-exact" ${exact ? '' : 'hidden'}>${U.timeInput('start', v.start, 'Início')}${U.timeInput('end', v.end, 'Fim')}</div>
      <div class="grid3"><label class="fld"><span>Valor máximo</span><input type="number" step="0.01" min="0" name="max" value="${v.max != null ? v.max : ''}" placeholder="a confirmar"></label>
      <label class="fld"><span>Nota obtida</span><input type="number" step="0.01" min="0" name="score" value="${v.score != null ? v.score : ''}"></label>
      <label class="fld"><span>Peso</span><input type="number" step="0.1" min="0" name="weight" value="${v.weight != null ? v.weight : 1}"></label></div>
      <label class="fld"><span>Meta</span><input name="goal" maxlength="60" value="${at(v.goal || '')}" placeholder="ex.: nota máxima"></label>
      <label class="check"><input type="checkbox" name="provisional" ${v.provisional ? 'checked' : ''}><span>Registro provisório (ainda a confirmar)</span></label>
      <label class="fld"><span>Observação</span><textarea name="note" rows="2" maxlength="200">${esc(v.note || '')}</textarea></label>
    </div><div class="mfoot">${a ? `<div class="mfoot-l"><button type="button" class="icon-btn danger-ic" data-a="as-delete" aria-label="Excluir" title="Excluir">${U.icon('trash')}</button><button type="button" class="icon-btn" data-a="as-archive" aria-label="${a.archivedAt ? 'Desarquivar' : 'Arquivar'}" title="${a.archivedAt ? 'Desarquivar' : 'Arquivar'}">${U.icon('archive')}</button></div>` : ''}
      <div class="mfoot-r"><button type="button" class="btn ghost" data-a="modal-close">Cancelar</button><button class="btn primary">${a ? 'Salvar' : 'Criar'}</button></div></div></form>`, { title: a ? a.name : 'Nova avaliação' });
  };
  app.changes['as-period'] = (el) => (el.closest('form').querySelector('.as-exact').hidden = el.value !== 'exato');
  H['open-as'] = (el) => app.openAssessment(el.getAttribute('data-id'));
  F.assessment = (d, form) => {
    const id = form.getAttribute('data-id');
    if (!d.subjectId) return U.toast('Escolha a matéria.', { kind: 'bad' });
    const exact = d.period === 'exato';
    const start = exact ? T.parseHM(d.start) : null;
    const end = exact ? T.parseHM(d.end) : null;
    if (exact && (start == null || end == null || end <= start)) return U.toast('Informe início e fim válidos.', { kind: 'bad' });
    const num = (x) => (x === '' || x == null ? null : +x);
    if (num(d.score) != null && num(d.max) != null && num(d.score) > num(d.max)) return U.toast('A nota obtida não pode ser maior que o valor máximo.', { kind: 'bad' });
    const data = { subjectId: d.subjectId, name: String(d.name || '').trim() || 'Avaliação', kind: d.kind, date: d.date || null, period: exact ? null : d.period, start, end, max: num(d.max), score: num(d.score), weight: num(d.weight) == null ? 1 : num(d.weight), goal: d.goal || null, provisional: !!d.provisional, note: d.note || '' };
    const before = id ? JSON.stringify(M.assessTime(M.assessment(S(), id)) || null) : null;
    app.commit((st) => (id ? A.updateAssessment(st, id, data) : A.createAssessment(st, data)));
    const after = id ? JSON.stringify(M.assessTime(M.assessment(S(), id)) || null) : 'x';
    if (before !== after) app.commit(() => null, { replan: 'stable', label: 'Data ou horário de avaliação alterado' });
    U.close();
    U.toast('Avaliação salva.');
  };
  H['as-delete'] = async (el) => {
    const id = el.closest('form').getAttribute('data-id');
    const ok = await U.confirm({ title: 'Excluir avaliação', text: 'A avaliação vai para a lixeira (pode ser restaurada). As atividades de preparação continuam existindo.', ok: 'Excluir', danger: true });
    if (!ok) return;
    U.close();
    const r = app.commit((st) => A.trash(st, 'assessment', id), { replan: 'stable', label: 'Avaliação excluída' }).result;
    U.toast('Avaliação na lixeira.', { action: 'Desfazer', onAction: () => app.commit((st) => A.restore(st, r.id), { replan: 'stable' }) });
  };
  H['as-archive'] = (el) => {
    const id = el.closest('form').getAttribute('data-id');
    const a = M.assessment(S(), id);
    app.commit((st) => A.archiveAssessment(st, id, !a.archivedAt), { replan: 'stable', label: 'Avaliação arquivada' });
    U.close();
    U.toast(a.archivedAt ? 'Avaliação desarquivada.' : 'Avaliação arquivada com o ciclo de preparação (nada foi apagado).');
  };

  /* ======================= MATÉRIA / ASSUNTO ======================= */
  app.openSubject = (id) => {
    const sub = id ? M.subject(S(), id) : null;
    const v = sub || { name: '', color: null, gradeRule: 'soma', passing: 70, goal: '' };
    const used = new Set(S().subjects.map((x) => x.color));
    const color = v.color || M.PALETTE.find((c) => !used.has(c)) || M.PALETTE[0];
    U.modal(`<form data-form="subject" data-id="${at(sub ? sub.id : '')}"><div class="mbody">
      <label class="fld"><span>Nome</span><input name="name" maxlength="80" value="${at(v.name)}" required autofocus></label>
      <fieldset class="fld"><legend>Cor</legend><div class="swatches">${M.PALETTE.map((c) => `<label class="sw" style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === color ? 'checked' : ''}><span class="visually-hidden">${c}</span></label>`).join('')}</div></fieldset>
      <div class="grid2"><label class="fld"><span>Regra da média</span><select name="gradeRule"><option value="soma"${v.gradeRule === 'soma' ? ' selected' : ''}>Soma de pontos</option><option value="ponderada"${v.gradeRule === 'ponderada' ? ' selected' : ''}>Média ponderada (escala 0–10)</option></select></label>
      <label class="fld"><span>Nota para aprovação</span><input type="number" step="0.1" min="0" name="passing" value="${v.passing != null ? v.passing : ''}"></label></div>
      <label class="fld"><span>Meta</span><input name="goal" maxlength="60" value="${at(v.goal || '')}" placeholder="ex.: nota máxima"></label>
    </div><div class="mfoot"><button type="button" class="btn ghost" data-a="modal-close">Cancelar</button><button class="btn primary">${sub ? 'Salvar' : 'Criar matéria'}</button></div></form>`, { title: sub ? 'Editar matéria' : 'Nova matéria' });
  };
  H['new-subject'] = () => app.openSubject();
  H['edit-subject'] = (el) => app.openSubject(el.getAttribute('data-id'));
  F.subject = (d, form) => {
    const id = form.getAttribute('data-id');
    const data = { name: String(d.name || '').trim(), color: d.color, gradeRule: d.gradeRule, passing: d.passing === '' ? null : +d.passing, goal: d.goal || '' };
    if (!data.name) return U.toast('Dê um nome à matéria.', { kind: 'bad' });
    const sub = app.commit((st) => (id ? A.updateSubject(st, id, data) : A.createSubject(st, data)));
    U.close();
    if (!id) app.go('materia', sub.id);
    U.toast(id ? 'Matéria atualizada.' : 'Matéria criada.');
  };
  app.openTopic = (id, defaults) => {
    const s = S();
    const t = id ? M.topic(s, id) : null;
    const d = defaults || {};
    const v = t || { subjectId: d.subjectId, name: '', parentId: d.parentId || null, official: true, difficulty: 'media', note: '' };
    const parents = s.topics.filter((x) => x.subjectId === v.subjectId && !x.parentId && x.id !== (t && t.id));
    U.modal(`<form data-form="topic" data-id="${at(t ? t.id : '')}" data-sub="${at(v.subjectId)}"><div class="mbody">
      <label class="fld"><span>Nome</span><input name="name" maxlength="120" value="${at(v.name)}" required autofocus></label>
      <div class="grid2"><label class="fld"><span>Subassunto de</span><select name="parentId"><option value="">— nenhum (assunto principal) —</option>${parents.map((p) => `<option value="${at(p.id)}"${p.id === v.parentId ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <label class="fld"><span>Dificuldade</span><select name="difficulty">${U.opts(M.DIFFICULTY, v.difficulty)}</select></label></div>
      <label class="check"><input type="checkbox" name="official" ${v.official ? 'checked' : ''}><span>Conteúdo oficial da prova</span></label>
      <label class="fld"><span>Observação</span><textarea name="note" rows="2" maxlength="200">${esc(v.note || '')}</textarea></label>
    </div><div class="mfoot"><button type="button" class="btn ghost" data-a="modal-close">Cancelar</button><button class="btn primary">${t ? 'Salvar' : 'Adicionar'}</button></div></form>`, { title: t ? 'Editar assunto' : d.parentId ? 'Novo subassunto' : 'Novo assunto' });
  };
  H['new-topic'] = (el) => app.openTopic(null, { subjectId: el.getAttribute('data-sub'), parentId: el.getAttribute('data-parent') || null });
  H['edit-topic'] = (el) => app.openTopic(el.getAttribute('data-id'));
  F.topic = (d, form) => {
    const id = form.getAttribute('data-id');
    const name = String(d.name || '').trim();
    if (!name) return U.toast('Dê um nome ao assunto.', { kind: 'bad' });
    const t0 = id ? M.topic(S(), id) : null;
    const diffChanged = t0 && t0.difficulty !== d.difficulty;
    app.commit((st) => (id ? A.updateTopic(st, id, { name, parentId: d.parentId || null, official: !!d.official, difficulty: d.difficulty, note: d.note || '' }) :
      A.createTopic(st, { subjectId: form.getAttribute('data-sub'), name, parentId: d.parentId || null, official: !!d.official, difficulty: d.difficulty, note: d.note || '' })), diffChanged ? { replan: 'stable', label: 'Dificuldade alterada' } : {});
    U.close();
    U.toast(id ? 'Assunto atualizado.' : 'Assunto adicionado.');
  };

  /* ======================= NOVO (botão +) ======================= */
  H.new = (el) => {
    const k = el.getAttribute('data-kind');
    const date = el.getAttribute('data-date') || (app.route.name === 'agenda' ? app.ui.agenda.date : null);
    if (k === 'atividade') app.openActivity(null, null, date ? { date } : {});
    else if (k === 'prova') app.openAssessment(null, { date: date || '' });
    else if (k === 'assunto') {
      const sub = app.route.name === 'materia' ? app.route.arg : (S().subjects.find((x) => !x.archived) || {}).id;
      if (!sub) return U.toast('Cadastre uma matéria antes.', { kind: 'bad' });
      app.openTopic(null, { subjectId: sub });
    } else if (k === 'pendencia') app.openActivity(null, null, { date: '', start: null });
    else app.openEvent(null, null, { type: k, date: date || app.today(), title: k === 'refeicao' ? 'Refeição' : k === 'descanso' ? 'Descanso' : '', start: k === 'refeicao' ? 720 : k === 'descanso' ? 960 : 900, end: k === 'refeicao' ? 780 : k === 'descanso' ? 975 : 960 });
  };

  /* ======================= PESQUISA ======================= */
  H['search-open'] = () => {
    if (!S()) return;
    const m = U.modal(`<div class="mbody"><label class="fld"><span class="visually-hidden">Pesquisar</span><input type="search" data-i="search" placeholder="Matéria, assunto, atividade, compromisso ou avaliação" autofocus autocomplete="off"></label><div class="search-res" aria-live="polite"><p class="muted small">Digite pelo menos 2 letras. Maiúsculas e acentos não importam.</p></div></div>`, { title: 'Pesquisar', wide: true });
    m.classList.add('search-modal');
  };
  app.changes.search = (el) => {
    const box = el.closest('.modal').querySelector('.search-res');
    const res = L.search.run(S(), el.value);
    if (el.value.trim().length < 2) {
      box.innerHTML = '<p class="muted small">Digite pelo menos 2 letras. Maiúsculas e acentos não importam.</p>';
      return;
    }
    const LBL = { materia: 'Matéria', assunto: 'Assunto', atividade: 'Atividade', evento: 'Compromisso', avaliacao: 'Avaliação' };
    box.innerHTML = res.length ? `<ul class="res-list">${res.map((r) => `<li><button class="res" data-a="search-pick" data-kind="${r.kind}" data-id="${at(r.id)}"><span class="kind">${LBL[r.kind]}</span><b>${esc(r.title)}</b><small>${esc(r.sub)}</small></button></li>`).join('')}</ul>` : '<p class="muted">Nada encontrado.</p>';
  };
  H['search-pick'] = (el) => {
    const k = el.getAttribute('data-kind');
    const id = el.getAttribute('data-id');
    U.close();
    if (k === 'materia') app.go('materia', id);
    else if (k === 'assunto') {
      const t = M.topic(S(), id);
      app.ui.openTopics.add(id);
      app.go('materia', t.subjectId);
      setTimeout(() => {
        const r = document.getElementById('topic-' + id);
        if (r) r.scrollIntoView({ block: 'center' });
      }, 50);
    } else if (k === 'atividade') app.openActivity(id);
    else if (k === 'evento') app.openEvent(id);
    else app.openAssessment(id);
  };

  /* ======================= VIABILIDADE (déficit) ======================= */
  H.deficit = () => {
    const s = S();
    const un = (s.schedule.unplaced || []).filter((u) => M.activity(s, u.id));
    const total = un.reduce((x, u) => x + u.min, 0);
    const vids = s.lessons.reduce((x, l) => x + l.plannedMin, 0);
    const pend = s.activities.filter((a) => !a.archived && !a.rec && !M.done(a));
    const work = pend.reduce((x, a) => x + M.remaining(a), 0);
    const cap = s.schedule.stats ? s.schedule.stats.capacity : null;
    const bySub = {};
    un.forEach((u) => (bySub[u.sid] = (bySub[u.sid] || 0) + u.min));
    const opts = P.options(s, { now: app.now() });
    app._options = opts;
    U.modal(`<div class="mbody">
      <p>A Lúbina não cria horas que não existem. Com as horas que você declarou, este é o retrato honesto do plano:</p>
      <table class="tbl"><tbody>
        <tr><th>Trabalho pendente (todas as atividades)</th><td>${T.dur(work)}</td></tr>
        <tr><th>Só as 33 videoaulas (com margem de 10%)</th><td>${T.dur(vids)}</td></tr>
        <tr><th>Capacidade líquida restante (estimada, já descontando pausas)</th><td>${cap != null ? T.dur(cap) : '—'}</td></tr>
        <tr><th>Sem horário antes da prova</th><td><b>${T.dur(total)}</b> em ${un.length} atividades</td></tr>
        ${Object.keys(bySub).map((sid) => `<tr><th>· ${esc((M.subject(s, sid) || { name: 'Sem matéria' }).name)}</th><td>${T.dur(bySub[sid])}</td></tr>`).join('')}
      </tbody></table>
      <p class="muted small">Prioridade usada: conteúdo (videoaulas, conferências, artigos) primeiro; prática e revisões entram enquanto o conteúdo continuar cabendo; na véspera de cada prova, simulado, correção e revisão pré-prova daquela matéria ganham a frente. Nenhum assunto foi excluído e nenhuma meta foi reduzida.</p>
      <h3 class="h3">Opções calculadas</h3>
      ${opts.length ? `<ul class="opt-list">${opts.map((o, i) => `<li><div><b>${esc(o.desc)}</b><small>Encaixa mais ${T.dur(o.gain)} · ainda faltariam ${T.dur(o.remaining)}</small></div><button class="btn soft" data-a="apply-option" data-i="${i}">Aplicar</button></li>`).join('')}</ul>` : '<p class="muted">Nenhuma ampliação dentro das janelas declaradas resolve mais nada. Você pode criar novos horários de estudo em Configurações → Agenda (exceções por data).</p>'}
      <p class="muted small">Qualquer ampliação só acontece quando você confirma. Você também pode concluir atividades antes, fazer questões do simulado contarem como consolidação (anotado nas pendências) ou ajustar durações.</p>
    </div><div class="mfoot"><button class="btn ghost" data-a="modal-close">Fechar</button><button class="btn primary" data-a="go-pending">Ver pendências</button></div>`, { title: 'Viabilidade do planejamento', wide: true });
  };
  H['apply-option'] = async (el) => {
    const o = app._options && app._options[+el.getAttribute('data-i')];
    if (!o) return;
    const ok = await U.confirm({ title: 'Ampliar disponibilidade', text: o.desc + '. Isso altera a sua disponibilidade declarada e refaz o planejamento das atividades não fixadas (dá para desfazer em Configurações → Dados → Histórico).', ok: 'Aplicar e replanejar' });
    if (!ok) return;
    U.close(true);
    app.commit((st) => A.applyOption(st, o));
    U.toast('Ampliação aplicada. Agenda atualizada.', { action: 'Desfazer', onAction: () => app.handlers['undo-replan']() });
  };
  H['go-pending'] = () => {
    U.close(true);
    app.ui.atv.tab = 'pendencias';
    app.go('atividades');
  };
  H['replan-now'] = async () => {
    const r = app.commit(() => null, { replan: 'stable', label: 'Replanejamento manual' }).plan;
    U.toast(r.moved ? 'Agenda reorganizada: ' + r.placed + ' atividades com novo horário.' : 'Nada precisava mudar.', { action: 'Desfazer', onAction: () => H['undo-replan']() });
  };
  H['replan-full'] = async () => {
    const ok = await U.confirm({ title: 'Refazer o planejamento', text: 'Recalcula do zero os horários de todas as atividades automáticas não fixadas, a partir de agora. Concluídas, fixadas, provas e compromissos ficam onde estão. Dá para desfazer.', ok: 'Refazer' });
    if (!ok) return;
    app.commit(() => null, { replan: 'full', label: 'Planejamento refeito' });
    U.toast('Planejamento refeito.', { action: 'Desfazer', onAction: () => H['undo-replan']() });
  };
  H['undo-replan'] = () => {
    const r = app.commit((st) => A.undoReplan(st));
    if (!r.ok) return U.toast('Não há replanejamento para desfazer.');
    U.toast('Desfeito: ' + r.label + '.' + (r.conflicts ? ' Atenção: ' + r.conflicts + ' sobreposição(ões) — use “Replanejar”.' : ''), { kind: r.conflicts ? 'warn' : '' });
  };
})();
