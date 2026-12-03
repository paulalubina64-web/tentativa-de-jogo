/* Lúbina Planner · Matérias (lista) e Matéria (detalhe). */
(function () {
  'use strict';
  const app = L.app;
  const T = L.time;
  const M = L.model;
  const A = L.actions;
  const G = L.grades;
  const U = L.ui;
  const esc = U.esc;
  const at = U.attr;
  const S = () => app.state;
  const H = app.handlers;

  /* ---------- progresso ---------- */
  const CORE = ['video', 'cover', 'cpc', 'complementar'];
  function subjectProgress(sid) {
    const acts = S().activities.filter((a) => a.subjectId === sid && !a.rec);
    const core = acts.filter((a) => a.plan && CORE.includes(a.plan.role));
    const sum = (l) => l.reduce((x, a) => x + a.dur, 0);
    const doneMin = (l) => l.reduce((x, a) => x + (M.done(a) ? a.dur : Math.min(a.dur, a.doneMin || 0)), 0);
    return {
      coreCount: core.length, coreDone: core.filter(M.done).length, corePct: sum(core) ? Math.round((doneMin(core) / sum(core)) * 100) : 0,
      all: acts.length, allDone: acts.filter(M.done).length, allPct: sum(acts) ? Math.round((doneMin(acts) / sum(acts)) * 100) : 0
    };
  }
  function nextExam(sid) {
    const n = app.now();
    return S().assessments.filter((a) => a.subjectId === sid && a.kind === 'prova' && a.date && !a.archivedAt).map((a) => ({ a, t: M.assessTime(a) }))
      .filter((x) => x.t.date >= n.date).sort((x, y) => T.stamp(x.t.date, x.t.start) - T.stamp(y.t.date, y.t.start))[0] || null;
  }

  /* ---------- checklist por assunto: Videoaula / Resumo / Leitura / Questões / Revisão ---------- */
  const CHECKS = [['video', 'Videoaula'], ['resumo', 'Resumo'], ['leitura', 'Leitura'], ['questoes', 'Questões'], ['revisao', 'Revisão']];
  function topicChecks(t) {
    const s = S();
    const ids = new Set([t.id].concat(s.topics.filter((x) => x.parentId === t.id).map((x) => x.id)));
    const acts = s.activities.filter((a) => !a.rec && (a.topicIds || []).some((x) => ids.has(x)));
    const role = (a) => (a.plan ? a.plan.role : null);
    const groups = {
      // videoaula e resumo dividem a mesma atividade: cada um é marcado pela própria etapa, sem contar duas vezes
      video: acts.filter((a) => role(a) === 'video').map((a) => ({ a, done: M.done(a) || (a.subtasks[0] && a.subtasks[0].done) })),
      resumo: acts.filter((a) => role(a) === 'video' || role(a) === 'complementar' || a.type === 'resumo').map((a) => ({ a, done: M.done(a) || (role(a) === 'video' && a.subtasks[1] && a.subtasks[1].done) })),
      leitura: acts.filter((a) => ['read', 'cpc', 'pre-read'].includes(role(a)) || (!role(a) || role(a) === 'manual') && ['leitura', 'lei'].includes(a.type)).map((a) => ({ a, done: M.done(a) })),
      questoes: acts.filter((a) => ['learnq', 'consol'].includes(role(a)) || (!role(a) || role(a) === 'manual') && ['questoes', 'simulado'].includes(a.type)).map((a) => ({ a, done: M.done(a) })),
      revisao: acts.filter((a) => ['flash', 'extra', 'pre-flash'].includes(role(a)) || (!role(a) || role(a) === 'manual') && ['revisao', 'flashcards'].includes(a.type)).map((a) => ({ a, done: M.done(a) }))
    };
    const marks = t.marks || {};
    return CHECKS.map(([k, label]) => {
      const g = groups[k];
      const n = g.filter((x) => x.done).length;
      const state = marks[k] || (g.length && n === g.length) ? 'on' : n ? 'half' : 'off';
      return { k, label, state, n, total: g.length, manual: !!marks[k] };
    });
  }
  H['topic-mark'] = (el) => {
    const t = M.topic(S(), el.getAttribute('data-id'));
    if (!t) return;
    const k = el.getAttribute('data-k');
    app.commit(() => {
      t.marks = Object.assign({}, t.marks);
      if (t.marks[k]) delete t.marks[k];
      else t.marks[k] = true;
    });
  };

  /* ---------- lista ---------- */
  function subjectCard(sub) {
    const p = subjectProgress(sub.id);
    const ex = nextExam(sub.id);
    const g = G.summary(S(), sub.id);
    const cd = ex ? app.countdown(ex.a) : null;
    return `<article class="subj-card${sub.archived ? ' archived' : ''}" style="--c:${at(sub.color)}">
      <button class="subj-open" data-a="go" data-to="materia" data-arg="${at(sub.id)}" aria-label="Abrir ${at(sub.name)}">
        <div class="subj-art">${app.coverImg(sub, 'subj-img')}</div>
        <div class="subj-body">
          <h2 class="subj-name">${esc(sub.name)}</h2>
          ${sub.archived ? '<span class="tag gray">Arquivada</span>' : ''}
          ${ex ? `<p class="subj-exam">${U.icon('flag')} ${esc(ex.a.name)} · ${esc(T.shortDate(ex.t.date))} <span class="tag ${cd.cls}">${esc(cd.label)}</span></p>` : '<p class="muted small">Sem prova futura cadastrada</p>'}
          <div class="subj-prog"><span>Conteúdo: ${p.coreDone}/${p.coreCount} · ${p.corePct}%</span>${U.bar(p.corePct, 'Conteúdo de ' + sub.name)}</div>
          <p class="muted small">${g.rule === 'soma' ? `Notas: ${G.fmt(g.total)} pontos${g.toPass != null ? ' · faltam ' + G.fmt(g.toPass) + ' para ' + G.fmt(g.passing) : ''}` : `Média: ${G.fmt(g.avg)}`}${g.provisional ? ' · provisório' : ''}${sub.goal ? ' · Meta: ' + esc(sub.goal) : ''}</p>
        </div>
      </button></article>`;
  }
  app.views.materias = {
    render() {
      const s = S();
      const list = s.subjects.filter((x) => app.ui.matShowArchived || !x.archived);
      const nArch = s.subjects.filter((x) => x.archived).length;
      return `<div class="page-head"><h1 class="h1">Matérias</h1><button class="btn primary" data-a="new-subject">${U.icon('plus')} Nova matéria</button></div>
        ${list.length ? `<div class="subj-grid">${list.map(subjectCard).join('')}</div>` : U.empty('il-livros', 'Nenhuma matéria cadastrada ainda.', '<button class="btn soft" data-a="new-subject">Cadastrar matéria</button>')}
        ${nArch ? `<p><button class="link" data-a="mat-arch">${app.ui.matShowArchived ? 'Ocultar' : 'Mostrar'} matérias arquivadas (${nArch})</button></p>` : ''}`;
    }
  };
  H['mat-arch'] = () => {
    app.ui.matShowArchived = !app.ui.matShowArchived;
    app.render();
  };

  /* ---------- detalhe ---------- */
  function topicRow(t, level) {
    const s = S();
    const open = app.ui.openTopics.has(t.id);
    const kids = s.topics.filter((x) => x.parentId === t.id).sort((a, b) => a.order - b.order);
    const checks = t.module ? null : topicChecks(t);
    const acts = s.activities.filter((a) => !a.archived && !a.rec && (a.topicIds || []).includes(t.id));
    const lessons = s.lessons.filter((l) => (l.topicIds || []).includes(t.id));
    const doneAll = checks && checks.every((c) => c.state === 'on');
    return `<li class="topic lvl-${level}${doneAll ? ' complete' : ''}" id="topic-${at(t.id)}">
      <div class="topic-head">
        <button class="topic-toggle" data-a="topic-open" data-id="${at(t.id)}" aria-expanded="${open}">${U.icon(open ? 'down' : 'right')}<span class="topic-name">${esc(t.name)}</span></button>
        <span class="topic-tags">${t.module ? '<span class="tag soft">Módulo</span>' : t.official ? '<span class="tag soft">Oficial</span>' : '<span class="tag gray">Complementar</span>'}<span class="tag diff-${at(t.difficulty)}">${esc(M.DIFFICULTY[t.difficulty] || 'Média')}</span></span>
      </div>
      ${checks ? `<div class="checks" role="group" aria-label="Checklist de ${at(t.name)}">${checks.map((c) => `<button class="ck ${c.state}" data-a="topic-mark" data-id="${at(t.id)}" data-k="${c.k}" aria-pressed="${c.state === 'on'}" title="${at(c.total ? c.n + ' de ' + c.total + ' atividades' : 'Sem atividade ligada')}${c.manual ? ' · marcado por você' : ''}">${c.state === 'on' ? U.icon('check') : c.state === 'half' ? U.icon('minus') : ''}<span>${c.label}</span></button>`).join('')}</div>` : ''}
      ${open ? `<div class="topic-body">
        ${t.note ? `<p class="muted small">${esc(t.note)}</p>` : ''}
        <div class="inline wrap">
          <label class="fld inline-fld"><span>Dificuldade</span><select data-c="topic-diff" data-id="${at(t.id)}">${U.opts(M.DIFFICULTY, t.difficulty)}</select></label>
          <button class="btn tiny soft" data-a="edit-topic" data-id="${at(t.id)}">${U.icon('edit')} Editar</button>
          ${level === 0 ? `<button class="btn tiny soft" data-a="new-topic" data-sub="${at(t.subjectId)}" data-parent="${at(t.id)}">${U.icon('plus')} Subassunto</button>` : ''}
          <button class="btn tiny ghost danger-txt" data-a="topic-delete" data-id="${at(t.id)}">${U.icon('trash')} Excluir</button>
        </div>
        <p class="muted small">A dificuldade ajusta prioridade, tempo de revisão, quantidade de questões e cria revisão extra para assuntos difíceis.</p>
        ${lessons.length ? `<p class="small"><b>Aulas:</b> ${lessons.map((l) => esc(l.title) + ' (' + T.clock(l.sec) + ')').join(' · ')}</p>` : ''}
        ${acts.length ? `<ul class="rows compact">${acts.map((a) => app.row({ a, id: a.id }, { noPomo: true })).join('')}</ul>` : '<p class="muted small">Nenhuma atividade ligada.</p>'}
      </div>` : ''}
      ${kids.length ? `<ul class="topics sub">${kids.map((k) => topicRow(k, level + 1)).join('')}</ul>` : ''}
    </li>`;
  }
  H['topic-open'] = (el) => {
    const id = el.getAttribute('data-id');
    if (app.ui.openTopics.has(id)) app.ui.openTopics.delete(id);
    else app.ui.openTopics.add(id);
    app.render();
    const b = document.querySelector(`[data-a="topic-open"][data-id="${CSS.escape(id)}"]`);
    if (b) b.focus({ preventScroll: true });
  };
  app.changes['topic-diff'] = (el) => {
    const id = el.getAttribute('data-id');
    app.commit((st) => A.updateTopic(st, id, { difficulty: el.value }), { replan: 'stable', label: 'Dificuldade alterada' });
    U.toast('Dificuldade: ' + M.DIFFICULTY[el.value] + '. Planejamento ajustado.');
  };
  H['topic-delete'] = async (el) => {
    const id = el.getAttribute('data-id');
    const t = M.topic(S(), id);
    const ok = await U.confirm({ title: 'Excluir assunto', text: '“' + t.name + '” (e seus subassuntos) vai para a lixeira. As atividades continuam existindo, só perdem o vínculo — que volta se você restaurar.', ok: 'Excluir', danger: true });
    if (!ok) return;
    const r = app.commit((st) => A.trash(st, 'topic', id));
    U.toast('Assunto na lixeira.', { action: 'Desfazer', onAction: () => app.commit((st) => A.restore(st, r.id)) });
  };

  function gradesBlock(sub) {
    const s = S();
    const g = G.summary(s, sub.id);
    const list = s.assessments.filter((a) => a.subjectId === sub.id).sort((x, y) => (x.date || '9999').localeCompare(y.date || '9999'));
    return `<section class="card" aria-labelledby="h-notas"><div class="sec-head"><h2 class="h2" id="h-notas">Notas</h2><button class="btn tiny soft" data-a="new-grade" data-sub="${at(sub.id)}">${U.icon('plus')} Avaliação</button></div>
      <div class="grade-sum">
        ${g.rule === 'soma' ? `<div><span class="bignum">${G.fmt(g.total)}</span><small>pontos somados${g.maxScored ? ' de ' + G.fmt(g.maxScored) + ' já distribuídos' : ''}</small></div>
          ${g.passing != null ? `<div><span class="bignum soft">${G.fmt(g.toPass)}</span><small>faltam para ${G.fmt(g.passing)} (aprovação)</small></div>` : ''}` :
          `<div><span class="bignum">${G.fmt(g.avg)}</span><small>média ponderada (0–${g.scale})</small></div>${g.passing != null ? `<div><span class="bignum soft">${G.fmt(g.toPass)}</span><small>faltam para ${G.fmt(g.passing)}</small></div>` : ''}`}
        ${sub.goal ? `<div><span class="bignum soft">${U.icon('target')}</span><small>Meta: ${esc(sub.goal)}</small></div>` : ''}
      </div>
      ${g.provisional ? `<p class="note">${U.icon('info')} ${g.provisional} ${g.provisional === 1 ? 'registro é provisório' : 'registros são provisórios'} (informados antes, a confirmar). Toque em uma avaliação para confirmar ou corrigir.</p>` : ''}
      ${g.missingMax.length ? `<p class="note bad">${g.missingMax.length} nota(s) sem valor máximo ficaram fora da média.</p>` : ''}
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Avaliação</th><th>Data</th><th>Nota</th><th>Máx.</th><th>Peso</th><th></th></tr></thead><tbody>
        ${list.map((a) => `<tr class="${a.archivedAt ? 'muted' : ''}"><td><button class="link" data-a="open-as" data-id="${at(a.id)}">${esc(a.name)}</button> <span class="tag soft">${esc(M.ASSESS_KINDS[a.kind] || a.kind)}</span></td><td>${a.date ? T.ddmm(a.date) : '—'}</td><td><b>${G.fmt(a.score)}</b></td><td>${G.fmt(a.max)}</td><td>${G.fmt(a.weight)}</td><td>${a.provisional ? '<span class="tag gray">provisório</span>' : ''}${a.archivedAt ? '<span class="tag gray">arquivada</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nenhuma avaliação.</td></tr>'}
      </tbody></table></div>
      <p class="muted small">Regra: ${g.rule === 'soma' ? 'soma de pontos' : 'média ponderada'} · aprovação com ${G.fmt(g.passing)}. Altere em “Editar matéria”.</p></section>`;
  }
  H['new-grade'] = (el) => app.openAssessment(null, { subjectId: el.getAttribute('data-sub'), kind: 'oat' });

  function lessonsBlock(sub) {
    const s = S();
    const ls = s.lessons.filter((l) => l.subjectId === sub.id).sort((a, b) => a.order - b.order);
    if (!ls.length) return '';
    const tot = ls.reduce((x, l) => x + l.sec, 0);
    const pl = ls.reduce((x, l) => x + l.plannedMin, 0);
    const done = ls.filter((l) => {
      const a = M.activity(s, l.activityId);
      return a && M.done(a);
    }).length;
    return `<section class="card" aria-labelledby="h-aulas"><h2 class="h2" id="h-aulas">Videoaulas</h2>
      <p class="muted small">${ls.length} aulas · ${T.clock(tot)} originais · ${T.dur(pl)} planejadas (+10% para pausar e escrever, arredondado por aula) · ${done} concluídas</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Aula</th><th>Original</th><th>Planejada</th><th>Status</th></tr></thead><tbody>
      ${ls.map((l, i) => {
        const a = M.activity(s, l.activityId);
        const fp = a && M.scheduledParts(a)[0];
        return `<tr><td>${i + 1}</td><td>${a ? `<button class="link" data-a="open-act" data-id="${at(a.id)}">${esc(l.title)}</button>` : esc(l.title)}</td><td>${T.clock(l.sec)}</td><td>${l.plannedMin} min</td><td>${a ? (M.done(a) ? '<span class="tag st-concluida">Concluída</span>' : a.archived ? '<span class="tag gray">Arquivada</span>' : fp ? `<span class="small">${esc(T.shortDate(fp.date))} ${T.hm(fp.start)}</span>` : '<span class="tag wine">Sem horário</span>') : ''}</td></tr>`;
      }).join('')}</tbody></table></div></section>`;
  }

  app.views.materia = {
    render(id) {
      const s = S();
      const sub = M.subject(s, id);
      if (!sub) return `<div class="card">${U.empty('il-livros', 'Esta matéria não existe mais.', '<button class="btn soft" data-a="go" data-to="materias">Voltar</button>')}</div>`;
      const p = subjectProgress(sub.id);
      const ex = nextExam(sub.id);
      const tops = s.topics.filter((t) => t.subjectId === sub.id && !t.parentId).sort((a, b) => a.order - b.order);
      const late = s.activities.filter((a) => a.subjectId === sub.id && !a.rec && app.isLate(a)).length;
      const pend = s.activities.filter((a) => a.subjectId === sub.id && M.isUnscheduled(a) && !a.archived).length;
      const studied = Math.round(A.studiedBySubject(s)[sub.id] || 0);
      return `<nav class="crumbs"><button class="link" data-a="go" data-to="materias">${U.icon('left')} Matérias</button></nav>
        <header class="subj-hero" style="--c:${at(sub.color)}">
          <div class="subj-hero-art">${app.coverImg(sub, 'subj-hero-img')}</div>
          <div class="subj-hero-body">
            <h1 class="h1 script-title">${esc(sub.name)}</h1>
            ${sub.archived ? '<span class="tag gray">Arquivada</span>' : ''}
            <div class="subj-stats">
              <div><b>${p.corePct}%</b><small>conteúdo (${p.coreDone}/${p.coreCount})</small></div>
              <div><b>${p.allPct}%</b><small>todas as atividades (${p.allDone}/${p.all})</small></div>
              <div><b>${T.dur(studied) || '0 min'}</b><small>estudadas (registradas)</small></div>
            </div>
            <div class="inline wrap">
              <button class="btn tiny soft" data-a="edit-subject" data-id="${at(sub.id)}">${U.icon('edit')} Editar matéria</button>
              <button class="btn tiny soft" data-a="new-topic" data-sub="${at(sub.id)}">${U.icon('plus')} Assunto</button>
              <button class="btn tiny soft" data-a="new-act-sub" data-sub="${at(sub.id)}">${U.icon('plus')} Atividade</button>
              <button class="btn tiny ghost" data-a="subj-archive" data-id="${at(sub.id)}">${U.icon('archive')} ${sub.archived ? 'Desarquivar' : 'Arquivar'}</button>
              <button class="btn tiny ghost danger-txt" data-a="subj-delete" data-id="${at(sub.id)}">${U.icon('trash')} Excluir</button>
            </div>
          </div>
        </header>
        ${late || pend ? `<p class="note ${late ? 'bad' : ''}">${late ? late + ' atrasada(s). ' : ''}${pend ? pend + ' sem horário (em Pendências).' : ''} <button class="link" data-a="go-pending">Ver</button></p>` : ''}
        ${ex ? `<div class="exam-grid one">${app.examCard(ex, true)}</div>` : ''}
        ${U.sep('arabesco')}
        <section aria-labelledby="h-assuntos"><div class="sec-head"><h2 class="h2" id="h-assuntos">Assuntos</h2></div>
          <p class="muted small">Checklist por assunto: as marcas são preenchidas pelas atividades concluídas (meia marca = em parte). Toque para marcar manualmente algo feito fora da agenda.</p>
          ${tops.length ? `<ul class="topics">${tops.map((t) => topicRow(t, 0)).join('')}</ul>` : U.empty('il-notebook', 'Nenhum assunto cadastrado.', `<button class="btn soft" data-a="new-topic" data-sub="${at(sub.id)}">Adicionar assunto</button>`)}
        </section>
        ${lessonsBlock(sub)}
        ${gradesBlock(sub)}`;
    }
  };
  H['new-act-sub'] = (el) => app.openActivity(null, null, { subjectId: el.getAttribute('data-sub') });
  H['subj-archive'] = async (el) => {
    const id = el.getAttribute('data-id');
    const sub = M.subject(S(), id);
    if (!sub.archived) {
      const ok = await U.confirm({ title: 'Arquivar matéria', text: 'As atividades pendentes de ' + sub.name + ' saem da agenda (ficam arquivadas, nada é apagado). Você pode desarquivar quando quiser.', ok: 'Arquivar' });
      if (!ok) return;
    }
    app.commit((st) => A.archiveSubject(st, id, !sub.archived), { replan: 'stable', label: sub.archived ? 'Matéria desarquivada' : 'Matéria arquivada' });
    U.toast(sub.archived ? 'Matéria arquivada.' : 'Matéria desarquivada.');
  };
  H['subj-delete'] = async (el) => {
    const id = el.getAttribute('data-id');
    const sub = M.subject(S(), id);
    const ok = await U.confirm({ title: 'Excluir matéria', text: sub.name + ', com assuntos, aulas, avaliações e atividades, vai para a lixeira. Dá para restaurar tudo de lá.', ok: 'Excluir', danger: true });
    if (!ok) return;
    const r = app.commit((st) => A.trash(st, 'subject', id), { replan: 'stable', label: 'Matéria excluída' }).result;
    app.go('materias');
    U.toast('Matéria na lixeira.', { action: 'Desfazer', onAction: () => app.commit((st) => A.restore(st, r.id), { replan: 'stable', label: 'Matéria restaurada' }) });
  };
})();
