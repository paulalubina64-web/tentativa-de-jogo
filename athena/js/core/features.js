/* Athena · matriz de funcionalidades (fonte única: exibida em Configurações e usada para gerar o README).
 * Status: FUNCIONAL · DEPENDENTE DE CONFIGURAÇÃO · DEMONSTRAÇÃO · NÃO IMPLEMENTADA. */
var Athena = (typeof Athena !== 'undefined' && Athena) || {};
Athena.features = [
  // [funcionalidade, status, arquivos, dependências, testes, limitações]
  ['Persistência local (IndexedDB) com reserva em localStorage', 'FUNCIONAL', 'js/app/db.js', 'Navegador com IndexedDB', 'browser-smoke (recarregar mantém dados)', 'Dados ficam só neste navegador; sem sincronização (por escolha).'],
  ['Backup, importação, restauração, validação e migrações', 'FUNCIONAL', 'js/core/model.js, js/app/views/config.js', '—', 'game-data.test.js (validação, migração, integridade)', 'Backup com arquivos pode ficar grande (arquivos em base64).'],
  ['Cadastro acadêmico (semestres, disciplinas, professores, avaliações, assuntos/subassuntos)', 'FUNCIONAL', 'js/app/views/shared.js, faculdade.js', '—', 'browser-smoke (cadastro pela interface)', 'Perfil de professor é manual; não há análise automática de provas anteriores (por escolha).'],
  ['Calculadora de notas (acumulativa, ponderada, aritmética, recuperação) e indicadores de risco', 'FUNCIONAL', 'js/core/grades.js', '—', 'game-data.test.js (61,5 + 30 restantes → 8,5 / 28,5; ponderada; aritmética; recuperação)', 'Arredondamento só se você configurar.'],
  ['Calendário próprio (dia, semana, mês, filtro por disciplina) e compromissos fixos/flexíveis/protegidos', 'FUNCIONAL', 'js/app/views/hoje.js, planejamento.js, js/core/availability.js', '—', 'planner.test.js (disponibilidade líquida 180 → 160)', 'Sem integração com calendários externos (por escolha).'],
  ['Motor de planejamento (prioridade, viabilidade, profundidade em 3 níveis, restrições rígidas)', 'FUNCIONAL', 'js/core/planner.js, priority.js', '—', 'planner.test.js (15 cenários + validação de restrições)', 'Heurístico (guloso com prazos mais cedo primeiro), não otimizador exato.'],
  ['Cronograma único com versões, desfazer e bloqueios', 'FUNCIONAL', 'js/core/planner.js, planejamento.js', '—', 'planner.test.js', 'Guarda as últimas 15 versões.'],
  ['Replanejamento automático, "Reorganizar meus estudos", modo emergência, "Preciso adaptar meu dia"', 'FUNCIONAL', 'js/core/planner.js, actions.js', '—', 'planner.test.js', '—'],
  ['Central de pendências e tarefas residuais', 'FUNCIONAL', 'planejamento.js, js/core/actions.js', '—', 'planner.test.js (T3 atrasadas, T11 residual)', '—'],
  ['Estudar agora: Pomodoro funcional, microetapas ("não consigo começar"), check-in', 'FUNCIONAL', 'estudar.js, js/core/actions.js', '—', 'browser-smoke (sessão iniciada e encerrada)', 'O cronômetro depende da aba aberta para avisos visuais (sem notificações externas, por escolha).'],
  ['Recordação ativa e explicação oral (autoavaliada por critérios)', 'FUNCIONAL', 'estudar.js', '—', 'ui-core.test.js (evidência oral e de recordação)', 'A Athena não grava nem analisa voz.'],
  ['"Ainda não entendi" com troca de método e verificação de pré-requisitos', 'FUNCIONAL', 'js/core/actions.js, learning.js', '—', 'ui-core.test.js (nova abordagem + pré-requisitos)', '—'],
  ['Biblioteca: armazenamento de PDFs, imagens, textos, links e anotações', 'FUNCIONAL', 'estudar.js, js/app/db.js', 'Cota de armazenamento do navegador', 'browser-smoke (upload de arquivo)', '—'],
  ['Extração de texto de PDF e proposta de assuntos com páginas', 'DEPENDENTE DE CONFIGURAÇÃO', 'estudar.js, js/core/docs.js', 'Conexão para baixar o pdf.js (1ª vez)', 'game-data.test.js (análise de documentos)', 'Somente PDFs com texto digital; propostas exigem confirmação.'],
  ['OCR de PDFs escaneados e imagens', 'NÃO IMPLEMENTADA', '—', '—', '—', 'Arquivos ficam guardados e podem ser vinculados manualmente.'],
  ['Edital verticalizado e trilhas de aprendizagem', 'FUNCIONAL', 'estudar.js', '—', 'browser-smoke (tela renderiza sem erros)', '—'],
  ['Banco de questões reais (fonte obrigatória, verificação, importação CSV/TSV, duplicidade)', 'FUNCIONAL', 'praticar.js, js/core/questions.js', '—', 'rigor.test.js (fonte obrigatória) e game-data.test.js (importação CSV)', 'A Athena não fornece questões reais: você cadastra ou importa.'],
  ['Laboratório de aprendizagem (questões autorais, separadas das reais)', 'FUNCIONAL', 'praticar.js', '—', 'rigor.test.js (rótulos de origem)', '—'],
  ['Geração de questões com IA', 'DEPENDENTE DE CONFIGURAÇÃO', 'js/app/ai.js', 'Chave de API da Anthropic + consentimento + conexão', 'Não testado sem chave', 'Questões geradas são rotuladas e devem ser revisadas.'],
  ['Resolução com confiança declarada, acerto bruto × seguro, escalada de dificuldade, estagnação', 'FUNCIONAL', 'praticar.js, js/core/questions.js, mastery.js', '—', 'rigor.test.js', 'Estagnação exige ≥ 12 tentativas.'],
  ['Simulados por assunto (somente reais ou rotulados), com tempo opcional', 'FUNCIONAL', 'praticar.js', '—', 'rigor.test.js ("somente reais" informa a falta)', '—'],
  ['Caderno de erros com causa provável (confirmável)', 'FUNCIONAL', 'praticar.js, js/core/questions.js', '—', 'rigor.test.js', 'Causa é inferida por regras e marcada como provável.'],
  ['Flashcards com revisão espaçada e exportação Anki (TSV) e CSV', 'FUNCIONAL', 'praticar.js, js/core/review.js', '—', 'game-data.test.js (flashcards e exportações)', '—'],
  ['Domínio por evidências (pesos 35/25/20/10/10), critérios da meta de 95%, faixas de nível', 'FUNCIONAL', 'js/core/mastery.js', '—', 'rigor.test.js', 'Pesos são hipóteses configuráveis, não verdades científicas.'],
  ['Mapa de conhecimentos interativo e vulnerabilidades', 'FUNCIONAL', 'conhecimento.js', '—', 'browser-smoke (tela renderiza sem erros)', '—'],
  ['Auditoria automática, classificação A–F, lista de pendências, plano corretivo, Operação Nota Máxima', 'FUNCIONAL', 'js/core/excellence.js, preparacao.js', '—', 'rigor.test.js (A exige critérios; sem dados ≠ F)', 'Classificação interna; não prevê a nota da faculdade.'],
  ['Painel de desempenho e projeções (só com dados suficientes)', 'FUNCIONAL', 'preparacao.js', '—', 'browser-smoke (tela renderiza sem erros)', 'Projeção linear simples; exige 3 semanas com ≥ 5 questões.'],
  ['"O que a Athena sabe sobre mim" (declarado, observado, inferido, hipótese; corrigir/excluir)', 'FUNCIONAL', 'js/core/memory.js, config.js', '—', 'game-data.test.js (memória)', '—'],
  ['XP com chaves únicas, níveis, missões, desafios, chefões (6 fases), conquistas, biblioteca de recompensas', 'FUNCIONAL', 'js/core/gamification.js, conquistas.js', '—', 'game-data.test.js e ui-core.test.js (XP de recuperação)', 'XP nunca é retirado.'],
  ['Exportações reais PDF, DOCX, XLSX, CSV, TSV, JSON', 'FUNCIONAL', 'js/core/exporters.js', '—', 'game-data.test.js (CSV, TSV, XLSX, DOCX, PDF bem-formados)', 'PDF com fonte Helvetica (caracteres fora do Latin-1 são substituídos).'],
  ['Modo claro/escuro, redução de movimento, responsividade (celular, tablet, desktop)', 'FUNCIONAL', 'css/athena.css', '—', 'browser-smoke (390 px e 1280 px, tema escuro)', '—'],
  ['Ambiente de demonstração separado com dados fictícios', 'DEMONSTRAÇÃO', 'js/core/demo.js', '—', 'ui-core.test.js (demo válida, separada e rotulada)', 'Banco de dados separado; nunca mistura com os seus dados.'],
  ['Integrações externas, sincronização em nuvem, notificações, rankings, multiusuário, tutor/chatbot', 'NÃO IMPLEMENTADA', '—', '—', '—', 'Excluídas por decisão de projeto (você pediu que não existissem).']
];
