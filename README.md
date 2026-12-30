# ぷくっと七輪

餅を焼くブラウザゲーム。Cloudflare Workers 1つで、画面・オンライン対戦・ランキングを動かす。

- `public/` ゲーム本体（ビルドなし）
- `src/worker.js` API
  - `/api/match` ランダムマッチの待合室（Durable Object）。5秒だれも来なければ、画面側でコンピュータが相手をする（`cpu()`）
  - `/api/rooms/:code` 対戦の部屋（Durable Object）。WebRTCのシグナリングと、直接つながらない回線での中継
  - `/s/*` SNSに貼る結果ページと画像（`src/share.js`）。画像の土台は `scripts/share.mjs` で作る
  - `/api/scores` ランキング（Durable ObjectのSQLite）

## 動かす

```sh
npm install
npm run dev     # 手元で起動
npm test        # サーバーのテスト
```

## デプロイ

```sh
npx wrangler login
npm run deploy
```

公開先は https://mochi.en-que.com 。Claude Code のクラウド環境からは `npm run deploy:cloud`（理由は `scripts/deploy-cloud.mjs`）。

## ランキングの手入れ

得点はブラウザの自己申告なので、偽の記録は完全には防げない。困った記録は、Cloudflareのダッシュボードで `mochigame` の Durable Objects → `Ranking` → Data Studio を開き、名前 `main` の `scores` から消す。
