import BigNumber from 'bignumber.js';
import { toBN } from 'web3-utils';
import matchNetwork from '@/core/helpers/matchNetwork';
import { toBNSafe } from '@/core/helpers/numberFormatHelper';
import { sanitizeImportedState } from './mutations';

const DEFAULT_GAS_QUOTE_TIMEOUT_MS = 20000;
const STRICT_DEC_RE = /^\d+$/;
const STRICT_HEX_RE = /^0x[0-9a-fA-F]+$/;

let quoteContextEpoch = 0;
let inFlightGasQuote = null;

const applyGasMultiplier = (weiBN, multiplier) => {
  const factor = Number(multiplier);
  if (!Number.isFinite(factor) || factor <= 0 || factor === 1) {
    return weiBN;
  }
  return toBN(
    new BigNumber(weiBN.toString())
      .times(new BigNumber(String(multiplier)))
      .integerValue(BigNumber.ROUND_CEIL)
      .toFixed(0)
  );
};

const isUnsupportedRpcMethodError = err => {
  if (!err) return false;
  const code = typeof err.code === 'number' ? err.code : null;
  if (code === -32601 || code === 4200 || code === -32004) return true;
  if (code !== null) return false;
  const msg = String(err.message || err).toLowerCase();
  return (
    msg.includes('method not found') ||
    msg.includes('unsupported method') ||
    msg.includes('method is not supported') ||
    msg.includes('does not support the requested method') ||
    (msg.includes('method') &&
      (msg.includes('does not exist') ||
        msg.includes('not available') ||
        msg.includes('not supported')))
  );
};

const parseStrictGasPrice = (value, requireHex) => {
  if (value === null || value === undefined) {
    throw new Error('RPC returned missing gas price');
  }
  if (requireHex) {
    if (typeof value === 'string' && STRICT_HEX_RE.test(value)) {
      return toBN(value);
    }
    throw new Error('RPC returned invalid hex gas price quantity');
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error('RPC returned invalid numeric gas price');
    }
    return toBN(String(value));
  }
  if (typeof value === 'string') {
    if (STRICT_DEC_RE.test(value) || STRICT_HEX_RE.test(value)) {
      return toBN(value);
    }
  }
  throw new Error('RPC returned invalid gas price');
};

const bumpQuoteContext = () => {
  quoteContextEpoch += 1;
  inFlightGasQuote = null;
};

const setOnlineStatus = function ({ commit, dispatch }, val) {
  if (val) dispatch('wallet/setWeb3Instance', null, { root: true });
  commit('SET_ONLINE_STATUS', val);
};

const setLocale = function ({ commit }, val) {
  commit('SET_LOCALE', val);
};
const setPreferredCurrency = function ({ commit }, val) {
  commit('SET_PREFERRED_CURRENCY', val);
};

const updateGasPrice = function ({
  rootState,
  rootGetters,
  dispatch,
  commit,
  getters,
  state
}) {
  const web3 = rootState.wallet.web3;
  const prov = web3 && web3.currentProvider;
  if (!web3 || !web3.eth || (prov && prov.isBlocked)) {
    return Promise.reject(new Error('RPC provider is unavailable'));
  }

  const reqEpoch = quoteContextEpoch;
  const reqWeb3 = web3;
  const reqChainId = getters.network.type.chainID;
  const reqIsEip1559 = getters.isEIP1559SupportedNetwork;
  const reqBaseFee = state.eip1559.baseFeePerGas;
  const reqMode = reqIsEip1559 ? 'eip1559' : 'legacy';
  const { gasPriceMultiplier } = getters.network.type;

  // Coalesce concurrent requests within the same fee context so overlapping
  // block updates never starve an in-flight quote.
  if (
    inFlightGasQuote &&
    inFlightGasQuote.epoch === reqEpoch &&
    inFlightGasQuote.web3 === reqWeb3 &&
    inFlightGasQuote.chainId === reqChainId &&
    inFlightGasQuote.mode === reqMode
  ) {
    return inFlightGasQuote.promise;
  }

  const isStillCurrent = () =>
    reqEpoch === quoteContextEpoch &&
    rootState.wallet.web3 === reqWeb3 &&
    rootGetters['global/network'].type.chainID === reqChainId &&
    getters.isEIP1559SupportedNetwork === reqIsEip1559;

  const timeoutMs =
    prov && typeof prov.getMaxReadTimeoutMs === 'function'
      ? prov.getMaxReadTimeoutMs() + 2000
      : DEFAULT_GAS_QUOTE_TIMEOUT_MS;

  const useRawProviderRequest = Boolean(
    prov && typeof prov.request === 'function'
  );

  const withTimeout = rpcCallFn => {
    let timerId = null;
    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        reject(new Error('Gas price RPC request timed out'));
      }, timeoutMs);
    });
    let rpcPromise;
    try {
      rpcPromise = Promise.resolve(rpcCallFn());
    } catch (syncErr) {
      rpcPromise = Promise.reject(syncErr);
    }
    return Promise.race([rpcPromise, timeoutPromise]).then(
      val => {
        clearTimeout(timerId);
        return val;
      },
      err => {
        clearTimeout(timerId);
        throw err;
      }
    );
  };

  const fetchFeeQuote = () => {
    if (reqIsEip1559 && useRawProviderRequest) {
      // Prefer direct block-independent EIP-1559 priority fee when supported;
      // fall back to eth_gasPrice only when the RPC does not implement the method.
      return withTimeout(() =>
        prov.request({ method: 'eth_maxPriorityFeePerGas', params: [] })
      ).then(
        rawPriorityRes => ({
          directPriority: true,
          raw: rawPriorityRes
        }),
        err => {
          if (!isUnsupportedRpcMethodError(err)) {
            throw err;
          }
          return withTimeout(() =>
            prov.request({ method: 'eth_gasPrice', params: [] })
          ).then(rawGasRes => ({
            directPriority: false,
            raw: rawGasRes
          }));
        }
      );
    }
    return withTimeout(() =>
      useRawProviderRequest
        ? prov.request({ method: 'eth_gasPrice', params: [] })
        : reqWeb3.eth.getGasPrice()
    ).then(rawGasRes => ({
      directPriority: false,
      raw: rawGasRes
    }));
  };

  let quoteEntry = null;
  const clearIfCurrentFlight = () => {
    if (inFlightGasQuote && inFlightGasQuote === quoteEntry) {
      inFlightGasQuote = null;
    }
  };

  const quotePromise = fetchFeeQuote().then(
    quoteRes => {
      clearIfCurrentFlight();
      if (!isStillCurrent()) return { stale: true };
      const parsedVal = parseStrictGasPrice(
        quoteRes.raw,
        useRawProviderRequest
      );
      if (!reqIsEip1559) {
        const modifiedGasPrice = applyGasMultiplier(
          parsedVal,
          gasPriceMultiplier
        );
        return dispatch('setGasPrice', modifiedGasPrice.toString()).then(() => {
          if (!isStillCurrent()) return { stale: true };
          commit('SET_GAS_QUOTE_READY', {
            chainId: reqChainId,
            mode: reqMode
          });
          return { stale: false, mode: reqMode };
        });
      }
      let priorityFee;
      let baseFeeChangedInFlight = false;
      if (quoteRes.directPriority) {
        priorityFee = applyGasMultiplier(parsedVal, gasPriceMultiplier);
      } else {
        // Subtract the conservative base fee FIRST and clamp before applying
        // the fractional multiplier so direct and fallback paths agree.
        const startBaseBN = toBNSafe(reqBaseFee);
        const currentBaseBN = toBNSafe(state.eip1559.baseFeePerGas);
        const conservativeBaseBN = startBaseBN.gte(currentBaseBN)
          ? startBaseBN
          : currentBaseBN;
        const rawPriority = parsedVal.sub(conservativeBaseBN);
        const clampedPriority = rawPriority.isNeg() ? toBN('0') : rawPriority;
        priorityFee = applyGasMultiplier(clampedPriority, gasPriceMultiplier);
        baseFeeChangedInFlight = state.eip1559.baseFeePerGas !== reqBaseFee;
      }
      return dispatch('setMaxPriorityFeePerGas', priorityFee).then(() => {
        if (!isStillCurrent()) return { stale: true };
        commit('SET_GAS_QUOTE_READY', {
          chainId: reqChainId,
          mode: reqMode
        });
        if (baseFeeChangedInFlight) {
          dispatch('updateGasPrice').catch(() => {});
        }
        return { stale: false, mode: reqMode };
      });
    },
    err => {
      clearIfCurrentFlight();
      throw err;
    }
  );

  quoteEntry = {
    epoch: reqEpoch,
    web3: reqWeb3,
    chainId: reqChainId,
    mode: reqMode,
    promise: quotePromise
  };
  inFlightGasQuote = quoteEntry;

  return quotePromise;
};

const invalidateGasQuote = function ({ commit }) {
  bumpQuoteContext();
  commit('INVALIDATE_GAS_QUOTE');
};
const setGasPrice = function ({ commit }, gasPrice) {
  commit('SET_GAS_PRICE', gasPrice);
};

const setGasPriceType = function ({ commit }, type) {
  commit('SET_GAS_PRICE_TYPE', type);
};
const setNetwork = async function (
  { commit, dispatch, rootState },
  { network, walletType }
) {
  const chainID = network?.type?.chainID;
  const matched = await matchNetwork(
    chainID,
    walletType,
    rootState.external.selectedEIP6963Provider
  );
  if (matched) {
    bumpQuoteContext();
    commit('SET_NETWORK', network);
    dispatch('swap/resetPrefetch', null, { root: true });
    return;
  }
  throw new Error('Network not found');
};
const setValidNetwork = function ({ commit }, valid) {
  commit('SET_VALID_NETWORK', valid);
};
const addLocalContract = function ({ commit }, localContract) {
  commit('ADD_LOCAL_CONTRACT', localContract);
};
const setImportedState = function ({ commit }, stateObj) {
  const sanitized = sanitizeImportedState(stateObj);
  if (!sanitized) {
    return Promise.reject(new Error('Invalid settings import payload'));
  }
  if (Object.keys(sanitized).length === 0) {
    return Promise.reject(
      new Error('No supported settings found in imported file')
    );
  }
  // Preferences-only import: never mutates the active network, provider,
  // balances, or live gas-quote state.
  commit('SET_IMPORTED_STATE', sanitized);
  return Promise.resolve();
};
const setMaxPriorityFeePerGas = function ({ commit }, valBN) {
  commit('SET_MAX_PRIORITY_FEE_PER_GAS', valBN);
};

const setBaseFeePerGas = function ({ commit, state }, valBN) {
  const prevBaseFee = state.eip1559.baseFeePerGas;
  const nextBaseFee = valBN.toString();
  const modeChanged = (prevBaseFee !== '0') !== (nextBaseFee !== '0');
  commit('SET_BASE_FEE_PER_GAS', valBN);
  if (modeChanged) {
    bumpQuoteContext();
    commit('INVALIDATE_GAS_QUOTE');
  }
};

const setDarkMode = function ({ commit }, val) {
  commit('SET_DARK_MODE', val);
};

export default {
  updateGasPrice,
  setOnlineStatus,
  setLocale,
  setPreferredCurrency,
  setValidNetwork,
  setNetwork,
  setGasPrice,
  setGasPriceType,
  setImportedState,
  addLocalContract,
  setMaxPriorityFeePerGas,
  setBaseFeePerGas,
  setDarkMode,
  invalidateGasQuote
};
