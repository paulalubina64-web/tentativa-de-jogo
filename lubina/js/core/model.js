/* Lúbina Planner · modelo de dados, constantes e integridade. */
L.model = (function () {
  'use strict';
  const SCHEMA = 1;
  let counter = 0;
  const uid = (p) => (p || 'x') + '_' + Date.now().toString(36) + (counter++).toString(36) + Math.random().toString(36).slice(2, 6);

  // Paleta harmoniosa (rosas, vinhos, malva, pêssego) para matérias e categorias.
  const PALETTE = ['#FD83A8', '#E0457B', '#98153F', '#C9809A', '#F4A3B8', '#B07AA1', '#F2A28A', '#C2185B', '#A8939A', '#D9739A'];

  const STATUS = { pendente: 'Pendente', andamento: 'Em andamento', parcial: 'Parcial', concluida: 'Concluída' };
  const PRIORITY = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
  const DIFFICULTY = { facil: 'Fácil', media: 'Média', dificil: 'Difícil' };
  const EVENT_TYPES = {
    compromisso: 'Compromisso', refeicao: 'Refeição', descanso: 'Descanso', indisponivel: 'Indisponível'
  };
  const ASSESS_KINDS = { prova: 'Prova', oat: 'OAT', trabalho: 'Trabalho', entrega: 'Entrega' };
  const PERIODS = { manha: ['Manhã', 420, 720], tarde: ['Tarde', 780, 1080], noite: ['Noite', 1110, 1320] };

  // Categorias = tipos de atividade (editáveis em Configurações).
  const CATEGORIES = [
    { id: 'videoaula', name: 'Videoaula + resumo', color: '#E0457B', icon: 'video', priority: 'alta', dur: null },
    { id: 'questoes', name: 'Questões', color: '#FD83A8', icon: 'pen', priority: 'media', dur: 15 },
    { id: 'correcao', name: 'Correção', color: '#D9739A', icon: 'check', priority: 'media', dur: 15 },
    { id: 'flashcards', name: 'Flashcards', color: '#C9809A', icon: 'cards', priority: 'media', dur: 10 },
    { id: 'leitura', name: 'Leitura de resumo', color: '#B07AA1', icon: 'book', priority: 'media', dur: 10 },
    { id: 'resumo', name: 'Produção de resumo', color: '#F4A3B8', icon: 'pen', priority: 'media', dur: 30 },
    { id: 'simulado', name: 'Simulado', color: '#98153F', icon: 'target', priority: 'alta', dur: 60 },
    { id: 'revisao', name: 'Revisão', color: '#F2A28A', icon: 'star', priority: 'media', dur: 20 },
    { id: 'lei', name: 'Leitura de artigos', color: '#C2185B', icon: 'scale', priority: 'media', dur: 15 },
    { id: 'conferencia', name: 'Conferência de conteúdo', color: '#A8939A', icon: 'search', priority: 'alta', dur: 10 },
    { id: 'entrega', name: 'Entrega', color: '#98153F', icon: 'flag', priority: 'alta', dur: 30 },
    { id: 'tarefa', name: 'Outra tarefa', color: '#D9739A', icon: 'list', priority: 'media', dur: 30 }
  ];

  const HOME_SECTIONS = [
    ['provas', 'Próximas provas'], ['proxima', 'Próxima atividade'], ['progresso', 'Progresso do dia'], ['hoje', 'Agenda de hoje'],
    ['horas', 'Horas líquidas estudadas'], ['amanha', 'Prévia de amanhã'], ['concluidas', 'Atividades concluídas']
  ];

  function defaultSettings() {
    const weekly = {};
    for (let d = 0; d < 7; d++) weekly[d] = { on: false, windows: [{ s: 480, e: 690 }, { s: 810, e: 1080 }, { s: 1125, e: 1320 }], cap: 480 };
    return {
      tz: 'America/Bahia',
      textSize: 'm',
      density: 'confortavel',
      home: { order: HOME_SECTIONS.map((x) => x[0]), hidden: [] },
      breakMin: 10, // intervalo entre blocos
      breakAfter: 40, // intervalo depois de X min contínuos de estudo
      blockMin: 100, // tamanho do bloco por matéria antes de intercalar
      minSplit: 25, // menor parte ao dividir uma aula longa
      dayStart: 480,
      dayEnd: 1320,
      weekly,
      questionMin: 2,
      categories: CATEGORIES.map((c) => Object.assign({}, c)),
      pomodoro: { focus: 40, short: 5, long: 15, every: 2, mode: 'regressivo', presets: [25, 40, 45, 50] }
    };
  }

  function emptyState() {
    return {
      app: 'lubina',
      schema: SCHEMA,
      createdAt: new Date().toISOString(),
      seed: null,
      settings: defaultSettings(),
      availability: {},
      templates: [],
      subjects: [],
      topics: [],
      lessons: [],
      assessments: [],
      activities: [],
      events: [],
      sessions: [],
      timeLog: [],
      pomo: null,
      trash: [],
      history: [],
      schedule: { generatedAt: null, breaks: [], unplaced: [], options: [], stats: null },
      meta: { suppressed: [], legacy: null }
    };
  }

  /* ---------- consultas ---------- */
  const byId = (arr, id) => (id ? arr.find((x) => x.id === id) || null : null);
  const subject = (s, id) => byId(s.subjects, id);
  const topic = (s, id) => byId(s.topics, id);
  const activity = (s, id) => byId(s.activities, id);
  const category = (s, id) => s.settings.categories.find((c) => c.id === id) || s.settings.categories.find((c) => c.id === 'tarefa') || CATEGORIES[11];
  const assessment = (s, id) => byId(s.assessments, id);
  const isAcademic = (a) => !!a; // toda atividade é acadêmica; refeições e compromissos são eventos
  const live = (a) => !a.archived;
  const done = (a) => a.status === 'concluida';
  const remaining = (a) => Math.max(0, (a.dur || 0) - (a.doneMin || 0));
  const scheduledParts = (a) => (a.parts || []).filter((p) => !p.done);
  const firstPart = (a) => (a.parts && a.parts.length ? a.parts.slice().sort((x, y) => L.time.stamp(x.date, x.start) - L.time.stamp(y.date, y.start))[0] : null);
  const lastPart = (a) => (a.parts && a.parts.length ? a.parts.slice().sort((x, y) => L.time.stamp(y.date, y.start) - L.time.stamp(x.date, x.start))[0] : null);
  const isUnscheduled = (a) => !a.rec && !done(a) && remaining(a) > 0 && scheduledParts(a).length === 0;

  // Horário de uma avaliação (bloco no calendário); prova "pela manhã" sem horário confirmado ocupa a manhã inteira.
  function assessTime(a) {
    if (!a.date) return null;
    if (a.start != null && a.end != null) return { date: a.date, start: a.start, end: a.end, tbd: false };
    const p = PERIODS[a.period || 'manha'];
    return { date: a.date, start: p[1], end: p[2], tbd: true, period: p[0] };
  }
  const isBlockingAssessment = (a) => a.kind === 'prova' && !!a.date && !a.archivedAt;

  /* ---------- integridade referencial ---------- */
  function integrity(s) {
    const issues = [];
    const ids = new Set();
    const coll = ['subjects', 'topics', 'lessons', 'assessments', 'activities', 'events'];
    coll.forEach((k) => (s[k] || []).forEach((x) => {
      if (!x || !x.id) issues.push(k + ': item sem identificador');
      else if (ids.has(x.id)) issues.push(k + ': identificador repetido ' + x.id);
      else ids.add(x.id);
    }));
    const sub = new Set(s.subjects.map((x) => x.id));
    const top = new Set(s.topics.map((x) => x.id));
    const act = new Set(s.activities.map((x) => x.id));
    s.topics.forEach((t) => {
      if (!sub.has(t.subjectId)) issues.push('Assunto sem matéria: ' + t.name);
      if (t.parentId && !top.has(t.parentId)) issues.push('Subassunto sem assunto principal: ' + t.name);
    });
    s.lessons.forEach((l) => {
      if (!sub.has(l.subjectId)) issues.push('Aula sem matéria: ' + l.title);
      (l.topicIds || []).forEach((t) => !top.has(t) && issues.push('Aula ligada a assunto inexistente: ' + l.title));
      if (l.activityId && !act.has(l.activityId)) issues.push('Aula sem atividade: ' + l.title);
    });
    s.assessments.forEach((a) => !sub.has(a.subjectId) && issues.push('Avaliação sem matéria: ' + a.name));
    s.activities.forEach((a) => {
      if (a.subjectId && !sub.has(a.subjectId)) issues.push('Atividade ligada a matéria inexistente: ' + a.title);
      (a.topicIds || []).forEach((t) => !top.has(t) && issues.push('Atividade ligada a assunto inexistente: ' + a.title));
    });
    return issues;
  }

  // Remove referências quebradas (depois de restaurar ou excluir definitivamente).
  function repair(s) {
    const sub = new Set(s.subjects.map((x) => x.id));
    const top = new Set(s.topics.map((x) => x.id));
    const act = new Set(s.activities.map((x) => x.id));
    s.activities.forEach((a) => {
      if (a.subjectId && !sub.has(a.subjectId)) a.subjectId = null;
      a.topicIds = (a.topicIds || []).filter((t) => top.has(t));
      if (a.plan) {
        a.plan.deps = (a.plan.deps || []).filter((d) => act.has(d));
        a.plan.afterDay = (a.plan.afterDay || []).filter((d) => act.has(d));
      }
    });
    s.lessons.forEach((l) => {
      l.topicIds = (l.topicIds || []).filter((t) => top.has(t));
      if (l.activityId && !act.has(l.activityId)) l.activityId = null;
    });
    s.topics.forEach((t) => {
      if (t.parentId && !top.has(t.parentId)) t.parentId = null;
    });
  }

  /* ---------- validação de backup ---------- */
  function validate(data) {
    const errors = [];
    if (!data || typeof data !== 'object') return { ok: false, errors: ['O arquivo não contém dados válidos.'] };
    const st = data.state && data.app === 'lubina' ? data.state : data;
    if (st.app !== 'lubina') errors.push('Este arquivo não é um backup do Lúbina Planner.');
    if (typeof st.schema !== 'number' || st.schema > SCHEMA) errors.push('Versão do backup incompatível (' + st.schema + ').');
    ['subjects', 'topics', 'lessons', 'assessments', 'activities', 'events', 'sessions', 'trash', 'history'].forEach((k) => {
      if (!Array.isArray(st[k])) errors.push('Parte ausente ou inválida: ' + k + '.');
    });
    if (!st.settings || typeof st.settings !== 'object') errors.push('Configurações ausentes.');
    if (!errors.length) {
      st.activities.forEach((a, i) => {
        if (!a.id || typeof a.title !== 'string') errors.push('Atividade ' + (i + 1) + ' sem identificador ou título.');
        if (typeof a.dur !== 'number' || a.dur < 0 || a.dur > 1440 * 7) errors.push('Atividade "' + a.title + '" com duração inválida.');
        (a.parts || []).forEach((p) => {
          if (!L.time.isDate(p.date) || !(p.start >= 0 && p.start < 1440) || !(p.dur > 0)) errors.push('Atividade "' + a.title + '" com horário inválido.');
        });
      });
      st.events.forEach((e) => {
        if (!e.id || !L.time.isDate(e.date) || !(e.start >= 0) || !(e.end > e.start) || e.end > 1440) errors.push('Evento inválido: ' + (e.title || e.id) + '.');
      });
      const dup = integrity(st).filter((x) => /repetido|sem identificador/.test(x));
      errors.push(...dup);
    }
    return { ok: errors.length === 0, errors: errors.slice(0, 12), state: st };
  }

  // Ajustes de versão futuros entram aqui (o esquema começa na versão 1).
  function migrate(s) {
    const base = emptyState();
    Object.keys(base).forEach((k) => {
      if (s[k] === undefined) s[k] = base[k];
    });
    const ds = defaultSettings();
    Object.keys(ds).forEach((k) => {
      if (s.settings[k] === undefined) s.settings[k] = ds[k];
    });
    if (!s.settings.home || !Array.isArray(s.settings.home.order)) s.settings.home = ds.home;
    HOME_SECTIONS.forEach(([k]) => !s.settings.home.order.includes(k) && s.settings.home.order.push(k));
    s.meta = Object.assign({ suppressed: [], legacy: null }, s.meta || {});
    return s;
  }

  return {
    SCHEMA, uid, PALETTE, STATUS, PRIORITY, DIFFICULTY, EVENT_TYPES, ASSESS_KINDS, PERIODS, CATEGORIES, HOME_SECTIONS,
    defaultSettings, emptyState, byId, subject, topic, activity, category, assessment, isAcademic, live, done, remaining,
    scheduledParts, firstPart, lastPart, isUnscheduled, assessTime, isBlockingAssessment, integrity, repair, validate, migrate
  };
})();
