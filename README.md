# App de Corrida

App de corrida com gravação por GPS e relatórios que explicam a evolução: o que melhorou, o que piorou e o que fazer em seguida.

Stack: **Expo (React Native + TypeScript)**, **Expo Router**, **Supabase** (login e banco) e **react-native-maps**.

## O que já tem (MVP)

- **Login** por e-mail e senha (Supabase Auth).
- **Gravar corrida** por GPS, inclusive com a tela bloqueada: mapa com o trajeto, tempo, distância e pace médio, com pausar/retomar (a pausa não conta no tempo).
- **Histórico** com o detalhe de cada corrida: mapa, distância, tempo, pace, subida e ritmo por quilômetro.
- **Recordes pessoais automáticos** em 1, 5 e 10 km (melhor trecho dentro de qualquer corrida), com aviso de "Novo recorde".
- **Relatório de evolução**: comparação deste mês com o anterior (corridas, distância, pace), recordes, previsão de 10 km e 21 km pela fórmula de Riegel e um resumo em texto com sugestão.

## Como rodar

1. **Supabase:** crie um projeto em [supabase.com](https://supabase.com) e rode o SQL de `supabase/migrations/` (pelo SQL Editor ou `npx supabase db push`).
2. **Variáveis:** `cp .env.example .env` e preencha a URL e a chave publishable do projeto.
3. **Instalar:** `npm install`.
4. **Rodar no celular:** o GPS em segundo plano exige um *development build* (o Expo Go não tem essa permissão):
   - Android: `npx expo run:android` (com Android Studio) ou `npx eas-cli@latest build --profile development --platform android`.
   - iOS: `npx expo run:ios` (precisa de Mac) ou o mesmo comando do EAS com `--platform ios`.
   - Para o mapa no Android, preencha `GOOGLE_MAPS_ANDROID_API_KEY` no `.env`.

## Comandos

```bash
npm start          # servidor de desenvolvimento
npm run typecheck  # checagem de tipos
npm test           # testes das regras de cálculo (GPS, recordes, relatórios)
```

## Estrutura

```
src/app/                 telas (Expo Router)
  login.tsx              entrar / criar conta
  (app)/(tabs)/index     gravar corrida
  (app)/(tabs)/historico lista de corridas
  (app)/(tabs)/evolucao  relatório de evolução
  (app)/atividade/[id]   detalhe da corrida
src/lib/geo.ts           distância, parciais, subida e melhores esforços a partir do GPS
src/lib/reports.ts       recordes, comparação mensal, Riegel e resumo em texto
src/lib/recorder.ts      gravação por GPS em segundo plano
supabase/migrations/     tabelas, segurança por usuário (RLS) e views
```
