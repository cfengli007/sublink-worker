import { CloudflareKVAdapter } from '../adapters/kv/cloudflareKv.js';

export function createCloudflareRuntime(env) {
    // 订阅中转端点：当 Workers 出口被订阅源风控时，改由该端点代取。
    // 通过 wrangler 变量 SUBLINK_RELAY_URL 配置，例如 https://subapi.example.workers.dev/api/sub
    if (env?.SUBLINK_RELAY_URL) {
        globalThis.__SUBLINK_RELAY_URL__ = env.SUBLINK_RELAY_URL;
    }
    return {
        kv: env?.SUBLINK_KV ? new CloudflareKVAdapter(env.SUBLINK_KV) : null,
        assetFetcher: env?.ASSETS ? (request) => env.ASSETS.fetch(request) : null,
        logger: console,
        config: {}
    };
}
