# Lampião Defense

> Tower Defense 3D isométrico cel-shaded ambientado no sertão nordestino, com estética inspirada no universo do cangaço, xilogravura/cordel e visual cartoon de alto contraste.

## Como Jogar e Executar

### Modo Desenvolvimento
```bash
npm install
npm run dev
```
Abra `http://localhost:5173/` no navegador.

### Build em Arquivo Único HTML (Offline / Standalone)
```bash
npm run build
```
O jogo completo é empacotado em **`dist/index.html`** (arquivo único autocontido — basta abrir diretamente no navegador). Como tudo vai inline nesse HTML, o servidor o serve com `Cache-Control: no-cache`: cada visita baixa a versão atual, sem risco de jogador preso numa versão antiga. O custo é não ter cache incremental de assets; se um dia o tamanho do arquivo incomodar, o passo é separar assets versionados com cache longo e manter o single-file só como build offline.

### Testes Automatizados (Core, 1.200 Ondas e Simulação)
```bash
npm test
```

## Controles

| Ação | Controle |
| --- | --- |
| Selecionar personagem | Clique no painel lateral de personagens (faixa inferior no celular em pé) ou teclas `1` a `9` e `0`, na ordem crescente de preço das cartas |
| Posicionar personagem | Arraste a carta até o mapa (prévia de alcance acompanha) e solte, ou clique na carta e depois em área válida; segure `Shift` para posicionar vários no clique |
| Inspecionar / Evoluir / Especializar / Vender | Clique esquerdo em um personagem posicionado |
| Cancelar posicionamento / fechar painel | `ESC` ou clique direito rápido |
| Iniciar/antecipar onda | Botão de onda ou tecla `N`; com horda em campo, antecipa a próxima (até 2 ondas) com bônus de Réis visível no botão |
| Mira manual | Selecione um personagem em campo e toque/clique num inimigo para focar só nele; limpe no painel do personagem |
| Herói da partida | Escolha no painel 👑 **Heróis** do acampamento; em batalha arraste/toque na carta do herói (tecla `G`) e coloque em campo |
| Zoom da câmera (ângulo travado estilo BTD6) | Scroll do mouse ou pinça de dois dedos — o ângulo não gira |
| Voltar ao enquadramento cheio | Botão 🎯 ou tecla `R` |
| Pausar / Retomar | Botão **⏸** na lateral ou tecla `Espaço` |
| Velocidade da batalha | Botão **⏩** na lateral (1x → 2x → 4x → 6x) |
| Configurações | Botão ⚙️ no acampamento ou na HUD: volume de música/som, acessibilidade e qualidade gráfica |
| Usar habilidade do personagem | Clique no personagem posicionado e toque no botão dourado de habilidade (cooldown visível) |
| Marcar no mapa (coop) | Escolha a marcação na barra coop e clique no mapa com `Alt` |
| Usar poder em estoque | Botão do poder na lateral; Dinamite e Fogueira pedem um toque no mapa para mirar (`ESC` cancela) |
| Voltar ao acampamento | Botão **🏕️ Menu** na lateral |
| Esconder/mostrar menus | Botão **🙈 Esconder menus** (junto ao botão de onda) ou tecla `H` — personagens e onda ficam sempre visíveis |

## Recursos Implementados

- **Visual 3D Cartoon Cel-Shaded Artesanal:** `THREE.MeshToonMaterial` + texturas pintadas à mão (alvenaria, madeira, couro e rostos *chibi* expressivos), contornos em nanquim, membros articulados, chapéu meia-lua com estrela, muzzle flash, rastros de fumaça e números flutuantes de dano/`+Réis`. Os defensores são **personagens do cangaço** (protótipo issue #84, estilo Bloons TD 6): Soldado da Volante, Bacamarteiro, Vaqueiro Laçador, Artilheiro, Atirador de Luneta ajoelhado e Beato da Cisterna, com chapéu de couro, cartucheira, alpercatas, braços em dois segmentos com as mãos nas pegadas, arma sempre à frente e fora do corpo (canhão diante do artilheiro, laço acima e à frente da mão do vaqueiro), mira suave e recoil elástico; evoluir veste o boneco (cartucheira no nível 2, capa e estrela dourada no 3, capa dourada na especialização). O mapa tem **ângulo travado** com enquadramento do tabuleiro inteiro (só zoom), **painel lateral de bonecos** à direita no desktop (faixa inferior no celular em pé) e ambiente reforçado com rio seco, flores do sertão, vinheta de diorama e mais decoração nas bordas — mecânicas, custos, alcances e balanceamento idênticos aos das antigas torres; mobs têm cores distintas por tipo, cartucheira, alpercatas, lenço tremulando, chefes com capa e pluma, e o boi vem de manta listrada, coleira de sinos e rabo balançando.
- **Áudio Balístico Realista (Web Audio API):** Cada personagem soa como a arma de verdade, em camadas — transiente do tiro, corpo grave, mecanismo (ferrolho da luneta, alavanca da repetição) e cauda de eco do sertão: crack distante do Atirador de Luneta, estouro espalhado do bacamarte, sub-grave de artilharia do canhão, estalo do laço e jato de água benta do Beato, com variação aleatória leve a cada disparo, limite de vozes e compressor master anti-clipping.
- **Modo Limpo (menus minimizáveis):** O botão **🙈 Esconder menus** no painel da onda (ou a tecla `H`) esconde a HUD superior, o cartão do Desafio do Dia, a dica de câmera, o tutorial e o Auto-Call, deixando permanentes o painel de personagens, o botão de iniciar onda e o próprio botão para mostrar de volta — dá para posicionar personagens e chamar onda sem sair do modo limpo. Barra de chefe, avisos e o painel do personagem clicado continuam aparecendo, pois são retorno do combate. O cartão do desafio também minimiza sozinho pelo botão **—**, virando um botãozinho **📅 Desafio do Dia** que reabre o cartão. As duas preferências (`menusHidden` e `dailyCardMinimized`) persistem no save e sincronizam na nuvem pela whitelist de settings.
- **Música de Cangaço com Sanfona Protagonista:** Baião/forró original sintetizado sem arquivos externos, com a **sanfona de palhetas em musette** (fole respirando, vibrato nas notas longas e acorde da mão esquerda) cantando a melodia por cima de zabumba, triângulo, viola dedilhada e baixo em Ré mixolídio, o modo nordestino da sétima menor. **Trilha por momento**, com transição suave na virada do compasso e andamento deslizando: acampamento em xote calmo de fogueira, batalha intensa com variação da melodia na segunda volta, onda de chefe tensa com motivo grave martelado, vitória com floreio de sanfona subindo a escala e derrota com frase melancólica descendo devagar. **Sanfoneiro em campo reforça a trilha**: com um colocado, entra um contracanto de sanfona por cima da melodia. Nas ⚙️ **Configurações**, música e som têm **volume separado** (além de ligar/desligar e mudo geral) e ela só começa no primeiro gesto do jogador. **Estabilidade do áudio:** um único agendador de música (trocas de cena/menu não empilham trilhas), nós de cada nota/tiro desconectados ao terminar, ressincronização ao voltar de aba oculta/troca de app (sem disparar as notas atrasadas de uma vez), teto de vozes com ganho que recua na horda de tiros e limiter master mais firme — sem picotar, chiar ou saturar em onda cheia.
- **Armaria / Loja Permanente com Créditos:** Concluir fases e conquistar novas estrelas concede Créditos permanentes para desbloquear Nível 3, Especializações (Nível 4), Patentes de Sobrecarga (`★1–★5`) e melhorias da Vila (*Muralha de Taipa*, *Cofre do Delegado* e *Comércio Justo*).
- **Login, Histórico de Partidas e Ranking Global (PostgreSQL):** Backend REST em [server.mjs](server.mjs) + schema SQL em [db/migrations/001_init.sql](db/migrations/001_init.sql) via `DATABASE_URL` (com fallback automático para `localStorage` quando offline).
- **5 Biomas Progressivos (20 níveis cada):** *Caatinga Seca* (1–20), *Pedra do Seridó* (21–40), *Encosta do Riacho* (41–60), *Serra Queimada* (61–80) e *Fortaleza do Sertão* (81–120, incluindo o Capítulo 2).
- **Conquistas e Progresso:** 45 conquistas em campanha, combate, economia, personagens, sessão, desafio diário e coop, com progresso, data de desbloqueio, retroativo para saves antigos e sincronização na nuvem. Liberação progressiva dos 10 personagens: nível 10 **Cangaceiro Arrependido**, 25 **Atirador de Luneta**, 35 **Sanfoneiro**, 50 **Beato da Cisterna**, 65 **Curandeira** e 85 **Lampião, Rei do Cangaço** (herói único por partida); no Modo Livre tudo fica disponível sem gravar progresso. Quem quiser antecipar tem dois atalhos no acampamento: **cangaceiros mortos viram moeda** — o saldo de abates (total histórico menos o já gasto, sem mexer no ranking) libera consumindo a meta: Arrependido **1.000 abates**, Luneta **3.000**, Sanfoneiro **5.000**, Cisterna **8.000**, Curandeira **12.000** e Lampião **20.000**; ou **comprar com Créditos permanentes**, por preço alto escalando com o poder: Arrependido **650**, Luneta **1.100**, Sanfoneiro **1.400**, Cisterna **1.900**, Curandeira **2.400** e Lampião **4.200**. Abates de campanha, desafio diário e coop contam para o saldo (Modo Livre não). A liberação é permanente, persiste local + nuvem com anti-cheat, não cobra de novo quem já liberou por conquista e é reconhecida na validação do coop. Durante a fase, a carta bloqueada mostra só **🔒 Bloqueado** — custo, meta e botões moram no acampamento — e os nomes curtos das cartas cabem inteiros, sem quebrar. **Bonecos ordenados por preço:** cartas da batalha, grade do acampamento e abas da Armaria seguem o custo em Réis para colocar em campo, do mais barato ao mais caro (empate pelo nome), com bloqueados na posição do próprio preço: Volante **60** (`1`), Vaqueiro **70** (`2`), Bacamarte **90** (`3`), Rebelde **95** (`4`), Beato **110** (`5`), Sanfona **120** (`6`), Canhão **125** (`7`), Curandeira **130** (`8`), Luneta **150** (`9`) e Lampião **450** (`0`). Os atalhos acompanham a posição visual da carta.
- **Campanha Determinística (100 Níveis × 10 Ondas = 1.200 Ondas):** Curva suave após o nível 40, modificadores a cada 10 níveis e 10 Chefes de Região com habilidades ativas.

## Acampamento, 10 Personagens e Poderes (issue #86)

Abrir o jogo cai no **acampamento**: banner em **vídeo em animação cartoon dos cangaceiros sentados em roda de fogueira** (loop mudo, autoplay inline, ~1,8 MB otimizados de 6,6 MB; cena CSS cartunesca é o fallback se o vídeo falhar ou com `prefers-reduced-motion`), escolha de nível com **prévia do mapa** (caminho, entradas, vila, bioma, dificuldade e horda) e **botões de função que abrem painéis** — 👑 **Heróis**, 🤠 **Bando** (liberar personagens), 📋 **Desafios semanais** (recompensa diária, missões e ranking da semana), 🌳 **Talentos** (melhorar/comprar), 🎩 **Skins** (equipar e desequipar chapéus/gibões) e 🏪 **Armaria** — sem poluir a tela principal; painel fecha no ✕, tocando fora ou com `Esc`. Desafio do Dia, conquistas, ranking e conta seguem nos botões redondos. Terminar um nível volta ao acampamento ou segue para o próximo; sair da batalha pelo botão **🏕️ Menu** também volta.

A **batalha é limpa**: só mapa, personagens e HUD mínima (vidas, Réis, onda). Na lateral dos bonecos ficam sair para o menu, velocidade, pausa e os **poderes em estoque**; o modo limpo (`H`) continua escondendo o resto.

Novos personagens: **Cangaceiro Arrependido** 🔫 (dois revólveres, tiro rapidíssimo de curto alcance, nível 10), **Sanfoneiro** 🪗 (buff de cadência dos aliados no alcance, sem acumular vários, nível 35), **Curandeira** 🌿 (recupera vidas da vila aos poucos e atrasa a horda, nível 65) e **Lampião, Rei do Cangaço** 👑 (herói lendário caríssimo, dano altíssimo, limite de 1 por partida, nível 85). Todos com modelo cel-shaded, evolução visual, sons próprios e tiers na Armaria.

**Feitiços/poderes** comprados com Créditos na **Armaria** (aba 🧨 Feitiços), estoque persistido local + nuvem (teto 9 por poder, anti-cheat por whitelist): 🌧️ **Chuva de Balas** (dano em toda a horda), 🌪️ **Poeira do Sertão** (congela e atrasa), 🐎 **Reforço da Volante** (soldados temporários), 🧨 **Dinamite** (explosão onde tocar) e 🔥 **Fogueira de São João** (área em chamas no caminho). Uso com toque na lateral e cooldown por poder; no Modo Livre os poderes são liberados sem gastar estoque.

## Expansão: Diversão, Coop Social e Progressão

- **Habilidades ativas dos 10 personagens:** clique num boneco em campo e use o botão dourado no inspector, com cooldown de 35–75s — Volante em Forma, Bacamarte de Festa, Laço de Rodeio, Salva da Fortaleza, Tiro de Misericórdia, Enxurrada do Beato, Fúria do Rebelde, Forró Acelerado, Reza da Curandeira e Chuva do Rei do Cangaço. No coop, só o dono usa e o servidor valida dono/cooldown antes de retransmitir ao bando.
- **Eventos aleatórios de onda:** a partir da onda 3, eventos determinísticos pela seed (iguais no solo e no coop) podem surgir — 🌪️ Poeira na Trilha reduz alcance, 🪙 Dia de Feira rende Réis, ⚠️ Emboscada adiciona inimigos e 🌧️ Chuva Benta cura a vila e desacelera a horda.
- **Chefes com nome e fases:** chefes têm nome próprio e, ao cair para 66% e 33% de vida, entram em **Fúria** e **Última Resistência**, ganhando velocidade, armadura e escudo final, com aviso na tela.
- **Lobby público coop:** além do código/link, salas públicas aguardando aparecem no painel coop para entrar direto; o dono pode alternar pública/privada enquanto espera. A barra de batalha ganhou **emotes rápidos** e **marcação no mapa** (defender/foco/construir/perigo, clique com `Alt`).
- **Ranking de salas coop da semana:** vitória coop grava uma vez por sala/semana em `coop_weekly_results`, com score por nível, estrelas, jogadores e abates; o painel coop mostra o top da semana.
- **Árvore de talentos permanente:** 9 talentos em 3 ramos (Combate, Vila e Poderes), comprados com Créditos no acampamento e com pré-requisito do anterior — dano, cadência, alcance, Réis iniciais, vidas, reembolso, cooldown e dano de habilidade, em bônus modestos para manter a dificuldade extrema justa.
- **Coleção de chapéus e skins:** 8 itens liberados por conquistas, equipáveis no acampamento e aplicados em todo o bando (chapéu e gibão mudam de cor nos bonecos).
- **Capítulo 2 (101–120):** 20 mapas desenhados à mão com nomes e rotas autorais, desbloqueio natural após o nível 100, total de 360 estrelas e conquista final no 120. Talentos/cosméticos persistem local + nuvem com anti-cheat (whitelist, pré-requisitos e cosmético só com a conquista) na migração `db/migrations/010_expansion.sql`.

## Modo Sem Limites (issue #87)

Ao vencer um nível, a opção **♾️ Sem limites** continua no mesmo mapa em horda infinita: cada onda escala HP (exponencial), quantidade, velocidade e armadura (com tetos legíveis), com chefe a cada 5 ondas, dois a cada 10, Líder do Bando a cada 25 e comboios de carros de boi crescentes. O **recorde de ondas sobrevividas** é salvo local + nuvem com validação anti-cheat e aparece no acampamento e na tela de derrota. A recompensa em Créditos é proporcional às ondas, mas sublinear e com teto por corrida (sem farm infinito fácil), e **a cada 25 ondas sobrevividas um poder de prêmio** entra no estoque (o de menor estoque; se todos cheios, vira créditos), com anúncio celebrando. No Modo Livre dá para entrar sem gravar recorde, créditos nem prêmio.

## Balanceamento e Dificuldade (issue #77)

Curva extrema progressiva: inimigos mais resistentes e rápidos, ondas finais bem mais pesadas (HP, quantidade e composição), armadura a partir do nível 6 e chefes/carros de boi com mais presença do meio para o fim. A sobrecarga foi domada (+24% de dano por patente, custo crescente) para **3 torres no máximo não carregarem a campanha**: é preciso construir mais torres e evoluir durante as ondas. A economia acompanha — recompensas e orçamento inicial crescem no meio/fim para esses upgrades serem viáveis sem inflar o começo.

O **Carro de Boi do Bando** estreia no nível 5 e vira presença constante das hordas: aparece nas ondas intermediárias, em comboios de 2–4 carros do meio para o fim da campanha (17 carros no nível 100), lento, muito resistente e com recompensa generosa que financia os upgrades; ao ser destruído, **4 cangaceiros descem e seguem a pé**.

A régua é reproduzível em [scripts/balance-simulation.mjs](scripts/balance-simulation.mjs) e cobrada em `npm run test:balance`: nos níveis 50, 80 e 100, 3 torres no máximo perdem a onda 10, enquanto uma defesa completa dentro do orçamento do nível vence vazando dano, mas sem perder a vila.

## Coop em Salas (issue #90)

Pelo botão **👥 Coop em Sala** no acampamento, um jogador **logado** cria uma sala e recebe um código curto compartilhável (ex.: `SERTAO-7K2P`) e um link `?sala=SERTAO-7K2P`. Quem recebe digita o código ou abre o link, também logado, e entra na sala de espera — até **10 pessoas**, com lista de jogadores, pronto, nível escolhido pelo dono e chat rápido de frases prontas. Se o dono sair, a sala passa para o próximo jogador; salas expiram sem atividade.

Na partida coop o **mapa é maior** (26×26 a 34×34 conforme o bando, grade maior e mais entradas da horda), renderizado inteiro na tela com a câmera travada, e a **vila tem metade das vidas** (10 em vez de 20): cada vazamento dói o dobro. A dificuldade escala com o número de jogadores — mais inimigos, HP maior, chefes e carros de boi extras nas ondas pesadas. Os **Réis são individuais** (cada um constrói e evolui os próprios personagens; o abate credita o dono do personagem), os **poderes saem do estoque de quem usa** e o dono da sala chama as ondas. **Pausar e mudar a velocidade vale para o bando inteiro** (qualquer jogador pausa/retoma, com aviso de quem pausou) e **dar tab não para o jogo**: a simulação segue em tempo real e ressincroniza ao voltar. Clicar em **Menu** durante o coop pede confirmação antes de sair da sala e perder o vínculo com a partida. Vencer paga **Créditos para todos** e alimenta conquistas coop próprias; depois da vitória dá para continuar no **sem limites coop** com o bando junto.

O servidor é a autoridade da sala: valida login, posicionamento, Réis, poderes (estoque baixado no banco), ondas, vidas e resultado, com rate limit de criação/entrada e salas expirando. O tempo real usa SSE + POST no servidor atual, sem dependência nova; recarregar a página volta para a sala pelo link com código.

## Visual Harmonizado e Fluidez (issue #95)

O jogo usa uma **paleta fechada do sertão** ([src/scene/Palette.js](src/scene/Palette.js)) como fonte única de cor: neutros quentes (areia, couro, nanquim, pergaminho) seguram mapa e interface, e acentos saturados identificam cada personagem (aura, lenço e cartão na mesma cor), os mobs e os estados (vida, escudo, perigo). Os 5 biomas foram clareados e harmonizados, com **caminho claro, largo e legível** cuja largura escala no mapa maior do coop, fundo com menos ruído e vinheta suave — nada compete com a ação.

Personagens e mobs têm **contorno escuro fino consistente**, **sombra redonda suave** no chão e proporções um pouco mais fofas (cabeça maior, corpo mais largo), mantendo a evolução visual por nível/especialização. A interface ganhou **micro-animações elásticas**: pop ao colocar/evoluir/vender personagem, chip de Réis pulando ao ganhar, vinheta vermelha e chip de vidas ao tomar dano, botões e cartões que respondem ao toque, modais e telas entrando com pop e números flutuantes com entrada elástica — tudo respeitando `prefers-reduced-motion`.

A **qualidade é adaptativa automática** ([src/core/AdaptiveQuality.js](src/core/AdaptiveQuality.js)): o FPS real sobe/desce degraus (resolução, sombra projetada e tamanho do mapa de sombra, teto de efeitos, poeira/aves e números flutuantes) com histerese para não oscilar, mirando 60fps em onda cheia e no coop. No degrau baixo a sombra projetada sai, mas a sombra redonda de contato continua ancorando os bonecos.

## Desafio Diário Compartilhado (issue #76)

Todo dia um desafio novo, **igual para todo mundo**: a seed deriva só da data civil em `America/Sao_Paulo`, então mapa, modificador e ondas são os mesmos para quem jogar naquele dia. O cartão **Desafio do Dia** na HUD mostra nível equivalente, modificador, seu melhor resultado, contagem regressiva para o próximo desafio e os contadores da comunidade. Dá para compartilhar o resultado em versos de cordel (Web Share API, com copiar texto como fallback) e o link `?desafio=AAAA-MM-DD` abre direto o desafio daquela data — histórico vale, data futura não. O resultado **não afeta a campanha** (sem créditos, estrelas ou progresso), mas alimenta três conquistas próprias: primeiro desafio, primeira vitória e 3 dias seguidos.

Os contadores do servidor são agregados e anônimos, como a telemetria: só data, resultado, ondas e duração somados na tabela `daily_challenge_counters` ([db/migrations/005_daily_challenge.sql](db/migrations/005_daily_challenge.sql)), com validação (sem data futura) e rate limit. Nenhum identificador de jogador é gravado.

- `POST /api/daily-challenge/result` — registra um resultado (`{ date, result, wavesCleared, stars, durationSec }`).
- `GET /api/daily-challenge/summary` — tentativas, vitórias, taxa de vitória, ondas e duração médias por data.

## Ranking Global

Quem tem mais conquistas, fases e estrelas aparece no topo. Pontuação: **nível desbloqueado × 40 + estrelas × 10 + conquistas × 30 + fases concluídas × 5**; desempate por abates e por quem alcançou primeiro. Com a dificuldade nova, fechar fase com 3 estrelas e caçar conquistas pesa de verdade. A contagem de conquistas é derivada no servidor dos ids desbloqueados validados pela whitelist — número solto do cliente não entra.

## Telemetria de Playtest (agregada e anônima)

Para medir em quais níveis os jogadores abandonam, o cliente envia apenas três eventos — `level_start`, `level_complete` (vitória ou derrota) e `level_abandon` (saiu/trocou de nível sem concluir) — com número do nível e duração. **Nenhum identificador de jogador, IP ou sessão é gravado**: o servidor mantém só contadores por nível/evento na tabela `telemetry_level_counters` ([db/migrations/002_telemetry.sql](db/migrations/002_telemetry.sql)), com validação e rate limit. Modo Livre não gera telemetria e falha de envio é silenciosa (offline não afeta o jogo).

- `POST /api/telemetry` — registra um evento (`{ event, level, durationSec }`).
- `GET /api/telemetry/summary` — contadores públicos por nível: inícios, conclusões, abandonos, taxa de abandono e duração média de conclusão. É a leitura para achar o nível onde o playtest trava.

## Deploy na Discloud + PostgreSQL

1. Copie `.env.example` para `.env` (ou configure as variáveis no painel da Discloud):
   - `DATABASE_URL=postgresql://usuario:senha@host:5432/banco`
   - `JWT_SECRET=<chave aleatória com 32+ caracteres>` (obrigatória com banco/produção; sem ela o servidor recusa subir)
   - `PORT=8080`
2. As tabelas (`users`, `user_progress`, `match_history`) são criadas automaticamente na inicialização via `db/migrations/001_init.sql`.
3. Para gerar o pacote `.zip` pronto para upload na Discloud:
   ```bash
   npm run zip:discloud
   ```

## Documentação

- [Game Design Document (GDD)](docs/GDD.md)
- [Arquitetura Técnica](docs/ARQUITETURA.md)
- [Epics e Tasks (Backlog)](docs/EPICS_E_TASKS.md)

## Licença

Este projeto é distribuído sob a licença [MIT](LICENSE). Você pode usar, copiar, modificar e distribuir o código, mantendo o aviso de copyright.

## Estilo Gráfico Cartoon Saturado

A partir do vídeo de referência enviado pelo Ramon, o visual foi empurrado para o **desenho animado saturado** (só princípios de estilo, nenhuma arte copiada; tema sertão/cangaço mantido): paleta chapada e viva na fonte única ([src/scene/Palette.js](src/scene/Palette.js), com tokens `CARTOON_STYLE`), **contorno escuro grosso** consistente em personagens, mobs e props, gradiente toon de 3 bandas e luz mais plana com sombras suaves.

Os **bonecos ficaram mais fofos** — cabeça grande, corpo compacto e largo, arma proporcionalmente maior e legível, sempre fora do corpo com as mãos nas pegadas — e os **mobs mais redondos e coloridos por tipo**. O **mapa virou desenho**: fundo liso saturado por bioma sob céu vivo, **caminho de pedra claro, largo e sinuoso** com bordas grossas em nanquim e calçamento desenhado, decoração cartoon concentrada nas bordas e pouco ruído no miolo, com leitura instantânea no solo e no coop maior.

O **menu de início/acampamento** ficou cartunesco: banner em vídeo cartoon dos cangaceiros na fogueira sobre o cenário colorido do sertão (sol, nuvens, morros e mandacarus como fallback), título grande, **botão verde gigante JOGAR** e **botões redondos** embaixo (Armaria, Conquistas, Ranking, Conta, Como jogar, Foto e Configurações), mantendo todas as funções. As **cartas laterais** mostram retrato grande, nome curto inteiro, preço em faixa e, nos bloqueados, só **cadeado + Bloqueado** (detalhe de liberação só no acampamento); a **HUD** ficou simples, com coração/vidas, Réis, onda e acelerar em destaque.

## Retenção e Profundidade

**Retenção:** recompensa diária no painel 📋 Desafios semanais do acampamento com sequência de dias (15 a 90 créditos, quebra ao pular um dia), 5 missões semanais (vencer níveis, abates, poderes, chefes e desafios do dia) e **ranking semanal** ao lado do global, zerando toda segunda-feira. Estado persiste local e na nuvem (`retention_json`, migration `009`), com validação anti-cheat no servidor: sem data futura, semana atual e tetos de pontos/métricas.

**Profundidade:** cada bioma tem identidade jogável — Caatinga favorece balístico, Pedra do Seridó ecoa explosivo/perfuração, Encosta do Riacho tem lama e controle mais forte, Serra Queimada potencializa queimadura e Fortaleza dá alcance/perfuração. Novos inimigos forçam estratégia: **Couraceiro Blindado** resiste a balístico e cai para explosivo/perfuração, **Corredor de Pólvora** é velocista frágil que pede controle e **Meizinheiro do Bando** cura aliados próximos e vira prioridade de alvo. Sinergias por proximidade premiam posicionamento: Sanfona+Curandeira curam mais, Luneta+Sanfona e Bacamarte+Vaqueiro batem mais forte, Beato+Cisterna seguram melhor e Volante perto do Lampião atira mais rápido.

## Polimento, Ranking Semanal e Mapa no Modo Limpo

O **ranking semanal** mostra posição, pontos da semana e estado vazio claro quando ninguém pontuou; abrir o ranking sincroniza o progresso antes de ler, para pontos recém-ganhos aparecerem. Os **chips de valores do bando** (vidas, Réis, créditos e onda) têm fundo que acompanha o texto inteiro, sem cortar números grandes.

**Polimento:** a tela de vitória traz estatísticas completas da partida (ondas, vidas, abates, chefes, tempo, créditos, estrelas e pontos da semana) e botão **Compartilhar em cordel** em qualquer modo; o celular vibra leve ao perder vida e na vitória; e o acampamento ganhou **modo foto** (botão Foto), que limpa a cena e gera imagem com estatísticas para compartilhar ou baixar.

No **mobile**, esconder os menus amplia um pouco o enquadramento do mapa aproveitando o espaço liberado — em retrato e paisagem, com limite calculado para não cortar caminho, vila nem spawns — e mostrar os menus volta ao enquadramento normal, sem apagar o zoom de pinça do jogador.


## Mapa, Configurações, Jogabilidade e Heróis

**Mapa antes de entrar:** o acampamento e o seletor de níveis mostram a prévia do mapa do nível escolhido — caminho(s) desenhados, entradas da horda, vila, bioma, dificuldade (💀), modificador, total de inimigos, carros de boi e chefes. No seletor, tocar num nível (inclusive bloqueado) só mostra o mapa; jogar é pelo botão **▶ Jogar nível** da prévia.

**Botão de configurações:** ⚙️ no acampamento e na HUD reúne **volume separado de música e som** (sliders, além de ligar/desligar música e mudo geral), vibração, **acessibilidade** (tamanho do texto normal/grande/extragrande, alto contraste, cores para daltonismo na interface e na prévia de posicionamento, menos movimento) e **qualidade gráfica** (automática por FPS ou fixa baixa/média/alta), velocidade padrão e auto-call. Persiste local e na nuvem pela whitelist de settings, com merge pela escolha mais recente; Modo Livre continua só local.

**Jogabilidade:** **mira manual** — com um personagem selecionado, tocar num inimigo fixa o foco estrito nele (marcador rosa) até ele morrer ou a mira ser limpa no painel; **arrastar e soltar** a carta do personagem/herói até o mapa com prévia de alcance (soltar fora/inválido cancela sem cobrar, clique tradicional continua); velocidade até **6x**; e **onda antecipada** de verdade — chamar a próxima com a horda em campo sobrepõe até duas ondas e paga bônus de Réis proporcional ao risco, visível no botão antes de chamar. No coop, velocidade, onda antecipada (bônus para todo o bando), mira manual e herói são validados e retransmitidos pelo servidor da sala.

**Heróis:** painel próprio 👑 **Heróis** no acampamento para escolher antes da partida. **Zé do Rifle** já vem liberado; **Maria Bonita** (5.000), **Corisco Bravo** (15.000), **Dadá da Serra** (35.000), **Volta Seca** (70.000) e **Lampião Lendário** (120.000) liberam pelo **total histórico de abates**, sem consumir o saldo de personagens. Em batalha o herói é uma carta própria: coloca uma única vez por partida/jogador pagando Réis, entra em patamar forte (nível 3 com multiplicadores), não evolui nem vende e tem habilidade própria com cooldown. A escolha persiste local + nuvem em `progression_json`; o servidor deriva o desbloqueio do total de abates sanitizado (alegar desbloqueio no payload não libera) e, no coop, valida herói/abates/custo/um por jogador contra a conta. Modo Livre libera todos só localmente, sem virar progresso na nuvem.

## Ordenação por valor e layout responsivo

Todas as listas compráveis ou liberáveis seguem do menor ao maior valor: bando e catálogo coop por Réis, feitiços da Armaria/barra por créditos, heróis por abates e custo em campo, talentos e patentes da Armaria por créditos, missões semanais por recompensa e skins por progressão da conquista dentro de chapéus/gibões. A batalha foi auditada em desktop, celular em retrato e paisagem: cartas têm espaço para nome e preço, e Iniciar Onda, Auto-Call, controles, feitiços e Esconder menus cabem sem cortar nem sair da tela.

## Steam, desktop e PWA

O mesmo jogo roda na web, como PWA instalável no celular e empacotado com
Electron para Windows, macOS arm64 (Apple Silicon M1 ou superior) e Linux (base da futura build Steam), com tela
cheia (F11), suporte a controle, save local e sincronização pela conta/nuvem
existente. A integração Steam é opcional e só liga com App ID e módulo
configurados, sem quebrar a web. Fora da Steam, o desktop se atualiza
sozinho pelas GitHub Releases: verifica ao abrir, baixa em segundo plano
e instala ao reiniciar/fechar.

```bash
npm run desktop:dev
npm run desktop:win
npm run desktop:mac
npm run desktop:linux
```

Passo a passo de Steam Direct, checklist de materiais da loja e o que falta
do Ramon/2DevsLab estão em
[`docs/STEAM_E_PLATAFORMAS.md`](docs/STEAM_E_PLATAFORMAS.md).
