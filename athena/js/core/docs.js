/* Athena · análise de documentos (determinística, local).
 * Recebe o TEXTO já extraído (por página) e identifica títulos, definições, exceções, artigos e exercícios,
 * propondo assuntos e intervalos de páginas PARA CONFIRMAÇÃO. O conteúdo é tratado como dado:
 * nenhuma instrução encontrada no arquivo é executada.
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.docs = (function () {
  'use strict';
  const U = Athena.util;

  const HEAD_WORD = /^(cap[íi]tulo|unidade|m[óo]dulo|se[çc][ãa]o|t[íi]tulo|parte|aula|tema|t[óo]pico)\b/i;
  const NUMBERED = /^(\d{1,2}(?:\.\d{1,2}){0,3})[.)]?\s+(\S.{2,90})$/;

  function headingLevel(line) {
    const t = line.trim();
    if (t.length < 3 || t.length > 95) return 0;
    if (/[.;:,]$/.test(t) && !HEAD_WORD.test(t)) return 0;
    if (HEAD_WORD.test(t)) return 1;
    const m = t.match(NUMBERED);
    if (m && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(m[2])) return m[1].split('.').filter(Boolean).length;
    const letters = t.replace(/[^A-Za-zÀ-ÿ]/g, '');
    if (letters.length >= 6 && letters === letters.toUpperCase() && t.split(/\s+/).length >= 2 && t.split(/\s+/).length <= 10) return 1;
    return 0;
  }
  function cleanHeading(line) {
    return line.trim().replace(NUMBERED, '$2').replace(/\s+/g, ' ').replace(/^[-–•]\s*/, '');
  }
  function titleCase(s) {
    if (s !== s.toUpperCase()) return s;
    const small = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o', 'na', 'no', 'para', 'por', 'com']);
    return s.toLowerCase().split(' ').map((w, i) => (i && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  }

  function analyze(pages) {
    const out = { pageCount: pages.length, processed: [], illegible: [], headings: [], definitions: [], exceptions: [], articles: [], exercises: [], examples: [] };
    pages.forEach((p) => {
      const text = String(p.text || '');
      if (text.replace(/\s/g, '').length < 25) {
        out.illegible.push(p.page);
        return;
      }
      out.processed.push(p.page);
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      lines.forEach((l) => {
        const lv = headingLevel(l);
        if (lv) out.headings.push({ text: titleCase(cleanHeading(l)), page: p.page, level: lv });
        if (/\b(é|são|consiste|define-se|entende-se|conceitua-se)\b.{5,}/i.test(l) && /^(o |a |os |as )?[A-ZÁ-Úa-zá-ú ]{3,40}\s(é|são|consiste)/i.test(l)) out.definitions.push({ text: l.slice(0, 200), page: p.page });
        if (/\b(exceto|salvo|ressalvad|excepcionalmente|exceção|não se aplica)\b/i.test(l)) out.exceptions.push({ text: l.slice(0, 200), page: p.page });
        const art = l.match(/\bart(?:igo)?\.?\s*(\d+[º°o]?(?:-[A-Z])?)/i);
        if (art) out.articles.push({ ref: `art. ${art[1]}`, page: p.page });
        if (/^(quest[ãa]o|exerc[íi]cio)\s*\d+|^\d+\)\s/i.test(l)) out.exercises.push({ text: l.slice(0, 120), page: p.page });
        if (/\b(por exemplo|ex\.:|exemplo:)/i.test(l)) out.examples.push({ text: l.slice(0, 200), page: p.page });
      });
    });
    // deduplica artigos
    const seen = new Set();
    out.articles = out.articles.filter((a) => (seen.has(a.ref + a.page) ? false : seen.add(a.ref + a.page)));
    return out;
  }

  /* Propõe assuntos (com intervalo de páginas) a partir dos títulos. */
  function proposeTopics(analysis, existing) {
    const hs = analysis.headings.filter((h, i, arr) => !arr.slice(0, i).some((x) => U.norm(x.text) === U.norm(h.text)));
    const last = analysis.processed.length ? Math.max(...analysis.processed, ...analysis.illegible) : analysis.pageCount;
    return hs.map((h, i) => {
      const next = hs.slice(i + 1).find((x) => x.level <= h.level);
      const end = next ? Math.max(h.page, next.page - (next.page > h.page ? 1 : 0)) : last;
      const dup = (existing || []).map((t) => ({ t, s: U.similarity(t.name, h.text) })).filter((x) => x.s >= 0.6).sort((a, b) => b.s - a.s)[0];
      return { name: h.text, level: h.level, pages: h.page === end ? String(h.page) : `${h.page}-${end}`, duplicateOf: dup ? dup.t.id : null, duplicateName: dup ? dup.t.name : null };
    });
  }

  /* Conteúdo programático/edital colado como texto → estrutura hierárquica. */
  function parseSyllabus(text) {
    const items = [];
    const raw = String(text || '').replace(/\r/g, '').split(/\n|;(?=\s*\S)/).map((l) => l.trim()).filter(Boolean);
    raw.forEach((l) => {
      const m = l.match(/^(\d{1,2}(?:\.\d{1,2}){0,3})[.)]?\s*(.+)$/);
      let level = 1;
      let name = l;
      if (m) {
        level = m[1].split('.').filter(Boolean).length;
        name = m[2];
      } else if (/^[-–•*]\s+/.test(l)) {
        level = 2;
        name = l.replace(/^[-–•*]\s+/, '');
      }
      name = name.replace(/[.;]+$/, '').trim();
      // "Tema: a, b e c" → subtópicos
      const colon = name.match(/^([^:]{3,60}):\s*(.+)$/);
      if (colon && /,| e /.test(colon[2])) {
        items.push({ name: titleCase(colon[1].trim()), level });
        colon[2].split(/,\s*|\s+e\s+/).map((x) => x.trim()).filter((x) => x.length > 2).forEach((x) => items.push({ name: x.charAt(0).toUpperCase() + x.slice(1), level: level + 1 }));
      } else if (name.length > 2) items.push({ name: titleCase(name), level });
    });
    return items;
  }

  /* Sugestões de deduplicação (sem fundir automaticamente conceitos diferentes). */
  function duplicateSuggestions(topics) {
    const out = [];
    for (let i = 0; i < topics.length; i++)
      for (let j = i + 1; j < topics.length; j++) {
        const a = topics[i];
        const b = topics[j];
        if (a.subjectId !== b.subjectId || a.parentId === b.id || b.parentId === a.id) continue;
        const s = U.similarity(a.name, b.name);
        if (s >= 0.75 || U.norm(a.name) === U.norm(b.name)) out.push({ a: a.id, b: b.id, aName: a.name, bName: b.name, similarity: s });
      }
    return out;
  }

  return { analyze, proposeTopics, parseSyllabus, duplicateSuggestions, headingLevel };
})();
