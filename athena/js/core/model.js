/* Athena · modelo de dados: estado vazio, parâmetros, migrações, validação,
 * integridade referencial e regras de exclusão.
 * O estado inteiro é um documento JSON (persistido no IndexedDB pelo app);
 * arquivos binários (PDFs, imagens) ficam num depósito separado, referenciados por fileKey.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.model = (function () {
  'use strict';
  const U = Athena.util;

  const SCHEMA_VERSION = 1;

  // Parâmetros iniciais. São HIPÓTESES de implementação, configuráveis — não verdades científicas universais.
  const DEFAULT_SETTINGS = {
    priorityWeights: { urgency: 25, gap: 20, relevance: 15, gradeNeed: 15, difficulty: 10, dependency: 10, review: 5 },
    masteryWeights: { questions: 35, recall: 25, retention: 20, oral: 10, self: 10 },
    prepWeights: { mastery: 40, coverage: 20, application: 20, retention: 10, recovery: 10 },
    xp: { block: 10, mission: 20, recall: 15, review: 15, recovery: 20, proof: 30, challenge: 40, boss: 100, flashcard: 1, flashcardDailyCap: 40, side: 10 },
    reviewIntervals: [0, 1, 3, 7, 15, 30],
    topicMinutes: {
      short: { learn: 40, practice: 20, correction: 10, review: 15, proof: 15 },
      medium: { learn: 80, practice: 30, correction: 10, review: 15, proof: 20 },
      long: { learn: 120, practice: 40, correction: 15, review: 20, proof: 25 }
    },
    essentialShare: 0.5, // duração da aprendizagem essencial = 50% da completa (mín. 20 min)
    recallMinutes: 10,
    eveReviewMinutes: 80,
    minEvidenceSample: 5,
    masteryTarget: 95,
    bossWinPct: 80,
    stagnationIncreasePct: 35,
    aimExcellence: true,
    capacitySafety: 0.9, // folga para fragmentação das janelas na checagem de viabilidade
    levelBands: [
      [0, 'Conhecimento inicial'], [20, 'Familiarização'], [40, 'Compreensão parcial'],
      [60, 'Conhecimento em desenvolvimento'], [75, 'Conhecimento avançado'], [90, 'Próximo da meta'], [95, 'Meta de excelência estimada']
    ]
  };

  const DEFAULT_PROFILE = {
    name: '',
    university: '',
    course: '',
    semester: '',
    wake: '07:00',
    sleep: '23:00',
    focusMin: 40,
    breakMin: 5,
    longBreakMin: 15,
    longBreakEvery: 4,
    dailyLimitMin: 240, // limite rígido
    dailyGoalMin: 180, // meta de horas líquidas (o plano só passa disso quando necessário)
    limitByWeekday: {}, // { 0: 120 } → domingo
    studyWindows: {}, // { 1: [{start:'08:00', end:'12:00'}] } (vazio = de acordar a dormir, menos compromissos)
    productiveHours: [], // declaradas
    lowEnergyHours: [],
    preferredMethods: [],
    materialPrefs: [],
    languagePref: 'simples',
    difficulties: '',
    priorKnowledge: '',
    motivation: { goals: '', rewards: true, challenges: true, animations: true },
    theme: 'light',
    reduceMotion: false,
    onboarding: { step: 0, done: false, skipped: [] }
  };

  function emptyState() {
    const now = new Date().toISOString();
    return {
      schemaVersion: SCHEMA_VERSION,
      meta: { createdAt: now, updatedAt: now, demo: false },
      profile: U.clone(DEFAULT_PROFILE),
      settings: U.clone(DEFAULT_SETTINGS),
      semesters: [],
      subjects: [],
      teachers: [],
      assessments: [],
      topics: [],
      materials: [],
      commitments: [],
      dayOverrides: {},
      tasks: [],
      extraUnits: [], // demandas persistentes: resíduos, recuperações, comprovações, intervenções
      dismissedKeys: [],
      deferrals: {}, // chave → data mínima
      schedule: { generatedAt: null, feasibility: null, pending: [], log: [], emergency: null, versions: [] },
      sessions: [],
      activeSession: null,
      evidence: [],
      questions: [],
      attempts: [],
      simulados: [],
      errors: [],
      flashcards: [],
      audits: [],
      xpEvents: [],
      achievements: {},
      rewards: {},
      bosses: [],
      memory: { declared: [], overrides: {}, dismissed: [] },
      ai: { enabled: false, model: 'claude-sonnet-5-5', consent: false }
    };
  }

  // Migrações: cada função leva o estado da versão N para N+1.
  const MIGRATIONS = {
    // 1: (s) => { ...; s.schemaVersion = 2; return s; }
  };

  function migrate(raw) {
    if (!raw || typeof raw !== 'object') return emptyState();
    let s = raw;
    let v = s.schemaVersion || 0;
    if (v === 0) {
      s.schemaVersion = 1;
      v = 1;
    }
    while (v < SCHEMA_VERSION) {
      if (!MIGRATIONS[v]) throw new Error(`Migração ausente para a versão ${v}`);
      s = MIGRATIONS[v](s);
      v = s.schemaVersion;
    }
    return fillDefaults(s);
  }

  // Completa campos ausentes (dados antigos, importações parciais) sem sobrescrever.
  function fillDefaults(s) {
    const base = emptyState();
    Object.keys(base).forEach((k) => {
      if (s[k] === undefined) s[k] = base[k];
    });
    s.profile = Object.assign(U.clone(DEFAULT_PROFILE), s.profile || {});
    s.profile.motivation = Object.assign(U.clone(DEFAULT_PROFILE.motivation), s.profile.motivation || {});
    s.profile.onboarding = Object.assign(U.clone(DEFAULT_PROFILE.onboarding), s.profile.onboarding || {});
    const st = U.clone(DEFAULT_SETTINGS);
    s.settings = Object.assign(st, s.settings || {});
    ['priorityWeights', 'masteryWeights', 'prepWeights', 'xp', 'topicMinutes'].forEach((k) => {
      s.settings[k] = Object.assign(U.clone(DEFAULT_SETTINGS[k]), (s.settings && s.settings[k]) || {});
    });
    s.schedule = Object.assign(base.schedule, s.schedule || {});
    s.memory = Object.assign(base.memory, s.memory || {});
    return s;
  }

  /* ---------- validação (importação/backup) ---------- */
  const ARRAYS = ['semesters', 'subjects', 'teachers', 'assessments', 'topics', 'materials', 'commitments', 'tasks',
    'extraUnits', 'sessions', 'evidence', 'questions', 'attempts', 'simulados', 'errors', 'flashcards', 'audits', 'xpEvents', 'bosses'];

  function validate(s) {
    const errors = [];
    if (!s || typeof s !== 'object') return { ok: false, errors: ['O arquivo não contém um objeto de dados.'] };
    if (typeof s.schemaVersion !== 'number') errors.push('schemaVersion ausente.');
    if (s.schemaVersion > SCHEMA_VERSION) errors.push(`Backup de uma versão mais nova (${s.schemaVersion}) do que esta Athena (${SCHEMA_VERSION}).`);
    ARRAYS.forEach((k) => {
      if (s[k] !== undefined && !Array.isArray(s[k])) {
        errors.push(`O campo "${k}" deveria ser uma lista.`);
        return;
      }
      (s[k] || []).forEach((x, i) => {
        if (!x || typeof x !== 'object') errors.push(`${k}[${i}] inválido.`);
        else if (k !== 'xpEvents' && !x.id && k !== 'extraUnits') errors.push(`${k}[${i}] sem identificador.`);
      });
    });
    return { ok: errors.length === 0, errors };
  }

  /* ---------- integridade referencial ---------- */
  function integrity(s) {
    const problems = [];
    const ids = (arr) => new Set((arr || []).map((x) => x.id));
    const subj = ids(s.subjects);
    const sem = ids(s.semesters);
    const top = ids(s.topics);
    const asm = ids(s.assessments);
    const q = ids(s.questions);
    const mat = ids(s.materials);
    s.subjects.forEach((x) => x.semesterId && !sem.has(x.semesterId) && problems.push(['subjects', x.id, 'semesterId']));
    s.assessments.forEach((x) => !subj.has(x.subjectId) && problems.push(['assessments', x.id, 'subjectId']));
    s.topics.forEach((x) => {
      if (!subj.has(x.subjectId)) problems.push(['topics', x.id, 'subjectId']);
      if (x.parentId && !top.has(x.parentId)) problems.push(['topics', x.id, 'parentId']);
    });
    s.assessments.forEach((a) => (a.topicIds || []).forEach((t) => !top.has(t) && problems.push(['assessments', a.id, 'topicIds:' + t])));
    s.attempts.forEach((x) => !q.has(x.questionId) && problems.push(['attempts', x.id, 'questionId']));
    s.flashcards.forEach((x) => x.topicId && !top.has(x.topicId) && problems.push(['flashcards', x.id, 'topicId']));
    s.topics.forEach((t) => (t.materialRefs || []).forEach((r) => !mat.has(r.materialId) && problems.push(['topics', t.id, 'material:' + r.materialId])));
    s.tasks.forEach((x) => x.assessmentId && !asm.has(x.assessmentId) && x.status === 'planned' && problems.push(['tasks', x.id, 'assessmentId']));
    return problems;
  }

  // Corrige referências quebradas de forma conservadora (remove a referência, não o histórico).
  function repair(s) {
    const top = new Set(s.topics.map((t) => t.id));
    const mat = new Set(s.materials.map((m) => m.id));
    const subj = new Set(s.subjects.map((x) => x.id));
    s.assessments.forEach((a) => (a.topicIds = (a.topicIds || []).filter((t) => top.has(t))));
    s.topics.forEach((t) => {
      if (t.parentId && !top.has(t.parentId)) t.parentId = null;
      t.prereqIds = (t.prereqIds || []).filter((p) => top.has(p) && p !== t.id);
      t.materialRefs = (t.materialRefs || []).filter((r) => mat.has(r.materialId));
    });
    s.topics = s.topics.filter((t) => subj.has(t.subjectId));
    s.assessments = s.assessments.filter((a) => subj.has(a.subjectId));
    s.flashcards.forEach((f) => f.topicId && !top.has(f.topicId) && (f.topicId = null));
    s.questions.forEach((q) => q.topicId && !top.has(q.topicId) && (q.topicId = null));
    return s;
  }

  /* ---------- exclusões com preservação do histórico ----------
   * Regra: registros de aprendizagem (tentativas, sessões, eventos de XP, tarefas concluídas) nunca são apagados
   * por exclusões em cascata; tarefas FUTURAS planejadas ligadas ao item são removidas e o plano é recalculado.
   */
  function deleteEntity(s, kind, id) {
    const futurePlanned = (t) => t.status === 'planned';
    if (kind === 'topic') {
      const ids = new Set([id]);
      // inclui subassuntos
      let grew = true;
      while (grew) {
        grew = false;
        s.topics.forEach((t) => {
          if (t.parentId && ids.has(t.parentId) && !ids.has(t.id)) {
            ids.add(t.id);
            grew = true;
          }
        });
      }
      s.topics = s.topics.filter((t) => !ids.has(t.id));
      s.assessments.forEach((a) => (a.topicIds = (a.topicIds || []).filter((t) => !ids.has(t))));
      s.topics.forEach((t) => (t.prereqIds = (t.prereqIds || []).filter((p) => !ids.has(p))));
      s.tasks = s.tasks.filter((t) => !(ids.has(t.topicId) && futurePlanned(t)));
      s.extraUnits = s.extraUnits.filter((u) => !ids.has(u.topicId));
      s.flashcards.forEach((f) => ids.has(f.topicId) && (f.topicId = null));
      s.questions.forEach((q) => ids.has(q.topicId) && (q.topicId = null));
    } else if (kind === 'assessment') {
      s.assessments = s.assessments.filter((a) => a.id !== id);
      s.tasks = s.tasks.filter((t) => !(t.assessmentId === id && futurePlanned(t)));
      s.bosses = s.bosses.filter((b) => b.assessmentId !== id);
    } else if (kind === 'subject') {
      const topicIds = s.topics.filter((t) => t.subjectId === id).map((t) => t.id);
      topicIds.forEach((t) => deleteEntity(s, 'topic', t));
      s.assessments.filter((a) => a.subjectId === id).forEach((a) => deleteEntity(s, 'assessment', a.id));
      s.subjects = s.subjects.filter((x) => x.id !== id);
      s.tasks = s.tasks.filter((t) => !(t.subjectId === id && futurePlanned(t)));
      s.materials.forEach((m) => m.subjectId === id && (m.subjectId = null));
      s.questions.forEach((q) => q.subjectId === id && (q.subjectId = null));
    } else if (kind === 'material') {
      s.materials = s.materials.filter((m) => m.id !== id);
      s.topics.forEach((t) => (t.materialRefs = (t.materialRefs || []).filter((r) => r.materialId !== id)));
    } else if (kind === 'semester') {
      s.semesters = s.semesters.filter((x) => x.id !== id);
      s.subjects.forEach((x) => x.semesterId === id && (x.semesterId = null));
    } else if (kind === 'teacher') {
      s.teachers = s.teachers.filter((x) => x.id !== id);
      s.subjects.forEach((x) => x.teacherId === id && (x.teacherId = null));
    } else if (kind === 'commitment') {
      s.commitments = s.commitments.filter((x) => x.id !== id);
    } else if (kind === 'question') {
      // tentativas antigas permanecem (histórico); a questão sai do banco.
      s.questions = s.questions.filter((x) => x.id !== id);
      s.attempts = s.attempts.filter((x) => x.questionId !== id);
      s.errors = s.errors.filter((x) => x.questionId !== id);
    } else if (kind === 'flashcard') {
      s.flashcards = s.flashcards.filter((x) => x.id !== id);
    }
    return s;
  }

  /* ---------- consultas comuns ---------- */
  function get(s, kind, id) {
    return (s[kind] || []).find((x) => x.id === id) || null;
  }
  function childrenOf(s, topicId) {
    return s.topics.filter((t) => t.parentId === topicId).sort(U.byKey((t) => t.order || 0, (t) => t.name));
  }
  // Folhas = unidades planejáveis (assunto sem subassuntos, ou o subassunto).
  function leafTopics(s, topicIds) {
    const out = [];
    const seen = new Set();
    const visit = (id) => {
      if (seen.has(id)) return;
      seen.add(id);
      const kids = childrenOf(s, id);
      if (!kids.length) {
        const t = get(s, 'topics', id);
        if (t) out.push(t);
      } else kids.forEach((k) => visit(k.id));
    };
    (topicIds || []).forEach(visit);
    return out;
  }
  function topicAssessments(s, topicId) {
    const t = get(s, 'topics', topicId);
    const ids = new Set([topicId]);
    if (t && t.parentId) ids.add(t.parentId);
    return s.assessments.filter((a) => (a.topicIds || []).some((x) => ids.has(x)));
  }
  function topicPath(s, topic) {
    if (!topic) return '';
    const parent = topic.parentId ? get(s, 'topics', topic.parentId) : null;
    return parent ? `${parent.name} › ${topic.name}` : topic.name;
  }
  function assessmentStart(a) {
    return { date: a.date, min: U.toMin(a.time || '08:00') };
  }
  function isUpcoming(a, now) {
    if (a.status === 'done' || a.score != null) return false;
    const n = U.nowParts(now);
    return U.dt(a.date, U.toMin(a.time || '08:00')) > U.dt(n.date, n.min);
  }

  function newTopic(subjectId, name, extra) {
    return Object.assign({
      id: U.uid('top'), subjectId, parentId: null, name, order: 0, size: 'medium', fixedMinutes: null,
      relevance: null, difficulty: 3, prereqIds: [], selfAssessment: null, materialRefs: [], nature: 'conceitual',
      notes: '', reference: '', waitingMaterial: false, struggles: 0, methodHistory: [], rejectedMethods: [],
      review: null, level: 1, createdAt: new Date().toISOString()
    }, extra || {});
  }

  return {
    SCHEMA_VERSION, DEFAULT_SETTINGS, DEFAULT_PROFILE, emptyState, migrate, fillDefaults, validate, integrity, repair,
    deleteEntity, get, childrenOf, leafTopics, topicAssessments, topicPath, assessmentStart, isUpcoming, newTopic
  };
})();
