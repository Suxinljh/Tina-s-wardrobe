# Tina's 衣橱

Tina 的个人衣橱展示网站：访客端为单页瀑布流衣橱（点击卡片在右侧挤压展开轮播与详情），管理台用于上传图集、拖拽组装衣服、管理状态与详情。

- 线上地址：<https://app.ljhsu.xin/wardrobe/>
- 管理台：<https://app.ljhsu.xin/wardrobe/admin>
- 备用地址：<https://tinas-wardrobe.suxinljh.workers.dev/wardrobe/>
- 需求文档：[PRD.md](./PRD.md)

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | Vite 8 + React 19 + React Router + Tailwind CSS 4 + lucide-react |
| API / 静态托管 | Cloudflare Workers + Hono（`src/worker/`） |
| 数据库 | Cloudflare D1（`tinas-wardrobe-db`） |
| 对象存储 | Cloudflare R2 bucket `app`，前缀 `wardrobe/media/` |
| 人机验证 | Cloudflare Turnstile（仅前台） |
| 图片处理 | 浏览器端：`exifr` 读拍摄时间 + Canvas 转 WebP（主图宽 ≤1200、缩略图宽 400） |

## 目录结构

```
src/
  shared/types.ts            前后端共用类型
  worker/                    Worker 入口与 Hono API
    index.ts                 路由分发：/wardrobe/api/*、/wardrobe/media/*、静态资源、SPA 回退
    api.ts                   REST API（公开 / 管理 / 认证）
    auth.ts                  PBKDF2 密码校验、HMAC 签名 Cookie、Turnstile 校验
    env.ts                   环境变量类型
  client/
    pages/                   HomePage（前台）、AdminPage、AdminLoginPage
    components/public/       Carousel、GarmentDetail、TurnstileGate
    components/admin/        GalleryTab、GarmentsTab、GarmentEditModal、SettingsModal
    components/ui/           ConfirmDialog、Toast
    lib/                     api、image（EXIF + WebP 压缩）、format
    hooks/                   useMediaQuery
migrations/0001_init.sql     D1 表结构
scripts/hash-password.mjs    生成 ADMIN_PASSWORD_HASH
wrangler.jsonc               Worker / D1 / R2 / 路由 / 静态资源绑定
vite.config.ts               base=/wardrobe/，构建到 dist/wardrobe
```

## 本地开发

依赖：Node 22+、pnpm、已 `wrangler login` 的 Cloudflare 账号。

```bash
pnpm install
cp .dev.vars.example .dev.vars     # 按注释填入本地密钥
pnpm db:migrate:local              # 初始化本地 D1
```

需要同时启动两个进程（两个终端）：

```bash
# 终端 1：Worker + 本地 D1/R2，端口 8787
pnpm wrangler dev --port 8787

# 终端 2：Vite 开发服务器，端口 5173（/wardrobe/api 与 /wardrobe/media 代理到 8787）
pnpm dev
```

打开 <http://localhost:5173/wardrobe/>，管理台在 <http://localhost:5173/wardrobe/admin>。

本地 `.dev.vars` 不配置 `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` 时会自动跳过前台人机验证；如需本地联调 Turnstile，可使用 Cloudflare 官方测试密钥（site key `1x00000000000000000000AA`，secret `1x0000000000000000000000000000000AA`）。

## 环境变量与 Secret

| 名称 | 位置 | 说明 |
| --- | --- | --- |
| `ADMIN_USERNAME` | Secret / `.dev.vars` | 管理员用户名 |
| `ADMIN_PASSWORD_HASH` | Secret / `.dev.vars` | `node scripts/hash-password.mjs "密码"` 生成 |
| `SESSION_SECRET` | Secret / `.dev.vars` | Cookie HMAC 签名随机串（`openssl rand -base64 32`） |
| `TURNSTILE_SITE_KEY` | `wrangler.jsonc` vars | Turnstile site key（公开） |
| `TURNSTILE_SECRET_KEY` | Secret | Turnstile secret key |
| `MEDIA_PREFIX` | `wrangler.jsonc` vars | R2 对象前缀，默认 `wardrobe/media/` |

### 修改管理员密码

```bash
node scripts/hash-password.mjs "新密码"
printf '%s' '<上一步输出的哈希>' | pnpm wrangler secret put ADMIN_PASSWORD_HASH
pnpm wrangler deploy
```

### Turnstile 说明

- 生产使用 managed 模式组件「Tina's 衣橱」，允许域名 `app.ljhsu.xin`、`tinas-wardrobe.suxinljh.workers.dev`。
- **临时关闭前台人机验证**：删除 Worker secret 即可（代码检测到没有 `TURNSTILE_SECRET_KEY` 时自动跳过）：

  ```bash
  pnpm wrangler secret delete TURNSTILE_SECRET_KEY
  ```

  恢复时重新 `wrangler secret put TURNSTILE_SECRET_KEY`（secret 可在 Cloudflare 控制台 Turnstile 组件详情页轮换/查看）。

### 重新开始本地数据

```bash
rm -rf .wrangler/state && pnpm db:migrate:local
```

## 数据库迁移

```bash
pnpm db:migrate:local    # 本地
pnpm db:migrate:remote   # 远程 D1（首次部署或表结构变更后执行）
```

## 构建与部署

```bash
pnpm build               # tsc --noEmit && vite build → dist/wardrobe
pnpm deploy              # pnpm build && wrangler deploy
```

- 构建前如发现 `dist/` 有旧产物，可先 `rm -rf dist` 再构建，保证只上传当前版本静态资源。
- Worker `tinas-wardrobe` 绑定 route `app.ljhsu.xin/wardrobe/*`（zone `ljhsu.xin`）。该 route 优先于 R2 bucket `app` 的自定义域名 `app.ljhsu.xin`，因此 `/wardrobe/` 下由 Worker 提供页面与 API；如需图片直连 R2，可访问 `https://app.ljhsu.xin/wardrobe/media/<id>.webp`（当前统一走 Worker，带 `immutable` 缓存头）。

## API 概览

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/wardrobe/api/public/session` | 公开 | 返回 `verified` 与 `turnstileSiteKey` |
| POST | `/wardrobe/api/public/verify` | 公开 | 校验 Turnstile token，签发 24h 访客 Cookie |
| GET | `/wardrobe/api/public/site` | 访客 | 衣橱全部衣服（含非上架，前台置灰）、设置 |
| POST | `/wardrobe/api/admin/login` | 公开 | 管理员登录（账号密码） |
| POST | `/wardrobe/api/admin/logout` | 管理员 | 退出登录 |
| GET | `/wardrobe/api/admin/state` | 管理员 | 全部衣服、图集资产、设置 |
| POST | `/wardrobe/api/admin/assets` | 管理员 | 上传处理后图片（multipart：`file`、`thumb`、宽高、`shotAt`） |
| DELETE | `/wardrobe/api/admin/assets/:id` | 管理员 | 删除图集资产（同时清理 R2） |
| POST | `/wardrobe/api/admin/garments` | 管理员 | 新建衣服（默认名 `衣服0001` 递增） |
| PATCH | `/wardrobe/api/admin/garments/:id` | 管理员 | 更新衣服字段 / 状态 / 图片顺序 / 排序 |
| DELETE | `/wardrobe/api/admin/garments/:id` | 管理员 | 删除衣服（取消图片引用，不删除图集资产） |
| PUT | `/wardrobe/api/admin/settings` | 管理员 | 保存虚拟人信息与预设选项 |

## 管理台操作速览

- **图集 Tab**：上传照片（自动读拍摄时间、压缩 WebP）；空白处拖拽或按住 Shift 拖拽任意位置框选；Cmd/Ctrl 点击多选；直接拖到下方编辑区加入当前衣服；从编辑区拖回图集可移除。
- **编辑衣服**：同一时间只编辑一件；编辑区拖拽可排序，首张为封面；保存后编辑区收起，衣服进入右侧列表变为「已添加」。
- **衣服 Tab**：点击状态按钮立即保存；「编辑」打开详情弹窗（名字、描述、多选分类/季节、尺码、价格、备注）；支持删除衣服、删除照片。
- **设置**：Tina 虚拟人固定头像与身高体重（全站共用），以及分类/季节/尺码预设选项。