# Game Design Document (GDD) — Volante do Sertão

**Título:** Volante do Sertão *(alternativo: Trincheira da Caatinga)*  
**Gênero:** Tower Defense 3D Isométrico  
**Plataforma:** Web (Three.js, com empacotamento para arquivo único HTML)  
**Idioma:** Português do Brasil (PT-BR)  
**Estética:** Low-poly estilizado com paleta quente do sertão nordestino, silhuetas marcadas e UI inspirada em xilogravura e literatura de cordel.

---

## 1. Fantasia e Objetivo

O jogador comanda a defesa de uma **vila sertaneja e seu poço artesiano** no coração do sertão nordestino. Bandos de cangaceiros avançam por trilhas sinuosas de terra batida entre cânions e caatinga. Posicionando e evoluindo defensores e engenhocas regionais ao redor do caminho, o jogador impede que os invasores alcancem a vila ao longo de **100 níveis**, cada um composto por **10 ondas**.

- **Condição de Vitória (Nível):** Eliminar todos os inimigos das 10 ondas com pelo menos 1 ponto de Vida da vila restante.
- **Condição de Derrota:** A Vida da vila chega a `0`.
- **Avaliação por Estrelas:**
  - **3 Estrelas:** 100% da vida da vila preservada (ou ≥ 90%).
  - **2 Estrelas:** Entre 50% e 89% da vida restante.
  - **1 Estrela:** Menos de 50% da vida restante (vitória sofrida).

---

## 2. Cenário, Estética e 5 Biomas

### Direção Visual (Cartoon Estilizado / Cel-Shaded com Contorno Nanquim)
Referência visual: [referencia_visual.jpg](assets/referencia_visual.jpg) — estética **2.5D/3D top-down estilizada estilo Kingdom Rush**, combinada com **xilogravura e cordel nordestino**:

- **Cel-Shading + Contorno Escuro (Ink Outline):** Todos os personagens, torres, mandacarus, pedras, cercas de pau-a-pique e bordas da trilha possuem contorno escuro marcante (`#241610`) e sombreamento em faixas (cartoon/toon), criando alta legibilidade e identidade visual forte.
- **Proporções Chunky / Chibi Expressivas:**
  - Inimigos com silhuetas compactas e cabeças/chapéus de couro bem destacados, lenços coloridos, sombras ovais suaves no chão e animações vivas de marcha.
  - Chefes maiores carregando **estandarte/bandeira do cangaço** e ombreiras/chapéus adornados.
- **Torres com Aura Colorida na Base (Leitura Instantânea):** Cada arquétipo de torre tem silhueta robusta em pedra/madeira/metal e um **halo luminoso colorido na base** para identificação imediata no campo:
  - **Atirador (Volante):** Âmbar / Dourado (`#f5b942`)
  - **Bacamarteiro / Morteiro:** Laranja-Fogo / Vermelho-Barro (`#e84a27`)
  - **Laçador / Cerca de Espinhos:** Ciano / Verde-Cacto (`#36c2b4`)
  - **Canhão do Sertão / Foguetão:** Roxo-Pólvora / Carmesim (`#c0392b` / `#b44cff`)
- **Trilha Orgânica com Borda Desenhada:** Caminho sinuoso de terra batida em curvas suaves com recorte desenhado e contorno escuro na junção com o terreno ocre/caatinga (evitando aspecto rígido de blocos quadrados).
- **Projeção e Câmera:** Câmera ortográfica em ângulo elevado top-down / isométrico 3/4 (~55°–60° de inclinação) para leitura imediata estilo clássico de Tower Defense, mantendo zoom via scroll e rotação orbital via arraste com o botão direito.
- **Iluminação e Atmosfera:** Sol quente direcional com sombras suaves no solo, paleta vibrante porém terrosa, pedrinhas e tufos de vegetação espalhados, cercas de pau-a-pique amarradas com corda e poeira leve no ar.
- **Identidade Cordel/Xilogravura na HUD:** Molduras em alto contraste (preto nanquim, papel pergaminho, ocre queimado, vermelho barro) harmonizando perfeitamente com os contornos escuros da arte 3D.

### Progressão de Biomas (blocos de 20 níveis)

| Níveis | Bioma | Paleta e Atmosfera | Marcos Visuais |
| --- | --- | --- | --- |
| **1 – 20** | **Caatinga Seca** | Ocre claro, sol alto, céu azul desbotado | Mandacarus, cercas de pau-a-pique, lajedos baixos |
| **21 – 40** | **Pedra do Seridó** | Terracota, cinza arenítico, sombras longas | Grandes formações rochosas, cânions estreitos, pinturas rupestres sutis |
| **41 – 60** | **Encosta do Riacho** | Ocre úmido, verde seco, leito barrento | Riacho intermitente, pontes rústicas de madeira, trechos de lama |
| **61 – 80** | **Serra Queimada** | Vermelho ferrugem, cinza fuligem, luz crepuscular | Troncos retorcidos escuros, névoa alaranjada densa, penhascos |
| **81 – 100** | **Fortaleza do Sertão** | Dourado poente, pedra escura, contraste dramático | Muralhas rústicas de pedra, guaritas, rotas bifurcadas complexas |

---

## 3. Estrutura da Campanha (100 Níveis × 10 Ondas)

- **Total:** 100 níveis jogáveis × 10 ondas = **1.000 ondas** geradas deterministicamente a partir de `seed = nivel * 100 + onda` e fórmulas parametrizadas.
- **Progressão intra-nível (Ondas 1–10):**
  - Ondas 1–4: Introdução do ritmo do nível, aumento gradual de quantidade e cadência de spawn.
  - **Onda 5:** Mini-chefe (*Chefe de Bando*) acompanhado de escolta.
  - Ondas 6–9: Maior densidade, combinações de inimigos rápidos + blindados e picos de velocidade.
  - **Onda 10:** Onda final com *Chefe de Bando* reforçado (ou **Chefe de Região** nos níveis múltiplos de 10).
- **Escalonamento entre níveis (1–100):**
  - **HP:** Crescimento exponencial suave do nível 1 ao 40 (ex.: `~1.08^n`) e desaceleração controlada após o nível 40 (curva sub-exponencial / polinomial) para evitar números explosivos e manter as torres viáveis com upgrades e sobrecarga.
  - **Armadura / Resistência:** Introduzida gradualmente a partir do nível 11, escalando com teto seguro (máx. ~60% de redução antes de perfuração).
  - **Velocidade:** Escala discretamente com teto máximo para manter legibilidade e responsividade.

### Modificadores de Ciclo (a cada 10 níveis)

| Nível | Tipo de Modificador | Efeito em Gameplay |
| --- | --- | --- |
| **10, 50, 90** | **Tempestade de Poeira / Vento Forte** | Reduz alcance das torres em 12% e adiciona partículas densas de poeira |
| **20, 60, 100** | **Rotas Bifurcadas** | O bando divide-se por dois caminhos convergindo na vila/poço |
| **30, 70** | **Trechos de Lama / Cascalho** | Zonas específicas alteram deslocamento ou exigem controle de área estratégico |
| **40, 80** | **Couro Curtido (Resistência Balística)** | Inimigos ganham resistência contra disparos rápidos; favorece área e perfuração |

*(Os modificadores também podem aparecer de forma combinada ou atenuada em fases intermediárias de blocos avançados 61–100.)*

---

## 4. Hordas de Inimigos (Membros do Cangaço)

| Arquétipo | Papel Tático | Visual 3D Estilizado | Atributos Base |
| --- | --- | --- | --- |
| **Cabra / Jagunço** | Infantaria básica em volume | Chapéu de couro (meia-lua), gibão marrom | Vida baixa-média, velocidade média, sem armadura |
| **Coiteiro / Escoteiro** | Corredor para pressionar brechas | Silhueta esguia, alpercata, lenço leve | Vida baixa, velocidade muito alta, recompensa moderada |
| **Cangaceiro de Rifle** | Unidade resistente de linha de frente | Bornais, cartucheira cruzada, chapéu largo | Vida média-alta, armadura leve/média, velocidade moderada |
| **Chefe de Bando** *(Ondas 5 e 10)* | Alvo prioritário de alta resistência | Escala maior (1.45×), lenço colorido, chapéu adornado, barra de HP destacada | Vida muito alta, resistência parcial a lentidão |
| **Chefe de Região** *(Níveis 10, 20, ..., 100)* | Chefe especial com habilidade ativa | Visual distinto do bioma + aura/eststandarte | Habilidades periódicas: **Escudo Temporário**, **Grito de Guerra (aceleração do bando)** ou **Cura em Área (ervas/coiteiro)** |

---

## 5. Torres de Defesa

Todas as torres possuem **3 níveis padrão de evolução visual e numérica** + **Patente de Sobrecarga / Especialização (Nível 4+)** desbloqueável a partir dos níveis mais altos da campanha (ex.: a partir do nível 30/40) com dois caminhos de especialização por torre para acompanhar o escalonamento até o nível 100.

| Torre | Função | Tipo de Dano | Especializações Tardias (Sobrecarga) |
| --- | --- | --- | --- |
| **Atirador (Volante)** | Disparo rápido de longo alcance contra alvo único (rifle/carabina) | Balístico (alvo único) | *Olho de Gavião* (crítico + alcance) ou *Rajada de Repetição* (cadência extrema) |
| **Bacamarteiro / Morteiro** | Explosão em área com fumaça densa contra grupos fechados | Explosivo (AoE) | *Pólvora Brava* (raio e dano em área) ou *Brasa Viva* (dano contínuo por queimadura) |
| **Laçador / Cerca de Espinhos** | Dano leve + redução de velocidade (controle de grupo) | Controle / Lentidão | *Espinho de Mandacaru* (sangramento + slow forte) ou *Rede de Laço* (imobilização breve em área) |
| **Canhão do Sertão / Foguetão** | Dano massivo contra alvos blindados e chefes de bando | Perfuração / Pesado | *Tiro de Quebra-Couro* (ignora armadura) ou *Foguetão de Cordel* (perfura múltiplos inimigos em linha) |

### Regras de Posicionamento e Gestão
- Prévia holográfica/estilizada ao selecionar torre: anel de alcance + marcação **verde** (área válida fora da trilha e obstáculos) ou **vermelha** (inválida).
- Clicar em uma torre posicionada abre **painel flutuante** com status atuais, prévia do próximo nível, botão de upgrade, escolha de sobrecarga (quando aplicável) e venda com **reembolso parcial (70% do total investido)**.

---

## 6. Economia em Réis (Anti-Inflação)

- **Moeda:** **Réis** (exibido com ícone de moeda estilizada).
- **Fontes de Renda:**
  1. **Ouro Inicial do Nível:** Suficiente para montar uma defesa base coerente com o nível atual.
  2. **Abate de Inimigos:** Valor base por arquétipo ajustado por fator anti-inflação (cresce mais devagar que o HP para evitar acúmulo infinito no late-game, incentivando eficiência tática e upgrades).
  3. **Bônus por Conclusão de Onda:** Premia sobreviver a cada onda + pequeno bônus adicional ao chamar a próxima onda antecipadamente.
  4. **Bônus de Conclusão de Nível:** Registra estrelas e desbloqueia o próximo nível (e patentes/sobrecargas em marcos da campanha).

---

## 7. Interface (HUD em PT-BR) e Controles

- **HUD Minimalista:**
  - Barra superior: **Vidas da Vila**, **Réis**, **Nível (`1–100`)**, **Onda (`1–10`)**, indicador de **Modificador Ativo** (quando houver).
  - Controles de ritmo: **Iniciar Próxima Onda**, toggle **Auto-Call**, seletor de velocidade (**`1x` / `2x` / `4x`**), **Pausa**, **Reiniciar** e **Seletor Rápido de Níveis**.
  - Barra inferior: Cartões das 4 torres com custo em Réis e atalhos de teclado (`1`–`4`).
  - Barra de Chefe destacada quando um *Chefe de Bando* ou *Chefe de Região* estiver em campo.
- **Controles de Câmera e Interação:**
  - **Botão Esquerdo:** Selecionar torre, posicionar no terreno ou inspecionar torre existente.
  - **Botão Direito (arrastar):** Rotacionar câmera orbital isométrica ao redor do mapa.
  - **Scroll do Mouse:** Zoom in / Zoom out limitado.
  - **Teclas de Atalho:** `Espaço` (pausa), `1–4` (selecionar torre), `ESC` (cancelar seleção), `N` (próxima onda).
