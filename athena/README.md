# 🦉 Athena 4.0 — Paris Protocol

Sistema operacional acadêmico **pessoal**, **local** e **determinístico**: organiza a faculdade, calcula o que você precisa tirar, monta **um único** cronograma realista com o tempo que você realmente tem, e acompanha o que você **comprovadamente** aprendeu — não apenas o que leu.

> Princípio de projeto: *"Prefiro uma plataforma menor, inteligente e realmente funcional a uma aplicação gigantesca composta por funcionalidades falsas."*
> Cada funcionalidade tem um status honesto na [matriz](#matriz-de-funcionalidades) — e a mesma matriz aparece dentro do app em **Configurações → Funcionalidades**.

---

## 1. Como executar

Não há instalação, servidor nem conta.

| Forma | Como |
|---|---|
| **Artefato do Claude** (recomendado) | Abra o link do artefato no Claude. Os dados ficam **salvos na sua conta**, numa área privada só sua, e abrem em qualquer aparelho com a mesma conta. Arquivos da biblioteca, downloads e IA (pela sua conta, sem chave de API) funcionam lá dentro. |
| **Arquivo único** | Baixe `athena/athena.html` e dê dois cliques (tudo embutido; gere de novo com `npm run bundle`). |
| **Direto no computador** | Abra `athena/index.html` no navegador (Chrome, Edge, Firefox ou Safari atuais). |
| **Servidor local** (recomendado para o pdf.js) | Na pasta `athena/`: `python3 -m http.server 8000` → abra `http://localhost:8000` |
| **GitHub Pages** | Publique o repositório; o app fica em `https://<usuário>.github.io/<repositório>/athena/` |

- Os dados ficam **somente neste navegador** (IndexedDB). Outro navegador/computador = outro banco. Por isso existe backup.
- Fontes do Google e o pdf.js são carregados da internet quando há conexão; **sem conexão o app funciona inteiro**, só com fonte do sistema e sem extração de texto de PDF.

## 2. Primeiro uso — cadastrando seus dados

A plataforma **começa vazia**. Nada é inventado.

1. **Entrevista inicial** (abre sozinha): perfil, rotina, compromissos fixos, disciplinas e como você aprende. Pode **pular** etapas e **continuar depois** — cada etapa é salva na hora.
2. **Faculdade → Disciplinas**: nome, professor(a), forma de avaliação (cumulativa, ponderada, aritmética, recuperação), média mínima, sua meta, horários de aula e conteúdo programático (que pode virar a lista de assuntos, com hierarquia `1.` / `1.1`).
3. **Faculdade → Avaliações**: data, valor, peso, assuntos que caem → **✨ GERAR MINHA PREPARAÇÃO COMPLETA**. A Athena calcula a viabilidade (*viável / margem reduzida / parcial / crítico*) e monta o cronograma.
4. **Planejamento → Rotina**: horário de acordar/dormir, limite diário, blocos de foco/pausa, janelas por dia da semana, dias de folga. **Compromissos**: estágio, trabalho, refeições (fixos, flexíveis ou protegidos).
5. Registre notas quando saírem (**Registrar nota**): a calculadora atualiza o quanto falta para aprovação e para a meta.

## 3. Uso diário

- **Hoje** → **▶ Estudar agora** abre a próxima tarefa com objetivo e critério de conclusão. "**Não consigo começar**" quebra a tarefa em microetapas.
- **Estudar → Sessão**: Pomodoro real (foco/pausa, pausar, registrar interrupção). No fim, o **check-in**: concluída, parcial (o que faltou vira tarefa residual), não realizada, reagendar, dispensar, aguardando material.
- **Recordação ativa** e **explicação oral** (autoavaliada por 5 critérios — a Athena não grava nem analisa voz) viram evidências de domínio.
- **Ainda não entendi** → troca o método, agenda recordação e verifica pré-requisitos fracos.
- **Praticar**: banco de questões **reais** (com fonte obrigatória) separado do **Laboratório** (autorais/IA, sempre rotuladas); confiança declarada (certeza / dúvida / eliminação / chute) → acerto **bruto** × **seguro**; simulados; flashcards; caderno de erros; pegadinhas; chefões.
- **Preparação**: auditoria por avaliação, classificação **A–F** (ou *ainda não avaliada*), lista de pendências com ação, plano corretivo, Operação Nota Máxima, revisão de véspera.
- **Preciso adaptar meu dia** (energia, tempo restante, imprevisto) e **Reorganizar meus estudos** recalculam o plano **sem retirar XP**.

## 4. Recalcular o cronograma

O replanejamento é automático quando você cadastra/edita avaliações, assuntos, compromissos, rotina, faz check-in ou adapta o dia, e ao abrir o app com tarefas vencidas. Manualmente: **Planejamento → Reorganizar meus estudos**.

- **🔒 Bloquear** uma tarefa: o replanejamento não a move.
- **↶ Desfazer** / **Versões**: as últimas 15 versões do cronograma podem ser restauradas.
- **Modo emergência**: automático quando não há tempo nem para a cobertura essencial; também pode ser ligado manualmente por avaliação em Planejamento. Continua existindo **um único** cronograma.

## 5. Alterar parâmetros

**Configurações → Parâmetros** (botão para restaurar os padrões):

| Parâmetro | Padrão |
|---|---|
| Pesos de prioridade | urgência 25 · lacuna 20 · relevância 15 · necessidade de nota 15 · dificuldade 10 · dependência 10 · revisão 5 |
| Pesos de domínio | questões 35 · recordação 25 · retenção 20 · oral 10 · autoavaliação 10 |
| Pesos da classificação A–F | domínio 40 · cobertura 20 · aplicação 20 · retenção 10 · recuperação 10 |
| XP | bloco 10 · missão 20 · recordação 15 · revisão 15 · recuperação 20 · comprovação 30 · desafio 40 · chefão 100 |
| Revisões espaçadas | 0, 1, 3, 7, 15, 30 dias |
| Tempos fixos por assunto | curto / médio / longo × aprender, praticar, corrigir, revisar, comprovar |
| Outros | amostra mínima de evidências 5 · meta 95% · vitória no chefão 80% · aumento por estagnação 35% · revisão de véspera 80 min |

Os pesos são **hipóteses configuráveis**, não verdades científicas. Mudanças replanejam o cronograma.

## 6. Backup, restauração e exportações

**Configurações → Dados**

- **Backup (dados)**: um `.json` com todo o estado. **Backup completo**: inclui os arquivos da biblioteca (em base64, pode ficar grande).
- **Restaurar**: o arquivo é **validado** antes de qualquer alteração; versões antigas são **migradas**; referências quebradas são **reparadas**. Arquivo inválido → nada é alterado.
- **Exportar**: XLSX (planilha completa), PDF e DOCX (relatório), CSV (tarefas). Também há exportações do cronograma, da lista de pendências, do edital verticalizado e dos flashcards (Anki TSV / CSV).
- **Armazenamento persistente**: botão para pedir ao navegador que não apague os dados sob pressão de espaço.
- **Apagar tudo**: exige confirmação.

## 7. Integrações opcionais

### Inteligência artificial (geração de questões) — *DEPENDENTE DE CONFIGURAÇÃO*
**Configurações → IA**: cole sua chave da API da Anthropic, marque o **consentimento** e **ative**.
- A chave fica na **sessão** do navegador (some ao fechar a aba) ou, se você marcar "lembrar", no armazenamento local deste navegador. Nunca entra em backups nem exportações.
- Usa o SDK oficial (`@anthropic-ai/sdk`, carregado sob demanda), modelo configurável na própria tela, saída em JSON validado por esquema e *fallback* de servidor habilitado.
- O texto do material é enviado como **dado** (nunca como instrução). As questões geradas vão para o **Laboratório**, rotuladas como "IA", e devem ser revisadas. **Nunca** são marcadas como reais.
- Sem chave, nada finge funcionar: o botão explica o que falta.

### Extração de texto de PDF — *DEPENDENTE DE CONFIGURAÇÃO*
Usa o pdf.js (baixado da internet na primeira vez). Funciona só com PDFs que têm **texto digital**. **OCR não está implementado**: PDFs escaneados e imagens ficam guardados e podem ser vinculados manualmente a assuntos e páginas.

## 8. Demonstração

**Configurações → Dados → Ver demonstração** (ou na entrevista inicial). Abre um **banco separado** (`athena-demo`) com dados fictícios, construídos passando pelos próprios motores (planejador, check-in, questões). Uma faixa no topo indica o modo. Sair da demonstração volta aos seus dados, intactos.

## 9. Testes

```bash
cd athena
npm test          # núcleo determinístico (Node ≥ 18, sem dependências)
npm run smoke     # navegador real (Chromium via Playwright; requer o pacote "playwright")
npm run matrix    # imprime a matriz de funcionalidades em Markdown
npm run artifact-test  # modo artefato, com imitação local das capacidades do Claude (Playwright)
```

**Resultados da última execução:**

- `npm test`: **72 testes, 72 passando, 0 falhas** — inclui os 15 cenários do planejador (T1–T15, + T9b, emergência, bloqueio, versões, adaptar o dia, disponibilidade 180 → 160), rigor (domínio, chute, 95%, A–F, auditoria), gamificação (XP único, sem punições, chefão) e dados (backup, validação, migração, exportações, importação, memória, demonstração).
- `npm run smoke`: **99 verificações, 99 passando** — entrevista com salvamento parcial; cadastro de disciplina, assuntos e avaliação pela interface; geração da preparação; sessão iniciada/encerrada; upload de arquivo; dados mantidos após recarregar; **35 telas × 2 configurações** (1280 px claro e 390 px escuro) sem erros de console e sem estouro horizontal; exportação PDF; demonstração separada; prática, chefão, simulado, flashcard, check-in, adaptar o dia, desfazer, "Ainda não entendi", XLSX, backup → restauração validada e rejeição de backup inválido.

## 10. Arquitetura

```
athena/
├── index.html            # carrega tudo (scripts clássicos: funciona em file:// e GitHub Pages)
├── css/athena.css        # tema pastel original, claro/escuro, responsivo, movimento reduzido
├── js/core/              # NÚCLEO DETERMINÍSTICO — sem DOM, testado no Node
│   ├── util · model (estado, validação, migrações, integridade)
│   ├── grades · availability · priority · planner (motor de planejamento)
│   ├── mastery · review · questions · learning · excellence (aprendizagem e comprovação)
│   ├── memory (o que a Athena sabe sobre você) · gamification · actions (casos de uso)
│   ├── exporters (CSV/TSV/XLSX/DOCX/PDF gerados à mão) · docs (análise de texto)
│   └── features (matriz) · demo (dados fictícios)
├── js/app/               # interface: db (IndexedDB), ui, main (rotas, commit), ai, views/*
├── tests/                # node:test + browser-smoke.js (Playwright)
└── tools/matrix.js
```

Todo cálculo (notas, disponibilidade, prioridade, viabilidade, domínio, classificação, XP) é **determinístico** e acontece no núcleo; a IA nunca participa desses cálculos.

## 11. Limitações conhecidas

- Fora do Claude, os dados ficam presos ao navegador → faça backups. Como artefato, ficam na sua conta; se o mesmo artefato estiver aberto em dois aparelhos ao mesmo tempo, vale o último salvamento.
- O planejador é **heurístico** (prazos mais cedo primeiro, guloso), não um otimizador exato.
- OCR não implementado; extração de PDF só com texto digital e com conexão na primeira vez.
- Explicação oral é **autoavaliada**: não há gravação nem análise de voz.
- Projeções do painel só aparecem com ≥ 3 semanas com ≥ 5 questões cada; são lineares simples.
- PDF exportado usa Helvetica (caracteres fora do Latin-1 são substituídos).
- O cronômetro depende da aba aberta (não há notificações externas, por decisão de projeto).
- No calendário semanal em telas médias, os blocos ficam estreitos; o detalhe completo está na visão **Dia** e em **Planejamento**.

## Matriz de funcionalidades

Gerada de `js/core/features.js` (`npm run matrix`). Status: **FUNCIONAL** · **DEPENDENTE DE CONFIGURAÇÃO** · **DEMONSTRAÇÃO** · **NÃO IMPLEMENTADA**.

| Funcionalidade | Status | Arquivos | Dependências | Testes | Limitações |
|---|---|---|---|---|---|
| Persistência local (IndexedDB) com reserva em localStorage | FUNCIONAL | js/app/db.js | Navegador com IndexedDB | browser-smoke (recarregar mantém dados) | Fora do Claude, os dados ficam só neste navegador. |
| Artefato do Claude: dados salvos na sua conta (área privada), arquivos, downloads e IA pela sua conta | FUNCIONAL | js/app/host.js, js/app/db.js | Abrir como artefato no Claude (com login) | artifact-smoke (salvar, recarregar, estado grande em pedaços, arquivos, downloads, IA, falha sem sobrescrever) | Último salvamento vence se o mesmo artefato estiver aberto em dois aparelhos ao mesmo tempo. |
| Backup, importação, restauração, validação e migrações | FUNCIONAL | js/core/model.js, js/app/views/config.js | — | game-data.test.js (validação, migração, integridade) | Backup com arquivos pode ficar grande (arquivos em base64). |
| Cadastro acadêmico (semestres, disciplinas, professores, avaliações, assuntos/subassuntos) | FUNCIONAL | js/app/views/shared.js, faculdade.js | — | browser-smoke (cadastro pela interface) | Perfil de professor é manual; não há análise automática de provas anteriores (por escolha). |
| Calculadora de notas (acumulativa, ponderada, aritmética, recuperação) e indicadores de risco | FUNCIONAL | js/core/grades.js | — | game-data.test.js (61,5 + 30 restantes → 8,5 / 28,5; ponderada; aritmética; recuperação) | Arredondamento só se você configurar. |
| Calendário próprio (dia, semana, mês, filtro por disciplina) e compromissos fixos/flexíveis/protegidos | FUNCIONAL | js/app/views/hoje.js, planejamento.js, js/core/availability.js | — | planner.test.js (disponibilidade líquida 180 → 160) | Sem integração com calendários externos (por escolha). |
| Motor de planejamento (prioridade, viabilidade, profundidade em 3 níveis, restrições rígidas) | FUNCIONAL | js/core/planner.js, priority.js | — | planner.test.js (15 cenários + validação de restrições) | Heurístico (guloso com prazos mais cedo primeiro), não otimizador exato. |
| Cronograma único com versões, desfazer e bloqueios | FUNCIONAL | js/core/planner.js, planejamento.js | — | planner.test.js | Guarda as últimas 15 versões. |
| Replanejamento automático, "Reorganizar meus estudos", modo emergência, "Preciso adaptar meu dia" | FUNCIONAL | js/core/planner.js, actions.js | — | planner.test.js | — |
| Central de pendências e tarefas residuais | FUNCIONAL | planejamento.js, js/core/actions.js | — | planner.test.js (T3 atrasadas, T11 residual) | — |
| Estudar agora: Pomodoro funcional, microetapas ("não consigo começar"), check-in | FUNCIONAL | estudar.js, js/core/actions.js | — | browser-smoke (sessão iniciada e encerrada) | O cronômetro depende da aba aberta para avisos visuais (sem notificações externas, por escolha). |
| Recordação ativa e explicação oral (autoavaliada por critérios) | FUNCIONAL | estudar.js | — | ui-core.test.js (evidência oral e de recordação) | A Athena não grava nem analisa voz. |
| "Ainda não entendi" com troca de método e verificação de pré-requisitos | FUNCIONAL | js/core/actions.js, learning.js | — | ui-core.test.js (nova abordagem + pré-requisitos) | — |
| Biblioteca: armazenamento de PDFs, imagens, textos, links e anotações | FUNCIONAL | estudar.js, js/app/db.js | Cota de armazenamento do navegador | browser-smoke (upload de arquivo) | — |
| Extração de texto de PDF e proposta de assuntos com páginas | DEPENDENTE DE CONFIGURAÇÃO | estudar.js, js/core/docs.js | Conexão para baixar o pdf.js (1ª vez) | game-data.test.js (análise de documentos) | Somente PDFs com texto digital; propostas exigem confirmação. |
| OCR de PDFs escaneados e imagens | NÃO IMPLEMENTADA | — | — | — | Arquivos ficam guardados e podem ser vinculados manualmente. |
| Edital verticalizado e trilhas de aprendizagem | FUNCIONAL | estudar.js | — | browser-smoke (tela renderiza sem erros) | — |
| Banco de questões reais (fonte obrigatória, verificação, importação CSV/TSV, duplicidade) | FUNCIONAL | praticar.js, js/core/questions.js | — | rigor.test.js (fonte obrigatória) e game-data.test.js (importação CSV) | A Athena não fornece questões reais: você cadastra ou importa. |
| Laboratório de aprendizagem (questões autorais, separadas das reais) | FUNCIONAL | praticar.js | — | rigor.test.js (rótulos de origem) | — |
| Geração de questões com IA | DEPENDENTE DE CONFIGURAÇÃO | js/app/ai.js | No artefato: sua conta do Claude + consentimento. Fora dele: chave de API da Anthropic | artifact-smoke (fluxo com IA simulada); não testado com a IA real | Questões geradas são rotuladas e devem ser revisadas. |
| Resolução com confiança declarada, acerto bruto × seguro, escalada de dificuldade, estagnação | FUNCIONAL | praticar.js, js/core/questions.js, mastery.js | — | rigor.test.js | Estagnação exige ≥ 12 tentativas. |
| Simulados por assunto (somente reais ou rotulados), com tempo opcional | FUNCIONAL | praticar.js | — | rigor.test.js ("somente reais" informa a falta) | — |
| Caderno de erros com causa provável (confirmável) | FUNCIONAL | praticar.js, js/core/questions.js | — | rigor.test.js | Causa é inferida por regras e marcada como provável. |
| Flashcards com revisão espaçada e exportação Anki (TSV) e CSV | FUNCIONAL | praticar.js, js/core/review.js | — | game-data.test.js (flashcards e exportações) | — |
| Domínio por evidências (pesos 35/25/20/10/10), critérios da meta de 95%, faixas de nível | FUNCIONAL | js/core/mastery.js | — | rigor.test.js | Pesos são hipóteses configuráveis, não verdades científicas. |
| Mapa de conhecimentos interativo e vulnerabilidades | FUNCIONAL | conhecimento.js | — | browser-smoke (tela renderiza sem erros) | — |
| Auditoria automática, classificação A–F, lista de pendências, plano corretivo, Operação Nota Máxima | FUNCIONAL | js/core/excellence.js, preparacao.js | — | rigor.test.js (A exige critérios; sem dados ≠ F) | Classificação interna; não prevê a nota da faculdade. |
| Painel de desempenho e projeções (só com dados suficientes) | FUNCIONAL | preparacao.js | — | browser-smoke (tela renderiza sem erros) | Projeção linear simples; exige 3 semanas com ≥ 5 questões. |
| "O que a Athena sabe sobre mim" (declarado, observado, inferido, hipótese; corrigir/excluir) | FUNCIONAL | js/core/memory.js, config.js | — | game-data.test.js (memória) | — |
| XP com chaves únicas, níveis, missões, desafios, chefões (6 fases), conquistas, biblioteca de recompensas | FUNCIONAL | js/core/gamification.js, conquistas.js | — | game-data.test.js e ui-core.test.js (XP de recuperação) | XP nunca é retirado. |
| Exportações reais PDF, DOCX, XLSX, CSV, TSV, JSON | FUNCIONAL | js/core/exporters.js | — | game-data.test.js (CSV, TSV, XLSX, DOCX, PDF bem-formados) | PDF com fonte Helvetica (caracteres fora do Latin-1 são substituídos). |
| Modo claro/escuro, redução de movimento, responsividade (celular, tablet, desktop) | FUNCIONAL | css/athena.css | — | browser-smoke (390 px e 1280 px, tema escuro) | — |
| Ambiente de demonstração separado com dados fictícios | DEMONSTRAÇÃO | js/core/demo.js | — | ui-core.test.js (demo válida, separada e rotulada) | Banco de dados separado; nunca mistura com os seus dados. |
| Integrações externas, sincronização em nuvem, notificações, rankings, multiusuário, tutor/chatbot | NÃO IMPLEMENTADA | — | — | — | Excluídas por decisão de projeto (você pediu que não existissem). |
