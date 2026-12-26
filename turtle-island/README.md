# 双头龟的中文小岛

## 源码

| 路径 | 内容 |
| --- | --- |
| `public/index.html` | 云端积分版的游戏页面 |
| `public/styles.css` | 页面样式 |
| `public/game.js` | 玩家选择、配餐、拼句子和积分显示 |
| `public/images/` | 游戏插画 |
| `src/worker.mjs` | 家庭登录、静态文件访问和积分 API |
| `migrations/0001_scores.sql` | Cloudflare D1 积分表 |
| `wrangler.toml` | Cloudflare Worker、静态资源和 D1 配置 |

## 从 GitHub 部署到 Cloudflare

1. 在 Cloudflare 创建名为 `turtle-island-scores` 的 D1 数据库。在数据库的 Console 中执行 `migrations/0001_scores.sql`。如果你已经部署过这个游戏，继续使用已有的数据库和数据库 ID。
2. 在 `wrangler.toml` 中填写这个数据库的 `database_id`。确认 `binding` 为 `DB`。
3. 把整个项目提交到 GitHub 私有仓库。在 Cloudflare 的 **Workers & Pages** 中导入 GitHub 仓库。项目根目录使用仓库根目录，Worker 名称为 `turtle-chinese-island`，构建命令留空，部署命令填 `npx wrangler deploy`。
4. 在 Worker 设置的 **Variables and Secrets** 中，将 `FAMILY_PASSWORD` 添加为 Secret。打开 Cloudflare 给的游戏网址，使用用户名 `family` 和该密码进入。家庭密码存放在 Cloudflare。
5. 选 JJ 答对一单，再从另一设备访问同一网址，检查两人的积分。相同玩家、关卡、模式和订单的重复提交只计一次。

## 修改页面和游戏

- 背景图放在 `public/images/`。在样式或 HTML 里用 `/images/文件名.webp` 引用。
- 新页面也放在 `public/`，从游戏地图添加链接。Cloudflare 会随应用一起部署这些页面和图片，无需手动生成打包文件。
- 添加会计分的关卡时，同时更新浏览器的题目和 `src/worker.mjs` 的服务端答案校验。为新关卡使用稳定的新 ID，保留已有的记分记录。

已连接 GitHub 后，后续更新可推送到 Cloudflare 监听的分支。使用同一个 D1 数据库可以保留已有云端积分。早期下载版的浏览器积分需要单独迁移。
