# Arquitetura Técnica — Volante do Sertão

## 1. Decisão Tecnológica

Para conciliar **organização de código durante o desenvolvimento** e o requisito de **execução direta no navegador / arquivo único HTML com Three.js**, adotamos:

- **Engine 3D:** `Three.js` (renderização WebGL com câmera ortográfica 3/4 top-down/isométrica e geometrias procedurais estilizadas com **cel-shading + contorno escuro**, sem dependência obrigatória de assets pesados externos).

### Pipeline Visual Cartoon / Cel-Shaded (Estilo Referência)
Para alcançar o visual ilustrado de alto contraste da referência (`docs/assets/referencia_visual.jpg`) em 3D no Three.js mantendo 60 FPS:
- **Toon Shading:** `THREE.MeshToonMaterial` alimentado por um `DataTexture` de gradiente de 3–4 degraus (`NearestFilter`) para sombreamento estilizado em bandas limpas.
- **Contornos em Nanquim (Inverted-Hull Outlines):** Helper `addToonOutline(mesh, thickness, color = 0x241610)` usando malha levemente inflada com `THREE.BackSide` (`MeshBasicMaterial`) em torres, cangaceiros, chefes, mandacarus, pedras, cercas e vila.
- **Sombras de Contato (Blob Shadows):** Disco/oval escuro translúcido abaixo de cada inimigo e prop para leitura imediata de profundidade (além de shadow map suave direcional).
- **Auras de Base nas Torres:** Anel/disco aditivo suave na base de cada torre com cor exclusiva por arquétipo (Âmbar, Laranja-Fogo, Ciano/Verde-Cacto e Carmesim/Roxo) reforçando a leitura tática.
- **Terreno e Trilha Pintados via Canvas 2D:** `CanvasTexture` de alta resolução pintando solo ocre com gradiente suave, pedrinhas, rachaduras leves e a trilha sinuosa com **borda recortada e contorno nanquim** ao longo de curvas Catmull-Rom.
- **Linguagem:** JavaScript ES Modules (`ESM`) ou TypeScript leve, organizado em módulos desacoplados sob `src/`.
- **Build & Empacotamento:** `Vite` + `vite-plugin-singlefile` para compilar todo o projeto em um **único arquivo `dist/index.html`** autossuficiente quando desejado, mantendo desenvolvimento rápido com HMR.
- **Persistência:** `localStorage` com versionamento de schema (`volante_sertao_save_v1`).

---

## 2. Estrutura de Diretórios

```text
src/
├── main.js                   # Ponto de entrada: inicializa App, Scene, Systems e UI
├── core/
│   ├── GameEngine.js         # Loop fixo/variável com delta escalado (1x/2x/4x) e pausa
│   ├── GameState.js          # Estado reativo da partida (vidas, réis, nível, onda, fase)
│   └── EventBus.js           # Barramento de eventos desacoplado entre simulação e UI
├── scene/
│   ├── SceneManager.js       # WebGLRenderer, luzes do sertão, névoa e shadows
│   ├── IsometricCamera.js    # Câmera ortográfica, zoom (scroll) e órbita (botão direito)
│   ├── BiomeConfig.js        # Paletas, iluminação e props dos 5 biomas
│   ├── MapBuilder.js         # Terreno ocre rachado, trilha, cânions, vegetação e vila/poço
│   └── AssetFactory.js       # Construtores procedurais 3D (torres, inimigos, cactos, cercas)
├── campaign/
│   ├── LevelGenerator.js     # Geração determinística dos 100 níveis (layout, rota, bioma)
│   ├── WaveGenerator.js      # Fórmula das 10 ondas por nível (total 1.000 ondas)
│   ├── BalanceCurves.js      # Curvas de HP, armadura, velocidade e economia anti-inflação
│   └── Modifiers.js          # Modificadores a cada 10 níveis (poeira, bifurcação, lama, resistência)
├── entities/
│   ├── Enemy.js              # Classe base + arquétipos e habilidades de Chefe de Região
│   ├── Tower.js              # Classe base + 4 torres, upgrades 1–3 e sobrecarga (Nível 4+)
│   └── Projectile.js         # Projéteis diretos, arco de morteiro, perfurantes e áreas de efeito
├── systems/
│   ├── PathSystem.js         # Interpolação suave de waypoints, bifurcações e trechos de lama
│   ├── GridPlacementSystem.js# Raycasting, máscara de áreas válidas e prévia verde/vermelha
│   ├── CombatSystem.js       # Aquisição de alvo, dano, armadura, slow, burn, AoE e críticas
│   ├── WaveSystem.js         # Spawner de ondas, timers, auto-call e verificação de fim de onda
│   ├── EconomySystem.js      # Réis, abates, bônus de onda/nível, compras, upgrades e venda
│   └── VfxSystem.js          # Explosões, fumaça de bacamarte, poeira, números flutuantes
├── ui/
│   ├── HudController.js      # Barra superior, controles de velocidade/pausa e barra de chefe
│   ├── TowerMenu.js          # Seleção de torres + painel flutuante de upgrade/sobrecarga/venda
│   ├── LevelSelectModal.js   # Seletor dos 100 níveis agrupados por bioma com estrelas
│   └── styles/cordel.css     # Identidade visual inspirada em xilogravura e cordel
├── storage/
│   └── SaveManager.js        # Leitura/escrita segura em localStorage com migração de versão
├── audio/
│   └── SoundManager.js       # Efeitos sonoros procedurais via Web Audio API
└── utils/
    ├── PRNG.js               # Gerador pseudoaleatório determinístico (Mulberry32)
    └── MathUtils.js          # Clamps, lerps, projeções mundo->tela para UI flutuante
```

---

## 3. Fluxo de Dados e Loop de Simulação

```mermaid
flowchart LR
    Input["Input (Mouse / Teclado)"] --> Camera["IsometricCamera"]
    Input --> Placement["GridPlacementSystem"]
    Input --> UI["UI / HUD"]
    Engine["GameEngine (dt * speed)"] --> WaveSys["WaveSystem"]
    Engine --> PathSys["PathSystem"]
    Engine --> CombatSys["CombatSystem"]
    Engine --> VfxSys["VfxSystem"]
    WaveSys --> Entities["Entities (Enemies / Towers / Projectiles)"]
    PathSys --> Entities
    CombatSys --> Entities
    CombatSys --> Economy["EconomySystem"]
    Entities --> Scene["SceneManager (Three.js)"]
    Economy --> EventBus["EventBus"]
    WaveSys --> EventBus
    EventBus --> UI
    EventBus --> Storage["SaveManager (localStorage)"]
```

### Garantias de Estabilidade na Simulação
- **Clamping de `dt`:** Limitar `rawDt <= 0.05s` antes de multiplicar por `speedMultiplier` (`1`, `2`, `4`). Em `4x`, dividir em sub-steps internos (ex.: passos máximos de `0.05s`) para evitar que inimigos velozes ou projéteis atravessem alvos/waypoints (*tunneling*).
- **Object Pooling leve:** Reaproveitar geometrias e materiais (`AssetFactory` com cache de `BufferGeometry` e `MeshStandardMaterial`) para manter 60 FPS mesmo com dezenas de cangaceiros e partículas em níveis avançados.

---

## 4. Modelo Matemático Determinístico (100 Níveis × 10 Ondas)

### PRNG Determinístico
Cada nível usa `Mulberry32(seed)` com `seed = level * 7919 + 1337`. Assim, o nível `N` gera sempre o mesmo formato de trilha, decoração de caatinga e composição de ondas em qualquer dispositivo.

### Curva de HP (suave após o nível 40)
Para o nível $L \in [1, 100]$ e onda $W \in [1, 10]$:

- Fator de nível dividido em duas faixas contínuas:
  - Para $L \le 40$: $f(L) = 1.085^{L - 1}$
  - Para $L > 40$: $f(L) = 1.085^{39} \cdot \left(1 + 0.045 \cdot (L - 40) + 0.0006 \cdot (L - 40)^2\right)$
- Fator de onda intra-nível: $g(W) = 1 + 0.14 \cdot (W - 1)$, com multiplicador adicional para chefes na Onda 5 (`×4.5`) e Onda 10 (`×7.5` ou `×9.5` em Chefe de Região).

### Curva de Economia Anti-Inflação
- Recompensa por abate escala de forma sub-linear em relação ao HP:
  $$\text{reward}(L) = \text{baseReward} \cdot \left(1 + 0.035 \cdot (L - 1)\right)^{0.75}$$
- O ouro inicial do nível cresce em patamares por bioma, permitindo que o jogador construa defesas condizentes sem quebrar o custo das torres e upgrades.

---

## 5. Schema de Persistência (`localStorage`)

Chave: `volante_sertao_save_v1`

```json
{
  "version": 1,
  "unlockedLevel": 1,
  "starsByLevel": {
    "1": 3,
    "2": 2
  },
  "settings": {
    "autoCall": false,
    "defaultSpeed": 1,
    "muted": false
  },
  "stats": {
    "totalKills": 0,
    "totalBossesDefeated": 0
  }
}
```
