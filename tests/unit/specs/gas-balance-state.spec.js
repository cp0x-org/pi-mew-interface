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

jest.mock(
  '@/apollo/queries/wallets/wallets.graphql',
  () => ({
    getEthBalance: {}
  }),
  { virtual: true }
);

import Vue from 'vue';
import fs from 'fs';
import path from 'path';
import { toBN } from 'web3-utils';
import Configs from '@/core/store/configs';
import { localizeCurrency } from '@/core/helpers/localization';
import { SUPPORTED_CURRENCY_CODES } from '@/core/helpers/supportedCurrencies';
import globalActions from '@/core/store/global/actions';
import globalMutations from '@/core/store/global/mutations';
import globalGetters from '@/core/store/global/getters';
import externalActions from '@/core/store/external/actions';
import customActions from '@/core/store/custom/actions';
import customMutations from '@/core/store/custom/mutations';
import walletActions from '@/core/store/wallet/actions';
import WALLET_TYPES from '@/modules/access-wallet/common/walletTypes';
import ModuleSend from '@/modules/send/ModuleSend.vue';
import ModuleTokens from '@/modules/balance/ModuleTokens.vue';
import TokenEditCustom from '@/modules/balance/components/TokenEditCustom.vue';
import MewSelect from '@/core/components/MewSelect.vue';
import AccessWalletAddressNetwork from '@/modules/access-wallet/common/components/AccessWalletAddressNetwork.vue';

const createDeferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const flushMicrotasks = () => new Promise(resolve => setImmediate(resolve));

describe('Gas quote state machine, balance refresh lifecycle, and discovery teardown', () => {
  beforeEach(() => {
    Object.keys(mockMemStore).forEach(k => delete mockMemStore[k]);
    window.localStorage.clear();
    jest.useRealTimers();
  });

  const makeGlobalStoreHarness = (
    chainID = 1,
    web3Obj = null,
    gasPriceMultiplier = 1
  ) => {
    const state = {
      baseGasPrice: '41000000000',
      gasPriceType: 'economy',
      gasLimitWarning: 100,
      localContracts: {},
      eip1559: {
        baseFeePerGas: '0',
        maxPriorityFeePerGas: '0'
      },
      gasQuoteEpoch: 0,
      gasQuoteChainId: null,
      gasQuoteMode: null
    };
    const rootState = {
      wallet: {
        web3: web3Obj
      }
    };
    let currentChainId = chainID;
    const getters = {
      get network() {
        return {
          type: {
            name: currentChainId === 1 ? 'ETH' : 'POL',
            chainID: currentChainId,
            gasPriceMultiplier
          }
        };
      },
      get isEIP1559SupportedNetwork() {
        return globalGetters.isEIP1559SupportedNetwork(state);
      },
      get hasValidGasQuote() {
        return globalGetters.hasValidGasQuote(state, getters);
      },
      get gasFeeMarketInfo() {
        return globalGetters.gasFeeMarketInfo(state);
      },
      get gasPrice() {
        return globalGetters.gasPrice(state, getters);
      }
    };
    const rootGetters = {
      get 'global/network'() {
        return getters.network;
      }
    };
    const commit = (type, payload) => {
      if (globalMutations[type]) {
        globalMutations[type](state, payload);
      }
    };
    const dispatch = (action, payload) => {
      return Promise.resolve(
        globalActions[action](
          { state, rootState, getters, rootGetters, commit, dispatch },
          payload
        )
      );
    };
    return {
      state,
      rootState,
      getters,
      rootGetters,
      commit,
      dispatch,
      setChainId: id => {
        currentChainId = id;
      }
    };
  };

  test('rejects superseded legacy gas quote after mode switches to EIP-1559 on the same provider', async () => {
    const req1 = createDeferred();
    const req2 = createDeferred();
    let calls = 0;
    const web3Mock = {
      currentProvider: {},
      eth: {
        getGasPrice: jest.fn(() => {
          calls += 1;
          return calls === 1 ? req1.promise : req2.promise;
        })
      }
    };
    const h = makeGlobalStoreHarness(1, web3Mock);

    // 1. Legacy quote starts while baseFeePerGas === '0'
    const p1 = h.dispatch('updateGasPrice');

    // 2. Block header discovers EIP-1559 base fee and starts new quote
    await h.dispatch('setBaseFeePerGas', toBN('15000000000'));
    const p2 = h.dispatch('updateGasPrice');

    // 3. Earlier legacy response finishes first -> must NOT write baseGasPrice or mark quote ready
    req1.resolve('99000000000');
    const r1 = await p1;
    expect(r1.stale).toBe(true);
    expect(h.state.baseGasPrice).toBe('41000000000');
    expect(h.getters.hasValidGasQuote).toBe(false);

    // 4. Current EIP-1559 response finishes -> updates priority fee and marks quote ready
    req2.resolve('20000000000');
    const r2 = await p2;
    expect(r2.stale).toBe(false);
    expect(h.state.eip1559.maxPriorityFeePerGas).toBe('5000000000');
    expect(h.getters.hasValidGasQuote).toBe(true);
    expect(h.state.gasQuoteMode).toBe('eip1559');
  });

  test('uses direct eth_maxPriorityFeePerGas on EIP-1559 when supported and falls back conservatively on rising or falling baseFee', async () => {
    // 1. Direct eth_maxPriorityFeePerGas (block-independent)
    const directWeb3 = {
      currentProvider: {
        request: jest.fn(({ method }) => {
          if (method === 'eth_maxPriorityFeePerGas') {
            return Promise.resolve('0x77359400'); // 2 gwei
          }
          return Promise.reject(new Error(`Unexpected ${method}`));
        })
      },
      eth: { getGasPrice: jest.fn() }
    };
    const hDirect = makeGlobalStoreHarness(1, directWeb3);
    await hDirect.dispatch('setBaseFeePerGas', toBN('100000000000'));
    await hDirect.dispatch('updateGasPrice');
    expect(hDirect.getters.hasValidGasQuote).toBe(true);
    expect(hDirect.state.eip1559.maxPriorityFeePerGas).toBe('2000000000');

    // 2. Fallback when RPC does not support eth_maxPriorityFeePerGas (-32601),
    // AND baseFee RISES 100 -> 110 gwei while RPC returns 112 gwei for the newer block.
    // Must conservatively compute 112 - max(100, 110) = 2 gwei (NOT inflated 12 gwei!),
    // even if the follow-up refresh fails.
    const reqRise = createDeferred();
    let gasCalls = 0;
    const riseWeb3 = {
      currentProvider: {
        request: jest.fn(({ method }) => {
          if (method === 'eth_maxPriorityFeePerGas') {
            const err = new Error('Method not found');
            err.code = -32601;
            return Promise.reject(err);
          }
          gasCalls += 1;
          if (gasCalls === 1) return reqRise.promise;
          return Promise.reject(new Error('follow-up RPC down'));
        })
      },
      eth: { getGasPrice: jest.fn() }
    };
    const hRise = makeGlobalStoreHarness(1, riseWeb3);
    await hRise.dispatch('setBaseFeePerGas', toBN('100000000000')); // 100 gwei
    const pRise = hRise.dispatch('updateGasPrice');
    await hRise.dispatch('setBaseFeePerGas', toBN('110000000000')); // rises to 110 gwei
    const pCoalesced = hRise.dispatch('updateGasPrice');
    expect(pRise).toBe(pCoalesced);

    reqRise.resolve('0x1a13b86000'); // 112 gwei hex
    const rRise = await pRise;
    expect(rRise.stale).toBe(false);
    expect(hRise.getters.hasValidGasQuote).toBe(true);
    expect(hRise.state.eip1559.maxPriorityFeePerGas).toBe('2000000000');
    await flushMicrotasks();

    // 3. Base fee DROPS 100 -> 90 gwei while RPC returns 102 gwei from old block:
    // 102 - max(100, 90) = 2 gwei (NOT inflated 12 gwei!).
    const reqDrop = createDeferred();
    const reqFollow = createDeferred();
    let dropCalls = 0;
    const dropWeb3 = {
      currentProvider: {},
      eth: {
        getGasPrice: jest.fn(() => {
          dropCalls += 1;
          return dropCalls === 1 ? reqDrop.promise : reqFollow.promise;
        })
      }
    };
    const hDrop = makeGlobalStoreHarness(1, dropWeb3);
    await hDrop.dispatch('setBaseFeePerGas', toBN('100000000000'));
    const pDrop = hDrop.dispatch('updateGasPrice');
    await hDrop.dispatch('setBaseFeePerGas', toBN('90000000000'));
    reqDrop.resolve('102000000000');
    await pDrop;
    expect(hDrop.state.eip1559.maxPriorityFeePerGas).toBe('2000000000');
    await flushMicrotasks();
    reqFollow.resolve('91500000000');
    await flushMicrotasks();
    await flushMicrotasks();
    expect(hDrop.state.eip1559.maxPriorityFeePerGas).toBe('1500000000');
  });

  test('applies fractional gasPriceMultiplier (1.7) identically on direct and fallback EIP-1559 paths, handles EIP-1193 4200, and does not mask outages', async () => {
    // 1. Direct eth_maxPriorityFeePerGas on Polygon (multiplier 1.7): 2 gwei * 1.7 = exact 3.4 gwei
    const directPoly = {
      currentProvider: {
        request: jest.fn(({ method }) => {
          if (method === 'eth_maxPriorityFeePerGas') {
            return Promise.resolve('0x77359400'); // 2,000,000,000 wei
          }
          return Promise.reject(new Error(`Unexpected ${method}`));
        })
      },
      eth: { getGasPrice: jest.fn() }
    };
    const hDirect = makeGlobalStoreHarness(137, directPoly, 1.7);
    await hDirect.dispatch('setBaseFeePerGas', toBN('100000000000')); // 100 gwei
    await hDirect.dispatch('updateGasPrice');
    expect(hDirect.state.eip1559.maxPriorityFeePerGas).toBe('3400000000');

    // 2. Fallback via EIP-1193 code 4200 with 102 gwei gasPrice at 100 gwei baseFee:
    // (102 - 100) * 1.7 = exact 3.4 gwei (NOT 73.4 gwei!)
    const fallback4200 = {
      currentProvider: {
        request: jest.fn(({ method }) => {
          if (method === 'eth_maxPriorityFeePerGas') {
            const err = new Error(
              'The Provider does not support the requested method.'
            );
            err.code = 4200;
            return Promise.reject(err);
          }
          if (method === 'eth_gasPrice') {
            return Promise.resolve('0x' + (102000000000).toString(16)); // 102,000,000,000 wei
          }
          return Promise.reject(new Error(`Unexpected ${method}`));
        })
      },
      eth: { getGasPrice: jest.fn() }
    };
    const hFallback = makeGlobalStoreHarness(137, fallback4200, 1.7);
    await hFallback.dispatch('setBaseFeePerGas', toBN('100000000000'));
    await hFallback.dispatch('updateGasPrice');
    expect(hFallback.state.eip1559.maxPriorityFeePerGas).toBe('3400000000');
    expect(hFallback.getters.hasValidGasQuote).toBe(true);

    // 2b. EIP-1474 code -32004 falls back regardless of English wording
    const fallback32004 = {
      currentProvider: {
        request: jest.fn(({ method }) => {
          if (method === 'eth_maxPriorityFeePerGas') {
            const err = new Error('Not implemented');
            err.code = -32004;
            return Promise.reject(err);
          }
          if (method === 'eth_gasPrice') {
            return Promise.resolve('0x' + (102000000000).toString(16));
          }
          return Promise.reject(new Error(`Unexpected ${method}`));
        })
      },
      eth: { getGasPrice: jest.fn() }
    };
    const h32004 = makeGlobalStoreHarness(137, fallback32004, 1.7);
    await h32004.dispatch('setBaseFeePerGas', toBN('100000000000'));
    await h32004.dispatch('updateGasPrice');
    expect(h32004.state.eip1559.maxPriorityFeePerGas).toBe('3400000000');
    expect(h32004.getters.hasValidGasQuote).toBe(true);

    // 3. Generic outage (-32000: upstream not available) must NOT fall back to eth_gasPrice
    const outageProv = {
      currentProvider: {
        request: jest.fn(({ method }) => {
          if (method === 'eth_maxPriorityFeePerGas') {
            const err = new Error('upstream not available');
            err.code = -32000;
            return Promise.reject(err);
          }
          return Promise.resolve('0x17bf5b7c00');
        })
      },
      eth: { getGasPrice: jest.fn() }
    };
    const hOutage = makeGlobalStoreHarness(137, outageProv, 1.7);
    await hOutage.dispatch('setBaseFeePerGas', toBN('100000000000'));
    await expect(hOutage.dispatch('updateGasPrice')).rejects.toThrow(
      /upstream not available/i
    );
    expect(outageProv.currentProvider.request).toHaveBeenCalledTimes(1);
    expect(hOutage.getters.hasValidGasQuote).toBe(false);
  });

  test('rejects malformed raw eth_gasPrice values via provider.request (0x, whitespace, ff, null) while accepting 0x0', async () => {
    let nextVal = null;
    const web3Mock = {
      currentProvider: {
        request: jest.fn(() => Promise.resolve(nextVal))
      },
      eth: {
        getGasPrice: jest.fn()
      }
    };
    const h = makeGlobalStoreHarness(137, web3Mock);

    for (const bad of [null, undefined, '', '   ', '0x', 'ff']) {
      nextVal = bad;
      await expect(h.dispatch('updateGasPrice')).rejects.toThrow(
        /missing|invalid/i
      );
      expect(h.getters.hasValidGasQuote).toBe(false);
    }

    nextVal = '0x0';
    const okZero = await h.dispatch('updateGasPrice');
    expect(okZero.stale).toBe(false);
    expect(h.getters.hasValidGasQuote).toBe(true);
    expect(h.state.baseGasPrice).toBe('0');
    expect(web3Mock.eth.getGasPrice).not.toHaveBeenCalled();
  });

  test('setImportedState applies only allowlisted preferences without touching active network, provider, or volatile gas quote state', async () => {
    const h = makeGlobalStoreHarness(137, {
      currentProvider: {},
      eth: { getGasPrice: jest.fn() }
    });
    h.state.preferredCurrency = 'USD';
    h.state.darkMode = false;
    h.state.gasQuoteChainId = 137;
    h.state.gasQuoteMode = 'legacy';
    h.state.eip1559.baseFeePerGas = '20000000000';

    await expect(h.dispatch('setImportedState', null)).rejects.toThrow(
      /invalid settings/i
    );

    await h.dispatch('setImportedState', {
      preferredCurrency: 'EUR',
      darkMode: true,
      gasPriceType: 'bogus_tier',
      localContracts: null,
      gasLimitWarning: 'not-a-number',
      currentNetwork: { type: { name: 'OBSOLETE_CHAIN' } },
      gasQuoteChainId: 1,
      gasQuoteMode: 'eip1559',
      gasQuoteEpoch: 99,
      eip1559: {
        baseFeePerGas: '999',
        maxPriorityFeePerGas: '999'
      }
    });

    // Safe preferences imported; invalid types ignored
    expect(h.state.preferredCurrency).toBe('EUR');
    expect(h.state.darkMode).toBe(true);
    expect(h.state.gasPriceType).toBe('economy');
    expect(h.state.localContracts).toEqual({});
    expect(h.state.gasLimitWarning).toBe(100);
    // Active network and live gas state untouched by settings import
    expect(h.getters.network.type.chainID).toBe(137);
    expect(h.state.gasQuoteChainId).toBe(137);
    expect(h.state.gasQuoteMode).toBe('legacy');
    expect(h.state.eip1559.baseFeePerGas).toBe('20000000000');
  });

  test('setImportedState and INIT_STORE validate scalar preferences, normalize padded currencies, ignore localContracts, and reject empty imports', async () => {
    // Parity check: SUPPORTED_CURRENCY_CODES matches currencyList.js
    const currencyListSrc = fs.readFileSync(
      path.resolve(
        __dirname,
        '../../../src/modules/settings/components/currencyList.js'
      ),
      'utf8'
    );
    const listCodes = Array.from(
      currencyListSrc.matchAll(/name:\s*'([A-Z0-9]+)'/g)
    ).map(m => m[1]);
    expect(new Set(listCodes)).toEqual(SUPPORTED_CURRENCY_CODES);

    const existingContract = {
      name: 'Existing Token',
      address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      abi: JSON.stringify([
        { type: 'function', name: 'totalSupply', inputs: [], outputs: [] }
      ])
    };
    const h = makeGlobalStoreHarness(1, {
      currentProvider: {},
      eth: { getGasPrice: jest.fn() }
    });
    h.state.preferredCurrency = 'USD';
    h.state.locale = 'en_US';
    h.state.localContracts = { ETH: [existingContract] };

    // Only obsolete network, only localContracts, or only invalid values -> rejects without mutating store
    await expect(
      h.dispatch('setImportedState', {
        currentNetwork: { type: { name: 'OBSOLETE_CHAIN' } }
      })
    ).rejects.toThrow(/no supported settings/i);
    await expect(
      h.dispatch('setImportedState', {
        localContracts: { ETH: 'invalid' }
      })
    ).rejects.toThrow(/no supported settings/i);
    await expect(
      h.dispatch('setImportedState', {
        preferredCurrency: 'USDT',
        locale: 'xx_XX'
      })
    ).rejects.toThrow(/no supported settings/i);
    expect(h.state.preferredCurrency).toBe('USD');
    expect(h.state.locale).toBe('en_US');
    expect(h.state.localContracts).toEqual({ ETH: [existingContract] });

    // Mixed payload: unsupported currency USDT and localContracts are ignored; saved contracts preserved
    await h.dispatch('setImportedState', {
      darkMode: true,
      preferredCurrency: 'USDT',
      localContracts: {}
    });
    expect(h.state.darkMode).toBe(true);
    expect(h.state.preferredCurrency).toBe('USD');
    expect(h.state.localContracts).toEqual({ ETH: [existingContract] });

    // Whitespace-padded valid currency and locale normalize cleanly on import
    await h.dispatch('setImportedState', {
      preferredCurrency: ' EUR ',
      locale: ' ru_RU '
    });
    expect(h.state.preferredCurrency).toBe('EUR');
    expect(h.state.locale).toBe('ru_RU');
    expect(() =>
      localizeCurrency({ currency: h.state.preferredCurrency, number: '1.25' })
    ).not.toThrow();

    // INIT_STORE normalizes whitespace-padded persisted currency/locale and resets invalid values
    const restoredPadded = {
      currentNetwork: null,
      preferredCurrency: 'USD',
      locale: 'en_US',
      gasPriceType: 'economy',
      eip1559: { baseFeePerGas: '0', maxPriorityFeePerGas: '0' }
    };
    mockMemStore[Configs.LOCAL_STORAGE_KEYS.global] = {
      stateVersion: Configs.VERSION.global,
      preferredCurrency: ' EUR ',
      locale: ' ru_RU ',
      gasPriceType: 'invalid_tier',
      currentNetwork: { type: { name: 'ETH' } }
    };
    globalMutations.INIT_STORE(restoredPadded);
    expect(restoredPadded.preferredCurrency).toBe('EUR');
    expect(restoredPadded.locale).toBe('ru_RU');
    expect(restoredPadded.gasPriceType).toBe('economy');
    expect(() =>
      localizeCurrency({
        currency: restoredPadded.preferredCurrency,
        number: '1.25'
      })
    ).not.toThrow();

    const restoredInvalid = {
      currentNetwork: null,
      preferredCurrency: 'USD',
      locale: 'en_US',
      gasPriceType: 'economy',
      eip1559: { baseFeePerGas: '0', maxPriorityFeePerGas: '0' }
    };
    mockMemStore[Configs.LOCAL_STORAGE_KEYS.global] = {
      stateVersion: Configs.VERSION.global,
      preferredCurrency: 'USDT',
      locale: 'fr_FR',
      currentNetwork: { type: { name: 'ETH' } }
    };
    globalMutations.INIT_STORE(restoredInvalid);
    expect(restoredInvalid.preferredCurrency).toBe('USD');
    expect(restoredInvalid.locale).toBe('en_US');
  });

  test('updateGasPrice rejects on RPC failure or blocked provider instead of resolving silently', async () => {
    const failingWeb3 = {
      currentProvider: {},
      eth: {
        getGasPrice: jest.fn(() => Promise.reject(new Error('RPC 503')))
      }
    };
    const h = makeGlobalStoreHarness(1, failingWeb3);
    await expect(h.dispatch('updateGasPrice')).rejects.toThrow(/RPC 503/);
    expect(h.getters.hasValidGasQuote).toBe(false);

    h.rootState.wallet.web3 = {
      currentProvider: { isBlocked: true },
      eth: { getGasPrice: jest.fn() }
    };
    await expect(h.dispatch('updateGasPrice')).rejects.toThrow(/unavailable/i);
  });

  test('ModuleSend disables Next, invalidates sendTx gas price on unquoted switch, and syncs on base-fee updates', () => {
    const setLocalGasPrice = jest.fn();
    const vm = {
      hasValidGasQuote: false,
      balanceStatus: 'loaded',
      balanceInETH: '5',
      gasPrice: '41000000000',
      localGasPrice: '41000000000',
      gasLimit: '21000',
      isValidGasLimit: true,
      isValidAmount: true,
      allValidInputs: true,
      isSelectedCurrencyLoaded: true,
      gasEstimationIsReady: true,
      data: '0x',
      feeError: '',
      sendTx: { setLocalGasPrice },
      syncGasPriceToHandler: ModuleSend.methods.syncGasPriceToHandler
    };

    // Unquoted chain after switch: sync resets BOTH localGasPrice and sendTx price
    vm.syncGasPriceToHandler();
    expect(vm.localGasPrice).toBe('0');
    expect(setLocalGasPrice).toHaveBeenCalledWith('0');
    expect(ModuleSend.computed.actualGasPrice.call(vm).toString()).toBe('0');
    expect(ModuleSend.computed.txFeeIsReady.call(vm)).toBe(false);
    expect(ModuleSend.computed.isDisabledNextBtn.call(vm)).toBe(true);

    // Valid quote arrives and later updates on new EIP-1559 base fee
    vm.hasValidGasQuote = true;
    vm.gasPrice = '30000000000';
    vm.syncGasPriceToHandler();
    expect(vm.localGasPrice).toBe('30000000000');
    expect(setLocalGasPrice).toHaveBeenLastCalledWith('30000000000');
    expect(ModuleSend.computed.actualGasPrice.call(vm).toString()).toBe(
      '30000000000'
    );
    expect(ModuleSend.computed.isDisabledNextBtn.call(vm)).toBe(false);
  });

  const makeBalanceHarness = ({
    chainID = 1,
    address = '0x1111111111111111111111111111111111111111',
    web3Obj
  }) => {
    const walletState = {
      address,
      web3: web3Obj,
      identifier: 'priv_key',
      balance: '0',
      tokens: [],
      balanceStatus: 'loading',
      balanceError: '',
      loadingWalletInfo: true
    };
    let currentChainId = chainID;
    const rootState = { wallet: walletState };
    const rootGetters = {
      get 'global/network'() {
        return {
          type: {
            name: currentChainId === 1 ? 'ETH' : 'MATIC',
            chainID: currentChainId,
            balanceApi: ''
          },
          url: 'https://rpc.test'
        };
      }
    };
    const getters = {
      contractToToken: contract => ({
        contract,
        symbol: 'ETH',
        name: 'Ethereum',
        decimals: 18,
        price: 0,
        pricef: '0'
      })
    };
    const commit = (type, payload) => {
      if (type === 'wallet/SET_BALANCE') walletState.balance = payload;
      if (type === 'wallet/SET_TOKENS') walletState.tokens = payload;
      if (type === 'wallet/SET_LOADING_WALLET_INFO')
        walletState.loadingWalletInfo = payload;
      if (type === 'wallet/SET_BALANCE_STATUS') {
        walletState.balanceStatus = payload.status;
        walletState.balanceError = payload.error || '';
      }
    };
    const dispatch = (action, payload) => {
      if (action === 'wallet/setTokens') {
        walletState.tokens = payload;
        return Promise.resolve();
      }
      if (action === 'wallet/setAccountBalance') {
        walletState.balance = payload.toString();
        return Promise.resolve();
      }
      if (action === 'external/setTokenAndEthBalance') {
        return Promise.resolve(
          externalActions.setTokenAndEthBalance(
            { rootGetters, getters, dispatch, commit, rootState },
            payload
          )
        );
      }
      return Promise.resolve();
    };
    return {
      walletState,
      rootState,
      setChainId: id => {
        currentChainId = id;
      },
      triggerBalance: payload =>
        externalActions.setTokenAndEthBalance(
          { rootGetters, getters, dispatch, commit, rootState },
          payload
        )
    };
  };

  test('runs a trailing balance refresh instead of dropping refreshes that arrive while a pre-tx read is in flight', async () => {
    const preTx = createDeferred();
    const postTx = createDeferred();
    let calls = 0;
    const web3Mock = {
      eth: {
        currentProvider: { effectiveUrl: 'https://rpc.test', isBlocked: false },
        getBalance: jest.fn(() => {
          calls += 1;
          return calls === 1 ? preTx.promise : postTx.promise;
        })
      }
    };
    const h = makeBalanceHarness({ web3Obj: web3Mock });

    const first = h.triggerBalance();
    // Second non-force call arrives while first is still pending -> schedules trailing refresh
    h.triggerBalance();
    expect(web3Mock.eth.getBalance).toHaveBeenCalledTimes(1);

    // Pre-tx read completes with old balance -> automatically dispatches trailing refresh
    preTx.resolve('1000000000000000000');
    await first;
    await flushMicrotasks();
    expect(web3Mock.eth.getBalance).toHaveBeenCalledTimes(2);

    postTx.resolve('500000000000000000');
    await flushMicrotasks();
    await flushMicrotasks();
    expect(h.walletState.balance).toBe('500000000000000000');
    expect(h.walletState.balanceStatus).toBe('loaded');
  });

  test('force refresh immediately supersedes an in-flight pre-tx read and ignores its stale resolution', async () => {
    const slowPreTx = createDeferred();
    const fastPostTx = createDeferred();
    let calls = 0;
    const web3Mock = {
      eth: {
        currentProvider: { effectiveUrl: 'https://rpc.test', isBlocked: false },
        getBalance: jest.fn(() => {
          calls += 1;
          return calls === 1 ? slowPreTx.promise : fastPostTx.promise;
        })
      }
    };
    const h = makeBalanceHarness({ web3Obj: web3Mock });

    const p1 = h.triggerBalance();
    const p2 = h.triggerBalance({ force: true });
    expect(web3Mock.eth.getBalance).toHaveBeenCalledTimes(2);

    fastPostTx.resolve('3000000000000000000');
    await p2;
    expect(h.walletState.balance).toBe('3000000000000000000');
    expect(h.walletState.balanceStatus).toBe('loaded');

    // Stale pre-tx read resolves later -> must NOT overwrite post-tx balance
    slowPreTx.resolve('9000000000000000000');
    await p1;
    expect(h.walletState.balance).toBe('3000000000000000000');
  });

  test('bounds hung balance requests with a timeout and allows subsequent refreshes to succeed', async () => {
    let calls = 0;
    const web3Mock = {
      eth: {
        currentProvider: { effectiveUrl: 'https://rpc.test', isBlocked: false },
        getBalance: jest.fn(() => {
          calls += 1;
          if (calls === 1) {
            return new Promise(() => {}); // hung WebSocket
          }
          return Promise.resolve('2000000000000000000');
        })
      }
    };
    const h = makeBalanceHarness({ web3Obj: web3Mock });

    await h.triggerBalance({ timeoutMs: 30 });
    expect(h.walletState.balanceStatus).toBe('error');
    expect(h.walletState.balanceError).toMatch(/timed out/i);

    await h.triggerBalance();
    expect(h.walletState.balanceStatus).toBe('loaded');
    expect(h.walletState.balance).toBe('2000000000000000000');
  });

  test('ignores aborted balance rejection from a replaced provider without overwriting new chain loading state', async () => {
    const oldReq = createDeferred();
    const oldWeb3 = {
      eth: {
        currentProvider: { effectiveUrl: 'https://rpc.test', isBlocked: false },
        getBalance: jest.fn(() => oldReq.promise)
      }
    };
    const h = makeBalanceHarness({ chainID: 1, web3Obj: oldWeb3 });

    const pOld = h.triggerBalance();

    // Switch network & replace web3 with pending-verification placeholder BEFORE new balance fetch starts
    h.setChainId(137);
    h.walletState.web3 = {
      eth: {
        currentProvider: { isBlocked: true, isPendingVerification: true }
      }
    };
    h.walletState.balanceStatus = 'loading';
    h.walletState.balanceError = '';

    // Old provider aborts and rejects
    oldReq.reject(new Error('old socket closed'));
    await pOld;

    expect(h.walletState.balanceStatus).toBe('loading');
    expect(h.walletState.balanceError).toBe('');
  });

  test('ModuleSend and ModuleTokens do not present an empty/underfunded wallet when balanceStatus is error', async () => {
    const sendVm = {
      balanceStatus: 'error',
      balanceInETH: '0',
      txFeeETH: '0.001',
      hasValidGasQuote: true,
      tokensList: [],
      customTokens: [],
      hiddenTokens: [],
      getFiatValue: v => v,
      feeError: '',
      isValidGasLimit: true,
      allValidInputs: true,
      gasEstimationIsReady: true,
      data: '0x'
    };
    expect(ModuleSend.computed.showBalanceNotice.call(sendVm)).toBe(false);
    expect(ModuleSend.computed.isDisabledNextBtn.call(sendVm)).toBe(true);
    const dropdownItems = ModuleSend.computed.tokens.call(sendVm);
    expect(dropdownItems.some(i => i.text === 'Your wallet is empty.')).toBe(
      false
    );
    expect(
      dropdownItems.some(i => i.text === 'Balance unavailable from active RPC.')
    ).toBe(true);

    const tokensVm = {
      loading: false,
      balanceStatus: 'error',
      tokensList: [],
      customTokens: [
        {
          contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
          symbol: 'USDC',
          balance: '1000000',
          balancef: '1'
        }
      ],
      tokensData: [],
      hiddenTokens: [],
      formatValues: t => t
    };
    expect(ModuleTokens.computed.tokensData.call(tokensVm)).toEqual([]);
    expect(ModuleTokens.computed.hasTokens.call(tokensVm)).toBe(false);
    expect(ModuleTokens.computed.emptyWallet.call(tokensVm)).toBe(false);

    // CLEAR_CUSTOM_TOKEN_BALANCES keeps token definitions while clearing cached amounts
    // AND SET_CUSTOM_TOKEN notifies Vue 2 reactive subscribers after invalidation
    const reactiveOpts = {
      data: {
        customState: {
          tokens: {
            ETH: [
              {
                contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
                symbol: 'USDC',
                decimals: 6,
                balance: '5000000',
                balancef: '5',
                usdBalance: '5',
                usdBalancef: '5',
                balanceStatus: 'loaded'
              }
            ]
          }
        }
      },
      computed: {
        usdcBalance() {
          return this.customState.tokens.ETH[0].balancef;
        },
        usdcStatus() {
          return this.customState.tokens.ETH[0].balanceStatus;
        }
      }
    };
    const reactiveVm = new Vue(reactiveOpts);
    customMutations.CLEAR_CUSTOM_TOKEN_BALANCES(reactiveVm.customState);
    expect(reactiveVm.usdcBalance).toBe('0');
    expect(reactiveVm.usdcStatus).toBe('loading');

    // Now simulate ERC-20 refresh resolving after Vue cached the cleared zero
    const mockRootGetters = { 'global/network': { type: { name: 'ETH' } } };
    customMutations.SET_CUSTOM_TOKEN(reactiveVm.customState, {
      token: Object.assign({}, reactiveVm.customState.tokens.ETH[0], {
        balance: '8500000',
        balancef: '8.5',
        balanceStatus: 'loaded'
      }),
      rootGetters: mockRootGetters
    });
    expect(reactiveVm.usdcBalance).toBe('8.5');
    expect(reactiveVm.usdcStatus).toBe('loaded');

    // Failed ERC-20 balanceOf sets status='error'; ModuleTokens & ModuleSend show Unavailable instead of 0
    customMutations.SET_CUSTOM_TOKEN_STATUS(reactiveVm.customState, {
      contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      status: 'error',
      rootGetters: mockRootGetters
    });
    expect(reactiveVm.usdcStatus).toBe('error');
    const formattedErr = ModuleTokens.methods.formatValues.call(
      {
        getFiatValue: v => v,
        network: { type: { icon: '' } },
        hasSwap: false
      },
      reactiveVm.customState.tokens.ETH[0]
    );
    expect(formattedErr.balance[0]).toBe('Unavailable');

    // TokenEditCustom shows Loading... / Unavailable instead of 0 during refresh or error
    const editCtx = {
      network: { type: { icon: '' } },
      removeToken: jest.fn(),
      setHiddenToken: jest.fn(),
      deleteHiddenToken: jest.fn()
    };
    const editLoading = TokenEditCustom.methods.formatValues.call(editCtx, {
      contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      symbol: 'USDC',
      balancef: '0',
      balanceStatus: 'loading',
      isCustom: true,
      isHidden: false
    });
    expect(editLoading.balanceDisplay).toBe('Loading...');
    const editUninitialized = TokenEditCustom.methods.formatValues.call(
      editCtx,
      {
        contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        symbol: 'USDC',
        balancef: '0',
        isCustom: true,
        isHidden: false
      }
    );
    expect(editUninitialized.balanceDisplay).toBe('Loading...');
    const editErr = TokenEditCustom.methods.formatValues.call(editCtx, {
      contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      symbol: 'USDC',
      balancef: '0',
      balanceStatus: 'error',
      isCustom: true,
      isHidden: false
    });
    expect(editErr.balanceDisplay).toBe('Unavailable');
    const editLoaded = TokenEditCustom.methods.formatValues.call(editCtx, {
      contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      symbol: 'USDC',
      balancef: '42.5',
      balanceStatus: 'loaded',
      isCustom: true,
      isHidden: false
    });
    expect(editLoaded.balanceDisplay).toBe('42.5');

    const sendWithErrCustom = ModuleSend.computed.tokens.call({
      balanceStatus: 'loaded',
      balanceInETH: '1',
      tokensList: [],
      customTokens: reactiveVm.customState.tokens.ETH,
      hiddenTokens: [],
      getFiatValue: v => v
    });
    const customEntry = sendWithErrCustom.find(i => i.symbol === 'USDC');
    expect(customEntry.disabled).toBe(true);
    expect(customEntry.statusText).toBe('Balance unavailable');
    expect(customEntry.tokenBalance).toBe('');

    // Render MewSelect custom item slot via real Vue compiler/renderer and verify visible DOM text
    const StubbedSelect = Vue.extend(MewSelect).extend({
      components: {
        'v-select': {
          props: ['items'],
          render(h) {
            return h(
              'div',
              (this.items || []).map(item =>
                this.$scopedSlots.item ? this.$scopedSlots.item({ item }) : null
              )
            );
          }
        },
        'mew-token-container': {
          render(h) {
            return h('span');
          }
        },
        'v-text-field': {
          render(h) {
            return h('input');
          }
        }
      }
    });
    const loadingCustomEntry = ModuleSend.computed.tokens
      .call({
        balanceStatus: 'loaded',
        balanceInETH: '1',
        tokensList: [],
        customTokens: [
          {
            contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
            symbol: 'DAI',
            decimals: 18,
            balance: '0',
            balancef: '0',
            balanceStatus: 'loading'
          }
        ],
        hiddenTokens: [],
        getFiatValue: v => v
      })
      .find(i => i.symbol === 'DAI');
    const selectStub = new StubbedSelect({
      propsData: {
        isCustom: true,
        items: [customEntry, loadingCustomEntry]
      }
    }).$mount();
    await selectStub.$nextTick();
    expect(selectStub.$el.textContent).toContain('Balance unavailable');
    expect(selectStub.$el.textContent).toContain('Loading balance...');
    selectStub.$destroy();

    // Reconciling selected custom token clears stale selection when live custom token fails/loads
    const nativeEth = {
      contract: '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      symbol: 'ETH',
      decimals: 18
    };
    const setCurrencySpy = jest.fn();
    const reconcileVm = {
      selectedCurrency: {
        contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        symbol: 'USDC',
        balance: '5000000',
        balancef: '5',
        balanceStatus: 'loaded'
      },
      isFromNetworkCurrency: false,
      balanceStatus: 'loaded',
      tokensList: [nativeEth],
      customTokens: reactiveVm.customState.tokens.ETH,
      sendTx: { setCurrency: setCurrencySpy }
    };
    expect(ModuleSend.computed.isSelectedCurrencyLoaded.call(reconcileVm)).toBe(
      false
    );
    ModuleSend.methods.reconcileSelectedCustomToken.call(
      reconcileVm,
      reactiveVm.customState.tokens.ETH
    );
    expect(reconcileVm.selectedCurrency).toBe(nativeEth);
    expect(setCurrencySpy).toHaveBeenCalledWith(nativeEth);

    // Positive control: once loaded with 0 tokens, emptyWallet is true
    tokensVm.balanceStatus = 'loaded';
    tokensVm.customTokens = [];
    expect(ModuleTokens.computed.emptyWallet.call(tokensVm)).toBe(true);
  });

  test('injected wallet chain mismatch immediately hides previous-chain balance and confirms via eth_chainId', async () => {
    // Case A: stale provider.chainId property, live eth_chainId confirms new chain -> loads new balance
    const confirmDeferred = createDeferred();
    const web3Recover = {
      eth: {
        currentProvider: {
          chainId: '0x1', // stale property after switch to Polygon (137 = 0x89)
          request: jest.fn(() => confirmDeferred.promise)
        },
        getBalance: jest.fn(() => Promise.resolve('7000000000000000000'))
      }
    };
    const hA = makeBalanceHarness({ chainID: 137, web3Obj: web3Recover });
    hA.walletState.identifier = WALLET_TYPES.WEB3_WALLET;
    hA.walletState.balance = '99000000000000000000';
    hA.walletState.balanceStatus = 'loaded';
    hA.walletState.loadingWalletInfo = false;

    const pA = hA.triggerBalance();
    // Immediately invalidated before async eth_chainId resolves
    expect(hA.walletState.balance).toBe('0');
    expect(hA.walletState.balanceStatus).toBe('loading');
    expect(hA.walletState.loadingWalletInfo).toBe(true);

    confirmDeferred.resolve('0x89');
    await pA;
    expect(hA.walletState.balanceStatus).toBe('loaded');
    expect(hA.walletState.balance).toBe('7000000000000000000');

    // Case B: injected wallet truly remains on wrong chain -> transitions to error (never stale loaded)
    const web3Wrong = {
      eth: {
        currentProvider: {
          chainId: '0x1',
          request: jest.fn(() => Promise.resolve('0x1'))
        },
        getBalance: jest.fn()
      }
    };
    const hB = makeBalanceHarness({ chainID: 137, web3Obj: web3Wrong });
    hB.walletState.identifier = WALLET_TYPES.WEB3_WALLET;
    hB.walletState.balance = '50000000000000000000';
    hB.walletState.balanceStatus = 'loaded';

    await hB.triggerBalance();
    expect(hB.walletState.balance).toBe('0');
    expect(hB.walletState.balanceStatus).toBe('error');
    expect(web3Wrong.eth.getBalance).not.toHaveBeenCalled();
  });

  test('balance fetch respects HttpProvider fallback read budget instead of expiring prematurely', async () => {
    jest.useFakeTimers();
    const delayedBalance = createDeferred();
    const web3Mock = {
      eth: {
        currentProvider: {
          effectiveUrl: 'https://rpc.test',
          isBlocked: false,
          getMaxReadTimeoutMs: () => 69000 // 3 endpoints
        },
        getBalance: jest.fn(() => delayedBalance.promise)
      }
    };
    const h = makeBalanceHarness({ web3Obj: web3Mock });

    const p = h.triggerBalance();
    // Advance past old hardcoded 20s limit (simulating 2 slow primaries before 3rd fallback replies)
    jest.advanceTimersByTime(35000);
    delayedBalance.resolve('4000000000000000000');
    await p;

    expect(h.walletState.balanceStatus).toBe('loaded');
    expect(h.walletState.balance).toBe('4000000000000000000');
    jest.useRealTimers();
  });

  test('updateCustomTokenBalances prevents stale earlier ERC-20 reads from overwriting newer balances', async () => {
    const oldCall = createDeferred();
    const newCall = createDeferred();
    let callIdx = 0;
    const savedTokens = [];
    const tokenAddr = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
    const mockWeb3 = {
      currentProvider: { isBlocked: false },
      eth: {
        Contract: jest.fn().mockImplementation(() => ({
          methods: {
            balanceOf: () => ({
              call: () => {
                callIdx += 1;
                return callIdx === 1 ? oldCall.promise : newCall.promise;
              }
            })
          }
        }))
      }
    };
    const ctx = {
      getters: {
        hasCustom: true,
        customTokens: [{ contract: tokenAddr, decimals: 6, symbol: 'USDC' }]
      },
      rootState: {
        wallet: {
          web3: mockWeb3,
          address: '0x1111111111111111111111111111111111111111'
        }
      },
      rootGetters: {
        'global/network': { type: { chainID: 1 } }
      },
      dispatch: jest.fn((action, payload) => {
        if (action === 'setCustomToken') savedTokens.push(payload.balance);
        return Promise.resolve();
      })
    };

    const pOld = customActions.updateCustomTokenBalances(ctx);
    const pNew = customActions.updateCustomTokenBalances(ctx);

    newCall.resolve('123000000');
    await pNew;
    expect(savedTokens).toEqual(['123000000']);

    oldCall.resolve('999000000');
    await pOld;
    expect(savedTokens).toEqual(['123000000']);
  });

  test('wallet/setWeb3Instance resets fee context on injected and successful preserveOnFailure swaps, preserving on rollback', async () => {
    const origFetch = global.fetch;
    try {
      // 1. Injected wallet activation clears balance and resets fee context
      const injectedDispatches = [];
      const injectedCommits = [];
      const mockInjectedProv = {
        request: jest.fn(() => Promise.resolve('0x1'))
      };
      const injRes = await walletActions.setWeb3Instance(
        {
          commit: (t, p) => injectedCommits.push([t, p]),
          dispatch: a => {
            injectedDispatches.push(a);
            return Promise.resolve();
          },
          state: {
            isOfflineApp: false,
            identifier: WALLET_TYPES.WEB3_WALLET,
            web3: null,
            address: '0x1111111111111111111111111111111111111111'
          },
          rootState: {
            external: { selectedEIP6963Provider: mockInjectedProv },
            global: { currentNetwork: { url: 'https://rpc.test', port: 443 } }
          },
          rootGetters: {
            'global/network': {
              url: 'https://rpc.test',
              type: { name: 'ETH', chainID: 1 }
            }
          }
        },
        mockInjectedProv
      );
      expect(injRes.ok).toBe(true);
      expect(injectedDispatches).toContain('global/invalidateGasQuote');
      expect(injectedDispatches).toContain('global/setBaseFeePerGas');
      expect(injectedDispatches).toContain('global/setMaxPriorityFeePerGas');

      // 2. preserveOnFailure rollback does NOT reset fee context
      global.fetch = jest.fn(() => Promise.reject(new Error('RPC down')));
      const rollbackDispatches = [];
      const prevWeb3 = { __mewOwned: true, currentProvider: {} };
      const failRes = await walletActions.setWeb3Instance(
        {
          commit: jest.fn(),
          dispatch: a => {
            rollbackDispatches.push(a);
            return Promise.resolve();
          },
          state: {
            isOfflineApp: false,
            identifier: WALLET_TYPES.PRIV_KEY,
            web3: prevWeb3,
            address: '0x1111111111111111111111111111111111111111'
          },
          rootState: {
            external: {},
            global: {
              currentNetwork: {
                url: 'https://rpc.test',
                port: 443,
                username: '',
                password: ''
              }
            }
          },
          rootGetters: {
            'global/network': {
              url: 'https://rpc.test',
              service: 'test',
              type: { name: 'ETH', chainID: 1 }
            }
          }
        },
        { preserveOnFailure: true }
      );
      expect(failRes.ok).toBe(false);
      expect(rollbackDispatches).not.toContain('global/invalidateGasQuote');

      // 3. preserveOnFailure success resets fee context before activating replacement
      global.fetch = jest.fn((url, init) => {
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
      const swapDispatches = [];
      const okRes = await walletActions.setWeb3Instance(
        {
          commit: jest.fn(),
          dispatch: a => {
            swapDispatches.push(a);
            return Promise.resolve();
          },
          state: {
            isOfflineApp: false,
            identifier: WALLET_TYPES.PRIV_KEY,
            web3: prevWeb3,
            address: '0x1111111111111111111111111111111111111111'
          },
          rootState: {
            external: {},
            global: {
              currentNetwork: {
                url: 'https://rpc.test',
                port: 443,
                username: '',
                password: ''
              }
            }
          },
          rootGetters: {
            'global/network': {
              url: 'https://rpc.test',
              service: 'test',
              type: { name: 'ETH', chainID: 1 }
            }
          }
        },
        { preserveOnFailure: true }
      );
      expect(okRes.ok).toBe(true);
      expect(swapDispatches).toContain('global/invalidateGasQuote');
    } finally {
      global.fetch = origFetch;
    }
  });

  test('AccessWalletAddressNetwork.resetBrokenCustomRpc skips changeHandler if component is destroyed during setWeb3Instance', async () => {
    const deferred = createDeferred();
    const changeHandler = jest.fn();
    const vm = {
      loadEpoch: 0,
      isComponentDestroyed: false,
      isOfflineApp: false,
      rpcWarning: 'bad rpc',
      activeWeb3: null,
      network: { type: { chainID: 1 } },
      $store: {
        state: { wallet: { identifier: '' } },
        dispatch: jest.fn(() => deferred.promise)
      },
      teardownActiveWeb3: jest.fn(),
      changeHandler
    };

    const resetPromise =
      AccessWalletAddressNetwork.methods.resetBrokenCustomRpc.call(vm);

    // Modal closes while setWeb3Instance is awaiting verification
    AccessWalletAddressNetwork.beforeDestroy.call(vm);
    deferred.resolve({ ok: true });
    await resetPromise;

    expect(vm.isComponentDestroyed).toBe(true);
    expect(changeHandler).not.toHaveBeenCalled();
  });
});
