# 天南玉简 · 凡人修仙传藏经阁

> 问道典籍，以文会友 —— 以《凡人修仙传》动画设定为主线、原著小说为对照的双语开源粉丝知识库站点

[![CI](https://github.com/Makimaster/tiannan-jade-slip/actions/workflows/ci.yml/badge.svg)](https://github.com/Makimaster/tiannan-jade-slip/actions/workflows/ci.yml)
[![Version](https://img.shields.io/badge/version-0.1.0-c03b3b)](CHANGELOG.md)
[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-5b8c5a)](LICENSE)
[![React 19](https://img.shields.io/badge/React-19-149eca)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6)](https://www.typescriptlang.org/)
[![Vite 8](https://img.shields.io/badge/Vite-8-646cff)](https://vite.dev/)

---

## 项目简介

**天南玉简（Tiannan Jade Slip）** 是一个以中国水墨画与宣纸卷轴为视觉语言构建的《凡人修仙传》双语（中文 / English）粉丝向知识库网站：

- **以动画设定为主，原著对照为辅**：人物档案、法宝录与修真时间线均对齐动画当前已播进度，同时提供清晰的防剧透切换与原著对照。
- **零外部 API 依赖、零运行费用**：纯静态前端 + Vercel Serverless Function，内置 BM25 混合检索引擎与预构建双源知识库，无需任何第三方 LLM 或数据库服务即可运行。
- **工程化与性能优先**：路由级懒加载拆包（入口 JS `21.3 kB`）、视频首帧 WebP 封面、响应式移动端抽屉菜单、`prefers-reduced-motion` 无障碍支持，以及完整的自动化校验与 GitHub Actions CI。

## 核心功能

| 模块 | 路由 | 功能说明 |
|------|------|----------|
| **首页** | `/` | 水墨 Hero 展示、荣誉殿堂、动画公开数据概览与故事简介 |
| **藏经阁** | `/library` | 双源 BM25 混合检索：动画优先加权、按来源筛选、安全关键词高亮、URL 分享同步、搜索历史、正文展开与中英双语检索 |
| **修真时间线** | `/timeline` | 交互式 SVG 卷轴时间线（支持「仅动画已播防剧透」与「含原著后续」切换）、关联人物/法宝弹窗直达与一图流视图 |
| **人物谱** | `/characters` | 实时关键词搜索、阵营与状态多维筛选、动画登场集数徽章及角色详情页（含动画设定看点与藏经阁联动检索） |
| **法宝录** | `/artifacts` | 分类筛选、实时搜索、品阶徽章与水墨详情弹窗（获取方式、经典战绩、动画看点及藏经阁联动） |

## 技术栈

- **前端**：React 19、TypeScript 6、Vite 8、React Router v7、Framer Motion、CSS Modules
- **后端检索**：Vercel Serverless Function（`api/search.ts`，BM25 + 语义同义词扩展 + 问答词软化 + 英中术语映射 + 动画优先排序）
- **知识库**：预构建 gzip 压缩双源 JSON（KB V7，区分 `anime` / `mortal` / `spirit` / `immortal` 来源与卷目元数据）
- **质量保障**：TypeScript 严格检查（含 `src/` 与 `api/`）、ESLint 10、自定义全量回归校验（`scripts/verify.mjs`）、GitHub Actions CI

## 目录结构

```text
tiannan-jade-slip/
├── .github/workflows/
│   └── ci.yml                 # GitHub Actions 自动化门禁（typecheck / lint / verify / build）
├── api/
│   └── search.ts              # Vercel Serverless Function：双源 BM25 混合检索 API
├── public/
│   ├── knowledge/
│   │   └── knowledge-base.json.gz  # 预构建双源知识库（KB V7）
│   ├── images/
│   │   ├── bg/                # 视频首帧 WebP 封面与时间线一图流
│   │   └── characters/        # 人物立绘（WebP / 水墨 SVG）
│   ├── videos/                # 背景循环视频
│   ├── bgm.mp3                # 背景音乐
│   └── favicon.svg            # 朱砂印章站点图标
├── scripts/
│   ├── build_kb.py            # 可选 CLI：从合法自备 EPUB 与结构化动画数据重建知识库
│   └── verify.mjs             # 自动化校验（静态数据引用、i18n 对称性、高亮、KB 纯净度、API 回归）
├── src/
│   ├── components/            # 布局、首页、时间线与通用组件
│   ├── data/                  # 静态百科数据（人物、法宝、时间线、荣誉、统计）
│   ├── hooks/                 # 自定义 Hooks（useVideoBackground / useReducedMotion）
│   ├── i18n/                  # 中英双语词典与持久化 Context
│   ├── pages/                 # 按需懒加载的页面组件（含 404 兜底页）
│   ├── styles/                # CSS Variables、Reset 与排版样式
│   ├── types/                 # TypeScript 类型定义
│   └── utils/                 # 常量与安全关键词高亮工具
├── CHANGELOG.md               # 版本更新日志与发版节奏规范
├── LICENSE                    # 许可证声明
├── package.json
├── vercel.json                # Vercel 路由重写与 Serverless 内存配置
└── vite.config.ts             # Vite 构建与 Vendor 分包配置
```

## 快速开始

### 环境要求

- Node.js `>= 22.0.0`（支持 `--experimental-strip-types` 运行 `scripts/verify.mjs`）
- npm `>= 10`

### 本地运行与校验

```bash
# 1. 克隆仓库
git clone https://github.com/Makimaster/tiannan-jade-slip.git
cd tiannan-jade-slip

# 2. 安装依赖
npm ci

# 3. 启动本地开发服务器
npm run dev
```

常用工程检查命令：

```bash
# TypeScript 严格类型检查（覆盖 src/、vite.config.ts 与 api/）
npm run typecheck

# ESLint 代码规范检查
npm run lint

# 全量校验（数据交叉引用、i18n 对称性、高亮算法、KB 纯净度、API 回归、孤立资源与防泄露检查）
npm run verify

# 生产环境构建与本地预览
npm run build
npm run preview
```

> **提示**：`vite dev` 仅启动前端静态服务；如需在本地联调 `/api/search` Serverless Function，可使用 `npx vercel dev` 启动本地函数路由。

## 检索 API 文档

### `GET /api/search`

检索藏经阁双源知识库。

**查询参数**

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `q` | `string` | 是 | - | 搜索关键词，支持中文自然语言问句及常见修仙英文术语 |
| `source` | `string` | 否 | `all` | 来源过滤：`all`（动画优先）/ `anime` / `novel` / `mortal` / `spirit` / `immortal` |
| `top` | `number` | 否 | `5` | 返回结果条数（范围 `1`–`20`） |

**响应示例**

```json
{
  "query": "慕兰之战",
  "source": "all",
  "total_matches": 128,
  "results": [
    {
      "id": 8,
      "chapter": "动画 第177-207集 · 慕兰之战（最新更新进度）",
      "arc": "慕兰之战",
      "src": "anime",
      "text": "[动画 第177-207集 · 慕兰之战（最新更新进度）] ...",
      "score": 38.51
    }
  ],
  "time_ms": 18
}
```

## 自定义重建知识库（可选）

仓库已内置预构建好的 `public/knowledge/knowledge-base.json.gz`，正常开发与部署**无需重新构建**。如需使用自备的合规 EPUB 或补充结构化动画文本重新生成知识库，可使用 Python 3.10+ 运行：

```bash
python scripts/build_kb.py --epub <your-book.epub>
```

可选扩展参数（均支持标准 JSON / JSONL 输入）：

- `--anime-catalog <episodes.json>`：剧集目录（`{"episodes": [{"ep": 1, "arc": "...", "title": "..."}]}`）
- `--anime-notes <notes.jsonl>`：动画设定/剧情摘要（每行 `{"chapter": "...", "arc": "...", "text": "..."}`）
- `--subtitles <subtitles.jsonl|dir>`：清洗后的动画台词 JSONL 文件或目录
- `--output <path>`：输出路径（默认写入 `public/knowledge/knowledge-base.json.gz`）

## 部署到 Vercel

项目已配置好 [vercel.json](vercel.json)（SPA 路由重写 + Serverless Function `512 MB` 内存 / `10s` 超时），可直接部署至 Vercel Hobby 免费计划：

1. Fork 或推送本仓库至 GitHub；
2. 在 [Vercel](https://vercel.com) 中导入仓库；
3. 使用默认 Vite 构建配置即可完成部署（当前构建产物约 `82 MB`，处于 Vercel Hobby `100 MB` 限额内）。

## 参与贡献与版本规范

欢迎道友提交 Issue 或 Pull Request 完善人物、法宝、时间线考据或优化体验：

- **提交规范**：遵循中文 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)（如 `feat:`、`fix:`、`perf:`、`refactor:`、`docs:`、`chore:`）。
- **PR 检查**：提交前请确保 `npm run typecheck && npm run lint && npm run verify && npm run build` 全部通过。
- **发版节奏**：采用「日 Patch / 周 Minor / 月 Major」固定发版窗口与实质内容门槛，日常开发提交不跳版本号，详见 [CHANGELOG.md](CHANGELOG.md)。

## 致谢

- 感谢动画背景视频素材授权博主 **@落雨无声**、**@天南第一深情**。
- 感谢所有《凡人修仙传》原著读者与动画观众的支持。

## 许可证与版权声明

本项目代码与设计采用 [CC BY-NC-SA 4.0](LICENSE) 许可证发布：

- **BY（署名）**：使用或转载时须注明原作者与出处；
- **NC（非商业性使用）**：严禁将本项目代码、数据或设计用于任何商业盈利、付费服务或企业用途；
- **SA（相同方式共享）**：基于本项目的衍生作品须以相同许可证发布。

> *免责声明：《凡人修仙传》原著版权归忘语所有，动画版权归相关出品方所有。本项目为非官方粉丝公益学习站点，与原作者及出品方无任何关联。*
