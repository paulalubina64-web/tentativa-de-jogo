/* Athena · Conquistas — nível, XP (com histórico auditável), missões, desafios, conquistas e biblioteca de recompensas. */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;
  const G = () => A.game;

  const TABS = [['', 'Visão geral'], ['missoes', 'Missões e desafios'], ['biblioteca', 'Biblioteca de recompensas'], ['historico', 'Histórico de XP']];

  function overview(s) {
    const lv = G().level(s);
    const today = app.today();
    const got = G().ACHIEVEMENTS.filter((a) => s.achievements[a.id]).length;
    return `<div class="grid g2"><div class="card paper"><h3>${esc(lv.name)}</h3><div class="kpi"><b>${lv.xp} XP</b><span>${lv.next ? `${lv.remaining} XP para ${esc(lv.nextName)}` : 'Nível máximo alcançado'}</span></div>${ui.bar(lv.progress * 100)}
        <ol class="levels">${G().LEVELS.map(([min, name], i) => `<li class="${i <= lv.index ? 'ok' : 'muted'}">${i <= lv.index ? '✓' : '○'} ${esc(name)} <small>(${min} XP)</small></li>`).join('')}</ol></div>
      <div class="card"><h3>Como ganhar XP</h3><table>${[['Bloco de estudo concluído', s.settings.xp.block], ['Missão (aprendizagem) concluída', s.settings.xp.mission], ['Recordação ativa', s.settings.xp.recall], ['Revisão', s.settings.xp.review], ['Recuperação de dificuldade / erro', s.settings.xp.recovery], ['Comprovação de aprendizado', s.settings.xp.proof], ['Desafio', s.settings.xp.challenge], ['Chefão vencido', s.settings.xp.boss], ['Flashcard (1ª revisão do dia; teto diário ' + s.settings.xp.flashcardDailyCap + ')', s.settings.xp.flashcard], ['Missão secundária (opcional)', s.settings.xp.side]].map(([l, v]) => `<tr><td>${esc(l)}</td><td><b>${v}</b></td></tr>`).join('')}</table>
        <p class="note">Cada recompensa nasce de um evento verificável com chave única: repetir a mesma ação não gera XP em dobro. <b>XP nunca é retirado</b> — descansar, errar ou adaptar o dia não pune.</p><p>Hoje: <b>${G().xpOn(s, today)} XP</b> · conquistas: <b>${got}/${G().ACHIEVEMENTS.length}</b></p></div></div>
      <div class="card" style="margin-top:16px"><h3>Conquistas</h3><div class="grid g3">${G().ACHIEVEMENTS.map((a) => `<div class="ach ${s.achievements[a.id] ? '' : 'locked'}"><span class="e">${a.icon}</span><div><b>${esc(a.name)}</b><br><small>${esc(a.desc)}</small>${s.achievements[a.id] ? `<br><small class="muted">desbloqueada em ${new Date(s.achievements[a.id]).toLocaleDateString('pt-BR')}</small>` : ''}</div></div>`).join('')}</div></div>`;
  }

  function missions(s) {
    const main = G().mainMissions(s);
    const side = G().sideMissions(s);
    const simDone = s.xpEvents.filter((e) => e.key.startsWith('challenge:sim:')).length;
    const advDone = s.tasks.filter((t) => t.stage === 'advanced' && t.status === 'done').length;
    const advPlanned = s.tasks.filter((t) => t.stage === 'advanced' && t.status === 'planned').length;
    const bossWins = s.bosses.filter((b) => (b.attempts || []).some((x) => x.win)).length;
    return `<div class="card"><h3>Missões principais</h3><p class="note">Cada missão corresponde a um assunto do cronograma: aprender, praticar e comprovar.</p>${main.length ? main.map((m) => `<details class="item" ${m.urgent ? 'open' : ''}><summary><b>${esc(m.title)}</b> ${m.urgent ? '<span class="chip bad">urgente</span>' : ''} <small class="muted">${m.assessment ? '🎯 ' + esc(m.assessment) + ' · ' : ''}${Math.round(m.progress * 100)}% · ${m.reward} XP</small>${ui.bar(m.progress * 100)}</summary>
        <p>${esc(m.objective)} <small class="muted">Critério: ${esc(m.criterion)}</small></p><ul>${m.steps.map((st) => `<li>${st.status === 'done' ? '✓' : st.status === 'partial' ? '◐' : '○'} ${esc(st.label)} <small class="muted">${U.fmtDate(st.date, 'short')}</small></li>`).join('')}</ul></details>`).join('') : '<p class="muted">Nenhuma missão ativa: gere o cronograma em Planejamento.</p>'}</div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h3>Missões secundárias de hoje <small class="muted">(opcionais)</small></h3>${side.length ? `<ul class="list">${side.map((m) => `<li class="item ${m.done ? 'done' : ''}"><div class="grow"><b>${m.done ? '✓' : '○'} ${esc(m.title)}</b>${ui.bar(m.progress * 100)}</div><span class="chip">${s.settings.xp.side} XP</span></li>`).join('')}</ul>` : '<p class="muted">Nenhuma hoje.</p>'}</div>
        <div class="card"><h3>Desafios</h3><ul class="list">
          <li class="item"><div class="grow"><b>Simulado de excelência</b><div class="t-meta">≥ 10 questões e ≥ 70% de acerto seguro · ${s.settings.xp.challenge} XP por simulado</div></div><span class="chip">${simDone} concluído(s)</span></li>
          <li class="item"><div class="grow"><b>Tarefas de excelência</b><div class="t-meta">aplicação, exceções e pegadinhas · ${s.settings.xp.challenge} XP cada</div></div><span class="chip">${advDone} feita(s) · ${advPlanned} planejada(s)</span></li>
          <li class="item"><div class="grow"><b>Chefões acadêmicos</b><div class="t-meta">6 fases · ${s.settings.xp.boss} XP na primeira vitória</div></div><span class="chip">${bossWins} vencido(s)</span></li></ul>
          ${s.profile.motivation.challenges === false ? '<p class="note">Você desativou destaques de desafios nas preferências; eles continuam disponíveis aqui.</p>' : ''}</div></div>`;
  }

  function library(s) {
    const lvName = (i) => (G().LEVELS[i] || [])[1];
    const achName = (id) => (G().ACHIEVEMENTS.find((a) => a.id === id) || {}).name;
    return `<p class="note">Sua biblioteca pessoal: cada decoração é desbloqueada por nível ou conquista. Não há loja, moedas, ranking nem comparação com ninguém.</p>
      <div class="shelf">${G().REWARDS.map((r) => `<div class="deco ${s.rewards[r.id] ? '' : 'locked'}" title="${esc(r.unlock.level != null ? 'Nível ' + lvName(r.unlock.level) : 'Conquista: ' + achName(r.unlock.achievement))}"><span class="e">${r.icon}</span><small>${esc(r.name)}</small>${s.rewards[r.id] ? '' : `<br><small class="muted">${esc(r.unlock.level != null ? 'nível ' + lvName(r.unlock.level) : achName(r.unlock.achievement))}</small>`}</div>`).join('')}</div>`;
  }

  function history(s) {
    const ev = s.xpEvents.slice().sort(U.byKey((e) => e.at)).reverse();
    return ev.length ? `<p class="muted">${ev.length} evento(s) · total ${G().total(s)} XP. Cada linha tem uma chave única que impede duplicidade.</p><div class="table-wrap"><table><tr><th>Quando</th><th>Motivo</th><th>XP</th><th>Chave</th></tr>${ev.slice(0, 300).map((e) => `<tr><td>${new Date(e.at).toLocaleString('pt-BR')}</td><td>${esc(e.reason || '')}</td><td>+${e.amount}</td><td><small class="muted">${esc(e.key)}</small></td></tr>`).join('')}</table></div>` : '<p class="muted">Nenhum XP ainda. O primeiro vem com a primeira tarefa concluída.</p>';
  }

  A.views.conquistas = {
    render(parts) {
      const s = app.state;
      const tab = parts[0] || '';
      const body = tab === 'missoes' ? missions(s) : tab === 'biblioteca' ? library(s) : tab === 'historico' ? history(s) : overview(s);
      return `<div class="topbar"><div><h1>Conquistas</h1><div class="sub">Progresso real, recompensado com elegância — sem punição.</div></div><div class="row"><button class="btn menu-toggle" data-action="menu">☰</button></div></div>
        <nav class="tabs">${TABS.map(([k, l]) => `<a href="#conquistas${k ? '/' + k : ''}" class="${tab === k ? 'active' : ''}">${l}</a>`).join('')}</nav>${body}`;
    }
  };
})();
