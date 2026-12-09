# 💡 Ideias de evolução

> Só o que ainda **não foi implementado**. O que já entrou está em `docs/` no histórico de implementações.
> Atualizado em 2026-12-09.

**Resumo**

| #   | Ideia                               | Estado                 | Prioridade |
| --- | ----------------------------------- | ---------------------- | ---------- |
| 1   | Backup sem configurações + importar | Aguardando decisão     | medium     |
| 2   | Status HTTP esperado                | Esperando um caso real | low        |
| 3   | Páginas públicas de status          | Para detalhar          | medium     |
| 4   | Suporte a inglês (e outros idiomas) | Para detalhar          | medium     |
| 8   | Métricas para Prometheus e Grafana  | Aguardando decisão     | low        |
| 9   | Ver o que aconteceu com os avisos   | Aguardando decisão     | medium     |
| 10  | Publicar a imagem por tag (CI)      | Aguardando decisão     | medium     |
| 11  | Menos RAM no cenário grande         | Aguardando decisão     | low        |
| 12  | Janela de manutenção recorrente     | Aguardando decisão     | low        |
| 13  | URL sem protocolo vira HTTPS        | Para detalhar          | low        |
| 14  | Nome de monitor único               | Para detalhar          | medium     |
| 15  | Filtrar checks por data e período   | Para detalhar          | medium     |
| 16  | Gráfico com 6h e 12h (mais preciso) | Para detalhar          | medium     |

Mais abaixo: ideias [candidatas](#-candidatas-ainda-não-decididas), [adiadas](#-adiadas) e [descartadas](#-descartadas).

---

# 🧩 Task: Backup sem configurações + importar

## 💡 Idea

Hoje o export (`GET /api/export`, `pingou export-db`) é uma cópia inteira do banco. Isso leva junto o `webhook_url` (que é segredo em Slack/Discord), o tópico do ntfy (que funciona como senha no ntfy.sh), os destinatários de e-mail e os tokens de ping dos heartbeats.

A ideia é o backup levar **só os dados** (monitores, incidentes e, opcionalmente, checks) e **não** as configurações. Para o backup servir de algo, entra junto o caminho de volta: **importar**.

## 🎯 Goal

Um arquivo de backup que possa ser guardado ou compartilhado sem vazar segredos de notificação, e que dê para restaurar numa instância nova.

## 📦 Initial Scope

**Exportação (o que sai no arquivo):**

- Monitores, incidentes e checks. **Fora:** `settings` inteira (webhook, destinatários, tópico do ntfy, fuso, retenção).
- Checks **opcionais**, desmarcados por padrão. Eles são quase todo o tamanho do arquivo (6 GB no perfil limite) e expiram pela retenção. Para migrar de servidor, monitores e incidentes bastam.
- **Token de ping dos heartbeats:** não vai no arquivo. É gerado de novo na importação. Custo: os cron jobs precisarão da URL nova depois de restaurar.
- Janelas de manutenção (`maintenance_windows`): não exportar (têm hora marcada e perdem o sentido num backup).
- A tela de Configurações avisa claramente: "Não inclui configurações de notificação".
- `pingou export-db` segue o mesmo formato.

**Importação:**

- Primeiro um comando `pingou import <arquivo>` no terminal, que **restaura numa instância vazia**. Não passa pelo navegador, então não tem limite de upload, e o scheduler não está rodando.
- Confere a versão das migrations do arquivo antes de importar e recusa arquivo de versão incompatível.
- Importa tudo numa transação só (tudo ou nada).
- Tela de importar em Configurações: **só depois**, e só se fizer falta.

## 🚧 Out of Scope

- Cifrar o arquivo (ver Notes).
- Mesclar com dados já existentes (importar em cima de uma instância com monitores).
- Importar pela tela, no primeiro momento.
- Agendar backups automáticos.

## 🔍 Context

Configurações → Backup. O `VACUUM INTO` copia o banco todo, então para tirar as configurações é preciso gerar um banco novo só com as tabelas certas (ou apagar e rodar `VACUUM` de novo, porque dado apagado continua no arquivo até o `VACUUM`). Em banco grande isso custa tempo e disco, e precisa ser medido.

## ⚠️ Notes

- **O que ainda vaza sem cifrar:** URLs de monitor com token na query (`?token=...`). O plano deve avisar isso na tela e no README. Só cifrar resolve de verdade.
- **Cifrar o arquivo (se um dia fizer falta):**
  - A chave tem de ser uma **senha digitada na hora**, nunca a API Key (trocar a API Key tornaria os backups antigos ilegíveis).
  - Cifrar protege o arquivo parado. **Não** protege contra vazamento da API Key: o atacante chama o export e escolhe a própria senha. Quem protege esse caso é tirar as configurações.
  - Senha perdida significa backup perdido.
  - Arquivo de vários GB exige criptografia em blocos. Escrever à mão é arriscado. O caminho seguro é uma biblioteca pronta (como a `age`), que é dependência nova.
- **Decisões que faltam** (por isso a ideia está "Aguardando decisão"):
  1. O uso principal é recuperar de um desastre ou migrar de servidor?
  2. Aceita regerar os tokens dos heartbeats ao importar? Manter os tokens exige cifrar.
- **Registrar na limitação conhecida** do ntfy e do e-mail que o export deixa de levar esses dados quando esta ideia entrar.
- **Fila de avisos fora do export:** o export atual (`VACUUM INTO`) já leva a tabela `notification_outbox` (retry de notificações, entregue). Quando esta ideia entrar, ela deve ficar **de fora** do backup, e o `pingou import` não deve esperá-la: os avisos pendentes são descartáveis.

## 🏷️ Type

feature (segurança)

## ⏱️ Priority

medium (começar pela exportação sem configurações, que é pequena)

---

# 🧩 Task: Status HTTP esperado

## 💡 Idea

Hoje o monitor HTTP decide "no ar" ou "fora do ar" por uma regra fixa de status. Em alguns casos o resultado correto é outro: uma rota protegida que devolve `401` quando está saudável, um endpoint que devolve `204`, um redirect `301` que não deve ser seguido.

A ideia é cada monitor HTTP poder declarar **quais status contam como sucesso**.

## 🎯 Goal

Monitorar corretamente endpoints cujo "saudável" não é um `2xx` comum, sem criar falso alarme.

## 📦 Initial Scope

- Campo opcional "Status esperados" no formulário HTTP (seção avançada). Aceita lista e faixas, por exemplo `200-299,401`.
- Sem o campo preenchido, o comportamento atual não muda.
- Validar na API: só números de 100 a 599, tamanho máximo, faixa com início menor que o fim (`400` com `VALIDATION_ERROR`).
- A mensagem de erro (`unexpected status code: X`) passa a falar do esperado.
- Mostrar o esperado na página de detalhes do monitor.

## 🚧 Out of Scope

- Palavra-chave no corpo da resposta.
- Cabeçalhos e autenticação customizados.
- Qualquer coisa fora de monitores HTTP.

## 🔍 Context

Checker HTTP e formulário de monitor. Na migration `0003`, a coluna `config` em `monitors` guarda JSON por tipo. Verificar se o campo cabe lá, para **evitar uma migration nova**.

## ⚠️ Notes

- **Esperar um caso real antes de fazer.** Sem um caso concreto, a lista de faixas corre o risco de ficar mais complexa do que o necessário.
- Se aparecer o caso real, avaliar junto a **palavra-chave no corpo**: normalmente os dois pedidos nascem do mesmo problema ("o site responde 200 mas está quebrado").
- Verificar no checker o que é considerado sucesso hoje (o redirect segue até `PINGOU_MAX_REDIRECTS`), para a regra nova não mudar monitores existentes.

## 🏷️ Type

feature

## ⏱️ Priority

low

---

# 🧩 Task: Páginas públicas de status

## 💡 Idea

Criar páginas públicas, sem login, em que o dono escolhe **quais monitores** aparecem. Quem abre a página só **lê**: não altera nada.

## 🎯 Goal

Mostrar a clientes e usuários se os serviços estão no ar, sem dar acesso ao painel nem à API Key.

## 📦 Initial Scope

**Dados exibidos por monitor** (todos somente leitura):

- Status atual (no ar, fora do ar, desconhecido, em manutenção)
- Uptime (%) por período
- Incidentes (início, fim e duração)
- Tempo fora do ar
- Validação do SSL (só para HTTP com `https://`)
- Checks recentes: **só o status**, sem tempo de resposta
- Tipo do monitor (http, tcp, heartbeat)
- "Verifica a cada" (intervalo)

**Configuração (no painel, atrás do login):**

- Criar várias páginas, cada uma com nome, endereço próprio e a lista de monitores escolhidos.
- Ligar e desligar cada página sem apagar.
- Mostrar o link público para copiar.

**Páginas públicas:**

- Rota própria fora do login (ex.: `/status/<endereço>`), servida pelo mesmo binário.
- Endpoints públicos próprios (ex.: `/api/public/status/<endereço>`), separados da API protegida, e só de leitura (`GET`).
- Mobile e desktop, seguindo o `DESIGN.md`.

## 🚧 Out of Scope

- Assinar atualizações por e-mail ou SMS
- Domínio próprio e marca personalizada
- Comentários nos incidentes ou histórico escrito pelo dono
- Qualquer escrita feita por quem visita a página
- Gráfico de tempo de resposta (fica de fora de propósito)

## 🔍 Context

O README já lista "status page pública" em Pós-MVP. Hoje toda a API fica atrás da API Key. A página pública precisa de rotas que **não passem** pelo middleware de login, e é o primeiro dado do Pingou exposto a quem não está autenticado.

## ⚠️ Notes

- **Exposição é a parte delicada.** Montar a resposta pública com uma lista fixa de campos permitidos (lista de permissão), nunca reaproveitando os objetos da API protegida. Assim um campo novo no futuro não vaza sozinho.
- **Nunca expor:** URL ou alvo do monitor, token de ping do heartbeat, mensagem de erro (`last_error` costuma ter nome de host e detalhe interno) e as configurações.
- **Nome do monitor** é público. Avisar na tela de configuração, ou permitir um "nome público" separado.
- **Endereço da página:** decidir entre endereço legível (`/status/clientes`) ou aleatório (não adivinhável). Página "pública" com endereço aleatório não é privada, só é difícil de achar.
- **Carga:** a página pública é aberta por qualquer um, e o SQLite tem uma conexão só. Precisa de cache curto (por exemplo 30 a 60 s) e limite de requisições por IP, para uma onda de acessos não atrasar a gravação dos checks. O `/stats` de 30 dias é a consulta mais cara.
- **Validação do SSL:** decidir o que mostrar: só "válido" ou a data de expiração.
- **Manutenção:** decidir se uma janela aparece como "Em manutenção" na página pública (sugiro que sim, com o motivo oculto).
- **Tema:** o modo escuro do painel já existe (ver `docs/implementacoes.md`, item 15). A página pública deve nascer com os **tokens de papel** (`bg-pg-superficie`, `text-pg-texto`...; o `scripts/check-tokens.sh` barra cor crua), usar `lib/theme.js` e `ThemedImage` para os logos, e ter um botão de tema no cabeçalho (Claro, Escuro, Sistema), decidido em 2026-11-04. A escolha do visitante fica no navegador dele e não afeta o painel. Se usar a mesma chave `pingou_theme`, painel e página pública no mesmo navegador compartilham a escolha; se for outro endereço (origem), são independentes.
- **Decisões tomadas (2026-11-04):**
  1. **Várias páginas**, cada uma com seus monitores. Um monitor pode estar em mais de uma página.
  2. **Endereço legível**, digitado por quem cria a página, e **único**. Regras sugeridas: letras minúsculas, números e hífen, de 3 a 40 caracteres; recusar palavras reservadas (`api`, `admin`, `login`, `assets` etc.) e endereço repetido (`409`). Depois de criado, mudar o endereço quebra o link antigo, então avisar na tela.
  3. **Uptime em 24 h, 7 d e 30 d.** Respeitar a retenção: período acima de `retention_days` aparece desabilitado, como no detalhe do monitor.
  4. **Mostrar o motivo da manutenção.**
- **Cuidado com o motivo público:** o motivo é texto livre (até 200 caracteres) e pode conter detalhe interno ("migrando o servidor X"). Quando o monitor estiver numa página pública, o modal de pausa e o de agendar manutenção devem avisar: "este motivo aparece na página pública". O mesmo vale para o motivo de fechamento de incidente, se for exibido. 5. **SSL: só "Válido" e "Expira em breve".** A data exata não aparece na página pública. "Expira em breve" vale quando faltam 30 dias ou menos, o mesmo limite do aviso de SSL do painel. Só para monitor HTTP com `https://` e com data de certificado já conhecida; sem data, a linha não aparece.

## 🏷️ Type

feature (segurança)

## ⏱️ Priority

medium

---

# 🧩 Task: Suporte a inglês (e outros idiomas)

## 💡 Idea

Hoje o painel e as mensagens estão em português. A ideia é suportar **inglês**, já com a estrutura pronta para adicionar outros idiomas sem mexer em código de tela.

## 🎯 Goal

Quem não lê português consegue usar o Pingou, e adicionar um idioma novo vira só adicionar um arquivo de traduções.

## 📦 Initial Scope

- Idiomas iniciais: `pt-BR` (atual) e `en`.
- **Textos fora do código das telas:** um arquivo de traduções por idioma (por exemplo, `web/src/locales/pt-BR.json` e `en.json`), com chaves estáveis. Adicionar um idioma = criar um arquivo novo e registrá-lo numa lista.
- **Idioma padrão:** o do navegador na primeira abertura (como foi feito com o fuso), com fallback para `en` (ou `pt-BR`, a decidir).
- **Seletor de idioma** nas Configurações.
- **Datas, horas e números** pelo idioma escolhido (`Intl`), respeitando o fuso das Configurações. Rever as datas formatadas à mão, que foram feitas assim porque o `Intl` em pt-BR gerava "28 de out.".
- **Plurais e textos com variáveis** ("Fora do ar há 1 dia e 4 h", "3 monitores", "Expira em 12 dias") com regra de plural por idioma, sem juntar frases no código.
- **Notificações** (e-mail e ntfy) no idioma configurado. O JSON do webhook **não muda** (continua `event`, `monitor`, `timestamp`...), exceto pelo campo novo `id` (já entregue com o retry de notificações), pelos eventos de manutenção `maintenance_started` e `maintenance_ended` (já entregues, com `monitors` no lugar de `monitor`) e pela renomeação dos eventos do webhook (já entregue: `monitor_down` / `monitor_up`).
- **Mensagens de erro da API:** hoje misturam inglês (validação) e português. Caminho sugerido: a API devolve **código estável** (`VALIDATION_ERROR` etc., já existe) e o painel traduz a mensagem pelo código.

## 🚧 Out of Scope

- Traduzir a documentação (README, `DESIGN.md`)
- Idiomas que escrevem da direita para a esquerda (árabe, hebraico)
- Tradução automática ou serviço externo de traduções
- Idioma por usuário na API (só uma API Key)

## 🔍 Context

Frontend React + Vite, backend Go. O Pingou segue a regra "sem dependência externa obrigatória", então a escolha entre uma biblioteca (como `react-i18next`) e uma solução mínima própria é uma decisão de projeto.

## ⚠️ Notes

- **Pesa mais no backend do que parece:** notificações (e-mail e ntfy), mensagens de erro da API, selos de motivo ("Fechado por manutenção") e motivos de erro do checker (`context deadline exceeded...`) chegam ao usuário. Decidir o que traduz e o que fica como está (erro técnico do checker, em inglês, é aceitável).
- **Onde guardar o idioma das notificações:** uma configuração global em `settings` (chave-valor, sem migration), como o fuso. O idioma do painel, por outro lado, pode ser por navegador. Isso significa duas coisas: **idioma do painel** (por navegador) e **idioma das notificações** (global). Decidir se são a mesma configuração ou duas.
- **Estratégia para não ficar para trás:** teste que compara as chaves de todos os idiomas e falha se faltar alguma. Fallback para o idioma padrão quando uma chave não existe.
- **Fazer cedo é mais barato:** cada tela nova (páginas públicas, importar etc.) escrita em português fixo precisa ser refeita. Se a ideia 3 for feita antes, nascerá com textos soltos. Recomendo planejar o i18n **antes** das páginas públicas, ou garantir que as telas novas já usem o arquivo de traduções.
- **Páginas públicas:** o idioma da página deve seguir o navegador do visitante, não a configuração do dono.
- **Decisões tomadas (2026-11-04):**
  1. **Biblioteca pronta** (como `react-i18next`). É uma dependência de frontend nova e aceita. Escolher a biblioteca no plano, olhando tamanho do bundle.
  2. **Uma configuração só de idioma**, não duas. Assumi que é **global** (uma por instalação, em `settings`, como o fuso), valendo para o painel e para as notificações. Assim painel e e-mail ficam no mesmo idioma. _(Confirmar essa leitura.)_
  3. **Fallback: `en`.** Chave que falta num idioma cai para o inglês. Idioma do navegador que não existe no Pingou também cai para `en`.
- **Consequência da decisão 2:** com idioma global, a primeira pessoa a abrir o painel define o idioma de todos (mesma limitação já conhecida do fuso). Mantém a regra "idioma do navegador na primeira abertura, uma vez" e depois fica salvo.

## 🏷️ Type

feature

## ⏱️ Priority

medium (fazer antes das páginas públicas)

---

# 🧩 Task: Métricas para Prometheus e Grafana

## 💡 Idea

Hoje, para ver os monitores fora do painel do Pingou, só dá para chamar a API. Prometheus e Grafana não leem esse formato.

A ideia é o Pingou expor uma rota `/metrics` no formato do Prometheus. O Prometheus coleta os dados e o Grafana desenha os gráficos (disponibilidade, tempo de resposta, validade do certificado) ao lado dos outros serviços.

## 🎯 Goal

Quem já usa Prometheus e Grafana vê os monitores do Pingou nos seus dashboards, sem script de ponte e sem pesar o Pingou.

## 📦 Initial Scope

**A rota:**

- `GET /metrics`, em texto, no formato do Prometheus (`text/plain; version=0.0.4`).
- **Desligada por padrão.** Só liga com a variável `PINGOU_METRICS_TOKEN` preenchida. Sem ela, a rota responde `404`.
- Autenticação por `Authorization: Bearer <token>`, que é a opção `authorization` do próprio Prometheus. Comparação em tempo constante. Token errado responde `401`, com limite de tentativas por IP, como na rota de ping.
- O token vem **só do ambiente** (como a senha do SMTP): não vai para o banco, nem para o export, nem para o `pingou config` (que mostra só "ligado" ou "desligado").

**As métricas** (uma série por monitor, com os rótulos `monitor_id`, `name` e `type`):

| Métrica                                        | Tipo    | O que mostra                                                                                          |
| ---------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `pingou_monitor_up`                            | gauge   | `1` no ar, `0` fora do ar. **Não aparece** enquanto o estado é desconhecido, pausado ou em manutenção |
| `pingou_monitor_paused`                        | gauge   | `1` se o monitor está pausado                                                                         |
| `pingou_monitor_maintenance`                   | gauge   | `1` se o monitor está numa janela de manutenção                                                       |
| `pingou_monitor_last_check_timestamp_seconds`  | gauge   | Quando foi o último check                                                                             |
| `pingou_monitor_last_latency_seconds`          | gauge   | Tempo de resposta do último check com sucesso, em segundos (HTTP e TCP; heartbeat não tem)            |
| `pingou_monitor_cert_expiry_timestamp_seconds` | gauge   | Validade do certificado SSL (só HTTP com `https://` e data já conhecida)                              |
| `pingou_checks_total`                          | counter | Checks feitos desde que o Pingou subiu, com o rótulo extra `result` (`success` ou `failure`)          |

E duas métricas sem rótulo de monitor:

| Métrica                      | Tipo  | O que mostra                                                              |
| ---------------------------- | ----- | ------------------------------------------------------------------------- |
| `pingou_build_info`          | gauge | Sempre `1`, com os rótulos `version` e `commit`                           |
| `pingou_database_size_bytes` | gauge | Tamanho do banco (o mesmo número do `database_size_bytes` do `/api/info`) |

**Documentação (README):**

- Seção "Métricas (Prometheus)": exemplo de `scrape_config` com `authorization`, a lista das métricas e três consultas de exemplo (disponibilidade em 30 dias, tempo de resposta, dias até o certificado vencer).
- Exemplo no `docker-compose`, com Prometheus e Pingou na mesma rede, coletando em `pingou:8956`.
- Aviso de que os contadores zeram quando o Pingou reinicia.

## 🚧 Out of Scope

- Dashboard do Grafana pronto (arquivo JSON). Dá trabalho para manter. As consultas de exemplo no README bastam no começo.
- Regras de alerta e Alertmanager. Os avisos continuam sendo do Pingou.
- Histograma de tempo de resposta e métricas do Go (memória, goroutines).
- Enviar dados ao Prometheus (remote write). O Pingou só **responde** quando o Prometheus pergunta.
- Métrica de incidentes. `pingou_monitor_up == 0` já mostra quem está fora do ar.
- Instalar ou configurar Prometheus e Grafana.

## 🔍 Context

Fora de `/api/*`, o Pingou só tem `/healthz` e `/ping/{token}`. A rota `/metrics` fica fora do login da API (que usa `X-API-Key`), então precisa do **próprio** teste de token.

O estado de cada monitor já está na tabela `monitors` (estado atual, hora do último check, validade do certificado, pausa e manutenção). O tempo de resposta mais recente **não** está nessa tabela hoje.

## ⚠️ Notes

- **A rota precisa ser barata.** O SQLite tem uma conexão só, e o Prometheus pergunta a cada 15 a 60 s. Nada de consultar a tabela `checks` a cada pedido: com 25 milhões de linhas, é a consulta que já atrasou o painel antes. Regra: ler só a tabela `monitors` (poucas linhas) e usar contadores e tempos de resposta guardados **em memória**.
- **Em memória, zera no reinício.** `pingou_checks_total` volta a zero quando o Pingou reinicia (o Prometheus lida com isso em `rate()` e `increase()`). O tempo de resposta some até o primeiro check depois da subida. Não usar `COUNT(*)` na tabela `checks` para o contador: ela expira pela retenção, e um contador não pode diminuir.
- **Várias goroutines no mesmo estado.** O agendador escreve e a rota lê. Proteger com mutex. Monitor apagado precisa sair da memória.
- **Nunca nos rótulos:** URL ou alvo do monitor (pode ter `?token=` na query), token de ping do heartbeat, `last_error` (detalhe interno, e muda a cada falha) e qualquer coisa de `settings`. É a mesma lista de "nunca expor" da ideia 3.
- **O nome do monitor é texto livre.** Escapar `\`, `"` e quebra de linha, como o formato exige, e testar com um nome estranho. Renomear um monitor cria uma série nova no Prometheus, e o gráfico antigo fica com o nome velho. Por isso o `monitor_id` também vai nos rótulos: dá para agrupar por ele.
- **Sem a biblioteca oficial (sugestão).** A `client_golang` é a escolha comum, mas puxa dependências e registra métricas do Go por padrão. O Pingou tem meta de pouca RAM, e o README valoriza "sem dependência pesada". Para gauges e um contador, escrever o texto à mão é pouco código. O risco é errar o formato sem perceber. Mitigação: teste com a saída esperada e conferir uma vez, à mão, com `promtool check metrics`. Se um dia entrar histograma, rever essa decisão.
- **O Prometheus só vê o que pergunta.** Com check a cada 10 s e coleta a cada 15 s, alguns tempos de resposta nunca aparecem (o valor é "do último check", não uma média). Para disponibilidade, `pingou_monitor_up` basta. Para tempo de resposta fino, o painel do Pingou é melhor.
- **Série que some, de propósito.** Durante pausa e manutenção, `pingou_monitor_up` não aparece. Regra de alerta `== 0` não dispara nessa hora. Quem usa `absent()` vai disparar. Documentar isso no README.
- **Verificar o que o estado guarda** durante pausa e manutenção (o README diz que o monitor volta como `UNKNOWN` no fim da janela), para o `pingou_monitor_up` bater com o que o painel mostra.
- **Exposição.** Não colocar `/metrics` atrás do proxy público (Traefik, Nginx). Prometheus e Pingou na mesma rede interna coletam direto na porta `8956`. Se for inevitável expor, só com o token e HTTPS. Atrás de proxy, o limite de tentativas por IP vê o IP do proxy: é a mesma limitação do ping (ver "Proxies confiáveis" em Adiadas).
- **Rota fora de `/api`.** Conferir que o servidor não devolve o `index.html` do painel (o fallback do SPA) para `/metrics`. Testar com e sem token.
- **Export (ideia 1):** o token só existe no ambiente, então o backup não é afetado.
- **Só faz sentido com Prometheus e Grafana já rodando.** Sem eles, são dois serviços a mais para ver o que o painel do Pingou já mostra. O ganho real é o Prometheus guardar o próprio histórico (que pode passar de `retention_days`) e juntar o Pingou com outros serviços no mesmo dashboard.
- **Decisões que faltam** (por isso "Aguardando decisão"):
  1. **Autenticação:** token próprio em `PINGOU_METRICS_TOKEN`, com a rota desligada sem ele (sugestão), ou reaproveitar a API Key? A API Key dá controle total (apaga monitores) e iria para o arquivo do Prometheus. O token próprio só lê.
  2. **Biblioteca:** texto escrito à mão (sugestão) ou `client_golang`?
  3. **Estados sem valor:** `pingou_monitor_up` some em desconhecido, pausa e manutenção, com `paused` e `maintenance` ao lado (sugestão), ou um `pingou_monitor_state` com um rótulo por estado?

## 🏷️ Type

feature (integração)

## ⏱️ Priority

low (pequena e isolada, pode entrar entre as grandes. Sobe se você já usa Grafana no dia a dia)

---

# 🧩 Task: Ver o que aconteceu com os avisos

## 💡 Idea

Hoje, quando um aviso expira (o canal ficou fora por mais de 60 min, ou 24 h no aviso de SSL), o único rastro é uma linha no log. Quem não olha o log só descobre pelo silêncio: o alerta nunca chegou. Para um monitor, perder o próprio alerta sem ninguém ver é o pior caso.

A ideia é mostrar, **por canal** (webhook, e-mail e ntfy), como andam os avisos.

## 🎯 Goal

Saber em poucos segundos, sem ler log, se algum canal está falhando ou perdeu avisos.

## 📦 Initial Scope

- Em Configurações, em cada card de canal, um bloco **"Entrega dos avisos"** com:
  - o último aviso: quando foi e o resultado (enviado, expirou ou tentando de novo);
  - quantos estão pendentes agora;
  - quantos foram enviados e quantos expiraram nos últimos 7 dias.
- Destaque quando houver aviso expirado ou tentando de novo. Cor **e** texto, não só cor.
- Sem nenhum aviso em 7 dias, texto neutro: "Nenhum aviso nos últimos 7 dias". Nunca verde: sem aviso, nada foi provado. Quem prova que o canal funciona continua sendo o botão **Enviar teste**.
- Endpoint protegido `GET /api/notifications/status`, com, por canal: `last_result`, `last_at`, `pending`, `sent_7d` e `expired_7d`. Só resultado, datas e números.
- Os dados saem da tabela `notification_outbox`, que já tem uma linha por canal.
- Motivo da falha: só uma **categoria curta** ("tempo esgotado", "conexão recusada", "resposta 401", "erro de TLS"). Nunca a mensagem crua.

## 🚧 Out of Scope

- Lista de cada aviso e reenvio manual.
- Avisar por outro canal que um canal falhou. Corre o risco de laço: se esse aviso também falhar, falha de novo.
- Histórico além de 7 dias (a limpeza da retenção apaga antes).
- Resultado dos botões **Enviar teste** (eles enviam direto, fora da fila).
- Mudar prazos e esperas do retry.

## 🔍 Context

O README já diz que o aviso expirado só aparece no log. A fila grava uma linha por canal, e as linhas enviadas ou expiradas são apagadas depois de 7 dias pela retenção. Verificar se a tabela já guarda o estado, o número de tentativas e a hora da última tentativa. Provavelmente falta guardar a **categoria do erro**, e isso pede uma migration pequena.

## ⚠️ Notes

- **O erro cru vaza segredo.** O erro do Go no webhook traz a URL inteira (`Post "https://...": ...`), e a URL costuma ser o segredo (Slack, Discord). Se o erro for gravado na fila, ele vai para o banco, para o export e para a tela. Gravar só a categoria. É a mesma regra do log de hoje, que nunca mostra URL, destinatários, tópico nem token.
- **Só em Configurações, quase ninguém vê.** Foi minha sugestão original, e ela tem esse furo: quem não abre Configurações continua sem saber. Ver a decisão 1.
- **Contagem por canal, não por evento.** Uma queda gera até 3 linhas (uma por canal). Mostrar cada canal separado e não somar.
- **Aviso encerrado sem envio** (canal desligado, sem URL, destinatário ou tópico) não conta como enviado nem como falha.
- **Canal indisponível no ambiente** (ex.: `PINGOU_SMTP_HOST` removido): o card já aparece bloqueado. Não repetir a informação.
- **Janela de 7 dias** é o limite da limpeza. Para contar mais, seriam contadores próprios, o que é outra ideia.
- **Consulta barata.** A tabela é pequena (poucos dias de dados), mas o SQLite tem uma conexão só. Fazer uma consulta agrupada por canal. Nada na tabela `checks`.
- **Prometheus (ideia 8):** se ela entrar, os mesmos números viram métricas (`pingou_notifications_*`). Aí o Prometheus pode alertar por **outro caminho** quando um canal falha, sem o Pingou depender do canal quebrado.
- **Textos** nascem nos arquivos de tradução (ideia 4), se ela já tiver entrado.
- **Decisões que faltam** (por isso "Aguardando decisão"):
  1. **Faixa no topo do painel** enquanto houver aviso expirado nas últimas 24 h ou canal falhando agora? Sugestão: sim, discreta, e some sozinha quando o problema passa.
  2. **Guardar a categoria do erro** (migration com uma coluna de texto curto, sugestão) ou mostrar só "falhou" e "expirou", sem motivo e sem migration?

## 🏷️ Type

melhoria (confiabilidade)

## ⏱️ Priority

medium (pequena, e fecha a brecha que o retry deixou: o aviso não se perde, mas a perda continua invisível)

---

# 🧩 Task: Publicar a imagem por tag (CI)

## 💡 Idea

A validação automática já existe (`.github/workflows/ci.yml`, ver `docs/implementacoes.md`, item 19). A publicação no Docker Hub continua manual: um `docker buildx build` à mão, com versão, commit, data e as duas arquiteturas digitados na hora.

A ideia é o GitHub publicar a imagem quando uma tag de versão for criada.

## 🎯 Goal

Publicar uma versão vira criar uma tag.

## 📦 Initial Scope

Arquivo `.github/workflows/release.yml`:

- Roda só quando uma tag `vX.Y.Z` é criada.
- Só publica se os testes passarem **no mesmo commit** (`needs`).
- Imagem multi-arquitetura (`linux/amd64` e `linux/arm64`) em `bryanhcruz/pingou`, com as tags `X.Y.Z` (sem o `v`, como hoje) e `latest`. Build args `VERSION`, `COMMIT` e `BUILD_DATE`.
- Login no Docker Hub com **token de acesso** guardado como secret do GitHub, nunca a senha.
- `latest` só para versão estável (tag sem sufixo como `-rc1`).
- README: trocar a lista manual de "Tags disponíveis" por um link para as tags no Docker Hub.

## 🚧 Out of Scope

- Binários prontos na página de releases. Compilar com CGO para arm64 pede toolchain de cruzamento: é outra ideia.
- Deploy automático em servidor.
- `make docker-startup-test` e `make docker-size` no CI (pesados; seguem manuais).
- Notas de versão geradas automaticamente.

## 🔍 Context

A publicação é um `docker buildx build` à mão, descrito no README. O driver do SQLite exige CGO (`CGO_ENABLED=1`). O `go-sqlite3` compila o SQLite em C, o que é lento sem cache.

## ⚠️ Notes

- **O arm64 é a parte cara.** Sob emulação (QEMU), compilar o SQLite em C é lento. Opções:
  - emulação com cache de camadas (simples, lenta no primeiro build);
  - um job em runner arm64 nativo e juntar as duas imagens numa tag só (mais rápido; runners arm64 são grátis em repositório público).
    Sugestão: começar pela emulação, medir, e trocar se ficar lento demais.
- **Segredos.** Publicar dá poder sobre uma imagem que outras pessoas rodam.
  - Token do Docker Hub com permissão só de escrita no repositório `pingou`.
  - O workflow de publicar roda só em tag, nunca em `pull_request`. PR de fork não recebe segredos, e `pull_request_target` não deve ser usado.
  - Permissões mínimas no workflow (`contents: read`).
- **Actions de terceiros.** As oficiais (`actions/*` e `docker/*`) podem ficar por versão. Qualquer outra, fixar pelo hash do commit.
- **A tag vira a fonte da versão.** Hoje o número aparece no README, no `--build-arg` e na tag, tudo à mão. Com CI, nasce da tag. Assim o `pingou version` e o `/api/info` da imagem batem com a tag.
- **Tag errada publica imagem errada.** Mitigação: o `needs` nos testes, e criar tag só a partir da `main`. As tags do Docker Hub podem ser reescritas, e nada impede isso. Regra: nunca reescrever uma tag já publicada.
- **Depois, se fizer falta:** Dependabot, `govulncheck` e `npm audit`.
- **Decisões que faltam** (por isso "Aguardando decisão"):
  1. O repositório é **público**? Isso decide os minutos grátis e o runner arm64.
  2. **arm64:** emulação (sugestão) ou runner nativo?

## 🏷️ Type

melhoria (infraestrutura)

## ⏱️ Priority

medium

---

# 🧩 Task: Menos RAM no cenário grande

## 💡 Idea

O Pingou promete pouca RAM, com meta de menos de 50 MB. No teste de 1 hora com pouco histórico no banco, o pico foi de 29 MB. No **perfil limite** (100 monitores a cada 10 s, ~25 milhões de checks, banco de ~6 GB), ele fica perto da meta e passa dela: 47 a 51 MB na primeira subida depois da migration, e picos de 50 a 60 MB já foram vistos.

A ideia é descobrir **onde** a memória vai nesse cenário e baixar o que for barato. Se não der, deixar a meta honesta.

## 🎯 Goal

Pico abaixo da meta no perfil limite, ou uma meta escrita no README que bata com o que se mede.

## 📦 Initial Scope

1. **Medir antes de mexer.** Separar três momentos: a subida depois da migration (acontece uma vez por atualização), uma subida normal e o regime depois de algum tempo. O número de hoje pode estar misturando o primeiro com os outros. Usar o banco do `dbbench` e o `memtest`.
2. **Ver onde a memória está.** O RSS soma partes diferentes: heap do Go, memória do SQLite (em C, não aparece no heap do Go), pilhas das goroutines e buffers de rede. Medir cada uma (`runtime.ReadMemStats` e um perfil de heap tirado só em desenvolvimento, nunca na imagem de produção).
3. **Alavancas baratas, uma por vez, medindo depois de cada:**
   - limite de memória do Go (`GOMEMLIMIT`) e ajuste do GC;
   - cache do SQLite (`PRAGMA cache_size`) e o limite de memória dele (`soft_heap_limit`);
   - conexões HTTP ociosas guardadas pelo checker (são 100 monitores, muitos com `https://`);
   - corpo da resposta: ler só o necessário e descartar o resto;
   - memória das consultas pesadas (o `/stats` de 30 dias no banco de 6 GB).
4. **Rodar o `memtest` de 1 hora inteiro no cenário grande**, com o resultado no README.
5. **Atualizar o README** com os números novos (seção "Com banco grande").

## 🚧 Out of Scope

- Reescrever o checker ou trocar o SQLite.
- Baixar a RAM do cenário pequeno (já é 29 MB).
- Medir em hardware diferente (o README já avisa que depende).
- Um limite duro de memória que mata o processo.

## 🔍 Context

O README já escreve a limitação: a seção "Com banco grande" mostra os números acima e diz que a meta de 50 MB vale para o teste de 1 hora. Ou seja, a opção "ajustar o texto" **já foi feita**. Resta a opção "investigar e baixar". Os scripts estão em `scripts/` (`memtest.sh` e o `dbbench`, descritos em `scripts/README.md`).

## ⚠️ Notes

- **Dar um tempo limite.** Este é o tipo de ideia que consome uma tarde para ganhar 5 MB. A meta de 50 MB é um número redondo, não um limite real: uma VPS mínima ou um Raspberry Pi tem centenas de MB. Sugestão: uma ou duas tardes para as alavancas baratas. Se não fechar abaixo de 50 MB, escrever no README a meta real do cenário grande (por exemplo, "menos de 64 MB") e encerrar.
- **A subida depois da migration é pontual.** A migration `0006` recria o índice principal. Se o pico alto acontece só nesse momento, o regime pode já estar abaixo da meta, e a conversa muda: aceitar o pico e documentar.
- **A memória do SQLite não aparece no heap do Go.** Se o `ReadMemStats` mostrar um heap pequeno e o RSS estiver alto, a diferença é do SQLite e das pilhas. Isso muda onde procurar.
- **`GOMEMLIMIT` é um limite suave.** Faz o GC trabalhar mais perto do teto, em troca de mais CPU. Medir a CPU também, porque o outro objetivo do projeto é rodar em máquina fraca.
- **Conferir o teste de 1 hora.** A candidata original dizia que o `memtest` de 1 hora "não foi rodado inteiro". O README afirma que o teste do cenário pequeno durou 1 hora. Confirmar qual vale. Se o do README não foi inteiro, corrigir o texto **antes** de otimizar qualquer coisa.
- **Ideia 8 (métricas).** Se entrar, ela guarda contadores e tempos por monitor em memória. É pouco, mas medir de novo no perfil limite.
- **Decisões que faltam** (por isso "Aguardando decisão"):
  1. **Investigar com tempo limitado** (sugestão) ou só aceitar o número atual e encerrar?
  2. **Qual é a meta no perfil limite?** Continuar em menos de 50 MB ou aceitar um número maior (por exemplo, menos de 64 MB)?

## 🏷️ Type

melhoria (desempenho)

## ⏱️ Priority

low (com tempo limitado, para não virar um poço sem fundo)

---

# 🧩 Task: Janela de manutenção recorrente

## 💡 Idea

Hoje uma janela de manutenção é única: tem início, fim e acabou. Quem faz manutenção toda semana ("todo domingo às 2h") precisa agendar de novo a cada vez.

A ideia é criar uma **regra** que repete a janela.

## 🎯 Goal

Agendar uma vez e esquecer: o monitor entra em manutenção no horário combinado, toda semana, sem alarme falso.

## 📦 Initial Scope

- **Regra recorrente:** um ou vários monitores, um ou mais dias da semana, horário de início, duração e motivo opcional. Marcar todos os dias cobre "todo dia".
- **A regra gera janelas normais.** Ela cria a próxima ocorrência como uma janela comum, na mesma tabela e com as mesmas regras de hoje. Todo o resto (checks parados, incidente fechado sem aviso, monitor volta como `UNKNOWN`) continua igual.
- A próxima ocorrência já aparece em **Manutenções** e pode ser cancelada ("pular só esta vez") sem apagar a regra.
- A regra pode ser **desligada** sem apagar, editada e apagada.
- A tela **Manutenções** ganha a seção "Regras recorrentes". Sem ela, a regra não apareceria: a lista mostra só as ocorrências agendadas.
- O modal de agendar ganha "Repetir toda semana".
- API: `GET`, `POST`, `PATCH` e `DELETE` em `/api/maintenance-rules` (nome a confirmar).
- A regra guarda o **fuso** em que foi criada.

## 🚧 Out of Scope

- Repetição mensal ("primeiro sábado do mês") e expressão cron.
- Data final da regra ou número de repetições.
- Recorrência para pausa manual.
- Histórico das ocorrências que já passaram.

## 🔍 Context

Hoje uma janela tem início, fim e motivo, dura no máximo 7 dias, começa no futuro e é **uma viva por monitor** (agendada ou em curso). O estado "em manutenção" vem do relógio do servidor, e o ciclo de 10 s fecha os incidentes e reativa os monitores. O `POST` cria uma janela por monitor.

Precisa de **migration**: tabela de regras, ligação entre regra e monitor (com apagar em cascata quando o monitor sai) e uma coluna na janela dizendo de qual regra ela veio.

## ⚠️ Notes

- **A regra "uma janela viva por monitor" atrapalha.** Se a próxima ocorrência fica sempre agendada, o monitor sempre tem uma janela viva, e uma janela avulsa para ele dá `409` (`MAINTENANCE_CONFLICT`) até alguém cancelar a ocorrência. Caminhos:
  - (a) trocar a regra por **"sem sobreposição no tempo"**. É a sugestão, e permite também agendar duas manutenções futuras diferentes. Mexe no `409` da API e no campo `maintenance` do monitor, que hoje é uma janela só (passaria a ser a ativa ou, senão, a mais próxima);
  - (b) manter a regra e gerar a ocorrência só pouco antes do início. Deixa o monitor desprotegido se o Pingou estiver fora nessa hora.
- **Cancelar uma ocorrência não pode recriá-la.** Se a regra gera a próxima janela assim que a anterior some, "pular só esta vez" não funciona. A regra guarda até qual ocorrência já gerou.
- **Quando gerar.** Ao criar a regra, ao subir o Pingou e quando uma ocorrência termina, no ciclo de 10 s que já existe. Se o Pingou subir **no meio** de uma ocorrência que não foi gerada, gerar já em curso (início no passado) em vez de perder a manutenção. O endpoint manual continua exigindo início no futuro.
- **Fuso e horário de verão.** "2h" é horário local. A regra guarda o fuso (nome IANA) de quando foi criada, porque o fuso das Configurações é um só por instalação e pode mudar. Em fusos com horário de verão, um horário pode não existir ou existir duas vezes no dia da troca. Regra: se não existe, usar o próximo horário válido; se existe duas vezes, usar o primeiro. Testar com um fuso de verão (o Brasil não tem hoje, mas outros fusos têm).
- **Duração menor que o intervalo.** A duração precisa ser menor que o menor intervalo entre duas ocorrências, senão a janela se sobrepõe a si mesma. Validar (`400`). O máximo de 7 dias continua valendo.
- **Conflito na hora de gerar.** Se um monitor já tem uma janela que se sobrepõe, pular a ocorrência dele, gerar para os outros e registrar no log, com o `rule_id`. Não derrubar a regra inteira.
- **Várias janelas, um grupo só.** O `POST` cria uma janela por monitor, sem identificador em comum. Para listar "uma ocorrência com 5 monitores", as janelas da mesma ocorrência precisam de um identificador comum. O aviso de início e fim (já entregue) agrupa hoje por "mesmo início, fim e motivo" (`MaintenanceGroupKey`); com o identificador, o agrupamento passa a usá-lo.
- **Avisos (já entregues).** Cada ocorrência manda aviso de início e de fim, pelo mesmo interruptor das Configurações, sem opção própria. Toda semana, às 2h, isso é ruído esperado. Quem não quer desliga o interruptor.
- **Motivo público (ideia 3).** O mesmo cuidado: o motivo da regra aparece na página pública.
- **Monitor apagado** sai da regra (cascata). Regra sem nenhum monitor é desligada sozinha.
- **Decisões que faltam** (por isso "Aguardando decisão"):
  1. **"Uma janela viva por monitor":** trocar por "sem sobreposição" (sugestão) ou manter e gerar a ocorrência só perto do início?
  2. **Fuso:** a regra guarda o fuso de quando foi criada (sugestão) ou segue o das Configurações?
  3. **Conflito ao gerar:** pular só o monitor que conflita e registrar no log (sugestão) ou pular a ocorrência inteira?

## 🏷️ Type

feature

## ⏱️ Priority

low (sobe se você já faz manutenção toda semana)

---

# 🧩 Task: URL sem protocolo vira HTTPS

## 💡 Idea

Ao configurar um monitor HTTP, se a URL vier sem `http://` ou `https://` (por exemplo `exemplo.com/saude`), o Pingou presume **`https://`**.

## 🎯 Goal

Quem digita só o endereço não leva erro de validação nem monitora o endereço errado.

## 📦 Initial Scope

- Na criação e na edição de monitor HTTP, URL sem protocolo ganha `https://` na frente antes de validar e gravar.
- URL que já tem `http://` ou `https://` não muda.
- O valor gravado e devolvido pela API já tem o protocolo, então o painel mostra a URL completa.
- O aviso de SSL (`cert_alert_enabled`) passa a valer também para quem digitou sem protocolo, já que vira `https://`.

## 🚧 Out of Scope

- Cair para `http://` quando `https://` falhar.
- Outros esquemas (`ftp://` etc.): continuam recusados.
- Mudar monitores já gravados.
- Monitores TCP e heartbeat (não usam URL).

## 🔍 Context

A validação fica em `internal/service/validate.go`. Hoje `isHTTPS` só olha o prefixo `https://`, e o `validateHost` do TCP recusa `://`. Verificar onde a URL do HTTP é conferida hoje, para pôr a normalização **no mesmo ponto** (criar e atualizar), uma vez só.

## ⚠️ Notes

- **Presumir HTTPS erra para serviço só em HTTP** (rede local, `192.168.x.x:8080`). O monitor vai falhar com erro de TLS até a pessoa escrever `http://`. A regra é a pedida, mas a mensagem de erro e o formulário devem deixar claro que o protocolo presumido foi `https://`.
- **Mostrar o resultado.** Se o painel mostra a URL já completa depois de salvar, a pessoa percebe o `https://` posto sozinho.
- **Espaços e maiúsculas:** tirar espaços nas pontas antes de checar o prefixo; o esquema não diferencia maiúsculas (como o `isHTTPS` já faz).
- **Teste:** `exemplo.com`, `exemplo.com:8080/x`, `HTTP://exemplo.com` e `https://exemplo.com`.

## 🏷️ Type

melhoria (usabilidade)

## ⏱️ Priority

low (pequena)

---

# 🧩 Task: Nome de monitor único

## 💡 Idea

Todos os monitores precisam ter **nome único**. Não pode haver dois com o mesmo nome.

## 🎯 Goal

Nunca confundir dois monitores na lista, nos avisos (e-mail, ntfy, webhook) e, no futuro, nas páginas públicas e nas métricas.

## 📦 Initial Scope

- Criar ou renomear um monitor com nome já usado por outro responde `409` com um código estável (por exemplo `NAME_CONFLICT`), no mesmo padrão do `MAINTENANCE_CONFLICT`.
- O painel mostra a mensagem junto ao campo Nome.
- A regra vale para os três tipos (http, tcp, heartbeat).
- Salvar um monitor com o **próprio nome** (sem mudar) não dá conflito.

## 🚧 Out of Scope

- Nome `sugerido` automático ("Monitor 2").
- Unicidade entre outras entidades (páginas, canais).

## 🔍 Context

Hoje `name` em `monitors` só tem `CHECK` de tamanho (1 a 100), sem `UNIQUE` (`0003_monitor_types.sql`). A validação do nome está em `validateName`, em `internal/service/validate.go`.

## ⚠️ Notes

- **Bancos existentes podem já ter nomes repetidos.** Uma migration com `UNIQUE` falha nesse caso. Decidir como tratar: (a) renomear os repetidos na migration (`Nome (2)`), (b) só validar na API e não criar índice, ou (c) recusar subir e pedir ajuste. Sugestão: (a).
- **Defesa dupla:** validar na API (para dar a mensagem certa) **e** um índice único no banco (para valer mesmo com duas requisições ao mesmo tempo). O SQLite tem uma conexão só, mas a checagem + gravação em passos separados ainda tem janela.
- **Maiúsculas e espaços:** `API` e `api` contam como o mesmo nome? Sugestão: sim, sem diferenciar maiúsculas e sem espaços nas pontas (`COLLATE NOCASE` no índice; `TrimSpace` na validação).
- **Importar (ideia 1):** o `pingou import` numa instância vazia não conflita, mas deve conferir nomes repetidos do arquivo.
- **Texto do erro** nasce nos arquivos de tradução (ideia 4), se ela já tiver entrado.
- **Decisões que faltam:** como tratar nomes repetidos que já existem (ver o primeiro item) e se maiúsculas contam como iguais.

## 🏷️ Type

melhoria (consistência)

## ⏱️ Priority

medium (quanto antes, menos nomes repetidos a resolver na migration)

---

# 🧩 Task: Filtrar checks por data e período

## 💡 Idea

A página de cada monitor já lista os últimos checks, do mais recente ao mais antigo, com "ver mais". Para olhar um momento do passado, é preciso clicar "ver mais" até chegar lá.

A ideia é poder **filtrar os checks por uma data ou por um período** (início e fim, com hora). Exemplo real: um incidente começou ontem às 18h56. Quero ver todos os checks das 18h às 19h para saber se a falha foi pontual ou se já vinha falhando aos poucos (lentidão crescente, falhas intercaladas).

## 🎯 Goal

Investigar o que aconteceu em volta de um incidente sem rolar a lista inteira.

## 📦 Initial Scope

- Na lista de checks do monitor, um filtro com **início** e **fim** (data e hora). Sem filtro, a lista continua como hoje (os mais recentes).
- Atalho "um dia": escolher só a data preenche das 00:00 às 23:59.
- Datas e horas no **fuso das Configurações**, como já acontece no modal de manutenção.
- "Ver mais" continua funcionando dentro do período filtrado. O total mostrado é o do período.
- Botão para limpar o filtro e voltar aos mais recentes.
- O filtro fica no endereço da página (`?from=...&to=...`).
- Na lista de incidentes do monitor, link "ver checks em volta" que abre o filtro já preenchido.
- API: `GET /api/monitors/{id}/checks` ganha `from` e `to` opcionais (RFC 3339). Validar: formato, `from` antes de `to` (`400` com `VALIDATION_ERROR`).
- Período fora da retenção (`retention_days`) não tem checks: mostrar uma mensagem que diga isso, e não só "nenhum check".
- **Limite do período:** no máximo 7 dias **e** no máximo 500 checks, o que vier primeiro (ver Notes).
- Com filtro ativo, a lista **não** recarrega a cada 15 s.

## 🚧 Out of Scope

- Filtrar por resultado (só falhas) ou por tempo de resposta.
- Gráfico do período filtrado.
- Exportar os checks filtrados (CSV).
- Filtro na lista de incidentes.

## 🔍 Context

Endpoint em `internal/handler/checks.go` (`handleListMonitorChecks`, hoje só `limit` e `offset`) e `ListChecks` no serviço e no repositório. A tabela é `web/src/components/monitor-detail/ChecksTable.jsx`, carregada por `web/src/pages/MonitorDetail.jsx`.

O índice `idx_checks_monitor_time (monitor_id, checked_at, ...)` (migration `0006`) já cobre a busca por período: **sem migration nova**.

O `<input type="datetime-local">` e a conversão do fuso já existem (`web/src/components/monitors/MaintenanceModal.jsx`, `web/src/lib/timezone.js`): reaproveitar.

## ⚠️ Notes

- **Decisões tomadas (2026-12-09):**
  1. **Sem atualização a cada 15 s com filtro ativo.** Período no passado não muda. Limpar o filtro volta a atualizar.
  2. **Limite pela quantidade de checks, não só pelo tempo.** O período vale até 7 dias **e** até 500 checks, o que vier primeiro. Um monitor com poucos checks (heartbeat diário, intervalo longo) pode olhar 7 dias. Um que faz 500 checks em 2 horas fica limitado a 2 horas.
  3. **500 checks** (subiu de 200). A cada 10 s, dá ~1h20: cabe uma hora inteira em volta de um incidente.
  4. **Filtro no endereço da página** (`?from=...&to=...`). O link fica compartilhável, recarregar a página mantém o filtro e o atalho do incidente vira só um link. Datas inválidas no endereço são ignoradas (lista sem filtro), sem quebrar a página.
  5. **Link "ver checks em volta"** em cada incidente. Abre o filtro de 1 h antes do início até o fim do incidente (ou até agora, se ainda aberto). Num incidente longo, o limite de 500 checks corta pelo fim e mantém o começo, que é a parte que mostra se já vinha falhando antes.
- **Como medir os 500 (sugestão).** Contar de verdade, com teto: `SELECT COUNT(*) FROM (SELECT 1 FROM checks WHERE monitor_id = ? AND checked_at BETWEEN ? AND ? LIMIT 501)`. Lê no máximo 501 linhas pelo índice, então é barato mesmo no perfil limite, e resolve junto o custo do `COUNT(*)` num período longo. Calcular pelo intervalo do monitor (`500 × intervalo`) seria mais simples, mas erra quando o intervalo mudou no meio do período e no heartbeat (o ping chega quando o cliente manda).
- **O que acontece quando passa de 500 (sugestão).** Devolver os 500 primeiros a partir do **início** do período, com `truncated: true` na resposta. O painel avisa: "O período tem mais de 500 checks. Mostrando até 19:23. Reduza o período para ver o resto." Recusar com `400` obrigaria a pessoa a adivinhar o tamanho certo.
- **Horário de verão:** a conversão do fuso já tratada em `timezone.js` vale aqui também.
- **Textos** nascem nos arquivos de tradução (ideia 4), se ela já tiver entrado.

## 🏷️ Type

melhoria (investigação de incidentes)

## ⏱️ Priority

medium

---

# 🧩 Task: Gráfico com 6h e 12h (mais preciso)

## 💡 Idea

Mais de uma vez quis olhar o gráfico de tempo de resposta do monitor com mais precisão, como um zoom. O menor período hoje é 24h, e nele cada ponto é a **média de 10 min**. Num monitor que checa a cada 10 s, isso junta ~60 checks por ponto, e um pico de 3 s some na média.

A ideia é ter períodos **6h** e **12h**, com pontos menores, e mostrar o **pior tempo** de cada ponto, além da média.

## 🎯 Goal

Ver com detalhe o que aconteceu nas últimas horas: se houve pico de lentidão e quando.

## 📦 Initial Scope

**Fase 1**

- Períodos novos no seletor, antes do 24h: **6h** (balde de **2 min**, 180 pontos) e **12h** (balde de **5 min**, 144 pontos, a mesma densidade do 24h).
- Só trocar o período não basta: o ganho de precisão vem do balde menor. Um 12h com balde de 10 min teria só pontos mais largos.
- Tooltip mostra também o **máximo** do ponto: "média 120 ms, máx 3.100 ms". Só HTTP/TCP; heartbeat continua com pings.
- Eixo X acompanha o período: marcas a cada **1 h** no 6h e a cada **2 h** no 12h.
- Funciona com o `?range=6h` / `?range=12h` no endereço, como os outros.
- No celular cabem 6 abas com rótulos curtos: "6 h · 12 h · 24 h · 7 d · 14 d · 30 d". Conferir em 375 px.

**Fase 2 (depois desta e da ideia 15)**

- **Arrastar no gráfico para dar zoom.** Selecionar um trecho refaz o gráfico só daquele trecho, com o balde escolhido sozinho (~150 pontos, sem ficar menor que o intervalo do monitor).
- `/stats` ganha `from` e `to`, os mesmos da ideia 15. O trecho selecionado pode abrir a lista de checks já filtrada nele.

## 🚧 Out of Scope

- Período de 1h. 6h já resolve; o zoom fino fica com a fase 2.
- Faixa mínimo–máximo desenhada no gráfico. O máximo aparece só no tooltip.
- Percentis (p95, p99).

## 🔍 Context

- Períodos e baldes: `statsRanges` em `internal/service/stats.go` (duas linhas novas). A duração tem que ser múltipla do balde (6h/2 min e 12h/5 min são).
- Consulta: `sqlChecksBuckets` em `internal/repository/queries.go`. O máximo é um `MAX(CASE WHEN success = 1 THEN latency_ms END)` na mesma consulta, e `StatsBucket` (`internal/domain/check.go`) ganha `MaxLatencyMs`. A resposta do `/stats` ganha `max_latency_ms` por balde.
- Frontend: `RANGES` em `web/src/lib/ranges.js` (com `days` fracionário: 0.25 e 0.5, e o texto `since`), `axisTicks` e tooltip em `web/src/components/monitor-detail/ResponseChart.jsx`.
- Validação do `range` no service: a mensagem "range must be 24h, 7d, 14d or 30d" passa a listar 6h e 12h.

## ⚠️ Notes

- **Decisões tomadas (2026-12-09):**
  1. **6h e 12h**, não 1h. Resolve o caso de uso sem lotar o seletor.
  2. **Máximo por ponto no tooltip** entra na fase 1.
  3. **Arrastar para dar zoom** fica para a fase 2.
- **A linha some com balde menor que o intervalo.** No 6h (balde de 2 min), um monitor que checa a cada 5 min deixa baldes vazios entre os pontos. Hoje o `linePath` quebra a linha em **todo** balde vazio, e sobrariam pontos soltos sem traço. Correção: ligar a linha por cima dos baldes vazios que **não** são trecho "sem dados" (o `gapBuckets` já sabe quais são). É só no frontend, e também melhora o 24h de monitores com intervalo acima de 10 min.
- **Retenção:** 6h e 12h cabem sempre (a mínima é 7 dias). Não aparecem bloqueados.
- **Custo:** os períodos são menores que o 24h, então a consulta lê menos linhas. O `MAX` não muda o plano (mesmo índice). Atualizar o `queryplan_test.go` se ele cobrir os períodos novos.
- **Textos** nascem nos arquivos de tradução (ideia 4), se ela já tiver entrado.

## 🏷️ Type

melhoria (investigação de incidentes)

## ⏱️ Priority

medium

---

# 🌱 Candidatas (ainda não decididas)

Surgiram no histórico de implementações. Ninguém decidiu fazer. Estão aqui para não se perder.

- **Baldes do `/stats` em fusos de meia hora** (ex.: `Asia/Kolkata`). Hoje alinhados em UTC, então os rótulos de 1 h não caem em hora cheia.

# ⏸️ Adiadas

- **Proxies confiáveis** (`PINGOU_TRUSTED_PROXIES`): rate limit por IP real quando o Pingou roda atrás de proxy.
- **Importar e exportar só monitores** em formato legível (JSON), para compartilhar configuração entre instâncias. Parte disso deve cair na ideia 1; avaliar depois dela.

# 🗑️ Descartadas

- **Bloquear IPs privados no webhook e no teste** (descartada em 2026-11-04). Já tinha sido recusada antes, porque quebraria webhooks para o n8n em rede local.
- **Tags nos monitores.** A busca parcial resolveu.
- **Chave de API com rotação.**
