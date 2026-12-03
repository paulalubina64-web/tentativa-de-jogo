/* Lúbina Planner · Agenda: dia (padrão), semana (começa na segunda) e mês. */
(function () {
  'use strict';
  const app = L.app;
  const T = L.time;
  const M = L.model;
  const C = L.cal;
  const U = L.ui;
  const esc = U.esc;
  const at = U.attr;
  const S = () => app.state;
  const H = app.handlers;
  const ag = () => app.ui.agenda;
  const isDoneIt = (it) => (it.occ ? it.status === 'concluida' : M.done(it.a) || it.partDone);

  /* ---------- filtros (só visualização) ---------- */
  function visible(it) {
    const h = app.ui.hidden;
    if (!h.size) return true;
    if (it.kind === 'act') {
      const st = it.occ ? it.status : isDoneIt(it) ? 'concluida' : it.a.status;
      return !h.has('sub:' + (it.a.subjectId || '_')) && !h.has('type:' + it.a.type) && !h.has('st:' + st);
    }
    if (it.kind === 'exam' || it.kind === 'due') return !h.has('exam');
    if (it.kind === 'break') return !h.has('break');
    return !h.has('ev:' + it.type);
  }
  const itemsOn = (d) => C.dayItems(S(), d).filter(visible);

  /* ---------- cabeçalho ---------- */
  function toolbar() {
    const a = ag();
    const d = a.date;
    let title;
    if (a.view === 'dia') title = T.longDate(d);
    else if (a.view === 'semana') {
      const ws = T.weekStart(d);
      title = 'Semana de ' + T.ddmm(ws) + ' a ' + T.ddmm(T.addDays(ws, 6));
    } else title = T.monthTitle(d);
    const nf = app.ui.hidden.size;
    return `<div class="ag-bar">
      <div class="seg" role="group" aria-label="Visualização">${[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']].map(([k, l]) => `<button class="seg-b${a.view === k ? ' on' : ''}" data-a="ag-view" data-v="${k}" aria-pressed="${a.view === k}">${l}</button>`).join('')}</div>
      <div class="ag-nav">
        <button class="icon-btn" data-a="ag-step" data-v="-1" aria-label="Anterior">${U.icon('left')}</button>
        <button class="btn tiny soft" data-a="ag-today">Hoje</button>
        <button class="icon-btn" data-a="ag-step" data-v="1" aria-label="Próximo">${U.icon('right')}</button>
        <label class="ag-date"><span class="visually-hidden">Ir para a data</span><input type="date" value="${at(d)}" data-c="ag-date"></label>
        <button class="btn tiny ${nf ? 'primary' : 'ghost'}" data-a="ag-filters">${U.icon('filter')} Filtros${nf ? ' (' + nf + ')' : ''}</button>
      </div></div>
      <h1 class="h1 ag-title">${esc(title)}</h1>`;
  }
  H['ag-view'] = (el) => {
    ag().view = el.getAttribute('data-v');
    app.render();
  };
  H['ag-today'] = () => {
    ag().date = app.today();
    app.render();
  };
  function step(n) {
    const a = ag();
    if (a.view === 'dia') a.date = T.addDays(a.date, n);
    else if (a.view === 'semana') a.date = T.addDays(a.date, 7 * n);
    else a.date = T.addMonths(T.monthStart(a.date), n);
    app.render();
  }
  H['ag-step'] = (el) => step(+el.getAttribute('data-v'));
  app.changes['ag-date'] = (el) => {
    if (!T.isDate(el.value)) return;
    ag().date = el.value;
    app.render();
  };
  H['ag-day'] = (el) => {
    ag().date = el.getAttribute('data-date');
    ag().view = 'dia';
    app.render();
  };

  H['ag-filters'] = () => {
    const s = S();
    const h = app.ui.hidden;
    const box = (key, label, color) => `<label class="check"><input type="checkbox" data-multi name="f" value="${at(key)}" ${h.has(key) ? '' : 'checked'}><span>${color ? `<i class="dot" style="--c:${at(color)}"></i>` : ''}${esc(label)}</span></label>`;
    U.modal(`<form data-form="ag-filters"><div class="mbody filters" data-multi>
      <p class="muted small">Os filtros só escondem itens da visualização. Nada é apagado e o planejamento não muda.</p>
      <fieldset><legend>Matérias</legend>${s.subjects.map((x) => box('sub:' + x.id, x.name, x.color)).join('')}${box('sub:_', 'Sem matéria')}</fieldset>
      <fieldset><legend>Agenda</legend>${box('exam', 'Provas e avaliações')}${Object.keys(M.EVENT_TYPES).map((k) => box('ev:' + k, M.EVENT_TYPES[k])).join('')}${box('break', 'Intervalos')}</fieldset>
      <fieldset><legend>Tipos de atividade</legend>${s.settings.categories.map((c) => box('type:' + c.id, c.name, c.color)).join('')}</fieldset>
      <fieldset><legend>Status</legend>${Object.keys(M.STATUS).map((k) => box('st:' + k, M.STATUS[k])).join('')}</fieldset>
    </div><div class="mfoot"><button type="button" class="btn ghost" data-a="ag-filters-clear">Mostrar tudo</button><button class="btn primary">Aplicar</button></div></form>`, { title: 'Filtros da agenda', wide: true });
  };
  app.forms['ag-filters'] = (d, form) => {
    const on = new Set([].concat(d.f || []));
    app.ui.hidden = new Set([...form.querySelectorAll('input[name=f]')].map((x) => x.value).filter((v) => !on.has(v)));
    U.close();
    app.render();
  };
  H['ag-filters-clear'] = () => {
    app.ui.hidden = new Set();
    U.close();
    app.render();
  };

  /* ---------- dia: linha do tempo proporcional ---------- */
  const ppm = () => (S().settings.density === 'compacta' ? 1.2 : 1.6); // pixels por minuto
  function layout(items) {
    // colunas para itens sobrepostos (intervalos não ocupam coluna)
    const blocks = items.filter((it) => it.kind !== 'break' && it.start != null).sort((x, y) => x.start - y.start || y.end - x.end);
    let group = [];
    let groupEnd = -1;
    const flush = () => {
      const cols = [];
      group.forEach((b) => {
        let c = cols.findIndex((end) => end <= b.start);
        if (c < 0) {
          c = cols.length;
          cols.push(0);
        }
        cols[c] = b.end;
        b._col = c;
      });
      group.forEach((b) => (b._cols = cols.length));
      group = [];
    };
    blocks.forEach((b) => {
      if (b.start >= groupEnd && group.length) flush();
      group.push(b);
      groupEnd = Math.max(groupEnd, b.end);
    });
    if (group.length) flush();
    return blocks;
  }
  function dayView() {
    const s = S();
    const d = ag().date;
    const all = itemsOn(d);
    const untimed = all.filter((it) => it.start == null);
    const timed = all.filter((it) => it.start != null);
    const av = C.availability(s, d);
    let from = Math.min(s.settings.dayStart, ...timed.map((x) => x.start), ...(av.windows || []).map((w) => w.s));
    let to = Math.max(s.settings.dayEnd, ...timed.map((x) => x.end), ...(av.windows || []).map((w) => w.e));
    from = Math.max(0, Math.floor(from / 60) * 60);
    to = Math.min(1440, Math.ceil(to / 60) * 60);
    const k = ppm();
    const h = (to - from) * k;
    const lines = [];
    for (let m = from; m <= to; m += 30) lines.push(`<div class="tl-line${m % 60 ? ' half' : ''}" style="top:${(m - from) * k}px">${m % 60 || m === 1440 ? '' : `<span>${T.hm(m)}</span>`}</div>`);
    const wins = (av.windows || []).map((w) => `<div class="tl-win" style="top:${(Math.max(w.s, from) - from) * k}px;height:${(Math.min(w.e, to) - Math.max(w.s, from)) * k}px" aria-hidden="true"></div>`).join('');
    const breaks = timed.filter((it) => it.kind === 'break').map((b) => `<div class="blk brk" style="top:${(b.start - from) * k}px;height:${Math.max(4, (b.end - b.start) * k)}px" title="Intervalo ${T.hm(b.start)}–${T.hm(b.end)}"><span>Intervalo · ${T.dur(b.end - b.start)}</span></div>`).join('');
    const blocks = layout(timed).map((it) => block(it, from, k)).join('');
    const study = all.filter((it) => it.kind === 'act').reduce((x, it) => x + it.dur, 0);
    const prog = L.actions.dayProgress(s, d);
    return `<div class="day-head">
        <p class="muted small">${av.windows && av.windows.length ? 'Disponível: ' + av.windows.map((w) => T.hm(w.s) + '–' + T.hm(w.e)).join(', ') + ' · limite ' + T.dur(av.cap) + ' líquidas' : 'Sem horário de estudo declarado neste dia'}${av.note ? ' · ' + esc(av.note) : ''}</p>
        <p class="muted small">${study ? T.dur(study) + ' de estudo planejado · ' : ''}${prog.done}/${prog.total} concluídas</p>
      </div>
      ${untimed.length ? `<ul class="rows compact">${untimed.map((it) => app.anyRow(it)).join('')}</ul>` : ''}
      <div class="tl-wrap" data-swipe>
        <div class="tl" style="height:${h}px" data-a="ag-slot" data-from="${from}" data-k="${k}" data-date="${at(d)}" aria-label="Linha do tempo de ${at(T.longDate(d))}. Clique num horário vazio para adicionar.">
          ${wins}${lines.join('')}${breaks}${blocks}
        </div>
      </div>
      ${timed.length || untimed.length ? '' : U.empty('il-calendario', 'Nada marcado neste dia.', `<button class="btn soft" data-a="new" data-kind="atividade" data-date="${at(d)}">Adicionar atividade</button>`)}
      <p class="muted small tl-hint">Toque num bloco para editar. Arraste a alça inferior de uma atividade para mudar a duração. Deslize para os lados para trocar de dia.</p>`;
  }
  const EV_ICON = { compromisso: 'heart', refeicao: 'meal', descanso: 'coffee', indisponivel: 'lock' };
  function block(it, from, k) {
    const s = S();
    const top = (it.start - from) * k;
    const hgt = Math.max(18, (it.end - it.start) * k - 2);
    const w = 100 / (it._cols || 1);
    const pos = `top:${top}px;height:${hgt}px;left:calc(${(it._col || 0) * w}% + 2px);width:calc(${w}% - 4px)`;
    const small = hgt < 40;
    const time = T.hm(it.start) + '–' + T.hm(it.end);
    if (it.kind === 'act') {
      const a = it.a;
      const sub = M.subject(s, a.subjectId);
      const dn = isDoneIt(it);
      const late = !dn && app.isLate(a, it.occ);
      const canResize = !dn && !a.rec && it.part && !it.partDone && !a.archived;
      return `<div class="blk act${dn ? ' done' : ''}${late ? ' late' : ''}${small ? ' small' : ''}${a.status === 'andamento' ? ' running' : ''}" style="${pos};--c:${at(sub ? sub.color : '#D9739A')}" data-a="open-act" data-id="${at(a.id)}" data-occ="${at(it.occ || '')}" role="button" tabindex="0" aria-label="${at(a.title + ', ' + time + (dn ? ', concluída' : late ? ', atrasada' : ''))}">
        <span class="b-time">${time}${it.partCount > 1 ? ' · parte ' + (it.partIndex + 1) + '/' + it.partCount : ''}${dn ? ' · ✓' : ''}</span>
        <span class="b-title">${U.icon(U.TYPE_ICON[a.type] || 'list')}${esc(a.title)}</span>
        ${!small && sub ? `<span class="b-sub">${esc(sub.name)} · ${esc(M.PRIORITY[a.priority])}</span>` : ''}
        ${canResize ? `<span class="rsz" data-a="noop" data-rsz data-id="${at(a.id)}" data-pi="${it.partIndex}" data-date="${at(it.date)}" data-start="${it.start}" data-dur="${it.dur}" aria-hidden="true"></span>` : ''}
      </div>`;
    }
    if (it.kind === 'exam' || it.kind === 'due') {
      const sub = M.subject(s, it.as.subjectId);
      return `<div class="blk exam" style="${pos};--c:${at(sub ? sub.color : '#98153F')}" data-a="open-as" data-id="${at(it.id)}" role="button" tabindex="0">
        <span class="b-time">${time}${it.tbd ? ' · horário a confirmar' : ''}</span><span class="b-title">${U.icon('flag')}${esc(it.title)}</span></div>`;
    }
    return `<div class="blk ev ev-${at(it.type)}${small ? ' small' : ''}" style="${pos}" data-a="open-ev" data-id="${at(it.id)}" data-occ="${at(it.occ || '')}" role="button" tabindex="0">
      <span class="b-time">${time}</span><span class="b-title">${U.icon(EV_ICON[it.type] || 'cal')}${esc(it.title)}</span></div>`;
  }
  // clique num horário vazio: criar atividade ou compromisso já com a hora
  H['ag-slot'] = async (el, e) => {
    if (e.target !== el && !e.target.classList.contains('tl-line') && !e.target.classList.contains('tl-win')) return;
    const r = el.getBoundingClientRect();
    const from = +el.getAttribute('data-from');
    const k = +el.getAttribute('data-k');
    const min = Math.max(0, Math.min(1425, Math.round((from + (e.clientY - r.top) / k) / 15) * 15));
    const date = el.getAttribute('data-date');
    const kind = await U.choose({ title: 'Adicionar às ' + T.hm(min), text: T.longDate(date), options: [{ value: 'act', label: 'Atividade de estudo' }, { value: 'compromisso', label: 'Compromisso' }, { value: 'refeicao', label: 'Refeição' }, { value: 'descanso', label: 'Pausa / descanso' }] });
    if (!kind) return;
    if (kind === 'act') app.openActivity(null, null, { date, start: min });
    else app.openEvent(null, null, { type: kind, date, start: min, end: Math.min(1440, min + (kind === 'refeicao' ? 60 : kind === 'descanso' ? 15 : 60)), title: kind === 'refeicao' ? 'Refeição' : kind === 'descanso' ? 'Descanso' : '' });
  };
  // teclado: Enter/Espaço em blocos com role=button
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.blk[role=button]')) {
      e.preventDefault();
      e.target.click();
    }
  });

  /* ---------- redimensionar (muda a duração, com validação de conflito) ---------- */
  function bindResize(main) {
    main.querySelectorAll('[data-rsz]').forEach((hd) => {
      hd.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const blk = hd.closest('.blk');
        const k = ppm();
        const y0 = e.clientY;
        const h0 = blk.getBoundingClientRect().height;
        const dur0 = +hd.getAttribute('data-dur');
        const start = +hd.getAttribute('data-start');
        let dur = dur0;
        app.dragging = true;
        blk.classList.add('resizing');
        hd.setPointerCapture(e.pointerId);
        const tag = blk.querySelector('.b-time');
        const tag0 = tag.textContent;
        const move = (ev) => {
          dur = Math.max(5, Math.min(1440 - start, dur0 + Math.round((ev.clientY - y0) / k / 5) * 5));
          blk.style.height = Math.max(18, h0 + (dur - dur0) * k) + 'px';
          tag.textContent = T.hm(start) + '–' + T.hm(start + dur) + ' · ' + T.dur(dur);
        };
        const up = async () => {
          hd.removeEventListener('pointermove', move);
          hd.removeEventListener('pointerup', up);
          hd.removeEventListener('pointercancel', up);
          app.dragging = false;
          blk.classList.remove('resizing');
          if (dur === dur0) {
            tag.textContent = tag0;
            return;
          }
          await applyResize(hd.getAttribute('data-id'), +hd.getAttribute('data-pi'), hd.getAttribute('data-date'), start, dur0, dur);
        };
        hd.addEventListener('pointermove', move);
        hd.addEventListener('pointerup', up);
        hd.addEventListener('pointercancel', up);
      });
    });
  }
  async function applyResize(id, pi, date, start, dur0, dur) {
    const s = S();
    const a = M.activity(s, id);
    if (!a) return app.render();
    const delta = dur - dur0;
    const cf = C.conflicts(s, date, start, start + dur, id).filter((c) => !(c.item.kind === 'act' && c.item.partDone));
    let pin = false;
    if (cf.length && delta > 0) {
      const ok = await U.confirm({ title: 'Conflito de horário', text: 'Com ' + T.dur(dur) + ', o bloco passa a sobrepor: ' + cf.map((c) => c.item.title || c.item.a.title).slice(0, 3).join(', ') + '. Manter assim mesmo? (Atividades automáticas em conflito serão remarcadas.)', ok: 'Manter' });
      if (!ok) return app.render();
      pin = cf.some((c) => c.item.kind !== 'act');
    } else {
      const ok = await U.confirm({ title: 'Mudar duração', text: a.title + ': ' + T.dur(a.dur) + ' → ' + T.dur(a.dur + delta) + ' no total' + (a.parts.length > 1 ? ' (esta parte: ' + T.dur(dur0) + ' → ' + T.dur(dur) + ')' : '') + '.', ok: 'Confirmar' });
      if (!ok) return app.render();
    }
    app.commit((st) => {
      const x = M.activity(st, id);
      const p = x.parts[pi];
      if (!p) return;
      p.dur = dur;
      x.dur = Math.max(5, x.dur + delta);
      if (x.plan) x.plan.userDur = true;
      if (pin) x.pinned = true;
      x.updatedAt = new Date(T.nowMs()).toISOString();
    }, { replan: 'stable', label: 'Duração alterada na agenda' });
    U.toast('Duração atualizada para ' + T.dur(M.activity(S(), id).dur) + '.');
  }

  /* ---------- deslizar para trocar de dia/semana/mês ---------- */
  function bindSwipe(main) {
    const w = main.querySelector('[data-swipe]') || main.querySelector('.ag-body');
    if (!w) return;
    let x0 = null;
    let y0 = null;
    w.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || e.target.closest('[data-rsz]')) return (x0 = null);
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
    }, { passive: true });
    w.addEventListener('touchend', (e) => {
      if (x0 == null || app.dragging) return;
      const dx = e.changedTouches[0].clientX - x0;
      const dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) step(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  /* ---------- semana ---------- */
  function weekView() {
    const ws = T.weekStart(ag().date);
    const today = app.today();
    const days = T.range(ws, T.addDays(ws, 6));
    return `<div class="week ag-body" data-swipe>${days.map((d) => {
      const items = itemsOn(d).filter((it) => it.kind !== 'break');
      const study = items.filter((it) => it.kind === 'act').reduce((x, it) => x + it.dur, 0);
      const exam = items.some((it) => it.kind === 'exam');
      return `<section class="wk-day${d === today ? ' today' : ''}${exam ? ' has-exam' : ''}">
        <button class="wk-head" data-a="ag-day" data-date="${at(d)}"><b>${esc(T.WD_SHORT[T.weekday(d)])}</b><span>${T.ddmm(d)}</span>${study ? `<small>${T.dur(study)}</small>` : ''}</button>
        <ul class="wk-list">${items.map((it) => wkItem(it)).join('') || '<li class="muted small wk-empty">—</li>'}</ul></section>`;
    }).join('')}</div>`;
  }
  function wkItem(it) {
    const s = S();
    if (it.kind === 'act') {
      const sub = M.subject(s, it.a.subjectId);
      const dn = isDoneIt(it);
      return `<li><button class="wk-it act${dn ? ' done' : ''}${!dn && app.isLate(it.a, it.occ) ? ' late' : ''}" style="--c:${at(sub ? sub.color : '#D9739A')}" data-a="open-act" data-id="${at(it.id)}" data-occ="${at(it.occ || '')}"><span>${T.hm(it.start)}</span>${esc(it.a.title)}</button></li>`;
    }
    if (it.kind === 'exam' || it.kind === 'due') return `<li><button class="wk-it exam" data-a="open-as" data-id="${at(it.id)}"><span>${it.start != null ? T.hm(it.start) : ''}</span>${U.icon('flag')}${esc(it.title)}</button></li>`;
    return `<li><button class="wk-it ev ev-${at(it.type)}" data-a="open-ev" data-id="${at(it.id)}" data-occ="${at(it.occ || '')}"><span>${T.hm(it.start)}</span>${esc(it.title)}</button></li>`;
  }

  /* ---------- mês ---------- */
  function monthView() {
    const ms = T.monthStart(ag().date);
    const start = T.weekStart(ms);
    const today = app.today();
    const nDays = T.daysInMonth(ms);
    const end = T.addDays(start, Math.ceil((T.diffDays(start, ms) + nDays) / 7) * 7 - 1);
    const cells = T.range(start, end).map((d) => {
      const out = d.slice(0, 7) !== ms.slice(0, 7);
      const items = itemsOn(d).filter((it) => it.kind !== 'break');
      const exams = items.filter((it) => it.kind === 'exam');
      const acts = items.filter((it) => it.kind === 'act');
      const evs = items.filter((it) => it.kind === 'event');
      const dn = acts.filter(isDoneIt).length;
      const subs = [...new Set(acts.map((it) => it.a.subjectId))].map((id) => M.subject(S(), id)).filter(Boolean);
      return `<button class="mo-cell${out ? ' out' : ''}${d === today ? ' today' : ''}${exams.length ? ' has-exam' : ''}" data-a="ag-day" data-date="${at(d)}" aria-label="${at(T.longDate(d) + (exams.length ? ', prova: ' + exams.map((x) => x.title).join(', ') : '') + (acts.length ? ', ' + acts.length + ' atividades' : ''))}">
        <span class="mo-n">${+d.slice(8)}</span>
        ${exams.map((x) => `<span class="mo-exam">${U.icon('flag')}${esc(x.title.replace(/^Prova de /, ''))}</span>`).join('')}
        ${acts.length ? `<span class="mo-acts">${subs.map((x) => `<i class="dot" style="--c:${at(x.color)}"></i>`).join('')}${dn}/${acts.length}</span>` : ''}
        ${evs.length ? `<span class="mo-ev">${evs.length} ${evs.length === 1 ? 'compromisso' : 'compromissos'}</span>` : ''}
      </button>`;
    });
    return `<div class="month ag-body" data-swipe><div class="mo-wd">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((w) => `<span>${w}</span>`).join('')}</div><div class="mo-grid">${cells.join('')}</div></div>`;
  }

  app.views.agenda = {
    render() {
      if (!ag().date) ag().date = app.today();
      const v = ag().view;
      return toolbar() + (v === 'semana' ? weekView() : v === 'mes' ? monthView() : dayView());
    },
    after(main) {
      bindResize(main);
      bindSwipe(main);
    }
  };
})();
