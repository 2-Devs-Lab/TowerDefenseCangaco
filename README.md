# Volante do Sertão

> Tower Defense 3D isométrico ambientado no sertão nordestino, com estética estilizada inspirada no universo do cangaço, xilogravura e literatura de cordel.

## Visão Geral

**Volante do Sertão** (subtítulo alternativo: *Trincheira da Caatinga*) coloca o jogador no comando da defesa de uma vila sertaneja e seu poço artesiano contra bandos de cangaceiros ao longo de uma campanha de **100 níveis × 10 ondas** (1.000 ondas geradas deterministicamente).

### Pilares do Projeto

- **Estética Sertão & Cordel (3D Isométrico):** Solo rachado e ocre, cânions de pedra, mandacarus, xique-xiques, cercas de pau-a-pique, iluminação quente de sol do sertão e HUD inspirada em xilogravura.
- **5 Biomas Progressivos:** *Caatinga Seca*, *Pedra do Seridó*, *Encosta do Riacho*, *Serra Queimada* e *Fortaleza do Sertão*.
- **Campanha 100 × 10 Determinística:** Curvas matemáticas controladas de HP, armadura, velocidade e recompensas em **Réis**, com modificadores especiais a cada 10 níveis e Chefes de Região.
- **Tática e Acessibilidade:** 4 arquétipos de torres com 3 níveis de upgrade + especializações/sobrecarga tardia, controles de velocidade (`1x` / `2x` / `4x`), auto-call de ondas e câmera isométrica interativa.
- **Entrega Web Portável:** Arquitetura modular em **Three.js** preparada para rodar no navegador e gerar build em **arquivo único HTML** (standalone).

## Estrutura do Repositório

```text
TowerDefenseCangaco/
├── docs/
│   ├── GDD.md               # Game Design Document completo
│   ├── ARQUITETURA.md       # Arquitetura técnica, módulos e fórmulas
│   └── EPICS_E_TASKS.md     # Backlog estruturado em Epics e Tasks
├── src/
│   ├── audio/               # Síntese leve de efeitos sonoros (Web Audio API)
│   ├── core/                # Game loop, máquina de estados, velocidade e pausa
│   ├── scene/               # Three.js, câmera isométrica, luzes, biomas e cenário
│   ├── campaign/            # Gerador determinístico (100 níveis × 10 ondas) e modificadores
│   ├── entities/            # Torres, inimigos do cangaço, chefes e projéteis
│   ├── systems/             # Combate, rotas/bifurcações, grid/posicionamento e economia
│   ├── ui/                  # HUD em PT-BR, seletor de níveis e painel de upgrade/venda
│   ├── storage/             # Persistência em localStorage (progresso e estrelas)
│   └── utils/               # PRNG com seed, curvas de balanceamento e helpers 3D
├── .gitignore
└── README.md
```

## Documentação

- [Game Design Document (GDD)](docs/GDD.md)
- [Arquitetura Técnica](docs/ARQUITETURA.md)
- [Epics e Tasks (Backlog)](docs/EPICS_E_TASKS.md)

## Resumo do Roadmap (Epics)

| Epic | Título | Foco Principal |
| --- | --- | --- |
| **EPIC-01** | Fundação do Projeto e Motor 3D Isométrico | Setup Three.js, game loop, câmera interativa e build HTML único |
| **EPIC-02** | Cenário do Sertão e 5 Biomas Progressivos | Terreno ocre, trilha, vila/poço, vegetação e transição visual |
| **EPIC-03** | Campanha Determinística (100 Níveis × 10 Ondas) | PRNG, tabelas/fórmulas de ondas, rotas e modificadores a cada 10 níveis |
| **EPIC-04** | Hordas do Cangaço e Chefes de Região | 4 arquétipos de inimigos, movimentação, habilidades de chefes e barras de HP |
| **EPIC-05** | Torres de Defesa, Combate e Upgrades | 4 torres temáticas, prévia de posicionamento, níveis 1–3 e sobrecarga |
| **EPIC-06** | Economia em Réis e Balanceamento (1–100) | Recompensas anti-inflação, venda, bônus de onda/nível e validação matemática |
| **EPIC-07** | Interface (HUD PT-BR) e Fluxo de Campanha | HUD cordel/xilogravura, seletor de 100 níveis, velocidade `1x/2x/4x` e auto-call |
| **EPIC-08** | Persistência, Polimento, Áudio e Empacotamento | `localStorage`, estrelas, feedback visual/sonoro, QA e exportação final |
