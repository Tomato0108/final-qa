const path = require("node:path");
const express = require("express");
const { Prisma, PrismaClient } = require("@prisma/client");

const app = express();
const prisma = new PrismaClient();
const categories = { CLASS: "授業", ACTIVITY: "課外活動", OTHER: "その他" };

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use("/assets", express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: false }));
app.locals.categories = categories;
app.locals.formatDate = new Intl.DateTimeFormat("ja-JP", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tokyo"
}).format;

function field(value) {
  return typeof value === "string" ? value.trim() : "";
}

function readId(value) {
  const id = Number(value);
  return /^[1-9]\d*$/.test(value) && id <= 2147483647 ? id : null;
}

function readQuestion(body = {}) {
  return {
    title: field(body.title),
    content: field(body.content),
    category: field(body.category)
  };
}

function validQuestion(question) {
  return question.title && question.content && Object.hasOwn(categories, question.category);
}

app.param("questionId", async (req, res, next, value) => {
  const id = readId(value);
  const question = id === null ? null : await prisma.question.findUnique({ where: { id } });
  if (!question) return res.status(404).render("message", { title: "質問が見つかりません" });
  req.question = question;
  next();
});

app.get("/", (req, res) => res.redirect("/questions"));

app.get("/questions", async (req, res) => {
  const keyword = field(req.query.q);
  const category = field(req.query.category);
  if (category && !Object.hasOwn(categories, category)) {
    return res.status(400).render("message", { title: "カテゴリを選び直してください" });
  }

  // Prismaのcontainsで検索語を文字どおりに扱うため、LIKEの特殊文字をエスケープする。
  const searchText = keyword.replace(/[\\%_]/g, "\\$&");
  const where = {};
  if (category) where.category = category;
  if (keyword) {
    where.OR = [
      { title: { contains: searchText, mode: "insensitive" } },
      { content: { contains: searchText, mode: "insensitive" } }
    ];
  }

  const questions = await prisma.question.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }]
  });
  res.render("list", { title: "質問一覧", questions, keyword, category });
});

app.get("/questions/new", (req, res) => {
  res.render("question-form", { title: "質問を投稿", question: {}, error: "" });
});

app.post("/questions", async (req, res) => {
  const question = { ...readQuestion(req.body), authorName: field(req.body?.authorName) };
  if (!validQuestion(question) || !question.authorName) {
    return res.status(400).render("question-form", {
      title: "質問を投稿", question, error: "タイトル、内容、投稿者名、カテゴリを入力してください。"
    });
  }

  const created = await prisma.question.create({ data: question });
  res.redirect(303, `/questions/${created.id}`);
});

async function renderDetail(res, question, draft = {}, error = "") {
  const answers = await prisma.answer.findMany({
    where: { questionId: question.id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }]
  });
  res.render("detail", { title: question.title, question, answers, draft, error });
}

app.get("/questions/:questionId", (req, res) => renderDetail(res, req.question));

app.get("/questions/:questionId/edit", (req, res) => {
  res.render("question-form", { title: "質問を編集", question: req.question, error: "" });
});

app.post("/questions/:questionId/edit", async (req, res) => {
  const { id } = req.question;
  const updates = readQuestion(req.body);
  if (!validQuestion(updates)) {
    return res.status(400).render("question-form", {
      title: "質問を編集", question: { ...req.question, ...updates },
      error: "タイトル、内容、カテゴリを入力してください。"
    });
  }

  await prisma.question.update({ where: { id }, data: updates });
  res.redirect(303, `/questions/${id}`);
});

app.get("/questions/:questionId/delete", (req, res) => {
  res.render("confirm-delete", { title: "削除の確認", question: req.question });
});

app.post("/questions/:questionId/delete", async (req, res) => {
  // PostgreSQLの外部キーの設定により、この質問に紐づく回答も削除される。
  await prisma.question.delete({ where: { id: req.question.id } });
  res.redirect(303, "/questions");
});

app.post("/questions/:questionId/answers", async (req, res) => {
  const draft = { authorName: field(req.body?.authorName), content: field(req.body?.content) };
  if (!draft.authorName || !draft.content) {
    return renderDetail(res.status(400), req.question, draft, "回答者名と回答内容を入力してください。");
  }

  await prisma.answer.create({ data: {
    ...draft, question: { connect: { id: req.question.id } }
  } });
  res.redirect(303, `/questions/${req.question.id}`);
});

app.post("/questions/:questionId/answers/:answerId/delete", async (req, res) => {
  const id = readId(req.params.answerId);
  if (id === null) return res.status(404).render("message", { title: "回答が見つかりません" });

  const { count } = await prisma.answer.deleteMany({
    where: { id, questionId: req.question.id }
  });
  if (!count) return res.status(404).render("message", { title: "回答が見つかりません" });
  res.redirect(303, `/questions/${req.question.id}`);
});

app.use((req, res) => res.status(404).render("message", { title: "ページが見つかりません" }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    return res.status(404).render("message", { title: "対象の投稿が見つかりません" });
  }
  console.error(error.name);
  res.status(500).render("message", { title: "処理中にエラーが発生しました" });
});

const server = app.listen(Number(process.env.PORT ?? 3000), process.env.HOST || "127.0.0.1", () => {
  const { port, address } = server.address();
  console.log(`http://${address}:${port}`);
});
