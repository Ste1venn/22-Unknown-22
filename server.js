/*
 * 22 Unknown 22 — 后端服务（零 npm 依赖）
 * - 静态资源托管（严格白名单，禁止访问 server.js / data/state.json）
 * - 投票计数、实时状态（每台设备最多 3 票，投不同作品，可随时取消/改投）
 * - data/state.json 原子写（临时文件 + rename）+ 进程内串行队列
 */

"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const WORKS_PATH = path.join(DATA_DIR, "works.json");
const STATE_PATH = path.join(DATA_DIR, "state.json");

const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT) || 8899;

const VOTER_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const MAX_BODY_BYTES = 1024 * 64; // 64KB 足够所有请求
const MAX_VOTES_PER_DEVICE = 3;

// 读取静态作品基础数据
function loadWorksData() {
  const raw = fs.readFileSync(WORKS_PATH, "utf8");
  return JSON.parse(raw);
}

const worksData = loadWorksData();
const worksList = Array.isArray(worksData.works) ? worksData.works : [];
const worksByNo = new Map(worksList.map((w) => [Number(w.no), w]));

// ---------- 状态持久化（原子写 + 串行锁） ----------
function defaultState() {
  return {
    votesByVoter: {},
    lottery: {
      prize: "",
      winners: [],
      updatedAt: null
    }
  };
}

function normalizeState(parsed) {
  const base = defaultState();
  if (!parsed || typeof parsed !== "object") return base;
  const rawVotes =
    parsed.votesByVoter && typeof parsed.votesByVoter === "object" && !Array.isArray(parsed.votesByVoter)
      ? parsed.votesByVoter
      : {};
  // 兼容旧格式 { work_no }；统一读成 { work_nos: [...] }（去重、只留已存在作品、最多 3 个）
  const votesByVoter = {};
  for (const [voterId, rec] of Object.entries(rawVotes)) {
    if (!rec || typeof rec !== "object") continue;
    const rawList = Array.isArray(rec.work_nos)
      ? rec.work_nos
      : rec.work_no !== undefined && rec.work_no !== null
        ? [rec.work_no]
        : [];
    const seen = new Set();
    const workNos = [];
    for (const item of rawList) {
      const no = Number(item);
      if (worksByNo.has(no) && !seen.has(no)) {
        seen.add(no);
        workNos.push(no);
        if (workNos.length >= MAX_VOTES_PER_DEVICE) break;
      }
    }
    if (workNos.length === 0) continue;
    workNos.sort((a, b) => a - b);
    votesByVoter[voterId] = {
      work_nos: workNos,
      nickname: typeof rec.nickname === "string" ? rec.nickname : "",
      ts: typeof rec.ts === "number" ? rec.ts : null
    };
  }
  const lottery =
    parsed.lottery && typeof parsed.lottery === "object"
      ? {
          prize: typeof parsed.lottery.prize === "string" ? parsed.lottery.prize : "",
          winners: Array.isArray(parsed.lottery.winners) ? parsed.lottery.winners : [],
          updatedAt: parsed.lottery.updatedAt ?? null
        }
      : base.lottery;
  return { votesByVoter, lottery };
}

function readStateFromDisk() {
  if (!fs.existsSync(STATE_PATH)) {
    const initial = defaultState();
    writeStateAtomic(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STATE_PATH, "utf8");
    return normalizeState(JSON.parse(raw));
  } catch (err) {
    console.error("[state] 读取 state.json 失败，使用默认状态:", err.message);
    return defaultState();
  }
}

function writeStateAtomic(stateObj) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpName = `.state.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  const tmpPath = path.join(DATA_DIR, tmpName);
  const content = JSON.stringify(stateObj, null, 2);
  fs.writeFileSync(tmpPath, content, "utf8");
  fs.renameSync(tmpPath, STATE_PATH);
}

let state = readStateFromDisk();
let writeChain = Promise.resolve();

function withStateLock(fn) {
  const run = writeChain.then(() => fn());
  writeChain = run.catch(() => {});
  return run;
}

// ---------- 业务辅助函数 ----------
function computeWorksWithVotes(currentState) {
  const counts = new Map();
  for (const w of worksList) {
    counts.set(Number(w.no), 0);
  }
  for (const rec of Object.values(currentState.votesByVoter)) {
    const nos = rec && Array.isArray(rec.work_nos) ? rec.work_nos : [];
    for (const rawNo of nos) {
      const no = Number(rawNo);
      if (counts.has(no)) {
        counts.set(no, counts.get(no) + 1);
      }
    }
  }
  let totalVotes = 0;
  const works = worksList.map((w) => {
    const votes = counts.get(Number(w.no)) || 0;
    totalVotes += votes;
    return {
      no: w.no,
      name: w.name,
      title: w.title,
      summary: w.summary,
      tags: w.tags,
      links: w.links,
      images: w.images,
      attending: Boolean(w.attending),
      votes
    };
  });
  return { works, totalVotes };
}

function countVoters(currentState) {
  return Object.values(currentState.votesByVoter).filter(
    (rec) => rec && Array.isArray(rec.work_nos) && rec.work_nos.length > 0
  ).length;
}

function voterWorkNos(currentState, voterId) {
  const rec = voterId && currentState.votesByVoter[voterId] ? currentState.votesByVoter[voterId] : null;
  if (!rec || !Array.isArray(rec.work_nos)) return [];
  return rec.work_nos.map(Number).filter((no) => Number.isInteger(no)).sort((a, b) => a - b);
}

function publicLottery(lottery) {
  return {
    prize: lottery.prize || "",
    winners: (lottery.winners || []).map((item) => ({
      name: item.name,
      prize: item.prize,
      ts: item.ts
    })),
    updatedAt: lottery.updatedAt ?? null
  };
}

// ---------- HTTP 工具 ----------
function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (!text) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          reject(new Error("INVALID_JSON"));
          return;
        }
        resolve(parsed);
      } catch (_e) {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", () => reject(new Error("READ_ERROR")));
  });
}

// ---------- 静态文件白名单 ----------
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon"
};

const EXACT_STATIC_FILES = new Set([
  "index.html",
  "styles.css",
  "app.js",
  "sp1-logo.png",
  "data/works.json"
]);

function serveStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { ok: false, error: "不支持的请求方法" });
    return;
  }

  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (_e) {
    sendJson(res, 400, { ok: false, error: "非法路径" });
    return;
  }

  const relPath = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");

  // 禁止路径穿越、隐藏文件、server.js、state.json
  if (
    !relPath ||
    relPath.includes("..") ||
    relPath.includes("\\") ||
    relPath.startsWith(".") ||
    relPath.includes("/.")
  ) {
    sendJson(res, 404, { ok: false, error: "页面不存在" });
    return;
  }

  const isAllowed =
    EXACT_STATIC_FILES.has(relPath) ||
    (relPath.startsWith("assets/") && !relPath.endsWith("/")) ||
    (relPath.startsWith("works/") && !relPath.endsWith("/"));

  if (!isAllowed) {
    sendJson(res, 404, { ok: false, error: "文件不存在" });
    return;
  }

  const fullPath = path.resolve(ROOT_DIR, relPath);
  if (!fullPath.startsWith(ROOT_DIR + path.sep)) {
    sendJson(res, 404, { ok: false, error: "文件不存在" });
    return;
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      sendJson(res, 404, { ok: false, error: "文件不存在" });
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const cacheControl =
      relPath.startsWith("assets/") || relPath.startsWith("works/")
        ? "public, max-age=3600"
        : "no-cache";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stat.size,
      "Cache-Control": cacheControl
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    const stream = fs.createReadStream(fullPath);
    stream.on("error", () => {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: "读取文件失败" });
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  });
}

// ---------- API 路由 ----------
async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method || "GET";

  // GET /api/works
  if (pathname === "/api/works" && method === "GET") {
    const { works, totalVotes } = computeWorksWithVotes(state);
    sendJson(res, 200, { ok: true, works, totalVotes });
    return;
  }

  // GET /api/state?voter_id=...
  if (pathname === "/api/state" && method === "GET") {
    const voterId = urlObj.searchParams.get("voter_id") || "";
    const { works, totalVotes } = computeWorksWithVotes(state);
    const voters = countVoters(state);
    const yourVotes = voterWorkNos(state, voterId);
    sendJson(res, 200, {
      ok: true,
      works,
      totalVotes,
      voters,
      max_votes: MAX_VOTES_PER_DEVICE,
      your_votes: yourVotes,
      your_vote: yourVotes.length === 1 ? yourVotes[0] : null,
      lottery: publicLottery(state.lottery)
    });
    return;
  }

  // POST /api/vote
  if (pathname === "/api/vote" && method === "POST") {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, {
        ok: false,
        error: err.message === "BODY_TOO_LARGE" ? "请求体过大" : "请求 JSON 格式错误"
      });
      return;
    }

    const workNo = Number(body.work_no);
    const voterId = typeof body.voter_id === "string" ? body.voter_id.trim() : "";
    const rawNickname = body.nickname === undefined || body.nickname === null ? "" : String(body.nickname).trim();

    if (!Number.isInteger(workNo) || !worksByNo.has(workNo)) {
      sendJson(res, 400, { ok: false, error: "作品编号无效" });
      return;
    }
    const targetWork = worksByNo.get(workNo);
    if (!targetWork.attending) {
      sendJson(res, 400, { ok: false, error: "该作品无法到场，暂不开放投票" });
      return;
    }
    if (!VOTER_ID_RE.test(voterId)) {
      sendJson(res, 400, { ok: false, error: "voter_id 格式无效（需 6–64 位字母/数字/下划线/短横线）" });
      return;
    }
    if (rawNickname.length > 20) {
      sendJson(res, 400, { ok: false, error: "昵称最多 20 个字" });
      return;
    }

    // 语义 = 切换：已投该作品则取消；未投且未满 3 票则加一票；满 3 票返回 409 code=full
    const result = await withStateLock(() => {
      const existing = state.votesByVoter[voterId];
      const current = existing && Array.isArray(existing.work_nos) ? existing.work_nos.slice() : [];
      const nicknameToSave = rawNickname || (existing ? existing.nickname || "" : "");
      const now = Date.now();

      if (current.includes(workNo)) {
        const next = current.filter((no) => no !== workNo).sort((a, b) => a - b);
        if (next.length === 0) {
          delete state.votesByVoter[voterId];
        } else {
          state.votesByVoter[voterId] = { work_nos: next, nickname: nicknameToSave, ts: now };
        }
        writeStateAtomic(state);
        const { works, totalVotes } = computeWorksWithVotes(state);
        return {
          status: 200,
          payload: { ok: true, your_votes: next, works, totalVotes, voters: countVoters(state) }
        };
      }

      if (current.length >= MAX_VOTES_PER_DEVICE) {
        return {
          status: 409,
          payload: {
            ok: false,
            error: "已投满 3 票，先取消一票再投",
            code: "full",
            your_votes: current.slice().sort((a, b) => a - b)
          }
        };
      }

      const next = current.concat(workNo).sort((a, b) => a - b);
      state.votesByVoter[voterId] = { work_nos: next, nickname: nicknameToSave, ts: now };
      writeStateAtomic(state);
      const { works, totalVotes } = computeWorksWithVotes(state);
      return {
        status: 200,
        payload: { ok: true, your_votes: next, works, totalVotes, voters: countVoters(state) }
      };
    });

    sendJson(res, result.status, result.payload);
    return;
  }

  // 未知 /api/* 路由
  sendJson(res, 404, { ok: false, error: "接口不存在" });
}

// ---------- 启动服务 ----------
const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  if (urlObj.pathname.startsWith("/api/")) {
    handleApi(req, res, urlObj).catch((err) => {
      console.error("[api] 未处理异常:", err);
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: "服务器内部错误" });
      }
    });
    return;
  }
  serveStatic(req, res, urlObj.pathname);
});

server.listen(PORT, HOST, () => {
  console.log(`22 Unknown 22 server listening on http://${HOST}:${PORT}`);
});
