/* Lúbina Planner · algoritmo de planejamento e replanejamento.
 *
 * Princípios:
 *  - Restrições rígidas nunca são violadas: provas, compromissos, refeições, indisponibilidades, atividades fixadas,
 *    concluídas ou em andamento ficam onde estão; nada é colocado fora das janelas de estudo, acima do limite
 *    líquido do dia, depois do prazo (prova) ou antes de suas dependências.
 *  - Conteúdo primeiro: aulas e conferências (camada 1) têm prioridade. Prática e revisões (camadas 2–4) só entram
 *    quando a camada 1 de todas as matérias continua cabendo antes das provas — exceto na véspera de cada prova,
 *    quando a preparação daquela prova (simulado, correção, revisões) passa a ter prioridade.
 *  - Intercala matérias em blocos (não alterna a cada atividade), escolhendo pela "pressão" (trabalho restante ÷
 *    capacidade real até a prova).
 *  - O que não couber NÃO some: vai para "Pendências para organizar", com o motivo e o déficit calculado.
 */
L.planner = (function () {
  'use strict';
  const T = L.time;
  const M = L.model;
  const C = L.cal;

  const ROLE = {
    video: { tier: 1, rank: 3, split: true, label: 'Videoaula' },
    cover: { tier: 1, rank: 3, label: 'Conferência de cobertura' },
    cpc: { tier: 1, rank: 3, label: 'Leitura de artigos' },
    complementar: { tier: 1, rank: 3, split: true, label: 'Estudo complementar' },
    learnq: { tier: 2, rank: 2, label: 'Questões de aprendizagem' },
    simcor: { tier: 2, rank: 1.5, label: 'Correção do simulado', prep: true },
    sim: { tier: 2, rank: 4, label: 'Simulado', prep: true },
    consol: { tier: 3, rank: 1, label: 'Questões de consolidação' },
    'pre-flash': { tier: 3, rank: 5, label: 'Flashcards pré-prova', prep: true, eveOnly: true },
    'pre-read': { tier: 3, rank: 5.1, label: 'Leitura pré-prova', prep: true, eveOnly: true },
    read: { tier: 4, rank: 1.2, label: 'Leitura do resumo' },
    flash: { tier: 4, rank: 1.3, label: 'Flashcards' },
    extra: { tier: 4, rank: 1.4, label: 'Revisão extra' },
    manual: { tier: 3, rank: 3.5, label: 'Atividade' }
  };
  // Véspera: conteúdo pendente primeiro; depois simulado → correção → revisão pré-prova → demais práticas.
  const EVE_RANK = { video: 1, cover: 1, cpc: 1, complementar: 1, simcor: 1.5, sim: 2, 'pre-flash': 3, 'pre-read': 3.1, learnq: 4, consol: 5, read: 6, flash: 6.1, extra: 6.2, manual: 7 };
  const roleOf = (a) => (a.plan && ROLE[a.plan.role] ? a.plan.role : 'manual');
  function tierOf(a) {
    const r = roleOf(a);
    if (r === 'manual') return a.priority === 'alta' ? 2 : a.priority === 'baixa' ? 4 : 3;
    return ROLE[r].tier;
  }

  function isMovable(a) {
    if (a.archived || a.rec || M.done(a) || M.remaining(a) <= 0 || a.pinned || a.status === 'andamento') return false;
    return a.origin === 'auto' || !!(a.plan && a.plan.auto);
  }
  function examOf(s, a) {
    const id = a.plan && a.plan.examId;
    const as = id ? M.assessment(s, id) : null;
    return as && !as.archivedAt ? as : null;
  }
  function deadlineOf(s, a) {
    let dl = null;
    const ex = examOf(s, a);
    const t = ex && M.assessTime(ex);
    if (t) dl = T.stamp(t.date, t.start);
    if (a.due && a.due.date) {
      const st = T.stamp(a.due.date, a.due.min != null ? a.due.min : 1440);
      dl = dl == null ? st : Math.min(dl, st);
    }
    return dl;
  }
  const doneDate = (s, a) => (a.doneAt ? T.at(Date.parse(a.doneAt), s.settings.tz).date : '0000-00-00');

  // Subtrai intervalos ocupados das janelas.
  function subtract(windows, busy) {
    let free = windows.map((w) => ({ s: w.s, e: w.e })).filter((w) => w.e > w.s);
    busy.forEach((b) => {
      const next = [];
      free.forEach((f) => {
        if (b.e <= f.s || b.s >= f.e) next.push(f);
        else {
          if (b.s > f.s) next.push({ s: f.s, e: b.s });
          if (b.e < f.e) next.push({ s: b.e, e: f.e });
        }
      });
      free = next;
    });
    return free.sort((a, b) => a.s - b.s);
  }

  /* ======================================================================== */
  function plan(s, opts) {
    opts = opts || {};
    const set = s.settings;
    const now = opts.now || T.now(set.tz);
    const breakMin = opts.breakMin != null ? opts.breakMin : set.breakMin;
    const breakAfter = set.breakAfter || 40;
    const minSplit = set.minSplit || 25;
    const blockMin = set.blockMin || 100;
    const startMin = Math.ceil((now.min + 1) / 5) * 5;
    const nowSt = T.stamp(now.date, now.min);

    const movable = s.activities.filter(isMovable);
    const movSet = new Set(movable.map((a) => a.id));
    const byId = {};
    s.activities.forEach((a) => (byId[a.id] = a));

    /* ---------- 1. o que fica onde está (modo estável) ---------- */
    const keep = new Set();
    if (opts.mode === 'stable') {
      movable.forEach((a) => {
        const sp = M.scheduledParts(a);
        if (!sp.length) return;
        const sum = sp.reduce((x, p) => x + p.dur, 0);
        if (sum !== M.remaining(a)) return;
        if (sp.some((p) => T.stamp(p.date, p.start) < nowSt)) return; // atrasada: será remarcada
        const dl = deadlineOf(s, a);
        if (dl != null && sp.some((p) => T.stamp(p.date, p.start + p.dur) > dl)) return;
        const ok = sp.every((p) => {
          const av = C.availability(s, p.date, opts.overrides);
          if (!av.windows.some((w) => w.s <= p.start && w.e >= p.start + p.dur)) return false;
          const clash = C.busy(s, p.date).filter((b) => b.s < p.start + p.dur && b.e > p.start && b.item.id !== a.id && !(b.item.kind === 'act' && movSet.has(b.item.id) && !b.item.partDone));
          return clash.length === 0;
        });
        if (ok) keep.add(a.id);
      });
      // limite líquido do dia reduzido: solta as últimas do dia até caber
      const days = new Set();
      movable.forEach((a) => keep.has(a.id) && M.scheduledParts(a).forEach((p) => days.add(p.date)));
      days.forEach((d) => {
        const av = C.availability(s, d, opts.overrides);
        const items = C.activitiesOn(s, d).filter((x) => !(movSet.has(x.id) && !keep.has(x.id) && !x.partDone));
        let total = items.reduce((x, i) => x + i.dur, 0);
        const kept = items.filter((x) => keep.has(x.id)).sort((x, y) => y.start - x.start);
        for (const k of kept) {
          if (total <= av.cap) break;
          keep.delete(k.id);
          total -= k.dur;
        }
      });
      // dependentes de algo que será remarcado também são remarcados (preserva a ordem)
      let changed = true;
      while (changed) {
        changed = false;
        movable.forEach((a) => {
          if (!keep.has(a.id)) return;
          const p = a.plan || {};
          const first = M.firstPart(a);
          const st = first ? T.stamp(first.date, first.start) : 0;
          const bad = (p.deps || []).some((d) => {
            const x = byId[d];
            if (!x || M.done(x) || !movSet.has(d)) return false;
            if (!keep.has(d)) return true;
            const lp = M.lastPart(x);
            return T.stamp(lp.date, lp.start + lp.dur) > st;
          }) || (p.afterDay || []).some((d) => {
            const x = byId[d];
            if (!x || M.done(x) || !movSet.has(d)) return false;
            return !keep.has(d) || M.lastPart(x).date >= first.date;
          });
          if (bad) {
            keep.delete(a.id);
            changed = true;
          }
        });
      }
    }

    /* ---------- 2. itens a posicionar ---------- */
    const items = movable.filter((a) => !keep.has(a.id)).map((a) => {
      const role = roleOf(a);
      const ex = examOf(s, a);
      const p = a.plan || {};
      let notBefore = p.notBefore || null;
      if (ROLE[role].eveOnly && ex && ex.date) notBefore = T.addDays(ex.date, -1);
      return {
        a, id: a.id, sid: a.subjectId || '_', role, tier: tierOf(a), rank: ROLE[role].rank, eveRank: EVE_RANK[role],
        prep: !!ROLE[role].prep, split: !!ROLE[role].split, left: M.remaining(a), dl: deadlineOf(s, a), examDate: ex ? ex.date : null,
        notBefore, deps: p.deps || [], afterDay: p.afterDay || [], seq: p.seq != null ? p.seq : 999, parts: []
      };
    });
    const itemById = {};
    items.forEach((it) => (itemById[it.id] = it));

    // Fim conhecido de cada atividade (para dependências).
    const endSt = {};
    const lastDate = {};
    s.activities.forEach((a) => {
      if (itemById[a.id]) return;
      if (M.done(a)) {
        endSt[a.id] = -Infinity;
        lastDate[a.id] = doneDate(s, a);
        return;
      }
      const lp = M.lastPart(a);
      if (lp) {
        endSt[a.id] = T.stamp(lp.date, lp.start + lp.dur);
        lastDate[a.id] = lp.date;
      }
    });

    /* ---------- 3. dias, janelas livres e capacidade ---------- */
    let horizon = now.date;
    let open = false;
    items.forEach((it) => {
      if (it.dl != null) {
        const d = T.fromStamp(it.dl).date;
        if (d > horizon) horizon = d;
      } else open = true;
    });
    if (open) horizon = T.addDays(now.date, 30) > horizon ? T.addDays(now.date, 30) : horizon;
    if (T.diffDays(now.date, horizon) > 120) horizon = T.addDays(now.date, 120);

    const skipReplaced = (x) => itemById[x.id] && !x.partDone;
    const days = T.range(now.date, horizon).map((date) => {
      const av = C.availability(s, date, opts.overrides);
      const busy = C.busy(s, date, { skip: skipReplaced });
      let free = subtract(av.windows || [], busy);
      if (date === now.date) free = free.map((f) => ({ s: Math.max(f.s, startMin), e: f.e })).filter((f) => f.e - f.s >= 5);
      const study = busy.filter((b) => b.study);
      const studied = study.reduce((x, b) => x + (b.e - b.s), 0);
      return { date, av, free, capLeft: Math.max(0, (av.cap || 0) - studied), study };
    });
    const dayIdx = {};
    days.forEach((d, i) => (dayIdx[d.date] = i));

    // Capacidade líquida estimada de (dia i, minuto t) até um carimbo.
    function capTo(i, t, dl) {
      let total = 0;
      for (let k = i; k < days.length; k++) {
        const d = days[k];
        const dayStart = T.stamp(d.date, 0);
        if (dl != null && dayStart >= dl) break;
        const lim = dl != null ? Math.min(1440, dl - dayStart) : 1440;
        let free = 0;
        d.free.forEach((f) => {
          const a = Math.max(f.s, k === i ? t : 0);
          const b = Math.min(f.e, lim);
          if (b > a) free += b - a;
        });
        total += Math.min(free * 0.88, d.capLeft);
      }
      return total;
    }

    // Prazos (provas) em ordem, com a carga mínima que precisa caber antes de cada um.
    const dls = [...new Set(items.filter((it) => it.dl != null).map((it) => it.dl))].sort((a, b) => a - b);
    const needBefore = (dl, extraTier) => items.reduce((x, it) => x + (it.left > 0 && it.dl != null && it.dl <= dl && (it.tier === 1 || it.prep || (extraTier && it.tier <= extraTier)) ? it.left : 0), 0);
    function coreOK(i, t, extra) {
      for (const dl of dls) {
        if (dl <= T.stamp(days[i].date, t)) continue;
        if (needBefore(dl) + extra > capTo(i, t, dl) + 0.5) return false;
      }
      return true;
    }
    function pressure(i, t, sid) {
      const mine = items.filter((it) => it.sid === sid && it.left > 0);
      const dl = mine.reduce((x, it) => (it.dl != null && (x == null || it.dl < x) ? it.dl : x), null);
      if (dl == null) return 0.01;
      const need = needBefore(dl, 2);
      return need / Math.max(1, capTo(i, t, dl));
    }
    const isEve = (it, date) => it.examDate && date >= T.addDays(it.examDate, -1) && date <= it.examDate;

    function ready(it, date, st) {
      if (it.left <= 0) return false;
      if (it.notBefore && date < it.notBefore) return false;
      for (const d of it.deps) {
        const dep = itemById[d];
        if (dep) {
          if (dep.left > 0) return false;
          if (dep.endSt > st) return false;
          continue;
        }
        if (endSt[d] === undefined) {
          if (byId[d] && !M.done(byId[d])) return false; // dependência sem horário
          continue;
        }
        if (endSt[d] > st) return false;
      }
      for (const d of it.afterDay) {
        const dep = itemById[d];
        const ld = dep ? (dep.left > 0 ? null : dep.lastDate) : lastDate[d];
        if (dep && ld == null) return false;
        if (!dep && ld === undefined) {
          if (byId[d] && !M.done(byId[d])) return false;
          continue;
        }
        if (ld >= date) return false;
      }
      return true;
    }

    const capacityTotal = capTo(0, days.length && days[0].date === now.date ? startMin : 0, null);

    /* ---------- 4. preenchimento cronológico ---------- */
    days.forEach((day, i) => {
      let lastSub = null;
      let blockUsed = 0;
      day.free.forEach((iv) => {
        let t = iv.s;
        // estudo fixo terminando exatamente aqui conta como sequência contínua
        let cont = 0;
        let prevSub = null;
        const adj = day.study.filter((b) => b.e === t);
        if (adj.length) {
          cont = adj[0].e - adj[0].s;
          prevSub = adj[0].item.a ? adj[0].item.a.subjectId : null;
        }
        while (t < iv.e && day.capLeft > 0) {
          const st = T.stamp(day.date, t);
          const cands = items.filter((it) => ready(it, day.date, st));
          if (!cands.length) break;
          const subs = [...new Set(cands.map((c) => c.sid))];
          const eveSubs = new Set(cands.filter((c) => isEve(c, day.date)).map((c) => c.sid));
          const score = {};
          subs.forEach((sid) => {
            let sc = pressure(i, t, sid);
            if (eveSubs.has(sid)) sc *= 100;
            if (sid !== lastSub) sc *= 1.15;
            else if (blockUsed >= blockMin) sc *= 0.6;
            score[sid] = sc;
          });
          let order = subs.sort((a, b) => score[b] - score[a]);
          if (lastSub && blockUsed < blockMin && subs.includes(lastSub) && !(eveSubs.size && !eveSubs.has(lastSub))) order = [lastSub].concat(order.filter((x) => x !== lastSub));
          let pick = null;
          for (const sid of order) {
            const list = cands.filter((c) => c.sid === sid).sort((a, b) => {
              const ra = isEve(a, day.date) ? a.eveRank : a.rank;
              const rb = isEve(b, day.date) ? b.eveRank : b.rank;
              return ra - rb || a.seq - b.seq;
            });
            for (const it of list) {
              const eve = isEve(it, day.date);
              if (it.tier > 1 && !eve && !coreOK(i, t, it.left)) continue;
              // pausa quando a sequência contínua passaria de ~1,5 × o limite, ou na troca de matéria
              const brk = cont > 0 && (cont >= breakAfter || (cont >= 20 && cont + Math.min(it.left, 60) > breakAfter * 1.5) || (prevSub && prevSub !== it.sid));
              const start = t + (brk ? breakMin : 0);
              let maxDur = Math.min(iv.e - start, day.capLeft);
              if (it.dl != null) maxDur = Math.min(maxDur, it.dl - T.stamp(day.date, start));
              if (maxDur <= 0) continue;
              if (it.left <= maxDur) {
                // simulado só entra se a correção couber logo depois, no mesmo dia, antes do prazo
                if (it.role === 'sim') {
                  const cor = items.find((x) => x.role === 'simcor' && x.deps.includes(it.id) && x.left > 0);
                  if (cor) {
                    const end = start + it.left;
                    const room = day.free.reduce((x, f) => x + Math.max(0, f.e - Math.max(f.s, end)), 0);
                    const capAfter = day.capLeft - it.left;
                    const fitsDl = it.dl == null || T.stamp(day.date, end + breakMin + cor.left) <= it.dl;
                    if (room < cor.left + breakMin || capAfter < cor.left || !fitsDl) continue;
                  }
                }
                pick = { it, start, dur: it.left, brk };
                break;
              }
              if (it.split && maxDur >= minSplit && it.left - maxDur >= 10) {
                pick = { it, start, dur: maxDur, brk };
                break;
              }
            }
            if (pick) break;
          }
          if (!pick) break;
          const it = pick.it;
          it.parts.push({ date: day.date, start: pick.start, dur: pick.dur });
          it.left -= pick.dur;
          it.endSt = T.stamp(day.date, pick.start + pick.dur);
          it.lastDate = day.date;
          day.capLeft -= pick.dur;
          cont = (pick.brk ? 0 : cont) + pick.dur;
          prevSub = it.sid;
          if (it.sid !== lastSub) {
            lastSub = it.sid;
            blockUsed = 0;
          }
          blockUsed += pick.dur;
          t = pick.start + pick.dur;
        }
      });
    });

    /* ---------- 5. resultado ---------- */
    const unplaced = [];
    items.forEach((it) => {
      if (it.left <= 0) return;
      let reason = 'capacidade';
      const depMissing = it.deps.concat(it.afterDay).some((d) => itemById[d] && itemById[d].left > 0);
      if (depMissing) reason = 'dependencia';
      else if (it.dl != null) reason = 'prazo';
      let note = null;
      if (it.role === 'consol') {
        const sim = items.find((x) => x.sid === it.sid && x.role === 'sim' && x.left <= 0) || s.activities.find((x) => x.subjectId === it.sid && x.plan && x.plan.role === 'sim' && (M.done(x) || keep.has(x.id)));
        if (sim) note = 'O simulado da matéria (30 questões de todo o conteúdo) também cobre estes assuntos — as 15 questões específicas continuam pendentes.';
      }
      unplaced.push({ id: it.id, min: it.left, reason, note, sid: it.sid, tier: it.tier });
    });

    const stats = {
      at: new Date(now.ms).toISOString(),
      placedMin: items.reduce((x, it) => x + it.parts.reduce((y, p) => y + p.dur, 0), 0),
      unplacedMin: unplaced.reduce((x, u) => x + u.min, 0),
      bySubject: {},
      capacity: Math.round(capacityTotal)
    };
    unplaced.forEach((u) => {
      const b = (stats.bySubject[u.sid] = stats.bySubject[u.sid] || { unplaced: 0, core: 0 });
      b.unplaced += u.min;
      if (u.tier === 1) b.core += u.min;
    });

    if (!opts.dryRun) {
      items.forEach((it) => {
        const doneParts = (it.a.parts || []).filter((p) => p.done);
        it.a.parts = doneParts.concat(it.parts);
      });
      s.schedule = Object.assign({}, s.schedule, { generatedAt: new Date(now.ms).toISOString(), unplaced, stats, mode: opts.mode || 'full' });
    }
    return { unplaced, stats, placed: items.filter((it) => it.parts.length).length, kept: keep.size, moved: items.length };
  }

  /* ---------- auditoria das restrições ---------- */
  function audit(s, opts) {
    opts = opts || {};
    const now = opts.now || T.now(s.settings.tz);
    const out = [];
    const acts = s.activities.filter((a) => !a.archived && !a.rec);
    let last = now.date;
    acts.forEach((a) => (a.parts || []).forEach((p) => p.date > last && (last = p.date)));
    C.allConflicts(s, now.date, last).forEach((c) => out.push({ type: 'sobreposicao', date: c.date, ids: [c.a.id, c.b.id], text: (c.a.title || (c.a.a && c.a.a.title)) + ' × ' + (c.b.title || (c.b.a && c.b.a.title)) }));
    const studyByDay = {};
    acts.forEach((a) => {
      const auto = a.origin === 'auto' && !a.pinned;
      const dl = deadlineOf(s, a);
      (a.parts || []).forEach((p) => {
        const end = p.start + p.dur;
        if (p.date >= now.date) studyByDay[p.date] = (studyByDay[p.date] || 0) + p.dur;
        if (p.done || M.done(a)) return;
        if (dl != null && T.stamp(p.date, end) > dl) out.push({ type: 'prazo', ids: [a.id], text: a.title + ' depois da prova/prazo' });
        if (auto && p.date >= now.date) {
          const av = C.availability(s, p.date);
          if (!av.windows.some((w) => w.s <= p.start && w.e >= end)) out.push({ type: 'janela', ids: [a.id], text: a.title + ' fora da janela de estudo' });
        }
      });
      const pl = a.plan || {};
      const first = M.firstPart(a);
      if (!first || M.done(a)) return;
      (pl.deps || []).forEach((d) => {
        const x = M.activity(s, d);
        if (!x || M.done(x)) return;
        const lp = M.lastPart(x);
        if (!lp || T.stamp(lp.date, lp.start + lp.dur) > T.stamp(first.date, first.start)) out.push({ type: 'ordem', ids: [a.id, d], text: a.title + ' antes de ' + x.title });
      });
      (pl.afterDay || []).forEach((d) => {
        const x = M.activity(s, d);
        if (!x || M.done(x)) return;
        const lp = M.lastPart(x);
        if (!lp || lp.date >= first.date) out.push({ type: 'ordem', ids: [a.id, d], text: a.title + ' no mesmo dia de ' + x.title });
      });
    });
    Object.keys(studyByDay).forEach((d) => {
      const av = C.availability(s, d);
      const autoMin = acts.reduce((x, a) => x + (a.origin === 'auto' && !a.pinned ? (a.parts || []).filter((p) => p.date === d).reduce((y, p) => y + p.dur, 0) : 0), 0);
      if (autoMin > 0 && studyByDay[d] > av.cap + 0.5) out.push({ type: 'limite', date: d, text: 'Limite líquido de ' + T.ddmm(d) + ' ultrapassado (' + T.dur(studyByDay[d]) + ' de ' + T.dur(av.cap) + ')' });
    });
    return out;
  }

  /* ---------- opções calculadas para cobrir o déficit ---------- */
  function options(s, opts) {
    opts = opts || {};
    const now = opts.now || T.now(s.settings.tz);
    const base = plan(JSON.parse(JSON.stringify(s)), { now, mode: 'full', dryRun: true });
    if (!base.unplaced.length) return [];
    const lastDl = s.activities.reduce((x, a) => {
      const dl = isMovable(a) ? deadlineOf(s, a) : null;
      return dl != null && dl > x ? dl : x;
    }, 0);
    const lastDate = lastDl ? T.fromStamp(lastDl).date : T.addDays(now.date, 7);
    const days = T.range(now.date, lastDate).filter((d) => {
      const av = C.availability(s, d);
      return av.windows && av.windows.length;
    });
    const out = [];
    const sim = (label, desc, overrides, extra) => {
      const clone = JSON.parse(JSON.stringify(s));
      if (extra && extra.breakMin != null) clone.settings.breakMin = extra.breakMin;
      const r = plan(clone, { now, mode: 'full', dryRun: true, overrides });
      const gain = base.stats.unplacedMin - r.stats.unplacedMin;
      if (gain > 0) out.push({ id: label, label, desc, overrides: overrides || null, breakMin: extra ? extra.breakMin : null, gain, remaining: r.stats.unplacedMin });
    };
    const full = {};
    const later = {};
    days.forEach((d) => {
      const av = C.availability(s, d);
      const busy = C.busy(s, d).filter((b) => !b.study);
      let free = subtract(av.windows, busy);
      if (d === now.date) free = free.map((f) => ({ s: Math.max(f.s, now.min), e: f.e })).filter((f) => f.e > f.s);
      const gross = free.reduce((x, f) => x + f.e - f.s, 0);
      const maxNet = Math.floor((gross * 0.88) / 5) * 5;
      if (maxNet > av.cap + 15) {
        full[d] = { windows: av.windows, cap: maxNet, note: av.note };
        sim('cap-' + d, 'Usar a janela inteira de ' + T.shortDate(d) + ': limite líquido de ' + T.dur(av.cap) + ' → ' + T.dur(maxNet), { [d]: full[d] });
      }
      const lastW = av.windows[av.windows.length - 1];
      const fixedAfter = lastW ? C.busy(s, d).some((b) => !b.study && b.s < lastW.e + 60 && b.e > lastW.e) : true;
      if (lastW && lastW.e <= 1320 && av.cap > 0 && !fixedAfter) later[d] = { windows: av.windows.slice(0, -1).concat([{ s: lastW.s, e: lastW.e + 60 }]), cap: av.cap + 60, note: av.note };
    });
    if (Object.keys(full).length > 1) sim('cap-all', 'Usar a janela inteira em todos esses dias', full);
    if (Object.keys(later).length) {
      const both = {};
      Object.keys(later).forEach((d) => (both[d] = full[d] ? { windows: later[d].windows, cap: full[d].cap + 60, note: later[d].note } : later[d]));
      sim('later', 'Estudar 1 hora a mais no fim de cada dia (' + Object.keys(later).map((d) => T.WD_SHORT[T.weekday(d)]).join(', ') + ') além da janela inteira', both);
    }
    if (s.settings.breakMin > 5) sim('breaks', 'Intervalos de 5 min em vez de ' + s.settings.breakMin + ' min', null, { breakMin: 5 });
    return out.sort((a, b) => b.gain - a.gain).slice(0, 6).map((o) => Object.assign(o, { base: base.stats.unplacedMin }));
  }

  return { ROLE, roleOf, tierOf, isMovable, deadlineOf, examOf, subtract, plan, audit, options };
})();
