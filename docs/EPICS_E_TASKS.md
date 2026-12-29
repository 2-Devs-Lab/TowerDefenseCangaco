# Backlog — Epics e Tasks | Volante do Sertão

Este documento organiza o desenvolvimento do **Volante do Sertão** (*Trincheira da Caatinga*) em **8 Epics** e **42 Tasks** ordenadas por dependência técnica, priorização (`P0` Crítica, `P1` Alta, `P2` Média) e porte (`P` Pequeno, `M` Médio, `G` Grande).

---

## Visão Geral do Progresso

| Epic | Título | Prioridade | Tasks | Dependências |
| --- | --- | :---: | :---: | --- |
| [EPIC-01](#epic-01-fundação-do-projeto-e-motor-3d-isométrico) | Fundação do Projeto e Motor 3D Isométrico | P0 | 5 | — |
| [EPIC-02](#epic-02-cenário-do-sertão-e-5-biomas-progressivos) | Cenário do Sertão e 5 Biomas Progressivos | P0 | 6 | EPIC-01 |
| [EPIC-03](#epic-03-campanha-determinística-100-níveis--10-ondas) | Campanha Determinística (100 Níveis × 10 Ondas) | P0 | 5 | EPIC-01 |
| [EPIC-04](#epic-04-hordas-do-cangaço-e-chefes-de-região) | Hordas do Cangaço e Chefes de Região | P0 | 6 | EPIC-02, EPIC-03 |
| [EPIC-05](#epic-05-torres-de-defesa-combate-e-upgrades) | Torres de Defesa, Combate e Upgrades | P0 | 6 | EPIC-02, EPIC-04 |
| [EPIC-06](#epic-06-economia-em-réis-e-balanceamento-1100) | Economia em Réis e Balanceamento (1–100) | P0 | 4 | EPIC-03, EPIC-05 |
| [EPIC-07](#epic-07-interface-hud-pt-br-e-fluxo-de-campanha) | Interface (HUD PT-BR) e Fluxo de Campanha | P0 | 5 | EPIC-05, EPIC-06 |
| [EPIC-08](#epic-08-persistência-polimento-áudio-e-empacotamento) | Persistência, Polimento, Áudio e Empacotamento | P1 | 5 | EPIC-07 |

---

## EPIC-01: Fundação do Projeto e Motor 3D Isométrico

**Objetivo:** Estabelecer o ambiente web com Three.js, loop de simulação estável com controle de velocidade, câmera ortográfica isométrica interativa e pipeline de build para arquivo único HTML.

**Critério de Conclusão (DoD):** Cena 3D renderizando a 60 FPS no navegador com câmera orbitando/dando zoom suavemente, loop de simulação com suporte a `1x/2x/4x` e build standalone funcionando.

### Tasks

- [x] **TASK-01.1** `[P0][P]` **Configurar projeto Web + Three.js e build para arquivo único HTML**
  - Criar `package.json`, `index.html`, `vite.config.js` (com `vite-plugin-singlefile`) e ponto de entrada `src/main.js`.
  - **Aceite:** `npm run dev` sobe a aplicação sem erros e `npm run build` gera `dist/index.html` autocontido abrível diretamente no navegador.

- [x] **TASK-01.2** `[P0][M]` **Implementar `GameEngine`, `GameState` e `EventBus` (`src/core/`)**
  - Loop baseado em `requestAnimationFrame` com clamp de `dt`, sub-stepping automático em `2x`/`4x`, pausa limpa e máquina de estados (`MENU`, `PREPARING`, `PLAYING`, `PAUSED`, `VICTORY`, `DEFEAT`).
  - **Aceite:** Velocidades `1x`, `2x`, `4x` e pausa funcionam sem travamentos ou saltos bruscos de posição.

- [x] **TASK-01.3** `[P0][M]` **Configurar `SceneManager` com iluminação quente do sertão e sombras (`src/scene/`)**
  - `WebGLRenderer` com antialiasing, shadow map PCF suave, luz direcional solar quente, `HemisphereLight` terrosa e `FogExp2` simulando atmosfera poeirenta.
  - **Aceite:** Objetos de teste projetam sombras nítidas com tonalidade quente e redimensionamento responsivo da janela.

- [x] **TASK-01.4** `[P0][M]` **Implementar `IsometricCamera` interativa (`src/scene/IsometricCamera.js`)**
  - Câmera ortográfica em ângulo isométrico clássico com zoom via scroll (limites mín./máx.) e rotação orbital suave arrastando com o botão direito do mouse (bloqueando menu de contexto no canvas).
  - **Aceite:** Scroll aproxima/afasta mantendo foco no mapa; arraste com botão direito gira suavemente sem perder enquadramento.

- [x] **TASK-01.5** `[P1][P]` **Criar utilitários base (`src/utils/PRNG.js` e `MathUtils.js`)**
  - Implementar gerador pseudoaleatório determinístico `Mulberry32` com seed numérica e funções auxiliares (`lerp`, `clamp`, projeção 3D→2D para HUD flutuante).
  - **Aceite:** Mesma seed produz sequência idêntica em execuções repetidas.

---

## EPIC-02: Cenário do Sertão e 5 Biomas Progressivos

**Objetivo:** Construir o mundo 3D estilizado do sertão nordestino com solo rachado ocre, trilha sinuosa, vegetação da caatinga, vila/poço artesiano e variação visual nos 5 biomas da campanha.

**Critério de Conclusão (DoD):** Qualquer nível de 1 a 100 renderiza um cenário coerente com seu bioma, trilha legível, obstáculos naturais e vila/poço como objetivo final.

### Tasks

- [ ] **TASK-02.1** `[P0][M]` **Gerar textura procedural de solo rachado ocre e trilha de terra batida**
  - Criar `CanvasTexture` procedural para solo seco rachado e estrada de terra batida com contraste claro entre área edificável e rota dos inimigos.
  - **Aceite:** Trilha é imediatamente distinguível do terreno edificável em todos os ângulos da câmera.

- [ ] **TASK-02.2** `[P0][G]` **Construir `MapBuilder` com terreno, cânions de pedra e trilha sinuosa**
  - Gerar malha de grid/terreno, recortar/demarcação visual da trilha sinuosa a partir de waypoints, erguer cânions e rochas nas bordas/áreas não edificáveis.
  - **Aceite:** Mapa renderiza trilha contínua da entrada até a vila com cânions delimitando a arena.

- [ ] **TASK-02.3** `[P0][M]` **Modelar proceduralmente vegetação da caatinga e props regionais (`AssetFactory`)**
  - Criar geradores estilizados (com cache de geometria/material) para: mandacarus, xique-xiques, arbustos secos, lajedos e cercas de pau-a-pique.
  - **Aceite:** Props são distribuídos deterministicamente fora da trilha e fora dos slots centrais críticos sem impactar FPS.

- [ ] **TASK-02.4** `[P0][M]` **Construir a Vila Sertaneja e o Poço Artesiano (objetivo final)**
  - Modelar casario simples de taipa/barro, poço artesiano com cobertura de madeira/balde e indicador visual de dano quando a vila sofre impacto.
  - **Aceite:** Objetivo final claramente identificável ao fim da rota, com feedback visual quando um inimigo alcança a vila.

- [ ] **TASK-02.5** `[P0][M]` **Implementar os 5 Biomas Progressivos (`src/scene/BiomeConfig.js`)**
  - Configurar paletas, cor de luz/névoa, intensidade de sol e densidade de props para:
    1. *Caatinga Seca* (1–20)
    2. *Pedra do Seridó* (21–40)
    3. *Encosta do Riacho* (41–60)
    4. *Serra Queimada* (61–80)
    5. *Fortaleza do Sertão* (81–100)
  - **Aceite:** Alternar entre níveis de biomas distintos transforma visivelmente terreno, luz, atmosfera e adereços.

- [ ] **TASK-02.6** `[P1][P]` **Adicionar partículas atmosféricas de poeira do sertão**
  - Sistema leve de partículas flutuantes ao vento (intensificado automaticamente em níveis com modificador de tempestade de poeira).
  - **Aceite:** Poeira sutil reforça a ambientação sem prejudicar a leitura tática.

---

## EPIC-03: Campanha Determinística (100 Níveis × 10 Ondas)

**Objetivo:** Implementar o gerador matemático determinístico que produz os 100 níveis e suas 1.000 ondas sem arrays manuais extensos, incluindo rotas variadas e modificadores a cada 10 níveis.

**Critério de Conclusão (DoD):** Todos os 100 níveis possuem rotas válidas, 10 ondas coerentes com chefes nas ondas 5 e 10, e modificadores ativos nos marcos corretos.

### Tasks

- [ ] **TASK-03.1** `[P0][G]` **Implementar `LevelGenerator` determinístico (níveis 1 a 100)**
  - Gerar para cada nível `1..100`: bioma correspondente, seed fixa, traçado de rota (simples ou bifurcada), posições de trechos especiais (lama/cascalho), orçamento inicial de Réis e nome regional da fase.
  - **Aceite:** Todos os 100 níveis geram caminhos sem auto-interseção, com área edificável suficiente e reprodutibilidade de 100%.

- [ ] **TASK-03.2** `[P0][G]` **Implementar `WaveGenerator` (10 ondas por nível = 1.000 ondas)**
  - Fórmula determinística combinando quantidade, intervalos de spawn, mistura de arquétipos, picos de velocidade e inserção garantida de **Chefe de Bando** nas ondas 5 e 10 (e **Chefe de Região** na onda 10 dos níveis múltiplos de 10).
  - **Aceite:** Qualquer nível `1..100` retorna exatamente 10 ondas balanceadas e escalonadas sem arrays fixos de 1.000 entradas.

- [ ] **TASK-03.3** `[P0][M]` **Implementar `BalanceCurves` (HP, Armadura e Velocidade 1–100)**
  - Curva exponencial controlada nos níveis 1–40 com suavização progressiva nos níveis 41–100; introdução gradual de armadura com teto seguro e teto de velocidade.
  - **Aceite:** Script/teste de validação confirma progressão monotônica suave sem overflow ou degraus impossíveis.

- [ ] **TASK-03.4** `[P0][M]` **Implementar sistema de `Modifiers` a cada 10 níveis**
  - Suportar e aplicar modificadores especiais:
    - *Tempestade de Poeira / Vento* (reduz alcance visual/torres)
    - *Rotas Bifurcadas* (dois caminhos convergentes)
    - *Trechos de Lama / Cascalho* (zonas de terreno especial na trilha)
    - *Couro Curtido* (resistência balística/elemental)
  - **Aceite:** Níveis múltiplos de 10 exibem ícone/aviso do modificador e aplicam o efeito real na simulação.

- [ ] **TASK-03.5** `[P0][M]` **Implementar `WaveSystem` (spawner, progresso e auto-call)**
  - Gerenciar filas de spawn por sub-grupos, intervalo entre inimigos, disparo manual de próxima onda, modo **auto-call** opcional e detecção de vitória ao zerar a onda 10.
  - **Aceite:** Ondas respeitam `1x/2x/4x`, não vazam timers ao reiniciar nível e encerram corretamente o nível na onda 10.

---

## EPIC-04: Hordas do Cangaço e Chefes de Região

**Objetivo:** Criar os modelos 3D estilizados, comportamentos de movimentação e habilidades de todos os inimigos do cangaço, incluindo Chefes de Bando e Chefes de Região.

**Critério de Conclusão (DoD):** Todos os arquétipos percorrem trilhas simples e bifurcadas com animação de marcha, barras de vida funcionais e habilidades de chefes operacionais.

### Tasks

- [ ] **TASK-04.1** `[P0][M]` **Implementar `PathSystem` com suporte a rotas bifurcadas e lama/cascalho**
  - Seguir waypoints suavemente com orientação do modelo na direção do deslocamento, tracking de progresso total (para priorização de alvo "Primeiro/Mais Próximo da Vila") e leitura de zonas de terreno.
  - **Aceite:** Inimigos seguem ambas as ramificações em mapas bifurcados e reagem a zonas de lama/cascalho.

- [ ] **TASK-04.2** `[P0][M]` **Criar arquitetura base de `Enemy` (HP, armadura, status e barra de vida)**
  - Suporte a dano balístico/explosivo/perfurante, cálculo de armadura, debuffs acumuláveis/renovados (`slow`, `burn`, `bleed`, `stun`), barra de HP 3D acima da unidade e remoção limpa ao morrer ou atingir a vila.
  - **Aceite:** Status expiram corretamente e dano reduz HP respeitando armadura e perfuração.

- [ ] **TASK-04.3** `[P0][G]` **Modelar 3D os inimigos base: Cabra/Jagunço, Coiteiro/Escoteiro e Cangaceiro de Rifle**
  - *Cabra / Jagunço:* chapéu de couro meia-lua e gibão.
  - *Coiteiro / Escoteiro:* silhueta ágil/veloz com lenço leve.
  - *Cangaceiro de Rifle:* bornais, cartucheira cruzada e armadura leve.
  - Animação procedural de caminhada/balanço para dar vida às hordas.
  - **Aceite:** Os três tipos são claramente diferenciáveis à primeira vista na câmera isométrica.

- [ ] **TASK-04.4** `[P0][M]` **Modelar e integrar o Chefe de Bando (Ondas 5 e 10)**
  - Escala maior, lenço colorido chamativo, chapéu adornado, alta vida, resistência parcial a controle de grupo e integração com a barra destacada de chefe na HUD.
  - **Aceite:** Chefe de Bando entra com destaque visual/UI nas ondas 5 e 10 de todo nível.

- [ ] **TASK-04.5** `[P0][G]` **Implementar Chefes de Região (Níveis 10, 20, ..., 100) com habilidades ativas**
  - Implementar as 3 habilidades de Chefe de Região com telegráfia visual clara e cooldown:
    1. **Escudo Temporário** (absorve dano por X segundos)
    2. **Aceleração do Bando** (buff de velocidade em inimigos próximos)
    3. **Cura em Área** (regenera % de HP de aliados ao redor)
  - **Aceite:** Cada chefe de nível múltiplo de 10 usa sua habilidade com efeito visual legível e sem travar a simulação.

- [ ] **TASK-04.6** `[P1][P]` **Feedback visual de acerto, morte e dano à vila**
  - Flash de impacto no inimigo, animação rápida de queda/fumaça ao ser abatido e alerta visual na vila quando um inimigo escapa.
  - **Aceite:** Combate tem leitura clara mesmo em velocidade `4x`.

---

## EPIC-05: Torres de Defesa, Combate e Upgrades

**Objetivo:** Implementar o posicionamento tático com prévia verde/vermelha, as 4 torres regionais com modelos 3D evolutivos (níveis 1–3 + sobrecarga/especializações tardias) e todo o motor de combate e projéteis.

**Critério de Conclusão (DoD):** Jogador consegue posicionar, evoluir, especializar e vender qualquer uma das 4 torres com comportamento de ataque distinto e evolução visual clara.

### Tasks

- [ ] **TASK-05.1** `[P0][G]` **Implementar `GridPlacementSystem` com prévia de alcance e indicador verde/vermelho**
  - Raycasting sobre o terreno, validação de células livres (fora da trilha, cânions, vila e outras torres), ghost 3D da torre + anel de alcance translúcido colorido em **verde** (válido) ou **vermelho** (inválido).
  - **Aceite:** Impossível construir sobre a trilha ou sobre outra torre; feedback instantâneo ao mover o mouse.

- [ ] **TASK-05.2** `[P0][G]` **Modelar 3D e implementar as 4 torres base (`src/entities/Tower.js`)**
  - **Atirador (Volante):** rifle/carabina, tiro rápido de longo alcance em alvo único.
  - **Bacamarteiro / Morteiro:** tiro em arco com explosão AoE e nuvem de fumaça.
  - **Laçador / Cerca de Espinhos:** dano leve + desaceleração (slow) no trecho.
  - **Canhão do Sertão / Foguetão:** disparo pesado de altíssimo dano / perfurante contra chefes.
  - **Aceite:** Cada torre rotaciona para o alvo, respeita alcance/cadência e cumpre claramente seu papel tático.

- [ ] **TASK-05.3** `[P0][M]` **Implementar `CombatSystem` e `Projectile` (direto, arco AoE, slow, perfurante)**
  - Seleção de alvo (prioridade: mais avançado na rota / foco em chefe opcional), projéteis com trajetória balística/arco, explosão em área, perfuração em linha e aplicação de debuffs.
  - **Aceite:** Projéteis atingem alvos corretamente inclusive em `4x` sem atravessar inimigos.

- [ ] **TASK-05.4** `[P0][M]` **Implementar sistema de Upgrades (Níveis 1 → 2 → 3) com evolução visual 3D**
  - Cada nível melhora dano, alcance, cadência ou efeito especial e adiciona detalhes visuais no modelo 3D (trincheira de madeira/pedra, bandeira, cano reforçado, adereços).
  - **Aceite:** Diferença visual entre níveis 1, 2 e 3 é perceptível diretamente no tabuleiro.

- [ ] **TASK-05.5** `[P0][M]` **Implementar Patentes de Sobrecarga / Especializações para níveis altos**
  - A partir dos níveis avançados (ou ao atingir nível 3), liberar 2 caminhos de especialização por torre (*Olho de Gavião* vs *Rajada*, *Pólvora Brava* vs *Brasa Viva*, *Espinho de Mandacaru* vs *Rede de Laço*, *Quebra-Couro* vs *Foguetão de Cordel*) com upgrades extras de sobrecarga escaláveis.
  - **Aceite:** Torres especializadas conseguem acompanhar o escalonamento de HP até o nível 100.

- [ ] **TASK-05.6** `[P1][P]` **Implementar `VfxSystem` de combate (explosões, fumaça, rastros e números)**
  - Efeitos leves de disparo, fumaça do bacamarte, explosão do canhão, aura de slow do laçador e indicadores discretos de crítico/escudo.
  - **Aceite:** VFX reutiliza geometrias/pools e mantém performance fluida em ondas lotadas.

---

## EPIC-06: Economia em Réis e Balanceamento (1–100)

**Objetivo:** Construir a economia em Réis com ajuste anti-inflação e validar matematicamente a jogabilidade da campanha inteira (nível 1 ao nível 100).

**Critério de Conclusão (DoD):** Economia sustenta uma progressão desafiadora e vencível do nível 1 ao 100 sem inflação quebrada nem paredes intransponíveis.

### Tasks

- [ ] **TASK-06.1** `[P0][M]` **Implementar `EconomySystem` em Réis (`src/systems/EconomySystem.js`)**
  - Gerenciar saldo de Réis, ganho por abate (com curva anti-inflação), bônus por fim de onda, bônus por chamada antecipada de onda e bônus de conclusão do nível.
  - **Aceite:** Todas as transações atualizam o estado via `EventBus` e impedem saldo negativo.

- [ ] **TASK-06.2** `[P0][P]` **Implementar custo de construção, upgrade, sobrecarga e venda (reembolso parcial)**
  - Rastrear `totalInvested` por torre e devolver 70% em Réis ao vender, removendo a torre e liberando imediatamente a célula no grid.
  - **Aceite:** Vender uma torre devolve exatamente 70% arredondado e permite construir outra na mesma célula.

- [ ] **TASK-06.3** `[P0][M]` **Criar simulador/teste de balanceamento para os 100 níveis**
  - Script Node (`scripts/validate-balance.mjs`) que avalia todos os 100 níveis × 10 ondas verificando: HP total da onda vs DPS médio esperado, renda total em Réis vs custo de torres/upgrades e integridade dos modificadores.
  - **Aceite:** Relatório automatizado valida os 100 níveis sem anomalias matemáticas (NaN, HP negativo, economia insuficiente).

- [ ] **TASK-06.4** `[P1][P]` **Ajustar sistema de estrelas (1 a 3 estrelas) por desempenho**
  - Calcular estrelas ao concluir o nível com base na % de vida preservada da vila e registrar o melhor resultado no progresso.
  - **Aceite:** Rejogar um nível com desempenho melhor atualiza as estrelas sem regredir recordes anteriores.

---

## EPIC-07: Interface (HUD PT-BR) e Fluxo de Campanha

**Objetivo:** Desenvolver uma interface minimalista em Português do Brasil com identidade visual de xilogravura/cordel, controles de ritmo, painel flutuante de torres e seletor rápido dos 100 níveis.

**Critério de Conclusão (DoD):** Fluxo completo jogável sem depender de console: seleção de nível, construção/upgrade/venda, controle de ondas/velocidade, vitória, derrota e reinício.

### Tasks

- [ ] **TASK-07.1** `[P0][M]` **Criar identidade visual CSS de Xilogravura / Cordel (`src/ui/styles/cordel.css`)**
  - Paleta pergaminho/ocre/nanquim/vermelho-barro, bordas entalhadas estilizadas, botões táteis responsivos e HUD que ocupa o mínimo de área sobre o canvas 3D.
  - **Aceite:** Interface legível em resoluções desktop e telas menores (1280×720+) sem obstruir o mapa.

- [ ] **TASK-07.2** `[P0][M]` **Implementar HUD Superior e Barra de Controles (`HudController.js`)**
  - Exibir: **Vidas**, **Réis**, **Nível (`1–100`)**, **Onda (`1–10`)**, badge do **Bioma / Modificador Ativo**.
  - Botões: **Próxima Onda**, toggle **Auto-Call**, velocidade **`1x` / `2x` / `4x`**, **Pausa**, **Reiniciar** e **Níveis**.
  - Barra destacada de **Chefe** quando Chefe de Bando ou Chefe de Região estiver ativo.
  - **Aceite:** Todos os contadores atualizam em tempo real e todos os atalhos (`Espaço`, `1–4`, `ESC`, `N`) funcionam.

- [ ] **TASK-07.3** `[P0][M]` **Implementar Barra de Torres e Painel Flutuante de Upgrade/Venda (`TowerMenu.js`)**
  - Cartões das 4 torres com custo em Réis, estado desabilitado quando faltar dinheiro e tooltip breve de papel tático.
  - Ao clicar numa torre posicionada: abrir painel flutuante ancorado à posição 3D na tela com stats atuais, botão **Evoluir** (níveis 1–3), escolha de **Especialização/Sobrecarga** e botão **Vender (+Réis)**.
  - **Aceite:** Painel reposiciona-se corretamente ao rotacionar/dar zoom e fecha ao clicar fora ou apertar `ESC`.

- [ ] **TASK-07.4** `[P0][M]` **Implementar Seletor Rápido dos 100 Níveis (`LevelSelectModal.js`)**
  - Modal organizado em 5 abas/blocos por bioma (1–20, 21–40, 41–60, 61–80, 81–100), mostrando número do nível, estrelas obtidas (0–3), marcação de níveis com modificador/chefe de região e bloqueio/desbloqueio progressivo (com opção opcional de "Modo Livre / Testar Nível" se desejado).
  - **Aceite:** Jogador navega rapidamente entre qualquer um dos 100 níveis e enxerga progresso total de estrelas (`X / 300`).

- [ ] **TASK-07.5** `[P0][P]` **Criar telas/modais de Vitória, Derrota e Boas-Vindas**
  - Resumo de fim de nível com estrelas ganhas, bônus de Réis, inimigos abatidos e ações rápidas (**Próximo Nível**, **Repetir Nível**, **Mapa de Níveis**).
  - **Aceite:** Ciclo completo de campanha flui do Nível 1 ao 100 sem recarregar a página.

---

## EPIC-08: Persistência, Polimento, Áudio e Empacotamento

**Objetivo:** Garantir salvamento robusto em `localStorage`, síntese leve de efeitos sonoros (Web Audio API sem arquivos externos pesados), otimização de performance e entrega final em arquivo único HTML.

**Critério de Conclusão (DoD):** Progresso persiste entre sessões, áudio procedural opcional valoriza o feedback, build HTML único passa nos testes ponta a ponta.

### Tasks

- [ ] **TASK-08.1** `[P0][P]` **Implementar `SaveManager` com `localStorage` (`src/storage/SaveManager.js`)**
  - Salvar automaticamente nível desbloqueado, estrelas por nível, preferências (`autoCall`, `speed`, `muted`) e estatísticas gerais, com fallback seguro caso `localStorage` esteja indisponível ou corrompido e opção de resetar progresso com confirmação.
  - **Aceite:** Recarregar o navegador preserva exatamente o progresso, estrelas e configurações.

- [ ] **TASK-08.2** `[P2][M]` **Criar efeitos sonoros procedurais com Web Audio API (`src/audio/SoundManager.js`)**
  - Sintetizar sons curtos e temáticos (disparo seco de rifle, estampido grave de bacamarte, estalo de laço, canhão grave, moedas de Réis, tambor/triângulo de início de onda/vitória) com botão de mudo na HUD.
  - **Aceite:** Áudio funciona sem assets externos, respeita autoplay policy do navegador e botão mudo.

- [ ] **TASK-08.3** `[P1][M]` **Otimização de performance e gestão de memória Three.js**
  - Garantir `dispose()` correto ao trocar de nível, reaproveitamento de geometrias/materiais em `AssetFactory` e capping de partículas em `4x`.
  - **Aceite:** Trocar entre 20 níveis seguidos não causa vazamento de memória WebGL nem queda perceptível de FPS.

- [ ] **TASK-08.4** `[P1][M]` **Checklist de QA funcional (níveis iniciais, marcos múltiplos de 10 e nível 100)**
  - Testar manualmente e/ou via browser automatizado: níveis 1, 10, 20, 30, 40, 50, 60, 70, 80, 90 e 100; testar todas as torres, upgrades, sobrecargas, vendas, `1x/2x/4x`, auto-call, pausa, câmera e `localStorage`.
  - **Aceite:** Zero erros no console do navegador e todos os critérios do GDD validados.

- [ ] **TASK-08.5** `[P1][P]` **Gerar e validar build final em arquivo único HTML (`dist/index.html`)**
  - Empacotar o jogo completo em arquivo único HTML standalone e atualizar o `README.md` com instruções de execução e controles.
  - **Aceite:** `dist/index.html` abre e executa o jogo completo offline em um único arquivo.

---

## Ordem Sugerida de Sprints (MVP → Campanha Completa)

1. **Sprint 1 — Protótipo Jogável (Vertical Slice):** `EPIC-01` + `TASK-02.1..02.4` + `TASK-03.1..03.2` + `TASK-04.1..04.3` + `TASK-05.1..05.3` + `TASK-06.1` + HUD mínima (`TASK-07.2`).
2. **Sprint 2 — Profundidade Tática e 100 Níveis:** `TASK-02.5..02.6` + `TASK-03.3..03.5` + `TASK-04.4..04.5` + `TASK-05.4..05.6` + `TASK-06.2..06.4`.
3. **Sprint 3 — UI Cordel Completa, Persistência e Entrega:** `TASK-07.1`, `TASK-07.3..07.5` + `EPIC-08`.
