/* Lúbina Planner · Configurações: Aparência, Agenda, Atividades, Pomodoro e Dados. */
(function () {
  'use strict';
  const app = L.app;
  const T = L.time;
  const M = L.model;
  const A = L.actions;
  const U = L.ui;
  const esc = U.esc;
  const at = U.attr;
  const S = () => app.state;
  const H = app.handlers;
  const F = app.forms;
  const TABS = [['aparencia', 'Aparência'], ['agenda', 'Agenda'], ['atividades', 'Atividades'], ['pomodoro', 'Pomodoro'], ['dados', 'Dados']];
  const winText = (ws) => (ws || []).map((w) => T.hhmm(w.s) + '–' + (w.e >= 1440 ? '24:00' : T.hhmm(w.e))).join(', ');
  function parseWins(txt) {
    const out = [];
    const parts = String(txt || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean);
    for (const p of parts) {
      const m = /^(\d{1,2}[:h]\d{2})\s*[-–a]+\s*(\d{1,2}[:h]\d{2})$/.exec(p.replace(/\s+às\s+/, '-'));
      if (!m) return null;
      const s = T.parseHM(m[1]);
      const e = m[2] === '24:00' || m[2] === '24h00' ? 1440 : T.parseHM(m[2]);
      if (s == null || e == null || e <= s) return null;
      out.push({ s, e });
    }
    out.sort((a, b) => a.s - b.s);
    for (let i = 1; i < out.length; i++) if (out[i].s < out[i - 1].e) return null;
    return out;
  }
  const hours = (min) => Math.round((min / 60) * 100) / 100;
  const fromHours = (h) => Math.max(0, Math.round((+h || 0) * 60));

  /* ======================= Aparência ======================= */
  function aparencia() {
    const st = S().settings;
    const order = st.home.order;
    const names = Object.fromEntries(M.HOME_SECTIONS);
    return `<form data-form="cfg-look" class="card cfg">
        <h2 class="h2">Leitura</h2>
        <fieldset class="fld"><legend>Tamanho do texto</legend><div class="seg">${[['p', 'Pequeno'], ['m', 'Médio'], ['g', 'Grande'], ['xg', 'Extra grande']].map(([k, l]) => `<label class="seg-b radio${st.textSize === k ? ' on' : ''}"><input type="radio" name="textSize" value="${k}" ${st.textSize === k ? 'checked' : ''} data-c="cfg-live">${l}</label>`).join('')}</div></fieldset>
        <fieldset class="fld"><legend>Densidade</legend><div class="seg">${[['confortavel', 'Confortável'], ['compacta', 'Compacta']].map(([k, l]) => `<label class="seg-b radio${st.density === k ? ' on' : ''}"><input type="radio" name="density" value="${k}" ${st.density === k ? 'checked' : ''} data-c="cfg-live">${l}</label>`).join('')}</div></fieldset>
      </form>
      <section class="card cfg"><h2 class="h2">Seções do Início</h2>
        <p class="muted small">Reordene e esconda seções. Os avisos essenciais (déficit, atrasos, conflitos e Pomodoro em andamento) sempre aparecem. O cabeçalho fica sempre no topo.</p>
        <ul class="order-list">${order.map((k, i) => `<li><label class="check"><input type="checkbox" data-c="home-vis" data-k="${k}" ${st.home.hidden.includes(k) ? '' : 'checked'}><span>${esc(names[k] || k)}</span></label>
          <span class="inline"><button class="icon-btn" data-a="home-move" data-k="${k}" data-v="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${at(names[k])}">${U.icon('up')}</button><button class="icon-btn" data-a="home-move" data-k="${k}" data-v="1" ${i === order.length - 1 ? 'disabled' : ''} aria-label="Descer ${at(names[k])}">${U.icon('down')}</button></span></li>`).join('')}</ul>
      </section>`;
  }
  app.changes['cfg-live'] = (el) => {
    app.commit((s) => {
      s.settings[el.name] = el.value;
    });
  };
  app.changes['home-vis'] = (el) => {
    const k = el.getAttribute('data-k');
    app.commit((s) => {
      const h = s.settings.home.hidden.filter((x) => x !== k);
      if (!el.checked) h.push(k);
      s.settings.home.hidden = h;
    });
  };
  H['home-move'] = (el) => {
    const k = el.getAttribute('data-k');
    const d = +el.getAttribute('data-v');
    app.commit((s) => {
      const o = s.settings.home.order;
      const i = o.indexOf(k);
      const j = i + d;
      if (j < 0 || j >= o.length) return;
      [o[i], o[j]] = [o[j], o[i]];
    });
    const b = document.querySelector(`[data-a="home-move"][data-k="${k}"][data-v="${d}"]:not([disabled])`) || document.querySelector(`[data-a="home-move"][data-k="${k}"]:not([disabled])`);
    if (b) b.focus();
  };

  /* ======================= Agenda ======================= */
  function agenda() {
    const s = S();
    const st = s.settings;
    const ex = Object.keys(s.availability).sort();
    const today = app.today();
    return `<section class="card cfg"><h2 class="h2">Planejamento</h2>
        <p class="muted small">A reorganização é automática quando algo relevante muda (data de prova, duração, conclusão, compromisso novo…). Itens concluídos, em andamento, fixados, provas, compromissos, refeições e períodos indisponíveis nunca são movidos.</p>
        <div class="inline wrap"><button class="btn soft" data-a="replan-now">${U.icon('reset')} Reorganizar agora</button><button class="btn soft" data-a="replan-full">Refazer planejamento</button><button class="btn soft" data-a="deficit">${U.icon('scale')} Viabilidade</button><button class="btn ghost" data-a="undo-replan" ${s.history.length ? '' : 'disabled'}>${U.icon('undo')} Desfazer último</button></div>
      </section>
      <form data-form="cfg-plan" class="card cfg"><h2 class="h2">Ritmo de estudo</h2>
        <div class="grid3">
          <label class="fld"><span>Intervalo entre blocos (min)</span><input type="number" name="breakMin" min="0" max="60" value="${st.breakMin}"></label>
          <label class="fld"><span>Intervalo depois de (min contínuos)</span><input type="number" name="breakAfter" min="20" max="180" value="${st.breakAfter}"></label>
          <label class="fld"><span>Bloco por matéria antes de intercalar (min)</span><input type="number" name="blockMin" min="30" max="300" value="${st.blockMin}"></label>
          <label class="fld"><span>Menor parte ao dividir aula longa (min)</span><input type="number" name="minSplit" min="10" max="120" value="${st.minSplit}"></label>
          <label class="fld"><span>Minutos por questão</span><input type="number" name="questionMin" min="1" max="10" step="0.5" value="${st.questionMin}"></label>
          <span></span>
          ${U.timeInput('dayStart', st.dayStart, 'Agenda visível a partir de')}${U.timeInput('dayEnd', st.dayEnd, 'Até')}
        </div>
        <div class="mfoot"><button class="btn primary">Salvar e replanejar</button></div>
      </form>
      <form data-form="cfg-weekly" class="card cfg"><h2 class="h2">Semana padrão</h2>
        <p class="muted small">Usada quando uma data não tem exceção própria. Janelas no formato 08:00–11:30, 13:30–18:00. O limite é de horas líquidas (sem pausas e refeições).</p>
        <div class="weekly">${[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const w = st.weekly[d];
          return `<div class="wk-row"><label class="check"><input type="checkbox" name="on${d}" ${w.on ? 'checked' : ''}><span>${esc(T.WD[d])}</span></label>
            <label class="fld"><span class="visually-hidden">Janelas de ${esc(T.WD[d])}</span><input name="win${d}" value="${at(winText(w.windows))}"></label>
            <label class="fld cap"><span class="visually-hidden">Limite em horas</span><input type="number" name="cap${d}" min="0" max="16" step="0.25" value="${hours(w.cap)}"><small>h</small></label></div>`;
        }).join('')}</div>
        <div class="mfoot"><button class="btn primary">Salvar semana</button></div>
      </form>
      <section class="card cfg"><div class="sec-head"><h2 class="h2">Exceções por data</h2><button class="btn tiny soft" data-a="av-new">${U.icon('plus')} Nova exceção</button></div>
        <p class="muted small">Disponibilidade específica de um dia (vale mais que a semana padrão).</p>
        ${ex.length ? `<ul class="rows compact">${ex.map((d) => {
          const a = s.availability[d];
          return `<li class="row${d < today ? ' past' : ''}"><span class="row-ic">${U.icon('cal')}</span><button class="row-main" data-a="av-edit" data-date="${at(d)}"><span class="row-time">${esc(T.longDate(d))}</span><span class="row-title">${a.windows.length ? esc(winText(a.windows)) + ' · ' + T.dur(a.cap) + ' líquidas' : 'Sem estudo'}</span>${a.note ? `<span class="row-meta muted small">${esc(a.note)}</span>` : ''}</button><button class="icon-btn danger-ic" data-a="av-del" data-date="${at(d)}" aria-label="Remover exceção de ${at(T.ddmm(d))}">${U.icon('trash')}</button></li>`;
        }).join('')}</ul>` : '<p class="muted small">Nenhuma exceção.</p>'}
      </section>
      <section class="card cfg"><div class="sec-head"><h2 class="h2">Modelos de rotina</h2><button class="btn tiny soft" data-a="tpl-new">${U.icon('plus')} Novo modelo</button></div>
        ${s.templates.length ? `<ul class="rows compact">${s.templates.map((t) => `<li class="row"><span class="row-ic">${U.icon('list')}</span><span class="row-main static"><span class="row-title">${esc(t.name)}</span><span class="row-time">${esc(winText(t.windows))} · ${T.dur(t.cap)} líquidas${(t.meals || []).length ? ' · ' + t.meals.map((m) => esc(m.title) + ' ' + T.hm(m.s)).join(', ') : ''}</span></span>
          <button class="btn tiny soft" data-a="tpl-apply" data-id="${at(t.id)}">Aplicar a uma data</button><button class="icon-btn danger-ic" data-a="tpl-del" data-id="${at(t.id)}" aria-label="Excluir modelo ${at(t.name)}">${U.icon('trash')}</button></li>`).join('')}</ul>` : '<p class="muted small">Nenhum modelo.</p>'}
      </section>
      <section class="card cfg"><h2 class="h2">Refeições, pausas e compromissos fixos</h2><p class="muted small">Cadastre pela agenda ou pelo botão “+”. Eles podem se repetir (todos os dias, em dias da semana, a cada N dias) e o planejamento nunca encaixa estudo por cima.</p>
        <div class="inline wrap"><button class="btn tiny soft" data-a="new" data-kind="refeicao">${U.icon('meal')} Refeição</button><button class="btn tiny soft" data-a="new" data-kind="descanso">${U.icon('coffee')} Pausa</button><button class="btn tiny soft" data-a="new" data-kind="compromisso">${U.icon('heart')} Compromisso</button><button class="btn tiny soft" data-a="new" data-kind="indisponivel">${U.icon('lock')} Indisponível</button></div></section>`;
  }
  F['cfg-plan'] = (d) => {
    const num = (v, a, b, def) => (isNaN(+v) || v === '' ? def : Math.max(a, Math.min(b, +v)));
    const st = S().settings;
    const ds = d.dayStart ? T.parseHM(d.dayStart) : st.dayStart;
    const de = d.dayEnd ? T.parseHM(d.dayEnd) : st.dayEnd;
    if (ds == null || de == null || de <= ds) return U.toast('Horários da agenda inválidos.', { kind: 'bad' });
    app.commit((s) => Object.assign(s.settings, {
      breakMin: Math.round(num(d.breakMin, 0, 60, 10)), breakAfter: Math.round(num(d.breakAfter, 20, 180, 40)), blockMin: Math.round(num(d.blockMin, 30, 300, 100)),
      minSplit: Math.round(num(d.minSplit, 10, 120, 25)), questionMin: num(d.questionMin, 1, 10, 2), dayStart: ds, dayEnd: de
    }), { replan: 'stable', label: 'Ritmo de estudo alterado' });
    U.toast('Salvo. Agenda reorganizada.');
  };
  F['cfg-weekly'] = (d) => {
    const weekly = {};
    for (let i = 0; i < 7; i++) {
      const w = parseWins(d['win' + i]);
      if (!w) return U.toast('Janelas inválidas em ' + T.WD[i] + '. Use 08:00–11:30, 13:30–18:00.', { kind: 'bad' });
      weekly[i] = { on: !!d['on' + i], windows: w, cap: fromHours(d['cap' + i]) };
    }
    app.commit((s) => (s.settings.weekly = weekly), { replan: 'stable', label: 'Semana padrão alterada' });
    U.toast('Semana padrão salva.');
  };
  function avForm(date) {
    const a = date ? S().availability[date] : null;
    U.modal(`<form data-form="av" data-orig="${at(date || '')}"><div class="mbody">
      <label class="fld"><span>Data</span><input type="date" name="date" value="${at(date || app.today())}" required></label>
      <label class="fld"><span>Janelas de estudo (vazio = sem estudo)</span><input name="win" value="${at(a ? winText(a.windows) : '08:00–12:00')}" placeholder="08:00–11:30, 13:30–18:00"></label>
      <label class="fld"><span>Limite de horas líquidas</span><input type="number" name="cap" min="0" max="16" step="0.25" value="${a ? hours(a.cap) : 3}"></label>
      <label class="fld"><span>Observação</span><input name="note" maxlength="140" value="${at(a ? a.note || '' : '')}"></label>
    </div><div class="mfoot"><button type="button" class="btn ghost" data-a="modal-close">Cancelar</button><button class="btn primary">Salvar e replanejar</button></div></form>`, { title: date ? 'Exceção de ' + T.ddmm(date) : 'Nova exceção' });
  }
  H['av-new'] = () => avForm(null);
  H['av-edit'] = (el) => avForm(el.getAttribute('data-date'));
  F.av = (d, form) => {
    if (!T.isDate(d.date)) return U.toast('Data inválida.', { kind: 'bad' });
    const w = parseWins(d.win);
    if (!w) return U.toast('Janelas inválidas. Use 08:00–11:30, 13:30–18:00.', { kind: 'bad' });
    const cap = fromHours(d.cap);
    const gross = w.reduce((x, y) => x + y.e - y.s, 0);
    if (cap > gross) return U.toast('O limite líquido (' + T.dur(cap) + ') é maior que as janelas (' + T.dur(gross) + ').', { kind: 'bad' });
    const orig = form.getAttribute('data-orig');
    app.commit((s) => {
      if (orig && orig !== d.date) delete s.availability[orig];
      s.availability[d.date] = { windows: w, cap: w.length ? cap : 0, note: d.note || '' };
    }, { replan: 'stable', label: 'Disponibilidade de ' + T.ddmm(d.date) + ' alterada' });
    U.close();
    U.toast('Disponibilidade salva. Agenda reorganizada.');
  };
  H['av-del'] = async (el) => {
    const d = el.getAttribute('data-date');
    const ok = await U.confirm({ title: 'Remover exceção', text: T.longDate(d) + ' volta a seguir a semana padrão.', ok: 'Remover', danger: true });
    if (!ok) return;
    const prev = S().availability[d];
    app.commit((s) => delete s.availability[d], { replan: 'stable', label: 'Exceção removida' });
    U.toast('Exceção removida.', { action: 'Desfazer', onAction: () => app.commit((s) => (s.availability[d] = prev), { replan: 'stable', label: 'Exceção restaurada' }) });
  };
  H['tpl-new'] = () => {
    U.modal(`<form data-form="tpl"><div class="mbody">
      <label class="fld"><span>Nome</span><input name="name" maxlength="60" required autofocus></label>
      <label class="fld"><span>Janelas de estudo</span><input name="win" value="08:00–12:00" placeholder="08:00–11:30, 13:30–18:00"></label>
      <label class="fld"><span>Limite de horas líquidas</span><input type="number" name="cap" min="0" max="16" step="0.25" value="3"></label>
      <label class="fld"><span>Refeições (opcional)</span><input name="meals" placeholder="Almoço 11:30–13:30; Jantar 18:00–18:45"></label>
    </div><div class="mfoot"><button type="button" class="btn ghost" data-a="modal-close">Cancelar</button><button class="btn primary">Criar modelo</button></div></form>`, { title: 'Novo modelo de rotina' });
  };
  F.tpl = (d) => {
    const w = parseWins(d.win);
    if (!w || !w.length) return U.toast('Janelas inválidas.', { kind: 'bad' });
    const meals = [];
    for (const m of String(d.meals || '').split(';').map((x) => x.trim()).filter(Boolean)) {
      const mm = /^(.*?)\s*(\d{1,2}[:h]\d{2})\s*[-–]\s*(\d{1,2}[:h]\d{2})$/.exec(m);
      if (!mm) return U.toast('Refeição inválida: ' + m, { kind: 'bad' });
      meals.push({ title: mm[1] || 'Refeição', s: T.parseHM(mm[2]), e: T.parseHM(mm[3]) });
    }
    app.commit((s) => s.templates.push({ id: M.uid('tpl'), name: String(d.name).trim() || 'Modelo', windows: w, cap: fromHours(d.cap), meals }));
    U.close();
    U.toast('Modelo criado.');
  };
  H['tpl-del'] = async (el) => {
    const ok = await U.confirm({ title: 'Excluir modelo', text: 'Os dias em que ele já foi aplicado continuam como estão.', ok: 'Excluir', danger: true });
    if (!ok) return;
    app.commit((s) => (s.templates = s.templates.filter((t) => t.id !== el.getAttribute('data-id'))));
  };
  H['tpl-apply'] = (el) => {
    const t = S().templates.find((x) => x.id === el.getAttribute('data-id'));
    U.modal(`<form data-form="tpl-apply" data-id="${at(t.id)}"><div class="mbody"><p>${esc(t.name)}: ${esc(winText(t.windows))} · ${T.dur(t.cap)} líquidas</p>
      <label class="fld"><span>Data</span><input type="date" name="date" value="${at(T.addDays(app.today(), 1))}" required autofocus></label>
      <p class="muted small">Substitui a disponibilidade dessa data e adiciona as refeições do modelo (sem duplicar).</p></div>
      <div class="mfoot"><button type="button" class="btn ghost" data-a="modal-close">Cancelar</button><button class="btn primary">Aplicar e replanejar</button></div></form>`, { title: 'Aplicar modelo' });
  };
  F['tpl-apply'] = (d, form) => {
    if (!T.isDate(d.date)) return U.toast('Data inválida.', { kind: 'bad' });
    app.commit((s) => A.applyTemplate(s, form.getAttribute('data-id'), d.date), { replan: 'stable', label: 'Modelo aplicado em ' + T.ddmm(d.date) });
    U.close();
    U.toast('Modelo aplicado em ' + T.shortDate(d.date) + '.');
  };

  /* ======================= Atividades (categorias) ======================= */
  const ICONS = ['video', 'pen', 'check', 'cards', 'book', 'target', 'star', 'scale', 'search', 'flag', 'list', 'heart', 'coffee', 'clock', 'bell'];
  function atividades() {
    const cats = S().settings.categories;
    return `<form data-form="cfg-cats" class="card cfg"><div class="sec-head"><h2 class="h2">Categorias de atividade</h2><button type="button" class="btn tiny soft" data-a="cat-add">${U.icon('plus')} Nova categoria</button></div>
      <p class="muted small">Nome, cor (paleta harmoniosa), ícone, prioridade e duração padrão usados ao criar uma atividade desse tipo.</p>
      <div class="cats">${cats.map((c, i) => `<div class="cat-row" style="--c:${at(c.color)}">
        <span class="cat-ic">${U.icon(c.icon || 'list')}</span>
        <input type="hidden" name="id" value="${at(c.id)}">
        <label class="fld"><span>Nome</span><input name="name" value="${at(c.name)}" maxlength="40" required></label>
        <label class="fld"><span>Cor</span><select name="color" data-c="cat-color">${M.PALETTE.map((p) => `<option value="${p}"${p === c.color ? ' selected' : ''} style="background:${p}">${p}</option>`).join('')}</select></label>
        <label class="fld"><span>Ícone</span><select name="icon">${ICONS.map((x) => `<option value="${x}"${x === c.icon ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="fld"><span>Prioridade</span><select name="priority">${U.opts(M.PRIORITY, c.priority)}</select></label>
        <label class="fld"><span>Duração (min)</span><input type="number" name="dur" min="5" max="480" value="${c.dur || ''}" placeholder="—"></label>
        ${M.CATEGORIES.some((x) => x.id === c.id) ? '<span></span>' : `<button type="button" class="icon-btn danger-ic" data-a="cat-del" data-i="${i}" aria-label="Excluir categoria ${at(c.name)}">${U.icon('trash')}</button>`}
      </div>`).join('')}</div>
      <div class="mfoot"><button class="btn primary">Salvar categorias</button></div></form>`;
  }
  app.changes['cat-color'] = (el) => el.closest('.cat-row').style.setProperty('--c', el.value);
  F['cfg-cats'] = (d) => {
    const arr = (k) => [].concat(d[k] || []);
    const ids = arr('id');
    const cats = ids.map((id, i) => ({ id, name: String(arr('name')[i] || '').trim() || 'Categoria', color: M.PALETTE.includes(arr('color')[i]) ? arr('color')[i] : M.PALETTE[0], icon: ICONS.includes(arr('icon')[i]) ? arr('icon')[i] : 'list', priority: M.PRIORITY[arr('priority')[i]] ? arr('priority')[i] : 'media', dur: arr('dur')[i] ? Math.max(5, Math.min(480, Math.round(+arr('dur')[i]))) : null }));
    app.commit((s) => (s.settings.categories = cats));
    U.toast('Categorias salvas.');
  };
  H['cat-add'] = () => {
    app.commit((s) => s.settings.categories.push({ id: M.uid('cat'), name: 'Nova categoria', color: M.PALETTE[(s.settings.categories.length) % M.PALETTE.length], icon: 'list', priority: 'media', dur: 30 }));
  };
  H['cat-del'] = async (el) => {
    const c = S().settings.categories[+el.getAttribute('data-i')];
    const used = S().activities.filter((a) => a.type === c.id).length;
    const ok = await U.confirm({ title: 'Excluir categoria', text: used ? used + ' atividade(s) usam “' + c.name + '” e passarão para “Outra tarefa”.' : 'Excluir “' + c.name + '”?', ok: 'Excluir', danger: true });
    if (!ok) return;
    app.commit((s) => {
      s.activities.forEach((a) => a.type === c.id && (a.type = 'tarefa'));
      s.settings.categories = s.settings.categories.filter((x) => x.id !== c.id);
    });
  };

  /* ======================= Pomodoro ======================= */
  function pomodoro() {
    const p = S().settings.pomodoro;
    return `<form data-form="cfg-pomo" class="card cfg"><h2 class="h2">Pomodoro</h2>
      <div class="grid3">
        <label class="fld"><span>Foco (min)</span><input type="number" name="focus" min="1" max="240" value="${p.focus}"></label>
        <label class="fld"><span>Pausa curta (min)</span><input type="number" name="short" min="1" max="60" value="${p.short}"></label>
        <label class="fld"><span>Pausa longa (min)</span><input type="number" name="long" min="1" max="90" value="${p.long}"></label>
        <label class="fld"><span>Pausa longa a cada (ciclos)</span><input type="number" name="every" min="1" max="12" value="${p.every}"></label>
        <label class="fld"><span>Modo padrão</span><select name="mode"><option value="regressivo"${p.mode === 'regressivo' ? ' selected' : ''}>Regressivo</option><option value="livre"${p.mode === 'livre' ? ' selected' : ''}>Cronômetro livre</option></select></label>
        <label class="fld"><span>Atalhos de duração</span><input name="presets" value="${at(p.presets.join(', '))}"></label>
      </div>
      <p class="muted small">Sem sons e sem notificações. Nenhuma fase começa sozinha, e o Pomodoro nunca conclui atividades por conta própria.</p>
      <div class="mfoot"><button type="button" class="btn ghost" data-a="pomo-defaults">Padrão (40/5/15, a cada 2)</button><button class="btn primary">Salvar</button></div></form>`;
  }
  F['cfg-pomo'] = (d) => {
    const n = (v, a, b, def) => (isNaN(+v) || v === '' ? def : Math.max(a, Math.min(b, Math.round(+v))));
    const presets = String(d.presets || '').split(/[,; ]+/).map(Number).filter((x) => x >= 1 && x <= 240).slice(0, 6);
    app.commit((s) => (s.settings.pomodoro = { focus: n(d.focus, 1, 240, 40), short: n(d.short, 1, 60, 5), long: n(d.long, 1, 90, 15), every: n(d.every, 1, 12, 2), mode: d.mode === 'livre' ? 'livre' : 'regressivo', presets: presets.length ? [...new Set(presets)] : [25, 40, 45, 50] }));
    app.ui.pomoMin = null;
    U.toast('Pomodoro salvo.');
  };
  H['pomo-defaults'] = () => {
    app.commit((s) => (s.settings.pomodoro = M.defaultSettings().pomodoro));
    app.ui.pomoMin = null;
    U.toast('Valores padrão restaurados.');
  };

  /* ======================= Dados ======================= */
  function dados() {
    const s = S();
    const lg = s.meta.legacy;
    const size = JSON.stringify(s).length;
    return `<section class="card cfg"><h2 class="h2">Salvamento</h2>
        <p>${L.db.mode === 'remote' ? 'Seus dados ficam salvos na sua conta do Claude, numa área privada deste artefato, e também numa cópia neste aparelho.' : 'Seus dados ficam salvos neste navegador.'} Cada alteração é gravada automaticamente.</p>
        <p class="muted small">Tamanho atual: ${(size / 1024).toFixed(0)} KB · versão inicial ${esc((s.seed && s.seed.version) || '—')}</p></section>
      <section class="card cfg"><h2 class="h2">Backup</h2>
        <p class="muted small">O arquivo contém só os dados da agenda (nenhuma senha ou chave).</p>
        <div class="inline wrap"><button class="btn soft" data-a="backup">${U.icon('download')} Baixar backup (JSON)</button>
        <label class="btn soft file-btn">${U.icon('upload')} Restaurar de um arquivo<input type="file" accept="application/json,.json" data-c="restore-file" class="visually-hidden"></label></div></section>
      <section class="card cfg"><h2 class="h2">Histórico de replanejamentos</h2>
        ${s.history.length ? `<ul class="log">${s.history.map((h, i) => `<li>${esc(T.shortDate(T.at(Date.parse(h.at), s.settings.tz).date))} ${T.hm(T.at(Date.parse(h.at), s.settings.tz).min)} · ${esc(h.label)}${i === 0 ? ' <button class="btn tiny soft" data-a="undo-replan">Desfazer</button>' : ''}</li>`).join('')}</ul>` : '<p class="muted small">Nenhum replanejamento registrado.</p>'}
        <p class="muted small">“Desfazer” volta os horários ao estado anterior ao último replanejamento (concluídas e em andamento ficam como estão).</p></section>
      <section class="card cfg"><h2 class="h2">Lixeira</h2><p class="muted small">${s.trash.length} ${s.trash.length === 1 ? 'item' : 'itens'}.</p><button class="btn soft" data-a="go-trash">Abrir lixeira</button></section>
      <section class="card cfg"><h2 class="h2">Athena (versão anterior)</h2>
        ${lg && lg.found ? `<p>Encontrei seus dados do Athena: ${lg.subjects} matérias, ${lg.tasks} tarefas${lg.questions ? ', ' + lg.questions + ' questões' : ''}. Eles foram preservados sem alteração e <b>não</b> foram importados.</p>
          <button class="btn soft" data-a="legacy-dl">${U.icon('download')} Baixar cópia do Athena</button>` : '<p class="muted small">Nenhum dado anterior do Athena foi encontrado nesta conta/aparelho.</p>'}</section>
      <section class="card cfg danger-zone"><h2 class="h2">Restaurações</h2>
        <div class="dz-row"><div><b>Restaurar planejamento inicial</b><p class="muted small">Recria as matérias, aulas, provas, compromissos e disponibilidade de 03 a 08/12 e refaz a agenda. Suas atividades manuais continuam.</p></div><button class="btn soft" data-a="restore-initial">Restaurar</button></div>
        <div class="dz-row"><div><b>Restaurar configurações</b><p class="muted small">Aparência, ritmo, categorias e Pomodoro voltam ao padrão. Nenhuma atividade é alterada.</p></div><button class="btn soft" data-a="restore-settings">Restaurar</button></div>
        <div class="dz-row"><div><b>Apagar todos os dados</b><p class="muted small">Remove tudo da Lúbina (os dados do Athena não são tocados). Baixe um backup antes.</p></div><button class="btn danger" data-a="wipe-all">${U.icon('trash')} Apagar tudo</button></div>
      </section>`;
  }
  const backupName = () => 'lubina-backup-' + app.today() + '.json';
  H.backup = () => U.download(JSON.stringify({ app: 'lubina', exportedAt: new Date(T.nowMs()).toISOString(), state: S() }, null, 1), backupName(), 'application/json');
  app.changes['restore-file'] = (el) => {
    const file = el.files && el.files[0];
    el.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) return U.toast('Arquivo grande demais para ser um backup da Lúbina.', { kind: 'bad' });
    const r = new FileReader();
    r.onload = async () => {
      let data;
      try {
        data = JSON.parse(String(r.result));
      } catch (e) {
        return U.toast('O arquivo não é um JSON válido.', { kind: 'bad' });
      }
      const v = M.validate(data);
      if (!v.ok) {
        return U.modal(`<div class="mbody"><p>Este arquivo não pode ser restaurado:</p><ul>${v.errors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted small">Nada foi alterado.</p></div><div class="mfoot"><button class="btn primary" data-a="modal-close">Entendi</button></div>`, { title: 'Backup inválido' });
      }
      const st = v.state;
      const ok = await U.confirm({ title: 'Restaurar backup', html: `Substituir todos os dados atuais pelo backup?<br><small>${st.subjects.length} matérias · ${st.activities.length} atividades · ${st.events.length} compromissos.</small><br><small>Dica: baixe um backup do estado atual antes.</small>`, ok: 'Substituir', danger: true });
      if (!ok) return;
      sanitize(st);
      M.migrate(st);
      M.repair(st);
      app.state = st;
      L.db.saveState(st, true);
      app.render();
      U.toast('Backup restaurado.');
    };
    r.readAsText(file);
  };
  // Remove campos desconhecidos no topo e limita textos (o conteúdo é sempre exibido escapado).
  function sanitize(st) {
    const keys = Object.keys(M.emptyState());
    Object.keys(st).forEach((k) => !keys.includes(k) && delete st[k]);
    const cut = (o) => {
      Object.keys(o).forEach((k) => {
        if (typeof o[k] === 'string' && o[k].length > 2000) o[k] = o[k].slice(0, 2000);
        else if (o[k] && typeof o[k] === 'object') cut(o[k]);
      });
    };
    cut(st);
    st.app = 'lubina';
  }
  H['go-trash'] = () => {
    app.ui.atv.tab = 'lixeira';
    app.go('atividades');
  };
  H['legacy-dl'] = async () => {
    const old = await L.db.readLegacy();
    if (!old) return U.toast('Não encontrei os dados do Athena agora.', { kind: 'bad' });
    U.download(JSON.stringify(old, null, 1), 'athena-backup-' + app.today() + '.json', 'application/json');
  };
  H['restore-initial'] = async () => {
    const ok = await U.confirm({ title: 'Restaurar planejamento inicial', text: 'As matérias Direitos Reais e Processo Civil, com aulas, provas, notas provisórias, compromissos e disponibilidade de 03 a 08/12, serão recriadas do zero e a agenda será refeita. O progresso dessas atividades automáticas será perdido. Suas atividades manuais continuam.', ok: 'Restaurar', danger: true });
    if (!ok) return;
    app.commit((s) => A.restoreInitial(s));
    U.toast('Planejamento inicial restaurado.');
  };
  H['restore-settings'] = async () => {
    const ok = await U.confirm({ title: 'Restaurar configurações', text: 'Aparência, ritmo de estudo, semana padrão, categorias e Pomodoro voltam ao padrão.', ok: 'Restaurar' });
    if (!ok) return;
    app.commit((s) => A.restoreSettings(s), { replan: 'stable', label: 'Configurações restauradas' });
    U.toast('Configurações restauradas.');
  };
  H['wipe-all'] = async () => {
    const ok = await U.confirm({ title: 'Apagar todos os dados', text: 'Tudo na Lúbina será apagado: matérias, atividades, notas, compromissos, histórico e configurações. Não há como desfazer.', ok: 'Continuar', danger: true });
    if (!ok) return;
    const ok2 = await U.confirm({ title: 'Tem certeza?', text: 'Última confirmação. Depois disso a agenda fica vazia (você pode usar “Restaurar planejamento inicial”).', ok: 'Apagar tudo', danger: true });
    if (!ok2) return;
    const st = M.emptyState();
    st.seed = { version: L.seed.SEED_VERSION, wipedAt: new Date(T.nowMs()).toISOString() };
    st.meta.legacy = S().meta.legacy;
    app.state = st;
    L.db.saveState(st, true);
    app.render();
    U.toast('Todos os dados foram apagados.');
  };

  app.views.config = {
    render() {
      const tab = app.ui.cfgTab;
      const body = { aparencia, agenda, atividades, pomodoro, dados }[tab] || aparencia;
      return `<div class="page-head"><h1 class="h1">Configurações</h1></div>
        <div class="tabs" role="tablist" aria-label="Seções">${TABS.map(([k, l]) => `<button role="tab" class="tab${tab === k ? ' on' : ''}" aria-selected="${tab === k}" data-a="cfg-tab" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="cfg-body">${body()}</div>`;
    }
  };
  H['cfg-tab'] = (el) => {
    app.ui.cfgTab = el.getAttribute('data-v');
    app.render();
  };
})();
