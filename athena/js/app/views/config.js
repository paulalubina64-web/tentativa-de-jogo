/* Athena · Configurações — perfil e preferências, "O que a Athena sabe sobre mim", parâmetros,
 * dados (backup/restauração/exportações/armazenamento/demonstração), IA opcional e matriz de funcionalidades. */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;

  const TABS = [['', 'Perfil e preferências'], ['memoria', 'O que a Athena sabe sobre mim'], ['parametros', 'Parâmetros'], ['dados', 'Dados e backup'], ['ia', 'Inteligência artificial'], ['funcionalidades', 'Funcionalidades']];
  const KIND = { declarado: ['info', 'Declarado'], observado: ['ok', 'Observado'], inferido: ['accent', 'Inferido'], hipotese: ['warn', 'Hipótese'] };

  function profileTab(s) {
    const p = s.profile;
    const M = A.learning.METHODS;
    return `<form data-form="profile" class="card"><h3>Perfil acadêmico</h3><div class="form">
        <label>Como quer ser chamada<input name="name" value="${esc(p.name)}"></label>
        <label>Universidade<input name="university" value="${esc(p.university)}"></label>
        <label>Curso<input name="course" value="${esc(p.course)}"></label>
        <label>Semestre atual<input name="semester" value="${esc(p.semester)}"></label>
        <label class="full">Objetivos acadêmicos<textarea name="goals" rows="2">${esc(p.motivation.goals || '')}</textarea></label>
        <label class="full">Dificuldades que você reconhece<textarea name="difficulties" rows="2">${esc(p.difficulties)}</textarea></label>
        <label class="full">Conhecimentos prévios<textarea name="priorKnowledge" rows="2">${esc(p.priorKnowledge)}</textarea></label>
        <div class="full"><b>Métodos que funcionam para você</b><div class="checks">${Object.keys(M).map((k) => `<label class="inline"><input type="checkbox" name="methods[]" value="${k}" ${(p.preferredMethods || []).includes(k) ? 'checked' : ''}> ${esc(M[k].label)}</label>`).join('')}</div></div>
        <label>Linguagem das explicações<select name="languagePref">${ui.options([['simples', 'Simples e direta'], ['tecnica', 'Técnica'], ['exemplos', 'Com muitos exemplos']], p.languagePref)}</select></label>
      </div><h3>Preferências</h3><div class="form">
        <label>Tema<select name="theme">${ui.options([['light', 'Claro'], ['dark', 'Escuro']], p.theme)}</select></label>
        <label class="inline"><input type="checkbox" name="reduceMotion" ${p.reduceMotion ? 'checked' : ''}> Reduzir animações</label>
        <label class="inline"><input type="checkbox" name="animations" ${p.motivation.animations !== false ? 'checked' : ''}> Celebrações visuais discretas</label>
        <label class="inline"><input type="checkbox" name="challenges" ${p.motivation.challenges !== false ? 'checked' : ''}> Destacar desafios</label>
      </div><p class="note">Horários, limites e janelas de estudo ficam em <a href="#planejamento/rotina">Planejamento → Rotina</a>. Você pode refazer a entrevista inicial em <a href="#boasvindas">Boas-vindas</a>.</p>
      <div class="modal-actions"><button class="btn primary">Salvar</button></div></form>`;
  }

  function memoryTab(s) {
    const dec = A.memory.declared(s);
    const obs = A.memory.observed(s);
    const dismissed = s.memory.dismissed || [];
    const row = (o, editable) => {
      const k = KIND[o.kind] || ['', o.kind];
      return `<li class="item"><div class="grow"><b>${esc(o.label)}:</b> ${o.corrected ? `<s class="muted">${esc(o.value)}</s> → <b>${esc(o.corrected)}</b> <small class="muted">(corrigido por você)</small>` : esc(o.value)}
        <div class="t-meta"><span class="chip ${k[0]}">${k[1]}</span>${o.category ? `<span>${esc(o.category)}</span>` : ''}${o.evidence ? `<span>Evidência: ${esc(o.evidence)}</span>` : ''}${o.n != null ? `<span>n = ${o.n}</span>` : ''}${o.confidence ? `<span>confiança: ${esc(o.confidence)}</span>` : ''}${o.updatedAt ? `<span>atualizado ${new Date(o.updatedAt).toLocaleDateString('pt-BR')}</span>` : ''}</div></div>
        ${editable ? `<div class="row"><button class="btn small" data-action="memory-correct" data-key="${esc(o.key)}">Corrigir</button><button class="btn small ghost" data-action="memory-dismiss" data-key="${esc(o.key)}">Excluir</button></div>` : o.id ? `<button class="btn small ghost" data-action="memory-del-declared" data-id="${esc(o.id)}">Excluir</button>` : ''}</li>`;
    };
    return `<p class="note">Aqui está tudo o que a Athena usa para personalizar seu estudo, separado por origem: <b>declarado</b> (você disse), <b>observado</b> (medido nos seus registros), <b>inferido</b> (conclusão com evidência) e <b>hipótese</b> (poucos dados — não é usada como verdade). Não há diagnósticos; um dia ruim não vira conclusão; atraso não é tratado como procrastinação.</p>
      <div class="card"><div class="card-head"><h3>Declarado por você</h3><button class="btn small" data-action="memory-add">＋ Adicionar informação</button></div><ul class="list">${dec.map((o) => row(o, false)).join('') || '<li class="muted">Nada declarado ainda.</li>'}</ul><small class="muted">Itens do perfil são editados em Perfil e em Rotina.</small></div>
      <div class="card" style="margin-top:16px"><h3>Observado e inferido pelos seus registros</h3><ul class="list">${obs.map((o) => row(o, true)).join('') || '<li class="muted">Ainda não há registros suficientes. As observações aparecem conforme você estuda, faz check-in e resolve questões.</li>'}</ul></div>
      ${dismissed.length ? `<div class="card" style="margin-top:16px"><h3>Excluídos por você</h3><p>${dismissed.map(esc).join(', ')}</p><button class="btn small" data-action="memory-restore">Restaurar todos</button></div>` : ''}`;
  }

  function paramsTab(s) {
    const S = s.settings;
    const grp = (title, key, labels, note) => `<fieldset class="card" style="margin-bottom:12px"><legend><b>${title}</b></legend><div class="form three">${Object.keys(S[key]).map((k) => `<label>${esc(labels[k] || k)}<input type="number" step="any" min="0" name="${key}.${k}" value="${S[key][k]}"></label>`).join('')}</div>${note ? `<p class="note">${note}</p>` : ''}</fieldset>`;
    const tm = S.topicMinutes;
    return `<form data-form="params"><p class="note">Todos os parâmetros abaixo são <b>hipóteses de implementação</b>, configuráveis — não verdades científicas universais. Alterá-los recalcula o cronograma.</p>
      ${grp('Pesos de prioridade', 'priorityWeights', A.priority.FACTOR_LABEL, 'Padrão: urgência 25, lacuna 20, relevância 15, necessidade de nota 15, dificuldade 10, dependência 10, revisão 5.')}
      ${grp('Pesos do domínio', 'masteryWeights', { questions: 'Questões e aplicação', recall: 'Recordação ativa', retention: 'Retenção', oral: 'Explicação oral', self: 'Autoavaliação' }, 'Padrão: 35/25/20/10/10.')}
      ${grp('Pesos da classificação de preparação', 'prepWeights', { mastery: 'Domínio', coverage: 'Cobertura', application: 'Aplicação', retention: 'Retenção', recovery: 'Recuperação' }, 'Padrão: 40/20/20/10/10.')}
      ${grp('Tabela de XP', 'xp', { block: 'Bloco', mission: 'Missão', recall: 'Recordação', review: 'Revisão', recovery: 'Recuperação', proof: 'Comprovação', challenge: 'Desafio', boss: 'Chefão', flashcard: 'Flashcard', flashcardDailyCap: 'Teto diário de flashcards', side: 'Missão secundária' }, 'Mudanças valem para eventos futuros; XP já ganho não muda.')}
      <fieldset class="card" style="margin-bottom:12px"><legend><b>Tempos fixos por assunto (min)</b></legend><table><tr><th>Tamanho</th><th>Aprendizagem</th><th>Exercícios</th><th>Correção</th><th>Revisão</th><th>Comprovação</th></tr>${['short', 'medium', 'long'].map((z) => `<tr><td>${{ short: 'Curto', medium: 'Médio', long: 'Extenso' }[z]}</td>${['learn', 'practice', 'correction', 'review', 'proof'].map((k) => `<td><input type="number" min="5" max="600" name="tm.${z}.${k}" value="${tm[z][k]}" style="max-width:90px"></td>`).join('')}</tr>`).join('')}</table><p class="note">Cada assunto também pode ter um tempo fixo próprio no cadastro do assunto.</p></fieldset>
      <fieldset class="card"><legend><b>Outros</b></legend><div class="form three">
        <label>Intervalos de revisão (dias)<input name="reviewIntervals" value="${S.reviewIntervals.join(', ')}"></label>
        <label>Fração da aprendizagem essencial<input type="number" step="0.05" min="0.2" max="1" name="essentialShare" value="${S.essentialShare}"></label>
        <label>Recordação ativa (min)<input type="number" min="5" max="60" name="recallMinutes" value="${S.recallMinutes}"></label>
        <label>Revisão geral de véspera (min)<input type="number" min="0" max="300" name="eveReviewMinutes" value="${S.eveReviewMinutes}"></label>
        <label>Amostra mínima de evidências<input type="number" min="1" max="50" name="minEvidenceSample" value="${S.minEvidenceSample}"></label>
        <label>Meta de domínio (%)<input type="number" min="50" max="100" name="masteryTarget" value="${S.masteryTarget}"></label>
        <label>Vitória no chefão (%)<input type="number" min="50" max="100" name="bossWinPct" value="${S.bossWinPct}"></label>
        <label>Aumento de exercícios na estagnação (%)<input type="number" min="25" max="50" name="stagnationIncreasePct" value="${S.stagnationIncreasePct}"></label>
        <label>Folga de capacidade (0,5–1)<input type="number" step="0.05" min="0.5" max="1" name="capacitySafety" value="${S.capacitySafety}"></label>
        <label class="inline"><input type="checkbox" name="aimExcellence" ${S.aimExcellence ? 'checked' : ''}> Buscar excelência quando houver tempo</label>
      </div></fieldset>
      <div class="modal-actions"><button type="button" class="btn" data-action="params-reset">Restaurar padrões</button><button class="btn primary">Salvar e recalcular</button></div></form>`;
  }

  function dataTab(s) {
    const demo = !!s.meta.demo;
    return `<div class="grid g2">
      <div class="card"><h3>Backup</h3><p>Salva <b>todos</b> os seus dados num arquivo JSON. Faça com frequência: os dados existem apenas neste navegador.</p>
        <div class="row"><button class="btn primary" data-action="backup" data-files="0">Backup (dados)</button><button class="btn" data-action="backup" data-files="1">Backup completo (dados + arquivos)</button></div>
        <p class="muted">Último backup: ${s.meta.lastBackup ? new Date(s.meta.lastBackup).toLocaleString('pt-BR') : 'nunca'}</p></div>
      <div class="card"><h3>Restaurar / importar</h3><p>O arquivo é validado antes; se for inválido, nada é alterado. Os dados atuais são substituídos (faça um backup antes).</p>
        <form data-form="restore" class="row"><input type="file" name="file" accept=".json,application/json" required><button class="btn">Restaurar</button></form></div>
      <div class="card"><h3>Exportar</h3><div class="row">${[['xlsx', 'Planilha completa (XLSX)'], ['pdf', 'Relatório (PDF)'], ['docx', 'Relatório (DOCX)'], ['csv', 'Tarefas (CSV)']].map(([f, l]) => `<button class="btn small" data-action="export-all" data-fmt="${f}">${l}</button>`).join('')}</div>
        <p class="note">Cronograma, pendências, edital e flashcards (Anki) também podem ser exportados nas respectivas telas.</p></div>
      <div class="card"><h3>Armazenamento</h3><div id="storage-info"><p class="muted">Calculando…</p></div>
        <div class="row">${A.db.mode === 'remote' ? '' : '<button class="btn small" data-action="persist">Pedir armazenamento persistente</button>'}<button class="btn small" data-action="integrity">Verificar integridade</button></div></div>
      <div class="card"><h3>Ambiente de demonstração</h3><p>${demo ? 'Você está na <b>demonstração</b>: dados fictícios, num banco separado.' : 'Abra um ambiente separado com dados fictícios para conhecer a Athena. Seus dados não são tocados.'}</p>
        ${demo ? '<button class="btn primary" data-action="demo-exit">Sair da demonstração</button> <button class="btn" data-action="demo-reset">Recriar dados fictícios</button>' : '<button class="btn" data-action="demo-enter">Abrir demonstração</button>'}</div>
      <div class="card bad"><h3>Apagar tudo</h3><p>Remove todos os dados ${demo ? 'da demonstração' : A.db.mode === 'remote' ? 'e arquivos salvos na sua conta para este artefato' : 'e arquivos deste navegador'}. Não há como desfazer sem backup.</p><button class="btn danger" data-action="wipe">Apagar dados</button></div></div>`;
  }

  function aiTab(s) {
    const ready = A.ai.ready();
    if (A.host.inArtifact) {
      return `<div class="card"><h3>Inteligência artificial (opcional)</h3>
      <p>Status: ${ready ? '<span class="chip ok">ativada</span>' : '<span class="chip warn">desativada — a Athena funciona normalmente sem IA</span>'}</p>
      <p>Aqui dentro do Claude, a IA usa <b>a sua própria conta do Claude</b>: não precisa de chave de API. Na primeira geração, o Claude pede a sua permissão. O uso conta no seu plano.</p>
      <p>Usada apenas para <b>gerar questões autorais</b> no Laboratório de aprendizagem. Cronograma, notas, domínio, auditoria e XP são sempre calculados por código determinístico.</p>
      <form data-form="ai" class="form">
        <label class="inline full"><input type="checkbox" name="consent" ${s.ai.consent ? 'checked' : ''}> Entendo que, ao gerar questões, o assunto escolhido e o trecho de material que eu selecionar serão enviados ao Claude. Nenhum dado de perfil é enviado.</label>
        <label class="inline full"><input type="checkbox" name="enabled" ${s.ai.enabled ? 'checked' : ''}> Ativar IA</label>
        <div class="modal-actions full"><button type="button" class="btn" data-action="ai-test">Testar</button><button class="btn primary">Salvar</button></div></form></div>`;
    }
    return `<div class="card"><h3>Inteligência artificial (opcional)</h3>
      <p>Status: ${ready ? '<span class="chip ok">configurada</span>' : '<span class="chip warn">não configurada — a Athena funciona normalmente sem IA</span>'}</p>
      <p>Usada apenas para <b>gerar questões autorais</b> no Laboratório de aprendizagem. Cronograma, notas, domínio, auditoria e XP são sempre calculados por código determinístico.</p>
      <form data-form="ai" class="form">
        <label class="full">Chave de API da Anthropic<input type="password" name="key" autocomplete="off" placeholder="${A.ai.getKey() ? '•••••• (já informada — deixe em branco para manter)' : 'sk-ant-…'}"></label>
        <label>Modelo<input name="model" value="${esc(s.ai.model || A.ai.DEFAULT_MODEL)}"></label>
        <label class="inline"><input type="checkbox" name="remember" ${A.host.local.get('athena-ai-key') ? 'checked' : ''}> Lembrar a chave neste dispositivo (senão, é apagada ao fechar o navegador)</label>
        <label class="inline full"><input type="checkbox" name="consent" ${s.ai.consent ? 'checked' : ''}> Entendo que, ao gerar questões, o assunto escolhido e o trecho de material que eu selecionar serão enviados à API da Anthropic. Nenhum dado de perfil é enviado.</label>
        <label class="inline full"><input type="checkbox" name="enabled" ${s.ai.enabled ? 'checked' : ''}> Ativar IA</label>
        <p class="note full">A chave nunca entra no backup nem nas exportações. Como não há servidor, ela é usada diretamente pelo navegador — use uma chave sua, com limite de gastos, e não use em computadores compartilhados. Obtenha em console.anthropic.com.</p>
        <div class="modal-actions full"><button type="button" class="btn" data-action="ai-forget">Esquecer chave</button><button type="button" class="btn" data-action="ai-test">Testar conexão</button><button class="btn primary">Salvar</button></div></form></div>`;
  }

  function featuresTab() {
    const cls = (st) => 'status-' + st.split(' ')[0].normalize('NFD').replace(/[̀-ͯ]/g, '');
    return `<p class="note">Cada funcionalidade está classificada honestamente. Nada "DEMONSTRAÇÃO" ou "NÃO IMPLEMENTADA" é apresentado como real.</p>
      <div class="table-wrap"><table class="matrix"><tr><th>Funcionalidade</th><th>Status</th><th>Arquivos</th><th>Dependências</th><th>Testes</th><th>Limitações</th></tr>${A.features.map((f) => `<tr><td>${esc(f[0])}</td><td><span class="chip ${cls(f[1])}">${esc(f[1])}</span></td><td><small>${esc(f[2])}</small></td><td><small>${esc(f[3])}</small></td><td><small>${esc(f[4])}</small></td><td><small>${esc(f[5])}</small></td></tr>`).join('')}</table></div>`;
  }

  A.views.config = {
    render(parts) {
      const s = app.state;
      const tab = parts[0] || '';
      const body = tab === 'memoria' ? memoryTab(s) : tab === 'parametros' ? paramsTab(s) : tab === 'dados' ? dataTab(s) : tab === 'ia' ? aiTab(s) : tab === 'funcionalidades' ? featuresTab() : profileTab(s);
      return `<div class="topbar"><div><h1>Configurações</h1><div class="sub">Seus dados, suas regras.</div></div><div class="row"><button class="btn menu-toggle" data-action="menu">☰</button></div></div>
        <nav class="tabs">${TABS.map(([k, l]) => `<a href="#config${k ? '/' + k : ''}" class="${tab === k ? 'active' : ''}">${l}</a>`).join('')}</nav>${body}`;
    },
    async after(parts) {
      if (parts[0] !== 'dados') return;
      const el = document.getElementById('storage-info');
      if (!el) return;
      const e = await A.db.estimate();
      const keys = await A.db.fileKeys();
      const files = keys.filter((k) => String(k).startsWith('file:')).length;
      if (A.db.mode === 'remote') {
        el.innerHTML = `<p><span class="chip ok">☁️ Salvo na sua conta do Claude</span> Área privada deste artefato: só você lê e altera os seus dados. · Banco: <b>${esc(A.db.namespace)}</b> · ${files} arquivo(s)</p><p class="muted">Seus dados acompanham você em qualquer aparelho em que abrir este artefato com a mesma conta. Uma cópia de reserva fica neste navegador quando ele permite. Mesmo assim, faça backups de vez em quando.</p>`;
        return;
      }
      el.innerHTML = `<p>${A.db.fallback ? '<span class="chip bad">IndexedDB indisponível: usando localStorage (sem arquivos)</span>' : '<span class="chip ok">IndexedDB</span>'} Banco: <b>${esc(A.db.namespace)}</b> · ${files} arquivo(s)</p>${e ? `<p>Uso: ${(e.usage / 1048576).toFixed(1)} MB de ${(e.quota / 1048576).toFixed(0)} MB disponíveis · armazenamento persistente: ${e.persisted ? 'sim' : 'não (o navegador pode limpar em falta de espaço)'}</p>` : '<p class="muted">O navegador não informa a cota.</p>'}`;
    }
  };

  /* ---------- perfil ---------- */
  app.forms.profile = (f) => {
    app.commit((s) => {
      const p = s.profile;
      Object.assign(p, { name: f.name, university: f.university, course: f.course, semester: f.semester, difficulties: f.difficulties, priorKnowledge: f.priorKnowledge, preferredMethods: f.methods || [], languagePref: f.languagePref, theme: f.theme, reduceMotion: !!f.reduceMotion });
      Object.assign(p.motivation, { goals: f.goals, animations: !!f.animations, challenges: !!f.challenges });
    });
    ui.toast('Perfil salvo.');
  };

  /* ---------- memória ---------- */
  app.actions['memory-correct'] = (d) => {
    const o = A.memory.observed(app.state).find((x) => x.key === d.key);
    ui.modal('Corrigir informação', `<form data-form="memory-correct" class="stack"><input type="hidden" name="key" value="${esc(d.key)}"><p><b>${esc(o.label)}</b> — a Athena registrou: ${esc(o.value)}</p><label>Como é na verdade?<input name="value" required value="${esc(o.corrected || '')}"></label><p class="note">A correção é mostrada no lugar do valor observado. Para que a Athena deixe de usar a informação, use "Excluir".</p><div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Salvar</button></div></form>`);
  };
  app.forms['memory-correct'] = (f) => {
    app.commit((s) => (s.memory.overrides[f.key] = { value: f.value, at: new Date().toISOString() }));
    ui.close();
  };
  app.actions['memory-dismiss'] = (d) => app.commit((s) => s.memory.dismissed.includes(d.key) || s.memory.dismissed.push(d.key));
  app.actions['memory-restore'] = () => app.commit((s) => (s.memory.dismissed = []));
  app.actions['memory-add'] = () => ui.modal('Adicionar informação sobre você', `<form data-form="memory-add" class="stack"><label>Assunto<input name="label" required placeholder="ex.: Rendo melhor com exemplos de casos"></label><label>Detalhe<input name="value" required></label><div class="modal-actions"><button type="button" class="btn" data-action="modal-close">Cancelar</button><button class="btn primary">Adicionar</button></div></form>`);
  app.forms['memory-add'] = (f) => {
    app.commit((s) => s.memory.declared.push({ id: U.uid('mem'), key: 'livre', label: f.label, value: f.value, updatedAt: new Date().toISOString() }));
    ui.close();
  };
  app.actions['memory-del-declared'] = (d) => app.commit((s) => (s.memory.declared = s.memory.declared.filter((x) => x.id !== d.id)));

  /* ---------- parâmetros ---------- */
  app.forms.params = (f) => {
    const intervals = String(f.reviewIntervals || '').split(/[,;\s]+/).map(Number).filter((x) => x >= 0 && isFinite(x));
    if (!intervals.length) return ui.toast('Intervalos de revisão inválidos.', 'bad');
    app.commit((s) => {
      const S = s.settings;
      Object.keys(f).forEach((k) => {
        const parts = k.split('.');
        if (parts.length === 2 && S[parts[0]] && typeof S[parts[0]] === 'object') S[parts[0]][parts[1]] = Math.max(0, Number(f[k]) || 0);
        if (parts[0] === 'tm' && parts.length === 3) S.topicMinutes[parts[1]][parts[2]] = Math.max(5, Number(f[k]) || 5);
      });
      S.reviewIntervals = intervals.sort((a, b) => a - b);
      ['essentialShare', 'recallMinutes', 'eveReviewMinutes', 'minEvidenceSample', 'masteryTarget', 'bossWinPct', 'stagnationIncreasePct', 'capacitySafety'].forEach((k) => (S[k] = Number(f[k])));
      S.stagnationIncreasePct = U.clamp(S.stagnationIncreasePct, 25, 50);
      S.capacitySafety = U.clamp(S.capacitySafety, 0.5, 1);
      S.aimExcellence = !!f.aimExcellence;
    }, { replan: true, reason: 'parâmetros alterados' });
  };
  app.actions['params-reset'] = () => ui.confirmBox('Restaurar todos os parâmetros para os valores padrão?', () => app.commit((s) => (s.settings = A.model.fillDefaults({ settings: {} }).settings), { replan: true, reason: 'parâmetros padrão' }), 'Restaurar');

  /* ---------- dados ---------- */
  function blobToB64(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
  }
  app.actions.backup = async (d) => {
    const s = app.state;
    const out = { format: 'athena-backup', version: 1, createdAt: new Date().toISOString(), state: JSON.parse(JSON.stringify(s)) };
    if (d.files === '1') {
      out.files = {};
      const keys = await A.db.fileKeys();
      for (const k of keys) {
        const v = await A.db.getFile(k);
        if (v instanceof Blob) out.files[k] = { type: v.type, b64: await blobToB64(v) };
        else out.files[k] = { json: v };
      }
    }
    ui.download(JSON.stringify(out), `athena-backup-${app.today()}${d.files === '1' ? '-completo' : ''}.json`, ui.MIME.json);
    app.commit((st) => (st.meta.lastBackup = new Date().toISOString()), { noRender: false });
  };
  app.forms.restore = async (f, form) => {
    const file = form.querySelector('input[type=file]').files[0];
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch (e) {
      return ui.toast('Arquivo não é um JSON válido. Nada foi alterado.', 'bad');
    }
    const raw = data && data.format === 'athena-backup' ? data.state : data;
    const v = A.model.validate(raw);
    if (!v.ok) return ui.modal('Backup inválido', `<p>Nada foi alterado. Problemas encontrados:</p><ul>${v.errors.slice(0, 20).map((e) => `<li>${esc(e)}</li>`).join('')}</ul><div class="modal-actions"><button class="btn primary" data-action="modal-close">OK</button></div>`);
    ui.confirmBox(`Substituir os dados atuais pelo backup de ${data.createdAt ? new Date(data.createdAt).toLocaleString('pt-BR') : 'data desconhecida'}? ${data.files ? `Inclui ${Object.keys(data.files).length} arquivo(s).` : 'Este backup não inclui arquivos da biblioteca.'}`, async () => {
      try {
        const s = A.model.migrate(raw);
        const probs = A.model.integrity(s);
        if (probs.length) A.model.repair(s);
        s.meta.demo = A.db.namespace === 'athena-demo';
        if (data.files) {
          for (const [k, x] of Object.entries(data.files)) {
            if (x.json !== undefined) await A.db.putFile(k, x.json);
            else {
              const bin = atob(x.b64);
              const arr = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
              await A.db.putFile(k, new Blob([arr], { type: x.type }));
            }
          }
        }
        app.state = s;
        A.actions.bump(s);
        await A.db.saveState(s, true);
        app.render();
        ui.toast(`Backup restaurado.${probs.length ? ` ${probs.length} referência(s) quebrada(s) foram reparadas.` : ''}`);
      } catch (e) {
        console.error(e);
        ui.toast('Falha ao restaurar: ' + e.message, 'bad');
      }
    }, 'Restaurar');
  };
  app.actions['export-all'] = (d) => {
    const s = app.state;
    const sub = (id) => (s.subjects.find((x) => x.id === id) || {}).name || '';
    const top = (id) => (s.topics.find((x) => x.id === id) || {}).name || '';
    const tasks = [['Data', 'Início', 'Fim', 'Min', 'Disciplina', 'Assunto', 'Etapa', 'Status', 'Tempo real']].concat(s.tasks.slice().sort(U.byKey((t) => t.date, (t) => t.start)).map((t) => [t.date, t.start, t.end, t.durationMin, sub(t.subjectId), t.title, t.stageLabel, A.shared.STATUS_LABEL[t.status] || t.status, t.actualMin || '']));
    if (d.fmt === 'csv') return ui.download(A.exporters.csv(tasks), `athena-tarefas-${app.today()}.csv`, ui.MIME.csv);
    const subjects = [['Disciplina', 'Assuntos', 'Domínio médio', 'Situação da nota']].concat(s.subjects.map((x) => {
      const leaves = s.topics.filter((t) => t.subjectId === x.id && !s.topics.some((c) => c.parentId === t.id));
      const ag = A.mastery.aggregate(s, leaves);
      const g = A.grades.compute(s, x);
      return [x.name, leaves.length, ag.value == null ? 'não avaliado' : Math.round(ag.value) + '%', g.insufficient ? 'dados insuficientes' : g.final != null ? 'final ' + U.num(g.final) : g.type === 'cumulative' ? `acumulado ${U.num(g.obtained)}; falta ${U.num(g.needTarget)} p/ meta` : `média parcial ${g.current == null ? '—' : U.num(g.current)}`];
    }));
    const asm = [['Avaliação', 'Disciplina', 'Data', 'Valor', 'Peso', 'Nota', 'Preparação']].concat(s.assessments.map((a) => {
      const au = A.excellence.audit(s, a.id, new Date());
      return [a.name, sub(a.subjectId), a.date, a.maxScore, a.weight, a.score, au.grade ? (au.status === 'preliminar' ? '~' : '') + au.grade : 'não avaliada'];
    }));
    const topics = [['Assunto', 'Disciplina', 'Estado', 'Domínio', 'Status da estimativa', 'Observações']].concat(s.topics.map((t) => {
      const m = A.mastery.topicMastery(s, t.id);
      return [t.name, sub(t.subjectId), A.mastery.STATE_LABEL[A.mastery.topicState(s, t.id)], m.value == null ? '' : Math.round(m.value), m.status, m.nObs];
    }));
    const errors = [['Data', 'Assunto', 'Causa', 'Resolvido', 'Nota']].concat(s.errors.map((e) => [e.at.slice(0, 10), top(e.topicId), A.questions.CAUSES[e.cause] || e.cause, e.resolved ? 'sim' : 'não', e.note || '']));
    if (d.fmt === 'xlsx') return ui.download(A.exporters.xlsx([{ name: 'Disciplinas', rows: subjects }, { name: 'Avaliações', rows: asm }, { name: 'Assuntos', rows: topics }, { name: 'Tarefas', rows: tasks }, { name: 'Erros', rows: errors }]), `athena-dados-${app.today()}.xlsx`, ui.MIME.xlsx);
    const lv = A.game.level(s);
    const blocks = [{ type: 'h1', text: 'Relatório Athena' }, { type: 'p', text: `Gerado em ${new Date().toLocaleString('pt-BR')}. Nível: ${lv.name} (${lv.xp} XP).` }, { type: 'h2', text: 'Disciplinas' }, { type: 'table', rows: subjects }, { type: 'h2', text: 'Avaliações' }, { type: 'table', rows: asm }, { type: 'h2', text: 'Assuntos' }, { type: 'table', rows: topics }];
    if (d.fmt === 'pdf') ui.download(A.exporters.pdf(blocks, 'Relatório Athena'), `athena-relatorio-${app.today()}.pdf`, ui.MIME.pdf);
    else ui.download(A.exporters.docx(blocks, 'Relatório Athena'), `athena-relatorio-${app.today()}.docx`, ui.MIME.docx);
  };
  app.actions.persist = async () => {
    const ok = await A.db.requestPersist();
    ui.toast(ok ? 'Armazenamento persistente concedido.' : 'O navegador não concedeu armazenamento persistente (comum fora de apps instalados). Mantenha backups.');
    app.render();
  };
  app.actions.integrity = () => {
    const p = A.model.integrity(app.state);
    if (!p.length) return ui.toast('Integridade verificada: nenhuma referência quebrada.');
    ui.confirmBox(`${p.length} referência(s) quebrada(s) encontrada(s) (ex.: ${esc(p.slice(0, 3).map((x) => x.join(' ')).join('; '))}). Reparar removendo apenas as referências inválidas?`, () => {
      app.commit((s) => A.model.repair(s), { replan: true, silent: true });
      ui.toast('Reparado.');
    }, 'Reparar');
  };
  app.actions['demo-enter'] = () => app.reopen('athena-demo');
  app.actions['demo-exit'] = () => app.reopen('athena');
  app.actions['demo-reset'] = () => ui.confirmBox('Recriar os dados fictícios da demonstração?', async () => {
    await A.db.wipe();
    await app.reopen('athena-demo');
  }, 'Recriar');
  app.actions.wipe = () => ui.confirmBox(`Apagar <b>todos</b> os dados ${app.state.meta.demo ? 'da demonstração' : A.db.mode === 'remote' ? 'salvos na sua conta para este artefato' : 'deste navegador'}? Sem backup, não há como recuperar.`, async () => {
    const ns = A.db.namespace;
    await A.db.wipe();
    A.ai.setKey('');
    await app.reopen(ns);
  }, 'Apagar definitivamente');

  /* ---------- IA ---------- */
  app.forms.ai = (f) => {
    if (f.key) A.ai.setKey(f.key, !!f.remember);
    else if (A.ai.getKey()) A.ai.setKey(A.ai.getKey(), !!f.remember);
    if (f.enabled && !f.consent) return ui.toast('Para ativar, confirme que entende o que é enviado.', 'bad');
    app.commit((s) => Object.assign(s.ai, { enabled: !!f.enabled, consent: !!f.consent, model: f.model || A.ai.DEFAULT_MODEL }));
    ui.toast(A.ai.ready() ? 'IA configurada.' : 'Configuração salva (IA inativa).');
  };
  app.actions['ai-forget'] = () => {
    A.ai.setKey('');
    app.commit((s) => (s.ai.enabled = false));
    ui.toast('Chave apagada deste navegador.');
  };
  app.actions['ai-test'] = async () => {
    if (!A.host.inArtifact && !A.ai.getKey()) return ui.toast('Informe e salve a chave primeiro.', 'bad');
    ui.toast('Testando…');
    try {
      const r = await A.ai.test();
      ui.toast('Conexão funcionando (resposta: ' + r + ').');
    } catch (e) {
      ui.toast('Falha: ' + e.message, 'bad');
    }
  };
})();
