/* Athena · Conhecimento — mapa interativo (hierarquia + pré-requisitos), decomposição do domínio,
 * critérios da meta de excelência e vulnerabilidades. Todos os números vêm de evidências registradas. */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;
  const MS = () => A.mastery;

  const KIND_LABEL = { questions: 'Questões e aplicação', recall: 'Recordação ativa', retention: 'Retenção (revisões espaçadas)', oral: 'Explicação oral', self: 'Autoavaliação' };
  const KIND_HOW = { questions: 'Resolva questões do assunto em Praticar.', recall: 'Faça uma recordação ativa (Estudar → Sessão) ou o check-in de uma tarefa de recordação.', retention: 'Revise flashcards do assunto depois de pelo menos 1 dia.', oral: 'Explique o assunto em voz alta e registre os critérios na sessão.', self: 'Faça a autoavaliação na página da disciplina.' };
  const STATE_COLOR = { 'nao-iniciado': '#e8e1d6', 'em-aprendizagem': '#efd9b8', parcial: '#f1cfa0', aprendido: '#cfe0c6', 'em-consolidacao': '#b9d4b0', consolidado: '#a3c79a', 'necessita-revisao': '#f0b9b0' };

  function map(s, sub, selected) {
    const roots = s.topics.filter((t) => t.subjectId === sub.id && !t.parentId).sort(U.byKey((t) => t.order || 0, (t) => t.name));
    if (!roots.length) return '<p class="muted">Sem assuntos nesta disciplina.</p>';
    const pos = {};
    let row = 0;
    let maxDepth = 0;
    const W = 200;
    const H = 38;
    const GX = 46;
    const GY = 14;
    const place = (t, d) => {
      maxDepth = Math.max(maxDepth, d);
      const kids = A.model.childrenOf(s, t.id);
      if (!kids.length) pos[t.id] = { x: d, y: row++ };
      else {
        kids.forEach((k) => place(k, d + 1));
        const ys = kids.map((k) => pos[k.id].y);
        pos[t.id] = { x: d, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
      }
    };
    roots.forEach((t) => place(t, 0));
    const px = (p) => 10 + p.x * (W + GX);
    const py = (p) => 10 + p.y * (H + GY);
    const width = 20 + (maxDepth + 1) * (W + GX);
    const height = 20 + row * (H + GY);
    let edges = '';
    let nodes = '';
    s.topics.filter((t) => pos[t.id]).forEach((t) => {
      const p = pos[t.id];
      if (t.parentId && pos[t.parentId]) {
        const q = pos[t.parentId];
        edges += `<path d="M${px(q) + W} ${py(q) + H / 2} C ${px(q) + W + GX / 2} ${py(q) + H / 2}, ${px(p) - GX / 2} ${py(p) + H / 2}, ${px(p)} ${py(p) + H / 2}" fill="none" stroke="var(--linha)" stroke-width="1.5"/>`;
      }
      (t.prereqIds || []).filter((id) => pos[id]).forEach((id) => {
        const q = pos[id];
        edges += `<path d="M${px(q) + W / 2} ${py(q) + (q.y < p.y ? H : 0)} L ${px(p) + W / 2} ${py(p) + (q.y < p.y ? 0 : H)}" fill="none" stroke="var(--accent)" stroke-dasharray="4 4" stroke-width="1.4" marker-end="url(#arr)"><title>pré-requisito</title></path>`;
      });
      const st = MS().topicState(s, t.id);
      const m = MS().topicMastery(s, t.id);
      const label = t.name.length > 26 ? t.name.slice(0, 25) + '…' : t.name;
      nodes += `<g class="node" data-action="go" data-to="conhecimento/${sub.id}/${t.id}" tabindex="0" role="button" aria-label="${esc(t.name)}: ${esc(MS().STATE_LABEL[st])}">
        <rect x="${px(p)}" y="${py(p)}" width="${W}" height="${H}" rx="10" fill="${STATE_COLOR[st]}" stroke="${selected === t.id ? 'var(--accent)' : 'rgba(0,0,0,.12)'}" stroke-width="${selected === t.id ? 3 : 1}"/>
        <text x="${px(p) + 10}" y="${py(p) + 16}" font-size="12" font-weight="700" fill="#3b2f2a">${MS().STATE_ICON[st]} ${esc(label)}</text>
        <text x="${px(p) + 10}" y="${py(p) + 31}" font-size="10.5" fill="#5b4d45">${m.value == null ? 'não avaliado' : Math.round(m.value) + '%' + (m.status === 'preliminar' ? ' (preliminar)' : '')}</text>
        <title>${esc(t.name)} — ${esc(MS().STATE_LABEL[st])}</title></g>`;
    });
    return `<div class="kmap"><svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Mapa de conhecimentos de ${esc(sub.name)}"><defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--accent)"/></marker></defs>${edges}${nodes}</svg></div>
      <div class="row" style="margin-top:8px">${Object.keys(STATE_COLOR).map((k) => `<span class="chip" style="background:${STATE_COLOR[k]};color:#3b2f2a">${MS().STATE_ICON[k]} ${esc(MS().STATE_LABEL[k])}</span>`).join('')}<span class="chip">⇢ tracejado = pré-requisito</span></div>`;
  }

  function topicPanel(s, t) {
    const m = MS().topicMastery(s, t.id);
    const st = MS().topicState(s, t.id);
    const ex = MS().excellenceCriteria(s, t.id);
    const sig = MS().signals(s, t.id);
    const w = s.settings.masteryWeights;
    const ev = s.evidence.filter((e) => e.topicId === t.id).sort(U.byKey((e) => e.at)).reverse().slice(0, 12);
    const next = s.tasks.filter((x) => x.topicId === t.id && x.status === 'planned').sort(U.byKey((x) => x.date, (x) => x.start)).slice(0, 4);
    const deps = MS().dependents(s, t.id);
    return `<div class="card" style="margin-top:16px"><div class="card-head"><h3>${MS().STATE_ICON[st]} ${esc(t.name)}</h3><div class="row"><span class="chip">${esc(MS().STATE_LABEL[st])}</span><button class="btn small ghost" data-action="topic-form" data-id="${t.id}">Editar</button></div></div>
      <div class="grid g2"><div>
        <div class="kpi"><b>${m.value == null ? '—' : U.pct(m.value)}</b><span>${m.value == null ? 'Domínio não avaliado: ainda não há evidências' : `${esc(MS().band(s, m.value))} · ${m.status === 'preliminar' ? 'estimativa preliminar' : 'estimativa'} · confiança ${esc(m.confidence)} · ${m.nObs} observação(ões)`}</span></div>
        <table style="margin-top:10px"><tr><th>Componente</th><th>Peso</th><th>Resultado</th><th>n</th></tr>${Object.keys(KIND_LABEL).map((k) => `<tr><td>${KIND_LABEL[k]}</td><td>${w[k]}</td><td>${m.parts[k] ? U.pct(m.parts[k].score * 100) : '<span class="muted">sem dados</span>'}</td><td>${m.parts[k] ? m.parts[k].n : 0}</td></tr>`).join('')}</table>
        <p class="note">O domínio é a média ponderada só dos componentes com dados. Autoavaliação sozinha é limitada a 60% e marcada como preliminar. Acerto por chute vale 0.</p>
        ${m.missing.length ? `<h4>Para avaliar melhor</h4><ul>${m.missing.map((k) => `<li><b>${KIND_LABEL[k]}:</b> ${KIND_HOW[k]}</li>`).join('')}</ul>` : ''}
      </div><div>
        <h4>Critérios da meta de ${s.settings.masteryTarget}% ${ex.met ? '<span class="chip ok">cumpridos</span>' : ''}</h4><ul class="checklist">${ex.criteria.map((c) => `<li>${c.ok ? '✓' : '○'} ${esc(c.label)}</li>`).join('')}</ul>
        <h4>Sinais de aprendizagem insuficiente</h4>${sig.length ? `<ul>${sig.map((x) => `<li>${esc(x.label)}</li>`).join('')}</ul>` : '<p class="muted">Nenhum sinal registrado.</p>'}
        ${(t.prereqIds || []).length ? `<p><b>Depende de:</b> ${t.prereqIds.map((p) => esc((s.topics.find((x) => x.id === p) || {}).name || '')).join(', ')}</p>` : ''}
        ${deps.length ? `<p><b>É base para:</b> ${deps.map((d) => esc(d.name)).join(', ')}</p>` : ''}
      </div></div>
      <div class="row" style="margin-top:10px"><button class="btn primary" data-action="practice-topic" data-id="${t.id}">Praticar questões</button><button class="btn" data-action="not-understood" data-id="${t.id}">Ainda não entendi</button><button class="btn" data-action="self-assess" data-subject="${t.subjectId}">Autoavaliação</button><button class="btn" data-action="evidence-form" data-id="${t.id}">Registrar evidência externa</button></div>
      <div class="grid g2" style="margin-top:12px"><div><h4>Próximas tarefas</h4>${next.length ? `<ul class="list">${next.map((x) => A.shared.taskItem(x, { showDate: true })).join('')}</ul>` : '<p class="muted">Nenhuma.</p>'}</div>
        <div><h4>Evidências recentes</h4>${ev.length ? `<ul>${ev.map((e) => `<li>${new Date(e.at).toLocaleDateString('pt-BR')} · ${esc(KIND_LABEL[e.kind] || e.kind)}: ${U.pct(e.score * 100)} <small class="muted">${esc(e.source || '')}</small></li>`).join('')}</ul>` : '<p class="muted">Nenhuma evidência registrada.</p>'}</div></div></div>`;
  }

  function vulnerabilities(s) {
    const rows = s.topics.map((t) => ({ t, sig: MS().signals(s, t.id) })).filter((x) => x.sig.length).sort((a, b) => U.sum(b.sig, (x) => x.weight) - U.sum(a.sig, (x) => x.weight));
    return rows.length ? `<ul class="list">${rows.map(({ t, sig }) => `<li class="item"><div class="grow"><b>${esc(t.name)}</b> ${ui.chipSubject(t.subjectId)}<ul>${sig.map((x) => `<li>${esc(x.label)}</li>`).join('')}</ul></div><a class="btn small" href="#conhecimento/${t.subjectId}/${t.id}">Ver</a></li>`).join('')}</ul>` : ui.empty('🛡️', 'Nenhuma vulnerabilidade registrada', 'Vulnerabilidades aparecem a partir de comportamentos registrados: erros recorrentes, acertos inseguros, esquecimento, "ainda não entendi"…');
  }

  A.views.conhecimento = {
    render(parts) {
      const s = app.state;
      const vuln = parts[0] === 'vulnerabilidades';
      const sub = !vuln && (s.subjects.find((x) => x.id === parts[0]) || s.subjects[0]);
      const topic = parts[1] && s.topics.find((t) => t.id === parts[1]);
      let body;
      if (vuln) body = vulnerabilities(s);
      else if (!sub) body = ui.empty('🧠', 'Nenhuma disciplina', 'O mapa nasce dos assuntos cadastrados.', '<button class="btn primary" data-action="subject-form">Nova disciplina</button>');
      else {
        const leaves = s.topics.filter((t) => t.subjectId === sub.id && !s.topics.some((c) => c.parentId === t.id));
        const agg = MS().aggregate(s, leaves);
        const counts = U.groupBy(leaves, (t) => MS().topicState(s, t.id));
        body = `<div class="grid g4"><div class="kpi"><b>${U.pct(agg.value)}</b><span>domínio médio (avaliados)</span></div><div class="kpi"><b>${U.pct(agg.min)}</b><span>menor domínio</span></div><div class="kpi"><b>${agg.evaluated}/${leaves.length}</b><span>assuntos com evidência</span></div><div class="kpi"><b>${(counts.consolidado || []).length}</b><span>consolidados</span></div></div>
          <div style="margin-top:14px">${map(s, sub, topic && topic.id)}</div>${topic ? topicPanel(s, topic) : '<p class="note">Clique num assunto do mapa para ver a decomposição do domínio, os critérios de excelência e as vulnerabilidades.</p>'}`;
      }
      return `<div class="topbar"><div><h1>Conhecimento</h1><div class="sub">O que você realmente sabe — com as evidências que sustentam cada número.</div></div><div class="row"><button class="btn menu-toggle" data-action="menu">☰</button></div></div>
        <nav class="tabs">${s.subjects.map((x) => `<a href="#conhecimento/${x.id}" class="${sub && sub.id === x.id ? 'active' : ''}">${esc(x.icon || '📘')} ${esc(x.name)}</a>`).join('')}<a href="#conhecimento/vulnerabilidades" class="${vuln ? 'active' : ''}">🛡️ Vulnerabilidades</a></nav>${body}`;
    }
  };

  app.actions['evidence-form'] = (d) => {
    const t = app.state.topics.find((x) => x.id === d.id);
    ui.modal('Registrar evidência externa: ' + t.name, `<form data-form="evidence" class="form"><input type="hidden" name="topicId" value="${t.id}">
      <label>Tipo<select name="kind">${ui.options([['recall', 'Recordação ativa (no papel, em grupo…)'], ['oral', 'Explicação oral'], ['questions', 'Exercícios feitos fora da Athena']], 'recall')}</select></label>
      <label>Itens corretos<input type="number" name="hit" min="0" required></label><label>Total de itens<input type="number" name="total" min="1" required></label>
      <label class="full">Descrição<input name="note" placeholder="ex.: lista do professor, 8 de 10"></label>
      <p class="note full">Registre apenas o que você realmente fez e conferiu. A evidência entra no cálculo com o mesmo peso das registradas pela Athena.</p>
      <div class="modal-actions full"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Registrar</button></div></form>`);
  };
  app.forms.evidence = (f) => {
    const total = Number(f.total);
    const hit = Math.min(Number(f.hit), total);
    if (!(total > 0)) return ui.toast('Informe o total.', 'bad');
    app.commit((s) => A.actions.addEvidence(s, f.topicId, f.kind, hit / total, { source: 'externa' + (f.note ? ': ' + f.note : ''), n: total, weight: Math.min(2, Math.max(0.5, total / 5)) }));
    ui.close();
  };
})();
