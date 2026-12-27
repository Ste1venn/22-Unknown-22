/*
 * 22 Unknown 22 — 现场作品列表与投票（零依赖原生 JS）
 * 主线：直接体验 → 回来投票；每 4 秒定点同步票数与已投状态，不重建列表。
 */

(function () {
  "use strict";

  const VOTER_ID_KEY = "22u22_voter_id";
  const POLL_MS = 4000;
  const MAX_VOTES = 3;
  const FULL_VOTES_MSG = "已投满 3 票，先取消一票再投";

  // 每件作品：一句据实的「能玩什么」 + 真实入口（取自服务端 links；不新增链接）
  const WORK_PRESENTATION = {
    1: {
      play: "看机械手靠触觉和生成式模型稳住握姿，完成握锤、拧螺丝。",
      primaryLabel: "项目主页",
      action: "看项目主页"
    },
    2: {
      play: "在线使用共享 3D 打印平台：集中管理打印机、审核并调度任务。",
      primaryLabel: "PlateRelay",
      action: "打开 PlateRelay"
    },
    3: {
      play: "大屏主控台加手机遥控的线下日麻实时计分，还支持拍照算手牌。",
      primaryLabel: "在线体验",
      action: "在线体验"
    },
    4: {
      play: "面向国际象棋学习者的开源平台：走法、棋题、对弈，AI 结合 Stockfish 讲解每一步。",
      primaryLabel: "项目官网",
      action: "打开棋童"
    },
    5: {
      play: "经 int8 量化后仅 3.2MB 的本地翻译模型；暂无在线 Demo 或仓库。",
      primaryLabel: "",
      action: ""
    },
    6: {
      play: "把闪卡和错题本合在一起：间隔重复巩固知识，再用 Pattern 把反复出现的错误连起来。",
      primaryLabel: "在线体验",
      action: "在线体验"
    },
    7: {
      play: "一个带可视化效果的网页音乐播放器；当前链接为作者个人主页。",
      primaryLabel: "个人主页",
      action: "个人主页"
    },
    8: {
      play: "在 Pico 上运行的秘密花园应用，现场展示；当前链接为源码仓库。",
      primaryLabel: "GitHub",
      action: "看源码 GitHub"
    },
    9: {
      play: "浏览器 FPS：自定义枪械、多人联机，3 张地图、4 种模式、2 种天气。",
      primaryLabel: "在线体验（临时）",
      action: "在线体验（临时）"
    },
    18: {
      play: "AhaKey：语音指挥 AI 编程与 Agent 集群的开放硬件键盘。",
      primaryLabel: "AhaKey GitHub",
      action: "AhaKey GitHub"
    },
    15: {
      play: "帮人理清多道备菜思路的厨房智能体：智能菜谱、食材管理、语音答疑。",
      primaryLabel: "在线体验",
      action: "在线体验"
    },
    14: {
      play: "开月球车在月面漫游的 3D 网页游戏，单人探索或多人联机，探测黑洞、打卡地标。",
      primaryLabel: "在线试玩",
      action: "在线试玩"
    },
    21: {
      play: "打开网页就玩的节奏音游，跟着《Shelter》的节拍点击转向。",
      primaryLabel: "在线体验",
      action: "在线体验"
    },
    22: {
      play: "把目标设计成关卡、把资源设计成卡牌的人生管理 App。",
      primaryLabel: "在线体验",
      action: "在线体验"
    },
    23: {
      play: "五件校园作品：三维校园漫游、校园开放世界游戏、选餐助手、赛事组队和无障碍双人解谜。",
      primaryLabel: "个人主页",
      action: "打开个人主页"
    },
    24: {
      play: "住进 QQ、飞书里的主动型 Agent，一句话就带着上下文调用 Codex / Claude Code 干活。",
      primaryLabel: "项目官网",
      action: "打开项目官网"
    },
    25: {
      play: "现场量房 App：手机画户型、记尺寸，一键导出分层 CAD。",
      primaryLabel: "官网",
      action: "打开官网"
    },
    26: {
      play: "像素风网页游戏：扮演阿晴在油麻地街巷取菠萝包、跟街坊聊天拍照。",
      primaryLabel: "在线体验",
      action: "在线体验"
    },
    27: {
      play: "分析密码子翻译偏好与效率的开源流程，解释基因到蛋白质的翻译过程。",
      primaryLabel: "GitHub",
      action: "看源码 GitHub"
    },
    28: {
      play: "三个 App（看病吃药 / 心理学 / 记梦）加一块显示心率的胸牌，还串起导盲设备与控梯系统。",
      primaryLabel: "总入口",
      action: "打开总入口"
    },
    29: {
      play: "按位置和天气生成今日钓鱼策略，24 小时趋势看风看气压，还能把渔获养进电子鱼缸。",
      primaryLabel: "下载 App",
      action: "下载 App"
    },
    30: {
      play: "在 App Store 环大陆上架的录音 App：实时 AI 转写与双语翻译、说话人分离、自动摘要与笔记。",
      primaryLabel: "App Store",
      action: "App Store"
    }
  };

  // 基于每件作品真实技术特征绘制的抽象系统示意（无伪造截图/UI）
  function getWorkSchematicSvg(no) {
    switch (Number(no)) {
      case 1:
        return `<svg class="work-schematic-art" viewBox="0 0 220 82" fill="none" aria-hidden="true">
          <circle cx="52" cy="56" r="18" stroke="currentColor" stroke-width="1.2" opacity="0.22"/>
          <path d="M52 56L72 28L96 20" stroke="currentColor" stroke-width="1.6"/>
          <path d="M52 56L84 36L116 26" stroke="currentColor" stroke-width="1.6"/>
          <path d="M52 56L92 48L128 42" stroke="currentColor" stroke-width="1.6"/>
          <path d="M52 56L86 64L114 66" stroke="currentColor" stroke-width="1.6"/>
          <circle cx="72" cy="28" r="2.6" fill="currentColor"/>
          <circle cx="96" cy="20" r="3" stroke="currentColor" stroke-width="1.4" fill="var(--surface)"/>
          <circle cx="84" cy="36" r="2.6" fill="currentColor"/>
          <circle cx="116" cy="26" r="3" stroke="currentColor" stroke-width="1.4" fill="var(--surface)"/>
          <circle cx="92" cy="48" r="2.6" fill="currentColor"/>
          <circle cx="128" cy="42" r="3" stroke="currentColor" stroke-width="1.4" fill="var(--surface)"/>
          <circle cx="86" cy="64" r="2.6" fill="currentColor"/>
          <path d="M150 22H208M150 38H196M150 54H208M150 66H184" stroke="currentColor" stroke-width="1" opacity="0.28"/>
          <circle cx="150" cy="42" r="12" stroke="currentColor" stroke-width="1" stroke-dasharray="3 3" opacity="0.45"/>
        </svg>`;
      case 2:
        return `<svg class="work-schematic-art" viewBox="0 0 220 82" fill="none" aria-hidden="true">
          <path d="M22 54L64 36L106 54L64 72L22 54Z" stroke="currentColor" stroke-width="1.4"/>
          <path d="M22 40L64 22L106 40L64 58L22 40Z" stroke="currentColor" stroke-width="1.2" opacity="0.6"/>
          <path d="M22 26L64 8L106 26L64 44L22 26Z" stroke="currentColor" stroke-width="1" opacity="0.32"/>
          <path d="M126 18H198V34H126V18Z" stroke="currentColor" stroke-width="1.2"/>
          <path d="M126 42H198V58H126V42Z" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
          <line x1="106" y1="40" x2="126" y2="26" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3"/>
          <line x1="106" y1="54" x2="126" y2="50" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3"/>
          <rect x="134" y="23" width="24" height="6" fill="currentColor" opacity="0.85"/>
          <rect x="134" y="47" width="42" height="6" fill="currentColor" opacity="0.3"/>
          <line x1="120" y1="68" x2="204" y2="68" stroke="currentColor" stroke-width="1" opacity="0.28"/>
        </svg>`;
      case 3:
        return `<svg class="work-schematic-art" viewBox="0 0 220 82" fill="none" aria-hidden="true">
          <rect x="26" y="16" width="24" height="36" rx="2" stroke="currentColor" stroke-width="1.4"/>
          <rect x="56" y="16" width="24" height="36" rx="2" stroke="currentColor" stroke-width="1.4"/>
          <rect x="86" y="16" width="24" height="36" rx="2" stroke="currentColor" stroke-width="1.4"/>
          <path d="M20 10H32M20 10V22M116 10H104M116 10V22M20 58H32M20 58V46M116 58H104M116 58V46" stroke="currentColor" stroke-width="1.4" opacity="0.8"/>
          <circle cx="152" cy="34" r="4" fill="currentColor"/>
          <circle cx="192" cy="18" r="3" stroke="currentColor" stroke-width="1.4"/>
          <circle cx="192" cy="50" r="3" stroke="currentColor" stroke-width="1.4"/>
          <line x1="156" y1="32" x2="189" y2="19" stroke="currentColor" stroke-width="1.2"/>
          <line x1="156" y1="36" x2="189" y2="49" stroke="currentColor" stroke-width="1.2"/>
          <line x1="120" y1="34" x2="144" y2="34" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3"/>
          <line x1="26" y1="68" x2="196" y2="68" stroke="currentColor" stroke-width="1" opacity="0.22"/>
        </svg>`;
      case 4:
        return `<svg class="work-schematic-art" viewBox="0 0 220 82" fill="none" aria-hidden="true">
          <g stroke="currentColor" stroke-width="1" opacity="0.3">
            <rect x="40" y="10" width="60" height="60"/>
            <line x1="55" y1="10" x2="55" y2="70"/><line x1="70" y1="10" x2="70" y2="70"/><line x1="85" y1="10" x2="85" y2="70"/>
            <line x1="40" y1="25" x2="100" y2="25"/><line x1="40" y1="40" x2="100" y2="40"/><line x1="40" y1="55" x2="100" y2="55"/>
          </g>
          <rect x="40" y="10" width="15" height="15" fill="currentColor" opacity="0.14"/>
          <rect x="70" y="10" width="15" height="15" fill="currentColor" opacity="0.14"/>
          <rect x="55" y="25" width="15" height="15" fill="currentColor" opacity="0.14"/>
          <rect x="85" y="25" width="15" height="15" fill="currentColor" opacity="0.14"/>
          <rect x="40" y="40" width="15" height="15" fill="currentColor" opacity="0.14"/>
          <rect x="70" y="40" width="15" height="15" fill="currentColor" opacity="0.14"/>
          <rect x="55" y="55" width="15" height="15" fill="currentColor" opacity="0.14"/>
          <path d="M62.5 62.5V32.5H92.5" stroke="currentColor" stroke-width="1.8"/>
          <circle cx="62.5" cy="62.5" r="3" fill="currentColor"/>
          <circle cx="92.5" cy="32.5" r="3.5" stroke="currentColor" stroke-width="1.6" fill="var(--surface)"/>
          <path d="M126 24H198M126 40H174M126 56H188" stroke="currentColor" stroke-width="1.2" opacity="0.4"/>
        </svg>`;
      case 5:
        return `<svg class="work-schematic-art" viewBox="0 0 220 82" fill="none" aria-hidden="true">
          <rect x="76" y="18" width="44" height="44" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.5"/>
          <rect x="88" y="30" width="20" height="20" stroke="currentColor" stroke-width="1.2" opacity="0.6"/>
          <line x1="138" y1="34" x2="196" y2="34" stroke="currentColor" stroke-width="1" opacity="0.35"/>
          <line x1="138" y1="48" x2="176" y2="48" stroke="currentColor" stroke-width="1" opacity="0.25"/>
        </svg>`;
      case 6:
        return `<svg class="work-schematic-art" viewBox="0 0 220 82" fill="none" aria-hidden="true">
          <rect x="34" y="14" width="150" height="54" rx="2" stroke="currentColor" stroke-width="1.2" opacity="0.32"/>
          <rect x="44" y="10" width="150" height="54" rx="2" stroke="currentColor" stroke-width="1.5" fill="var(--surface)"/>
          <line x1="119" y1="10" x2="119" y2="64" stroke="currentColor" stroke-width="1.2"/>
          <line x1="56" y1="24" x2="104" y2="24" stroke="currentColor" stroke-width="1.4" opacity="0.7"/>
          <line x1="56" y1="36" x2="94" y2="36" stroke="currentColor" stroke-width="1.2" opacity="0.4"/>
          <line x1="56" y1="48" x2="100" y2="48" stroke="currentColor" stroke-width="1.2" opacity="0.4"/>
          <path d="M136 42L146 26L156 42H136Z" stroke="currentColor" stroke-width="1.4"/>
          <line x1="164" y1="28" x2="182" y2="28" stroke="currentColor" stroke-width="1.4"/>
          <line x1="164" y1="38" x2="178" y2="38" stroke="currentColor" stroke-width="1.2" opacity="0.5"/>
        </svg>`;
      case 7:
        return `<svg class="work-schematic-art" viewBox="0 0 220 82" fill="none" aria-hidden="true">
          <line x1="20" y1="41" x2="202" y2="41" stroke="currentColor" stroke-width="1" opacity="0.22"/>
          <rect x="30" y="33" width="6" height="16" fill="currentColor" opacity="0.35"/>
          <rect x="44" y="21" width="6" height="40" fill="currentColor" opacity="0.75"/>
          <rect x="58" y="29" width="6" height="24" fill="currentColor" opacity="0.5"/>
          <rect x="72" y="13" width="6" height="56" fill="currentColor"/>
          <rect x="86" y="25" width="6" height="32" fill="currentColor" opacity="0.65"/>
          <rect x="100" y="17" width="6" height="48" fill="currentColor" opacity="0.88"/>
          <rect x="114" y="31" width="6" height="20" fill="currentColor" opacity="0.45"/>
          <rect x="128" y="23" width="6" height="36" fill="currentColor" opacity="0.7"/>
          <rect x="142" y="35" width="6" height="12" fill="currentColor" opacity="0.3"/>
          <path d="M160 41C166 20 174 20 180 41C186 62 194 62 200 41" stroke="currentColor" stroke-width="1.5"/>
        </svg>`;
      case 8:
        return `<svg class="work-schematic-art" viewBox="0 0 220 82" fill="none" aria-hidden="true">
          <circle cx="110" cy="41" r="32" stroke="currentColor" stroke-width="1" stroke-dasharray="3 3" opacity="0.35"/>
          <circle cx="110" cy="41" r="22" stroke="currentColor" stroke-width="1.2" opacity="0.65"/>
          <circle cx="110" cy="41" r="10" stroke="currentColor" stroke-width="1.5"/>
          <circle cx="110" cy="41" r="2.5" fill="currentColor"/>
          <circle cx="110" cy="9" r="3" fill="currentColor"/>
          <circle cx="142" cy="41" r="2.5" stroke="currentColor" stroke-width="1.4" fill="var(--surface)"/>
          <circle cx="78" cy="41" r="2.5" stroke="currentColor" stroke-width="1.4" fill="var(--surface)"/>
          <line x1="28" y1="41" x2="72" y2="41" stroke="currentColor" stroke-width="1" opacity="0.25"/>
          <line x1="148" y1="41" x2="192" y2="41" stroke="currentColor" stroke-width="1" opacity="0.25"/>
        </svg>`;
      case 9:
        return `<svg class="work-schematic-art" viewBox="0 0 220 82" fill="none" aria-hidden="true">
          <line x1="18" y1="41" x2="202" y2="41" stroke="currentColor" stroke-width="1" opacity="0.3"/>
          <path d="M110 41L24 74M110 41L196 74M110 41L62 74M110 41L158 74" stroke="currentColor" stroke-width="1" opacity="0.28"/>
          <polygon points="48,41 64,20 82,41" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
          <polygon points="140,41 160,16 178,41" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>
          <circle cx="110" cy="41" r="10" stroke="currentColor" stroke-width="1.5"/>
          <line x1="110" y1="25" x2="110" y2="35" stroke="currentColor" stroke-width="1.4"/>
          <line x1="110" y1="47" x2="110" y2="57" stroke="currentColor" stroke-width="1.4"/>
          <line x1="94" y1="41" x2="104" y2="41" stroke="currentColor" stroke-width="1.4"/>
          <line x1="116" y1="41" x2="126" y2="41" stroke="currentColor" stroke-width="1.4"/>
        </svg>`;
      default:
        return `<svg class="work-schematic-art" viewBox="0 0 220 82" fill="none" aria-hidden="true">
          <line x1="20" y1="41" x2="200" y2="41" stroke="currentColor" stroke-width="1.2" opacity="0.35"/>
          <circle cx="110" cy="41" r="14" stroke="currentColor" stroke-width="1.4"/>
        </svg>`;
    }
  }

  // 状态
  let worksState = [];
  let totalVotes = 0;
  let totalVoters = 0;
  let yourVotes = [];
  let isVoting = false;
  let hasLoadedWorks = false;
  let hasBuiltWorks = false;
  const expandedSet = new Set();

  // DOM
  const leaderboardEl = document.getElementById("leaderboard");
  const leaderboardEmptyEl = document.getElementById("leaderboard-empty");
  const totalVotesEl = document.getElementById("total-votes");
  const totalVotersEl = document.getElementById("total-voters");
  const topbarVotesBadgeEl = document.getElementById("topbar-votes-badge");
  const yourVotesCountEl = document.getElementById("your-votes-count");

  const worksGridEl = document.getElementById("works-grid");
  const absentGridEl = document.getElementById("absent-grid");
  const toastEl = document.getElementById("toast");

  const openRankingBtn = document.getElementById("open-ranking-btn");
  const closeRankingBtn = document.getElementById("close-ranking-btn");
  const rankingSheet = document.getElementById("ranking-sheet");
  const sheetBackdrop = document.getElementById("sheet-backdrop");

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatNo(num) {
    return String(num).padStart(2, "0");
  }

  let toastTimer = null;
  function showToast(msg, type) {
    toastEl.textContent = msg;
    toastEl.className = "toast is-show";
    if (type === "success") toastEl.classList.add("is-success");
    if (type === "error") toastEl.classList.add("is-error");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("is-show");
    }, 2500);
  }

  function isWorkVoted(workNo) {
    return yourVotes.includes(Number(workNo));
  }

  function voteButtonLabel(isVoted) {
    return isVoted ? "已投 ✓ · 再点取消" : "投这一票";
  }

  function renderYourVotesCount() {
    if (!yourVotesCountEl) return;
    const count = yourVotes.length;
    const isFull = count >= MAX_VOTES;
    yourVotesCountEl.textContent = isFull ? "你已投 3/3 · 可取消改投" : `你已投 ${count}/${MAX_VOTES} 票`;
    yourVotesCountEl.classList.toggle("is-full", isFull);
  }

  function getStoredVoterId() {
    try {
      return localStorage.getItem(VOTER_ID_KEY) || "";
    } catch (_e) {
      return "";
    }
  }

  function ensureVoterId() {
    let id = getStoredVoterId();
    if (/^[A-Za-z0-9_-]{6,64}$/.test(id)) return id;
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      id = window.crypto.randomUUID().replace(/[^A-Za-z0-9_-]/g, "");
    } else {
      id = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    }
    id = id.slice(0, 32);
    try {
      localStorage.setItem(VOTER_ID_KEY, id);
    } catch (_e) {
      // 忽略存储不可用
    }
    return id;
  }

  function getAttendingWorks() {
    return worksState.filter((w) => w.attending !== false && Number(w.no) !== 5);
  }

  function getAbsentWorks() {
    return worksState.filter((w) => w.attending === false || Number(w.no) === 5);
  }

  function presentationFor(work) {
    const p = WORK_PRESENTATION[Number(work.no)];
    if (p) return p;
    return {
      play: work.summary || "",
      primaryLabel: (work.links && work.links[0] && work.links[0].label) || "",
      action: (work.links && work.links[0] && work.links[0].label) || ""
    };
  }

  function getPrimaryLink(work, pres) {
    const links = Array.isArray(work.links) ? work.links : [];
    if (!pres.primaryLabel) return null;
    return links.find((l) => l.label === pres.primaryLabel) || links[0] || null;
  }

  function renderLeaderboard() {
    if (totalVotesEl) totalVotesEl.textContent = String(totalVotes);
    if (totalVotersEl) totalVotersEl.textContent = String(totalVoters);
    if (topbarVotesBadgeEl) topbarVotesBadgeEl.textContent = String(totalVotes);
    if (leaderboardEmptyEl) {
      leaderboardEmptyEl.style.display = totalVotes === 0 ? "block" : "none";
    }

    const orderOf = (work) => worksState.indexOf(work);
    const attending = getAttendingWorks().slice();
    attending.sort((a, b) => (b.votes || 0) - (a.votes || 0) || orderOf(a) - orderOf(b));
    const maxVotes = Math.max(1, ...attending.map((w) => w.votes || 0));

    leaderboardEl.innerHTML = attending
      .map((w, idx) => {
        const votes = w.votes || 0;
        const pct = votes === 0 ? 0 : Math.max(4, Math.round((votes / maxVotes) * 100));
        const isLeader = idx === 0 && votes > 0;
        return `
          <div class="rank-row${isLeader ? " is-leader" : ""}">
            <div class="rank-pos">${formatNo(idx + 1)}</div>
            <div class="rank-main">
              <div class="rank-title-line">
                <span class="rank-title">${escapeHtml(w.title)}</span>
                <span class="rank-author">${escapeHtml(w.name)}</span>
              </div>
              <div class="rank-bar-track">
                <div class="rank-bar-fill" style="width: ${pct}%"></div>
              </div>
            </div>
            <div class="rank-votes">${votes}<small>票</small></div>
          </div>
        `;
      })
      .join("");
  }

  function buildWorkRow(work, isAbsent, displayNo) {
    const pres = presentationFor(work);
    const isVoted = !isAbsent && isWorkVoted(work.no);
    const isExpanded = expandedSet.has(work.no);
    const primary = isAbsent ? null : getPrimaryLink(work, pres);
    const links = Array.isArray(work.links) ? work.links : [];
    const extraLinks = links.filter((l) => !primary || l.url !== primary.url || l.label !== primary.label);
    // 带 ①–⑤ 序号的入口链接单独成组，紧跟主按钮展示（与视频/开源等辅助链接区分）
    const ENTRY_LABEL_RE = /^[①②③④⑤]/;
    const entryLinks = extraLinks.filter((l) => ENTRY_LABEL_RE.test(String(l.label || "").trim()));
    const auxLinks = extraLinks.filter((l) => !ENTRY_LABEL_RE.test(String(l.label || "").trim()));

    const row = document.createElement("article");
    row.className = `work-row${isVoted ? " is-voted" : ""}${isAbsent ? " is-absent" : ""}${isExpanded ? " is-expanded" : ""}`;
    row.setAttribute("data-work-no", String(work.no));
    row.setAttribute("role", "listitem");

    const tagsHtml = (work.tags || [])
      .map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`)
      .join("");

    const entryHtml = entryLinks
      .map(
        (link) =>
          `<a class="work-entry-link" href="${escapeHtml(link.url)}" target="_blank" rel="noopener">${escapeHtml(link.label)} <span class="arrow" aria-hidden="true">↗</span></a>`
      )
      .join("");

    const extraHtml = auxLinks
      .map(
        (link) =>
          `<a class="work-extra-link" href="${escapeHtml(link.url)}" target="_blank" rel="noopener">${escapeHtml(link.label)} ↗</a>`
      )
      .join("");

    const primaryHtml = primary
      ? `<a class="play-link work-link-primary" href="${escapeHtml(primary.url)}" target="_blank" rel="noopener">${escapeHtml(pres.action || primary.label)} <span class="arrow" aria-hidden="true">↗</span></a>`
      : "";

    const images = Array.isArray(work.images) ? work.images : [];
    const imagesHtml = images.length
      ? `<div class="work-images">${images
          .map(
            (img) =>
              `<a class="work-image-link" href="${escapeHtml(img.src)}" target="_blank" rel="noopener"><img class="work-image" src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt || "")}" loading="lazy" decoding="async" /></a>`
          )
          .join("")}</div>`
      : "";

    const voteHtml = isAbsent
      ? ""
      : `<button type="button" class="vote-btn${isVoted ? " is-voted" : ""}" data-vote-btn="${work.no}" aria-pressed="${isVoted ? "true" : "false"}">${voteButtonLabel(isVoted)}</button>`;

    row.innerHTML = `
      <div class="work-index">
        <span class="work-no mono">${formatNo(displayNo || work.no)}</span>
        ${isAbsent ? "" : `<span class="work-votes mono"><strong data-vote-num="${work.no}">${work.votes || 0}</strong> 票</span>`}
      </div>
      <div class="work-main">
        <div class="work-head">
          <div class="work-heading">
            <h3 class="work-title">${escapeHtml(work.title)}</h3>
            <div class="work-byline">
              <span class="work-author">${escapeHtml(work.name)}</span>
              ${isAbsent ? `<span class="work-sep" aria-hidden="true">·</span><span class="work-status">本次无法到场</span>` : ""}
            </div>
          </div>
          <div class="work-art">${getWorkSchematicSvg(work.no)}</div>
        </div>
        <p class="work-play">${escapeHtml(pres.play)}</p>
        ${imagesHtml}
        <div class="work-actions">
          ${primaryHtml}
          ${voteHtml}
          <button type="button" class="work-detail-btn" aria-expanded="${isExpanded ? "true" : "false"}" aria-controls="work-detail-${work.no}">${isExpanded ? "收起" : "详情"}</button>
        </div>
        ${entryHtml ? `<div class="work-entries" role="group" aria-label="作品入口">${entryHtml}</div>` : ""}
        <div id="work-detail-${work.no}" class="work-detail"${isExpanded ? "" : " hidden"}>
          <p class="work-detail-summary">${escapeHtml(work.summary || "")}</p>
          ${tagsHtml ? `<div class="work-tags">${tagsHtml}</div>` : ""}
          ${extraHtml ? `<div class="work-extra-links">${extraHtml}</div>` : ""}
        </div>
      </div>
    `;

    const detailBtn = row.querySelector(".work-detail-btn");
    const detailEl = row.querySelector(`#work-detail-${work.no}`);
    if (detailBtn && detailEl) {
      detailBtn.addEventListener("click", () => {
        const expanded = detailBtn.getAttribute("aria-expanded") !== "true";
        detailBtn.setAttribute("aria-expanded", expanded ? "true" : "false");
        detailBtn.textContent = expanded ? "收起" : "详情";
        detailEl.hidden = !expanded;
        row.classList.toggle("is-expanded", expanded);
        if (expanded) expandedSet.add(work.no);
        else expandedSet.delete(work.no);
      });
    }

    if (!isAbsent) {
      const voteBtn = row.querySelector(`[data-vote-btn="${work.no}"]`);
      if (voteBtn) {
        voteBtn.addEventListener("click", () => handleVote(work.no, work.title));
      }
    }

    return row;
  }

  // 定点更新票数与已投状态，不重建列表 DOM，不丢滚动位置与焦点
  function patchVoteUI() {
    worksState.forEach((w) => {
      const countEl = worksGridEl.querySelector(`[data-vote-num="${w.no}"]`);
      if (countEl) countEl.textContent = String(w.votes || 0);

      const rowEl = worksGridEl.querySelector(`[data-work-no="${w.no}"]`);
      const btnEl = worksGridEl.querySelector(`[data-vote-btn="${w.no}"]`);
      const isVoted = isWorkVoted(w.no);
      if (rowEl) rowEl.classList.toggle("is-voted", isVoted);
      if (btnEl) {
        btnEl.classList.toggle("is-voted", isVoted);
        btnEl.textContent = voteButtonLabel(isVoted);
        btnEl.setAttribute("aria-pressed", isVoted ? "true" : "false");
        btnEl.disabled = isVoting;
      }
    });
  }

  function renderWorks(forceRebuild) {
    if (!hasLoadedWorks) return;
    if (!forceRebuild && hasBuiltWorks) {
      patchVoteUI();
      return;
    }

    // 展示序号按 works.json 数组位置重排（内部 no 与投票键不变）
    const displayNoByNo = new Map(worksState.map((w, idx) => [Number(w.no), idx + 1]));

    worksGridEl.innerHTML = "";
    getAttendingWorks().forEach((work) => {
      worksGridEl.appendChild(buildWorkRow(work, false, displayNoByNo.get(Number(work.no))));
    });

    absentGridEl.innerHTML = "";
    getAbsentWorks().forEach((work) => {
      absentGridEl.appendChild(buildWorkRow(work, true, displayNoByNo.get(Number(work.no))));
    });

    hasBuiltWorks = true;
  }

  async function handleVote(workNo, workTitle) {
    if (isVoting) return;
    const targetNo = Number(workNo);
    const alreadyVoted = yourVotes.includes(targetNo);
    if (!alreadyVoted && yourVotes.length >= MAX_VOTES) {
      showToast(FULL_VOTES_MSG, "error");
      return;
    }
    const voterId = ensureVoterId();
    isVoting = true;
    patchVoteUI();

    try {
      const resp = await fetch("/api/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          work_no: workNo,
          voter_id: voterId
        })
      });
      const data = await resp.json();
      if (resp.status === 409 || (data && data.code === "full")) {
        if (Array.isArray(data.your_votes)) yourVotes = data.your_votes.map(Number);
        renderYourVotesCount();
        showToast((data && data.error) || FULL_VOTES_MSG, "error");
        return;
      }
      if (!resp.ok || !data.ok) {
        showToast((data && data.error) || "投票失败，请稍后重试", "error");
        return;
      }
      if (Array.isArray(data.works)) worksState = data.works;
      totalVotes = Number(data.totalVotes) || 0;
      if (data.voters !== undefined) totalVoters = Number(data.voters) || 0;
      if (Array.isArray(data.your_votes)) yourVotes = data.your_votes.map(Number);
      renderLeaderboard();
      renderYourVotesCount();
      patchVoteUI();
      if (alreadyVoted) {
        showToast(`已取消对「${workTitle}」的投票`, "success");
      } else {
        showToast(`已投给「${workTitle}」（${yourVotes.length}/${MAX_VOTES}）`, "success");
      }
      fetchState();
    } catch (_e) {
      showToast("网络异常，暂时无法投票", "error");
    } finally {
      isVoting = false;
      patchVoteUI();
    }
  }

  async function fetchState() {
    const voterId = getStoredVoterId();
    const qs = voterId ? `?voter_id=${encodeURIComponent(voterId)}` : "";
    try {
      const resp = await fetch(`/api/state${qs}`, { cache: "no-store" });
      if (!resp.ok) return;
      const data = await resp.json();
      if (!data.ok) return;
      if (Array.isArray(data.works)) worksState = data.works;
      totalVotes = Number(data.totalVotes) || 0;
      totalVoters = Number(data.voters) || 0;
      yourVotes = Array.isArray(data.your_votes)
        ? data.your_votes.map(Number).filter((n) => Number.isInteger(n))
        : [];
      hasLoadedWorks = true;
      renderLeaderboard();
      renderYourVotesCount();
      renderWorks(!hasBuiltWorks);
    } catch (_e) {
      if (!hasLoadedWorks) {
        worksGridEl.innerHTML = `<div class="empty-state">作品加载失败，请刷新页面重试。</div>`;
      }
    }
  }

  // ---------- 榜单抽屉 ----------
  function setSheetOpen(open) {
    rankingSheet.classList.toggle("is-open", open);
    sheetBackdrop.classList.toggle("is-open", open);
    rankingSheet.setAttribute("aria-hidden", open ? "false" : "true");
    sheetBackdrop.setAttribute("aria-hidden", open ? "false" : "true");
    openRankingBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      closeRankingBtn.focus({ preventScroll: true });
    }
  }

  function isSheetOpen() {
    return rankingSheet.classList.contains("is-open");
  }

  function applyHashRoute() {
    const hash = (window.location.hash || "").toLowerCase();
    if (hash === "#ranking") {
      setSheetOpen(true);
    } else if (hash === "#works") {
      setSheetOpen(false);
      const target = document.getElementById("works");
      if (target) target.scrollIntoView({ behavior: "instant", block: "start" });
    } else if (hash === "#top") {
      setSheetOpen(false);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  // 事件绑定
  openRankingBtn.addEventListener("click", () => {
    setSheetOpen(!isSheetOpen());
  });

  closeRankingBtn.addEventListener("click", () => {
    setSheetOpen(false);
    if (window.location.hash === "#ranking" && history.replaceState) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  });

  sheetBackdrop.addEventListener("click", () => {
    setSheetOpen(false);
    if (window.location.hash === "#ranking" && history.replaceState) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (isSheetOpen()) {
      setSheetOpen(false);
      openRankingBtn.focus({ preventScroll: true });
    }
  });

  window.addEventListener("hashchange", applyHashRoute);

  // 初始渲染：先拉取实时状态再构图，避免重复假数据
  renderLeaderboard();
  applyHashRoute();
  fetchState();

  setInterval(() => {
    if (!document.hidden) {
      fetchState();
    }
  }, POLL_MS);
})();
