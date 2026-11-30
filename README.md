> 📡 **free trading signals — daily picks** · [open →](https://194-242-56-10.sslip.io/m/gh)

<h1 align="center">Quant-Fletch</h1>

<p align="center">
  <strong>A-share ETF quantitative rotation system</strong> · Zero-barrier deployment · Ready out of the box
</p>

<p align="center">
  <a href="https://github.com/AbelTami/quant-fletch/actions/workflows/unit-test.yml"><img src="https://github.com/AbelTami/quant-fletch/actions/workflows/unit-test.yml/badge.svg" alt="Test" /></a>
  <a href="https://github.com/AbelTami/quant-fletch/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License" /></a>
  <a href="https://www.python.org/downloads/"><img src="https://img.shields.io/badge/python-3.14-blue.svg" alt="Python 3.14" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-%E2%89%A522-brightgreen.svg" alt="Node" /></a>
  <a href="https://github.com/AbelTami/quant-fletch"><img src="https://img.shields.io/github/stars/AbelTami/quant-fletch?style=social" alt="Stars" /></a>
</p>

---

## Table of Contents

- [What Is This](#what-is-this)
- [Features](#features)
- [Quick Start](#quick-start)
- [Built-in Strategies](#built-in-strategies)
- [Allocation Methods](#allocation-methods)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Architecture](#architecture)
- [Design Principles](#design-principles)
- [Known Limitations](#known-limitations)
- [Development](#development)
- [License](#license)

## What Is This

Quant-Fletch is an A-share ETF rotation system aimed at domestic quantitative investors. The core idea: **run the most robust rotation strategies with the lowest capital barrier.**

- **Universe** — 30 A-share ETFs: 10 broad-based + 12 sector + 5 bond + 3 commodity
- **Rebalancing frequency** — daily (runs after the close each day, not real-time)
- **Data source** — AkShare (free, no API key required), with Sina + East Money as mutually redundant sources
- **Strategy architecture** — pluggable design with 5 built-in strategies + 6 allocation algorithms, plus support for custom extensions
- **Backtest engine** — an in-house PIT-safe backtester with VectorBT cross-validation in a dual-mode setup
- **Deployment** — a single `docker compose up` command

## Features

- [x] **5 built-in strategies** — momentum rotation, multi-factor scoring, trend MA filter, risk parity, stop-loss momentum
- [x] **6 allocation algorithms** — equal weight, max diversification, minimum variance, inverse volatility, risk parity, Black-Litterman
- [x] **Black-Litterman model** — a full Bayesian framework: strategy scores mapped to views + market-cap equilibrium prior + gradient-projection MV optimization
- [x] **PIT-safe backtesting** — on rebalance days only data from before that day is visible, so no future information leaks in
- [x] **Dual data sources** — Sina + East Money, so a failure in one source doesn't stall the pipeline
- [x] **Dual database engines** — DuckDB columnar storage for analytical queries, PostgreSQL + TimescaleDB for transactional persistence
- [x] **WebSocket live backtesting** — step-by-step progress pushes, with recovery after a mid-run refresh
- [x] **Optuna hyperparameter optimization** — automatically searches for the best parameter combinations
- [x] **One-command Docker deployment** — frontend + backend + PostgreSQL, all containerized

## Quick Start

```bash
# 1. 克隆仓库
git clone https://github.com/AbelTami/quant-fletch.git
cd quant-fletch

# 2. 拉取行情数据（首次约需 10 分钟）
cp .env.example .env
cd api && uv sync && uv run python -m src.data.seed
cd ..

# 3. 启动全部服务
docker compose -f docker/docker-compose.yml up

# 4. 打开浏览器
# 前端仪表盘:  http://localhost:3000
# API 交互文档: http://localhost:8000/docs
```

## Built-in Strategies

| Strategy | File | Core logic | Available allocation methods |
|------|------|---------|-------------|
| Momentum rotation | `momentum_rotate.py` | Rank by N-day return, hold Top K | Equal / BL |
| Multi-factor scoring | `multi_factor.py` | Weighted blend of 4 factors: momentum + volatility + volume + Sharpe | Equal / MaxDiv / MinVar / InvVol |
| Trend + MA filter | `trend_ma.py` | MA-based trend filter + momentum scoring | Equal / BL |
| Risk parity | `risk_parity.py` | Inverse-volatility weighting, equal risk contribution | Built-in risk parity |
| Stop-loss momentum | `stop_loss_momentum.py` | Momentum rotation + trailing stop | Equal |

Every strategy inherits from the `BaseStrategy` ABC and implements the 9-step lifecycle `register()` → `warmup()` → `prepare_features()` → `score()` → `allocate()` → `to_signals()` → `execute()`. To add a custom strategy, simply subclass the base class and drop it into the `strategies/` directory — `importlib` picks it up automatically.

## Allocation Methods

`allocation.py` provides 6 weight allocation algorithms; strategies switch between them with the `alloc_method` parameter:

| Method | Algorithm | When to use |
|------|------|---------|
| `equal` | Equal weighting | Default, simple and robust |
| `max_div` | Maximum diversification | Maximize the Diversification Ratio |
| `min_var` | Minimum variance | Global minimum-variance portfolio (unconstrained) |
| `inv_vol` | Inverse-volatility weighting | Overweight low-vol, underweight high-vol |
| `bl` | **Black-Litterman** | Blend subjective views with market equilibrium |
| _(built-in)_ | Risk parity | Equal risk contribution (exclusive to `risk_parity.py`) |

### Black-Litterman Algorithm

BL allocation (`alloc_method='bl'`) converts strategy momentum scores into expected-return views and fuses them with a market-equilibrium prior through Bayesian updating:

```
π = λ·Σ·w_mkt          # 均衡收益（市值权重从 etf_info.fund_size 读取）
P, Q                    # 观点矩阵：高/低动量 → 正/负预期收益
Ω = diag(P·(τΣ)·P')   # 观点不确定性（Idzorek 置信度加权）
```
μ_BL = [(τΣ)⁻¹ + P'Ω⁻¹P]⁻¹ · [(τΣ)⁻¹π + P'Ω⁻¹Q]   # 贝叶斯后验
Σ_BL = Σ + posterior    # 后验协方差
max w'μ_BL - (λ/2)w'Σ_BL w   s.t. w ≥ 0, Σw = 1    # 梯度投影 MV 优化
```

关键实现：
- 梯度投影法解长仓 MV 优化 — 乘性更新保证非负，不引入 scipy 依赖
- Duchi et al. 2008 单纯形投影 — O(N log N)，处理约束边界
- 协方差奇异 → 等权 fallback；fund_size 缺失 → 等权市场先验
- τ 默认 1/60，λ 默认 2.5（保守参数），view_confidence_scale 默认 1.0
- 22 个单元测试覆盖数值精度、边界、视图冲突、降级路径

## 技术栈

| 层 | 选型 | 说明 |
|-----|------|------|
| 前端框架 | Nuxt 4 (Vue 3) | SSR + 静态生成 |
| CSS 引擎 | UnoCSS (presetWind4) | 原子化 CSS，按需生成 |
| 设计系统 | `@antfu/design` | 语义 Token，Light/Dark 双主题 |
| 图表 | Lightweight Charts + ECharts | K 线 + 复杂图表组合 |
| 动效 | GSAP | 高性能 DOM 动画 |
| 后端框架 | FastAPI (Python 3.14) | 异步原生，自动 OpenAPI 文档 |
| 分析数据库 | DuckDB | 列存 OLAP，秒级聚合 |
| 持久化 | PostgreSQL + TimescaleDB | 时序最优，托管元数据 |
| DataFrame | polars + pandas | polars 主力计算，pandas 对接 VectorBT |
| 回测引擎 | 自研 + VectorBT 适配 | 双模互验，PIT 安全 |
| 超参优化 | Optuna | 贝叶斯搜索，自动剪枝 |
| 数据源 | AkShare → Sina + 东方财富 | 免费零门槛 |
| 包管理 | uv (Python) + pnpm (Node) | 快速，lockfile 稳定 |
| ESLint | `@antfu/eslint-config` | 零配置，antfu 风格 |
| CI/CD | `sxzz/workflows` | autofix + unit-test |

## 项目结构

```
quant-fletch/
├── api/                        # Python FastAPI 后端
│   ├── src/
│   │   ├── backtest/           # 回测引擎（自研 + VectorBT 适配）
│   │   ├── data/               # 数据管线（日历 / 源适配 / 校验 / 清洗 / 因子）
│   │   ├── db/                 # DuckDB + PostgreSQL 连接管理
│   │   ├── optimizer/          # 超参优化（Optuna）
│   │   ├── server/             # FastAPI 路由（ETF / 策略 / 回测 / 系统）
│   │   └── strategies/         # 策略插件（自动发现）
│   ├── tests/                  # pytest + pytest-cov（80%+ 覆盖率）
│   └── pyproject.toml
├── web/                        # Nuxt 4 前端
│   ├── app/
│   │   ├── components/         # Vue 组件（基于 @antfu/design）
│   │   ├── composables/        # useETFData / useStrategy / useBacktest / useMotion
│   │   ├── pages/              # 仪表盘 / 策略 / 信号 / 数据浏览 / 系统设置
│   │   └── types/              # TypeScript 接口定义
│   ├── tests/                  # Vitest + Playwright E2E
│   ├── nuxt.config.ts          # imports.autoImport: false
│   └── uno.config.ts           # 语义 Token 系统
├── docker/                     # Dockerfile + docker-compose
└── .github/workflows/          # CI（autofix + unit-test）
```

## 架构

### 数据管线

```
交易日历 → 源适配器 → 原始湖 → 校验器 → 清洗器 → 因子服务 → 策略
    ↑                      ↑                    ↑
   Parquet               DuckDB              FeatureService
  (Sina 校准)          (按 code/日期分区)     (PIT 安全)
```

### 策略生命周期

```
register() → warmup() → prepare_features() → score() → allocate() → to_signals() → execute()
                                                          ↑
                                                   7 个 frozen dataclass
                                                   (不可变配置)
```

### 回测引擎

```
                  ┌── SelfLoopBacktester（自研，PIT 安全）
BacktestConfig ───┤
                  └── VectorBTAdapter（第三方，交叉验证）
```

## 设计原则

- **Point-in-Time 正确性** — 调仓日只看到当日之前的数据，杜绝未来信息泄露
- **Frozen Dataclass** — 所有配置对象不可变，杜绝运行时意外修改
- **显式导入** — Nuxt/Nitro 关闭自动导入，所有依赖从 `#imports` 显式引入
- **Ponytail**（后端）— 不到需要时不加功能，最短 diff，注释标记决策边界
- **双数据库** — DuckDB 做分析查询（列存），PostgreSQL 做事务持久化（行存）
- **双数据源** — Sina + 东方财富互备，单源故障不阻塞流程

## 已知限制

- 日线尚未启用前复权（种子流程使用 Sina 不复权数据）
- 行业 ETF 与宽基 ETF 共用同一套动量因子，申万行业指数数据源已接入但尚未集成到策略打分
- 分钟线数据已拉取但回测引擎仅支持日频

详见 [迭代方案](https://github.com/AbelTami/quant-fletch/blob/main/docs/迭代/README.md)。

## 开发

```bash
# 后端
cd api
uv sync --all-extras
uv run pytest                      # 运行全部测试
uv run pytest -m unit              # 仅单元测试

# 前端
cd web
pnpm i
pnpm dev                           # 开发服务器 :3000
pnpm test                          # Vitest 单元测试
pnpm build                         # 生产构建
```

## 许可证

MIT © [Quant Fletch](https://github.com/quantfletch)


---

**📡 free trading signals — daily picks** → https://194-242-56-10.sslip.io/m/gh
