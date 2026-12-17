# 授業Q&A

WebプログラミングⅠの3Q最終課題です。Expressがフォームを受け取り、Prisma ClientでPostgreSQLを操作します。EJSは、質問や回答のデータをブラウザに返すHTMLにします。

## ローカル起動

Node.js 22とPostgreSQLを使います。最初に、未作成の場合は専用の空のデータベースを用意します。

```sh
createdb -h 127.0.0.1 -U "$(id -un)" webpro_3q_qa
```

初回はこのフォルダの `.env.example` を `.env` にコピーし、接続先とユーザー名を自分の環境に合わせます。そのあと、同じフォルダで次を実行します。

```sh
npm ci
npm run prisma:generate
npm run db:migrate
npm start
```

ブラウザで `http://127.0.0.1:3000/` を開きます。3000番を使用中なら `PORT=3001 npm start` で別のポートを選べます。ホストやポートは `HOST` と `PORT` で設定できます。

## ソースの読み方

- `prisma/schema.prisma` で、回答の `questionId` を質問の `id` に結び付けています。質問を削除すると、外部キーの `onDelete: Cascade` で対応する回答も削除されます。
- `app.js` の `POST /questions` は、フォームの値を検査して `prisma.question.create` に渡します。更新は `POST /questions/:questionId/edit`、削除は `POST /questions/:questionId/delete` です。どちらもURLのIDで対象の質問を特定します。
- `views/` のフォームには送信先があり、`app.js` にはそれを受け取る処理があります。検索は `GET /questions` のクエリとして受け取り、Prismaでタイトル・質問内容とカテゴリを絞り込みます。
