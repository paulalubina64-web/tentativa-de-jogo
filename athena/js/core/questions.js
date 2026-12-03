/* Athena · banco de questões, tentativas, caderno de erros, escalada de dificuldade e estagnação.
 * Questões REAIS (com fonte informada) e AUTORAIS (pessoa ou IA) nunca se misturam sem rótulo.
 * A Athena não inventa questões reais nem metadados: elas entram por digitação ou importação.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.questions = (function () {
  'use strict';
  const U = Athena.util;

  const ORIGIN_LABEL = { real: 'Questão real', authored: 'Autoral (sua)', ai: 'Autoral (gerada por IA)' };
  const CAUSES = {
    'falta-conhecimento': 'Falta de conhecimento', esquecimento: 'Esquecimento', 'confusao-conceitual': 'Confusão conceitual',
    interpretacao: 'Interpretação', desatencao: 'Desatenção', aplicacao: 'Erro de aplicação', 'regra-excecao': 'Confusão entre regra e exceção',
    memorizacao: 'Memorização insuficiente', tempo: 'Falta de tempo'
  };
  const DIFF_LABEL = ['', 'Básico', 'Intermediário', 'Avançado', 'Difícil', 'Extremamente difícil'];

  function newQuestion(fields) {
    return Object.assign({
      id: U.uid('q'), origin: 'authored', verification: 'n/a', subjectId: null, topicId: null, type: 'mc', stem: '', options: [],
      answer: null, explanation: '', trap: '', skill: '', tags: [], difficulty: 2, banca: '', year: '', exam: '', institution: '',
      source: '', link: '', annulled: false, outdated: false, createdAt: new Date().toISOString()
    }, fields || {});
  }

  function validateQuestion(q) {
    const errs = [];
    if (!q.stem || !String(q.stem).trim()) errs.push('Enunciado vazio.');
    if (q.type === 'mc') {
      if (!Array.isArray(q.options) || q.options.filter((o) => String(o).trim()).length < 2) errs.push('Múltipla escolha precisa de ao menos 2 alternativas.');
      if (q.answer == null || q.answer === '' || !(Number(q.answer) >= 0 && Number(q.answer) < (q.options || []).length)) errs.push('Gabarito ausente ou fora das alternativas.');
    } else if (q.type === 'tf') {
      if (q.answer !== true && q.answer !== false && q.answer !== 'true' && q.answer !== 'false') errs.push('Gabarito de certo/errado ausente.');
    }
    if (q.origin === 'real') {
      if (!(q.banca || q.institution || q.source)) errs.push('Questão real exige a fonte (banca, instituição ou referência).');
      if (q.verification === 'n/a') q.verification = 'nao-verificada';
    }
    if (!(Number(q.difficulty) >= 1 && Number(q.difficulty) <= 5)) errs.push('Dificuldade deve ser de 1 a 5.');
    return errs;
  }

  function findDuplicate(state, q) {
    const key = U.norm(q.stem);
    return state.questions.find((x) => x.id !== q.id && (
      (q.source && x.source && q.source === x.source && q.year === x.year && U.norm(x.stem) === key) ||
      U.norm(x.stem) === key || (key.length > 40 && U.similarity(x.stem, q.stem) > 0.9)
    )) || null;
  }

  function isCorrect(q, chosen) {
    if (q.type === 'mc') return Number(chosen) === Number(q.answer);
    if (q.type === 'tf') return String(chosen) === String(q.answer);
    return chosen === true; // abertas: autocorreção declarada
  }

  /* Classificação PROVÁVEL da causa do erro (a pessoa confirma ou corrige). */
  function inferCause(state, q, attempt) {
    const prev = state.attempts.filter((a) => a.questionId === q.id && a.id !== attempt.id).sort(U.byKey((a) => a.at));
    const tags = (q.tags || []).join(' ').toLowerCase();
    if (attempt.timedOut) return 'tempo';
    if (prev.some((a) => a.correct)) return 'esquecimento';
    if (/exce/.test(tags) || /exce/.test(String(q.trap).toLowerCase())) return 'regra-excecao';
    if (attempt.confidence === 'sure') return 'confusao-conceitual';
    if (attempt.timeSec != null && attempt.timeSec < 15) return 'desatencao';
    if (/caso|aplica/.test(tags)) return 'aplicacao';
    if (/prazo|percent|numero|data/.test(tags)) return 'memorizacao';
    const learned = state.tasks.some((t) => t.topicId === q.topicId && t.status === 'done' && /^learn/.test(t.stage));
    return learned ? 'confusao-conceitual' : 'falta-conhecimento';
  }

  /* Registra a tentativa (muta o estado). Devolve { attempt, error }. */
  function recordAttempt(state, q, chosen, confidence, extra) {
    const attempt = Object.assign({
      id: U.uid('att'), questionId: q.id, topicId: q.topicId, at: new Date().toISOString(), chosen,
      correct: isCorrect(q, chosen), confidence: confidence || null, timeSec: null, simuladoId: null, origin: q.origin
    }, extra || {});
    state.attempts.push(attempt);
    let error = null;
    if (!attempt.correct) {
      const cause = inferCause(state, q, attempt);
      error = { id: U.uid('err'), questionId: q.id, attemptId: attempt.id, topicId: q.topicId, subjectId: q.subjectId, at: attempt.at, chosen, cause, causeConfirmed: false, resolved: false, note: '' };
      state.errors.push(error);
    } else {
      // acerto seguro posterior resolve erros abertos da mesma questão
      if (attempt.confidence === 'sure' || attempt.confidence == null)
        state.errors.forEach((e) => e.questionId === q.id && !e.resolved && (e.resolved = attempt.at));
    }
    return { attempt, error };
  }

  function lastAttempt(state, qid) {
    let last = null;
    state.attempts.forEach((a) => a.questionId === qid && (!last || a.at > last.at) && (last = a));
    return last;
  }

  /* Nível de dificuldade atual de um assunto (escalada inteligente). */
  function currentLevel(state, topicId) {
    const minN = Math.max(2, Math.min(state.settings.minEvidenceSample || 5, 5));
    const qs = state.questions.filter((q) => q.topicId === topicId && !q.annulled);
    let level = 1;
    for (let L = 1; L <= 5; L++) {
      const atL = qs.filter((q) => Number(q.difficulty) === L).map((q) => lastAttempt(state, q.id)).filter(Boolean);
      const secure = atL.filter((a) => a.correct && a.confidence !== 'guess' && a.confidence !== 'elimination').length;
      if (atL.length >= minN && secure / atL.length >= 0.8) level = Math.min(5, L + 1);
      else {
        if (atL.length >= 3 && secure / atL.length < 0.5) level = Math.max(1, L - 1);
        else level = Math.max(level, L);
        break;
      }
    }
    return level;
  }

  /* Estagnação: sem evolução entre as duas metades das tentativas recentes. */
  function stagnation(state, topicId) {
    const atts = state.attempts.filter((a) => a.topicId === topicId).sort(U.byKey((a) => a.at)).slice(-20);
    if (atts.length < 12) return { stagnant: false, reason: 'Observações insuficientes (mínimo de 12 tentativas).', n: atts.length };
    const half = Math.floor(atts.length / 2);
    const rate = (arr) => arr.filter((a) => a.correct && a.confidence !== 'guess').length / arr.length;
    const a = rate(atts.slice(0, half));
    const b = rate(atts.slice(half));
    const stagnant = b - a < 0.05 && b < 0.75;
    return { stagnant, before: a, after: b, n: atts.length, reason: stagnant ? `Acerto seguro foi de ${Math.round(a * 100)}% para ${Math.round(b * 100)}%, sem evolução relevante.` : 'Há evolução.' };
  }

  function seededShuffle(arr, seed) {
    const out = arr.slice();
    let h = parseInt(U.hash(String(seed)), 36) || 1;
    for (let i = out.length - 1; i > 0; i--) {
      h = (Math.imul(h, 1103515245) + 12345) >>> 0;
      const j = h % (i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /* Seleção para simulado por assunto. Modo 'real' usa SOMENTE questões reais e informa se faltarem. */
  function select(state, f) {
    let pool = state.questions.filter((q) => !q.annulled);
    if (f.subjectId) pool = pool.filter((q) => q.subjectId === f.subjectId);
    if (f.topicIds && f.topicIds.length) pool = pool.filter((q) => f.topicIds.includes(q.topicId));
    if (f.origin === 'real') pool = pool.filter((q) => q.origin === 'real');
    else if (f.origin === 'authored') pool = pool.filter((q) => q.origin !== 'real');
    if (f.difficulty) pool = pool.filter((q) => Number(q.difficulty) === Number(f.difficulty));
    if (f.minDifficulty) pool = pool.filter((q) => Number(q.difficulty) >= Number(f.minDifficulty));
    if (f.maxDifficulty) pool = pool.filter((q) => Number(q.difficulty) <= Number(f.maxDifficulty));
    if (f.tagPattern) pool = pool.filter((q) => (q.tags || []).some((t) => new RegExp(f.tagPattern, 'i').test(t)) || new RegExp(f.tagPattern, 'i').test(q.trap || ''));
    if (f.mode === 'new') pool = pool.filter((q) => !lastAttempt(state, q.id));
    if (f.mode === 'wrong') pool = pool.filter((q) => {
      const l = lastAttempt(state, q.id);
      return l && (!l.correct || l.confidence === 'guess' || l.confidence === 'elimination');
    });
    pool = seededShuffle(pool.sort(U.byKey((q) => q.id)), f.seed || 'athena');
    if (f.progressive) pool.sort(U.byKey((q) => Number(q.difficulty)));
    const n = f.count || pool.length;
    return { questions: pool.slice(0, n), requested: n, available: pool.length, shortfall: Math.max(0, n - pool.length) };
  }

  function stats(state, filter) {
    const atts = state.attempts.filter((a) => !filter || (!filter.topicId || a.topicId === filter.topicId));
    const correct = atts.filter((a) => a.correct).length;
    const secure = atts.filter((a) => a.correct && a.confidence !== 'guess' && a.confidence !== 'elimination').length;
    return { total: atts.length, correct, raw: atts.length ? correct / atts.length : null, secure: atts.length ? secure / atts.length : null, insecure: correct - secure };
  }

  /* Importação CSV/TSV: cabeçalhos aceitos (pt): tipo, origem, enunciado, a, b, c, d, e, gabarito, comentario, dificuldade,
   * banca, ano, prova, instituicao, fonte, link, assunto, tags, pegadinha. */
  function parseDelimited(text) {
    const delim = text.indexOf('\t') >= 0 && text.split('\n')[0].indexOf('\t') >= 0 ? '\t' : text.split('\n')[0].indexOf(';') >= 0 ? ';' : ',';
    const rows = [];
    let row = [];
    let cell = '';
    let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
      } else cell += ch;
    }
    row.push(cell);
    if (row.some((c) => c !== '')) rows.push(row);
    return rows;
  }

  function importRows(state, text, defaults) {
    const rows = parseDelimited(text);
    if (rows.length < 2) return { added: [], rejected: [{ line: 1, errors: ['Arquivo sem linhas de dados.'] }] };
    const head = rows[0].map((h) => U.norm(h));
    const col = (r, ...names) => {
      for (const n of names) {
        const i = head.indexOf(n);
        if (i >= 0 && r[i] != null && r[i] !== '') return r[i].trim();
      }
      return '';
    };
    const added = [];
    const rejected = [];
    rows.slice(1).forEach((r, i) => {
      const letters = ['a', 'b', 'c', 'd', 'e'];
      const options = letters.map((l) => col(r, l, 'alternativa ' + l)).filter((x) => x !== '');
      const gab = col(r, 'gabarito', 'resposta').toLowerCase();
      let type = (col(r, 'tipo') || (options.length ? 'mc' : gab === 'c' || gab === 'e' || gab === 'certo' || gab === 'errado' ? 'tf' : 'open')).toLowerCase();
      if (type.startsWith('multi')) type = 'mc';
      if (type.startsWith('cert')) type = 'tf';
      let answer = null;
      if (type === 'mc') answer = letters.indexOf(gab[0]) >= 0 ? letters.indexOf(gab[0]) : Number(gab);
      else if (type === 'tf') answer = /^(c|certo|v|verdadeiro|true)$/.test(gab);
      else answer = gab;
      const originRaw = U.norm(col(r, 'origem'));
      const origin = originRaw.startsWith('real') ? 'real' : originRaw.includes('ia') ? 'ai' : (defaults && defaults.origin) || 'authored';
      const topicName = col(r, 'assunto');
      const topic = topicName ? state.topics.find((t) => U.norm(t.name) === U.norm(topicName) && (!defaults || !defaults.subjectId || t.subjectId === defaults.subjectId)) : null;
      const q = newQuestion({
        origin, type, stem: col(r, 'enunciado', 'pergunta'), options, answer,
        explanation: col(r, 'comentario', 'explicacao'), trap: col(r, 'pegadinha'), difficulty: Number(col(r, 'dificuldade')) || 2,
        banca: col(r, 'banca'), year: col(r, 'ano'), exam: col(r, 'prova'), institution: col(r, 'instituicao'), source: col(r, 'fonte'),
        link: col(r, 'link'), tags: col(r, 'tags').split(/[,|]/).map((t) => t.trim()).filter(Boolean),
        subjectId: (topic && topic.subjectId) || (defaults && defaults.subjectId) || null, topicId: (topic && topic.id) || (defaults && defaults.topicId) || null,
        verification: origin === 'real' ? (/^(sim|verificada|s)$/i.test(col(r, 'verificada')) ? 'verificada' : 'nao-verificada') : 'n/a'
      });
      const errs = validateQuestion(q);
      const dup = findDuplicate({ questions: state.questions.concat(added) }, q);
      if (dup) errs.push('Duplicada de uma questão já cadastrada.');
      if (errs.length) rejected.push({ line: i + 2, errors: errs });
      else added.push(q);
    });
    return { added, rejected };
  }

  return { ORIGIN_LABEL, CAUSES, DIFF_LABEL, newQuestion, validateQuestion, findDuplicate, isCorrect, inferCause, recordAttempt, lastAttempt, currentLevel, stagnation, select, stats, parseDelimited, importRows, seededShuffle };
})();
