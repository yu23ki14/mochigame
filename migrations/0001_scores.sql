CREATE TABLE scores (
  id TEXT PRIMARY KEY, -- 端末ごとの秘密トークンのハッシュ
  name TEXT NOT NULL,
  best INTEGER NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX scores_best ON scores (best DESC, at);
