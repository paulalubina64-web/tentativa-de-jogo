/* Lúbina Planner · Pomodoro integrado (regressivo ou cronômetro livre). Sem sons, sem notificações,
 * sem transições automáticas e sem animação no fim. Nunca conclui atividade sozinho. */
(function () {
  'use strict';
  const app = L.app;
  const T = L.time;
  const M = L.model;
  const PO = L.pomo;
  const A = L.actions;
  const U = L.ui;
  const esc = U.esc;
  const at = U.attr;
  const S = () => app.state;
  const H = app.handlers;
  const R = 108; // raio do anel
  const CIRC = 2 * Math.PI * R;
  const fmt = (sec) => T.clock(Math.max(0, Math.floor(sec)));

  function display(v) {
    if (v.phase === 'idle') {
      const cfg = S().settings.pomodoro;
      const min = v.next === 'pausa' ? (v.breakKind === 'longa' ? cfg.long : cfg.short) : app.ui.pomoMin || cfg.focus;
      return { main: T.clock(min * 60), sub: v.next === 'pausa' ? 'Pausa ' + (v.breakKind === 'longa' ? 'longa' : 'curta') + ' disponível' : 'Pronto para focar', over: false, prog: 0 };
    }
    if (v.mode === 'livre') return { main: fmt(v.elapsed), sub: 'Cronômetro livre', over: false, prog: v.progress };
    if (v.over > 0) return { main: '+' + fmt(v.over), sub: 'Tempo excedente — só conta se você confirmar', over: true, prog: 1 };
    return { main: fmt(Math.ceil(v.remaining)), sub: 'de ' + fmt(v.target), over: false, prog: v.progress };
  }
  function hearts(v) {
    const every = Math.max(1, S().settings.pomodoro.every || 2);
    const done = Math.min(every, v.cycles || 0);
    let out = '';
    for (let i = 0; i < every; i++) out += `<span class="heart${i < done ? ' on' : ''}" aria-hidden="true">${U.icon('heart')}</span>`;
    return `<div class="hearts" title="Ciclos até a pausa longa">${out}<span class="visually-hidden">${done} de ${every} ciclos até a pausa longa</span></div>`;
  }

  function ring(v) {
    const d = display(v);
    const off = CIRC * (1 - Math.min(1, d.prog));
    const label = v.phase === 'foco' ? 'Foco' : v.phase === 'pausa' ? (v.breakKind === 'longa' ? 'Pausa longa' : 'Pausa curta') : 'Pomodoro';
    return `<div class="ring-box${v.phase === 'pausa' ? ' is-break' : ''}${d.over ? ' is-over' : ''}">
      <img class="ring-bow" src="img/laco.webp" alt="" width="66" height="80">
      <svg class="ring" viewBox="0 0 260 260" aria-hidden="true">
        <circle class="ring-bg" cx="130" cy="130" r="${R}"/>
        <circle class="ring-fg" cx="130" cy="130" r="${R}" stroke-dasharray="${CIRC.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 130 130)"/>
      </svg>
      <img class="ring-star s1" src="img/orn-brilho.webp" alt=""><img class="ring-star s2" src="img/orn-brilho-p.webp" alt="">
      <div class="ring-text"><span class="ring-phase">${label}</span><span class="ring-time" data-pomo-time role="timer" aria-live="off">${esc(d.main)}</span><span class="ring-sub" data-pomo-sub>${esc(d.sub)}</span></div>
    </div>`;
  }

  function activityPicker(v) {
    const s = S();
    const a = v.activityId ? M.activity(s, v.activityId) : null;
    if (v.phase !== 'idle' && v.phase === 'foco') {
      return a ? `<div class="pomo-act" style="--c:${at((M.subject(s, a.subjectId) || {}).color || '#FD83A8')}"><span class="muted small">Atividade</span><b>${esc(a.title)}</b>
        <span class="muted small">${T.dur(A.spentOf(s, a.id))} registrados · planejado ${T.dur(a.dur)}</span><button class="btn tiny ghost" data-a="pomo-detach">Desvincular</button></div>` : '<p class="muted small center">Sessão sem atividade vinculada.</p>';
    }
    if (v.phase !== 'idle') return '';
    const n = app.now();
    const opts = [];
    const seen = new Set();
    for (let i = 0; i < 3; i++) {
      L.cal.activitiesOn(s, T.addDays(n.date, i)).forEach((it) => {
        if (it.a.rec || M.done(it.a) || it.partDone || seen.has(it.id)) return;
        seen.add(it.id);
        opts.push(it.a);
      });
    }
    s.activities.filter((x) => M.isUnscheduled(x) && !x.archived).forEach((x) => !seen.has(x.id) && opts.push(x));
    const sel = app.ui.pomoAct || '';
    return `<label class="fld pomo-pick"><span>Vincular a uma atividade (opcional)</span><select data-c="pomo-act"><option value="">Sem atividade</option>${opts.slice(0, 60).map((x) => `<option value="${at(x.id)}"${x.id === sel ? ' selected' : ''}>${esc(x.title)}</option>`).join('')}</select></label>`;
  }
  app.changes['pomo-act'] = (el) => (app.ui.pomoAct = el.value || null);

  function controls(v) {
    const cfg = S().settings.pomodoro;
    if (v.phase === 'idle') {
      const nextBreak = v.next === 'pausa';
      return `<div class="pomo-ctrl">
        ${nextBreak ? `<button class="btn primary big" data-a="pomo-break">${U.icon('coffee')} Iniciar pausa ${v.breakKind === 'longa' ? 'longa (' + cfg.long + ' min)' : 'curta (' + cfg.short + ' min)'}</button><button class="btn soft" data-a="pomo-skip">${U.icon('skip')} Pular pausa</button>` : `<button class="btn primary big" data-a="pomo-go">${U.icon('play')} Começar foco</button>`}
      </div>
      ${nextBreak ? '' : `<div class="pomo-setup">
        <div class="seg" role="group" aria-label="Modo">${[['regressivo', 'Regressivo'], ['livre', 'Cronômetro livre']].map(([k, l]) => `<button class="seg-b${(app.ui.pomoMode || v.mode) === k ? ' on' : ''}" data-a="pomo-mode" data-v="${k}" aria-pressed="${(app.ui.pomoMode || v.mode) === k}">${l}</button>`).join('')}</div>
        ${(app.ui.pomoMode || v.mode) === 'regressivo' ? `<div class="chips" role="group" aria-label="Duração do foco">${cfg.presets.map((p) => `<button class="chip-btn${(app.ui.pomoMin || cfg.focus) === p ? ' on' : ''}" data-a="pomo-preset" data-v="${p}" aria-pressed="${(app.ui.pomoMin || cfg.focus) === p}">${p} min</button>`).join('')}<button class="chip-btn${cfg.presets.includes(app.ui.pomoMin || cfg.focus) ? '' : ' on'}" data-a="pomo-custom">${cfg.presets.includes(app.ui.pomoMin || cfg.focus) ? 'Outro' : (app.ui.pomoMin || cfg.focus) + ' min'}</button></div>` : '<p class="muted small center">Conta para cima, sem limite. Encerre quando quiser.</p>'}
        ${activityPicker(v)}
      </div>`}`;
    }
    return `<div class="pomo-ctrl">
        ${v.running ? `<button class="btn primary big" data-a="pomo-pause">${U.icon('pause')} Pausar</button>` : `<button class="btn primary big" data-a="pomo-resume">${U.icon('play')} Retomar</button>`}
        <button class="btn soft" data-a="pomo-finish">${U.icon('stop')} Finalizar</button>
        <button class="btn ghost" data-a="pomo-reset">${U.icon('reset')} Reiniciar</button>
        ${v.phase === 'pausa' ? `<button class="btn ghost" data-a="pomo-skip">${U.icon('skip')} Pular pausa</button>` : ''}
      </div>
      ${v.mode === 'regressivo' ? `<div class="pomo-adjust" role="group" aria-label="Ajustar duração"><button class="btn tiny soft" data-a="pomo-adj" data-v="-5">−5 min</button><button class="btn tiny soft" data-a="pomo-adj" data-v="-1">−1</button><button class="btn tiny soft" data-a="pomo-adj" data-v="1">+1</button><button class="btn tiny soft" data-a="pomo-adj" data-v="5">+5 min</button></div>` : ''}
      ${v.phase === 'foco' ? `<div class="pomo-adjust"><button class="btn tiny ghost" data-a="pomo-switch-mode">${v.mode === 'livre' ? 'Mudar para regressivo' : 'Mudar para cronômetro livre'}</button></div>` : ''}
      ${activityPicker(v)}`;
  }

  function todayLog() {
    const s = S();
    const d = app.today();
    const list = s.sessions.filter((x) => x.date === d).slice().reverse();
    const foco = list.filter((x) => x.kind === 'foco').reduce((x, y) => x + y.sec, 0);
    return `<section class="card pomo-log" aria-labelledby="h-log"><div class="sec-head"><h2 class="h2" id="h-log">Registro de hoje</h2><span class="muted small">${T.dur(Math.round(foco / 60)) || '0 min'} de foco</span></div>
      ${list.length ? `<ul class="log">${list.slice(0, 12).map((x) => {
        const a = x.activityId ? M.activity(s, x.activityId) : null;
        const t0 = T.at(Date.parse(x.startAt), s.settings.tz);
        return `<li><span class="tag ${x.kind === 'foco' ? 'soft' : 'gray'}">${x.kind === 'foco' ? 'Foco' : 'Pausa'}</span> ${T.hm(t0.min)} · <b>${T.durSec(x.sec)}</b>${x.overSec ? ` <small>(inclui +${T.durSec(x.overSec)} excedente)</small>` : ''}${a ? ' · ' + esc(a.title) : ''}</li>`;
      }).join('')}</ul>` : '<p class="muted small">Nenhuma sessão registrada hoje.</p>'}
      <p class="muted small">Precisa corrigir? Abra a atividade e ajuste “Tempo efetivamente gasto” — só a diferença é registrada, sem contar duas vezes.</p></section>`;
  }

  app.views.pomodoro = {
    render() {
      const v = PO.view(S(), T.nowMs());
      return `<div class="page-head"><h1 class="h1">Pomodoro</h1><button class="btn tiny ghost" data-a="pomo-focus">${U.icon('expand')} Modo foco</button></div>
        <section class="pomo card" aria-label="Temporizador">${ring(v)}${hearts(v)}${v.away && v.phase !== 'idle' ? `<p class="note">${U.icon('info')} A página ficou fechada ou em segundo plano por ${T.dur(Math.round(v.away.sec / 60))}. Esse tempo só conta se você confirmar ao finalizar.</p>` : ''}${controls(v)}</section>
        ${todayLog()}
        <p class="muted small center">Foco ${S().settings.pomodoro.focus} · pausa curta ${S().settings.pomodoro.short} · pausa longa ${S().settings.pomodoro.long} a cada ${S().settings.pomodoro.every} ciclos — altere em Configurações → Pomodoro.</p>`;
    },
    // atualiza só o mostrador (sem redesenhar a tela) e mantém o título da aba em dia
    tick() {
      const s = S();
      const v = PO.view(s, T.nowMs());
      if (v.phase === 'idle') return;
      const d = display(v);
      if (app.route.name === 'pomodoro' || app.focusMode) {
        const t = document.querySelectorAll('[data-pomo-time]');
        t.forEach((x) => (x.textContent = d.main));
        document.querySelectorAll('[data-pomo-sub]').forEach((x) => (x.textContent = d.sub));
        document.querySelectorAll('.ring-fg').forEach((c) => c.setAttribute('stroke-dashoffset', (CIRC * (1 - Math.min(1, d.prog))).toFixed(1)));
        document.querySelectorAll('.ring-box').forEach((b) => b.classList.toggle('is-over', d.over));
      }
      if (v.running) document.title = d.main + ' · ' + (v.phase === 'foco' ? 'Foco' : 'Pausa') + ' · Lúbina';
    }
  };

  /* ---------- ações ---------- */
  const now = () => T.nowMs();
  const rerender = () => {
    app.render();
    if (app.focusMode) renderFocus();
  };
  H['pomo-preset'] = (el) => {
    app.ui.pomoMin = +el.getAttribute('data-v');
    rerender();
  };
  H['pomo-custom'] = async () => {
    const m = await app.askMinutes(app.ui.pomoMin || S().settings.pomodoro.focus);
    if (!m) return;
    app.ui.pomoMin = m;
    rerender();
  };
  H['pomo-mode'] = (el) => {
    app.ui.pomoMode = el.getAttribute('data-v');
    rerender();
  };
  H['pomo-go'] = () => {
    const cfg = S().settings.pomodoro;
    app.commit((s) => PO.start(s, { kind: 'foco', minutes: app.ui.pomoMin || cfg.focus, mode: app.ui.pomoMode || cfg.mode, activityId: app.ui.pomoAct || null }, now()), { render: false });
    app.ui.pomoAct = null;
    rerender();
  };
  H['pomo-break'] = () => {
    app.commit((s) => PO.start(s, { kind: 'pausa' }, now()), { render: false });
    rerender();
  };
  H['pomo-pause'] = () => {
    app.commit((s) => PO.pause(s, now()), { render: false });
    rerender();
  };
  H['pomo-resume'] = () => {
    app.commit((s) => PO.resume(s, now()), { render: false });
    rerender();
  };
  H['pomo-adj'] = (el) => {
    app.commit((s) => PO.adjust(s, +el.getAttribute('data-v')), { render: false });
    rerender();
  };
  H['pomo-switch-mode'] = () => {
    const v = PO.view(S(), now());
    app.commit((s) => {
      PO.setMode(s, v.mode === 'livre' ? 'regressivo' : 'livre');
      if (v.mode === 'livre') PO.setTarget(s, Math.max(Math.ceil(v.elapsed / 60) + 5, s.settings.pomodoro.focus));
    }, { render: false });
    rerender();
  };
  H['pomo-skip'] = () => {
    app.commit((s) => PO.skipBreak(s), { render: false });
    rerender();
  };
  H['pomo-detach'] = () => {
    app.commit((s) => PO.detach(s), { render: false });
    rerender();
  };
  H['pomo-reset'] = async () => {
    const v = PO.view(S(), now());
    if (v.elapsed >= 1) {
      const ok = await U.confirm({ title: 'Reiniciar a sessão', text: 'Os ' + fmt(v.elapsed) + ' contados nesta sessão serão descartados (não entram no registro).', ok: 'Descartar e reiniciar', danger: true });
      if (!ok) return;
    }
    app.commit((s) => PO.reset(s), { render: false });
    rerender();
  };

  // Finalizar: 1) quanto contar (excedente e tempo fora só com confirmação); 2) o que fazer com a atividade.
  H['pomo-finish'] = async () => {
    const s = S();
    const t = now();
    const v = PO.view(s, t);
    if (v.phase === 'idle') return;
    const ch = PO.choices(s, t);
    let count = v.mode === 'regressivo' ? Math.min(ch.all, Math.round(v.target)) : ch.all;
    if (v.phase === 'foco') {
      const opts = [];
      if (ch.untilAway != null) opts.push({ value: 'away', label: 'Contar até quando saí: ' + fmt(ch.untilAway), desc: 'Descarta o período com a página fechada' });
      if (ch.target != null) opts.push({ value: 'target', label: 'Contar o tempo planejado: ' + fmt(ch.target), desc: 'Sem o excedente' });
      if (opts.length) {
        opts.push({ value: 'all', label: 'Contar tudo: ' + fmt(ch.all), desc: v.over > 0 ? 'Inclui +' + fmt(v.over) + ' de excedente' : 'Inclui o período fora' });
        const pick = await U.choose({ title: 'Quanto tempo registrar?', text: 'Nada além do que você confirmar entra nas horas estudadas.', options: opts });
        if (!pick) return;
        count = pick === 'away' ? ch.untilAway : pick === 'target' ? ch.target : ch.all;
      }
    }
    const aid = v.phase === 'foco' ? v.activityId : null;
    const a = aid ? M.activity(s, aid) : null;
    let what = 'end';
    if (a && !M.done(a)) {
      what = await U.choose({
        title: 'Sessão encerrada · ' + fmt(count), text: a.title,
        options: [
          { value: 'done', label: 'Concluir a atividade', cls: 'primary' },
          { value: 'partial', label: 'Registrar conclusão parcial', desc: 'Guarda o progresso e remarca só o restante' },
          { value: 'keep', label: 'Manter em andamento', desc: 'Continua depois, sem replanejar' },
          { value: 'end', label: 'Só encerrar a sessão' }
        ]
      });
      if (!what) return;
    }
    app.commit((st) => {
      PO.finish(st, t, count);
      if (!a) return;
      if (what === 'done') A.complete(st, a.id);
      else if (what === 'keep') a.status = 'andamento';
      else if (what === 'end' && a.status === 'andamento') a.status = a.doneMin > 0 ? 'parcial' : 'pendente';
    }, what === 'done' ? { replan: 'stable', label: 'Concluída pelo Pomodoro', render: false } : { render: false });
    if (what === 'partial') app.askPartial(a.id, Math.max(1, Math.round(count / 60)), true);
    else U.toast(count > 0 ? fmt(count) + ' registrados.' + (what === 'done' ? ' Atividade concluída.' : '') : 'Sessão encerrada sem tempo registrado.');
    if (what === 'done') U.stars(document.querySelector('.ring-box'));
    rerender();
  };

  /* ---------- modo foco (tela cheia opcional) ---------- */
  function renderFocus() {
    let el = document.getElementById('focus-layer');
    if (!app.focusMode) {
      if (el) el.remove();
      document.body.classList.remove('focus-on');
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'focus-layer';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Modo foco');
      document.body.appendChild(el);
    }
    const v = PO.view(S(), now());
    const a = v.activityId ? M.activity(S(), v.activityId) : null;
    el.innerHTML = `<div class="focus-inner">${ring(v)}${hearts(v)}${a ? `<p class="focus-act">${esc(a.title)}</p>` : ''}
      <div class="pomo-ctrl">${v.phase === 'idle' ? (v.next === 'pausa' ? `<button class="btn primary big" data-a="pomo-break">${U.icon('coffee')} Iniciar pausa</button>` : `<button class="btn primary big" data-a="pomo-go">${U.icon('play')} Começar foco</button>`) : v.running ? `<button class="btn primary big" data-a="pomo-pause">${U.icon('pause')} Pausar</button>` : `<button class="btn primary big" data-a="pomo-resume">${U.icon('play')} Retomar</button>`}
      ${v.phase !== 'idle' ? `<button class="btn soft" data-a="pomo-finish">${U.icon('stop')} Finalizar</button>` : ''}
      <button class="btn ghost" data-a="pomo-focus-exit">${U.icon('x')} Sair do modo foco</button></div></div>`;
    document.body.classList.add('focus-on');
  }
  H['pomo-focus'] = () => {
    app.focusMode = true;
    renderFocus();
    const el = document.getElementById('focus-layer');
    if (el && el.requestFullscreen && !L.host.inArtifact) el.requestFullscreen().catch(() => {});
    const b = el && el.querySelector('button');
    if (b) b.focus();
  };
  H['pomo-focus-exit'] = () => {
    app.focusMode = false;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    renderFocus();
  };
})();
