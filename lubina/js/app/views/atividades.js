/* Lúbina Planner · Atividades: abas, filtros, pendências para organizar, edição em lote, arquivadas e lixeira. */
(function () {
  'use strict';
  const app = L.app;
  const T = L.time;
  const M = L.model;
  const C = L.cal;
  const A = L.actions;
  const U = L.ui;
  const esc = U.esc;
  const at = U.attr;
  const S = () => app.state;
  const H = app.handlers;
  const f = () => app.ui.atv;

  const TABS = [['hoje', 'Hoje'], ['proximas', 'Próximas'], ['pendencias', 'Pendências'], ['atrasadas', 'Atrasadas'], ['concluidas', 'Concluídas'], ['recorrentes', 'Recorrentes'], ['todas', 'Todas'], ['arquivadas', 'Arquivadas'], ['lixeira', 'Lixeira']];
  const REASON = { prazo: 'não coube antes da prova/prazo', dependencia: 'depende de outra atividade ainda sem horário', capacidade: 'sem horário livre dentro dos limites declarados' };

  function match(a) {
    const x = f();
    if (x.subject && (a.subjectId || '_') !== x.subject) return false;
    if (x.type && a.type !== x.type) return false;
    if (x.priority && a.priority !== x.priority) return false;
    if (x.status && a.status !== x.status) return false;
    if (x.q && x.q.trim().length > 1) {
      const n = L.search.norm;
      const sub = (M.subject(S(), a.subjectId) || {}).name || '';
      if (!n(x.q).split(/\s+/).every((w) => n(a.title + ' ' + sub + ' ' + (a.subtopic || '')).includes(w))) return false;
    }
    return true;
  }
  const firstStamp = (a) => {
    const p = M.scheduledParts(a).sort((x, y) => T.stamp(x.date, x.start) - T.stamp(y.date, y.start))[0];
    return p ? T.stamp(p.date, p.start) : Infinity;
  };

  function counts() {
    const s = S();
    const live = s.activities.filter((a) => !a.archived);
    return {
      pendencias: live.filter(M.isUnscheduled).length,
      atrasadas: live.filter((a) => !a.rec && app.isLate(a)).length,
      lixeira: s.trash.length
    };
  }

  function listFor(tab) {
    const s = S();
    const n = app.now();
    const live = s.activities.filter((a) => !a.archived && match(a));
    const opts = { selectable: true };
    if (tab === 'hoje' || tab === 'proximas') {
      const days = tab === 'hoje' ? [n.date] : T.range(T.addDays(n.date, 1), T.addDays(n.date, 21));
      const out = days.map((d) => {
        const items = C.activitiesOn(s, d).filter((it) => match(it.a));
        if (!items.length) return '';
        return `<section class="day-group"><h2 class="h3">${esc(T.longDate(d))}</h2><ul class="rows">${items.map((it) => app.row(it, opts)).join('')}</ul></section>`;
      }).join('');
      return out || U.empty(tab === 'hoje' ? 'il-checklist' : 'il-calendario', tab === 'hoje' ? 'Nenhuma atividade hoje com esses filtros.' : 'Nada planejado nas próximas três semanas.');
    }
    if (tab === 'pendencias') {
      const list = live.filter(M.isUnscheduled);
      const un = {};
      (s.schedule.unplaced || []).forEach((u) => (un[u.id] = u));
      const total = list.reduce((x, a) => x + M.remaining(a), 0);
      return `<div class="note">${U.icon('info')} <span>Atividades sem data ou horário. Nada daqui foi descartado: ${list.length ? T.dur(total) + ' aguardam horário.' : ''} Use “Encontrar horário” para a Lúbina procurar um espaço livre, ou abra a atividade e escolha você mesma.</span></div>
        ${(s.schedule.unplaced || []).length ? `<p><button class="btn soft" data-a="deficit">${U.icon('scale')} Ver viabilidade e opções</button></p>` : ''}
        ${list.length ? `<ul class="rows">${list.sort((x, y) => (M.done(x) ? 1 : 0) - (M.done(y) ? 1 : 0)).map((a) => {
          const u = un[a.id];
          const extra = (u ? `<span class="tag wine">${esc(REASON[u.reason] || u.reason)}</span>` : '') + (u && u.note ? `<span class="tag soft" title="${at(u.note)}">${U.icon('info')} simulado cobre o assunto</span>` : '');
          return app.row({ a, id: a.id }, Object.assign({ extra }, opts)).replace('</li>', `<button class="btn tiny soft place-btn" data-a="auto-place" data-id="${at(a.id)}">Encontrar horário</button></li>`);
        }).join('')}</ul>` : U.empty('il-checklist', 'Nenhuma pendência para organizar.')}`;
    }
    if (tab === 'atrasadas') {
      const list = live.filter((a) => !a.rec && app.isLate(a)).sort((x, y) => firstStamp(x) - firstStamp(y));
      return list.length ? `<p class="muted small">O contorno vinho indica que o horário planejado passou. Conclua, registre parcial ou reorganize.</p><p><button class="btn soft" data-a="replan-now">${U.icon('reset')} Reorganizar agenda</button></p><ul class="rows">${list.map((a) => app.row({ a, id: a.id }, opts)).join('')}</ul>` : U.empty('il-estrela', 'Nenhuma atividade atrasada.');
    }
    if (tab === 'concluidas') {
      const list = s.activities.filter((a) => !a.rec && M.done(a) && match(a)).sort((x, y) => String(y.doneAt || '').localeCompare(String(x.doneAt || '')));
      return list.length ? `<ul class="rows">${list.map((a) => app.row({ a, id: a.id }, Object.assign({ extra: a.doneAt ? `<span class="tag soft">em ${esc(T.shortDate(T.at(Date.parse(a.doneAt), s.settings.tz).date))}</span>` : '' }, opts))).join('')}</ul>` : U.empty('il-estrela', 'Nada concluído ainda.');
    }
    if (tab === 'recorrentes') {
      const list = live.filter((a) => a.rec);
      return list.length ? `<ul class="rows">${list.map((a) => app.row({ a, id: a.id }, opts)).join('')}</ul>` : U.empty('il-calendario', 'Nenhuma atividade recorrente. Crie uma e escolha “Repetir”.', '<button class="btn soft" data-a="new" data-kind="atividade">Nova atividade</button>');
    }
    if (tab === 'arquivadas') {
      const list = s.activities.filter((a) => a.archived && match(a));
      return list.length ? `<p class="muted small">Arquivadas não aparecem na agenda nem entram no planejamento. Atividades de provas já realizadas são arquivadas automaticamente.</p><ul class="rows">${list.map((a) => app.row({ a, id: a.id }, Object.assign({ noPomo: true, extra: a.archivedBy === 'prova' ? '<span class="tag gray">ciclo de prova encerrado</span>' : a.archivedBy === 'materia' ? '<span class="tag gray">matéria arquivada</span>' : '' }, opts))).join('')}</ul>` : U.empty('il-envelope', 'Nada arquivado.');
    }
    if (tab === 'lixeira') {
      return s.trash.length ? `<p class="muted small">Itens excluídos ficam aqui até você apagar de vez. O planejamento nunca recria uma atividade que você excluiu.</p>
        <p><button class="btn tiny ghost danger-txt" data-a="trash-empty">${U.icon('trash')} Esvaziar lixeira</button></p>
        <ul class="rows">${s.trash.map((t) => `<li class="row trash-row"><span class="row-ic">${U.icon('trash')}</span><span class="row-main static"><span class="row-time">${esc({ activity: 'Atividade', event: 'Compromisso', assessment: 'Avaliação', topic: 'Assunto', subject: 'Matéria' }[t.kind] || t.kind)} · excluído em ${esc(T.shortDate(T.at(Date.parse(t.deletedAt), s.settings.tz).date))}</span><span class="row-title">${esc(t.title)}</span></span>
          <button class="btn tiny soft" data-a="trash-restore" data-id="${at(t.id)}">${U.icon('undo')} Restaurar</button><button class="icon-btn danger-ic" data-a="trash-purge" data-id="${at(t.id)}" aria-label="Apagar definitivamente" title="Apagar definitivamente">${U.icon('x')}</button></li>`).join('')}</ul>` : U.empty('il-envelope', 'A lixeira está vazia.');
    }
    const list = live.filter((a) => !a.rec).sort((x, y) => firstStamp(x) - firstStamp(y));
    return list.length ? `<ul class="rows">${list.map((a) => app.row({ a, id: a.id }, opts)).join('')}</ul>` : U.empty('il-checklist', 'Nenhuma atividade encontrada.');
  }

  function filters() {
    const s = S();
    const x = f();
    const sel = (name, map, val, all) => `<select data-c="atv-f" data-k="${name}" aria-label="${all}"><option value="">${all}</option>${map}</select>`;
    const subs = s.subjects.map((v) => `<option value="${at(v.id)}"${x.subject === v.id ? ' selected' : ''}>${esc(v.name)}</option>`).join('') + `<option value="_"${x.subject === '_' ? ' selected' : ''}>Sem matéria</option>`;
    const types = s.settings.categories.map((c) => `<option value="${at(c.id)}"${x.type === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
    const any = x.subject || x.type || x.priority || x.status || x.q;
    return `<div class="filters-bar">
      <label class="search-in">${U.icon('search')}<span class="visually-hidden">Buscar atividade</span><input type="search" placeholder="Buscar" value="${at(x.q)}" data-i="atv-q"></label>
      ${sel('subject', subs, x.subject, 'Todas as matérias')}${sel('type', types, x.type, 'Todos os tipos')}
      ${sel('priority', U.opts(M.PRIORITY, x.priority), x.priority, 'Toda prioridade')}${sel('status', U.opts(M.STATUS, x.status), x.status, 'Todo status')}
      ${any ? `<button class="btn tiny ghost" data-a="atv-clear">Limpar</button>` : ''}
    </div>`;
  }
  app.changes['atv-f'] = (el) => {
    f()[el.getAttribute('data-k')] = el.value;
    app.render();
  };
  let qTimer = null;
  app.changes['atv-q'] = (el) => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      f().q = el.value;
      const pos = el.selectionStart;
      app.render();
      const n = document.querySelector('[data-i="atv-q"]');
      if (n) {
        n.focus();
        n.setSelectionRange(pos, pos);
      }
    }, 250);
  };
  H['atv-clear'] = () => {
    Object.assign(f(), { subject: '', type: '', priority: '', status: '', q: '' });
    app.render();
  };
  H['atv-tab'] = (el) => {
    f().tab = el.getAttribute('data-v');
    app.ui.selected.clear();
    app.render();
  };

  /* ---------- lote ---------- */
  function batchBar() {
    if (!app.ui.selectMode) return '';
    const n = app.ui.selected.size;
    const arch = f().tab === 'arquivadas';
    return `<div class="batch-bar" role="toolbar" aria-label="Ações em lote"><b>${n} ${n === 1 ? 'selecionada' : 'selecionadas'}</b>
      <button class="btn tiny soft" data-a="sel-all">Selecionar todas</button>
      <span class="batch-actions">
        <button class="btn tiny soft" data-a="batch" data-op="complete" ${n ? '' : 'disabled'}>${U.icon('check')} Concluir</button>
        <button class="btn tiny soft" data-a="batch" data-op="priority" ${n ? '' : 'disabled'}>Prioridade</button>
        <button class="btn tiny soft" data-a="batch" data-op="type" ${n ? '' : 'disabled'}>Tipo</button>
        <button class="btn tiny soft" data-a="batch" data-op="date" ${n ? '' : 'disabled'}>${U.icon('cal')} Data</button>
        <button class="btn tiny soft" data-a="batch" data-op="duplicate" ${n ? '' : 'disabled'}>${U.icon('copy')} Duplicar</button>
        <button class="btn tiny soft" data-a="batch" data-op="${arch ? 'unarchive' : 'archive'}" ${n ? '' : 'disabled'}>${U.icon('archive')} ${arch ? 'Desarquivar' : 'Arquivar'}</button>
        <button class="btn tiny danger" data-a="batch" data-op="trash" ${n ? '' : 'disabled'}>${U.icon('trash')} Excluir</button>
      </span><button class="btn tiny ghost" data-a="sel-mode">Sair</button></div>`;
  }
  H['sel-mode'] = () => {
    app.ui.selectMode = !app.ui.selectMode;
    app.ui.selected.clear();
    app.render();
  };
  app.changes.sel = (el) => {
    if (el.checked) app.ui.selected.add(el.value);
    else app.ui.selected.delete(el.value);
    const b = document.querySelector('.batch-bar b');
    const n = app.ui.selected.size;
    if (b) b.textContent = n + (n === 1 ? ' selecionada' : ' selecionadas');
    document.querySelectorAll('.batch-bar [data-op]').forEach((x) => (x.disabled = !n));
  };
  H['sel-all'] = () => {
    document.querySelectorAll('[data-c="sel"]').forEach((c) => app.ui.selected.add(c.value));
    app.render();
  };
  H.batch = async (el) => {
    const op = el.getAttribute('data-op');
    const ids = [...app.ui.selected];
    if (!ids.length) return;
    let value = null;
    if (op === 'priority') {
      value = await U.choose({ title: 'Prioridade de ' + ids.length + ' atividade(s)', options: Object.keys(M.PRIORITY).map((k) => ({ value: k, label: M.PRIORITY[k] })) });
      if (!value) return;
    } else if (op === 'type') {
      value = await U.choose({ title: 'Tipo de ' + ids.length + ' atividade(s)', options: S().settings.categories.map((c) => ({ value: c.id, label: c.name })) });
      if (!value) return;
    } else if (op === 'date') {
      value = await askDate(ids.length);
      if (!value) return;
    } else if (op === 'trash') {
      const ok = await U.confirm({ title: 'Excluir em lote', text: ids.length + ' atividade(s) irão para a lixeira (dá para restaurar).', ok: 'Excluir', danger: true });
      if (!ok) return;
    }
    const replan = ['complete', 'date', 'trash', 'archive', 'unarchive', 'priority'].includes(op);
    app.commit((st) => A.batch(st, ids, op, value), replan ? { replan: 'stable', label: 'Edição em lote' } : {});
    app.ui.selected.clear();
    app.render();
    U.toast({ complete: 'Concluídas.', priority: 'Prioridade alterada.', type: 'Tipo alterado.', date: 'Data alterada (horários fixados).', duplicate: 'Cópias criadas em Pendências.', archive: 'Arquivadas.', unarchive: 'Desarquivadas.', trash: 'Enviadas para a lixeira.' }[op]);
  };
  function askDate(n) {
    return new Promise((resolve) => {
      let done = false;
      const m = U.modal(`<form class="mform" data-date-form><div class="mbody"><p class="muted small">Mesma hora, nova data. As atividades passam a ter horário fixo (a reorganização automática não mexe nelas).</p>
        <label class="fld"><span>Nova data</span><input type="date" name="d" value="${at(app.today())}" required></label>
        <p class="muted small">ou adiar todas por</p><div class="chips">${[1, 2, 7].map((k) => `<button type="button" class="chip-btn" data-shift="${k}">+${k} ${k === 1 ? 'dia' : 'dias'}</button>`).join('')}</div></div>
        <div class="mfoot"><button type="button" class="btn ghost" data-a="modal-close">Cancelar</button><button class="btn primary">Aplicar</button></div></form>`, { title: 'Reagendar ' + n + ' atividade(s)', onClose: () => !done && resolve(null) });
      const fin = (v) => {
        done = true;
        U.close();
        resolve(v);
      };
      m.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const v = m.querySelector('[name=d]').value;
        if (T.isDate(v)) fin({ date: v });
      });
      m.querySelectorAll('[data-shift]').forEach((b) => b.addEventListener('click', () => fin({ shift: +b.getAttribute('data-shift') })));
    });
  }

  /* ---------- pendências / lixeira ---------- */
  H['auto-place'] = (el) => {
    const id = el.getAttribute('data-id');
    const r = app.commit((st) => A.autoPlace(st, id), { replan: 'stable', label: 'Encontrar horário' });
    const a = M.activity(S(), id);
    const p = M.scheduledParts(a)[0];
    if (p) U.toast('Marcada para ' + T.shortDate(p.date) + ', ' + T.hm(p.start) + '.', { action: 'Desfazer', onAction: () => H['undo-replan']() });
    else {
      const u = (S().schedule.unplaced || []).find((x) => x.id === id);
      U.toast('Não há horário livre que respeite os limites' + (u ? ' (' + (REASON[u.reason] || u.reason) + ')' : '') + '. Ela continua nas pendências.', { kind: 'warn', ms: 7000 });
    }
    return r;
  };
  H['trash-restore'] = (el) => {
    app.commit((st) => A.restore(st, el.getAttribute('data-id')), { replan: 'stable', label: 'Item restaurado' });
    U.toast('Restaurado.');
  };
  H['trash-purge'] = async (el) => {
    const ok = await U.confirm({ title: 'Apagar definitivamente', text: 'Este item não poderá ser recuperado.', ok: 'Apagar', danger: true });
    if (!ok) return;
    app.commit((st) => A.purge(st, el.getAttribute('data-id')));
  };
  H['trash-empty'] = async () => {
    const ok = await U.confirm({ title: 'Esvaziar lixeira', text: 'Todos os ' + S().trash.length + ' itens serão apagados definitivamente.', ok: 'Esvaziar', danger: true });
    if (!ok) return;
    app.commit((st) => A.emptyTrash(st));
  };

  app.views.atividades = {
    render() {
      const c = counts();
      const tab = f().tab;
      const showFilters = !['lixeira'].includes(tab);
      return `<div class="page-head"><h1 class="h1">Atividades</h1><span class="inline">
          ${tab !== 'lixeira' ? `<button class="btn tiny ${app.ui.selectMode ? 'primary' : 'ghost'}" data-a="sel-mode">${U.icon('check')} Selecionar</button>` : ''}
          <button class="btn primary" data-a="new" data-kind="atividade">${U.icon('plus')} Nova</button></span></div>
        <div class="tabs" role="tablist" aria-label="Listas de atividades">${TABS.map(([k, l]) => `<button role="tab" class="tab${tab === k ? ' on' : ''}" aria-selected="${tab === k}" data-a="atv-tab" data-v="${k}">${l}${c[k] ? `<span class="count${k === 'atrasadas' ? ' bad' : ''}">${c[k]}</span>` : ''}</button>`).join('')}</div>
        ${showFilters ? filters() : ''}
        ${batchBar()}
        <div class="atv-list">${listFor(tab)}</div>`;
    }
  };
})();
