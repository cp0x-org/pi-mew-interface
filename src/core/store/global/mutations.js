import localStore from 'store';
import Configs from '../configs';
import nodeList from '@/utils/networks';
import { SUPPORTED_CURRENCY_CODES } from '@/core/helpers/supportedCurrencies';
const defaultNetwork =
  nodeList['ETH'].find(item => {
    return item.service === 'publicnode.com';
  }) || nodeList['ETH'][0];

const IMPORTABLE_GLOBAL_KEYS = new Set([
  'locale',
  'preferredCurrency',
  'gasPriceType',
  'gasLimitWarning',
  'darkMode'
]);

const ALLOWED_GAS_PRICE_TYPES = new Set(['economy', 'regular', 'fast']);
const ALLOWED_LOCALES = new Set(['en_US', 'ru_RU']);

const isValidCurrencyCode = val => {
  if (typeof val !== 'string') return false;
  const code = val.trim();
  if (!SUPPORTED_CURRENCY_CODES.has(code)) return false;
  try {
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol'
    }).format(0);
    return true;
  } catch (e) {
    return false;
  }
};

const resetVolatileGasState = state => {
  state.gasQuoteEpoch = 0;
  state.gasQuoteChainId = null;
  state.gasQuoteMode = null;
  state.eip1559 = {
    baseFeePerGas: '0',
    maxPriorityFeePerGas: '0'
  };
};

const resolveSupportedNetwork = netObj => {
  const name = netObj && netObj.type && netObj.type.name;
  const list = name && nodeList[name];
  if (!Array.isArray(list) || list.length === 0) {
    return null;
  }
  const matched = list.find(item => item.service === netObj.service) || list[0];
  const normalized = Object.assign({}, matched);
  normalized.type = { name: matched.type.name };
  return normalized;
};

const normalizeStoredNetwork = netObj => {
  const supported = resolveSupportedNetwork(netObj);
  if (supported) return supported;
  const fallback = Object.assign({}, defaultNetwork);
  fallback.type = { name: 'ETH' };
  return fallback;
};

const INIT_STORE = function (state) {
  if (localStore.get(Configs.LOCAL_STORAGE_KEYS.global)) {
    const savedStore = localStore.get(Configs.LOCAL_STORAGE_KEYS.global);
    if (savedStore.stateVersion === Configs.VERSION.global) {
      savedStore['currentNetwork'] = normalizeStoredNetwork(
        savedStore.currentNetwork
      );
      savedStore['preferredCurrency'] = isValidCurrencyCode(
        savedStore.preferredCurrency
      )
        ? savedStore.preferredCurrency.trim()
        : 'USD';
      savedStore['locale'] =
        typeof savedStore.locale === 'string' &&
        ALLOWED_LOCALES.has(savedStore.locale.trim())
          ? savedStore.locale.trim()
          : 'en_US';
      if (!ALLOWED_GAS_PRICE_TYPES.has(savedStore.gasPriceType)) {
        savedStore.gasPriceType = 'economy';
      }
      Object.assign(state, savedStore);
      resetVolatileGasState(state);
    }
  }
};
const SET_ONLINE_STATUS = async function (state, status) {
  state.online = status;
};

const SET_LOCALE = function (state, { locale }) {
  state.locale = locale;
};

const SET_PREFERRED_CURRENCY = function (state, currency) {
  state.preferredCurrency = currency;
};

const SET_GAS_PRICE = function (state, val) {
  state.baseGasPrice = val;
};
const SET_VALID_NETWORK = function (state, valid) {
  state.validNetwork = valid;
};
const SET_NETWORK = async function (state, networkObj) {
  const _netObj = Object.assign({}, networkObj);
  _netObj.type = {
    name: networkObj.type.name
  };
  state.currentNetwork = _netObj;
  state.gasQuoteChainId = null;
  state.gasQuoteMode = null;
};
const SET_GAS_PRICE_TYPE = function (state, type) {
  state.gasPriceType = type;
};
const sanitizeImportedState = newState => {
  if (!newState || typeof newState !== 'object' || Array.isArray(newState)) {
    return null;
  }
  const sanitized = {};
  Object.keys(newState).forEach(item => {
    if (!IMPORTABLE_GLOBAL_KEYS.has(item)) return;
    const val = newState[item];
    if (item === 'locale') {
      if (typeof val === 'string' && ALLOWED_LOCALES.has(val.trim())) {
        sanitized.locale = val.trim();
      }
    } else if (item === 'preferredCurrency') {
      if (isValidCurrencyCode(val)) {
        sanitized.preferredCurrency = val.trim();
      }
    } else if (item === 'gasPriceType') {
      if (typeof val === 'string' && ALLOWED_GAS_PRICE_TYPES.has(val)) {
        sanitized.gasPriceType = val;
      }
    } else if (item === 'gasLimitWarning') {
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        sanitized.gasLimitWarning = val;
      }
    } else if (item === 'darkMode') {
      if (typeof val === 'boolean') {
        sanitized.darkMode = val;
      }
    }
  });
  return sanitized;
};

const SET_IMPORTED_STATE = function (currentState, newState) {
  const sanitized = sanitizeImportedState(newState);
  if (!sanitized) return;
  Object.keys(sanitized).forEach(item => {
    currentState[item] = sanitized[item];
  });
};

const ADD_LOCAL_CONTRACT = function (state, contract) {
  if (!state.localContracts[state.currentNetwork.type.name])
    state.localContracts[state.currentNetwork.type.name] = [];
  state.localContracts[state.currentNetwork.type.name].push(contract);
};
const SET_BASE_FEE_PER_GAS = function (state, baseFeePerGasBN) {
  state.eip1559.baseFeePerGas = baseFeePerGasBN.toString();
};
const SET_MAX_PRIORITY_FEE_PER_GAS = function (state, maxPriorityFeePerGasBN) {
  state.eip1559.maxPriorityFeePerGas = maxPriorityFeePerGasBN.toString();
};

const SET_DARK_MODE = function (state, val) {
  state.darkMode = val;
};

const SET_GAS_QUOTE_READY = function (state, payload) {
  if (payload && typeof payload === 'object') {
    state.gasQuoteChainId = payload.chainId;
    state.gasQuoteMode = payload.mode || null;
  } else {
    state.gasQuoteChainId = payload;
    state.gasQuoteMode = null;
  }
  state.gasQuoteEpoch = (state.gasQuoteEpoch || 0) + 1;
};

const INVALIDATE_GAS_QUOTE = function (state) {
  state.gasQuoteChainId = null;
  state.gasQuoteMode = null;
};

export {
  resolveSupportedNetwork,
  IMPORTABLE_GLOBAL_KEYS,
  sanitizeImportedState
};
export default {
  SET_ONLINE_STATUS,
  SET_LOCALE,
  SET_PREFERRED_CURRENCY,
  SET_GAS_PRICE,
  SET_VALID_NETWORK,
  SET_NETWORK,
  INIT_STORE,
  SET_GAS_PRICE_TYPE,
  SET_IMPORTED_STATE,
  ADD_LOCAL_CONTRACT,
  SET_BASE_FEE_PER_GAS,
  SET_MAX_PRIORITY_FEE_PER_GAS,
  SET_DARK_MODE,
  SET_GAS_QUOTE_READY,
  INVALIDATE_GAS_QUOTE
};
