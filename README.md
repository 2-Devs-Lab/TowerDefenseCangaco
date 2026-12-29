# Volante do Sertão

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

### Testes Automatizados (Core, 1.000 Ondas e Simulação)
```bash
npm test
```

## Controles

| Ação | Controle |
| --- | --- |
| Selecionar personagem | Clique no painel lateral de personagens (faixa inferior no celular em pé) ou teclas `1` a `6` |
| Posicionar personagem | Clique esquerdo em área válida (indicador **verde**); segure `Shift` para posicionar vários |
| Inspecionar / Evoluir / Especializar / Vender | Clique esquerdo em um personagem posicionado |
| Cancelar posicionamento / fechar painel | `ESC` ou clique direito rápido |
| Iniciar próxima onda | Botão **Iniciar Onda** ou tecla `N` |
| Zoom da câmera (ângulo travado estilo BTD6) | Scroll do mouse ou pinça de dois dedos — o ângulo não gira |
| Voltar ao enquadramento cheio | Botão 🎯 ou tecla `R` |
| Pausar / Retomar | Botão **Pausar** ou tecla `Espaço` |
| Esconder/mostrar menus | Botão **🙈 Esconder menus** (junto ao botão de onda) ou tecla `H` — personagens e onda ficam sempre visíveis |

## Recursos Implementados

- **Visual 3D Cartoon Cel-Shaded Artesanal:** `THREE.MeshToonMaterial` + texturas pintadas à mão (alvenaria, madeira, couro e rostos *chibi* expressivos), contornos em nanquim, membros articulados, chapéu meia-lua com estrela, muzzle flash, rastros de fumaça e números flutuantes de dano/`+Réis`. Os defensores são **personagens do cangaço** (protótipo issue #84, estilo Bloons TD 6): Soldado da Volante, Bacamarteiro, Vaqueiro Laçador, Artilheiro, Atirador de Luneta ajoelhado e Beato da Cisterna, com chapéu de couro, cartucheira, alpercatas, braços que miram e arma que recua; evoluir veste o boneco (cartucheira no nível 2, capa e estrela dourada no 3, capa dourada na especialização). O mapa tem **ângulo travado** com enquadramento do tabuleiro inteiro (só zoom), **painel lateral de bonecos** à direita no desktop (faixa inferior no celular em pé) e ambiente reforçado com rio seco, flores do sertão, vinheta de diorama e mais decoração nas bordas — mecânicas, custos, alcances e balanceamento idênticos aos das antigas torres; mobs têm cores distintas por tipo, cartucheira, alpercatas, lenço tremulando, chefes com capa e pluma, e o boi vem de manta listrada, coleira de sinos e rabo balançando.
- **Áudio Balístico Realista (Web Audio API):** Cada personagem soa como a arma de verdade, em camadas — transiente do tiro, corpo grave, mecanismo (ferrolho da luneta, alavanca da repetição) e cauda de eco do sertão: crack distante do Atirador de Luneta, estouro espalhado do bacamarte, sub-grave de artilharia do canhão, estalo do laço e jato de água benta do Beato, com variação aleatória leve a cada disparo, limite de vozes e compressor master anti-clipping.
- **Modo Limpo (menus minimizáveis):** O botão **🙈 Esconder menus** no painel da onda (ou a tecla `H`) esconde a HUD superior, o cartão do Desafio do Dia, a dica de câmera, o tutorial e o Auto-Call, deixando permanentes o painel de personagens, o botão de iniciar onda e o próprio botão para mostrar de volta — dá para posicionar personagens e chamar onda sem sair do modo limpo. Barra de chefe, avisos e o painel do personagem clicado continuam aparecendo, pois são retorno do combate. O cartão do desafio também minimiza sozinho pelo botão **—**, virando um botãozinho **📅 Desafio do Dia** que reabre o cartão. As duas preferências (`menusHidden` e `dailyCardMinimized`) persistem no save e sincronizam na nuvem pela whitelist de settings.
- **Música de Cangaço Procedural:** Baião original sintetizado sem arquivos externos (zabumba, triângulo, viola dedilhada, sanfona e baixo em Ré mixolídio, o modo nordestino da sétima menor). Calma entre as ondas, cheia durante a horda; botão 🪗 na HUD liga/desliga só a música, e o mute geral continua mandando em tudo.
- **Armaria / Loja Permanente com Créditos:** Concluir fases e conquistar novas estrelas concede Créditos permanentes para desbloquear Nível 3, Especializações (Nível 4), Patentes de Sobrecarga (`★1–★5`) e melhorias da Vila (*Muralha de Taipa*, *Cofre do Delegado* e *Comércio Justo*).
- **Login, Histórico de Partidas e Ranking Global (PostgreSQL):** Backend REST em [server.mjs](server.mjs) + schema SQL em [db/migrations/001_init.sql](db/migrations/001_init.sql) via `DATABASE_URL` (com fallback automático para `localStorage` quando offline).
- **5 Biomas Progressivos (20 níveis cada):** *Caatinga Seca* (1–20), *Pedra do Seridó* (21–40), *Encosta do Riacho* (41–60), *Serra Queimada* (61–80) e *Fortaleza do Sertão* (81–100).
- **Conquistas e Progresso:** 32 conquistas em campanha, combate, economia, personagens, sessão e desafio diário, com progresso, data de desbloqueio, retroativo para saves antigos e sincronização na nuvem. Concluir o nível 25 libera o **Atirador de Luneta** (longo alcance) e o nível 50 libera o **Beato da Cisterna** (controle em área); no Modo Livre tudo fica disponível sem gravar progresso.
- **Campanha Determinística (100 Níveis × 10 Ondas = 1.000 Ondas):** Curva suave após o nível 40, modificadores a cada 10 níveis e 10 Chefes de Região com habilidades ativas.

## Balanceamento e Dificuldade (issue #77)

Curva extrema progressiva: inimigos mais resistentes e rápidos, ondas finais bem mais pesadas (HP, quantidade e composição), armadura a partir do nível 6 e chefes/carros de boi com mais presença do meio para o fim. A sobrecarga foi domada (+24% de dano por patente, custo crescente) para **3 torres no máximo não carregarem a campanha**: é preciso construir mais torres e evoluir durante as ondas. A economia acompanha — recompensas e orçamento inicial crescem no meio/fim para esses upgrades serem viáveis sem inflar o começo.

O **Carro de Boi do Bando** estreia no nível 5 e vira presença constante das hordas: aparece nas ondas intermediárias, em comboios de 2–4 carros do meio para o fim da campanha (17 carros no nível 100), lento, muito resistente e com recompensa generosa que financia os upgrades; ao ser destruído, **4 cangaceiros descem e seguem a pé**.

A régua é reproduzível em [scripts/balance-simulation.mjs](scripts/balance-simulation.mjs) e cobrada em `npm run test:balance`: nos níveis 50, 80 e 100, 3 torres no máximo perdem a onda 10, enquanto uma defesa completa dentro do orçamento do nível vence vazando dano, mas sem perder a vila.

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
