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
npm run desktop:mac           # dmg/zip macOS arm64 (Apple Silicon M1 ou superior)
npm run desktop:linux         # AppImage/tar.gz Linux x64
npm run desktop:steam:win     # pasta pronta para depot Steam (Windows)
npm run desktop:steam:mac     # pasta pronta para depot Steam (macOS)
npm run desktop:steam:linux   # pasta pronta para depot Steam (Linux)
```

Saída em `release/`. A workflow `.github/workflows/desktop-builds.yml`
gera Windows, macOS arm64 (Apple Silicon M1 ou superior; Mac Intel não é suportado) e Linux manualmente (só artefatos) ou em tag `v*`
(publicando a GitHub Release com instaladores e metadados de atualização).
Builds da CI saem não assinadas até existirem certificados/secrets.

## Atualização automática (desktop fora da Steam)

O app desktop usa `electron-updater` apontando para as GitHub Releases de
`2-Devs-Lab/TowerDefenseCangaco`. Ao abrir, ele verifica se há versão nova,
avisa no jogo, baixa em segundo plano e oferece **Reiniciar agora**;
se o jogador escolher **Depois**, instala ao fechar o jogo
(`autoInstallOnAppQuit`). Erro de rede/sem release não interrompe a partida.

Para publicar uma atualização:

1. Subir `version` no `package.json` (ex.: `0.3.0` → `0.4.0`).
2. Criar a tag igual à versão (`v0.4.0`) e empurrar.
3. A workflow confere tag × versão, gera Windows/macOS arm64/Linux e publica a
   Release com `latest.yml`, `latest-mac.yml`, `latest-linux.yml`,
   instaladores e `.blockmap`. Sem esses metadados, o app não enxerga a
   atualização — por isso a workflow falha se algum faltar.

Limites importantes:

- A primeira build **com** auto-update precisa ser instalada manualmente
  uma vez; builds antigas sem o atualizador não se atualizam sozinhas.
- Na Steam o atualizador fica desligado (`LAMPIAO_STEAM_ENABLED=true` ou
  integração Steam ativa): quem atualiza é a própria Steam.
- Web/PWA não usam este caminho; continuam atualizando pelo servidor/cache.
- No Linux, só o AppImage se atualiza sozinho; o `tar.gz` é manual.
- **macOS só Apple Silicon:** a build é arm64 para Macs com chip M1 ou superior; Mac Intel (x64) não instala esta build.
- **macOS sem Apple Developer (assinatura ad-hoc):** a build arm64 é
  assinada de forma ad-hoc (`build.mac.identity: "-"`) com hardened runtime
  e os entitlements `assets/entitlements.mac.plist` /
  `entitlements.mac.inherit.plist` (`allow-jit`,
  `allow-unsigned-executable-memory` e `disable-library-validation`, que o
  Electron/V8 exige sem Team ID). Isso é obrigatório: sem assinatura
  explícita o electron-builder pula a assinatura, o selo do bundle não bate
  e o macOS diz que o app "está danificado" ou ele quebra ao abrir
  (`EXC_BREAKPOINT` no V8), mesmo depois do `xattr`. A CI confere com
  `codesign --verify --deep --strict` e exige `Signature=adhoc`.
  Limite que continua: ad-hoc **não** é Developer ID nem notarização, então
  o Gatekeeper ainda pode bloquear o primeiro download; o jogador precisa
  liberar uma vez (botão direito → Abrir, ou
  `xattr -cr "/Applications/Lampião Defense.app"`). O Squirrel.Mac também
  pode recusar a instalação automática entre builds ad-hoc; nesse caso o
  jogo avisa para baixar manualmente na GitHub Release. Para o Mac abrir e
  atualizar sem atrito, o passo seguinte é conta Apple Developer: trocar
  `identity: "-"` pelo certificado Developer ID, notarizar e guardar os
  secrets na CI. Windows sem assinatura também pode mostrar alerta do
  SmartScreen na instalação manual.
- Desligar para teste: `LAMPIAO_DISABLE_AUTO_UPDATE=true`. Pré-releases só
  com `LAMPIAO_UPDATE_PRERELEASE=true`.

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
