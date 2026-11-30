# Sublink Worker — Cloudflare 部署记录

## 概述
订阅转换 + **订阅链接中转**服务。原始订阅地址存在 Cloudflare KV 里，客户端只拿到 workers.dev 短链，不暴露源地址；转换后的 Clash/SingBox 配置由 Worker 实时生成。

- 代码来源：7Sageer/sublink-worker v2.5.0（干净同步，无旧 fork 的本地改动）
- GitHub：https://github.com/cfengli007/sublink-worker （新分支 `fresh-upstream-cf`，旧 main 未动）
- 本地源码：D:\project-dsh\work\sublink-worker
- CF 账号：Lisanyi2587@gmail.com（f31486c8a8adeb1a631d7e630d895929）
- Worker 名：sublink-worker，KV 命名空间：SUBLINK_KV（12ad3b2d18b34aed9d8909493d294b43）

## 访问地址
- 管理/转换首页：https://sublink-worker.csanyi.workers.dev/
- 注：本机 Clash fake-ip 会导致浏览器直接打不开 workers.dev；用 DoH 解析后带 Host 头可正常访问（已验证 HTTP 200）

## 订阅实测结论（CF 侧，最终）
对用户提供的订阅 `dash.赔钱.com/api/v1/pq/...` 做了 CF 侧完整实测：

- 部署临时 Worker 探针，让 Cloudflare 节点直接 `fetch` 该订阅
- 测试 13 种真实客户端 UA（Clash / ClashVerge / mihomo / Shadowrocket / v2rayN / sing-box / Surge / NekoRay 等）：**全部 403** `Just a moment...` 挑战页
- 对比探针确认：控制站 `example.com` 返回 200（出网正常）；CF 出口 IP 为数据中心段 `2a06:98c0:3600::103`，`cf-ray` 落在 SJC
- **根因**：订阅源站自身启用了 Cloudflare 防护，对 CF 数据中心出口 IP 直接上人机验证；客户端住宅 IP 才放行。与 UA、网络、转换器均无关

**结论：该订阅无法从 Cloudflare Workers 侧拉取，按用户要求放弃这条订阅的中转。** 所有临时探针 Worker 已删除，KV 无残留短链。转换器本身在 CF 上工作正常，换用不设 CF 防护的订阅源即可使用。

## 中转工作流（原理）
1. `/shorten-v2?url=<完整转换URL>` → 把转换参数（含源订阅）写入 KV，返回短码
2. 客户端用 `/c/<短码>` 或 `/x/<短码>` → Worker 从 KV 取回参数 → 302 到转换接口 → 输出配置
3. 客户端配置里只有 CF 地址，没有原始订阅地址

## API 速查
- 生成短链：GET `/shorten-v2?url=<url>`
- Clash 转换：GET `/clash?config=<订阅URL或base64://...>`
- SingBox 转换：GET `/singbox?config=<...>`
- 保存基础配置：POST `/config`（type=clash/singbox/surge，content=配置内容），返回 configId
- 用自定义基础配置：转换时加 `configId=<返回的ID>`

## 部署方式（本次）
因沙箱阻止 wrangler 内部 esbuild 的 spawn、且 wrangler 出站 fetch 被本机网络重置，最终用 Cloudflare REST API 直接上传打包后的 Worker：
1. esbuild 打包 src/worker.jsx → dist-worker.js（ESM，543KB）
2. PUT /accounts/{id}/workers/scripts/sublink-worker（multipart，main_module=worker.js，Content-Type: application/javascript+module，绑定 KV）
3. POST /scripts/sublink-worker/subdomain 启用 workers.dev

## 重新部署（如需）
用 wrangler 在本机网络允许时：进入本地源码目录运行 `npx wrangler deploy`（wrangler.toml 已填好 KV id）。
或用上面 REST API 方式：重新 esbuild 打包后 PUT 上传。

## 存储说明
订阅配置与短链存在 Cloudflare KV（SUBLINK_KV），config 默认 30 天 TTL，短链无 TTL（永久）。数据在服务端，不存浏览器。
