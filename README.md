# 22 Unknown 22 · 现场作品与投票页（SP1）

27 件作品展示 + 现场投票页（每台设备最多 3 票，投不同作品，可随时取消改投）。

- 线上地址：<https://22u22.n1.school/>
- 技术栈：零依赖 Node ≥ 18 + 原生 JS/CSS；黑白灰设计系统，无外部资源。
- 许可证：MIT（见 [LICENSE](./LICENSE)）

## 本地运行

```bash
PORT=8899 node server.js
```

打开 <http://127.0.0.1:8899> 即可。首次启动会自动生成 `data/state.json` 用于保存投票状态（该文件已 gitignore，不会入库）。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `index.html` | 单页入口：顶栏、首屏序章、作品列表、榜单抽屉、页脚。 |
| `styles.css` | 全站样式：严格黑白灰设计系统与响应式布局。 |
| `app.js` | 前端逻辑：渲染作品与榜单、投票/取消/改投（每台设备 3 票）、详情展开。 |
| `server.js` | 零依赖 Node 服务：静态白名单、`/api/state`、`/api/vote`、状态文件原子写。 |
| `sp1-logo.png` | 顶栏 SP1 字标（透明底 PNG）。 |
| `data/works.json` | 活动信息与 27 条作品数据（唯一内容数据源）。 |
| `works/` | 作品截图等图片资源，通过 `/works/<文件名>` 引用。 |
| `scripts/check_privacy.py` | 隐私与结构自检脚本（CI 与本地共用）。 |
| `.github/workflows/privacy-check.yml` | CI：PR 与 main 推送时跑隐私检查与 JS 语法检查。 |
| `.github/PULL_REQUEST_TEMPLATE.md` | PR 模板与自查清单。 |

## 数据格式

`data/works.json` 顶层包含 `event` 与 `works`：

- `event`：活动元信息（名称、日期、地点、流程等），仅作说明用途。
- `works`：作品数组，顺序即页面展示顺序。

每条作品允许的字段：

| 字段 | 说明 |
| --- | --- |
| `no` | 内部投票键（整数，唯一）。**不得改动或复用**，与展示序号无关。 |
| `name` | 展示名，只能是公开 handle。 |
| `title` | 作品标题。 |
| `summary` | 作品简介。 |
| `tags` | 标签数组。 |
| `links` | 链接数组：`[{"label": "...", "url": "https://..."}]`，第一条链接作为卡片主按钮。 |
| `attending` | 布尔值；`false` 的条目会进入页面底部「无法到场」区。 |
| `images` | 可选，缩略图数组：`[{"src": "/works/xxx.webp", "alt": "..."}]`；图片文件放在 `works/` 下，用 `/works/xxx.webp` 引用；没有该字段则显示默认线稿。 |

展示顺序与投票：

- 页面按 `works` 数组顺序展示，卡片左侧展示序号按位置自动重排（01–27）。
- 投票接口：`GET /api/state?voter_id=<id>` 读取实时状态，返回 `works`、`totalVotes`、`voters`、`max_votes: 3`、`your_votes`（本设备已投的 work no 升序数组；兼容字段 `your_vote` 仅在恰好 1 票时给出该 no，否则为 `null`）。
- `POST /api/vote` 提交 `{ "work_no": <no>, "voter_id": "..." }`，语义是**切换**：该作品已在本设备票里则取消这一票；未投且当前票数小于 3 则加一票；未投且已满 3 票时返回 HTTP 409 `{ "ok": false, "code": "full", "error": "已投满 3 票，先取消一票再投", "your_votes": [...] }`。成功返回 `{ "ok": true, "your_votes": [...], "works": [...], "totalVotes": <n>, "voters": <n> }`。
- `voter_id` 存在浏览器 localStorage；每台设备最多 3 票、必须投不同作品，投完后可随时取消任意一票再投别的；刷新后由 `your_votes` 恢复本设备已投的卡片状态。
- 本地状态文件 `data/state.json`（不入库）结构：`{"votesByVoter": {"<voter_id>": {"work_nos": [9, 18], "nickname": "", "ts": 1798...}}, "lottery": {"prize": "", "winners": [], "updatedAt": null}}`。`work_nos` 为去重升序数组（长度 0–3），每项必须是存在的作品 `no`；`totalVotes` 由所有 `work_nos` 汇总，`voters` 为至少有一票的设备数。旧格式 `{"work_no": N}` 读取时自动兼容为 `[N]`，下一次写入时整文件升级为新格式。`lottery` 字段仅为兼容旧数据结构保留（恒为空），页面不使用。

## 如何参与（PR 主流程）

1. Fork 本仓库，并新建一个分支。
2. 在分支上修改（见下方两种常见场景）。
3. 本地运行 `python3 scripts/check_privacy.py`，确认 0 命中。
4. 提交 PR，并按模板逐项勾选自查清单。
5. 维护者 review 后合并；**合并后由维护者手动部署**（CI 只做检查，不做部署）。

### 作品主理人更新自己的作品

- 只改 `data/works.json` 里自己那一条的 `title` / `summary` / `tags` / `links` / `images`。
- 新增图片放到 `works/` 目录，并在 `images` 中用 `/works/<文件名>` 引用。
- 一个 PR 只改自己这一条，不要顺手改别人或公共代码。

### 修 bug / 改样式

- 不改投票语义（`/api/state`、`/api/vote` 的字段、切换逻辑与每台设备 3 票上限）。
- 不破坏黑白灰视觉约束：不引入彩色元素、渐变或外部字体/脚本。
- 附上改动前后截图，便于 review。

## 隐私红线（最重要）

- 展示名只能用公开 handle，**不得**出现作者本人的真实姓名、学校、年级/在读状态、生日、电话、邮箱、个人微信、证件号；`summary` 也不得写作者本人的学校与年级。作品标题、链接、截图里的机构名（如校园题材的「交大」）属于作者公开作品内容，按原样保留。
- `title`、`links` 中同样不得包含作者本人的真实姓名、学校、年级或其他可定位到个人的隐私信息。
- 作品链接仅限公开的作品主页、代码仓库、演示地址与公开主页。
- 如发现仓库内容泄露了任何个人隐私，请提 issue 或私信维护者处理。
- 请勿在 issue、PR 或评论里粘贴任何个人联系方式。

## 许可证

[MIT](./LICENSE) © 2026 SP1 × 22 Unknown 22
