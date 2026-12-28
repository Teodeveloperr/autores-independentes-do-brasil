# Guia de operação

Para quem mantém o sistema no dia a dia: publicar, trocar chaves, encerrar ofertas, entender e resolver erros.

## Regras de ouro

1. **O banco local costuma ser o de produção.** Se o seu `.env.local` aponta para o banco de produção, tudo que você grava
   localmente é gravado em produção. Use só registros de teste (e-mails `@example.invalid`) e apague-os ao final.
2. **Nunca chame `/api/cron/*` ou o webhook da Asaas apontando para produção a partir da sua máquina.** O cron faz repasses
   (Pix) de verdade; o webhook ativa planos e libera e-books.
3. **Dinheiro: simular antes, aplicar depois** (ver [Corrigindo dados em produção](#corrigindo-dados-em-produção)).
4. **Nunca coloque chaves em arquivo versionado nem em mensagem.** `.env.example` só tem nomes.

## Publicar (deploy)

- O deploy é **automático**: um `git push` na branch `main` do repositório `Teodeveloperr/autores-independentes-do-brasil`
  dispara o build na Vercel (projeto `autores-independentes-do-brasil`).
- O build é `prisma generate && prisma migrate deploy && next build`. Se o build falhar, a Vercel **mantém a versão anterior no ar**.
- Antes de fazer push: `npx tsc --noEmit` deve passar. `next build` local só funciona em drive NTFS (ver `README.md`).
- Páginas dinâmicas: um deploy novo vale na hora, mas **o navegador de quem já está no site pode precisar de Ctrl+F5**.

## Migrações do banco

Cada pasta em `prisma/migrations/` é aplicada **uma vez**, na ordem, pelo `prisma migrate deploy` do build.

1. Faça a migração **aditiva** (nova coluna com valor padrão, nova tabela). Evite renomear/apagar o que o código antigo ainda usa:
   durante o deploy, o código antigo e o banco novo convivem por alguns instantes.
2. Escreva o SQL em `prisma/migrations/<número>_<nome>/migration.sql` e atualize `schema.prisma`.
3. **Aplicar em produção exige autorização explícita** de quem responde pelo sistema. Como o build aplica sozinho, uma
   migração commitada já é uma migração em produção.
4. Não há "desfazer" automático: reverter é uma nova migração.

## Variáveis de ambiente e chaves

Lista completa e função de cada uma: [`.env.example`](../.env.example). Configure em **Vercel → Project → Settings →
Environment Variables** (Production e Preview).

| Chave | Onde obter | Cuidado ao trocar |
|---|---|---|
| `AUTH_SECRET` | `openssl rand -base64 32` | derruba **todas** as sessões abertas de autor e admin |
| `ASAAS_API_KEY` | Asaas → Integrações → API | trocar na Vercel e fazer redeploy |
| `ASAAS_WEBHOOK_TOKEN` | gerado por nós | o **mesmo valor** na Vercel e no webhook da Asaas, senão todo webhook é recusado (401) |
| `CRON_SECRET` | gerado por nós | a Vercel usa esta variável ao chamar os crons |
| `RESEND_API_KEY` | resend.com | o domínio de envio precisa estar verificado |
| `BLOB_READ_WRITE_TOKEN` e `EBOOKS_READ_WRITE_TOKEN` | Vercel → Storage | veja o aviso abaixo |

### Vercel Blob: dois stores

Há **dois stores** do Blob: o **público** (capas e fotos) e o **privado** `ebooks` (páginas dos e-books).

- O store privado é conectado ao projeto com o **prefixo `EBOOKS`** (`EBOOKS_READ_WRITE_TOKEN`, `EBOOKS_STORE_ID`...).
  **Não** reconecte o store privado com os nomes padrão (`BLOB_STORE_ID`, `BLOB_READ_WRITE_TOKEN`): o SDK passaria a usar o
  store privado em **todas** as chamadas e o envio de capas e fotos quebraria.
- No código dos e-books, **toda** chamada ao Blob passa `token: EBOOKS_READ_WRITE_TOKEN` explicitamente (`lib/ebookStorage.ts`).
- Trocar `BLOB_READ_WRITE_TOKEN` por engano derruba o upload de capas e fotos: faça com calma e teste o envio de uma imagem.

## Asaas: o webhook

Cadastre **um** webhook em Asaas → Integrações → Webhooks:

- **URL**: `https://autoresdobrasil.com.br/api/webhooks/asaas`
- **Token de autenticação**: o valor de `ASAAS_WEBHOOK_TOKEN`
- **Eventos**: marque **todos** os que estão na tabela de [fluxos-de-dinheiro.md](fluxos-de-dinheiro.md#7-eventos-da-asaas-que-o-sistema-trata).
  Sem `PAYMENT_REFUNDED` e `PAYMENT_CHARGEBACK_REQUESTED`, **estornos não revogam o e-book**.

### Avisos para a equipe (aba "Avisos" do admin)

O site grava avisos em `AvisoAdmin` (`lib/avisosAdmin.ts`) e a aba **🔔 Avisos** do admin mostra os não lidos com contador vermelho:

- **Pagamento sem registro** (e-mail + painel): a Asaas avisou um pagamento que não achou conta, cadastro pendente, contrato nem pedido. O aviso traz o código `pay_...` e o cliente na Asaas.
- **Cadastro não concluído** (e-mail + painel): pagamento ou Pix Automático ativado, mas o e-mail já pertence a outra conta e o cadastro não virou conta.
- **Conta excluída** (só painel): a própria autora excluiu a conta pelo painel; o aviso guarda nome, e-mail, plano e se havia cobrança recorrente ativa.

O e-mail vai para `EMAIL_CONTATO`. Cada fato avisa uma vez só (campo `chave`). Exclusões feitas pelo admin não geram aviso.

## O que fazer quando...

| Situação | O que fazer |
|---|---|
| Repasse ao autor com erro "Autor sem chave Pix cadastrada" | peça ao autor para cadastrar a chave em **Painel → Configurações**; o cron tenta de novo sozinho |
| Repasse do parceiro com erro "Chave Pix do parceiro não configurada" | cadastre em **Admin → Configurações**; sai no próximo cron |
| Pagamento aparece na Asaas e não no sistema | **Admin → Receita → "Reconciliar com a Asaas"** lista o que falta; assinaturas faltantes podem ser registradas ali |
| Valor líquido faltando ou desatualizado | **Admin → Receita → "Atualizar valores líquidos e disponibilidade"** |
| Autor pagou e o plano não ativou | confira se os eventos do webhook estão marcados e se o webhook não está recusando (401); o Pix Automático se corrige no primeiro pagamento recebido |
| Todos os webhooks voltam 401 | `ASAAS_WEBHOOK_TOKEN` diferente entre a Vercel e a Asaas, ou ausente |
| E-book preso em "processando" | o autor fechou a página no meio do envio: ele deve **Enviar PDF** de novo (o sistema apaga os restos da tentativa) |
| Leitor diz que não recebeu o e-mail de acesso | **Admin → E-books → Reenviar e-mail de acesso** (gera link novo) |
| Suspeita de compartilhamento ou vazamento de e-book | **Admin → E-books**: revogar o acesso (a marca d'água identifica o exemplar) e/ou desconectar aparelhos |
| Estorno | o pedido vira "Cancelado" e o acesso é revogado sozinho; se o repasse já tinha saído, o pedido fica com aviso em `repasseErro` e a devolução é **pedida ao autor** |
| Cadastro "preso" em pagamento | a conta só existe depois do pagamento confirmado; cadastros pendentes são apagados em 3 dias |
| Cron não rodou | Vercel → projeto → **Cron Jobs**: veja o histórico e o erro (um `401` indica `CRON_SECRET` errado) |

## Ofertas e temas sazonais

**Oferta do Premium+ (Black Friday)**: encerrada em 03/12/2026 (`PREMIUM_PLUS_DESCONTO_PERCENTUAL = 0` em `lib/plans.ts`). Para ligar de novo, use o percentual desejado e faça o deploy.
Selos, preço riscado e banner somem juntos; quem já assinou com desconto não muda.
**Nova oferta**: troque o percentual e o nome (`PREMIUM_PLUS_OFERTA_NOME`).

**Temas sazonais**: não há tema ativo. O de Halloween foi removido em 02/11/2026; o código está no histórico do Git
(commit `5fdb11e`) caso uma próxima data comemorativa queira reaproveitá-lo. Ver [arquitetura.md](arquitetura.md#temas-sazonais).

## Corrigindo dados em produção

Mexer em dados de produção é exceção. O procedimento usado até hoje (ex.: correção dos repasses do parceiro, 27/10/2026):

1. **Entenda a causa** lendo o código e os registros (somente leitura).
2. **Peça autorização explícita** de quem responde pelo sistema, dizendo exatamente o que vai mudar e quantos registros.
3. Crie uma rota **temporária**, fora do Git, com dois modos: **simular** (mostra quantos registros e de que valor para que valor,
   sem gravar) e **aplicar**. Altere **só** os campos necessários, só os registros-alvo, em **transação**.
4. **Confira a simulação**, aplique e **simule de novo**: o resultado esperado é "0 a alterar".
5. **Apague a rota temporária** e nunca a deixe em commit.

Detalhe técnico: transações interativas do Prisma têm **5 s** de limite por padrão; com muitos registros, agrupe em poucas
atualizações (`updateMany`) e passe um `timeout` maior. Uma transação que estoura o tempo é **desfeita por inteiro** (não grava nada).

## Testando com segurança

- **Dados de teste**: e-mails `@example.invalid`, nome reconhecível, e **apague tudo** depois (inclusive arquivos no Blob).
- **Asaas e Resend falsos**: aponte `ASAAS_BASE_URL` e `RESEND_BASE_URL` (esta é lida pelo próprio SDK do Resend) para um servidor local
  que imita as respostas. Assim dá para testar compra, webhook, repasse e e-mails **sem cobrar nem enviar nada de verdade**.
- **Pagamento real de teste**: use valor pequeno (Pix) e confira o repasse depois.
- **Turnstile local**: sem `TURNSTILE_SECRET_KEY` a verificação é pulada; ou use as chaves públicas de teste da Cloudflare.
- Antes de qualquer teste que grave dados, confirme **para qual banco** o `.env.local` aponta.

## Formulários com anti-robô (Cloudflare Turnstile)

**Regra:** todo formulário público usa o componente `components/TurnstileWidget.tsx` (cadastro, contrato da Bienal, kit, impressão,
prêmio). **Nunca** coloque um `<div class="cf-turnstile">` solto: o modo automático da Cloudflare só procura os campos **uma vez**,
quando o script carrega. Quem chega ao formulário clicando dentro do site (sem recarregar a página, como no botão "Participar" da
home) ficava sem widget e sem token, e o envio era recusado ("Não conseguimos carregar a verificação anti-robô"). O componente monta
o widget de forma explícita. O pop-up do e-book tem a sua própria montagem explícita (`EbookLeadPopup`).

**Roteiro antes de publicar qualquer mudança em formulário** (teste sempre os dois primeiros, foi o que faltou em 01/12/2026):
1. Abrir o **link direto** do formulário e esperar o quadradinho "Confirme que você é humano" ficar verde.
2. Chegar ao formulário **clicando pela home** (sem recarregar) e conferir que o quadradinho também aparece e fica verde.
3. Repetir numa **janela anônima** (sem extensões) e, se possível, **abrindo o link pelo navegador interno do Instagram/WhatsApp**,
   que costuma bloquear a verificação.
4. No navegador (F12, Console), conferir que não há erro vermelho da Cloudflare (`TurnstileError`).
5. Depois do deploy, olhar no painel da Cloudflare (**Turnstile → widget → Analytics**) se as verificações concluídas não caíram.

**Como saber se está quebrado:** no formulário, o campo escondido `input[name="cf-turnstile-response"]` precisa existir **dentro do
form** e, passados alguns segundos, ter valor. No prêmio, quando a verificação não carrega, a pessoa vê o aviso com o WhatsApp da
organização e o botão "Tentar de novo" (que remonta o widget sem perder os arquivos escolhidos).

**Em desenvolvimento (`localhost`) o Turnstile não valida** (a chave só vale para os domínios de produção). Para testar o envio local,
suba o `next dev` com `TURNSTILE_SECRET_KEY` e `NEXT_PUBLIC_TURNSTILE_SITE_KEY` **vazias** (no PowerShell, atribuir vazio apaga a
variável: use um `node -e` que define `process.env.X = ''` antes de iniciar o Next). Sem a chave, o servidor pula a verificação.

**Cloudflare:** o widget está na conta `Contato@autoresdobrasil.com.br`, com os domínios `autoresdobrasil.com.br` e
`www.autoresdobrasil.com.br` autorizados (o site abre pelos dois). O **DNS** do domínio está numa outra conta do Cloudflare (servidores
`dion` e `peaches`): não readicione o domínio na conta `Contato@` nem troque servidores de nomes sem combinar, para não derrubar o site e o e-mail.

## Painel do administrador (`/admin`)

Visão geral · Agenda do Coletivo · Oportunidades · Galeria · Blog · Talk Show · Chat da Comunidade · **Autores** (criar, suspender,
trocar plano, excluir) · Avaliações · **Pedidos** (só leitura) · **Receita** (saldo da Asaas, receita por mês, reconciliação,
janela do parceiro Premium+) · **Contratos** (Bienal) · **E-books** (acessos e suporte) · **Segurança** (2FA) ·
**Configurações** (chave Pix do parceiro do Premium+).

## Limpeza automática (cron `/api/cron/limpar-mensagens`, todo dia às 03:00 UTC)

Apaga dados temporários para o banco e o armazenamento não crescerem à toa: conversas do chat com mais de 7 dias, tentativas do
limitador de envios (`RateLimitAttempt`) com mais de 2 dias (a janela mais longa do sistema é de 24 h), códigos de recuperação de
senha usados ou vencidos há mais de 1 dia e os arquivos do prêmio vencidos (7 dias após o envio ou o pagamento). O cadastro de
quem se inscreveu, os leads e as visitas **não** são apagados. Os cadastros pendentes e pedidos abandonados são limpos pelo cron
`processar-pedidos`. Em 25/11/2026 o banco inteiro tinha 12,5 MB: a limpeza evita crescimento, não resolve cota de plano.

## E-book gratuito do blog (pop-up de captação)

O pop-up do blog (`components/blog/EbookLeadPopup.tsx`) pede nome, e-mail e WhatsApp, com o aceite do contato (LGPD), e libera o
**Guia do Autor Independente**. Cada pessoa vira uma linha em `LeadEbook` (pedir de novo atualiza os dados e soma em `downloads`);
a lista, a busca e o CSV estão no admin, em **Leads do e-book**.

- O PDF **não fica em `public/`**: vive no Blob privado (`ebook-leads/Guia-do-Autor-Independente.pdf`) e só sai por um link assinado
  de 2 horas (`lib/ebookLeadLinks.ts`, rota `app/api/ebook/download`), emitido depois do cadastro.
- **Para trocar o PDF**: `npx tsx scripts/subir-ebook-guia.mts "caminho/do/novo.pdf"` (usa `EBOOKS_READ_WRITE_TOKEN` do `.env.local`).
  A capa do pop-up é `public/ebook-capa.jpg`; refaça a imagem se a capa do PDF mudar.
- O pop-up abre sozinho 2 s depois de a pessoa entrar na **home**, em **toda visita**: não guarda nada no navegador para lembrar que
  ela fechou ou já baixou (decisão do negócio). Não aparece no blog. Para voltar a silenciar quem fechou/baixou, é preciso reintroduzir
  essa marca no `EbookLeadPopup`.
- Anti-robô (Turnstile) e limite de tentativas valem aqui como no resto do site. O Turnstile só funciona no domínio de produção.
- **Perfil e grupo do WhatsApp**: o formulário pergunta o perfil (`PERFIS_LEAD` em `lib/ebookLead.ts`). Autor com livro publicado informa o(s)
  título(s) e "Outro" informa a área (ficam em `LeadEbook.respostas`). Todos os perfis, **menos Leitor(a)**, têm direito ao grupo do
  coletivo: o botão muda para "Baixar e-book e participar do grupo...", o download começa sozinho e abre um segundo pop-up com o link.
  Leitor(a) só baixa o e-book.
- O link do grupo vem da variável de ambiente **`GRUPO_COLETIVO_URL`** (formato `https://chat.whatsapp.com/...`), só no servidor: nunca
  vai no código nem no JavaScript da página. Sem ela em produção, o pop-up mostra "convite sendo preparado" e o servidor registra erro.
  Para trocar o link do grupo, mude a variável na Vercel e faça um novo deploy. O grupo é um só, moderado pelo coletivo.
- Segunda tela opcional (depois do cadastro): perguntas por perfil, estado, Instagram e como conheceu o coletivo. Só aceita valores das
  listas de `lib/ebookLead.ts`; é gravada com uma chave assinada de 1 h entregue junto com o download (`chaveDoComplemento`).
  O admin mostra perfil e respostas, filtra por perfil e conta quem recebeu o link do grupo.

## Artigos de colaboradores no blog (convite por link)

Quem não é do admin pode escrever um artigo no blog **sem conta**, por um link de convite. Fluxo:

1. No admin, **Blog do Coletivo → Convidar alguém para escrever**: informe (opcional) para quem é, por quantos dias vale (1 a 60) e quantos
   artigos o link aceita (1 a 20). O link (`/blog/colaborar/<código>`) é copiado e enviado por WhatsApp ou e-mail.
2. A pessoa abre o link (sem login), preenche nome, e-mail (só o admin vê), título, categoria, resumo, texto e capa (opcional, até 3 MB) e
   envia. O envio tem anti-robô (Turnstile) e limite de tentativas. O editor tem os mesmos botões do admin (negrito, itálico, sublinhado e imagem). Só ficam imagens enviadas pelo
   próprio formulário (pasta `blog-colaboradores/`); qualquer endereço de fora é trocado pelo texto alternativo (evita rastreio).
3. O artigo entra como **pendente** (`Article.status`) e **não aparece** no blog, no sitemap nem na home. O admin recebe um e-mail e um número
   amarelo no menu "Blog do Coletivo". Em **Artigos de colaboradores aguardando aprovação**: ler, editar (✏️), **Aprovar e publicar** (passa a
   `publicado`, com a data de hoje) ou **Recusar** (apaga).
4. No blog, o artigo aprovado mostra o nome do colaborador e a frase "Artigo de colaborador. As opiniões expressas são do(a) autor(a)...".

O convite é cancelado na hora em **Cancelar** (lista de convites); links vencidos ou já usados mostram "Este convite não vale mais". O código é
aleatório (`ConviteArtigo.token`). Capas ficam em `blog-colaboradores/` do armazenamento público e **não são apagadas** se o artigo for recusado.

## Contrato da Bienal do Rio: cartão em 2x

O Single e o Standard do contrato do Rio aceitam cartão em até 2x (o Lançamento continua só Pix ou cartão à vista). Só existem dois descontos, os do plano de assinante logado
(Premium 10%, Premium+ 20%), e só no Pix ou no cartão à vista; no 2x vale o valor de tabela e não há mais desconto de Pix para quem não é assinante. Regra em `PACOTES[...].parcelasMax` (`lib/contrato/config.ts`); a cobrança é
a parcelada da Asaas (a mesma dos kits) e o webhook marca como pago na primeira parcela pelo id do parcelamento (`ContratoBienal.asaasInstallmentId`).

## Contrato da 2ª Bienal do Livro de Sergipe 2027 (`/contrato-bienal-sergipe`)

Cópia separada do contrato do Rio (código em `lib/contratoSergipe/`, `components/contratoSergipe/`, `app/contrato-bienal-sergipe/`; tabelas
`ContratoSergipe` e `ContratoSergipeReserva`). Mesmo fluxo: dados, código por e-mail, assinatura, pagamento na Asaas.

- **Pacotes** (em `lib/contratoSergipe/config.ts`): Premium R$ 2.000 (Pix ou cartão até 2x, sem horário), Single R$ 900 (Pix ou cartão até 2x,
  1 lançamento) e Lançamento R$ 400 (Pix ou cartão à vista, 1 lançamento). Sem desconto de Pix; assinantes Premium (10%) e Premium+ (20%) logados têm desconto só no Pix e no cartão à vista, nunca no 2x (`DESCONTO_PLANO_PERCENTUAL` em `lib/contratoSergipe/config.ts`). Dias: 04 a 08/08/2027. Lançamentos em blocos
  de 4h a partir das 9h (abertura da Bienal), até 4 autores por bloco: 9h, 13h e 17h (a Bienal fecha às 21h; se mudar, ajuste `HORA_FECHAMENTO`).
- **Abertura ao público:** só com a variável `CONTRATO_SERGIPE_ABERTO=true`. Fechado, a página mostra "indisponível" e a aba do menu some. O texto
  (`lib/contratoSergipe/texto.ts`) é rascunho adaptado do contrato do Rio e precisa da revisão do advogado antes de abrir. Mudou o texto, mude `TEXTO_VERSAO`.
- **Cartão em 2x:** cobrança parcelada da Asaas (a mesma dos kits); o contrato guarda o id do parcelamento e o webhook marca como pago na primeira parcela.
- **Admin:** aba "Contratos Sergipe" (resumo, lista, PDF, agenda). A assinatura da contratada é a mesma do contrato do Rio (aba Contratos).
- **Grupo de WhatsApp:** variável `GRUPO_BIENAL_SERGIPE_URL` (sem ela, o popup não aparece).
- **Teste local:** precisa de `CONTRATO_SERGIPE_ABERTO=true` e Turnstile desligado; sem chave da Asaas não há link de pagamento. Apague os contratos de teste depois.

## Contrato da XVI Bienal Internacional do Livro de Pernambuco 2027 (`/contrato-bienal-pernambuco`)

Cópia separada do contrato de Sergipe (código em `lib/contratoPernambuco/`, `components/contratoPernambuco/`, `app/contrato-bienal-pernambuco/`; tabelas
`ContratoPernambuco`, `ContratoPernambucoReserva` e `ContratoPernambucoPagamento`). Mesmo fluxo: dados, código por e-mail, assinatura, pagamento na Asaas.

- **Evento:** 01 a 10/10/2027. Funcionamento: segunda a sexta, 9h às 21h; sábados e domingos, 10h às 21h.
- **Pacotes** (em `lib/contratoPernambuco/config.ts`): Premium R$ 3.500 (todos os dias, sem agenda), Standard R$ 2.000 (3 dias de presença, 6h diárias),
  Single R$ 1.000 (2 dias de presença) e Lançamento R$ 450 (1 bloco de 2h com autógrafos). Pagamento como o Rio: Pix ou cartão; cartão em até 2x em Premium,
  Standard e Single; Lançamento só à vista. Assinantes Premium (10%) e Premium+ (20%) logados têm desconto só no Pix e no cartão à vista.
- **Agenda:** o Lançamento escolhe dia e bloco de 2h (até 4 autores por bloco; 9h, 11h... na semana; 10h, 12h... no fim de semana). Standard e Single escolhem os dias de presença
  (até 4 autores por dia, Standard e Single somados; gravados com `horaInicio = 0`). As 6h diárias do Standard não são escolhidas no site: a equipe define dentro do funcionamento.
- **Repasse:** 90% de cada pagamento por Pix para o Instituto (`lib/contratoPernambuco/repasse.ts`, mesma chave e regra de Sergipe; variáveis `PERNAMBUCO_PIX_CHAVE` / `PERNAMBUCO_PIX_TIPO`).
- **Abertura ao público:** só com `CONTRATO_PERNAMBUCO_ABERTO=true`. O texto (`lib/contratoPernambuco/texto.ts`) é rascunho adaptado do contrato do Rio e precisa da revisão
  do advogado antes de abrir. Mudou o texto, mude `TEXTO_VERSAO`.
- **Admin:** aba "Contratos Pernambuco" (resumo, lista, PDF, agenda). **Grupo de WhatsApp:** `GRUPO_BIENAL_PERNAMBUCO_URL`.
- **Taxa sobre vendas (texto v2):** Standard e Single pagam taxa administrativa de 20% sobre o valor de capa de cada livro vendido (cláusula própria no texto; o Premium não paga). Contratos já assinados antes da v2 continuam com o PDF guardado, sem a cláusula.

## Contrato da XVI Bienal Internacional do Livro do Ceará 2027 (`/contrato-bienal-ceara`)

Cópia separada do contrato de Pernambuco, sem o pacote Lançamento (código em `lib/contratoCeara/`, `components/contratoCeara/`, `app/contrato-bienal-ceara/`; tabelas
`ContratoCeara`, `ContratoCearaReserva` e `ContratoCearaPagamento`, migration 78). Mesmo fluxo: dados, código por e-mail, assinatura, pagamento na Asaas.

- **Evento:** 02 a 11/04/2027, Centro de Eventos do Ceará, Fortaleza/CE. O livro fica exposto todos os dias em todos os pacotes.
- **Pacotes** (em `lib/contratoCeara/config.ts`): Premium R$ 2.500 (todos os dias, sem agenda), Standard R$ 1.500 (3 dias de presença) e Single R$ 800 (1 dia de presença, 6h).
  Cartão em até 2x nos três; Assinantes Premium (10%) e Premium+ (20%) logados têm desconto só no Pix e no cartão à vista.
- **Agenda:** só dias de presença (até 4 autores por dia, Standard e Single somados; `horaInicio = 0`); as 6h do dia são definidas pela equipe.
- **Taxa sobre vendas:** Standard e Single pagam 20% sobre o valor de capa de cada livro vendido (cláusula 7ª do texto); o Premium não paga.
- **Repasse:** 90% de cada pagamento por Pix para o Instituto (`lib/contratoCeara/repasse.ts`; variáveis `CEARA_PIX_CHAVE` / `CEARA_PIX_TIPO`).
- **Abertura ao público:** só com `CONTRATO_CEARA_ABERTO=true`; texto é rascunho para revisão do advogado. **Admin:** aba "Contratos Ceará". **Grupo de WhatsApp:** `GRUPO_BIENAL_CEARA_URL`.

## Frete do pedido de impressão (Melhor Envio)

O cliente informa o CEP de entrega (opcional) em `/imprimir` e no painel, e o site cota o frete pela API do Melhor Envio (`lib/melhorEnvio.ts`). **Só cota**: não compra etiqueta nem mexe em carteira. O peso e as caixas saem de uma estimativa pelas especificações do livro (`lib/pacoteImpressao.ts`: gramatura do papel, páginas, formato, encadernação; até 20 kg por caixa, caixas equilibradas), então o valor é uma **estimativa** e a equipe confirma o frete final. Variáveis: `MELHOR_ENVIO_TOKEN` (token pessoal, permissão `shipping-calculate`), `MELHOR_ENVIO_CEP_ORIGEM` (CEP de onde a gráfica despacha os livros) e, opcional, `MELHOR_ENVIO_URL` (sandbox). Sem elas, ou se a API falhar, o pedido segue normalmente com "frete a confirmar". O pedido guarda `cepEntrega`, `freteCentavos` e `freteServico` (migration 80); aparecem no admin, na área da equipe e nos e-mails do pedido. Pedidos de kit da Bienal não têm frete.

## Mercado Pago (legado)

Há código de assinaturas antigas (`/api/webhooks/mercadopago`) e de vínculo de conta de autor (`/api/auth/mercadopago`). O fluxo
atual de livros e planos é o da Asaas. Mantenha as variáveis `MERCADOPAGO_*` enquanto houver assinaturas antigas ativas; antes de
remover o código, confirme que não resta nenhuma.
