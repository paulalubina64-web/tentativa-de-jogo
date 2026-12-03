/* Athena · Mastery Engine — domínio estimado a partir de EVIDÊNCIAS.
 * Indicadores independentes: cumprimento, cobertura, domínio, retenção, prontidão.
 * Ausência de evidência ≠ desconhecimento comprovado. Autoavaliação sozinha nunca consolida.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.mastery = (function () {
  'use strict';
  const U = Athena.util;
  const M = () => Athena.model;

  const SELF_MAP = [0, 0.1, 0.25, 0.45, 0.6, 0.8];
  const SELF_LABELS = ['Nunca estudei', 'Já ouvi falar', 'Conheço superficialmente', 'Entendo parcialmente', 'Entendo, mas tenho dificuldades', 'Domino'];
  const SELF_ONLY_CAP = 0.6;
  // Quanto um acerto vale como evidência de domínio, conforme a segurança declarada.
  const CONFIDENCE_CREDIT = { sure: 1, doubt: 0.6, elimination: 0.5, guess: 0, null: 0.9 };
  const CONFIDENCE_LABEL = { sure: 'Tinha certeza', doubt: 'Estava em dúvida', elimination: 'Respondi por eliminação', guess: 'Chutei' };
  const RETENTION_RATING = { again: 0, hard: 0.6, good: 1, easy: 1 };

  const cache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function index(state) {
    const rev = state.meta && state.meta.rev;
    if (cache) {
      const c = cache.get(state);
      if (c && c.rev === rev && rev != null) return c.idx;
    }
    const qById = {};
    state.questions.forEach((q) => (qById[q.id] = q));
    const idx = {};
    const slot = (id) => (idx[id] = idx[id] || { attempts: [], evidence: [], cards: [], tasks: [] });
    state.attempts.forEach((a) => {
      const q = qById[a.questionId];
      const tid = (q && q.topicId) || a.topicId;
      if (tid) slot(tid).attempts.push({ a, q });
    });
    state.evidence.forEach((e) => e.topicId && slot(e.topicId).evidence.push(e));
    state.flashcards.forEach((f) => f.topicId && slot(f.topicId).cards.push(f));
    state.tasks.forEach((t) => t.topicId && slot(t.topicId).tasks.push(t));
    if (cache) cache.set(state, { rev, idx });
    return idx;
  }

  function recencyWeight(at, now) {
    if (!at) return 1;
    const days = (now - new Date(at).getTime()) / 86400000;
    return days <= 30 ? 1 : days <= 90 ? 0.6 : 0.4;
  }

  function topicMastery(state, topicId, nowArg) {
    const now = nowArg ? new Date(nowArg).getTime() : Date.now();
    const topic = M().get(state, 'topics', topicId);
    const I = index(state)[topicId] || { attempts: [], evidence: [], cards: [], tasks: [] };
    const W = state.settings.masteryWeights;
    const kinds = {};
    const add = (k, score, w) => {
      kinds[k] = kinds[k] || { sw: 0, w: 0, n: 0 };
      kinds[k].sw += score * w;
      kinds[k].w += w;
      kinds[k].n += 1;
    };

    // Questões e aplicação: cada questão conta pelas duas últimas tentativas (independência).
    const byQ = U.groupBy(I.attempts, (x) => x.a.questionId);
    let raw = { correct: 0, total: 0 };
    Object.values(byQ).forEach((list) => {
      list.sort(U.byKey((x) => x.a.at));
      list.slice(-2).forEach((x, i, arr) => {
        const diff = Number((x.q && x.q.difficulty) || 3);
        const w = (0.6 + 0.2 * (diff - 1)) * recencyWeight(x.a.at, now) * (arr.length === 2 && i === 0 ? 0.5 : 1);
        const credit = x.a.correct ? CONFIDENCE_CREDIT[x.a.confidence == null ? 'null' : x.a.confidence] : 0;
        add('questions', credit, w);
      });
      list.forEach((x) => {
        raw.total++;
        if (x.a.correct) raw.correct++;
      });
    });
    I.evidence.forEach((e) => {
      if (e.kind === 'declared') return; // declaração registrada, não conta como prova
      const w = (Number(e.weight) || 1) * recencyWeight(e.at, now);
      add(e.kind, U.clamp(Number(e.score) || 0, 0, 1), w);
    });
    // Retenção por flashcards: só revisões feitas após ≥ 1 dia.
    I.cards.forEach((c) => (c.log || []).forEach((l) => {
      if (l.gapDays >= 1) add('retention', RETENTION_RATING[l.rating] || 0, 0.5 * recencyWeight(l.at, now));
    }));

    const selfVal = topic && topic.selfAssessment != null ? SELF_MAP[topic.selfAssessment] : null;
    if (selfVal != null) add('self', selfVal, 1);

    const realKinds = Object.keys(kinds).filter((k) => k !== 'self');
    const nObs = U.sum(realKinds, (k) => kinds[k].n);
    let num = 0;
    let den = 0;
    const parts = {};
    Object.keys(kinds).forEach((k) => {
      const s = kinds[k].sw / kinds[k].w;
      parts[k] = { score: s, n: kinds[k].n };
      num += (W[k] || 0) * s;
      den += W[k] || 0;
    });
    let value = den ? num / den : null;
    let status;
    if (!realKinds.length) {
      if (value == null) status = 'nao-avaliado';
      else {
        status = 'preliminar';
        value = Math.min(value, SELF_ONLY_CAP);
      }
    } else status = nObs < (state.settings.minEvidenceSample || 5) ? 'preliminar' : 'estimado';

    let confidence = 'nenhuma';
    if (nObs > 0) confidence = nObs < 5 || realKinds.length < 2 ? 'baixa' : nObs < 15 || realKinds.length < 3 ? 'media' : 'alta';
    const missing = ['questions', 'recall', 'retention', 'oral', 'self'].filter((k) => !kinds[k]);
    return {
      topicId, value: value == null ? null : value * 100, status, confidence, parts, missing, nObs,
      raw: { correct: raw.correct, total: raw.total, rate: raw.total ? raw.correct / raw.total : null }
    };
  }

  function band(state, v) {
    if (v == null) return 'Não avaliado';
    const bands = state.settings.levelBands;
    let label = bands[0][1];
    bands.forEach(([min, l]) => v >= min && (label = l));
    return label;
  }

  /* Sinais de aprendizagem insuficiente (comportamentos registrados, nunca "pensamentos"). */
  function signals(state, topicId) {
    const I = index(state)[topicId] || { attempts: [], evidence: [], cards: [] };
    const out = [];
    const atts = I.attempts.slice().sort(U.byKey((x) => x.a.at));
    const guessHits = atts.filter((x) => x.a.correct && (x.a.confidence === 'guess' || x.a.confidence === 'elimination')).length;
    if (guessHits) out.push({ type: 'acerto-inseguro', label: `${guessHits} acerto(s) por chute ou eliminação`, weight: guessHits });
    const recent = atts.slice(-10);
    const wrong = recent.filter((x) => !x.a.correct).length;
    if (wrong >= 2) out.push({ type: 'erros-recorrentes', label: `${wrong} erro(s) nas últimas ${recent.length} tentativas`, weight: wrong });
    const correctDiffs = atts.filter((x) => x.a.correct).map((x) => Number((x.q && x.q.difficulty) || 3));
    if (correctDiffs.length >= 3 && Math.max(...correctDiffs) <= 2) out.push({ type: 'so-basico', label: 'Acertos apenas em questões básicas; aplicação avançada ainda não comprovada', weight: 1 });
    const sureWrong = atts.filter((x) => !x.a.correct && x.a.confidence === 'sure').length;
    if (sureWrong >= 2) out.push({ type: 'confianca-desempenho', label: `${sureWrong} erro(s) com "tinha certeza": confiança acima do desempenho`, weight: sureWrong });
    const ev = (k) => I.evidence.filter((e) => e.kind === k);
    const weakOral = ev('oral').concat(ev('recall')).filter((e) => Number(e.score) < 0.6).length;
    if (weakOral) out.push({ type: 'dificuldade-explicar', label: `${weakOral} recordação/explicação abaixo de 60%`, weight: weakOral });
    const forget = I.cards.reduce((n, c) => n + (c.log || []).filter((l) => l.gapDays >= 1 && l.rating === 'again').length, 0) + ev('retention').filter((e) => Number(e.score) < 0.6).length;
    if (forget) out.push({ type: 'esquecimento', label: `${forget} sinal(is) de esquecimento em revisões`, weight: forget });
    const cmpWrong = atts.filter((x) => !x.a.correct && x.q && (x.q.tags || []).some((t) => /compar|diferen/i.test(t))).length;
    if (cmpWrong) out.push({ type: 'comparacao', label: `${cmpWrong} erro(s) em comparação de conceitos`, weight: cmpWrong });
    const topic = M().get(state, 'topics', topicId);
    const m = topicMastery(state, topicId);
    if (topic && topic.selfAssessment >= 4 && m.parts.questions && m.parts.questions.score < 0.6 && m.parts.questions.n >= 3)
      out.push({ type: 'confianca-desempenho', label: 'Autoavaliação alta, mas desempenho em questões abaixo de 60%', weight: 1 });
    if (topic && topic.struggles) out.push({ type: 'nao-entendi', label: `"Ainda não entendi" registrado ${topic.struggles} vez(es)`, weight: topic.struggles });
    return out;
  }

  function dependents(state, topicId) {
    return state.topics.filter((t) => (t.prereqIds || []).includes(topicId));
  }
  function isFundamental(state, topic) {
    return !!topic.fundamental || dependents(state, topic.id).length > 0;
  }

  /* Critérios da meta de 95% — todos precisam ser verdadeiros. */
  function excellenceCriteria(state, topicId, now) {
    const m = topicMastery(state, topicId, now);
    const I = index(state)[topicId] || { attempts: [], evidence: [], tasks: [] };
    const target = state.settings.masteryTarget || 95;
    const kinds = Object.keys(m.parts).filter((k) => k !== 'self');
    const hard = I.attempts.filter((x) => x.a.correct && x.a.confidence !== 'guess' && Number((x.q && x.q.difficulty) || 0) >= 3).length;
    const sig = signals(state, topicId).filter((s) => ['erros-recorrentes', 'esquecimento', 'dificuldade-explicar'].includes(s.type));
    const learnedAt = (I.tasks || []).filter((t) => t.status === 'done' && /learn/.test(t.stage)).map((t) => t.completedAt).sort()[0];
    const daysSince = learnedAt ? ((now ? new Date(now) : new Date()) - new Date(learnedAt)) / 86400000 : 0;
    const crit = [
      { key: 'valor', label: `Domínio estimado ≥ ${target}%`, ok: m.value != null && m.value >= target },
      { key: 'diversidade', label: 'Evidências diversificadas (≥ 3 tipos além da autoavaliação)', ok: kinds.length >= 3 },
      { key: 'amostra', label: `Amostra mínima de ${state.settings.minEvidenceSample} observações`, ok: m.nObs >= state.settings.minEvidenceSample },
      { key: 'aplicacao', label: 'Aplicação: ≥ 2 acertos seguros em questões de dificuldade ≥ 3', ok: hard >= 2 },
      { key: 'recordacao', label: 'Recordação ativa registrada', ok: !!m.parts.recall && m.parts.recall.score >= 0.8 },
      { key: 'lacunas', label: 'Sem vulnerabilidades relevantes abertas', ok: sig.length === 0 },
      { key: 'retencao', label: 'Alguma evidência de retenção (quando houve tempo)', ok: !!m.parts.retention || daysSince < 2 }
    ];
    return { met: crit.every((c) => c.ok), criteria: crit, mastery: m };
  }

  /* Estado do nó no mapa de conhecimentos. */
  function topicState(state, topicId, now) {
    const t = M().get(state, 'topics', topicId);
    const I = index(state)[topicId] || { tasks: [] };
    const m = topicMastery(state, topicId, now);
    const tasks = I.tasks || [];
    const learnDone = tasks.some((x) => x.status === 'done' && /^learn/.test(x.stage));
    const started = tasks.some((x) => ['done', 'partial'].includes(x.status));
    const n = U.nowParts(now || new Date());
    const reviewDue = t && t.review && t.review.nextDue && t.review.nextDue < n.date;
    if (reviewDue && learnDone) return 'necessita-revisao';
    if (m.status === 'estimado' && m.value >= 90 && m.parts.retention) return 'consolidado';
    if (m.status === 'estimado' && m.value >= 75) return 'em-consolidacao';
    if (learnDone && (m.value == null || m.value >= 60)) return 'aprendido';
    if (m.value != null && m.value >= 40 && m.status !== 'preliminar') return 'parcial';
    if (started || (m.value != null && m.status === 'estimado')) return 'em-aprendizagem';
    if (t && t.selfAssessment >= 3) return 'parcial';
    return 'nao-iniciado';
  }
  const STATE_LABEL = {
    'nao-iniciado': 'Não iniciado', 'em-aprendizagem': 'Em aprendizagem', parcial: 'Parcialmente compreendido', aprendido: 'Aprendido',
    'em-consolidacao': 'Em consolidação', consolidado: 'Consolidado', 'necessita-revisao': 'Necessita revisão'
  };
  const STATE_ICON = { 'nao-iniciado': '○', 'em-aprendizagem': '◔', parcial: '◑', aprendido: '◕', 'em-consolidacao': '●', consolidado: '★', 'necessita-revisao': '↻' };

  /* Agregado para um conjunto de assuntos (avaliação, disciplina). Mostra média E pior caso. */
  function aggregate(state, topics, now) {
    const list = topics.map((t) => ({ t, m: topicMastery(state, t.id, now) }));
    const evaluated = list.filter((x) => x.m.value != null && x.m.status !== 'nao-avaliado');
    const weight = (t) => ({ short: 1, medium: 2, long: 3 }[t.size] || 2) * (t.relevance ? Number(t.relevance) / 3 : 1);
    const W = U.sum(list, (x) => weight(x.t));
    // Assuntos sem evidência contam como 0 na média de PRONTIDÃO (ainda não comprovados),
    // mas são reportados separadamente como "não avaliados" (não como fracasso).
    const value = W ? U.sum(list, (x) => weight(x.t) * (x.m.value || 0)) / W : null;
    const min = evaluated.length ? Math.min(...evaluated.map((x) => x.m.value)) : null;
    return { value, min, evaluated: evaluated.length, total: list.length, unevaluated: list.length - evaluated.length, list };
  }

  return {
    SELF_MAP, SELF_LABELS, SELF_ONLY_CAP, CONFIDENCE_CREDIT, CONFIDENCE_LABEL, RETENTION_RATING, index, topicMastery, band, signals,
    dependents, isFundamental, excellenceCriteria, topicState, STATE_LABEL, STATE_ICON, aggregate
  };
})();
