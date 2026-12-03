/* Lúbina Planner · configuração acadêmica inicial (dezembro de 2026).
 * Cadastrada UMA única vez (versão SEED_VERSION). Recarregar a página nunca recria nada; restaurar o planejamento
 * inicial é uma ação voluntária, com confirmação. */
L.seed = (function () {
  'use strict';
  const T = L.time;
  const SEED_VERSION = 'dezembro-2026-v1';
  const REF_DATE = '2026-12-03';
  const MARGIN = 0.1;
  // Duração planejada = original × 1,10, arredondada para cima ao minuto (aritmética inteira, sem erro de ponto flutuante).
  const planned = (sec) => Math.ceil((sec * 11) / 600);
  const S = (h, m, s) => h * 3600 + m * 60 + (s || 0);

  const SUBJECTS = [
    { id: 'sub_dr', name: 'Direitos Reais', color: '#E0457B', cover: 'direitos-reais', examDate: '2026-12-07' },
    { id: 'sub_pc', name: 'Processo Civil', color: '#98153F', cover: 'processo-civil', examDate: '2026-12-08' }
  ];

  // [id, nome, oficial?, pai]
  const TOPICS = {
    sub_dr: [
      ['t_dr_cond', 'Condomínio', true], ['t_dr_sup', 'Direito de superfície', true], ['t_dr_serv', 'Servidão', true],
      ['t_dr_uso', 'Uso', true], ['t_dr_usuf', 'Usufruto', true], ['t_dr_hab', 'Habitação', true], ['t_dr_laje', 'Direito real de laje', true],
      ['t_dr_gar', 'Direitos reais de garantia', true], ['t_dr_hip', 'Hipoteca', true], ['t_dr_pen', 'Penhor', true], ['t_dr_ant', 'Anticrese', true],
      ['t_dr_prom', 'Direito real do promitente comprador', false]
    ],
    sub_pc: [
      ['t_pc_aud', 'Audiência de conciliação e mediação', true], ['t_pc_cont', 'Contestação e seus prazos', true], ['t_pc_rec', 'Reconvenção', true],
      ['t_pc_rev', 'Revelia', true], ['t_pc_julg', 'Julgamento conforme o estado do processo', true], ['t_pc_san', 'Saneamento e organização do processo', true],
      ['t_pc_mod', 'Módulo completo de provas', false, null, true],
      ['t_pc_tgp', 'Teoria geral das provas', false, 't_pc_mod'], ['t_pc_pap', 'Produção antecipada da prova e ata notarial', true, 't_pc_mod'],
      ['t_pc_dep', 'Depoimento', false, 't_pc_mod'], ['t_pc_doc', 'Prova documental', false, 't_pc_mod'],
      ['t_pc_test', 'Prova testemunhal e contradita', true, 't_pc_mod'], ['t_pc_per', 'Prova pericial', false, 't_pc_mod'],
      ['t_pc_insp', 'Inspeção judicial', true, 't_pc_mod'], ['t_pc_aij', 'Audiência de instrução e julgamento', true]
    ]
  };

  // [chave, título curto, segundos, assuntos]
  const LESSONS = {
    sub_dr: [
      ['dr01', 'Condomínio — Videoaula 1', S(0, 40), ['t_dr_cond']], ['dr02', 'Condomínio — Videoaula 2', S(0, 40), ['t_dr_cond']],
      ['dr03', 'Direito de superfície — Videoaula', S(0, 35), ['t_dr_sup']],
      ['dr04', 'Servidão — Videoaula 1', S(0, 37), ['t_dr_serv']], ['dr05', 'Servidão — Videoaula 2', S(0, 37), ['t_dr_serv']],
      ['dr06', 'Usufruto, uso e habitação — Aula 20', S(0, 30, 39), ['t_dr_usuf', 't_dr_uso', 't_dr_hab']],
      ['dr07', 'Usufruto, uso e habitação — Aula 21', S(0, 37, 14), ['t_dr_usuf', 't_dr_uso', 't_dr_hab']],
      ['dr08', 'Usufruto, uso e habitação — Aula 22', S(0, 34, 6), ['t_dr_usuf', 't_dr_uso', 't_dr_hab']],
      ['dr09', 'Direito real de laje — Videoaula', S(0, 38), ['t_dr_laje']],
      ['dr10', 'Garantias I — Aula 23', S(0, 38, 30), ['t_dr_gar', 't_dr_hip', 't_dr_pen', 't_dr_ant']],
      ['dr11', 'Garantias II — Aula 24', S(0, 41, 2), ['t_dr_gar', 't_dr_hip', 't_dr_pen', 't_dr_ant']],
      ['dr12', 'Garantias III — Aula 25', S(0, 36, 58), ['t_dr_gar', 't_dr_hip', 't_dr_pen', 't_dr_ant']],
      ['dr13', 'Garantias IV — Aula 26', S(0, 36, 53), ['t_dr_gar', 't_dr_hip', 't_dr_pen', 't_dr_ant']],
      ['dr14', 'Garantias V — Aula 27', S(0, 32, 32), ['t_dr_gar', 't_dr_hip', 't_dr_pen', 't_dr_ant']],
      ['dr15', 'Garantias VI — Aula 28', S(0, 33, 9), ['t_dr_gar', 't_dr_hip', 't_dr_pen', 't_dr_ant']],
      ['dr16', 'Garantias VII — Aula 29', S(0, 21, 15), ['t_dr_gar', 't_dr_hip', 't_dr_pen', 't_dr_ant']],
      ['dr17', 'Promitente comprador — Aula 30', S(0, 20, 41), ['t_dr_prom']]
    ],
    sub_pc: [
      ['pc01', 'Audiência de conciliação e mediação — Videoaula', S(1, 0), ['t_pc_aud']],
      ['pc02', 'Contestação e seus prazos — Videoaula', S(0, 55), ['t_pc_cont']],
      ['pc03', 'Reconvenção — Videoaula', S(0, 20), ['t_pc_rec']],
      ['pc04', 'Revelia — Videoaula', S(0, 35), ['t_pc_rev']],
      ['pc05', 'Julgamento conforme o estado — Videoaula 1', S(0, 52), ['t_pc_julg']],
      ['pc06', 'Julgamento conforme o estado — Videoaula 2', S(0, 52), ['t_pc_julg']],
      ['pc07', 'Saneamento e organização — Videoaula', S(0, 25), ['t_pc_san']],
      ['pc08', 'Teoria Geral das Provas I — Aula 48', S(0, 45, 33), ['t_pc_tgp']],
      ['pc09', 'Teoria Geral das Provas II — Aula 49', S(0, 50, 47), ['t_pc_tgp']],
      ['pc10', 'Teoria Geral das Provas III — Aula 50', S(0, 57, 10), ['t_pc_tgp']],
      ['pc11', 'Produção Antecipada da Prova — Aula 51', S(0, 43, 22), ['t_pc_pap']],
      ['pc12', 'Depoimento — Aula 52', S(0, 35, 52), ['t_pc_dep']],
      ['pc13', 'Prova Documental I — Aula 53', S(0, 29, 23), ['t_pc_doc']],
      ['pc14', 'Prova Documental II — Aula 54', S(0, 46, 18), ['t_pc_doc']],
      ['pc15', 'Prova Testemunhal — Aula 55', S(1, 17, 24), ['t_pc_test']],
      ['pc16', 'Prova Pericial — Aula 56', S(1, 24, 37), ['t_pc_per']]
    ]
  };

  // Itens de conteúdo que não são videoaulas (camada 1), na ordem pedagógica: [chave, depois de, título, min, tipo, papel, assuntos, subtarefas]
  const EXTRA_CORE = {
    sub_pc: [
      ['pccpcA', 'pc04', 'Leitura dos artigos do CPC — audiência, contestação, reconvenção e revelia', 15, 'lei', 'cpc', ['t_pc_aud', 't_pc_cont', 't_pc_rec', 't_pc_rev'],
        ['Art. 231 (início dos prazos) — contestação', 'Art. 334 — audiência de conciliação e mediação', 'Arts. 335 a 339 — contestação e prazos', 'Art. 341 — impugnação específica', 'Art. 343 — reconvenção', 'Arts. 344 a 346 — revelia']],
      ['pccpcB', 'pc07', 'Leitura dos artigos do CPC — julgamento conforme o estado e saneamento', 15, 'lei', 'cpc', ['t_pc_julg', 't_pc_san'],
        ['Arts. 353 a 356 — julgamento conforme o estado do processo', 'Art. 357 — saneamento e organização', 'Art. 485 e art. 487 — extinção sem e com resolução de mérito', 'Art. 1.015 — agravo de instrumento']],
      ['pccpcC', 'pc11', 'Leitura dos artigos do CPC — ônus da prova e produção antecipada', 10, 'lei', 'cpc', ['t_pc_tgp', 't_pc_pap'],
        ['Art. 373 — ônus da prova', 'Arts. 381 a 383 — produção antecipada da prova', 'Art. 384 — ata notarial']],
      ['pccovAta', 'pc14', 'Ata notarial — conferir se as aulas abordam o tema', 10, 'conferencia', 'cover', ['t_pc_pap'],
        ['Verificar nas aulas 51, 53 e 54 se a ata notarial (art. 384) foi explicada', 'Se não foi, use “Não foi abordado” para criar o estudo complementar']],
      ['pccovCon', 'pc15', 'Contradita — conferir se a aula de prova testemunhal aborda o tema', 10, 'conferencia', 'cover', ['t_pc_test'],
        ['Verificar na aula 55 se a contradita (art. 457) foi explicada', 'Se não foi, use “Não foi abordado” para criar o estudo complementar']],
      ['pccovIns', 'pc16', 'Inspeção judicial — conferir cobertura nas aulas de provas', 10, 'conferencia', 'cover', ['t_pc_insp'],
        ['Verificar se alguma aula do módulo de provas explicou a inspeção judicial (arts. 481 a 484)', 'Se não foi, use “Não foi abordado” para criar o estudo complementar']],
      ['pccovAij', 'pccovIns', 'Audiência de instrução e julgamento — conferir cobertura', 10, 'conferencia', 'cover', ['t_pc_aij'],
        ['Verificar se alguma aula explicou a audiência de instrução e julgamento (arts. 358 a 368)', 'Se não foi, use “Não foi abordado” para criar o estudo complementar']],
      ['pccpcD', 'pccovAij', 'Leitura dos artigos do CPC — instrução, contradita e inspeção', 10, 'lei', 'cpc', ['t_pc_aij', 't_pc_test', 't_pc_insp'],
        ['Art. 361 e art. 364 — audiência de instrução e julgamento', 'Art. 457 — contradita', 'Art. 481 e art. 483 — inspeção judicial']]
    ]
  };

  // Questões de aprendizagem: [chave, nome do grupo, última aula do grupo, assuntos]
  const LEARN = {
    sub_dr: [['qdr1', 'Condomínio', 'dr02'], ['qdr2', 'Direito de superfície', 'dr03'], ['qdr3', 'Servidão', 'dr05'], ['qdr4', 'Usufruto, uso e habitação', 'dr08'],
      ['qdr5', 'Direito real de laje', 'dr09'], ['qdr6', 'Garantias (aulas 23 a 25)', 'dr12'], ['qdr7', 'Garantias (aulas 26 a 29)', 'dr16'], ['qdr8', 'Promitente comprador', 'dr17']],
    sub_pc: [['qpc1', 'Audiência de conciliação e mediação', 'pc01'], ['qpc2', 'Contestação e reconvenção', 'pc03'], ['qpc3', 'Revelia', 'pc04'],
      ['qpc4', 'Julgamento conforme o estado', 'pc06'], ['qpc5', 'Saneamento', 'pc07'], ['qpc6', 'Teoria geral das provas', 'pc10'],
      ['qpc7', 'Produção antecipada e depoimento', 'pc12'], ['qpc8', 'Prova documental', 'pc14'], ['qpc9', 'Prova testemunhal', 'pc15'], ['qpc10', 'Prova pericial', 'pc16']]
  };
  // Consolidação, leitura e flashcards no dia seguinte: [chave, nome, aulas do grupo]
  const CONSOL = {
    sub_dr: [['cdr1', 'Condomínio e superfície', ['dr01', 'dr02', 'dr03']], ['cdr2', 'Servidão, usufruto, uso e habitação', ['dr04', 'dr05', 'dr06', 'dr07', 'dr08']],
      ['cdr3', 'Laje e garantias (aulas 23 a 25)', ['dr09', 'dr10', 'dr11', 'dr12']], ['cdr4', 'Garantias (aulas 26 a 29) e promitente comprador', ['dr13', 'dr14', 'dr15', 'dr16', 'dr17']]],
    sub_pc: [['cpc1', 'Audiência, contestação, reconvenção e revelia', ['pc01', 'pc02', 'pc03', 'pc04']], ['cpc2', 'Julgamento conforme o estado e saneamento', ['pc05', 'pc06', 'pc07']],
      ['cpc3', 'Teoria geral, produção antecipada e depoimento', ['pc08', 'pc09', 'pc10', 'pc11', 'pc12']], ['cpc4', 'Provas documental, testemunhal e pericial', ['pc13', 'pc14', 'pc15', 'pc16']]]
  };

  const VIDEO_SUBTASKS = ['Assistir integralmente (velocidade 1x)', 'Produzir o resumo manuscrito simultaneamente', 'Conferir se as anotações foram concluídas'];

  function build(state, opts) {
    opts = opts || {};
    const s = state;
    const nowIso = new Date().toISOString();
    const ids = {};
    const mk = (o) => {
      const a = Object.assign({
        id: L.model.uid('a'), title: '', subjectId: null, topicIds: [], subtopic: '', type: 'tarefa', dur: 0, doneMin: 0, priority: 'media',
        status: 'pendente', subtasks: [], instr: '', origin: 'auto', parts: [], pinned: false, archived: false, createdAt: nowIso, updatedAt: nowIso
      }, o);
      a.subtasks = (o.subtasks || []).map((t) => ({ id: L.model.uid('st'), t, done: false }));
      s.activities.push(a);
      return a;
    };

    SUBJECTS.forEach((sd) => {
      const exam = { id: 'as_' + sd.id.slice(4) + '_prova', subjectId: sd.id, name: 'Prova de ' + sd.name, kind: 'prova', date: sd.examDate, period: 'manha', start: null, end: null,
        max: null, score: null, weight: 1, goal: 'Nota máxima', provisional: false, note: 'Horário exato ainda não informado — o bloco ocupa a manhã e pode ser editado.' };
      s.subjects.push({ id: sd.id, name: sd.name, color: sd.color, cover: sd.cover, gradeRule: 'soma', passing: 70, goal: 'Nota máxima', archived: false, seed: true, createdAt: nowIso });
      TOPICS[sd.id].forEach(([id, name, official, parentId, module], i) => s.topics.push({
        id, subjectId: sd.id, name, official: !!official, complementary: !official && !module, module: !!module, parentId: parentId || null, difficulty: 'media', order: i, seed: true,
        note: id === 't_dr_prom' ? 'Conteúdo complementar: há videoaula selecionada, mas não foi confirmado como conteúdo oficial da prova.' : ''
      }));
      s.assessments.push(exam);

      // videoaulas (camada 1), em sequência
      let prev = null;
      const lessonAct = {};
      let seq = 0;
      const core = LESSONS[sd.id].map((l) => ({ type: 'video', l })).concat([]);
      const extra = EXTRA_CORE[sd.id] || [];
      // ordem pedagógica: aulas na ordem do professor; itens extras logo depois da aula/item de referência
      const order = [];
      core.forEach((c) => {
        order.push(c);
        const pushAfter = (key) => extra.filter((e) => e[1] === key).forEach((e) => {
          order.push({ type: 'extra', e });
          pushAfter(e[0]);
        });
        pushAfter(c.l[0]);
      });
      order.forEach((o) => {
        seq++;
        if (o.type === 'video') {
          const [key, title, sec, tops] = o.l;
          const lesson = { id: 'l_' + key, subjectId: sd.id, title, sec, plannedMin: planned(sec), topicIds: tops.slice(), order: seq, activityId: null, seed: true };
          const a = mk({ title: title + ' + resumo manuscrito', subjectId: sd.id, topicIds: tops.slice(), type: 'videoaula', dur: lesson.plannedMin, priority: 'alta',
            subtasks: VIDEO_SUBTASKS, lessonId: lesson.id,
            instr: 'Duração original ' + T.clock(sec) + ' + 10% de margem para pausar e escrever. O resumo é feito durante a aula — não há bloco extra de resumo.',
            plan: { role: 'video', seq, deps: prev ? [prev] : [], examId: exam.id, key: sd.id + ':video:' + key } });
          lesson.activityId = a.id;
          s.lessons.push(lesson);
          ids[key] = a.id;
          lessonAct[key] = a;
          prev = a.id;
        } else {
          const [key, , title, min, type, role, tops, subs] = o.e;
          const a = mk({ title: role === 'cover' ? title : sd.name + ' — ' + title, subjectId: sd.id, topicIds: tops, type, dur: min, priority: 'alta', subtasks: subs,
            instr: role === 'cover' ? 'Ainda não há confirmação de qual aula aborda este assunto. Nada é dado como estudado sem a sua conferência.' : 'Leitura dirigida dos dispositivos indicados, ligada aos respectivos assuntos.',
            plan: { role, seq, deps: prev ? [prev] : [], examId: exam.id, key: sd.id + ':' + role + ':' + key } });
          ids[key] = a.id;
          prev = a.id;
        }
      });
      const coreIds = order.map((o) => ids[o.type === 'video' ? o.l[0] : o.e[0]]);

      // questões de aprendizagem (5 questões × 2 min + conferência)
      LEARN[sd.id].forEach(([key, name, after], i) => {
        const topicIds = (lessonAct[after] || {}).topicIds || [];
        mk({ title: name + ' — 5 questões de aprendizagem', subjectId: sd.id, topicIds, type: 'questoes', dur: 15, priority: 'media',
          subtasks: ['Resolver 5 questões (≈ 10 min)', 'Conferir todas as respostas, inclusive acertos por dúvida ou chute (≈ 5 min)'],
          instr: 'Resolver cinco questões de aprendizagem e conferir todas as respostas.',
          plan: { role: 'learnq', seq: 100 + i, deps: [ids[after]], examId: exam.id, key: sd.id + ':learnq:' + key } });
      });
      // consolidação + leitura + flashcards no dia seguinte
      CONSOL[sd.id].forEach(([key, name, lessons], i) => {
        const after = lessons.map((k) => ids[k]);
        const topicIds = [...new Set(lessons.flatMap((k) => lessonAct[k].topicIds))];
        const size = lessons.reduce((x, k) => x + lessonAct[k].dur, 0);
        const rd = size > 150 ? 15 : 10;
        mk({ title: name + ' — 15 questões de consolidação', subjectId: sd.id, topicIds, type: 'questoes', dur: 40,
          subtasks: ['Resolver 15 questões (≈ 30 min)', 'Conferir todas as respostas (≈ 10 min)'],
          instr: 'Consolidação no dia seguinte ao estudo. Não conte a mesma questão duas vezes.',
          plan: { role: 'consol', seq: 200 + i, afterDay: after, examId: exam.id, key: sd.id + ':consol:' + key } });
        mk({ title: name + ' — Leitura dos resumos', subjectId: sd.id, topicIds, type: 'leitura', dur: rd,
          plan: { role: 'read', seq: 300 + i, afterDay: after, examId: exam.id, key: sd.id + ':read:' + key, baseDur: rd } });
        mk({ title: name + ' — Revisão de flashcards', subjectId: sd.id, topicIds, type: 'flashcards', dur: rd,
          plan: { role: 'flash', seq: 300 + i, afterDay: after, examId: exam.id, key: sd.id + ':flash:' + key, baseDur: rd } });
      });
      // simulado + correção
      const sim = mk({ title: sd.name + ' — Simulado de 30 questões', subjectId: sd.id, type: 'simulado', dur: 60, priority: 'alta',
        subtasks: ['Resolver as 30 questões sem consulta (≈ 60 min)'], instr: 'Realizado com material externo. Programado depois da cobertura do conteúdo.',
        plan: { role: 'sim', seq: 400, deps: coreIds.slice(), examId: exam.id, key: sd.id + ':sim' } });
      mk({ title: sd.name + ' — Correção do simulado', subjectId: sd.id, type: 'correcao', dur: 30, priority: 'alta',
        subtasks: ['Conferir todas as 30 questões, inclusive acertos por dúvida ou chute', 'Anotar os pontos a revisar antes da prova'],
        plan: { role: 'simcor', seq: 401, deps: [sim.id], examId: exam.id, key: sd.id + ':simcor' } });
      // revisão pré-prova (véspera)
      mk({ title: sd.name + ' — Revisão de flashcards pré-prova', subjectId: sd.id, type: 'flashcards', dur: 20, priority: 'alta',
        plan: { role: 'pre-flash', seq: 500, examId: exam.id, key: sd.id + ':pre-flash', baseDur: 20 } });
      mk({ title: sd.name + ' — Leitura pré-prova dos resumos', subjectId: sd.id, type: 'leitura', dur: 20, priority: 'alta',
        plan: { role: 'pre-read', seq: 501, examId: exam.id, key: sd.id + ':pre-read', baseDur: 20 } });
    });

    // Notas anteriores — registros provisórios (a confirmar).
    const grade = (id, sid, name, kind, score, max) => s.assessments.push({ id, subjectId: sid, name, kind, date: null, period: null, start: null, end: null, max, score, weight: 1, goal: null,
      provisional: true, note: 'Informado anteriormente — confirme quando puder.' });
    grade('as_dr_va1', 'sub_dr', 'VA1', 'prova', 26, 30);
    grade('as_dr_oat1', 'sub_dr', 'OAT Unidade 1', 'oat', 18, 20);
    grade('as_dr_oat2a', 'sub_dr', 'OAT Unidade 2 (registro 1)', 'oat', 7.5, 10);
    grade('as_dr_oat2b', 'sub_dr', 'OAT Unidade 2 (registro 2)', 'oat', 10, 10);
    grade('as_pc_va1', 'sub_pc', 'VA1', 'prova', 24, 30);
    grade('as_pc_oat1a', 'sub_pc', 'OAT Unidade 1 (registro 1)', 'oat', 10, 10);
    grade('as_pc_oat1b', 'sub_pc', 'OAT Unidade 1 (registro 2)', 'oat', 10, 10);

    // Compromissos, refeições e indisponibilidades declarados.
    const ev = (id, type, title, date, a, b, note) => s.events.push({ id, type, title, date, start: a, end: b, rec: null, exdates: [], note: note || '', seed: true });
    ev('ev_qui_saida', 'compromisso', 'Saída com o namorado', '2026-12-03', 1020, 1200, 'Retorno previsto entre 19h40 e 20h. Refeição durante o compromisso — sem jantar separado.');
    ev('ev_sex_almoco', 'refeicao', 'Almoço', '2026-12-04', 690, 810);
    ev('ev_sex_jantar', 'refeicao', 'Jantar', '2026-12-04', 1080, 1125);
    ev('ev_sab_almoco', 'refeicao', 'Almoço', '2026-12-05', 690, 810);
    ev('ev_sab_jantar', 'refeicao', 'Jantar', '2026-12-05', 1080, 1125);
    ev('ev_dom_indisp', 'indisponivel', 'Indisponível (tarde e noite)', '2026-12-06', 720, 1440, 'Domingo à tarde e à noite: nenhum estudo é encaixado aqui.');
    ev('ev_seg_jantar', 'refeicao', 'Jantar', '2026-12-07', 1080, 1125);

    // Disponibilidade declarada (exceções por data).
    const av = (d, windows, cap, note) => (s.availability[d] = { windows, cap, note });
    av('2026-12-03', [{ s: 900, e: 1020 }, { s: 1200, e: 1320 }], 240, 'Estudos 15h–17h e 20h–22h (compromisso das 17h às 20h).');
    av('2026-12-04', [{ s: 480, e: 1320 }], 480, 'Das 8h às 22h · meta de 8 horas líquidas.');
    av('2026-12-05', [{ s: 480, e: 1320 }], 480, 'Das 8h às 22h · meta de 8 horas líquidas.');
    av('2026-12-06', [{ s: 480, e: 720 }], 180, 'Somente pela manhã · 3 horas líquidas.');
    av('2026-12-07', [{ s: 840, e: 1320 }], 360, 'Prova de Direitos Reais pela manhã · estudos das 14h às 22h, só Processo Civil.');
    av('2026-12-08', [], 0, 'Prova de Processo Civil pela manhã · sem estudos programados.');

    // Modelos de rotina construídos apenas com o que foi informado.
    s.templates = [
      { id: 'tpl_integral', name: 'Dia inteiro de estudo', windows: [{ s: 480, e: 1320 }], cap: 480, meals: [{ title: 'Almoço', s: 690, e: 810 }, { title: 'Jantar', s: 1080, e: 1125 }] },
      { id: 'tpl_manha', name: 'Somente pela manhã', windows: [{ s: 480, e: 720 }], cap: 180, meals: [] },
      { id: 'tpl_pos_prova', name: 'Tarde depois de prova', windows: [{ s: 840, e: 1320 }], cap: 360, meals: [{ title: 'Jantar', s: 1080, e: 1125 }] }
    ];

    // Segunda-feira: só Processo Civil (a prova de Direitos Reais já terá acontecido de manhã).
    s.seed = { version: SEED_VERSION, at: nowIso, refDate: REF_DATE };
    L.model.repair(s);
    return s;
  }

  const totals = () => {
    const out = {};
    Object.keys(LESSONS).forEach((k) => {
      out[k] = { count: LESSONS[k].length, sec: LESSONS[k].reduce((x, l) => x + l[2], 0), planned: LESSONS[k].reduce((x, l) => x + planned(l[2]), 0) };
    });
    return out;
  };

  return { SEED_VERSION, REF_DATE, MARGIN, planned, build, totals, SUBJECTS, LESSONS, TOPICS };
})();
