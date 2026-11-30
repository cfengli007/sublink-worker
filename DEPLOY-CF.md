# Sublink Worker — 订阅中转部署记录（Vercel 主 / Cloudflare 备）

## 最终方案（当前生效）
订阅转换 + **订阅链接中转**：源订阅 URL 存在 Vercel KV，客户端只拿到 Vercel 短链；**订阅在云端拉取并转换好再传递**，客户端配置文件里不出现源订阅地址。

- 代码：7Sageer/sublink-worker **v2.5.0**（上游干净同步）
- GitHub：`cfengli007/sublink-worker`，生产分支 **self**（已从 v2.4.2 升级到 v2.5.0）
- Vercel 项目：`sublink`（prj_gghCjpdeFNw0lWOwoav8kAYhlHq0），生产域名 **https://dy9.dpdns.org**
- Vercel KV：Upstash Redis（环境变量 REDIS_URL / KV_URL / KV_REST_API_* 已绑定）
- 本地源码：D:\project-dsh\work\sublink-worker

## 客户端订阅地址（正式短链，已写入 Vercel KV）
源订阅：`https://dash.xn--cp3a08l.com/api/v1/pq/4edc59e4a79727fb1f5bf4d38aa59a93`（dash.赔钱.com，62 节点）

| 客户端 | 订阅地址栏填这个 | 验证结果 |
|---|---|---|
| Clash / Meta | `https://dy9.dpdns.org/c/subclash` | 200，60 节点，无源 URL 泄漏 |
| SingBox | `https://dy9.dpdns.org/b/subbox` | 200，66 outbounds，无泄漏 |
| Xray | `https://dy9.dpdns.org/x/subxray` | 已写入 KV |

短链为**永久**（无 TTL）。客户端访问流程：`/c/subclash` → 302 到 Vercel 内部转换接口 → **Vercel 云端拉订阅+转换** → 返回配置。客户端全程不接触源订阅。

## 中转工作流（原理）
1. `POST /shorten-v2` body `{url, shortCode}` → 把完整转换 URL（含源订阅）写进 KV，返回短码
2. 客户端访问 `/c/<短码>`（或 b/x/s）→ 从 KV 取回转换参数 → 302 到转换接口
3. 云端 `fetch` 源订阅 → 解析 → 生成 Clash/SingBox/Xray 配置 → 返回客户端
4. 客户端配置里只有 Vercel 地址，源订阅地址只存在服务端 KV

## 云端存储能力（已验证可用）
- `POST /shorten-v2`：存短链（返回短码，如 subclash）
- `POST /config` body `{type,content}`：存基础配置模板（返回 configId，如 clash_PR7xy34i，30 天 TTL）
- 转换时用 `configId=<id>` 载入自定义基础配置

## 为什么 Cloudflare 不能订阅、Vercel 能（实验修正版）

之前"数据中心 IP 一刀切被拦"的说法**不准确**——本机代理出口和 GitHub 出口也都是数据中心 IPv4，却有成功有失败。用受控实验重新查证：

### 实验 1：从无代理环境验证（排除本机 OpenClash 干扰）
在 GitHub Actions runner（出口 `20.125.184.103`，完全独立于本机 OpenClash）调用 Vercel `/clash` → **200，60 节点** ✅；Vercel 服务端出口 `44.192.65.198`。证明拉订阅发生在 Vercel 服务端，客户端是否开代理无关。
（注：早先误把本机 VM Ubuntu 当"无代理环境"，其出口实为 `134.195.101.194`，同走 OpenClash，已作废。）

### 实验 2：让服务端自己报告出口 IP 并抓订阅（用 /xray 探针）
| 环境 | 服务端出口 IP | fetch 订阅拿到的内容 |
|---|---|---|
| Vercel | `44.192.65.198`（AWS IPv4，4 次采样固定） | ✅ 真订阅，48 条 vless，无 challenge（3/3 稳定） |
| Cloudflare | `2a06:98c0:3600::103`（CF 数据中心 **IPv6**，3 次固定） | ❌ `Just a moment...` challenge 页 |
| GitHub Actions | `3.42.157.166`（数据中心 IPv4） | ❌ 403 `cf-mitigated: challenge` |
| 本机代理出口 | `134.195.101.195` | ✅ 200，真订阅 |

### 修正后的结论
- 订阅站 `dash.赔钱.com` 套了 Cloudflare 防护，**按具体出口 IP / ASN / IP 版本做信誉风控**，并非"所有数据中心一律拦截"——否则无法解释同为数据中心的 Vercel 与本机代理为何成功。
- 最显著的可复现差异：**CF Workers 出口是 `2a06:98c0::/32` 这段固定 IPv6**，该段被订阅站判为机器人并发 challenge；Vercel 走 AWS IPv4 `44.192.65.198`，不在拦截名单。
- GitHub 的 IPv4 被挑战，说明除 IP 版本外还有 ASN 信誉因素，但那不在本次可控范围。
- 与 UA 无关（13 种真实客户端 UA 全被 CF 出口 challenge）；与客户端是否开代理无关（Ubuntu 无代理访问 Vercel 照样拿到 60 节点）。
- **不是 sublink-worker 代码问题**：它抓订阅就是普通 `fetch(url,{headers})`；同一份代码在 Vercel 上成功、在 CF 上失败，差异只在出口。

**结论：绕过方式是选出口 IP 被放行的平台（Vercel），而不是改代码或改 UA。** 当前以 Vercel 为主即基于这个结论。
## Cloudflare 部署（备用，保留但不可用此订阅）
- Worker：`sublink-worker.csanyi.workers.dev`，KV：SUBLINK_KV（12ad3b2d18b34aed9d8909493d294b43）
- 转换逻辑正常（纯 base64 订阅喂进去能转 60 节点），但**直连这条 dash.赔钱.com 订阅会被 403**
- 本机 Clash fake-ip 会导致浏览器直接打不开 workers.dev；用 DoH+Host 头可访问
- 临时探针 Worker 均已删除，KV 无残留短链

## 升级/重新部署
Vercel 连的是 GitHub `cfengli007/sublink-worker` 的 **self** 分支，push 即自动部署（约 15 秒 READY）。
```bash
git checkout self
git pull
# 改动后 push，Vercel 自动构建（npm run build → scripts/build-vercel.mjs → dist/vercel/createApp.js）
git push origin self
```
验证：`curl "https://dy9.dpdns.org/clash?config=<订阅URL>"` 应返回 Clash 配置。

## API 速查
- 存短链：`POST /shorten-v2` `{url, shortCode}`
- 取短链目标：`GET /resolve?url=<短链>` 或 `GET /c|b|x|s/<code>`
- Clash 转换：`GET /clash?config=<订阅URL或纯base64>`
- SingBox 转换：`GET /singbox?config=<...>`
- 存基础配置：`POST /config` `{type,content}`
- 注：base64 订阅内容**直接传纯 base64**，不要加 `base64://` 前缀（代码不认该前缀）