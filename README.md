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
O jogo completo é empacotado em **`dist/index.html`** (arquivo único autocontido — basta abrir diretamente no navegador).

### Testes Automatizados (Core, 1.000 Ondas e Simulação)
```bash
npm test
```

## Controles

| Ação | Controle |
| --- | --- |
| Selecionar torre para construir | Clique na barra inferior ou teclas `1`, `2`, `3`, `4` |
| Posicionar torre | Clique esquerdo em área válida (indicador **verde**); segure `Shift` para construir várias |
| Inspecionar / Evoluir / Especializar / Vender | Clique esquerdo em uma torre posicionada |
| Cancelar posicionamento / fechar painel | `ESC` ou clique direito rápido |
| Iniciar próxima onda | Botão **Iniciar Onda** ou tecla `N` |
| Zoom da câmera | Scroll do mouse |
| Rotacionar câmera isométrica | Arrastar com o **botão direito** do mouse |
| Centralizar câmera | Botão 🎯 ou tecla `R` |
| Pausar / Retomar | Botão **Pausar** ou tecla `Espaço` |

## Recursos Implementados

- **Visual 3D Cartoon Cel-Shaded + Contorno Nanquim:** `THREE.MeshToonMaterial`, contornos escuros contínuos (*welded-normal outlines*), trilha orgânica com borda desenhada, sombras de contato e auras coloridas na base de cada torre.
- **5 Biomas Progressivos (20 níveis cada):** *Caatinga Seca* (1–20), *Pedra do Seridó* (21–40), *Encosta do Riacho* (41–60), *Serra Queimada* (61–80) e *Fortaleza do Sertão* (81–100).
- **Campanha Determinística (100 Níveis × 10 Ondas = 1.000 Ondas):** Curva suave após o nível 40, economia anti-inflação em **Réis**, salvamento automático em `localStorage` com estrelas (`0–300`) e opção de *Modo Livre* no seletor de níveis.
- **Modificadores a cada 10 níveis:** *Tempestade de Poeira* (-12% alcance), *Rotas Bifurcadas* (2 caminhos), *Trechos de Lama e Cascalho* e *Couro Curtido* (+25% resistência balística).
- **Hordas do Cangaço + Chefes de Região:** *Cabra/Jagunço*, *Coiteiro/Escoteiro*, *Cangaceiro de Rifle*, *Chefe de Bando* (Ondas 5 e 10) e *Chefes de Região* (níveis múltiplos de 10) com habilidades ativas (*Escudo Temporário*, *Grito de Guerra* e *Cura em Área*).
- **4 Torres Evolutivas (Níveis 1–3 + 2 Especializações + Sobrecarga `★1..★5`):** *Atirador (Volante)*, *Bacamarteiro/Morteiro*, *Laçador/Espinhos* e *Canhão/Foguetão*.
- **Áudio Procedural (Web Audio API):** Efeitos sonoros temáticos sintetizados em tempo real sem arquivos externos.

## Documentação

- [Game Design Document (GDD)](docs/GDD.md)
- [Arquitetura Técnica](docs/ARQUITETURA.md)
- [Epics e Tasks (Backlog)](docs/EPICS_E_TASKS.md)
