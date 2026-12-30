# Lampião Defense — Steam e todas as plataformas

Este documento deixa o jogo pronto para distribuição sem trocar a base web.
Nada aqui cria conta, paga taxa ou publica automaticamente: essas etapas são
do Ramon/2DevsLab nas contas oficiais.

## Arquitetura

| Plataforma | Como roda | Save |
| --- | --- | --- |
| Web | Site atual na Discloud | `localStorage` + conta/nuvem existente |
| Celular/tablet | PWA instalável (`manifest.webmanifest` + `sw.js`) | Mesmo save web; offline joga local, API volta com rede |
| Windows/macOS/Linux | Electron empacotando o `dist/` local | Perfil local do app + conta/nuvem existente |
| Steam | Mesma build Electron enviada como depot | Conta/nuvem existente; Steam Cloud opcional depois |
| Lojas móveis (futuro) | Wrapper tipo Capacitor sobre o mesmo `dist/` | Conta/nuvem existente; origem já liberada no CORS |

No desktop o jogo abre pelo protocolo seguro `app://lampiao/`, com
`contextIsolation`, `sandbox`, sem Node no renderer e navegação externa
bloqueada. F11 alterna tela cheia; Esc sai da tela cheia. A API padrão é
`https://lampiaodefense.2devslab.com.br`; para staging, defina
`LAMPIAO_API_BASE=https://seu-staging.exemplo` antes de abrir a build.
O servidor aceita CORS com credenciais só de `app://lampiao`, wrappers
móveis conhecidos, localhost de desenvolvimento e origens extras em
`CORS_ALLOWED_ORIGINS` (separadas por vírgula). Login continua com cookie
HttpOnly; cliente cross-site aprovado recebe `SameSite=None; Secure`.

Controle: D-pad/analógico navega botões, A confirma, B volta, X chama o
herói, Y inicia onda, LB/RB troca o personagem selecionado, Start pausa e
Back esconde/mostra menus. Vale também para Steam Deck no modo desktop.

## Comandos

```bash
npm ci
npm test
npm run build                 # web/PWA em dist/
npm run desktop:dev           # build + Electron local
npm run desktop:pack          # pasta desktop da plataforma atual
npm run desktop:win           # instalador/zip Windows x64
npm run desktop:mac           # dmg/zip macOS x64 + arm64
npm run desktop:linux         # AppImage/tar.gz Linux x64
npm run desktop:steam:win     # pasta pronta para depot Steam (Windows)
npm run desktop:steam:mac     # pasta pronta para depot Steam (macOS)
npm run desktop:steam:linux   # pasta pronta para depot Steam (Linux)
```

Saída em `release/`. A workflow `.github/workflows/desktop-builds.yml`
gera Windows, macOS e Linux manualmente ou em tag `v*`, sem publicar.
Builds da CI saem não assinadas até existirem certificados/secrets.

> Ícone atual (`assets/icon.png` e `public/icons/`) é uma arte provisória
> gerada no repositório para destravar empacotamento/PWA. Antes da loja,
> aprovar arte final do ícone e das cápsulas.

## Integração Steam opcional

A integração não quebra web/desktop comum. Ela só tenta ligar quando:

```bash
LAMPIAO_STEAM_ENABLED=true
LAMPIAO_STEAM_APP_ID=<App ID real>
```

e o módulo opcional `steamworks.js` está instalado na build de distribuição
(dependência nativa, fora do bundle web). Conquistas internas são enviadas
em maiúsculas com `_` no lugar de hífen: por exemplo `primeira-vitoria`
vira `PRIMEIRA_VITORIA`. Cadastrar exatamente esses API Names no Steamworks
antes de testar. Sem App ID/módulo, o jogo abre normalmente e apenas não
sincroniza conquistas Steam.

Steam Cloud: o progresso principal já sincroniza pela conta do jogo. Se
forem ligar Auto-Cloud, mapear com cuidado a pasta de perfil do Electron
por sistema operacional e testar conflito entre dois computadores antes de
anunciar suporte; não ativar no escuro.

## Publicação Steam Direct — checklist do Ramon

1. Criar/entrar na conta Steamworks da 2DevsLab (ou pessoa física, decidindo
   antes quem recebe e declara).
2. Assinar documentação digital e preencher banco, impostos e identidade.
   O nome da conta bancária precisa bater com a identificação legal/empresa.
   A Valve estima 15–30 dias para essa papelada.
3. Pagar a taxa Steam Direct de US$ 100 por produto (não é reembolsável;
   volta após US$ 1.000 de receita bruta ajustada). Não usar carteira Steam.
4. Aguardar 21 dias após a taxa para lançar os primeiros produtos e manter
   a página “Em breve” pública por pelo menos duas semanas.
5. Criar App ID, depots por sistema operacional e opção de lançamento
   apontando para o executável gerado em `release/` pelas builds `--dir`.
6. Subir build, testar em conta limpa Windows/macOS/Linux e Steam Deck,
   incluindo login, coop, controle, tela cheia, áudio e atualização.
7. Passar pela revisão da Valve da página e da build antes de lançar.
8. Definir preço/modelo: pago, gratuito ou demo. Se houver compras futuras,
   desenhar antes a política e a integração; não reaproveitar créditos web
   sem revisar regras da Steam.

Referência oficial: <https://partner.steamgames.com/steamdirect>

## Materiais da loja — checklist

Conferir sempre os templates atuais no Steamworks antes de produzir.

- [ ] Nome final, descrição curta e descrição completa em pt-BR e inglês.
- [ ] Cápsula principal, cápsula pequena, cápsula vertical, header,
      biblioteca, hero/background e logo transparente nos tamanhos oficiais.
- [ ] Ícone final aprovado (substituir o provisório) e ícone de atalho.
- [ ] Pelo menos 5 screenshots reais 1920×1080: acampamento, batalha,
      coop, heróis/poderes e Capítulo 2, sem texto cortado.
- [ ] Trailer de gameplay e, se possível, vídeo curto da página.
- [ ] Tags, gêneros, recursos: single-player, coop online, conquistas,
      controle completo/parcial conforme teste real, idiomas e nuvem.
- [ ] Requisitos mínimos/recomendados medidos em máquina fraca e Steam Deck.
- [ ] Classificação etária/questionário de conteúdo e política de privacidade.
- [ ] Página de suporte, e-mail de contato e site oficial.
- [ ] Conquistas Steam cadastradas com ícones bloqueado/desbloqueado.
- [ ] Texto de acesso antecipado apenas se o lançamento for Early Access.

## PWA e lojas móveis

A web já entrega manifest, ícones 192/512/maskable, Apple touch icon,
service worker com cache do jogo/banner e botão “Instalar app” quando o
navegador oferece instalação. API nunca entra no cache. Para Google Play /
App Store, o próximo passo é um wrapper móvel sobre o mesmo `dist/`,
contas de desenvolvedor, assinatura, privacidade, classificação etária e
teste em aparelhos reais; não é só subir o site.
