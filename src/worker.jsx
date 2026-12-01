import { createApp } from './app/createApp.jsx';
import { createCloudflareRuntime } from './runtime/cloudflare.js';

let honoApp;

function getApp(env) {
    if (!honoApp) {
        const runtime = createCloudflareRuntime(env);
        honoApp = createApp(runtime);
    }
    return honoApp;
}

// 规则集镜像：<file>.mrs / <file>.srs
// 优先读 R2；未命中则回源 jsDelivr 拉取并写入 R2，再返回。
const UPSTREAM_BASES = [
    'https://fastly.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geosite/',
    'https://cdn.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geosite/',
    'https://gcore.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geosite/'
];
const UPSTREAM_IP_BASES = [
    'https://fastly.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geoip/',
    'https://cdn.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geoip/',
    'https://gcore.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geoip/'
];
const SRS_BASES = [
    'https://fastly.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@sing/geo/geosite/',
    'https://cdn.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@sing/geo/geosite/'
];

function isIpRule(name) {
    return /-ip\.(mrs|srs)$/.test(name);
}

/**
 * 规则集对外名 -> 上游文件名。
 * 生成的配置里 IP 规则集叫 <name>-ip.mrs，而上游仓库里是 geoip/<name>.mrs，
 * 需要剥掉 -ip 后缀才能命中。
 */
function upstreamName(name) {
    return name.replace(/-ip\.(mrs|srs)$/, '.$1');
}

async function handleRuleset(request, env) {
    const url = new URL(request.url);
    // 形如 /ruleset/cn.mrs 或 /ruleset/cn-ip.mrs
    const name = url.pathname.replace(/^\/ruleset\//, '');
    if (!name || !/^[A-Za-z0-9!._-]+\.(mrs|srs)$/.test(name)) {
        return new Response('Bad rule set name', { status: 400 });
    }

    const bucket = env.RULESETS_BUCKET;
    const cacheKey = 'rulesets/' + name;

    if (bucket) {
        try {
            const hit = await bucket.get(cacheKey);
            if (hit) {
                return new Response(hit.body, {
                    headers: {
                        'content-type': 'application/octet-stream',
                        'cache-control': 'public, max-age=86400',
                        'x-ruleset-source': 'r2'
                    }
                });
            }
        } catch (e) {
            // 读取失败则继续回源
        }
    }

    const isSrs = name.endsWith('.srs');
    const bases = isSrs ? SRS_BASES : (isIpRule(name) ? UPSTREAM_IP_BASES : UPSTREAM_BASES);
    let lastError = null;

    for (const base of bases) {
        try {
            const upstream = await fetch(base + upstreamName(name), { cf: { cacheTtl: 3600 } });
            if (!upstream.ok) {
                lastError = 'upstream ' + upstream.status;
                continue;
            }
            const body = await upstream.arrayBuffer();
            if (bucket) {
                try {
                    await bucket.put(cacheKey, body, {
                        httpMetadata: { contentType: 'application/octet-stream' }
                    });
                } catch (e) {
                    // 写入失败不影响本次返回
                }
            }
            return new Response(body, {
                headers: {
                    'content-type': 'application/octet-stream',
                    'cache-control': 'public, max-age=86400',
                    'x-ruleset-source': 'origin'
                }
            });
        } catch (e) {
            lastError = String(e && e.message || e);
        }
    }

    return new Response('Rule set unavailable: ' + (lastError || 'unknown'), { status: 502 });
}

export default {
    fetch(request, env, ctx) {
        const url = new URL(request.url);
        if (url.pathname.startsWith('/ruleset/')) {
            return handleRuleset(request, env);
        }
        const app = getApp(env);
        return app.fetch(request, env, ctx);
    }
};
