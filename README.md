# ぷくっと七輪

餅を焼くブラウザゲーム。Cloudflare Workers 1つで、画面・オンライン対戦・ランキングを動かす。

- `public/` ゲーム本体（ビルドなし）
- `src/worker.js` API
  - `/api/rooms/:code` 対戦の部屋（Durable Object）。WebRTCのシグナリングと、直接つながらない回線での中継
  - `/api/scores` ランキング（D1）

## 動かす

```sh
npm install
npm run dev     # 手元で起動
npm test        # サーバーのテスト
```

## デプロイ

```sh
npx wrangler login   # ブラウザを開けない環境では CLOUDFLARE_API_TOKEN を使う
npm run deploy
```

初回にD1が自動で作られ、`wrangler.jsonc` に `database_id` が書き込まれたらコミットする。

## ランキングの手入れ

得点はブラウザの自己申告なので、偽の記録は完全には防げない。困った記録は手で消す。

```sh
npx wrangler d1 execute DB --remote --command "SELECT * FROM scores ORDER BY best DESC LIMIT 20"
npx wrangler d1 execute DB --remote --command "DELETE FROM scores WHERE id = '...'"
```
