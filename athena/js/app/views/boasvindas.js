/* Athena · Boas-vindas — entrevista inicial em etapas, com salvamento parcial e etapas puláveis. */
(function () {
  'use strict';
  const A = Athena;
  const U = A.util;
  const esc = U.esc;
  const app = A.app;
  const ui = A.ui;
  const W = U.WEEKDAYS_SHORT;

  const STEPS = ['Boas-vindas', 'Perfil acadêmico', 'Rotina', 'Compromissos fixos', 'Disciplinas', 'Como você aprende', 'Pronto'];

  function stepBody(s, i) {
    const p = s.profile;
    const nav = (canSkip) => `<div class="modal-actions">${i > 0 ? '<button type="button" class="btn ghost" data-action="ob-go" data-step="' + (i - 1) + '">← Voltar</button>' : ''}<span class="spacer"></span>${canSkip ? `<button type="button" class="btn" data-action="ob-skip" data-step="${i}">Pular esta etapa</button>` : ''}<button type="button" class="btn ghost" data-action="ob-later">Continuar depois</button><button class="btn primary">Salvar e continuar →</button></div>`;
    if (i === 0) {
      return `<div class="card paper"><h2>Olá! Eu sou a Athena 🦉</h2>
        <p>Sou o seu sistema acadêmico pessoal: organizo a faculdade, calculo o que você precisa tirar, monto <b>um</b> cronograma realista com o tempo que você realmente tem, e acompanho o que você <b>comprovadamente</b> aprendeu — não só o que leu.</p>
        <p>Esta conversa inicial leva poucos minutos. Você pode <b>pular</b> qualquer etapa e <b>continuar depois</b>: tudo o que você preencher fica salvo na hora.</p>
        <ul><li>${A.db.mode === 'remote' ? 'Seus dados ficam salvos na sua conta do Claude, numa área privada só sua: abrem em qualquer aparelho. Faça backups de vez em quando em Configurações.' : 'Seus dados ficam só neste navegador. Faça backups em Configurações.'}</li><li>A plataforma começa vazia: nada é inventado.</li><li>Quer só conhecer? Abra a <b>demonstração</b> com dados fictícios, num banco separado.</li></ul>
        <div class="modal-actions"><button class="btn" data-action="demo-enter">Ver demonstração</button><button class="btn ghost" data-action="ob-done">Pular a entrevista</button><button class="btn primary" data-action="ob-go" data-step="1">Começar →</button></div></div>`;
    }
    if (i === 1) {
      return `<form data-form="ob" class="card" data-step="1"><h2>Sua vida acadêmica</h2><div class="form">
        <label>Como quer ser chamada?<input name="name" value="${esc(p.name)}"></label><label>Universidade<input name="university" value="${esc(p.university)}"></label>
        <label>Curso<input name="course" value="${esc(p.course)}"></label><label>Semestre atual<input name="semester" value="${esc(p.semester)}" placeholder="ex.: 5º período"></label>
        <label class="full">Seus objetivos acadêmicos<textarea name="goals" rows="2" placeholder="ex.: média acima de 9 em todas as disciplinas">${esc(p.motivation.goals || '')}</textarea></label></div>${nav(true)}</form>`;
    }
    if (i === 2) {
      return `<form data-form="ob" class="card" data-step="2"><h2>Sua rotina real</h2><p class="note">O cronograma nunca passa do seu limite diário nem invade sono, refeições e compromissos.</p><div class="form three">
        <label>Acordo às<input type="time" name="wake" value="${esc(p.wake)}"></label><label>Durmo às<input type="time" name="sleep" value="${esc(p.sleep)}"></label>
        <label>Limite máximo de estudo por dia (min)<input type="number" min="0" max="900" name="dailyLimitMin" value="${p.dailyLimitMin}"></label>
        <label>Meta diária de estudo líquido (min)<input type="number" min="0" max="900" name="dailyGoalMin" value="${p.dailyGoalMin}"></label>
        <label>Bloco de foco (min)<input type="number" min="10" max="120" name="focusMin" value="${p.focusMin}"></label><label>Pausa (min)<input type="number" min="0" max="30" name="breakMin" value="${p.breakMin}"></label></div>${nav(true)}</form>`;
    }
    if (i === 3) {
      const list = s.commitments.filter((c) => c.recurrence);
      return `<form data-form="ob" class="card" data-step="3"><h2>Compromissos que se repetem</h2><p>Estágio, trabalho, academia, deslocamentos, refeições… Aulas você cadastra junto com as disciplinas.</p>
        ${list.length ? `<ul>${list.map((c) => `<li>${esc(c.title)} — ${c.recurrence.weekdays.map((w) => W[w]).join(', ')} ${esc(c.start)}–${esc(c.end)}</li>`).join('')}</ul>` : ''}
        <div class="form three"><label>Título<input name="title" placeholder="ex.: Estágio"></label><label>Início<input type="time" name="start"></label><label>Fim<input type="time" name="end"></label>
        <label>Tipo<select name="kind">${ui.options(A.shared.KINDS, 'fixed')}</select></label><div class="full checks">${W.map((w, k) => `<label class="inline"><input type="checkbox" name="wd[]" value="${k}"> ${w}</label>`).join('')}</div></div>
        <p class="note">Preencha e clique em "Salvar e continuar" — ou em "Adicionar outro" para incluir mais.</p><div class="row"><button class="btn" name="again" value="1">＋ Adicionar outro</button></div>${nav(true)}</form>`;
    }
    if (i === 4) {
      return `<form data-form="ob" class="card" data-step="4"><h2>Suas disciplinas</h2>${s.subjects.length ? `<p>Já cadastradas: ${s.subjects.map((x) => esc(x.name)).join(', ')}</p>` : ''}
        <div class="form"><label class="full">Nome da disciplina<input name="subject" placeholder="ex.: Direito Civil — Reais"></label>
        <label class="full">Aulas (uma por linha: "seg 08:00-10:00")<textarea name="classes" rows="2"></textarea></label>
        <label class="full">Conteúdo programático (opcional — vira a lista de assuntos)<textarea name="program" rows="4" placeholder="1. Posse&#10;1.1 Conceito&#10;2. Propriedade"></textarea></label></div>
        <p class="note">Detalhes como forma de avaliação, professor e notas podem ser completados depois em Faculdade.</p><div class="row"><button class="btn" name="again" value="1">＋ Adicionar outra</button></div>${nav(true)}</form>`;
    }
    if (i === 5) {
      const M = A.learning.METHODS;
      return `<form data-form="ob" class="card" data-step="5"><h2>Como você aprende</h2><div class="form">
        <div class="full"><b>Métodos que costumam funcionar para você</b><div class="checks">${Object.keys(M).map((k) => `<label class="inline"><input type="checkbox" name="methods[]" value="${k}" ${(p.preferredMethods || []).includes(k) ? 'checked' : ''}> ${esc(M[k].label)}</label>`).join('')}</div></div>
        <label class="full">Horários em que rende mais (ex.: 08:00-11:00)<input name="productive" value="${esc((p.productiveHours || []).map((r) => r.start + '-' + r.end).join(', '))}"></label>
        <label class="full">Dificuldades que você reconhece<textarea name="difficulties" rows="2">${esc(p.difficulties)}</textarea></label></div>
        <p class="note">Isso é ponto de partida. Com o uso, a Athena compara o declarado com o observado — e mostra tudo em "O que a Athena sabe sobre mim".</p>${nav(true)}</form>`;
    }
    return `<div class="card paper"><h2>Tudo pronto 🌿</h2><p>Próximo passo: cadastre uma <b>avaliação</b> com os assuntos que caem e clique em <b>GERAR MINHA PREPARAÇÃO COMPLETA</b>. A Athena calcula a viabilidade e monta o cronograma.</p>
      <div class="modal-actions"><button class="btn" data-action="ob-finish" data-to="faculdade">Ir para Faculdade</button><button class="btn primary" data-action="ob-finish" data-to="assessment">Cadastrar avaliação</button></div></div>`;
  }

  A.views.boasvindas = {
    render() {
      const s = app.state;
      const i = U.clamp(s.profile.onboarding.step || 0, 0, STEPS.length - 1);
      const sk = s.profile.onboarding.skipped || [];
      return `<div class="topbar"><div><h1>Boas-vindas</h1><div class="sub">Entrevista inicial · etapa ${i + 1} de ${STEPS.length}</div></div></div>
        <div class="wizard-steps">${STEPS.map((l, k) => `<span class="${k === i ? 'on' : k < i ? (sk.includes(k) ? '' : 'ok') : ''}">${k < i && !sk.includes(k) ? '✓ ' : ''}${esc(l)}</span>`).join('')}</div>${stepBody(s, i)}`;
    }
  };

  const setStep = (i) => app.commit((s) => (s.profile.onboarding.step = i));
  app.actions['ob-go'] = (d) => setStep(Number(d.step));
  app.actions['ob-skip'] = (d) => app.commit((s) => {
    const o = s.profile.onboarding;
    if (!o.skipped.includes(Number(d.step))) o.skipped.push(Number(d.step));
    o.step = Number(d.step) + 1;
  });
  app.actions['ob-later'] = () => {
    ui.toast('Tudo o que você preencheu foi salvo. A entrevista continua de onde parou em Configurações → Boas-vindas.');
    app.go('hoje');
  };
  app.actions['ob-done'] = () => {
    app.commit((s) => (s.profile.onboarding.done = true), { noRender: true });
    app.go('hoje');
  };
  app.actions['ob-finish'] = (d) => {
    app.commit((s) => {
      s.profile.onboarding.done = true;
      s.profile.onboarding.step = 0;
    }, { noRender: true });
    if (d.to === 'assessment') {
      app.go('faculdade/avaliacoes');
      setTimeout(() => app.actions['assessment-form']({}), 50);
    } else app.go('faculdade');
  };

  app.forms.ob = (f, form, submitter) => {
    const step = Number(form.dataset.step);
    const again = submitter && submitter.name === 'again';
    let err = null;
    app.commit((s) => {
      const p = s.profile;
      if (step === 1) {
        Object.assign(p, { name: f.name, university: f.university, course: f.course, semester: f.semester });
        p.motivation.goals = f.goals;
      } else if (step === 2) {
        Object.assign(p, { wake: f.wake, sleep: f.sleep, dailyLimitMin: Number(f.dailyLimitMin) || 0, dailyGoalMin: Math.min(Number(f.dailyGoalMin) || 0, Number(f.dailyLimitMin) || 0), focusMin: Number(f.focusMin) || 40, breakMin: Number(f.breakMin) || 0 });
      } else if (step === 3 && f.title) {
        if (!f.start || !f.end || U.toMin(f.end) <= U.toMin(f.start) || !(f.wd || []).length) err = 'Informe dias da semana, início e fim (fim depois do início).';
        else s.commitments.push({ id: U.uid('com'), title: f.title, kind: f.kind, start: f.start, end: f.end, travelBefore: 0, travelAfter: 0, recurrence: { weekdays: f.wd.map(Number), from: null, until: null } });
      } else if (step === 4 && f.subject) {
        const id = U.uid('sub');
        s.subjects.push({ id, name: f.subject, color: A.shared.COLORS[s.subjects.length % A.shared.COLORS.length], icon: '📘', difficulty: 3, classes: A.shared.parseClasses(f.classes), program: f.program, grading: { type: 'cumulative', scale: 100, passMark: 70, target: 90, recovery: { enabled: false, type: 'average', passMark: 50 }, rounding: null } });
        if (f.program) A.shared.createTopicsFromText(s, id, f.program);
      } else if (step === 5) {
        const ranges = String(f.productive || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean).map((x) => x.match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/)).filter(Boolean).map((m) => ({ start: U.fromMin(U.toMin(m[1])), end: U.fromMin(U.toMin(m[2])) }));
        Object.assign(p, { preferredMethods: f.methods || [], productiveHours: ranges, difficulties: f.difficulties });
      }
      if (!err && !again) {
        p.onboarding.skipped = p.onboarding.skipped.filter((k) => k !== step);
        p.onboarding.step = step + 1;
      }
    });
    if (err) ui.toast(err, 'bad');
    else if (again) ui.toast('Adicionado. Inclua o próximo ou continue.');
  };
})();
