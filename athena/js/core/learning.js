/* Athena · Learning Engine — etapas pedagógicas, seleção de métodos, detalhamento de tarefas,
 * perguntas orientadoras, fracionamento ("não consigo começar") e abordagem alternativa ("ainda não entendi").
 * Tudo determinístico e local: nenhuma "IA simulada".
 */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.learning = (function () {
  'use strict';
  const U = Athena.util;

  const STAGES = {
    learnE: { label: 'Aprendizagem essencial', energy: 'heavy', xp: 'mission', depth: 1 },
    learn: { label: 'Aprendizagem', energy: 'heavy', xp: 'mission', depth: 2 },
    deep: { label: 'Aprofundamento', energy: 'heavy', xp: 'mission', depth: 2 },
    recall: { label: 'Recordação ativa', energy: 'light', xp: 'recall', depth: 1 },
    practice: { label: 'Exercícios', energy: 'medium', xp: 'block', depth: 2 },
    strategic: { label: 'Questões estratégicas', energy: 'medium', xp: 'block', depth: 1 },
    advanced: { label: 'Excelência: aplicação, exceções e pegadinhas', energy: 'heavy', xp: 'challenge', depth: 3 },
    proof: { label: 'Comprovação de domínio', energy: 'medium', xp: 'proof', depth: 3 },
    review: { label: 'Revisão espaçada', energy: 'light', xp: 'review', depth: 2 },
    eve: { label: 'Revisão geral de véspera', energy: 'light', xp: 'review', depth: 1 },
    recovery: { label: 'Recuperação de dificuldade', energy: 'medium', xp: 'recovery', depth: 1 },
    relearn: { label: 'Nova abordagem', energy: 'heavy', xp: 'recovery', depth: 1 },
    residual: { label: 'Tarefa residual', energy: 'medium', xp: 'block', depth: 1 }
  };

  const METHODS = {
    'leitura-guiada': { label: 'Leitura guiada com exemplos', for: 'Primeiro contato com o assunto.' },
    'leitura-ativa': { label: 'Leitura ativa (perguntar ao texto, sublinhar pouco, anotar à margem)', for: 'Quando já existe alguma familiaridade.' },
    exemplos: { label: 'Estudo por exemplos resolvidos', for: 'Conteúdo procedimental ou de cálculo.' },
    feynman: { label: 'Método Feynman (explicar com palavras simples e achar as lacunas)', for: 'Conceitos que "parecem" entendidos.' },
    'mapa-mental': { label: 'Mapa mental / quadro comparativo', for: 'Classificações, institutos parecidos, muitas relações.' },
    'estudo-caso': { label: 'Estudo de caso', for: 'Aplicação de regras a situações concretas.' },
    recordacao: { label: 'Recordação ativa (perguntas abertas sem consultar)', for: 'Fixar logo após aprender.' },
    flashcards: { label: 'Flashcards com repetição espaçada', for: 'Prazos, percentuais, requisitos, listas.' },
    questoes: { label: 'Resolução de questões com correção comentada', for: 'Treino de aplicação e de prova.' },
    intercalada: { label: 'Prática intercalada (misturar assuntos)', for: 'Revisões e consolidação.' },
    oral: { label: 'Explicação oral orientada', for: 'Verificar se consegue explicar sem ler.' },
    cumulativa: { label: 'Revisão cumulativa', for: 'Véspera de prova e consolidação.' }
  };

  function chooseMethod(state, topic, stage, ctx) {
    const pref = (state.profile.preferredMethods || []);
    const rejected = new Set(topic.rejectedMethods || []);
    const nature = topic.nature || 'conceitual';
    let cands;
    switch (stage) {
      case 'learnE':
      case 'learn':
        cands = nature === 'calculo' || nature === 'procedimental' ? ['exemplos', 'leitura-guiada'] :
          nature === 'memorizacao' ? ['leitura-ativa', 'flashcards', 'mapa-mental'] :
          nature === 'casos' ? ['estudo-caso', 'leitura-guiada'] :
          (topic.selfAssessment || 0) <= 1 ? ['leitura-guiada', 'exemplos', 'leitura-ativa'] : ['leitura-ativa', 'leitura-guiada', 'mapa-mental'];
        break;
      case 'deep': cands = ['mapa-mental', 'estudo-caso', 'leitura-ativa']; break;
      case 'relearn': cands = ['exemplos', 'feynman', 'mapa-mental', 'estudo-caso', 'leitura-guiada']; break;
      case 'recall': cands = ['recordacao', 'oral', 'feynman']; break;
      case 'practice': case 'strategic': case 'residual': cands = ['questoes']; break;
      case 'advanced': cands = ['estudo-caso', 'questoes']; break;
      case 'proof': cands = ['questoes', 'recordacao', 'oral']; break;
      case 'review': cands = nature === 'memorizacao' ? ['flashcards', 'recordacao'] : ['recordacao', 'intercalada', 'flashcards']; break;
      case 'eve': cands = ['cumulativa']; break;
      case 'recovery': cands = ['feynman', 'exemplos', 'questoes']; break;
      default: cands = ['leitura-ativa'];
    }
    // Quando um método já foi usado e houve "ainda não entendi", troca para o próximo.
    const used = (topic.methodHistory || []).slice(-2);
    if ((stage === 'relearn' || topic.struggles) && used.length) cands = cands.filter((c) => !used.includes(c)).concat(cands.filter((c) => used.includes(c)));
    cands = cands.filter((c) => !rejected.has(c));
    if (!cands.length) cands = ['leitura-ativa'];
    // Preferência pessoal só desempata entre opções pedagogicamente adequadas (preferência ≠ eficácia comprovada).
    const preferred = cands.find((c) => pref.includes(c));
    const id = ctx && ctx.forceMethod ? ctx.forceMethod : preferred && cands.indexOf(preferred) <= 1 ? preferred : cands[0];
    return { id, label: METHODS[id].label, why: METHODS[id].for };
  }

  function materialText(state, topic) {
    const refs = (topic.materialRefs || []).map((r) => {
      const m = state.materials.find((x) => x.id === r.materialId);
      if (!m) return null;
      const pages = r.pages && r.confirmed ? `, páginas ${r.pages}` : r.pages ? `, páginas ${r.pages} (a confirmar)` : '';
      return { materialId: m.id, text: `${m.name}${pages}`, pages: r.confirmed ? r.pages : null, link: m.url || null };
    }).filter(Boolean);
    return refs;
  }

  function guidingQuestions(topic) {
    const n = topic.name;
    return [
      `O que é ${n}? Defina com suas palavras.`,
      'Para que serve? Qual problema resolve?',
      'Quais são seus elementos ou características?',
      'Quais são os requisitos ou condições?',
      'Quais são as exceções?',
      'Com o que pode ser confundido? Qual a diferença?',
      'Como funciona na prática?',
      'Você consegue dar um exemplo concreto (e um contraexemplo)?'
    ];
  }

  function exerciseCount(state, unit, topic) {
    const perQ = 3; // minutos por questão objetiva, incluindo correção (parâmetro inicial)
    let n = Math.max(3, Math.round(unit.minutes / perQ));
    if (unit.stagnant) n = Math.round(n * (1 + (state.settings.stagnationIncreasePct || 35) / 100));
    const available = state.questions.filter((q) => q.topicId === topic.id && !q.annulled).length;
    return { n, available };
  }

  /* Gera o detalhamento completo de uma tarefa a partir de uma unidade planejada. */
  function details(state, unit, ctx) {
    const topic = unit.topicId ? state.topics.find((t) => t.id === unit.topicId) : null;
    const stage = STAGES[unit.stage] || STAGES.learn;
    const method = topic ? chooseMethod(state, topic, unit.stage, { forceMethod: unit.method }) : { id: 'cumulativa', label: METHODS.cumulativa.label, why: '' };
    const name = topic ? topic.name : unit.title || 'Revisão';
    const mats = topic ? materialText(state, topic) : [];
    const d = { method: method.id, methodLabel: method.label, methodWhy: method.why, materials: mats, exercises: null, instructions: [], objective: '', criterion: '' };
    const part = unit.parts > 1 ? ` (parte ${unit.part} de ${unit.parts})` : '';
    const matHint = mats.length ? `Abra ${mats[0].text}.` : 'Nenhum material vinculado a este assunto: vincule um na Biblioteca ou use o material da disciplina.';
    switch (unit.stage) {
      case 'learnE':
        d.objective = `Compreender o essencial de ${name}${part}: conceito, fundamento, regras principais e diferenças fundamentais.`;
        d.instructions = [matHint, 'Leia buscando apenas: definição, finalidade, regra geral e a principal diferença em relação a institutos próximos.', 'Anote 3 a 5 ideias centrais com suas palavras.', 'Feche o material e diga em voz alta o que entendeu (1 minuto).'];
        d.criterion = 'Conseguir enunciar a definição e a regra principal sem consultar.';
        break;
      case 'learn':
      case 'deep':
        d.objective = unit.stage === 'deep' ? `Aprofundar ${name}${part}: exemplos, aplicação, detalhes e exceções.` : `Compreender ${name}${part}, ser capaz de explicá-lo e aplicá-lo.`;
        d.instructions = [matHint, `Método: ${method.label}.`, 'Para cada ideia: o que é, para que serve, exemplo, exceção.', 'Marque o que ficou confuso para a recordação ativa.'];
        d.criterion = 'Explicar o assunto com exemplo próprio e identificar ao menos uma exceção ou diferença relevante.';
        break;
      case 'relearn':
        d.objective = `Entender ${name} por outro caminho (${method.label}).`;
        d.instructions = alternativeActivity(state, topic, method.id);
        d.criterion = 'Explicar o ponto que antes não fazia sentido, com um exemplo novo.';
        break;
      case 'recall':
        d.objective = `Recuperar da memória o que foi estudado sobre ${name}, sem consultar.`;
        d.instructions = ['Feche todo o material.'].concat(guidingQuestions(topic || { name }).slice(0, 6)).concat(['Só depois confira no material e marque o que faltou.']);
        d.criterion = 'Responder pelo menos 80% das perguntas orientadoras corretamente.';
        break;
      case 'practice':
      case 'strategic':
      case 'residual': {
        const ex = topic ? exerciseCount(state, unit, topic) : { n: 5, available: 0 };
        d.exercises = ex.n;
        d.objective = unit.stage === 'residual' ? (unit.objective || `Concluir o que faltou em ${name}.`) : `Aplicar ${name} em ${ex.n} exercícios${unit.stagnant ? ' (conjunto ampliado por estagnação)' : ''}.`;
        d.instructions = [
          ex.available ? `Use ${Math.min(ex.n, ex.available)} questão(ões) do banco da Athena (Praticar → Simulado do assunto)${ex.available < ex.n ? ` e complete com ${ex.n - ex.available} da lista do material` : ''}.` : `O banco ainda não tem questões deste assunto: resolva ${ex.n} exercícios da sua lista/material e registre o resultado no check-in.`,
          'Após cada questão, registre a segurança: certeza, dúvida, eliminação ou chute.',
          'Corrija tudo e anote o motivo de cada erro.'
        ];
        d.criterion = 'Acerto seguro ≥ 70% e todos os erros com causa identificada.';
        break;
      }
      case 'advanced':
        d.objective = `Levar ${name} ao nível de excelência: exceções, casos práticos, pegadinhas e questões difíceis.`;
        d.instructions = ['Resolva questões de dificuldade ≥ 3 (Praticar → filtro de dificuldade).', 'Para cada exceção do assunto, escreva: regra geral → exceção → consequência.', 'Resolva ao menos um caso novo aplicando a regra e a exceção (casos autorais são fictícios).'];
        d.criterion = 'Acertar com segurança questões avançadas e explicar a armadilha de cada uma.';
        break;
      case 'proof':
        d.objective = `Comprovar o domínio de ${name}.`;
        d.instructions = ['Sem consultar: responda às perguntas orientadoras.', 'Resolva questões variadas (inclua ao menos 2 de dificuldade ≥ 3).', 'Explique oralmente o assunto como se desse uma aula de 3 minutos.'];
        d.criterion = 'Recordação ≥ 80%, acerto seguro ≥ 80% e explicação completa (autoavaliada pelos critérios).';
        break;
      case 'review':
        d.objective = `Revisar ${name} recuperando da memória antes de reler.`;
        d.instructions = ['Tente lembrar os pontos principais sem olhar (2–3 min).', 'Faça os flashcards pendentes do assunto.', 'Releia apenas o que você não lembrou.'];
        d.criterion = 'Lembrar os pontos principais; registrar como foi (bom, difícil ou esqueci).';
        break;
      case 'eve':
        d.objective = `Revisão geral para ${unit.title || 'a avaliação'}: conceitos, classificações, regras, exceções, prazos, diferenças e erros recorrentes.`;
        d.instructions = ['Percorra a lista de pendências da avaliação (Preparação).', 'Revise o caderno de erros dos assuntos da prova.', 'Faça os flashcards pendentes.', 'Resolva algumas questões selecionadas dos assuntos mais frágeis.', 'Não comece conteúdo novo, salvo indicação do plano.'];
        d.criterion = 'Todos os assuntos da prova revisitados; nenhum erro recorrente sem revisão.';
        break;
      case 'recovery':
        d.objective = unit.objective || `Recuperar a dificuldade em ${name}.`;
        d.instructions = (unit.instructions && unit.instructions.length ? unit.instructions : ['Revise o conceito com outro exemplo.', 'Refaça as questões erradas deste assunto.', 'Faça uma recordação ativa curta.']);
        d.criterion = unit.criterion || 'Acertar com segurança as questões antes erradas.';
        break;
      default:
        d.objective = unit.objective || name;
    }
    if (unit.objective && !d.objective) d.objective = unit.objective;
    return d;
  }

  /* "Ainda não entendi": atividade realmente DIFERENTE, por método. */
  function alternativeActivity(state, topic, methodId) {
    const n = topic ? topic.name : 'o assunto';
    const base = {
      exemplos: [`Encontre no material 3 exemplos de ${n}.`, 'Para cada um, aponte qual elemento do conceito aparece.', 'Crie um exemplo seu e um contraexemplo (algo parecido que NÃO é).'],
      feynman: [`Explique ${n} como se fosse para uma criança de 12 anos, em uma folha.`, 'Sublinhe as palavras técnicas que você usou sem conseguir explicar: são suas lacunas.', 'Volte ao material só nessas lacunas e reescreva a explicação.'],
      'mapa-mental': [`No centro, escreva ${n}.`, 'Ramos: definição, finalidade, requisitos, espécies, exceções, efeitos.', 'Ligue com setas o que depende de quê. O que ficou sem ramo é o que falta entender.'],
      'estudo-caso': ['Pense numa situação concreta (pode ser absurda!) em que esse assunto apareça.', 'Aplique a regra passo a passo: fato → regra → conclusão.', 'Mude um detalhe do caso: a conclusão muda? Por quê?'],
      'leitura-guiada': ['Leia um parágrafo por vez.', 'Ao fim de cada parágrafo, escreva uma frase de resumo.', 'Se a frase não sair, releia só aquele parágrafo procurando a palavra-chave.']
    };
    return base[methodId] || base.exemplos;
  }

  /* "Não consigo começar": divide a tarefa em microetapas (soma = duração original). */
  function microSteps(task) {
    const m = task.durationMin || 40;
    const plan = {
      learn: [['Abrir o material e localizar o conteúdo', 0.05], ['Ler os conceitos iniciais', 0.2], ['Entender os exemplos', 0.25], ['Estudar as regras principais', 0.25], ['Recordação ativa: fechar e lembrar', 0.25]],
      practice: [['Abrir as questões e o cronômetro', 0.05], ['Resolver as primeiras 2 questões', 0.25], ['Resolver as seguintes', 0.4], ['Corrigir e anotar causas dos erros', 0.3]],
      recall: [['Fechar o material e pegar uma folha', 0.1], ['Responder às 3 primeiras perguntas', 0.4], ['Responder às demais', 0.3], ['Conferir e marcar o que faltou', 0.2]],
      review: [['Abrir os flashcards do assunto', 0.1], ['Lembrar os pontos principais sem olhar', 0.4], ['Conferir e reler só o que faltou', 0.5]]
    };
    const key = /learn|deep|relearn/.test(task.stage) ? 'learn' : /practice|strategic|advanced|proof|residual|recovery/.test(task.stage) ? 'practice' : task.stage === 'recall' ? 'recall' : 'review';
    let left = m;
    const steps = plan[key].map(([label, f], i, arr) => {
      const mins = i === arr.length - 1 ? left : Math.max(2, Math.round(m * f));
      left -= mins;
      return { label, minutes: Math.max(1, mins), done: false };
    });
    return steps;
  }

  return { STAGES, METHODS, chooseMethod, details, guidingQuestions, alternativeActivity, microSteps, materialText, exerciseCount };
})();
