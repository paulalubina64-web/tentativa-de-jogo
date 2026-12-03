/* Lúbina Planner · aplicação: carregamento, salvamento, navegação e eventos. */
L.app = (function () {
  'use strict';
  const T = L.time;
  const M = L.model;
  const A = L.actions;
  const U = L.ui;

  const app = {
    state: null,
    route: { name: 'inicio', arg: null },
    ui: {
      agenda: { view: 'dia', date: null },
      hidden: new Set(),
      atv: { tab: 'hoje', subject: '', type: '', priority: '', status: '', q: '' },
      selectMode: false,
      selected: new Set(),
      matShowArchived: false,
      openTopics: new Set(),
      cfgTab: 'aparencia'
    },
    handlers: {},
    forms: {},
    changes: {},
    views: {},
    saveStatus: 'ok'
  };
  const ROUTES = ['inicio', 'agenda', 'materias', 'materia', 'atividades', 'pomodoro', 'config'];
  const TITLES = { inicio: 'Início', agenda: 'Agenda', materias: 'Matérias', materia: 'Matéria', atividades: 'Atividades', pomodoro: 'Pomodoro', config: 'Configurações' };

  app.now = () => T.now(app.state ? app.state.settings.tz : 'America/Bahia');
  app.today = () => app.now().date;

  /* ---------- salvar e alterar ---------- */
  function save() {
    if (!app.state) return;
    L.db.saveState(app.state);
  }
  app.save = save;
  // Toda alteração passa por aqui: muda o estado, replaneja quando relevante, salva e redesenha.
  app.commit = function (fn, o) {
    o = o || {};
    const r = fn(app.state);
    let plan = null;
    if (o.replan) plan = A.replan(app.state, o.replan === 'full' ? 'full' : 'stable', o.label);
    save();
    if (o.render !== false) app.render();
    return o.replan ? { result: r, plan } : r;
  };

  /* ---------- navegação ---------- */
  function parseHash() {
    const h = (location.hash || '').replace(/^#\/?/, '');
    const [name, arg] = h.split('/');
    return ROUTES.includes(name) ? { name, arg: arg ? decodeURIComponent(arg) : null } : null;
  }
  app.go = function (name, arg, opts) {
    app.route = { name: ROUTES.includes(name) ? name : 'inicio', arg: arg || null };
    if (!L.host.inArtifact) {
      const h = '#' + app.route.name + (app.route.arg ? '/' + encodeURIComponent(app.route.arg) : '');
      if (location.hash !== h) history.pushState(null, '', h);
    }
    U.close(true);
    closeMore();
    app.render();
    if (!(opts && opts.keepScroll)) window.scrollTo({ top: 0 });
    const h1 = document.querySelector('#main h1');
    if (h1 && !(opts && opts.noFocus)) {
      h1.setAttribute('tabindex', '-1');
      h1.focus({ preventScroll: true });
    }
  };

  /* ---------- desenho ---------- */
  app.render = function () {
    const main = document.getElementById('main');
    if (!app.state) return;
    const v = app.views[app.route.name] || app.views.inicio;
    try {
      main.innerHTML = v.render(app.route.arg);
      if (v.after) v.after(main, app.route.arg);
    } catch (e) {
      console.error(e);
      main.innerHTML = `<div class="card error"><h2 class="script">Algo deu errado nesta tela</h2><p>${U.esc(e.message)}</p><button class="btn primary" data-a="go" data-to="inicio">Voltar ao início</button></div>`;
    }
    document.querySelectorAll('[data-nav]').forEach((n) => {
      const on = n.getAttribute('data-nav') === app.route.name || (app.route.name === 'materia' && n.getAttribute('data-nav') === 'materias');
      n.classList.toggle('on', on);
      if (on) n.setAttribute('aria-current', 'page');
      else n.removeAttribute('aria-current');
    });
    const more = document.querySelector('[data-a="more"]');
    if (more) more.classList.toggle('on', ['pomodoro', 'config'].includes(app.route.name));
    document.title = TITLES[app.route.name] + ' · Lúbina Planner';
    applyLook();
    renderSave();
  };
  function applyLook() {
    const st = app.state.settings;
    document.body.classList.remove('ts-p', 'ts-m', 'ts-g', 'ts-xg', 'dens-compacta', 'dens-confortavel');
    document.body.classList.add('ts-' + (st.textSize || 'm'), 'dens-' + (st.density || 'confortavel'));
  }
  function renderSave() {
    const el = document.getElementById('save-status');
    if (!el) return;
    const remote = L.db.mode === 'remote';
    const map = {
      ok: [remote ? 'Salvo na sua conta do Claude' : 'Salvo neste navegador', 'ok'],
      pending: ['Salvando…', ''],
      bad: ['Não foi possível salvar — tentando de novo na próxima alteração', 'bad'],
      blocked: ['Salvamento pausado: seus dados não puderam ser lidos', 'bad']
    };
    const m = map[L.db.blocked ? 'blocked' : app.saveStatus] || map.ok;
    el.className = 'save ' + m[1];
    el.innerHTML = U.icon(m[1] === 'bad' ? 'alert' : m[1] === 'ok' ? 'check' : 'clock') + '<span>' + U.esc(m[0]) + '</span>';
  }

  /* ---------- "Mais" (celular) ---------- */
  function closeMore() {
    const m = document.getElementById('more-menu');
    if (m) m.hidden = true;
    const b = document.querySelector('[data-a="more"]');
    if (b) b.setAttribute('aria-expanded', 'false');
  }
  app.handlers.more = (el) => {
    const m = document.getElementById('more-menu');
    m.hidden = !m.hidden;
    el.setAttribute('aria-expanded', String(!m.hidden));
  };

  /* ---------- eventos globais ---------- */
  function bind() {
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-a]');
      if (!el) {
        if (!e.target.closest('#more-menu,.fab-menu,.fab')) {
          closeMore();
          closeFab();
        }
        return;
      }
      const name = el.getAttribute('data-a');
      const h = app.handlers[name];
      if (!h) return;
      if (el.tagName === 'A') e.preventDefault();
      if (el.disabled) return;
      if (!['more', 'fab'].includes(name)) closeMore();
      if (name !== 'fab') closeFab();
      Promise.resolve().then(() => h(el, e)).catch((err) => {
        console.error(err);
        U.toast('Não foi possível concluir: ' + err.message, { kind: 'bad' });
      });
    });
    document.addEventListener('submit', (e) => {
      const f = e.target.closest('form[data-form]');
      if (!f) return;
      e.preventDefault();
      const h = app.forms[f.getAttribute('data-form')];
      if (h) Promise.resolve().then(() => h(U.formData(f), f)).catch((err) => {
        console.error(err);
        U.toast(err.message, { kind: 'bad' });
      });
    });
    document.addEventListener('change', (e) => {
      const el = e.target.closest('[data-c]');
      if (!el) return;
      const h = app.changes[el.getAttribute('data-c')];
      if (h) h(el, e);
    });
    document.addEventListener('input', (e) => {
      const el = e.target.closest('[data-i]');
      if (!el) return;
      const h = app.changes[el.getAttribute('data-i')];
      if (h) h(el, e);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (U.stackSize()) {
          e.preventDefault();
          U.close();
        } else if (app.focusMode) app.handlers['pomo-focus-exit']();
        closeMore();
        closeFab();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        app.handlers['search-open']();
      }
      // prende o foco dentro do modal aberto
      if (e.key === 'Tab' && U.stackSize()) {
        const m = U.top();
        const f = [...m.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0].focus();
        }
      }
    });
    window.addEventListener('popstate', () => {
      if (L.host.inArtifact || !app.state) return;
      const r = parseHash();
      if (r) {
        app.route = r;
        U.close(true);
        app.render();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (!app.state) return;
      if (document.visibilityState === 'hidden') {
        L.pomo.seen(app.state, T.nowMs());
        L.db.saveState(app.state, true);
      } else {
        L.pomo.seen(app.state, T.nowMs());
        if (!U.stackSize()) app.render();
      }
    });
    window.addEventListener('pagehide', () => {
      if (!app.state) return;
      L.pomo.seen(app.state, T.nowMs());
      L.db.flush();
    });
  }

  /* ---------- botão + ---------- */
  function closeFab() {
    const m = document.getElementById('fab-menu');
    if (m && !m.hidden) {
      m.hidden = true;
      document.querySelector('.fab').setAttribute('aria-expanded', 'false');
    }
  }
  app.handlers.fab = (el) => {
    const m = document.getElementById('fab-menu');
    m.hidden = !m.hidden;
    el.setAttribute('aria-expanded', String(!m.hidden));
    if (!m.hidden) m.querySelector('button').focus();
  };
  app.handlers.go = (el) => app.go(el.getAttribute('data-to'), el.getAttribute('data-arg'));
  app.handlers['modal-close'] = () => U.close();

  /* ---------- relógio ---------- */
  let lastMinute = null;
  function tick() {
    if (!app.state) return;
    const n = app.now();
    if (app.views.pomodoro && app.views.pomodoro.tick) app.views.pomodoro.tick();
    const key = n.date + n.min;
    if (key !== lastMinute) {
      const first = lastMinute === null;
      lastMinute = key;
      if (first) return;
      if (app.onMinute) app.onMinute(n);
      const archived = A.archivePastExams(app.state);
      if (archived) save();
      const busy = U.stackSize() || (document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) || app.dragging;
      if (!busy && app.route.name !== 'pomodoro') app.render();
      if (L.pomo.get(app.state).running && n.min % 1 === 0) {
        L.pomo.seen(app.state, T.nowMs());
        save();
      }
    }
  }

  /* ---------- carregamento ---------- */
  async function summarizeLegacy() {
    const old = await L.db.readLegacy();
    if (!old) return null;
    return {
      found: true, subjects: (old.subjects || []).length, tasks: (old.tasks || []).length, questions: (old.questions || []).length,
      savedAt: old.meta && old.meta.updatedAt ? old.meta.updatedAt : null, note: 'Preservados intactos; não foram importados (o planejamento antigo foi substituído pelo novo).'
    };
  }
  app.load = async function () {
    const main = document.getElementById('main');
    main.innerHTML = '<div class="loading"><img src="img/laco.webp" alt="" width="60" height="73"><p>Abrindo sua agenda…</p></div>';
    L.db.blocked = false;
    let st;
    try {
      await L.db.open('lubina');
      st = await L.db.loadState();
    } catch (e) {
      L.db.blocked = true;
      main.innerHTML = `<div class="card error narrow"><img src="img/il-envelope.webp" alt="" width="120"><h1 class="script">Não consegui abrir seus dados</h1>
        <p>${U.esc(e.message || 'Erro desconhecido')}. Para proteger o que já está salvo, nada foi apagado e nenhum dado novo foi gravado por cima.</p>
        <button class="btn primary" data-a="reload-data">${U.icon('reset')} Tentar de novo</button></div>`;
      renderSave();
      return;
    }
    if (!st) {
      st = M.emptyState();
      L.seed.build(st);
      st.meta.legacy = await summarizeLegacy();
      st.meta.firstOpen = new Date(T.nowMs()).toISOString();
      L.planner.plan(st, { mode: 'full', now: T.now(st.settings.tz) });
      app.firstRun = true;
    } else {
      M.migrate(st);
    }
    app.state = st;
    if (st.__fromLocalCopy) {
      delete st.__fromLocalCopy;
      U.toast('Sua conta não respondeu; abri a cópia salva neste aparelho. As alterações serão enviadas quando a conexão voltar.', { kind: 'warn', ms: 9000 });
    }
    A.archivePastExams(st);
    L.pomo.seen(st, T.nowMs());
    if (!app.ui.agenda.date) app.ui.agenda.date = app.today();
    save();
    app.render();
  };
  app.handlers['reload-data'] = () => app.load();

  app.init = function () {
    if (!L.host.inArtifact) {
      const r = parseHash();
      if (r) app.route = r;
    }
    bind();
    L.db.onSave((e) => {
      app.saveStatus = e === 'pending' ? 'pending' : e ? 'bad' : 'ok';
      if (e && e !== 'pending') console.warn('Lúbina: falha ao salvar', e);
      renderSave();
    });
    app.load();
    setInterval(tick, 1000);
  };
  return app;
})();
