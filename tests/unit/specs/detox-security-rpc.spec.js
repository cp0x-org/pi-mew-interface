const mockMemStore = {};
jest.mock('store', () => ({
  get: k => mockMemStore[k],
  set: (k, v) => {
    mockMemStore[k] = v;
  },
  remove: k => {
    delete mockMemStore[k];
  },
  clearAll: () => {
    Object.keys(mockMemStore).forEach(k => delete mockMemStore[k]);
  }
}));

import Web3 from 'web3';
import { sha3 } from 'web3-utils';
import BigNumber from 'bignumber.js';
import nodeList from '@/utils/networks';
import allowedConnections from '../../../connections';
import {
  TransactionFactory,
  Transaction,
  FeeMarketEIP1559Transaction
} from '@ethereumjs/tx';
import Common, { Hardfork } from '@ethereumjs/common';

import WALLET_TYPES from '@/modules/access-wallet/common/walletTypes';
import { supportsOfflineTxSigning } from '@/core/helpers/walletCapabilities';
import {
  loadRuntimeConfig,
  getRuntimeConfigState,
  setCustomRpc,
  clearCustomRpc,
  resolveEffectiveRpc,
  resolveVerifiedRpc,
  normalizeRpcUrl,
  parseStrictHexChainId,
  _resetRuntimeConfigForTest
} from '@/core/helpers/runtimeConfig';
import Middleware from '@/utils/web3-provider/middleware';
import HttpProvider from '@/utils/web3-provider/providers/http-provider';
import MEWProvider from '@/utils/web3-provider';

const mockNode = {
  service: 'publicnode.com',
  url: 'https://builtin-public.example',
  type: {
    name: 'ETH',
    chainID: 1
  }
};

describe('mew cp0x security & RPC transport invariants', () => {
  const originalFetch = global.fetch;
  const originalBaseUrl = process.env.BASE_URL;

  beforeEach(() => {
    window.localStorage.clear();
    Object.keys(mockMemStore).forEach(k => delete mockMemStore[k]);
    _resetRuntimeConfigForTest();
    jest.restoreAllMocks();
  });

  afterAll(() => {
    global.fetch = originalFetch;
    process.env.BASE_URL = originalBaseUrl;
  });

  test('supportsOfflineTxSigning allows only sign-only adapters and blocks broadcast-only adapters', () => {
    expect(supportsOfflineTxSigning(WALLET_TYPES.KEYSTORE)).toBe(true);
    expect(supportsOfflineTxSigning(WALLET_TYPES.MNEMONIC)).toBe(true);
    expect(supportsOfflineTxSigning(WALLET_TYPES.PRIV_KEY)).toBe(true);
    expect(supportsOfflineTxSigning(WALLET_TYPES.LEDGER)).toBe(true);
    expect(supportsOfflineTxSigning(WALLET_TYPES.TREZOR)).toBe(true);
    expect(supportsOfflineTxSigning(WALLET_TYPES.KEEPKEY)).toBe(true);
    expect(supportsOfflineTxSigning(WALLET_TYPES.BITBOX2)).toBe(true);
    expect(supportsOfflineTxSigning(WALLET_TYPES.COOL_WALLET)).toBe(true);

    // Negative controls: adapters that call eth_sendTransaction
    expect(supportsOfflineTxSigning(WALLET_TYPES.WEB3_WALLET)).toBe(false);
    expect(supportsOfflineTxSigning(WALLET_TYPES.WALLET_CONNECT)).toBe(false);
    expect(supportsOfflineTxSigning(WALLET_TYPES.WALLET_LINK)).toBe(false);
    expect(supportsOfflineTxSigning(WALLET_TYPES.MEW_WALLET)).toBe(false);
    expect(supportsOfflineTxSigning('')).toBe(false);
    expect(supportsOfflineTxSigning(null)).toBe(false);
  });

  test('parseStrictHexChainId accepts valid hex quantities and rejects malformed prefixes or decimal strings', () => {
    expect(parseStrictHexChainId('0x1')).toBe(1);
    expect(parseStrictHexChainId('0xa4b1')).toBe(42161);
    expect(() => parseStrictHexChainId('0x1xyz')).toThrow(/invalid hex/i);
    expect(() => parseStrictHexChainId('1')).toThrow(/invalid hex/i);
    expect(() => parseStrictHexChainId('0x')).toThrow(/invalid hex/i);
    expect(() => parseStrictHexChainId('')).toThrow(/invalid hex/i);
    expect(() => parseStrictHexChainId(null)).toThrow(/invalid hex/i);
  });

  test('setCustomRpc propagates storage write failures instead of succeeding silently', () => {
    const spy = jest
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
    expect(() => setCustomRpc(1, 'https://custom.example')).toThrow(
      /Failed to save Custom RPC/
    );
    spy.mockRestore();

    setCustomRpc(1, 'https://custom.example');
    expect(resolveEffectiveRpc(mockNode).url).toBe('https://custom.example');
    expect(resolveEffectiveRpc(mockNode).isCustom).toBe(true);
    clearCustomRpc(1);
    expect(resolveEffectiveRpc(mockNode).isCustom).toBe(false);
  });

  test('normalizeRpcUrl strips default ports and trailing root slash, and rejects WebSocket URLs', () => {
    expect(normalizeRpcUrl('https://rpc.example:443/')).toBe(
      'https://rpc.example'
    );
    expect(normalizeRpcUrl('http://localhost:18545/')).toBe(
      'http://localhost:18545'
    );
    expect(normalizeRpcUrl('wss://rpc.example/ws')).toBe('');
    expect(normalizeRpcUrl('ws://localhost:8546')).toBe('');
    expect(() => setCustomRpc(1, 'wss://rpc.example/ws')).toThrow(/https:\/\//);
    expect(() => new MEWProvider('wss://rpc.example/ws', {})).toThrow(
      /WebSocket RPC endpoints.*not supported/i
    );
  });

  test('HttpProvider exposes a read timeout budget covering all configured fallbacks', () => {
    const single = new HttpProvider('https://primary.test', {
      expectedChainId: 1
    });
    const triple = new HttpProvider('https://primary.test', {
      fallbackUrls: ['https://backup1.test', 'https://backup2.test'],
      expectedChainId: 1
    });
    expect(single.getMaxReadTimeoutMs()).toBe(23000);
    expect(triple.getMaxReadTimeoutMs()).toBe(69000);
  });

  test('stored wss:// Custom RPC and WS-only config.json both fail closed without falling back to public RPC', async () => {
    // 1. Legacy stored wss:// Custom RPC in localStorage
    window.localStorage.setItem(
      'cp0x_mew_custom_rpc_v1',
      JSON.stringify({ 1: 'wss://legacy-private.example/ws' })
    );
    global.fetch = jest.fn();
    const effCustom = resolveEffectiveRpc(mockNode);
    expect(effCustom.url).toBe('');
    expect(effCustom.error).toMatch(/unsupported protocol/i);
    await expect(resolveVerifiedRpc(mockNode)).rejects.toThrow(
      /unsupported protocol/i
    );
    expect(global.fetch).not.toHaveBeenCalled();
    window.localStorage.clear();

    // 2. WS-only config.json for chain 1
    _resetRuntimeConfigForTest();
    global.fetch = jest.fn(url => {
      if (url.endsWith('config.json')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: () =>
            Promise.resolve(
              JSON.stringify({
                rpcUrls: { 1: ['wss://private-ws.cp0x.test'] }
              })
            )
        });
      }
      throw new Error(`Unexpected public RPC fetch to ${url}`);
    });
    await loadRuntimeConfig();
    const effCfg = resolveEffectiveRpc(mockNode);
    expect(effCfg.url).toBe('');
    expect(effCfg.error).toMatch(/Refusing to fall back to public RPC/i);
    await expect(resolveVerifiedRpc(mockNode)).rejects.toThrow(
      /Refusing to fall back to public RPC/i
    );
  });

  test('HttpProvider rejects malformed eth_gasPrice quantities (0x, whitespace, ff) before Web3 normalizes them', async () => {
    let nextGasResult = '0x';
    global.fetch = jest.fn((url, init) => {
      const req = JSON.parse(init.body);
      const resVal = req.method === 'eth_chainId' ? '0x1' : nextGasResult;
      return Promise.resolve({
        ok: true,
        status: 200,
        text: () =>
          Promise.resolve(
            JSON.stringify({ jsonrpc: '2.0', id: req.id, result: resVal })
          )
      });
    });

    const web3 = new Web3(
      new HttpProvider('https://malformed-gas.test', { expectedChainId: 1 })
    );

    for (const bad of ['0x', '   ', 'ff', null]) {
      nextGasResult = bad;
      await expect(web3.eth.getGasPrice()).rejects.toThrow(
        /invalid hex eth_gasPrice/i
      );
    }

    nextGasResult = '0x0';
    await expect(web3.eth.getGasPrice()).resolves.toBe('0');

    // Also validates raw eth_maxPriorityFeePerGas hex quantity at provider boundary
    const rawProv = new HttpProvider('https://malformed-tip.test', {
      expectedChainId: 1
    });
    nextGasResult = '0x';
    await expect(
      rawProv.request({ method: 'eth_maxPriorityFeePerGas', params: [] })
    ).rejects.toThrow(/invalid hex eth_maxPriorityFeePerGas/i);
    nextGasResult = '0x3b9aca00';
    await expect(
      rawProv.request({ method: 'eth_maxPriorityFeePerGas', params: [] })
    ).resolves.toBe('0x3b9aca00');
  });

  test('dev server CSP allowlist (connections.js) permits every default HTTPS network node origin', () => {
    const allowedSet = new Set(allowedConnections);
    const missing = [];
    Object.keys(nodeList).forEach(netName => {
      nodeList[netName].forEach(node => {
        expect(node.url).toMatch(/^https:\/\//);
        const origin = new URL(node.url).origin;
        if (!allowedSet.has(origin)) {
          missing.push(`${netName}: ${origin}`);
        }
      });
    });
    expect(missing).toEqual([]);
  });

  test('loadRuntimeConfig resolves from BASE_URL and does not append built-in public HTTP fallback', async () => {
    process.env.BASE_URL = '/';
    const seenUrls = [];
    global.fetch = jest.fn(url => {
      seenUrls.push(url);
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        text: () =>
          Promise.resolve(
            JSON.stringify({
              rpcUrls: {
                1: ['https://primary.cp0x.test', 'https://backup.cp0x.test']
              },
              walletConnectProjectId: ''
            })
          )
      });
    });

    await loadRuntimeConfig();
    expect(seenUrls[0]).toBe('/config.json');
    expect(getRuntimeConfigState().state).toBe('loaded');

    const effective = resolveEffectiveRpc(mockNode);
    expect(effective.url).toBe('https://primary.cp0x.test');
    expect(effective.fallbackUrls).toEqual(['https://backup.cp0x.test']);
    expect(effective.fallbackUrls).not.toContain(mockNode.url);
  });

  test('loadRuntimeConfig aborts cleanly when response headers arrive but body stalls', async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        text: () => new Promise(() => {})
      })
    );

    const loadPromise = loadRuntimeConfig();
    jest.advanceTimersByTime(4000);
    await loadPromise;
    expect(getRuntimeConfigState().state).toBe('failed');
    expect(getRuntimeConfigState().error).toMatch(/timed out/i);
    jest.useRealTimers();
  });

  test('failed config.json fails closed instead of falling back to built-in public RPC, while 404 allows default', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: false,
        status: 503,
        headers: { get: () => 'text/plain' },
        text: () => Promise.resolve('Service Unavailable')
      })
    );
    await loadRuntimeConfig();
    expect(getRuntimeConfigState().state).toBe('failed');
    await expect(resolveVerifiedRpc(mockNode)).rejects.toThrow(
      /Runtime config\.json could not be loaded/
    );

    // 404 = intentionally absent config.json -> built-in default verified normally
    _resetRuntimeConfigForTest();
    global.fetch = jest.fn((url, init) => {
      if (url.endsWith('config.json')) {
        return Promise.resolve({
          ok: false,
          status: 404,
          headers: { get: () => 'text/plain' },
          text: () => Promise.resolve('Not Found')
        });
      }
      const req = JSON.parse(init.body);
      return Promise.resolve({
        ok: true,
        status: 200,
        text: () =>
          Promise.resolve(
            JSON.stringify({ jsonrpc: '2.0', id: req.id, result: '0x1' })
          )
      });
    });
    await loadRuntimeConfig();
    expect(getRuntimeConfigState().state).toBe('absent');
    const verified = await resolveVerifiedRpc(mockNode);
    expect(verified.url).toBe(mockNode.url);
  });

  test('resolveVerifiedRpc rejects wrong-chain Custom RPC without falling back to public RPC', async () => {
    setCustomRpc(1, 'http://localhost:18545');
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        text: () =>
          Promise.resolve(
            JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0xa4b1' })
          )
      })
    );

    await expect(resolveVerifiedRpc(mockNode)).rejects.toThrow(
      /Chain ID mismatch: expected 1, RPC returned 42161/
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
    clearCustomRpc(1);
  });

  test('resolveVerifiedRpc skips mismatched config candidate and selects verified backup (independent of test order)', async () => {
    global.fetch = jest.fn((url, init) => {
      if (url.endsWith('config.json')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: () =>
            Promise.resolve(
              JSON.stringify({
                rpcUrls: {
                  1: ['https://primary.cp0x.test', 'https://backup.cp0x.test']
                }
              })
            )
        });
      }
      const req = JSON.parse(init.body);
      const chainHex = url.includes('primary') ? '0xa4b1' : '0x1';
      return Promise.resolve({
        ok: true,
        status: 200,
        text: () =>
          Promise.resolve(
            JSON.stringify({ jsonrpc: '2.0', id: req.id, result: chainHex })
          )
      });
    });

    await loadRuntimeConfig();
    const verified = await resolveVerifiedRpc(mockNode);
    expect(verified.url).toBe('https://backup.cp0x.test');
    expect(verified.fallbackUrls).toEqual([]);
  });

  test('Middleware propagates async middleware rejection cleanly', async () => {
    const mw = new Middleware();
    mw.use(async () => {
      throw new Error('nonce upstream 429');
    });
    await expect(mw.run({}, () => {})).rejects.toThrow('nonce upstream 429');
  });

  test('HttpProvider validates response ID/shape on reads and fails over to verified fallback', async () => {
    global.fetch = jest.fn((url, init) => {
      const req = JSON.parse(init.body);
      if (req.method === 'eth_chainId') {
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({ jsonrpc: '2.0', id: req.id, result: '0x1' })
            )
        });
      }
      if (url === 'https://bad-id.test') {
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({
                jsonrpc: '2.0',
                id: 'wrong-id',
                result: '0xdead'
              })
            )
        });
      }
      return Promise.resolve({
        ok: true,
        text: () =>
          Promise.resolve(
            JSON.stringify({ jsonrpc: '2.0', id: req.id, result: '0x1234' })
          )
      });
    });

    const provider = new HttpProvider('https://bad-id.test', {
      fallbackUrls: ['https://good.test'],
      expectedChainId: 1
    });
    const blockHex = await provider.request({
      method: 'eth_blockNumber',
      params: []
    });
    expect(blockHex).toBe('0x1234');
  });

  test('HttpProvider reconciles eth_sendRawTransaction ONLY when returned hash matches and never fails over', async () => {
    const rawTx =
      '0x02f8500180843b9aca0084773594008252089470997970c51812dc3a010c7d01b50e0d17dc79c88203e880c080a01111111111111111111111111111111111111111111111111111111111111111a02222222222222222222222222222222222222222222222222222222222222222';
    const expectedHash = sha3(rawTx);
    const calledUrls = [];

    global.fetch = jest.fn((url, init) => {
      calledUrls.push(url);
      const req = JSON.parse(init.body);
      if (req.method === 'eth_chainId') {
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({ jsonrpc: '2.0', id: req.id, result: '0x1' })
            )
        });
      }
      if (req.method === 'eth_sendRawTransaction') {
        return Promise.resolve({
          ok: false,
          status: 504,
          text: () => Promise.resolve('Gateway Timeout')
        });
      }
      if (req.method === 'eth_getTransactionByHash') {
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({
                jsonrpc: '2.0',
                id: req.id,
                result: { hash: expectedHash }
              })
            )
        });
      }
      return Promise.reject(new Error(`Unexpected method ${req.method}`));
    });

    const provider = new HttpProvider('https://private-primary.test', {
      fallbackUrls: ['https://never-broadcast-here.test'],
      expectedChainId: 1
    });

    const txHash = await provider.request({
      method: 'eth_sendRawTransaction',
      params: [rawTx]
    });

    expect(txHash).toBe(expectedHash);
    expect(calledUrls.every(u => u === 'https://private-primary.test')).toBe(
      true
    );
  });

  test('HttpProvider rejects mismatched hash or empty object during broadcast reconciliation', async () => {
    const rawTx =
      '0x02f8500180843b9aca0084773594008252089470997970c51812dc3a010c7d01b50e0d17dc79c88203e880c080a0aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa0bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
    const expectedHash = sha3(rawTx);
    const calledUrls = [];

    global.fetch = jest.fn((url, init) => {
      calledUrls.push(url);
      const req = JSON.parse(init.body);
      if (req.method === 'eth_chainId') {
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({ jsonrpc: '2.0', id: req.id, result: '0x1' })
            )
        });
      }
      if (req.method === 'eth_sendRawTransaction') {
        return Promise.resolve({
          ok: false,
          status: 504,
          text: () => Promise.resolve('Gateway Timeout')
        });
      }
      if (req.method === 'eth_getTransactionByHash') {
        // Mismatched hash must NOT reconcile as success
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({
                jsonrpc: '2.0',
                id: req.id,
                result: {
                  hash: '0x0000000000000000000000000000000000000000000000000000000000000000'
                }
              })
            )
        });
      }
      // Empty receipt object must NOT reconcile as success
      return Promise.resolve({
        ok: true,
        text: () =>
          Promise.resolve(
            JSON.stringify({ jsonrpc: '2.0', id: req.id, result: {} })
          )
      });
    });

    const provider = new HttpProvider('https://private-primary.test', {
      fallbackUrls: ['https://never-broadcast-here.test'],
      expectedChainId: 1
    });

    let caught = null;
    try {
      await provider.request({
        method: 'eth_sendRawTransaction',
        params: [rawTx]
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).not.toBeNull();
    expect(caught.message).toContain('Broadcast outcome uncertain');
    expect(caught.message).toContain(expectedHash);
    expect(calledUrls.every(u => u === 'https://private-primary.test')).toBe(
      true
    );
  });

  test('HttpProvider propagates eth_getTransactionCount HTTP 429 rejection instead of hanging', async () => {
    global.fetch = jest.fn((url, init) => {
      const req = JSON.parse(init.body);
      if (req.method === 'eth_chainId') {
        return Promise.resolve({
          ok: true,
          text: () =>
            Promise.resolve(
              JSON.stringify({ jsonrpc: '2.0', id: req.id, result: '0x1' })
            )
        });
      }
      return Promise.resolve({
        ok: false,
        status: 429,
        text: () => Promise.resolve('Too Many Requests')
      });
    });

    const provider = new HttpProvider('https://rate-limited.test', {
      expectedChainId: 1
    });

    await expect(
      provider.request({
        method: 'eth_getTransactionCount',
        params: ['0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266', 'latest']
      })
    ).rejects.toThrow(/429/);
  });

  test('TransactionFactory decodes both legacy and EIP-1559 signed transactions and computes max fee cap', () => {
    const pk = Buffer.from(
      'ac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
      'hex'
    );
    const common = Common.custom({
      chainId: 1,
      defaultHardfork: Hardfork.London
    });
    const legacy = Transaction.fromTxData(
      {
        nonce: 0,
        gasPrice: 1000000000,
        gasLimit: 21000,
        to: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
        value: 1000
      },
      { common }
    ).sign(pk);
    const eip1559 = FeeMarketEIP1559Transaction.fromTxData(
      {
        chainId: 1,
        nonce: 1,
        maxPriorityFeePerGas: 1000000000,
        maxFeePerGas: 50000000000,
        gasLimit: 21000,
        to: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
        value: 2000
      },
      { common }
    ).sign(pk);

    const parsedLegacy = TransactionFactory.fromSerializedData(
      legacy.serialize(),
      { common }
    );
    const parsed1559 = TransactionFactory.fromSerializedData(
      eip1559.serialize(),
      { common }
    );

    expect(parsedLegacy.verifySignature()).toBe(true);
    expect(parsed1559.verifySignature()).toBe(true);
    expect(parsedLegacy.getSenderAddress().toString()).toBe(
      parsed1559.getSenderAddress().toString()
    );
    expect(Number(parsed1559.chainId.toString())).toBe(1);

    // Affordability cap uses maxFeePerGas (not getUpfrontCost() with 0 baseFee)
    const maxCapCost = new BigNumber(parsed1559.gasLimit.toString())
      .times(parsed1559.maxFeePerGas.toString())
      .plus(parsed1559.value.toString())
      .toFixed();
    expect(maxCapCost).toBe('1050000000002000');
    expect(
      new BigNumber(maxCapCost).gt(parsed1559.getUpfrontCost().toString())
    ).toBe(true);
  });
});
