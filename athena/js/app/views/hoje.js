/* Athena · Hoje — o calendário é o elemento principal; tarefas imediatamente visíveis. */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;

  const PX = 0.9; // pixels por minuto na linha do tempo

  function tasksOn(s, date, filter) {
    return s.tasks.filter((t) => t.date === date && t.status !== 'dismissed' && (!filter || t.subjectId === filter || t.assessmentId === filter)).sort(U.byKey((t) => t.start));
  }
  function evClass(e) {
    return e.source === 'assessment' ? 'assessment' : e.kind === 'academic' ? 'academic' : e.kind === 'protected' ? 'protected' : '';
  }

  function timeline(s, date, filter, compact) {
    const info = A.availability.dayInfo(s, date);
    const tasks = tasksOn(s, date, filter);
    const mins = tasks.map((t) => U.toMin(t.start)).concat(info.events.map((e) => e.start), [info.wake]);
    const ends = tasks.map((t) => U.toMin(t.end)).concat(info.events.map((e) => e.end), [Math.min(info.sleep, 1440)]);
    const from = Math.max(0, Math.floor(Math.min(...mins) / 60) * 60);
    const to = Math.min(1440, Math.ceil(Math.max(...ends) / 60) * 60);
    const px = compact ? 0.55 : PX;
    const h = (to - from) * px;
    let html = `<div class="timeline ${compact ? 'timeline-mini' : ''}" style="height:${h}px">`;
    for (let m = from; m <= to; m += 60) html += `<div class="hline" style="top:${(m - from) * px}px"></div><div class="hour" style="top:${(m - from) * px}px">${U.pad(m / 60)}h</div>`;
    info.events.forEach((e) => {
      html += `<div class="ev event ${evClass(e)}" style="top:${(e.start - from) * px}px;height:${Math.max(14, (e.end - e.start) * px - 2)}px" title="${esc(e.label)} ${U.fromMin(e.realStart)}–${U.fromMin(e.realEnd)}">${esc(e.label)}${compact ? '' : ` · ${U.fromMin(e.realStart)}–${U.fromMin(e.realEnd)}`}</div>`;
    });
    tasks.forEach((t) => {
      const sub = A.ui.subjectOf(t.subjectId);
      const st = U.toMin(t.start);
      html += `<div class="ev task ${['done', 'partial'].includes(t.status) ? 'done' : ''}" style="--c:${esc((sub && sub.color) || '#b9a7da')};top:${(st - from) * px}px;height:${Math.max(14, t.durationMin * px - 2)}px" data-action="task-open" data-id="${t.id}" title="${esc(t.title)} · ${esc(t.stageLabel)}">${t.locked ? '🔒 ' : ''}<b>${esc(t.title)}</b>${compact ? '' : ` · ${esc(t.stageLabel)} · ${t.start}–${t.end}`}</div>`;
    });
    const n = U.nowParts(new Date());
    if (n.date === date && n.min >= from && n.min <= to) html += `<div class="nowline" style="top:${(n.min - from) * px}px" aria-label="agora"></div>`;
    return html + '</div>';
  }

  function calendar(s) {
    const v = app.ui.calView || 'semana';
    const date = app.ui.calDate || app.today();
    const filter = app.ui.calFilter || '';
    const filterOpts = s.subjects.map((x) => [x.id, `Disciplina: ${x.name}`]).concat(s.assessments.filter((a) => a.score == null).map((a) => [a.id, `Avaliação: ${a.name}`]));
    let body = '';
    let title = '';
    if (v === 'dia') {
      title = U.fmtDate(date, 'long');
      body = timeline(s, date, filter);
    } else if (v === 'semana') {
      const start = U.addDays(date, -((U.weekday(date) + 6) % 7)); // segunda
      title = `Semana de ${U.fmtDate(start, 'short')} a ${U.fmtDate(U.addDays(start, 6), 'short')}`;
      body = '<div class="week">' + [0, 1, 2, 3, 4, 5, 6].map((i) => {
        const d = U.addDays(start, i);
        const ts = tasksOn(s, d, filter);
        const mins = U.sum(ts.filter((t) => t.status !== 'missed'), (t) => t.durationMin);
        return `<div class="col ${d === app.today() ? 'today' : ''}"><div class="col-head" data-action="cal-day" data-date="${d}">${U.WEEKDAYS_SHORT[U.weekday(d)]} ${U.fmtDate(d, 'short')}<br><small class="muted">${ts.length} tarefa(s) · ${U.fmtDur(mins)}</small></div>${timeline(s, d, filter, true)}</div>`;
      }).join('') + '</div>';
    } else {
      const first = date.slice(0, 8) + '01';
      const start = U.addDays(first, -((U.weekday(first) + 6) % 7));
      const month = Number(date.slice(5, 7));
      title = `${U.MONTHS[month - 1]} de ${date.slice(0, 4)}`;
      body = '<div class="month">' + ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((d) => `<div class="dname">${d}</div>`).join('');
      for (let i = 0; i < 42; i++) {
        const d = U.addDays(start, i);
        if (i >= 35 && Number(d.slice(5, 7)) !== month) break;
        const ts = tasksOn(s, d, filter);
        const asm = s.assessments.filter((a) => a.date === d && (!filter || a.subjectId === filter || a.id === filter));
        body += `<div class="cell ${Number(d.slice(5, 7)) !== month ? 'other' : ''} ${d === app.today() ? 'today' : ''}" data-action="cal-day" data-date="${d}"><span class="n">${Number(d.slice(8))}</span>
          ${asm.map((a) => `<span class="dot chip bad">🎯 ${esc(a.name)}</span>`).join('')}
          ${ts.slice(0, 3).map((t) => `<span class="dot" style="background:${esc((A.ui.subjectOf(t.subjectId) || {}).color || '#ddd')}55">${esc(t.title)}</span>`).join('')}
          ${ts.length > 3 ? `<small class="muted">+${ts.length - 3}</small>` : ''}<small class="count muted">${ts.length ? ts.length + ' tarefa(s)' : ''}${asm.length ? ' · 🎯' : ''}</small></div>`;
      }
      body += '</div>';
    }
    return `<div class="card"><div class="cal-toolbar">
        <div class="seg" role="group" aria-label="Visualização">${[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']].map(([k, l]) => `<button class="${v === k ? 'active' : ''}" data-action="cal-view" data-v="${k}">${l}</button>`).join('')}</div>
        <button class="btn small" data-action="cal-nav" data-d="-1" aria-label="Anterior">‹</button><button class="btn small" data-action="cal-nav" data-d="0">Hoje</button><button class="btn small" data-action="cal-nav" data-d="1" aria-label="Próximo">›</button>
        <b>${esc(title)}</b><span class="spacer"></span>
        <select data-change="cal-filter" style="max-width:260px" aria-label="Filtrar">${ui.options(filterOpts, filter, 'Todas as disciplinas e avaliações')}</select>
      </div>${body}
      <p class="note" style="margin-top:8px">Legenda: tarefas na cor da disciplina · <span class="chip">compromisso</span> <span class="chip info">acadêmico</span> <span class="chip ok">protegido</span> <span class="chip bad">avaliação</span> · 🔒 bloqueada.</p></div>`;
  }

  A.views.hoje = {
    render() {
      const s = app.state;
      const today = app.today();
      const n = U.nowParts(new Date());
      const todays = tasksOn(s, today);
      const planned = todays.filter((t) => t.status === 'planned');
      const next = planned.find((t) => U.toMin(t.end) > n.min) || s.tasks.filter((t) => t.status === 'planned' && t.date > today).sort(U.byKey((t) => t.date, (t) => t.start))[0];
      const doneMin = U.sum(todays.filter((t) => ['done', 'partial'].includes(t.status)), (t) => t.actualMin || t.durationMin);
      const planMin = U.sum(todays.filter((t) => t.status !== 'missed'), (t) => t.durationMin);
      const upcoming = s.assessments.filter((a) => A.model.isUpcoming(a, new Date())).sort(U.byKey((a) => a.date)).slice(0, 5);
      const pend = (s.schedule.pending || []).length + s.tasks.filter((t) => t.status === 'missed' && !s.tasks.some((x) => x.key === t.key && ['done', 'planned'].includes(x.status))).length;
      const dueCards = A.review.dueCards(s, today).length;
      const reviews = planned.filter((t) => /review|eve/.test(t.stage)).length;
      const lv = A.game.level(s);
      const f = s.schedule.feasibility;
      const events = A.availability.eventsOn(s, today);
      const side = A.game.sideMissions(s, new Date());
      const em = s.schedule.emergency;
      const info = A.availability.dayInfo(s, today);
      const greet = n.min < 720 ? 'Bom dia' : n.min < 1080 ? 'Boa tarde' : 'Boa noite';
      return `
      <div class="topbar"><div><h1>${greet}${s.profile.name ? ', ' + esc(s.profile.name.split(' ')[0]) : ''}.</h1><div class="sub">${U.fmtDate(today, 'long')} · ${info.energyKey !== 'normal' ? esc(info.energy.label) + ' · ' : ''}${lv.name} · ${lv.xp} XP</div></div>
        <button class="btn menu-toggle" data-action="menu" aria-label="Abrir menu">☰</button></div>
      ${em && em.length ? `<div class="card bad" style="margin-bottom:12px"><b>Modo emergência:</b> ${em.map((id) => esc((s.assessments.find((a) => a.id === id) || {}).name || '')).join(', ')}. A Athena substituiu temporariamente a organização do cronograma: cobertura essencial ampla, exercícios estratégicos, revisão geral preservada e sono respeitado.</div>` : ''}
      <div class="shortcuts" style="margin-bottom:14px">
        <button class="btn primary" data-action="${next ? 'task-start' : 'go'}" data-id="${next ? next.id : ''}" data-to="estudar">▶ Estudar agora</button>
        <button class="btn" data-action="assessment-form">🎯 Cadastrar avaliação</button>
        <button class="btn" data-action="material-form">📎 Adicionar material</button>
        <button class="btn" data-action="grade-form">📝 Registrar nota</button>
        <button class="btn" data-action="commitment-form">📌 Adicionar compromisso</button>
        <button class="btn" data-action="replan">🔄 Reorganizar meus estudos</button>
        <button class="btn" data-action="adapt-day">🌙 Preciso adaptar meu dia</button>
      </div>
      <div class="grid home">
        <div class="stack">
          ${next ? `<div class="card paper" style="--c:${esc((A.ui.subjectOf(next.subjectId) || {}).color || '#b9a7da')}"><div class="card-head"><h3>Próxima atividade</h3><span class="chip">${next.date === today ? 'hoje' : U.fmtDate(next.date, 'short')} · ${next.start}–${next.end}</span></div>
            <div class="t-title" style="font-size:1.15rem">${esc(next.title)}</div><div class="t-meta">${ui.chipSubject(next.subjectId)}<span class="chip accent">${esc(next.stageLabel)}</span><span>${esc(next.methodLabel || '')}</span></div>
            <p style="margin-top:8px">${esc(next.objective)}</p>
            <div class="row"><button class="btn primary" data-action="task-start" data-id="${next.id}">▶ Começar</button><button class="btn" data-action="task-steps" data-id="${next.id}">Não consigo começar</button><button class="btn ghost" data-action="task-open" data-id="${next.id}">Detalhes</button></div></div>`
            : `<div class="card soft">${s.subjects.length ? ui.empty('🌿', 'Nada planejado agora', s.assessments.length ? 'Todas as tarefas planejadas foram cumpridas — o tempo é seu.' : 'Cadastre uma avaliação e a Athena monta a preparação completa.', '<button class="btn primary" data-action="assessment-form">Cadastrar avaliação</button>') : ui.empty('🦉', 'Bem-vinda à Athena', 'Comece pela sua primeira disciplina — ou faça a entrevista acadêmica.', '<div class="row" style="justify-content:center"><button class="btn primary" data-action="subject-form">Nova disciplina</button><a class="btn" href="#boasvindas">Entrevista acadêmica</a><a class="btn" href="#config/dados">Ver demonstração</a></div>')}</div>`}
          ${calendar(s)}
        </div>
        <div class="stack">
          <div class="card"><div class="card-head"><h3>Tarefas de hoje</h3><span class="chip">${U.fmtDur(doneMin)} / ${U.fmtDur(planMin)}</span></div>
            ${ui.bar(planMin ? (doneMin / planMin) * 100 : 0, 'sage')}
            ${todays.length ? `<ul class="list" style="margin-top:10px">${todays.map((t) => A.shared.taskItem(t)).join('')}</ul>` : '<p class="muted" style="margin-top:8px">Nenhuma tarefa para hoje.</p>'}
            ${planned.length === 0 && todays.length ? '<p class="note">Metas do dia cumpridas. O restante do tempo é livre para você escolher.</p>' : ''}
          </div>
          <div class="card"><h3>Compromissos de hoje</h3>${events.length ? `<ul class="list">${events.map((e) => `<li class="item"><div class="t-time">${U.fromMin(e.realStart)}–${U.fromMin(e.realEnd)}</div><div class="grow">${esc(e.label)} <span class="chip">${{ fixed: 'fixo', flexible: 'flexível', protected: 'protegido', academic: 'acadêmico' }[e.kind] || e.kind}</span></div></li>`).join('')}</ul>` : '<p class="muted">Nenhum.</p>'}</div>
          <div class="card"><h3>Próximas avaliações</h3>${upcoming.length ? `<ul class="list">${upcoming.map((a) => {
            const d = U.diffDays(today, a.date);
            const au = A.excellence.audit(s, a.id, new Date());
            return `<li class="item"><div class="grow"><a href="#preparacao/${a.id}" class="t-title">${esc(a.name)}</a><div class="t-meta">${ui.chipSubject(a.subjectId)}<span>${U.fmtDate(a.date, 'short')} ${esc(a.time || '')}</span>${a.hard ? '<span class="chip bad">Nota Máxima</span>' : ''}</div></div><div style="text-align:right"><b>${d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`}</b><br><span class="chip ${au.grade === 'A' ? 'ok' : ''}">${au.grade ? 'Preparação ' + (au.status === 'preliminar' ? '~' : '') + au.grade : 'não avaliada'}</span></div></li>`;
          }).join('')}</ul>` : '<p class="muted">Nenhuma avaliação futura.</p>'}</div>
          <div class="card"><div class="card-head"><h3>Pendências e revisões</h3>${f ? ui.feas(f.classification) : ''}</div>
            <div class="grid g3"><a class="kpi" href="#planejamento/pendencias"><b>${pend}</b><span>pendência(s)</span></a><a class="kpi" href="#praticar/flashcards"><b>${dueCards}</b><span>flashcard(s) para revisar</span></a><div class="kpi"><b>${reviews}</b><span>revisão(ões) hoje</span></div></div></div>
          ${side.length ? `<div class="card"><h3>Missões secundárias <small class="muted">(opcionais)</small></h3><ul class="list">${side.map((m) => `<li class="item ${m.done ? 'done' : ''}"><div class="grow"><span class="t-title">${m.done ? '✓ ' : ''}${esc(m.title)}</span>${ui.bar(m.progress * 100)}</div></li>`).join('')}</ul></div>` : ''}
        </div>
      </div>`;
    }
  };

  app.actions['cal-view'] = (d) => {
    app.ui.calView = d.v;
    app.render();
  };
  app.actions['cal-day'] = (d) => {
    app.ui.calView = 'dia';
    app.ui.calDate = d.date;
    app.render();
  };
  app.actions['cal-nav'] = (d) => {
    const step = Number(d.d);
    const cur = app.ui.calDate || app.today();
    if (step === 0) app.ui.calDate = app.today();
    else if (app.ui.calView === 'dia') app.ui.calDate = U.addDays(cur, step);
    else if (app.ui.calView === 'semana') app.ui.calDate = U.addDays(cur, 7 * step);
    else {
      const dt = U.parseDate(cur);
      dt.setDate(1);
      dt.setMonth(dt.getMonth() + step);
      app.ui.calDate = U.dateStr(dt);
    }
    app.render();
  };
  app.changes['cal-filter'] = (el) => {
    app.ui.calFilter = el.value;
    app.render();
  };
  A.views.hoje.timeline = timeline;
  A.views.hoje.calendar = calendar;
})();
