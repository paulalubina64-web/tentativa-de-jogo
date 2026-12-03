/* Lúbina Planner · componentes de interface: HTML seguro, ícones, modais, avisos, confirmações e downloads. */
L.ui = (function () {
  'use strict';
  const T = L.time;
  const M = L.model;
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const attr = esc;

  /* ---------- ícones vetoriais (traço, herdam a cor) ---------- */
  const P = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v5h5"/>',
    skip: '<path d="M6 5.5l8 6.5-8 6.5zM18 5v14"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5M12 3v3"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    archive: '<rect x="3" y="4" width="18" height="4.5" rx="1.5"/><path d="M5 8.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5M10 12.5h4"/>',
    filter: '<path d="M4 5h16l-6.2 7.5V19l-3.6 1.5v-8z"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3z"/>',
    pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/>',
    cards: '<rect x="3.5" y="7" width="13" height="13" rx="2"/><path d="M8 4h10.5A2 2 0 0 1 20.5 6v10.5"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    scale: '<path d="M12 4v16M7 20h10M5 8h14M5 8l-2.5 6a3 3 0 0 0 5 0zM19 8l-2.5 6a3 3 0 0 0 5 0z"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    home: '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    minus: '<path d="M5 12h14"/>',
    coffee: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10.5h1.5a2.5 2.5 0 0 1 0 5H17"/>',
    meal: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 0-3 3-3 6s1 4 3 4v8"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 20V9M7 13.5l5-5 5 5M5 4h14"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    grip: '<path d="M8 10h8M8 14h8"/>',
    sparkle: '<path d="M12 3l1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8z"/>'
  };
  const icon = (name, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[name] || P.info}</svg>`;
  const TYPE_ICON = { videoaula: 'video', questoes: 'pen', correcao: 'check', flashcards: 'cards', leitura: 'book', resumo: 'pen', simulado: 'target', revisao: 'star', lei: 'scale', conferencia: 'search', entrega: 'flag', tarefa: 'list' };

  /* ---------- pequenos blocos ---------- */
  function subjectChip(s, id) {
    const sub = M.subject(s, id);
    if (!sub) return '';
    return `<span class="chip subj" style="--c:${attr(sub.color)}"><i class="dot"></i>${esc(sub.name)}</span>`;
  }
  function typeChip(s, a) {
    const c = M.category(s, a.type);
    return `<span class="chip type" style="--c:${attr(c.color)}">${icon(TYPE_ICON[c.id] || c.icon || 'list')}${esc(c.name)}</span>`;
  }
  const PRIO_MARK = { alta: '★★★', media: '★★', baixa: '★' };
  const prio = (p) => `<span class="tag prio-${attr(p)}" title="Prioridade ${esc(M.PRIORITY[p] || p)}"><span aria-hidden="true">${PRIO_MARK[p] || ''}</span> ${esc(M.PRIORITY[p] || p)}</span>`;
  const bar = (pct, label) => `<div class="bar" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100" ${label ? `aria-label="${attr(label)}"` : ''}><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;
  function empty(img, text, action) {
    return `<div class="empty"><img src="img/${attr(img)}.webp" alt="" width="120" height="110" loading="lazy"><p>${esc(text)}</p>${action || ''}</div>`;
  }
  const sep = (kind) => `<div class="sep" aria-hidden="true"><img src="img/sep-${kind || 'fita'}.webp" alt="" loading="lazy"></div>`;
  function opts(map, sel) {
    return Object.keys(map).map((k) => `<option value="${attr(k)}"${k === sel ? ' selected' : ''}>${esc(Array.isArray(map[k]) ? map[k][0] : map[k])}</option>`).join('');
  }

  /* ---------- modais ---------- */
  const stack = [];
  function modal(html, o) {
    o = o || {};
    const root = document.getElementById('modal-root');
    const prevFocus = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap' + (o.wide ? ' wide' : '') + (o.sheet ? ' sheet' : '');
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt-${stack.length}" tabindex="-1">
      <button class="icon-btn close" data-a="modal-close" aria-label="Fechar">${icon('x')}</button>
      <h2 class="mtitle" id="mt-${stack.length}">${esc(o.title || '')}</h2>${html}</div>`;
    root.appendChild(wrap);
    const entry = { wrap, prevFocus, onClose: o.onClose };
    stack.push(entry);
    document.body.classList.add('has-modal');
    wrap.addEventListener('mousedown', (e) => {
      if (e.target === wrap) close();
    });
    requestAnimationFrame(() => {
      wrap.classList.add('open');
      const f = wrap.querySelector('[autofocus]') || wrap.querySelector('input:not([type=hidden]),select,textarea,button:not(.close)') || wrap.querySelector('.modal');
      if (f && !o.noFocus) f.focus({ preventScroll: true });
    });
    return wrap.querySelector('.modal');
  }
  function close(all) {
    do {
      const e = stack.pop();
      if (!e) break;
      e.wrap.remove();
      if (e.onClose) e.onClose();
      if (!stack.length) document.body.classList.remove('has-modal');
      if (e.prevFocus && e.prevFocus.focus && document.contains(e.prevFocus)) e.prevFocus.focus({ preventScroll: true });
    } while (all && stack.length);
  }
  const top = () => (stack.length ? stack[stack.length - 1].wrap.querySelector('.modal') : null);

  // Confirmação: resolve true/false. danger = ação destrutiva (botão vinho).
  function confirm(o) {
    return new Promise((resolve) => {
      let answered = false;
      const m = modal(`<div class="mbody"><p>${o.html || esc(o.text || '')}</p></div>
        <div class="mfoot"><button class="btn ghost" data-a="modal-close">${esc(o.cancel || 'Cancelar')}</button>
        <button class="btn ${o.danger ? 'danger' : 'primary'}" data-confirm="1" autofocus>${esc(o.ok || 'Confirmar')}</button></div>`, {
        title: o.title || 'Confirmar', onClose: () => !answered && resolve(false)
      });
      m.querySelector('[data-confirm]').addEventListener('click', () => {
        answered = true;
        close();
        resolve(true);
      });
    });
  }
  // Escolha entre opções: resolve com o valor escolhido ou null.
  function choose(o) {
    return new Promise((resolve) => {
      let answered = false;
      const m = modal(`<div class="mbody">${o.html || (o.text ? `<p>${esc(o.text)}</p>` : '')}<div class="choices">${o.options.map((x) => `<button class="btn ${x.cls || 'soft'} block" data-v="${attr(x.value)}">${esc(x.label)}${x.desc ? `<small>${esc(x.desc)}</small>` : ''}</button>`).join('')}</div></div>`, {
        title: o.title, onClose: () => !answered && resolve(null)
      });
      m.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => {
        answered = true;
        close();
        resolve(b.getAttribute('data-v'));
      }));
    });
  }

  /* ---------- avisos ---------- */
  function toast(text, o) {
    o = o || {};
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = 'toast ' + (o.kind || '');
    el.setAttribute('role', o.kind === 'bad' ? 'alert' : 'status');
    el.innerHTML = `<span>${esc(text)}</span>${o.action ? `<button class="btn tiny soft">${esc(o.action)}</button>` : ''}`;
    root.appendChild(el);
    let gone = false;
    const kill = () => {
      if (gone) return;
      gone = true;
      el.classList.add('out');
      setTimeout(() => el.remove(), 250);
    };
    if (o.action) el.querySelector('button').addEventListener('click', () => {
      kill();
      o.onAction && o.onAction();
    });
    setTimeout(kill, o.ms || (o.action ? 7000 : 3200));
    return kill;
  }

  /* ---------- estrelinhas na conclusão ---------- */
  function stars(target) {
    if (!target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = target.getBoundingClientRect();
    const box = document.createElement('div');
    box.className = 'stars';
    box.style.left = r.left + r.width / 2 + 'px';
    box.style.top = r.top + r.height / 2 + 'px';
    for (let i = 0; i < 7; i++) {
      const img = document.createElement('img');
      img.src = i % 2 ? 'img/orn-brilho-p.webp' : 'img/orn-brilho.webp';
      img.alt = '';
      const ang = (Math.PI * 2 * i) / 7 - Math.PI / 2;
      img.style.setProperty('--dx', Math.cos(ang) * (28 + (i % 3) * 8) + 'px');
      img.style.setProperty('--dy', Math.sin(ang) * (28 + (i % 3) * 8) + 'px');
      box.appendChild(img);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 800);
  }

  /* ---------- downloads ---------- */
  function download(data, name, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/json' });
    if (L.host && L.host.inArtifact) {
      return L.host.use('downloads').then((d) => {
        if (!d) return toast('Downloads não estão disponíveis nesta visualização do Claude.', { kind: 'bad' });
        return d.save({ filename: name, data: blob }).then(() => toast('Arquivo salvo: ' + name)).catch((e) => {
          if (e && e.code === 'declined') return;
          toast('Não foi possível salvar o arquivo' + (e && e.code === 'rate_limited' ? ': aguarde um pouco e tente de novo.' : '.'), { kind: 'bad' });
        });
      });
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
    return Promise.resolve();
  }

  // Lê os campos de um formulário como objeto simples.
  function formData(form) {
    const o = {};
    new FormData(form).forEach((v, k) => {
      if (o[k] !== undefined) o[k] = [].concat(o[k], v);
      else o[k] = v;
    });
    form.querySelectorAll('input[type=checkbox][name]').forEach((c) => {
      if (!c.closest('[data-multi]')) o[c.name] = c.checked;
    });
    return o;
  }
  const timeInput = (name, min, label, req) => `<label class="fld"><span>${esc(label)}</span><input type="time" name="${attr(name)}" value="${min != null ? T.hhmm(min) : ''}" step="60"${req ? ' required' : ''}></label>`;

  return { esc, attr, icon, TYPE_ICON, subjectChip, typeChip, prio, bar, empty, sep, opts, modal, close, top, confirm, choose, toast, stars, download, formData, timeInput, stackSize: () => stack.length };
})();
