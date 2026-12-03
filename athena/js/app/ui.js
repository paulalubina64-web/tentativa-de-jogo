/* Athena · peças de interface reutilizáveis (HTML seguro, modais, avisos, downloads, gráficos SVG). */
var Athena = window.Athena || {};
Athena.ui = (function () {
  'use strict';
  const U = Athena.util;
  const esc = U.esc;

  function subjectOf(id) {
    return Athena.app.state.subjects.find((s) => s.id === id) || null;
  }
  function chipSubject(id, extra) {
    const s = subjectOf(id);
    if (!s) return '<span class="chip">sem disciplina</span>';
    return `<span class="chip subj" style="--c:${esc(s.color || '#b9a7da')}">${esc(s.icon || '📘')} ${esc(s.name)}${extra || ''}</span>`;
  }
  function bar(v, cls) {
    const p = v == null || isNaN(v) ? 0 : U.clamp(v, 0, 100);
    return `<div class="bar ${cls || ''}" role="progressbar" aria-valuenow="${Math.round(p)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p}%"></i></div>`;
  }
  function meter(label, v, cls, txt) {
    return `<div class="meter"><span>${esc(label)}</span>${bar(v, cls)}<b>${txt != null ? txt : U.pct(v)}</b></div>`;
  }
  const RISK_CLS = { confortavel: 'ok', atencao: 'warn', elevado: 'bad', critico: 'bad', insuficiente: '' };
  const RISK_ICON = { confortavel: '✓', atencao: '!', elevado: '!!', critico: '✕', insuficiente: '?' };
  function risk(k, label) {
    return `<span class="chip ${RISK_CLS[k] || ''}" title="${esc(label || '')}">${RISK_ICON[k] || ''} ${esc(label ? label + ': ' : '')}${esc(Athena.grades.RISK_LABEL[k] || k)}</span>`;
  }
  const FEAS = {
    viavel: ['ok', 'Planejamento viável'], 'margem-reduzida': ['warn', 'Planejamento com margem reduzida'],
    parcial: ['warn', 'Planejamento com cobertura parcial'], critico: ['bad', 'Planejamento crítico']
  };
  function feas(k) {
    const f = FEAS[k] || ['', 'Sem planejamento'];
    return `<span class="chip ${f[0]}">${esc(f[1])}</span>`;
  }
  function empty(icon, title, text, btn) {
    return `<div class="empty"><div class="big">${icon}</div><h3>${esc(title)}</h3><p>${text || ''}</p>${btn || ''}</div>`;
  }
  function opt(value, label, selected) {
    return `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;
  }
  function options(list, selected, emptyLabel) {
    return (emptyLabel != null ? opt('', emptyLabel, !selected) : '') + list.map(([v, l]) => opt(v, l, String(v) === String(selected))).join('');
  }
  function subjectOptions(selected, emptyLabel) {
    return options(Athena.app.state.subjects.map((s) => [s.id, s.name]), selected, emptyLabel == null ? '— disciplina —' : emptyLabel);
  }

  /* ---------- modal ---------- */
  function modal(title, body, opts) {
    opts = opts || {};
    close();
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div class="modal-bg" data-action="modal-bg"><div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head"><h2>${esc(title)}</h2><button class="btn ghost" data-action="modal-close" aria-label="Fechar">✕</button></div>
      ${body}</div></div>`;
    const first = root.querySelector('input:not([type=hidden]), select, textarea, button.primary');
    if (first) setTimeout(() => first.focus(), 30);
  }
  function close() {
    const root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  }
  function confirmBox(text, onYes, yesLabel) {
    Athena.app.pendingConfirm = onYes;
    modal('Confirmar', `<p>${text}</p><div class="modal-actions"><button class="btn" data-action="modal-close">Cancelar</button><button class="btn primary danger" data-action="confirm-yes">${esc(yesLabel || 'Confirmar')}</button></div>`);
  }

  function toast(msg, kind) {
    const box = document.getElementById('toasts');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    box.appendChild(el);
    while (box.children.length > 4) box.firstElementChild.remove();
    setTimeout(() => el.classList.add('out'), 3800);
    setTimeout(() => el.remove(), 4200);
  }
  function celebrate(icon) {
    if (Athena.app.state.profile.reduceMotion || Athena.app.state.profile.motivation.animations === false) return;
    const el = document.createElement('div');
    el.className = 'celebrate';
    el.textContent = icon || '✨';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  function download(data, name, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    if (Athena.host && Athena.host.inArtifact) {
      // Dentro do Claude, arquivos só saem pela capacidade "downloads" (o Claude pede confirmação).
      const fname = String(name).replace(/\.tsv$/i, '.txt'); // .tsv não é aceito; o Anki importa .txt separado por tabulação
      return Athena.host.use('downloads').then((d) => {
        if (!d) return toast('Downloads não estão disponíveis nesta visualização do Claude.', 'bad');
        return d.save({ filename: fname, data: blob }).then(() => toast('Arquivo salvo: ' + fname)).catch((e) => {
          if (e && e.code === 'declined') return;
          toast('Não foi possível salvar o arquivo' + (e && e.code === 'host_unavailable' ? ': abra o artefato num navegador ou computador.' : e && e.code === 'rate_limited' ? ': aguarde um pouco e tente de novo.' : '.'), 'bad');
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
  }
  const MIME = {
    csv: 'text/csv;charset=utf-8', tsv: 'text/tab-separated-values;charset=utf-8', json: 'application/json', pdf: 'application/pdf',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  };

  function formData(form) {
    const out = {};
    const fd = new FormData(form);
    for (const [k, v] of fd.entries()) {
      if (k.endsWith('[]')) (out[k.slice(0, -2)] = out[k.slice(0, -2)] || []).push(v);
      else out[k] = typeof v === 'string' ? v.trim() : v;
    }
    form.querySelectorAll('input[type=checkbox][name]:not([name$="[]"])').forEach((c) => (out[c.name] = c.checked));
    return out;
  }

  /* ---------- gráfico de barras SVG ---------- */
  function bars(items, opts) {
    // items: [{label, value(0-100), color}]
    opts = opts || {};
    if (!items.length) return '<p class="muted">Sem dados ainda.</p>';
    const w = 100 / items.length;
    const h = opts.height || 140;
    return `<svg class="chart" viewBox="0 0 100 ${h / 2.2 + 18}" preserveAspectRatio="none" style="width:100%;height:${h}px" role="img" aria-label="${esc(opts.label || 'gráfico')}">
      ${items.map((it, i) => {
        const v = it.value == null ? 0 : U.clamp(it.value, 0, 100);
        const bh = (v / 100) * (h / 2.2);
        return `<g><rect x="${i * w + w * 0.18}" y="${h / 2.2 - bh + 4}" width="${w * 0.64}" height="${Math.max(bh, 0.4)}" rx="1.2" fill="${esc(it.color || 'var(--lavanda)')}"><title>${esc(it.label)}: ${it.value == null ? 'sem dados' : Math.round(v) + '%'}</title></rect>
        <text x="${i * w + w / 2}" y="${h / 2.2 + 14}" text-anchor="middle" style="font-size:3.4px">${esc(String(it.label).slice(0, 14))}</text></g>`;
      }).join('')}</svg>`;
  }
  function spark(values, color) {
    if (!values.length) return '';
    const max = Math.max(1, ...values);
    const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${30 - (v / max) * 28}`).join(' ');
    return `<svg viewBox="0 0 100 32" style="width:100%;height:46px" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color || 'var(--accent)'}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  }

  return { esc, subjectOf, chipSubject, bar, meter, risk, feas, empty, opt, options, subjectOptions, modal, close, confirmBox, toast, celebrate, download, MIME, formData, bars, spark };
})();
