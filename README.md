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

- **Visual 3D Cartoon Cel-Shaded Artesanal:** `THREE.MeshToonMaterial` + texturas pintadas à mão (alvenaria, madeira, couro e rostos *chibi* expressivos), contornos em nanquim, membros articulados, chapéu meia-lua, ameias nas torres, muzzle flash, rastros de fumaça e números flutuantes de dano/`+Réis`.
- **Áudio Balístico Realista (Web Audio API):** Síntese multicamada de armas de fogo (rifle, bacamarte, canhão e estalo de laço) com ruído filtrado, compressor master anti-clipping e eco de cânion.
- **Armaria / Loja Permanente com Créditos:** Concluir fases e conquistar novas estrelas concede Créditos permanentes para desbloquear Nível 3, Especializações (Nível 4), Patentes de Sobrecarga (`★1–★5`) e melhorias da Vila (*Muralha de Taipa*, *Cofre do Delegado* e *Comércio Justo*).
- **Login, Histórico de Partidas e Ranking Global (PostgreSQL):** Backend REST em [server.mjs](server.mjs) + schema SQL em [db/migrations/001_init.sql](db/migrations/001_init.sql) via `DATABASE_URL` (com fallback automático para `localStorage` quando offline).
- **5 Biomas Progressivos (20 níveis cada):** *Caatinga Seca* (1–20), *Pedra do Seridó* (21–40), *Encosta do Riacho* (41–60), *Serra Queimada* (61–80) e *Fortaleza do Sertão* (81–100).
- **Campanha Determinística (100 Níveis × 10 Ondas = 1.000 Ondas):** Curva suave após o nível 40, modificadores a cada 10 níveis e 10 Chefes de Região com habilidades ativas.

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
