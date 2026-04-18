# 智能办公助手 Agent 平台

基于 TypeScript + Next.js 的智能办公助手 Agent 平台，集成企业微信、飞书、钉钉等协同工具。

## 技术栈

- **前端框架**: Next.js 14+ (App Router) + TypeScript
- **后端框架**: Next.js API Routes + tRPC
- **数据库**: PostgreSQL + Prisma ORM
- **缓存**: Redis Cluster (ioredis)
- **消息队列**: Apache Kafka
- **样式方案**: Tailwind CSS

## 核心功能

- 多端协同统一接入（企业微信/飞书/钉钉）
- 基于 MCP 协议的标准化工具生态
- 多 Agent 编排与协作
- Sandbox 代码执行环境
- HITL (Human-in-the-Loop) 安全审批
- PII 数据脱敏
- 全链路审计日志

## 项目结构

```
mszb-agent-platform/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── api/               # API 路由
│   │   ├── page.tsx           # 主页面
│   │   └── layout.tsx         # 根布局
│   ├── server/                 # 服务端逻辑
│   │   ├── router/            # tRPC 路由
│   │   ├── agents/            # Agent 核心模块
│   │   ├── services/          # 业务服务
│   │   ├── security/          # 安全模块
│   │   └── sandbox/           # 沙盒执行环境
│   ├── lib/                    # 工具库
│   ├── types/                  # 类型定义
│   └── components/             # React 组件
├── prisma/
│   └── schema.prisma          # 数据库模型
└── package.json
```

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

```bash
cp .env.example .env.local
# 编辑 .env.local 填入配置
```

### 3. 初始化数据库

```bash
npm run db:generate
npm run db:push
```

### 4. 启动开发服务器

```bash
npm run dev
```

访问 http://localhost:3000 查看应用。

## 开发规范

详见 [开发规范](../docs/开发规范.md)

## 架构设计

详见 [架构设计](../docs/架构设计.md)
