/**
 * Rule Set Base URLs
 * Contains base URLs for different rule set providers
 */

// gh-proxy.com now answers rule files with 403, which makes sing-box refuse to
// start (#460). jsDelivr is a CDN meant for serving GitHub files; its edge cache
// lags upstream by up to 12 hours, which is fine for rules updated daily.
export const SITE_RULE_SET_BASE_URL = 'https://fastly.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@sing/geo/geosite/';
export const IP_RULE_SET_BASE_URL = 'https://fastly.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@sing/geo/geoip/';
export const CLASH_SITE_RULE_SET_BASE_URL = 'https://fastly.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geosite/';
export const CLASH_IP_RULE_SET_BASE_URL = 'https://fastly.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geoip/';
export const SURGE_SITE_RULE_SET_BASEURL = 'https://fastly.jsdelivr.net/gh/NSZA156/surge-geox-rules@release/geo/geosite/'
export const SURGE_IP_RULE_SET_BASEURL = 'https://fastly.jsdelivr.net/gh/NSZA156/surge-geox-rules@release/geo/geoip/'

/**
 * 运行时覆盖：当部署环境提供了自己的规则集镜像（例如 Worker + R2 缓存），
 * 生成的配置会把 rule-provider 指向该镜像，避免依赖 jsDelivr 单点。
 *
 * 约定：镜像根地址下直接放 <name>.mrs（Clash）与 <name>.srs（sing-box），
 * 即镜像服务自行处理 geo/geosite 与 geo/geoip 的路径区分。
 *
 * @returns {{ site: string|null, ip: string|null }}
 */
export function getRuleSetMirror() {
    const base = globalThis.__SUBLINK_RULESET_BASE__;
    if (!base) return { site: null, ip: null };
    const trimmed = String(base).replace(/\/+$/, '');
    return { site: trimmed + '/', ip: trimmed + '/' };
}
