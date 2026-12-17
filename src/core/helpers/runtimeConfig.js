import { EventBus } from '@/core/plugins/eventBus';

const CUSTOM_RPC_STORAGE_KEY = 'cp0x_mew_custom_rpc_v1';
const ALLOWED_PROTOCOLS = ['http:', 'https:'];
const CONFIG_LOAD_TIMEOUT_MS = 3500;
const RPC_VERIFY_TIMEOUT_MS = 8000;
const STRICT_HEX_QTY_RE = /^0x[0-9a-fA-F]+$/;

let runtimeConfig = {
  rpcUrls: {},
  unsupportedRpcUrls: {},
  walletConnectProjectId: ''
};

// 'idle' | 'loaded' | 'absent' | 'failed'
let runtimeConfigState = 'idle';
let runtimeConfigError = '';

const _resetRuntimeConfigForTest = () => {
  runtimeConfig = {
    rpcUrls: {},
    unsupportedRpcUrls: {},
    walletConnectProjectId: ''
  };
  runtimeConfigState = 'idle';
  runtimeConfigError = '';
};

const parseStrictHexChainId = value => {
  if (typeof value !== 'string' || !STRICT_HEX_QTY_RE.test(value)) {
    throw new Error('RPC returned an invalid hex chainId');
  }
  const parsed = Number.parseInt(value, 16);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error('RPC returned an invalid chainId');
  }
  return parsed;
};

const isValidRpcUrl = raw => {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return ALLOWED_PROTOCOLS.includes(parsed.protocol);
  } catch (e) {
    return false;
  }
};

const normalizeRpcUrl = raw => {
  if (!isValidRpcUrl(raw)) return '';
  try {
    const parsed = new URL(raw.trim());
    const defaultPort =
      (parsed.protocol === 'https:' && parsed.port === '443') ||
      (parsed.protocol === 'http:' && parsed.port === '80');
    if (defaultPort) {
      parsed.port = '';
    }
    let pathname = parsed.pathname || '';
    if (pathname === '/') pathname = '';
    return `${parsed.protocol}//${parsed.host}${pathname}${parsed.search}`;
  } catch (e) {
    return raw.trim();
  }
};

const extractRawRpcList = value => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }
  if (Array.isArray(value)) {
    return value
      .filter(item => typeof item === 'string' && item.trim() !== '')
      .map(item => item.trim());
  }
  return [];
};

const normalizeRpcList = value => {
  return extractRawRpcList(value).filter(item => isValidRpcUrl(item));
};

const getRuntimeConfigUrl = () => {
  const base =
    typeof process !== 'undefined' && process.env && process.env.BASE_URL
      ? process.env.BASE_URL
      : './';
  if (base.startsWith('/')) {
    const normalized = base.endsWith('/') ? base : `${base}/`;
    return `${normalized}config.json`;
  }
  return './config.json';
};

/**
 * Fetches a URL and consumes its response text inside the same abortable
 * timeout deadline so a server stalling after sending headers cannot hang.
 */
const fetchTextWithDeadline = async (url, init, timeoutMs) => {
  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer = null;
  const workPromise = (async () => {
    const res = await fetch(
      url,
      controller ? Object.assign({}, init, { signal: controller.signal }) : init
    );
    const contentType =
      res.headers && typeof res.headers.get === 'function'
        ? res.headers.get('content-type') || ''
        : '';
    const text = typeof res.text === 'function' ? await res.text() : '';
    return {
      ok: Boolean(res.ok),
      status: res.status || 0,
      contentType,
      text
    };
  })();

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      if (controller) {
        try {
          controller.abort();
        } catch (e) {
          // ignore
        }
      }
      reject(new Error(`Request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([workPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const loadRuntimeConfig = async (options = {}) => {
  // eslint-disable-next-line
  if (typeof BUILD !== 'undefined' && BUILD === 'offline') {
    runtimeConfigState = 'absent';
    runtimeConfigError = '';
    return runtimeConfig;
  }
  const forceRetry = Boolean(options && options.force);
  if (
    !forceRetry &&
    (runtimeConfigState === 'loaded' || runtimeConfigState === 'absent')
  ) {
    return runtimeConfig;
  }

  try {
    const res = await fetchTextWithDeadline(
      getRuntimeConfigUrl(),
      { cache: 'no-store' },
      CONFIG_LOAD_TIMEOUT_MS
    );
    if (res.status === 404) {
      runtimeConfigState = 'absent';
      runtimeConfigError = '';
      return runtimeConfig;
    }
    if (!res.ok) {
      runtimeConfigState = 'failed';
      runtimeConfigError = `Runtime config.json failed with HTTP ${res.status}`;
      return runtimeConfig;
    }
    if (res.contentType.includes('text/html')) {
      runtimeConfigState = 'absent';
      runtimeConfigError = '';
      return runtimeConfig;
    }
    let data;
    try {
      data = JSON.parse(res.text);
    } catch (parseErr) {
      runtimeConfigState = 'failed';
      runtimeConfigError = 'Runtime config.json contains invalid JSON';
      return runtimeConfig;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      runtimeConfigState = 'failed';
      runtimeConfigError = 'Runtime config.json root must be a JSON object';
      return runtimeConfig;
    }
    const normalizedRpcs = {};
    const unsupportedRpcs = {};
    if (data.rpcUrls && typeof data.rpcUrls === 'object') {
      Object.keys(data.rpcUrls).forEach(chainId => {
        const rawList = extractRawRpcList(data.rpcUrls[chainId]);
        const validList = normalizeRpcList(rawList);
        if (validList.length > 0) {
          normalizedRpcs[String(chainId)] = validList;
        } else if (rawList.length > 0) {
          unsupportedRpcs[String(chainId)] = rawList;
        }
      });
    }
    runtimeConfig = {
      rpcUrls: normalizedRpcs,
      unsupportedRpcUrls: unsupportedRpcs,
      walletConnectProjectId:
        typeof data.walletConnectProjectId === 'string'
          ? data.walletConnectProjectId.trim()
          : ''
    };
    runtimeConfigState = 'loaded';
    runtimeConfigError = '';
    EventBus.$emit('runtimeConfigUpdated');
  } catch (e) {
    runtimeConfigState = 'failed';
    runtimeConfigError =
      e && e.message ? e.message : 'Failed to load runtime config.json';
    return runtimeConfig;
  }
  return runtimeConfig;
};

const getRuntimeConfig = () => runtimeConfig;

const getRuntimeConfigState = () => ({
  state: runtimeConfigState,
  error: runtimeConfigError
});

const getWalletConnectProjectId = () => {
  return runtimeConfig.walletConnectProjectId || '';
};

const readCustomRpcMap = () => {
  try {
    const raw = window.localStorage.getItem(CUSTOM_RPC_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch (e) {
    return {};
  }
};

const writeCustomRpcMap = map => {
  try {
    const serialized = JSON.stringify(map);
    window.localStorage.setItem(CUSTOM_RPC_STORAGE_KEY, serialized);
    const readBack = window.localStorage.getItem(CUSTOM_RPC_STORAGE_KEY);
    if (readBack !== serialized) {
      throw new Error('Browser storage did not persist Custom RPC');
    }
  } catch (e) {
    const detail = e && e.message ? e.message : 'storage unavailable';
    throw new Error(`Failed to save Custom RPC in browser storage (${detail})`);
  }
};

const getRawCustomRpc = chainId => {
  const map = readCustomRpcMap();
  const url = map[String(chainId)];
  return typeof url === 'string' ? url.trim() : '';
};

const getCustomRpc = chainId => {
  const raw = getRawCustomRpc(chainId);
  return isValidRpcUrl(raw) ? raw : '';
};

const restoreRawCustomRpc = (chainId, rawUrl) => {
  const map = readCustomRpcMap();
  const key = String(chainId);
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    delete map[key];
  } else {
    map[key] = trimmed;
  }
  writeCustomRpcMap(map);
};

const setCustomRpc = (chainId, url) => {
  const map = readCustomRpcMap();
  const key = String(chainId);
  if (!url || !url.trim()) {
    delete map[key];
  } else if (isValidRpcUrl(url)) {
    map[key] = url.trim();
  } else {
    throw new Error('RPC URL must start with https:// or http://');
  }
  writeCustomRpcMap(map);
};

const clearCustomRpc = chainId => {
  setCustomRpc(chainId, '');
};

const getConfigRpcsForChain = chainId => {
  const list = runtimeConfig.rpcUrls[String(chainId)];
  return Array.isArray(list) ? list : [];
};

const getUnsupportedConfigRpcsForChain = chainId => {
  const list =
    runtimeConfig.unsupportedRpcUrls &&
    runtimeConfig.unsupportedRpcUrls[String(chainId)];
  return Array.isArray(list) ? list : [];
};

const resolveEffectiveRpc = node => {
  const chainId = node && node.type ? node.type.chainID : null;
  const fallbackDefault = node && node.url ? node.url : '';
  const rawCustomUrl = chainId !== null ? getRawCustomRpc(chainId) : '';
  if (rawCustomUrl) {
    if (!isValidRpcUrl(rawCustomUrl)) {
      return {
        url: '',
        fallbackUrls: [],
        source: 'Custom RPC (unsupported)',
        isCustom: true,
        isConfigured: true,
        unsupportedUrl: rawCustomUrl,
        error:
          'Saved Custom RPC uses an unsupported protocol (only https:// and http:// are supported). Update it or click Reset to default.'
      };
    }
    return {
      url: rawCustomUrl,
      fallbackUrls: [],
      source: 'Custom RPC',
      isCustom: true,
      isConfigured: true
    };
  }
  const configUrls = chainId !== null ? getConfigRpcsForChain(chainId) : [];
  if (configUrls.length > 0) {
    return {
      url: configUrls[0],
      fallbackUrls: configUrls.slice(1),
      source: 'cp0x RPC',
      isCustom: false,
      isConfigured: true
    };
  }
  const unsupportedConfig =
    chainId !== null ? getUnsupportedConfigRpcsForChain(chainId) : [];
  if (unsupportedConfig.length > 0) {
    return {
      url: '',
      fallbackUrls: [],
      source: 'cp0x RPC (unsupported)',
      isCustom: false,
      isConfigured: true,
      unsupportedUrl: unsupportedConfig[0],
      error: `Runtime config.json specifies unsupported non-HTTP(S) RPC URL(s) for chain ID ${chainId}. Refusing to fall back to public RPC.`
    };
  }
  return {
    url: fallbackDefault,
    fallbackUrls: [],
    source: (node && node.service) || 'Public RPC',
    isCustom: false,
    isConfigured: false
  };
};

const parseChainIdResponse = (body, expectedId, expectedChainId) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Invalid JSON-RPC response');
  }
  if (body.id !== expectedId) {
    throw new Error('RPC response ID mismatch');
  }
  if (body.error) {
    throw new Error(body.error.message || 'RPC eth_chainId error');
  }
  if (!('result' in body)) {
    throw new Error('RPC returned an invalid chainId');
  }
  const actual = parseStrictHexChainId(body.result);
  if (Number(expectedChainId) !== actual) {
    throw new Error(
      `Chain ID mismatch: expected ${expectedChainId}, RPC returned ${actual}`
    );
  }
  return actual;
};

const verifyHttpRpcChainId = async (rpcUrl, expectedChainId) => {
  const res = await fetchTextWithDeadline(
    rpcUrl,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_chainId',
        params: []
      })
    },
    RPC_VERIFY_TIMEOUT_MS
  );
  if (!res.ok) {
    throw new Error(`RPC responded with HTTP ${res.status}`);
  }
  let body;
  try {
    body = JSON.parse(res.text);
  } catch (e) {
    throw new Error('Invalid JSON response from RPC');
  }
  return parseChainIdResponse(body, 1, expectedChainId);
};

const verifyRpcChainId = async (rpcUrl, expectedChainId) => {
  if (!isValidRpcUrl(rpcUrl)) {
    throw new Error('RPC URL must start with https:// or http://');
  }
  return verifyHttpRpcChainId(rpcUrl.trim(), expectedChainId);
};

const resolveVerifiedRpc = async node => {
  const chainId = node && node.type ? node.type.chainID : null;
  const rawCustomUrl = chainId !== null ? getRawCustomRpc(chainId) : '';

  if (rawCustomUrl && !isValidRpcUrl(rawCustomUrl)) {
    throw new Error(
      'Saved Custom RPC uses an unsupported protocol (only https:// and http:// are supported). Update it or click Reset to default.'
    );
  }

  // If runtime config failed/timed out at startup and user did not configure a
  // Custom RPC, retry once and fail closed rather than silently falling back to
  // built-in public RPCs on a private-RPC deployment.
  if (!rawCustomUrl && runtimeConfigState === 'failed') {
    await loadRuntimeConfig({ force: true });
    if (runtimeConfigState === 'failed') {
      throw new Error(
        `Runtime config.json could not be loaded (${runtimeConfigError}). Refusing to fall back to public RPC; reload or set a Custom RPC.`
      );
    }
  }

  const effective = resolveEffectiveRpc(node);
  if (effective.error) {
    throw new Error(effective.error);
  }
  if (chainId === null || !effective.url) {
    return effective;
  }

  const candidates = [effective.url].concat(
    (effective.fallbackUrls || []).filter(u => u !== effective.url)
  );
  const verified = [];
  let firstErr = null;

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    try {
      await verifyRpcChainId(candidate, chainId);
      verified.push(candidate);
    } catch (err) {
      if (!firstErr) firstErr = err;
      if (effective.isCustom) {
        throw err;
      }
    }
  }

  if (verified.length === 0) {
    throw (
      firstErr ||
      new Error(`No verified RPC endpoint available for chain ID ${chainId}`)
    );
  }

  return Object.assign({}, effective, {
    url: verified[0],
    fallbackUrls: verified.slice(1)
  });
};

export {
  loadRuntimeConfig,
  getRuntimeConfig,
  getRuntimeConfigState,
  getWalletConnectProjectId,
  getCustomRpc,
  getRawCustomRpc,
  restoreRawCustomRpc,
  setCustomRpc,
  clearCustomRpc,
  isValidRpcUrl,
  normalizeRpcUrl,
  parseStrictHexChainId,
  resolveEffectiveRpc,
  verifyRpcChainId,
  resolveVerifiedRpc,
  _resetRuntimeConfigForTest
};
