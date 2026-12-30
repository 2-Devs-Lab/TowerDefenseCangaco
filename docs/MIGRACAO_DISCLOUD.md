# Migração Railway → Discloud (Lampião Defense)

Plano do Ramon: Sapphire. Manter a Railway no ar até validar a Discloud.

## 1. Banco na Discloud
- Criar PostgreSQL no painel da Discloud e anotar a `DATABASE_URL` nova.
- Variáveis do app: `DATABASE_URL`, `JWT_SECRET` (mesmo da Railway, para sessões continuarem válidas), `NODE_ENV=production`, `TRUST_PROXY=true`, `PORT=8080`.

## 2. Copiar o banco atual
```bash
pg_dump "$DATABASE_URL_RAILWAY" --no-owner --no-privileges -Fc -f lampiao.dump
pg_restore --no-owner --no-privileges -d "$DATABASE_URL_DISCLOUD" lampiao.dump
```
As migrations do jogo são idempotentes e rodam na subida sem duplicar dados.

## 3. Conferir antes da virada
Comparar contagens nos dois bancos: `users`, `user_progress`, `match_history` e tabelas de telemetria/desafio diário. Conferir ranking público e login de uma conta conhecida no endereço da Discloud.

## 4. Virada
- Horário quieto: salas coop vivem na memória e caem na troca.
- Subir o pacote `npm run zip:discloud` (inclui `public/` com o banner em vídeo).
- Validar health, login, ranking, desafio diário e uma sala coop.
- Só depois apontar jogadores para o novo endereço e desligar a Railway.

## 5. Rollback
Se algo falhar, voltar jogadores para o endereço da Railway, que segue intacta até o desligamento. Dados gerados só na Discloud após a virada precisam de novo dump para voltar.
