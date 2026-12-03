/* Athena · controlador do aplicativo: estado, ciclo de confirmação (commit), rotas, delegação de eventos e relógio. */
var Athena = window.Athena || {};
Athena.views = Athena.views || {};
Athena.app = (function () {
  'use strict';
  const U = Athena.util;
  const ui = () => Athena.ui;

  const NAV = [
    { id: 'hoje', label: 'Hoje', icon: '🗓️' },
    { id: 'faculdade', label: 'Faculdade', icon: '🏛️' },
    { id: 'planejamento', label: 'Planejamento', icon: '🧭' },
    { id: 'estudar', label: 'Estudar', icon: '📖' },
    { id: 'praticar', label: 'Praticar', icon: '✍️' },
    { id: 'conhecimento', label: 'Conhecimento', icon: '🧠' },
    { id: 'preparacao', label: 'Preparação', icon: '🎯' },
    { id: 'conquistas', label: 'Conquistas', icon: '🏅' },
    { id: 'config', label: 'Configurações', icon: '⚙️' }
  ];
  const BOTTOM = ['hoje', 'estudar', 'praticar', 'preparacao'];

  const app = {
    state: null,
    ui: { calView: 'semana', calDate: null, calFilter: '' },
    route: { view: 'hoje', parts: [] },
    actions: {},
    forms: {},
    changes: {},
    pendingConfirm: null,
    NAV
  };

  app.now = () => new Date();
  app.today = () => U.dateStr(new Date());

  /* ---------- ciclo de confirmação ---------- */
  app.commit = function (fn, opts) {
    opts = opts || {};
    const s = app.state;
    const xpBefore = Athena.game.total(s);
    const achBefore = Object.keys(s.achievements).length;
    const rewBefore = Object.keys(s.rewards).length;
    let result;
    try {
      result = fn ? fn(s) : null;
    } catch (e) {
      console.error(e);
      ui().toast('Não foi possível concluir: ' + e.message, 'bad');
      return null;
    }
    s.meta.updatedAt = new Date().toISOString();
    Athena.actions.bump(s);
    if (opts.replan) {
      const r = Athena.planner.replan(s, { now: app.now(), reason: opts.reason || 'replanejamento' });
      if (!opts.silent) {
        const f = r.feasibility;
        ui().toast(`Cronograma reorganizado (${opts.reason || 'atualização'}): ${f.counts.excelencia + f.counts.completa + f.counts.essencial} assunto(s) cobertos${r.pending.length ? `, ${r.pending.length} pendência(s)` : ''}.`);
      }
    }
    Athena.game.checkUnlocks(s);
    const gained = Athena.game.total(s) - xpBefore;
    if (gained > 0) {
      ui().toast(`+${gained} XP`, 'xp');
      ui().celebrate('✨');
    }
    Object.keys(s.achievements).slice(achBefore).forEach((id) => {
      const a = Athena.game.ACHIEVEMENTS.find((x) => x.id === id);
      if (a) ui().toast(`Conquista desbloqueada: ${a.icon} ${a.name}`, 'xp');
    });
    Object.keys(s.rewards).slice(rewBefore).forEach((id) => {
      const r = Athena.game.REWARDS.find((x) => x.id === id);
      if (r) ui().toast(`Nova decoração na sua biblioteca: ${r.icon} ${r.name}`);
    });
    Athena.db.saveState(s);
    if (!opts.noRender) app.render();
    return result;
  };

  app.replan = (reason) => app.commit(null, { replan: true, reason });

  /* ---------- rotas ---------- */
  app.go = function (hash) {
    if (Athena.host.inArtifact) {
      setRoute(hash);
      window.scrollTo(0, 0);
      return app.render();
    }
    if (location.hash === '#' + hash) app.render();
    else location.hash = hash;
  };
  function setRoute(h) {
    const parts = (decodeURIComponent(String(h || '').replace(/^#\/?/, '')) || 'hoje').split('/');
    app.route = { view: parts[0], parts: parts.slice(1) };
  }
  function parseRoute() {
    setRoute(Athena.host.inArtifact ? '' : location.hash);
  }

  /* ---------- renderização ---------- */
  app.render = function () {
    const s = app.state;
    if (!s) return;
    document.documentElement.dataset.theme = s.profile.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.motion = s.profile.reduceMotion ? 'reduce' : '';
    const view = Athena.views[app.route.view] ? app.route.view : 'hoje';
    document.getElementById('nav').innerHTML = NAV.map((n) => `<a href="#${n.id}" class="${n.id === view ? 'active' : ''}"><span class="ico" aria-hidden="true">${n.icon}</span>${n.label}</a>`).join('');
    document.getElementById('bottom-nav').innerHTML = NAV.filter((n) => BOTTOM.includes(n.id)).map((n) => `<a href="#${n.id}" class="${n.id === view ? 'active' : ''}"><span class="ico" aria-hidden="true">${n.icon}</span>${n.label}</a>`).join('') +
      '<a href="#" data-action="menu"><span class="ico" aria-hidden="true">☰</span>Menu</a>';
    const lv = Athena.game.level(s);
    document.getElementById('side-level').innerHTML = `<div class="card soft" style="padding:10px 12px"><div class="row between"><b>${U.esc(lv.name)}</b><span class="chip accent">${lv.xp} XP</span></div>${ui().bar(lv.progress * 100)}<small>${lv.next ? `${lv.remaining} XP para ${U.esc(lv.nextName)}` : 'Nível máximo'}</small></div>`;
    document.getElementById('demo-flag').hidden = !s.meta.demo;
    const main = document.getElementById('main');
    const scroll = window.scrollY;
    try {
      main.innerHTML = Athena.views[view].render(app.route.parts) || '';
    } catch (e) {
      console.error(e);
      main.innerHTML = `<div class="card bad"><h3>Algo deu errado ao montar esta tela</h3><p>${U.esc(e.message)}</p><p class="muted">Seus dados não foram alterados. Tente outra seção ou recarregue a página.</p></div>`;
    }
    document.getElementById('sidebar').classList.remove('open');
    if (app._lastView === view) window.scrollTo(0, scroll);
    app._lastView = view;
    document.title = `Athena · ${(NAV.find((n) => n.id === view) || {}).label || ''}`;
    if (Athena.views[view].after) Athena.views[view].after(app.route.parts);
    tick();
  };

  /* ---------- relógio (Pomodoro e linha do "agora") ---------- */
  let lastAlert = null;
  function tick() {
    const s = app.state;
    const ses = s && s.activeSession;
    document.querySelectorAll('[data-timer]').forEach((el) => {
      if (!ses) return;
      const p = s.profile;
      const dur = (ses.phase === 'focus' ? p.focusMin : ses.phase === 'long' ? p.longBreakMin : p.breakMin) * 60000;
      const el2 = Athena.actions.sessionElapsed(ses, Date.now());
      const left = dur - el2;
      const over = left < 0;
      const m = Math.floor(Math.abs(left) / 60000);
      const sec = Math.floor((Math.abs(left) % 60000) / 1000);
      el.textContent = `${over ? '+' : ''}${U.pad(m)}:${U.pad(sec)}`;
      const ring = document.querySelector('[data-ring]');
      if (ring) ring.setAttribute('stroke-dashoffset', String(628 * Math.min(1, el2 / dur)));
      if (over && lastAlert !== ses.id + ses.phase + ses.cycles) {
        lastAlert = ses.id + ses.phase + ses.cycles;
        ui().toast(ses.phase === 'focus' ? 'Bloco de foco concluído. Faça a pausa.' : 'Pausa concluída. Pronta para o próximo bloco?');
      }
    });
    const mini = document.getElementById('mini-timer');
    if (mini) {
      mini.hidden = !ses;
      if (ses) {
        const el2 = Athena.actions.sessionElapsed(ses, Date.now());
        mini.textContent = `⏱ ${ses.running ? '' : '(pausado) '}${U.pad(Math.floor(el2 / 60000))}:${U.pad(Math.floor((el2 % 60000) / 1000))}`;
      }
    }
  }

  /* ---------- delegação de eventos ---------- */
  function bind() {
    document.addEventListener('click', (ev) => {
      // Dentro do Claude, links internos (#rota/sub) viram navegação interna.
      const link = Athena.host.inArtifact && ev.target.closest('a[href^="#"]');
      if (link && !link.dataset.action) {
        ev.preventDefault();
        return app.go(link.getAttribute('href').slice(1));
      }
      const el = ev.target.closest('[data-action]');
      if (!el) return;
      const name = el.dataset.action;
      if (name === 'modal-bg' && ev.target !== el) return;
      const fn = app.actions[name];
      if (!fn) return;
      ev.preventDefault();
      try {
        fn(el.dataset, el, ev);
      } catch (e) {
        console.error(e);
        ui().toast('Erro: ' + e.message, 'bad');
      }
    });
    document.addEventListener('submit', (ev) => {
      const form = ev.target.closest('form[data-form]');
      if (!form) return;
      ev.preventDefault();
      const fn = app.forms[form.dataset.form];
      if (!fn) return;
      try {
        fn(ui().formData(form), form, ev.submitter);
      } catch (e) {
        console.error(e);
        ui().toast('Erro: ' + e.message, 'bad');
      }
    });
    document.addEventListener('change', (ev) => {
      const el = ev.target.closest('[data-change]');
      if (!el) return;
      const fn = app.changes[el.dataset.change];
      if (fn) fn(el, ev);
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') ui().close();
    });
    window.addEventListener('hashchange', () => {
      if (Athena.host.inArtifact || !app.state) return;
      parseRoute();
      app.render();
    });
    window.addEventListener('beforeunload', () => Athena.db.flush());
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && Athena.db.flush());
  }

  app.actions['modal-close'] = () => ui().close();
  app.actions['modal-bg'] = () => ui().close();
  app.actions['confirm-yes'] = () => {
    const f = app.pendingConfirm;
    app.pendingConfirm = null;
    ui().close();
    if (f) f();
  };
  app.actions.menu = () => document.getElementById('sidebar').classList.toggle('open');
  app.actions.go = (d) => app.go(d.to);
  app.actions.theme = () => app.commit((s) => (s.profile.theme = s.profile.theme === 'dark' ? 'light' : 'dark'));
  app.actions.replan = () => app.replan('reorganização solicitada');

  /* ---------- inicialização ---------- */
  const NS_KEY = 'athena-ns';
  let saveListener = false;
  app.load = async function (ns) {
    const main = document.getElementById('main');
    if (main) main.innerHTML = '<div class="card center" style="margin-top:40px"><p>🦉 Carregando seus dados…</p></div>';
    await Athena.db.open(ns);
    let raw = null;
    let loadError = null;
    try {
      raw = await Athena.db.loadState();
    } catch (e) {
      console.warn(e);
      loadError = e;
    }
    // Se os dados existem mas não puderam ser lidos, NÃO começamos vazios por cima deles.
    if (loadError) {
      app.state = null;
      Athena.db.blocked = true;
      if (main) main.innerHTML = `<div class="card bad" style="margin-top:40px"><h2>Não foi possível buscar seus dados agora</h2><p>${U.esc(loadError.message || String(loadError))}</p><p>Nada foi apagado nem sobrescrito. Verifique a conexão e tente de novo.</p><button class="btn primary" data-action="reload-data">Tentar de novo</button></div>`;
      return;
    }
    Athena.db.blocked = false;
    const fromLocal = raw && raw.__fromLocalCopy;
    if (raw) delete raw.__fromLocalCopy;
    let s;
    try {
      s = raw ? Athena.model.migrate(raw) : Athena.model.emptyState();
    } catch (e) {
      console.error(e);
      s = Athena.model.emptyState();
      Athena.db.blocked = true; // não sobrescreve o que está salvo com um estado vazio
      setTimeout(() => ui().toast('Não foi possível ler os dados salvos; use "Restaurar backup" em Configurações.', 'bad'), 500);
    }
    if (ns === 'athena-demo' && !raw && Athena.demo) s = Athena.demo.build(new Date());
    if (ns === 'athena-demo') s.meta.demo = true;
    s.meta.rev = (s.meta.rev || 0) + 1;
    app.state = s;
    if (!saveListener) {
      saveListener = true;
      Athena.db.onSave((err) => err && ui().toast('Falha ao salvar: ' + (err.message || err.code || err) + '. Faça um backup em Configurações → Dados.', 'bad'));
    }
    if (fromLocal) setTimeout(() => ui().toast('Sem acesso à sua conta agora: mostrando a cópia salva neste navegador.', 'bad'), 400);
    // Tarefas cujo horário passou sem check-in → reorganiza automaticamente o planejamento.
    const n = U.nowParts(new Date());
    const late = s.tasks.some((t) => t.status === 'planned' && !t.locked && (!s.activeSession || s.activeSession.taskId !== t.id) && U.dt(t.date, U.toMin(t.end)) <= U.dt(n.date, n.min));
    if (late) {
      Athena.planner.replan(s, { now: new Date(), reason: 'tarefas atrasadas' });
      setTimeout(() => ui().toast('Algumas tarefas passaram do horário sem registro: elas estão na Central de pendências e o plano foi reorganizado.'), 400);
    }
    if (!s.profile.onboarding.done && !s.subjects.length && app.route.view === 'hoje' && !s.meta.demo) app.route = { view: 'boasvindas', parts: [] };
    if (!Athena.db.blocked) Athena.db.saveState(s);
    app.render();
  };

  // Troca entre seus dados e a demonstração sem recarregar a página (funciona também dentro do Claude).
  app.reopen = async function (ns) {
    await Athena.db.flush().catch(() => {});
    if (ns === 'athena') Athena.host.session.remove(NS_KEY);
    else Athena.host.session.set(NS_KEY, ns);
    app.ui.run = null;
    app.route = { view: 'hoje', parts: [] };
    if (!Athena.host.inArtifact && location.hash) history.replaceState(null, '', location.pathname + location.search);
    await app.load(ns);
  };
  app.actions['reload-data'] = () => app.load(Athena.db.namespace);

  app.init = async function () {
    parseRoute();
    bind();
    await app.load(Athena.host.session.get(NS_KEY) || 'athena');
    setInterval(() => app.state && tick(), 1000);
  };

  return app;
})();
