/* Lúbina Planner · peças compartilhadas pelas telas: linhas de atividade, provas, atrasos e lembretes. */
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

  /* ---------- atrasos (contorno vinho; não é um status à parte) ---------- */
  app.isLate = function (a, occ) {
    const n = app.now();
    if (!a || a.archived) return false;
    if (a.rec) {
      if (!occ) return false;
      const st = ((a.occ || {})[occ] || {}).status;
      return st !== 'concluida' && T.stamp(occ, a.start + a.dur) < n.stamp;
    }
    if (M.done(a)) return false;
    return M.scheduledParts(a).some((p) => T.stamp(p.date, p.start + p.dur) < n.stamp);
  };
  app.lateList = function () {
    const s = S();
    return s.activities.filter((a) => !a.rec && app.isLate(a));
  };

  /* ---------- provas ---------- */
  app.upcomingExams = function (all) {
    const s = S();
    const n = app.now();
    return s.assessments.filter((a) => a.kind === 'prova' && a.date && (all || !a.archivedAt)).map((a) => ({ a, t: M.assessTime(a) }))
      .filter((x) => all || x.t.date >= n.date) // a prova do dia continua visível até o fim do dia
      .sort((x, y) => T.stamp(x.t.date, x.t.start) - T.stamp(y.t.date, y.t.start));
  };
  // Contagem regressiva sempre no fuso configurado; nunca negativa.
  app.countdown = function (a) {
    if (a.archivedAt) return { label: 'Arquivada', cls: 'muted' };
    const t = M.assessTime(a);
    if (!t) return { label: 'Data a definir', cls: 'muted' };
    const n = app.now();
    if (T.stamp(t.date, t.end) <= n.stamp) return { label: 'Realizada', cls: 'muted' };
    const d = T.diffDays(n.date, t.date);
    if (d <= 0) return { label: 'Hoje', cls: 'hot' };
    if (d === 1) return { label: 'Amanhã', cls: 'hot' };
    return { label: 'Faltam ' + d + ' dias', cls: '' };
  };
  app.examPrep = function (examId) {
    const acts = S().activities.filter((x) => x.plan && x.plan.examId === examId);
    const total = acts.reduce((x, a) => x + a.dur, 0);
    const done = acts.reduce((x, a) => x + (M.done(a) ? a.dur : Math.min(a.dur, a.doneMin || 0)), 0);
    return { count: acts.length, doneCount: acts.filter(M.done).length, total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  };
  app.coverImg = function (sub, cls) {
    if (!sub) return '';
    if (sub.cover) return `<img class="${cls || 'cover'}" src="img/${at(sub.cover)}.webp" alt="" loading="lazy">`;
    return `<span class="${cls || 'cover'} cover-none" style="--c:${at(sub.color)}" aria-hidden="true"><img src="img/il-livros.webp" alt=""></span>`;
  };
  app.examCard = function (x, nearest) {
    const s = S();
    const a = x.a;
    const t = x.t;
    const sub = M.subject(s, a.subjectId);
    const cd = app.countdown(a);
    const prep = app.examPrep(a.id);
    return `<article class="exam-card${nearest ? ' nearest' : ''}" style="--c:${at(sub ? sub.color : '#FD83A8')}">
      <div class="exam-art">${app.coverImg(sub, 'exam-img')}</div>
      <div class="exam-body">
        <div class="exam-top"><span class="tag ${cd.cls}">${esc(cd.label)}</span>${nearest ? '<span class="tag soft">Próxima</span>' : ''}</div>
        <h3 class="exam-title">${esc(a.name)}</h3>
        <p class="exam-when">${U.icon('cal')} ${esc(T.longDate(t.date))}<br>${U.icon('clock')} ${t.tbd ? esc(t.period) + ' · horário a confirmar' : T.hm(t.start) + '–' + T.hm(t.end)}</p>
        ${a.goal ? `<p class="exam-goal">${U.icon('target')} Meta: ${esc(a.goal)}</p>` : ''}
        ${prep.count ? `<div class="exam-prep"><span>Preparação: ${prep.pct}% <small>(${T.dur(prep.done)} de ${T.dur(prep.total)})</small></span>${U.bar(prep.pct, 'Preparação para ' + a.name)}</div>` : ''}
        <div class="exam-actions">${sub ? `<button class="btn tiny soft" data-a="go" data-to="materia" data-arg="${at(sub.id)}">Ver matéria</button>` : ''}<button class="btn tiny ghost" data-a="open-as" data-id="${at(a.id)}">Editar</button></div>
      </div></article>`;
  };

  /* ---------- linhas de atividade ---------- */
  // it: item de C.activitiesOn (com horário) ou { a } (sem horário).
  app.row = function (it, o) {
    o = o || {};
    const s = S();
    const a = it.a;
    const sub = M.subject(s, a.subjectId);
    const occ = it.occ || null;
    const status = occ ? it.status : a.status;
    const isDone = occ ? status === 'concluida' : M.done(a) || it.partDone;
    const late = !isDone && app.isLate(a, occ);
    const time = it.start != null ? T.hm(it.start) + '–' + T.hm(it.end) : null;
    const part = it.partCount > 1 ? ` · parte ${it.partIndex + 1} de ${it.partCount}` : '';
    const sel = app.ui.selectMode && o.selectable;
    const stDone = (a.subtasks || []).filter((x) => x.done).length;
    let when = '';
    if (o.showDate && it.date) when = T.shortDate(it.date) + (time ? ' · ' : '');
    if (!time && !o.showDate && !a.rec && !isDone) {
      const fp = M.scheduledParts(a)[0];
      if (fp) when = T.shortDate(fp.date) + ' · ' + T.hm(fp.start);
    }
    return `<li class="row act${isDone ? ' done' : ''}${late ? ' late' : ''}${status === 'andamento' ? ' running' : ''}" style="--c:${at(sub ? sub.color : '#D9739A')}">
      ${sel ? `<label class="sel"><input type="checkbox" data-c="sel" value="${at(a.id)}" ${app.ui.selected.has(a.id) ? 'checked' : ''} aria-label="Selecionar ${at(a.title)}"></label>` : `<button class="tick${isDone ? ' on' : ''}" data-a="toggle-done" data-id="${at(a.id)}" data-occ="${at(occ || '')}" aria-pressed="${isDone}" aria-label="${isDone ? 'Reabrir' : 'Concluir'}: ${at(a.title)}">${U.icon('check')}</button>`}
      <button class="row-main" data-a="open-act" data-id="${at(a.id)}" data-occ="${at(occ || '')}">
        <span class="row-time">${esc(when)}${time ? esc(time) : ''}${esc(part)}${late ? ' <b class="late-tag">· atrasada</b>' : ''}</span>
        <span class="row-title">${esc(a.title)}</span>
        <span class="row-meta">${sub ? U.subjectChip(s, sub.id) : ''}${U.typeChip(s, a)}${U.prio(a.priority)}${status !== 'pendente' && !isDone ? `<span class="tag st-${status}">${esc(M.STATUS[status])}</span>` : ''}${a.subtasks && a.subtasks.length ? `<span class="tag soft">${stDone}/${a.subtasks.length} etapas</span>` : ''}${a.rec ? `<span class="tag soft">${U.icon('reset')} ${esc(C.recLabel(a.rec))}</span>` : ''}${o.extra || ''}</span>
      </button>
      ${!isDone && !a.rec && !o.noPomo ? `<button class="icon-btn row-pomo" data-a="pomo-start-act" data-id="${at(a.id)}" aria-label="Iniciar Pomodoro: ${at(a.title)}" title="Iniciar Pomodoro">${U.icon('timer')}</button>` : ''}
    </li>`;
  };
  const EV_ICON = { compromisso: 'heart', refeicao: 'meal', descanso: 'coffee', indisponivel: 'lock' };
  app.evRow = function (it) {
    if (it.kind === 'exam' || it.kind === 'due') {
      const sub = M.subject(S(), it.as.subjectId);
      return `<li class="row exam-row" style="--c:${at(sub ? sub.color : '#98153F')}"><span class="row-ic">${U.icon('flag')}</span><button class="row-main" data-a="open-as" data-id="${at(it.id)}">
        <span class="row-time">${it.start != null ? T.hm(it.start) + '–' + T.hm(it.end) : 'Sem horário'}${it.tbd ? ' · horário a confirmar' : ''}</span><span class="row-title">${esc(it.title)}</span>
        <span class="row-meta">${sub ? U.subjectChip(S(), sub.id) : ''}<span class="tag wine">${esc(M.ASSESS_KINDS[it.as.kind] || 'Avaliação')}</span></span></button></li>`;
    }
    if (it.kind === 'break') return `<li class="row brk-row"><span class="row-ic">${U.icon('coffee')}</span><span class="row-main static"><span class="row-time">${T.hm(it.start)}–${T.hm(it.end)}</span><span class="row-title">Intervalo · ${T.dur(it.end - it.start)}</span></span></li>`;
    return `<li class="row ev-row ev-${at(it.type)}"><span class="row-ic">${U.icon(EV_ICON[it.type] || 'cal')}</span><button class="row-main" data-a="open-ev" data-id="${at(it.id)}" data-occ="${at(it.occ || '')}">
      <span class="row-time">${T.hm(it.start)}–${T.hm(it.end)}</span><span class="row-title">${esc(it.title)}</span><span class="row-meta"><span class="tag gray">${esc(M.EVENT_TYPES[it.type] || 'Compromisso')}</span>${it.ev && it.ev.rec ? `<span class="tag soft">${esc(C.recLabel(it.ev.rec))}</span>` : ''}</span></button></li>`;
  };
  app.anyRow = (it, o) => (it.kind === 'act' ? app.row(it, o) : app.evRow(it));

  // Próxima atividade: a que está em andamento; senão, a primeira não concluída de hoje em diante.
  app.nextActivity = function () {
    const s = S();
    const n = app.now();
    const run = s.activities.find((a) => a.status === 'andamento' && !a.archived && !a.rec);
    if (run) {
      const p = M.scheduledParts(run).sort((x, y) => T.stamp(x.date, x.start) - T.stamp(y.date, y.start))[0];
      return { kind: 'act', a: run, id: run.id, date: p ? p.date : null, start: p ? p.start : null, end: p ? p.start + p.dur : null, status: run.status };
    }
    for (let i = 0; i < 14; i++) {
      const d = T.addDays(n.date, i);
      const list = C.activitiesOn(s, d).filter((it) => !(it.occ ? it.status === 'concluida' : M.done(it.a) || it.partDone)).sort((x, y) => x.start - y.start);
      const pick = list.find((it) => i > 0 || it.end > n.min) || list[0];
      if (pick) return pick;
    }
    return null;
  };

  /* ---------- lembretes dentro do app ---------- */
  const warned = new Set();
  app.onMinute = function (n) {
    const s = S();
    C.activitiesOn(s, n.date).forEach((it) => {
      if (it.start !== n.min) return;
      if (it.occ ? it.status === 'concluida' : M.done(it.a) || it.partDone) return;
      const key = it.id + n.date + n.min;
      if (warned.has(key)) return;
      warned.add(key);
      U.toast('Começa agora: ' + it.a.title, { action: 'Abrir', onAction: () => app.openActivity(it.id, it.occ), ms: 12000 });
    });
  };

  /* ---------- Pomodoro a partir de uma atividade ---------- */
  app.handlers['pomo-start-act'] = (el) => app.startPomoFor(el.getAttribute('data-id'));
  app.handlers['pomo-from-act'] = (el) => {
    const id = el.closest('form').getAttribute('data-id');
    U.close();
    app.startPomoFor(id);
  };
  app.startPomoFor = async function (id) {
    const s = S();
    const a = M.activity(s, id);
    if (!a) return;
    const v = L.pomo.view(s, T.nowMs());
    if (v.phase !== 'idle') {
      const ok = await U.confirm({ title: 'Já há um Pomodoro em curso', text: 'Encerre ou descarte a sessão atual antes de começar outra. Quer abrir o Pomodoro?', ok: 'Abrir Pomodoro' });
      if (ok) app.go('pomodoro');
      return;
    }
    const cfg = s.settings.pomodoro;
    const rem = M.remaining(a);
    const pick = await U.choose({
      title: 'Iniciar Pomodoro', text: a.title,
      options: [
        { value: 'def', label: 'Duração padrão: ' + cfg.focus + ' min' },
        { value: 'act', label: 'Duração planejada da atividade: ' + T.dur(rem), desc: rem > 90 ? 'Bloco longo — você pode encerrar antes e registrar parcial.' : '' },
        { value: 'custom', label: 'Escolher outra duração' }
      ]
    });
    if (!pick) return;
    let minutes = pick === 'def' ? cfg.focus : rem;
    if (pick === 'custom') {
      minutes = await askMinutes(cfg.focus);
      if (!minutes) return;
    }
    app.commit((st) => L.pomo.start(st, { kind: 'foco', minutes, activityId: id }, T.nowMs()));
    app.go('pomodoro');
  };
  function askMinutes(def) {
    return new Promise((resolve) => {
      let done = false;
      const m = U.modal(`<form class="mform" data-min-form><div class="mbody"><label class="fld"><span>Minutos</span><input type="number" name="m" min="1" max="240" value="${def}" autofocus required></label></div>
        <div class="mfoot"><button type="button" class="btn ghost" data-a="modal-close">Cancelar</button><button class="btn primary">Usar</button></div></form>`, { title: 'Duração da sessão', onClose: () => !done && resolve(null) });
      m.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const v = Math.round(+m.querySelector('[name=m]').value);
        if (!(v >= 1 && v <= 240)) return U.toast('Escolha entre 1 e 240 minutos.', { kind: 'bad' });
        done = true;
        U.close();
        resolve(v);
      });
    });
  }
  app.askMinutes = askMinutes;
  app.handlers.noop = () => {};
})();
