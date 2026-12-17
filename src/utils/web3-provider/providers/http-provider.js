import { Manager as Web3RequestManager } from 'web3-core-requestmanager';
import { sha3 } from 'web3-utils';
import MiddleWare from '../middleware';
import { EventBus } from '@/core/plugins/eventBus';
import VuexStore from '@/core/store';
import { v4 as uuidv4 } from 'uuid';
import { parseStrictHexChainId } from '@/core/helpers/runtimeConfig';
import {
  ethSendTransaction,
  ethSendRawTransaction,
  ethSignTransaction,
  ethSign,
  ethAccounts,
  ethCoinbase,
  ethGetTransactionCount,
  netVersion
} from '../methods';
import { parseXDCValues } from './xdc-parser';

const READ_TIMEOUT_MS = 15000;
const BROADCAST_TIMEOUT_MS = 25000;
const RECONCILE_TIMEOUT_MS = 8000;
const CHAIN_VERIFY_TIMEOUT_MS = 8000;

const BROADCAST_METHODS = new Set([
  'eth_sendRawTransaction',
  'eth_sendTransaction'
]);

const isPlainObject = val =>
  Boolean(val) && typeof val === 'object' && !Array.isArray(val);

const hasResultOrError = item =>
  isPlainObject(item) && ('result' in item || 'error' in item);

const STRICT_HEX_QTY_RE = /^0x[0-9a-fA-F]+$/;

const validateSingleJsonRpcResponse = (reqItem, resItem) => {
  if (!hasResultOrError(resItem)) {
    throw new Error('Invalid JSON-RPC response shape');
  }
  if (
    isPlainObject(reqItem) &&
    reqItem.id !== undefined &&
    resItem.id !== reqItem.id
  ) {
    throw new Error(
      `JSON-RPC response ID mismatch (expected ${reqItem.id}, got ${resItem.id})`
    );
  }
  if (
    isPlainObject(reqItem) &&
    (reqItem.method === 'eth_gasPrice' ||
      reqItem.method === 'eth_maxPriorityFeePerGas') &&
    !resItem.error
  ) {
    if (
      typeof resItem.result !== 'string' ||
      !STRICT_HEX_QTY_RE.test(resItem.result)
    ) {
      throw new Error(`RPC returned invalid hex ${reqItem.method} quantity`);
    }
  }
  return resItem;
};

const validateJsonRpcResponse = (payload, parsed) => {
  if (Array.isArray(payload)) {
    if (!Array.isArray(parsed) || parsed.length !== payload.length) {
      throw new Error('Invalid JSON-RPC batch response');
    }
    const expectedIds = new Map();
    for (let i = 0; i < payload.length; i++) {
      const reqItem = payload[i];
      if (!isPlainObject(reqItem)) {
        throw new Error('Invalid JSON-RPC batch request');
      }
      if (reqItem.id !== undefined) {
        expectedIds.set(reqItem.id, (expectedIds.get(reqItem.id) || 0) + 1);
      }
    }
    for (let i = 0; i < parsed.length; i++) {
      const resItem = parsed[i];
      if (!hasResultOrError(resItem)) {
        throw new Error('Invalid JSON-RPC batch item shape');
      }
      if (expectedIds.size > 0) {
        const count = expectedIds.get(resItem.id) || 0;
        if (count <= 0) {
          throw new Error(
            `Unexpected JSON-RPC batch response ID ${resItem.id}`
          );
        }
        expectedIds.set(resItem.id, count - 1);
      }
    }
    return parsed;
  }
  return validateSingleJsonRpcResponse(payload, parsed);
};

const isBroadcastPayload = payload => {
  if (Array.isArray(payload)) {
    return payload.some(
      item => isPlainObject(item) && BROADCAST_METHODS.has(item.method)
    );
  }
  return isPlainObject(payload) && BROADCAST_METHODS.has(payload.method);
};

const isChainIdOnlyPayload = payload => {
  return isPlainObject(payload) && payload.method === 'eth_chainId';
};

class RawHttpTransport {
  constructor(urls, headers, expectedChainId) {
    this.urls = urls;
    this.headers = headers || {};
    this.expectedChainId =
      expectedChainId !== undefined && expectedChainId !== null
        ? Number(expectedChainId)
        : null;
    this.verifiedUrls = new Set();
    this.activeControllers = new Set();
    this.destroyed = false;
  }

  supportsSubscriptions() {
    return false;
  }

  abortAll() {
    this.destroyed = true;
    this.activeControllers.forEach(controller => {
      try {
        controller.abort();
      } catch (e) {
        // ignore
      }
    });
    this.activeControllers.clear();
  }

  async postJsonRpc(url, payload, timeoutMs) {
    if (this.destroyed) {
      throw new Error('RPC provider was closed');
    }
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (controller) this.activeControllers.add(controller);

    let timer = null;
    const workPromise = (async () => {
      const res = await fetch(url, {
        method: 'POST',
        headers: Object.assign(
          { 'Content-Type': 'application/json' },
          this.headers
        ),
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined
      });
      if (!res.ok) {
        throw new Error(`HTTP RPC error ${res.status}`);
      }
      const text = await res.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        throw new Error('Invalid JSON response from RPC');
      }
      return validateJsonRpcResponse(payload, parsed);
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
        reject(new Error(`HTTP RPC request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      return await Promise.race([workPromise, timeoutPromise]);
    } finally {
      if (timer) clearTimeout(timer);
      if (controller) this.activeControllers.delete(controller);
    }
  }

  async ensureChainId(url) {
    if (this.expectedChainId === null || this.verifiedUrls.has(url)) {
      return;
    }
    const checkPayload = {
      jsonrpc: '2.0',
      id: `chain_${uuidv4()}`,
      method: 'eth_chainId',
      params: []
    };
    const res = await this.postJsonRpc(
      url,
      checkPayload,
      CHAIN_VERIFY_TIMEOUT_MS
    );
    if (res.error) {
      throw new Error(res.error.message || 'RPC eth_chainId failed');
    }
    const actual = parseStrictHexChainId(res.result);
    if (actual !== this.expectedChainId) {
      throw new Error(
        `Chain ID mismatch: expected ${this.expectedChainId}, RPC returned ${actual}`
      );
    }
    this.verifiedUrls.add(url);
  }

  async reconcileRawBroadcast(url, payload) {
    if (
      !isPlainObject(payload) ||
      payload.method !== 'eth_sendRawTransaction' ||
      !Array.isArray(payload.params) ||
      typeof payload.params[0] !== 'string'
    ) {
      return null;
    }
    const rawTx = payload.params[0];
    const txHash = sha3(rawTx);
    if (!txHash) return null;
    const expectedHashLower = txHash.toLowerCase();

    try {
      const txRes = await this.postJsonRpc(
        url,
        {
          jsonrpc: '2.0',
          id: `reconcile_tx_${uuidv4()}`,
          method: 'eth_getTransactionByHash',
          params: [txHash]
        },
        RECONCILE_TIMEOUT_MS
      );
      if (
        txRes &&
        !txRes.error &&
        isPlainObject(txRes.result) &&
        typeof txRes.result.hash === 'string' &&
        txRes.result.hash.toLowerCase() === expectedHashLower
      ) {
        return { jsonrpc: '2.0', id: payload.id, result: txHash };
      }
      const rcptRes = await this.postJsonRpc(
        url,
        {
          jsonrpc: '2.0',
          id: `reconcile_rcpt_${uuidv4()}`,
          method: 'eth_getTransactionReceipt',
          params: [txHash]
        },
        RECONCILE_TIMEOUT_MS
      );
      if (
        rcptRes &&
        !rcptRes.error &&
        isPlainObject(rcptRes.result) &&
        typeof rcptRes.result.transactionHash === 'string' &&
        rcptRes.result.transactionHash.toLowerCase() === expectedHashLower
      ) {
        return { jsonrpc: '2.0', id: payload.id, result: txHash };
      }
    } catch (e) {
      // Reconciliation query itself failed; caller receives explicit ambiguous error below
    }
    return { uncertainTxHash: txHash };
  }

  async sendBroadcast(payload) {
    const primaryUrl = this.urls[0];
    if (!primaryUrl) {
      throw new Error('No RPC endpoint configured');
    }
    await this.ensureChainId(primaryUrl);
    try {
      const body = await this.postJsonRpc(
        primaryUrl,
        payload,
        BROADCAST_TIMEOUT_MS
      );
      return parseXDCValues(payload, body);
    } catch (err) {
      const reconciled = await this.reconcileRawBroadcast(primaryUrl, payload);
      if (reconciled && reconciled.result) {
        return reconciled;
      }
      if (reconciled && reconciled.uncertainTxHash) {
        throw new Error(
          `Broadcast outcome uncertain (${
            err && err.message ? err.message : 'network error'
          }). Check transaction ${
            reconciled.uncertainTxHash
          } before retrying to avoid duplicates.`
        );
      }
      throw err;
    }
  }

  send(payload, callback) {
    const attempt = async () => {
      if (isBroadcastPayload(payload)) {
        return this.sendBroadcast(payload);
      }
      let lastErr = null;
      const skipChainCheck = isChainIdOnlyPayload(payload);
      for (let i = 0; i < this.urls.length; i++) {
        const url = this.urls[i];
        try {
          if (!skipChainCheck) {
            await this.ensureChainId(url);
          }
          const body = await this.postJsonRpc(url, payload, READ_TIMEOUT_MS);
          return parseXDCValues(payload, body);
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('RPC request failed');
    };

    attempt().then(
      result => {
        try {
          callback(null, result);
        } catch (cbErr) {
          // web3-core-method may synchronously throw inside PromiEvent emitter callbacks
        }
      },
      err => {
        try {
          callback(err);
        } catch (cbErr) {
          // web3-core-method emits 'error' synchronously when no listener is attached
        }
      }
    );
  }

  sendAsync(payload, callback) {
    return this.send(payload, callback);
  }
}

class HttpProvider {
  constructor(host, options) {
    const opts = options || {};
    const fallbacks = Array.isArray(opts.fallbackUrls)
      ? opts.fallbackUrls.filter(u => /^https?:\/\//i.test(u))
      : [];
    const urls = [host].concat(fallbacks.filter(u => u !== host));
    this.rawTransport = new RawHttpTransport(
      urls,
      opts.headers,
      opts.expectedChainId
    );

    const provider = {
      host: host,
      effectiveUrl: host,
      connected: true,
      supportsSubscriptions: () => false,
      getMaxReadTimeoutMs: () =>
        urls.length * (READ_TIMEOUT_MS + CHAIN_VERIFY_TIMEOUT_MS),
      disconnect: () => {
        this.rawTransport.abortAll();
        provider.connected = false;
      },
      send: (payload, callback) => {
        let settled = false;
        const onceCallback = (err, res) => {
          if (settled) return;
          settled = true;
          if (typeof callback === 'function') {
            try {
              callback(err, res);
            } catch (cbErr) {
              // ignore synchronous emitter throws after settling
            }
          }
        };

        const req = {
          payload,
          store: VuexStore,
          requestManager: new Web3RequestManager(this.rawTransport),
          eventHub: EventBus
        };
        const middleware = new MiddleWare();
        middleware.use(ethSendTransaction);
        middleware.use(ethSendRawTransaction);
        middleware.use(ethSignTransaction);
        middleware.use(ethSign);
        middleware.use(ethAccounts);
        middleware.use(ethGetTransactionCount);
        middleware.use(ethCoinbase);
        middleware.use(netVersion);
        middleware
          .run(req, onceCallback)
          .then(() => {
            if (!settled) {
              this.rawTransport.send(payload, onceCallback);
            }
          })
          .catch(err => {
            onceCallback(err);
          });
      }
    };

    provider.sendAsync = provider.send;
    provider.request = payload => {
      return new Promise((resolve, reject) => {
        provider.send(
          {
            jsonrpc: '2.0',
            id: uuidv4(),
            method: payload.method,
            params: payload.params || []
          },
          (err, res) => {
            if (err) return reject(err);
            if (!hasResultOrError(res)) {
              return reject(new Error('Invalid JSON-RPC response'));
            }
            if (res.error) return reject(res.error);
            return resolve(res.result);
          }
        );
      });
    };

    return provider;
  }
}

export default HttpProvider;
