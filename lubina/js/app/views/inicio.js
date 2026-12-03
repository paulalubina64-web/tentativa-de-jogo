/* Lúbina Planner · Início. */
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
  const isDoneIt = (it) => (it.occ ? it.status === 'concluida' : M.done(it.a) || it.partDone);

  /* ---------- avisos essenciais (não podem ser ocultados) ---------- */
  function alerts() {
    const s = S();
    const out = [];
    const n = app.now();
    const un = (s.schedule.unplaced || []).filter((u) => M.activity(s, u.id) && !M.activity(s, u.id).archived);
    if (un.length) {
      const min = un.reduce((x, u) => x + u.min, 0);
      out.push(`<div class="alert bad">${U.icon('alert')}<div><b>${T.dur(min)} de estudo não couberam antes das provas</b><p>${un.length} atividades estão em “Pendências para organizar”. Nada foi cortado nem acelerado — veja as opções calculadas.</p></div><button class="btn tiny primary" data-a="deficit">Ver opções</button></div>`);
    }
    const late = app.lateList();
    if (late.length) out.push(`<div class="alert warn">${U.icon('clock')}<div><b>${late.length} ${late.length === 1 ? 'atividade atrasada' : 'atividades atrasadas'}</b><p>O horário planejado passou sem conclusão. Conclua, registre parcial ou deixe a Lúbina reorganizar.</p></div><span class="alert-actions"><button class="btn tiny soft" data-a="go-late">Ver</button><button class="btn tiny primary" data-a="replan-now">Reorganizar</button></span></div>`);
    const cf = C.allConflicts(s, n.date, T.addDays(n.date, 7));
    if (cf.length) out.push(`<div class="alert warn">${U.icon('alert')}<div><b>${cf.length} ${cf.length === 1 ? 'sobreposição de horário' : 'sobreposições de horário'}</b><p>${esc(cf.slice(0, 2).map((c) => T.shortDate(c.date) + ': ' + (c.a.title || c.a.a.title) + ' × ' + (c.b.title || c.b.a.title)).join(' · '))}</p></div><button class="btn tiny soft" data-a="go-agenda-date" data-date="${at(cf[0].date)}">Abrir agenda</button></div>`);
    const v = L.pomo.view(s, T.nowMs());
    if (v.phase !== 'idle') out.push(`<div class="alert info">${U.icon('timer')}<div><b>${v.phase === 'foco' ? 'Pomodoro em andamento' : 'Pausa em andamento'}</b><p>${v.running ? 'Contando' : 'Pausado'} · ${v.mode === 'regressivo' ? (v.over > 0 ? '+' + T.clock(v.over) : T.clock(Math.ceil(v.remaining)) + ' restantes') : T.clock(v.elapsed)}</p></div><button class="btn tiny primary" data-a="go" data-to="pomodoro">Abrir</button></div>`);
    if (app.firstRun && s.meta.legacy && s.meta.legacy.found) out.push(`<div class="alert info">${U.icon('info')}<div><b>Seus dados do Athena foram preservados</b><p>Eles continuam guardados, sem alteração, e não foram importados. Você pode baixar uma cópia em Configurações → Dados.</p></div><button class="btn tiny soft" data-a="dismiss-first">Entendi</button></div>`);
    return out.length ? `<section class="alerts" aria-label="Avisos">${out.join('')}</section>` : '';
  }
  app.handlers['dismiss-first'] = () => {
    app.firstRun = false;
    app.render();
  };
  app.handlers['go-late'] = () => {
    app.ui.atv.tab = 'atrasadas';
    app.go('atividades');
  };
  app.handlers['go-agenda-date'] = (el) => {
    app.ui.agenda.date = el.getAttribute('data-date');
    app.ui.agenda.view = 'dia';
    app.go('agenda');
  };

  /* ---------- seções ---------- */
  const SEC = {};
  SEC.provas = () => {
    const ex = app.upcomingExams();
    const n = app.now();
    const firstFuture = ex.findIndex((x) => T.stamp(x.t.date, x.t.end) > n.stamp);
    return `<section class="home-sec" aria-labelledby="h-provas"><h2 class="h2" id="h-provas">Próximas provas</h2>
      ${ex.length ? `<div class="exam-grid">${ex.map((x, i) => app.examCard(x, i === firstFuture)).join('')}</div>` : U.empty('il-tribunal', 'Nenhuma prova cadastrada.', '<button class="btn soft" data-a="new" data-kind="prova">Cadastrar prova</button>')}</section>`;
  };
  SEC.proxima = () => {
    const it = app.nextActivity();
    if (!it) return `<section class="home-sec" aria-labelledby="h-prox"><h2 class="h2" id="h-prox">Próxima atividade</h2>${U.empty('il-checklist', 'Nada pendente na agenda. Aproveite o respiro!')}</section>`;
    const a = it.a;
    const sub = M.subject(S(), a.subjectId);
    const n = app.now();
    const nowIn = it.date === n.date && it.start != null && it.start <= n.min && it.end > n.min;
    const when = it.date ? (it.date === n.date ? 'Hoje' : it.date === T.addDays(n.date, 1) ? 'Amanhã' : T.shortDate(it.date)) + (it.start != null ? ', ' + T.hm(it.start) + '–' + T.hm(it.end) : '') : 'Sem horário';
    return `<section class="home-sec" aria-labelledby="h-prox"><h2 class="h2" id="h-prox">Próxima atividade</h2>
      <article class="next-card${app.isLate(a, it.occ) ? ' late' : ''}" style="--c:${at(sub ? sub.color : '#FD83A8')}">
        <div class="next-head"><span class="tag ${a.status === 'andamento' || nowIn ? 'hot' : 'soft'}">${a.status === 'andamento' ? 'Em andamento' : nowIn ? 'Agora' : esc(when)}</span>${U.prio(a.priority)}</div>
        <h3 class="next-title">${esc(a.title)}</h3>
        <p class="next-meta">${sub ? U.subjectChip(S(), sub.id) : ''}${U.typeChip(S(), a)}<span class="muted small">${esc(when)} · ${T.dur(it.end != null ? it.end - it.start : M.remaining(a))}</span></p>
        ${a.instr ? `<p class="next-instr">${esc(a.instr)}</p>` : ''}
        ${a.subtasks && a.subtasks.length ? `<ul class="mini-subs">${a.subtasks.map((t) => `<li><label class="check"><input type="checkbox" data-c="home-st" data-id="${at(a.id)}" data-st="${at(t.id)}" ${t.done ? 'checked' : ''}><span>${esc(t.t)}</span></label></li>`).join('')}</ul>` : ''}
        <div class="next-actions">
          <button class="btn primary" data-a="pomo-start-act" data-id="${at(a.id)}">${U.icon('timer')} Iniciar Pomodoro</button>
          <button class="btn soft" data-a="toggle-done" data-id="${at(a.id)}" data-occ="${at(it.occ || '')}">${U.icon('check')} Concluir</button>
          <button class="btn ghost" data-a="open-act" data-id="${at(a.id)}" data-occ="${at(it.occ || '')}">Abrir</button>
        </div>
      </article></section>`;
  };
  app.changes['home-st'] = (el) => {
    const a = M.activity(S(), el.getAttribute('data-id'));
    const t = a && a.subtasks.find((x) => x.id === el.getAttribute('data-st'));
    if (!t) return;
    app.commit(() => {
      t.done = el.checked;
    });
  };
  SEC.progresso = () => {
    const p = A.dayProgress(S(), app.today());
    return `<section class="home-sec" aria-labelledby="h-prog"><h2 class="h2" id="h-prog">Progresso do dia</h2>
      <div class="card prog-card">
        <div class="prog-num"><b>${p.done}</b><span>de ${p.total} ${p.total === 1 ? 'atividade' : 'atividades'}</span></div>
        <div class="prog-bar"><span class="prog-pct">${p.pct}%</span>${U.bar(p.pct, 'Atividades concluídas hoje')}</div>
        <p class="muted small">Concluir é ter feito a atividade — não significa dominar o assunto. Refeições e compromissos não entram nesta conta.</p>
      </div></section>`;
  };
  SEC.hoje = () => {
    const s = S();
    const d = app.today();
    const n = app.now();
    const items = C.dayItems(s, d).filter((it) => !(it.kind === 'act' && isDoneIt(it)));
    const unsched = s.activities.filter((a) => M.isUnscheduled(a) && !a.archived).length;
    return `<section class="home-sec" aria-labelledby="h-hoje"><div class="sec-head"><h2 class="h2" id="h-hoje">Agenda de hoje</h2><button class="btn tiny ghost" data-a="go-agenda-date" data-date="${at(d)}">Ver na agenda</button></div>
      <p class="muted small">${esc(T.longDate(d))}</p>
      ${items.length ? `<ul class="rows">${items.map((it) => (it.kind === 'act' || it.end == null || it.end > n.min - 60 || it.kind === 'exam' ? app.anyRow(it) : '')).join('')}</ul>` : U.empty('il-calendario', 'Nada mais na agenda de hoje.')}
      ${unsched ? `<p class="muted small"><button class="link" data-a="go-pending">${unsched} ${unsched === 1 ? 'atividade' : 'atividades'} em “Pendências para organizar”</button></p>` : ''}</section>`;
  };
  SEC.horas = () => {
    const s = S();
    const d = app.today();
    const p = A.dayProgress(s, d);
    const ws = T.weekStart(d);
    const week = A.studiedBetween(s, ws, d);
    const plannedWeek = T.range(ws, d).reduce((x, day) => x + A.dayProgress(s, day).plannedMin, 0);
    const by = A.studiedBySubject(s);
    const pct = p.plannedMin ? Math.min(100, Math.round((p.studiedMin / p.plannedMin) * 100)) : 0;
    return `<section class="home-sec" aria-labelledby="h-horas"><h2 class="h2" id="h-horas">Horas líquidas estudadas</h2>
      <div class="card hours-card">
        <div class="hours-row"><div><span class="bignum">${T.dur(p.studiedMin) || '0 min'}</span><small>estudadas hoje</small></div><div><span class="bignum soft">${T.dur(p.plannedMin) || '0 min'}</span><small>planejadas hoje</small></div></div>
        ${U.bar(pct, 'Horas estudadas em relação às planejadas')}
        <p class="muted small">Semana: ${T.dur(week) || '0 min'} estudadas de ${T.dur(plannedWeek) || '0 min'} planejadas até hoje. Só conta o tempo registrado no Pomodoro ou informado por você — sem refeições e sem pausas.</p>
        ${Object.keys(by).filter((k) => by[k] > 0.5).length ? `<ul class="hours-sub">${Object.keys(by).filter((k) => by[k] > 0.5).map((k) => {
          const sub = M.subject(s, k);
          return `<li style="--c:${at(sub ? sub.color : '#A8939A')}"><i class="dot"></i>${esc(sub ? sub.name : 'Sem matéria')}<b>${T.dur(Math.round(by[k]))}</b></li>`;
        }).join('')}</ul>` : ''}
      </div></section>`;
  };
  SEC.amanha = () => {
    const s = S();
    const d = T.addDays(app.today(), 1);
    const items = C.dayItems(s, d).filter((it) => it.kind !== 'break');
    const study = items.filter((it) => it.kind === 'act').reduce((x, it) => x + it.dur, 0);
    return `<section class="home-sec" aria-labelledby="h-amanha"><div class="sec-head"><h2 class="h2" id="h-amanha">Prévia de amanhã</h2><button class="btn tiny ghost" data-a="go-agenda-date" data-date="${at(d)}">Abrir dia</button></div>
      <p class="muted small">${esc(T.longDate(d))}${study ? ' · ' + T.dur(study) + ' de estudo planejado' : ''}</p>
      ${items.length ? `<ul class="rows compact">${items.map((it) => app.anyRow(it, { noPomo: true })).join('')}</ul>` : U.empty('il-cafe', 'Nada planejado para amanhã.')}</section>`;
  };
  SEC.concluidas = () => {
    const s = S();
    const items = C.activitiesOn(s, app.today()).filter(isDoneIt);
    const seen = new Set();
    const uniq = items.filter((it) => {
      const k = it.id + (it.occ || '');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return `<section class="home-sec" aria-labelledby="h-conc"><h2 class="h2" id="h-conc">Concluídas hoje</h2>
      ${uniq.length ? `<ul class="rows">${uniq.map((it) => app.row(it, { noPomo: true })).join('')}</ul>` : `<p class="muted small">As atividades que você concluir hoje aparecem aqui.</p>`}</section>`;
  };

  app.views.inicio = {
    render() {
      const st = S().settings;
      const order = st.home.order.filter((k) => SEC[k] && !st.home.hidden.includes(k));
      return `<h1 class="visually-hidden">Início</h1>
        <header class="hero"><img src="img/header.jpg" alt="What, like it's hard? — cabeçalho da Lúbina Planner" width="1200" height="675"></header>
        ${alerts()}
        ${order.map((k) => SEC[k]()).join('')}`;
    }
  };
})();
