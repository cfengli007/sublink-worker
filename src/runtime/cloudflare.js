import { CloudflareKVAdapter } from '../adapters/kv/cloudflareKv.js';

export function createCloudflareRuntime(env) {
    // 订阅中转端点：当 Workers 出口被订阅源风控时，改由该端点代取。
    if (env?.SUBLINK_RELAY_URL) {
        globalThis.__SUBLINK_RELAY_URL__ = env.SUBLINK_RELAY_URL;
    }
    // 规则集 R2 缓存：设置后生成的配置会把 rule-provider 指向本 Worker 的 /ruleset/ 路径
    if (env?.SUBLINK_RULESET_BASE) {
        globalThis.__SUBLINK_RULESET_BASE__ = env.SUBLINK_RULESET_BASE;
    }
    return {
        kv: env?.SUBLINK_KV ? new CloudflareKVAdapter(env.SUBLINK_KV) : null,
        r2: env?.RULESETS_BUCKET || null,
        assetFetcher: env?.ASSETS ? (request) => env.ASSETS.fetch(request) : null,
        logger: console,
        config: {}
    };
}
