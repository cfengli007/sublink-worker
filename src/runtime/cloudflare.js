import { CloudflareKVAdapter } from '../adapters/kv/cloudflareKv.js';

/**
 * Cloudflare Workers 没有可跨请求持久化的全局对象（globalThis 只在单个
 * isolate 内有效，且 isolate 随时可能被回收），所以中转地址不能靠
 * globalThis 传递。这里把运行时配置挂到 runtime 对象上，由 builder 通过
 * 参数逐层传下去；同时保留 globalThis 赋值作为单次请求内的兜底。
 */
export function createCloudflareRuntime(env) {
    const relayUrl = env?.SUBLINK_RELAY_URL || null;
    const rulesetBase = env?.SUBLINK_RULESET_BASE || null;

    if (relayUrl) globalThis.__SUBLINK_RELAY_URL__ = relayUrl;
    if (rulesetBase) globalThis.__SUBLINK_RULESET_BASE__ = rulesetBase;

    return {
        kv: env?.SUBLINK_KV ? new CloudflareKVAdapter(env.SUBLINK_KV) : null,
        r2: env?.RULESETS_BUCKET || null,
        assetFetcher: env?.ASSETS ? (request) => env.ASSETS.fetch(request) : null,
        logger: console,
        config: {},
        relayUrl,
        rulesetBase
    };
}
