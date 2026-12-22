<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Brazilian in Action

Aplicativo React + Vite + TypeScript com API Node/Express, publicado no Render. O codigo-fonte e mantido no GitHub.

## Integracoes Jev

O Jev da TypeSafe e usado no Brazilian Space para avaliar publicacoes e respostas, e pode ser solicitado pelo CEO no painel de Feedback para sugerir assunto e prioridade. A triagem do feedback e opcional, nao bloqueia envios e requer `TYPESAFE_API_KEY` no servidor. Os lembretes diarios do Brazilian Anki usam uma rotacao local de mensagens pre-escritas, sem depender de IA.

## Dictionary Action

As traducoes incluem dados adaptados do Wikcionário e Wiktionary via Kaikki.org, e do [Vocabulary Dataset v0.1.0](https://github.com/pedro-fs-garcia/vocabulary-dataset/releases/tag/v0.1.0), sob [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Veja as [atribuicoes e licencas das fontes](https://github.com/pedro-fs-garcia/vocabulary-dataset/blob/v0.1.0/ATTRIBUTION.md). Os dados foram filtrados para pares ingles-portugues, normalizados e divididos por letra; nao incluem os dados de frequencia ou frases do Vocabulary Dataset. O usuario recebe arquivos estaticos do proprio site, sem consulta ao banco e sem tokens de IA. Os arquivos sao carregados sob demanda; uma primeira busca exige acesso ao site, e o acesso offline nao e garantido.

O cartao pode apresentar uma definicao em portugues da traducao, extraida do Wikcionário. E escolhida a primeira definicao disponivel, priorizando substantivos, depois verbos, adjetivos e adverbios, e a classe selecionada e exibida. Ela descreve a palavra portuguesa e nao necessariamente o sentido pretendido do termo ingles; quando a fonte nao traz definicao, o cartao nao a inventa.

Para recriar os arquivos estaticos, baixe os dumps pt e en indicados no [pinned-dump.toml](https://github.com/pedro-fs-garcia/vocabulary-dataset/blob/v0.1.0/pinned-dump.toml), extraia `en/sense-translations.json` do arquivo `vocabulary-dataset-0.1.0-en.zip` da mesma release e execute `node scripts/process-kaikki.js <pt.jsonl.gz> <en.jsonl.gz> <sense-translations.json>`. Para atualizar apenas as definicoes a partir dos indices ja existentes, execute `node scripts/process-kaikki.js --definitions-only <pt.jsonl.gz>`. O script verifica os hashes dos dados antes de gerar os arquivos.

As classes gramaticais, formas e transcricoes americanas identificadas na fonte tambem sao servidas localmente; sua disponibilidade varia por palavra. Para recriar esses dados apos os indices de traducao, execute `node scripts/process-dictionary-usage.js <en.jsonl.gz>`.

Um botao opcional consulta a [Free Dictionary API](https://dictionaryapi.dev/) para definicoes e audio. Ele envia a palavra selecionada ao servico externo somente quando acionado; o resultado e armazenado no navegador para ate 100 palavras. A disponibilidade do servico, as licencas individuais e o consumo de banda estao sujeitos aos respectivos provedores.

## Publicacao automatica

- Cada push em `main` executa `.github/workflows/deploy-pages.yml` para validar TypeScript, testes e build; esse workflow nao publica no GitHub Pages.
- O `render.yaml` configura o servico `brazilianinaction` para publicar cada commit da branch `main`, sem aguardar verificacoes do GitHub Actions.
- O endereco oficial do aplicativo e https://brazilian-in-action-i036.onrender.com/.
- O servico Render precisa permanecer conectado ao repositorio `imandreaugusto/quaseoficial`, branch `main`, e sincronizado com o `render.yaml`. As credenciais da API ficam nas variaveis de ambiente do Render. Nunca versione arquivos `.env`.

Se um deploy falhar, consulte os eventos e logs do servico no Render. As verificacoes do GitHub Actions sao independentes e nao bloqueiam a publicacao no Render.

## Salvamento automatico entre dispositivos

Para habilitar a sincronizacao global de aulas, biblioteca do Coffee & Read/Brazilian Music e progresso individual dos alunos, execute uma vez o script [`supabase/enable_platform_autosave.sql`](./supabase/enable_platform_autosave.sql) no SQL Editor do projeto Supabase. As alteracoes do conteudo compartilhado ficam restritas aos administradores autorizados, com excecao da biblioteca Brazilian Music, que assinantes ativos podem adicionar e editar; a exclusao continua restrita aos administradores.

Se a configuracao de salvamento ou de acesso pago ja foi aplicada, execute tambem [`supabase/allow_subscribers_manage_youtube_library.sql`](./supabase/allow_subscribers_manage_youtube_library.sql) no SQL Editor para liberar a escrita de assinantes ativos somente na biblioteca Brazilian Music.

Para salvar as preferencias individuais dos alunos (sons, fundo, leitura e acessibilidade) entre dispositivos, execute tambem [`supabase/student_preferences.sql`](./supabase/student_preferences.sql) no SQL Editor do Supabase. As preferencias ficam no registro de progresso do proprio aluno, sob a mesma politica de acesso individual.

Antes de abrir a plataforma para alunos, execute [`supabase/enforce_paid_access.sql`](./supabase/enforce_paid_access.sql) no SQL Editor do Supabase. Ele aplica a verificacao de assinatura ativa e nao expirada no banco para conteudo compartilhado e recursos do Brazilian Friends. O servidor tambem exige uma sessao Supabase verificada e confirma a assinatura no banco em todas as APIs privadas; pagamento aprovado ou cupom resgatado sao os unicos meios de ativacao para alunos.

O checkout Pix depende tambem das funcoes de cadastro, resgate de cupom e ativacao de pagamento definidas em [`supabase/google_checkout_security.sql`](./supabase/google_checkout_security.sql). Execute esse script uma vez no SQL Editor antes de habilitar cobrancas. Uma cobranca aprovada adiciona 30 dias a partir do vencimento atual se o acesso ainda estiver ativo, ou a partir do momento do pagamento se ja tiver vencido; notificacoes repetidas da mesma cobranca nao adicionam dias novamente. Renovacoes continuam vinculadas ao perfil da mesma conta.

Para permitir que o CEO altere status ou conceda dias pelo painel, execute tambem [`supabase/admin_manage_subscription.sql`](./supabase/admin_manage_subscription.sql) uma vez no SQL Editor. A funcao e acessivel somente ao servidor com Service Role; as alteracoes atualizam juntas a assinatura e o perfil do mesmo aluno.

No painel CEO > Assinantes, a liberacao manual permite informar o e-mail exato de uma conta de aluno ja cadastrada e, apos confirmacao, adicionar 30 dias a assinatura. Confira o pagamento no provedor antes de confirmar. A funcao SQL acima precisa estar instalada; se a API retornar erro ao salvar, verifique os logs do Render e a instalacao da funcao no Supabase. A busca tambem inclui assinantes pendentes e expirados.

No painel da AbacatePay, cadastre a URL exibida em CEO > Pagamentos e Supabase, escolha o evento `transparent.completed` e configure um secret igual ao valor de `ABACATEPAY_WEBHOOK_SECRET` no Render. O servidor valida o secret da URL e a assinatura HMAC da AbacatePay. A chave publica oficial de assinatura HMAC esta incluida como padrao; `ABACATEPAY_WEBHOOK_HMAC_KEY` e um override opcional caso a AbacatePay altere essa chave. Nunca coloque a chave privada da API no frontend.

As bibliotecas do Coffee & Read e Brazilian Music atualizam os usuarios conectados em tempo real. Para habilitar os eventos instantaneos do Supabase, execute tambem [`supabase/shared_content_realtime.sql`](./supabase/shared_content_realtime.sql) no SQL Editor. Se a publicacao Realtime ainda nao estiver habilitada, o aplicativo verifica atualizacoes periodicamente como alternativa.

Para receber feedback dos alunos, execute tambem [`supabase/enable_student_feedback.sql`](./supabase/enable_student_feedback.sql) no SQL Editor. Cada aluno pode ver apenas seus proprios envios; a leitura geral e as respostas ficam restritas aos administradores autorizados. Uma nova resposta tambem gera uma notificacao push nos dispositivos em que o aluno ativou as notificacoes.

Para atualizar os cupons de degustacao para dois dias e limitar cada conta a um unico resgate, execute [`supabase/trial_coupon_two_day_single_use.sql`](./supabase/trial_coupon_two_day_single_use.sql) no SQL Editor.

Para oferecer 48 horas gratuitas a novos alunos, execute uma vez [`supabase/automatic_48_hour_trial.sql`](./supabase/automatic_48_hour_trial.sql) no SQL Editor do Supabase. A ativacao exige e-mail confirmado, e cada conta pode usar o teste uma unica vez; nao ha cobranca automatica.

Para habilitar o perfil persistente solicitado aos assinantes, execute uma vez [`supabase/student_onboarding_profile.sql`](./supabase/student_onboarding_profile.sql) no SQL Editor do Supabase.

Para habilitar o ranking semanal dos jogos, execute uma vez [`supabase/brazilian_games.sql`](./supabase/brazilian_games.sql) no SQL Editor do Supabase. O script cria a tabela de pontuacoes e a funcao usada para calcular o ranking; sem essa instalacao, os jogos continuam funcionando, mas as pontuacoes nao podem ser sincronizadas.

Para instalações existentes, execute novamente esse script antes de publicar os quatro novos jogos: ele atualiza a lista de identificadores aceitos sem apagar as pontuações. O ranking soma as partidas de domingo a sábado no horário de São Paulo e exibe os quatro primeiros e a posição do próprio aluno. As partidas são validadas no navegador e o servidor limita a pontuação por jogo; isso não impede toda manipulação do placar.

O card de compartilhamento dos três primeiros usa uma foto ilustrativa da Biblioteca Widener, Harvard, de [Pascal Bernardon no Unsplash](https://unsplash.com/photos/people-standing-in-front-of-white-concrete-building-during-daytime-dLifkLvc5t8), sob a [licença do Unsplash](https://unsplash.com/license). A Brazilian in Action não é afiliada à Universidade de Harvard.

Para habilitar as notificacoes push, execute [`supabase/brazilian_friends_push_notifications.sql`](./supabase/brazilian_friends_push_notifications.sql) e configure `WEB_PUSH_PUBLIC_KEY` e `WEB_PUSH_PRIVATE_KEY` nas variaveis do Render. Gere o par uma vez com `npx web-push generate-vapid-keys`; mantenha a chave privada somente no Render. Cada usuario precisa permitir as notificacoes pelo botao global da plataforma. As mensagens privadas e os avisos publicados pelo CEO sao enviados aos dispositivos inscritos. No iPhone/iPad, Web Push requer adicionar o site a Tela de Inicio e permitir notificacoes; o som e a vibracao dependem das configuracoes do sistema. A presenca do Brazilian Friends permanece ativa enquanto a conta estiver usando qualquer modulo da plataforma.

Para habilitar os lembretes diarios do Brazilian Anki ao meio-dia (horario de Sao Paulo), execute [`supabase/daily_student_reminders.sql`](./supabase/daily_student_reminders.sql) se a tabela de controle ainda nao existir e crie no Supabase Vault o segredo `bia_daily_reminder_cron_secret`. Use o mesmo valor desse segredo na variavel `DAILY_REMINDER_CRON_SECRET` do servico web no Render. O servico tambem precisa ter as chaves Web Push configuradas. Depois de publicar o endpoint, execute [`supabase/schedule_daily_student_reminders.sql`](./supabase/schedule_daily_student_reminders.sql) no SQL Editor. O Supabase Cron chama o aplicativo diariamente as 15h UTC (12h em Sao Paulo), sem precisar de um servico Cron pago no Render. O script substitui o job `bia-daily-student-reminders`; execute-o novamente no SQL Editor para aplicar ou corrigir o horario. O lembrete usa 15 mensagens pre-escritas e nao depende de IA. Assinantes ativos recebem a notificacao somente se tiverem push habilitado e mantiverem os lembretes diarios ativos em Minhas configuracoes. O uso continua sujeito aos limites do plano Supabase.

Para convites individuais de videochamada, execute [`supabase/brazilian_friends_video_calls.sql`](./supabase/brazilian_friends_video_calls.sql). As chamadas sao incorporadas pelo Jitsi Meet publico (`meet.jit.si`); o aplicativo guarda somente convites temporarios, nao armazena nem grava audio/video. O uso do servico publico depende dos termos, capacidade e disponibilidade do Jitsi, e os participantes continuam usando sua propria conexao de internet. Nao inclua informacoes sensiveis em chamadas publicas.

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/59b8462e-dee5-415b-8b64-f1b0b5b36b78

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`
