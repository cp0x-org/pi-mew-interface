import localStore from 'store';
import Configs from '../configs';
import Vue from 'vue';

const INIT_STORE = function (state) {
  if (localStore.get(Configs.LOCAL_STORAGE_KEYS.custom)) {
    const savedStore = localStore.get(Configs.LOCAL_STORAGE_KEYS.custom);
    if (savedStore.stateVersion === Configs.VERSION.custom) {
      Object.assign(state, savedStore);
      CLEAR_CUSTOM_TOKEN_BALANCES(state);
    }
  }
};
const SET_CUSTOM_TOKEN = function (state, { token, rootGetters }) {
  const network = rootGetters['global/network'];
  const existing = Array.isArray(state.tokens[network.type.name])
    ? state.tokens[network.type.name]
    : [];
  const updated = existing.slice();
  const found = updated.findIndex(
    t => t.contract.toLowerCase() === token.contract.toLowerCase()
  );
  if (found !== -1) {
    updated[found] = token;
  } else {
    updated.unshift(token);
  }
  Vue.set(state.tokens, network.type.name, updated);
};

const SET_CUSTOM_TOKEN_STATUS = function (
  state,
  { contract, status, rootGetters }
) {
  const network = rootGetters['global/network'];
  const existing = state.tokens[network.type.name];
  if (!Array.isArray(existing) || !contract) return;
  const target = contract.toLowerCase();
  const updated = existing.map(token => {
    if (!token.contract || token.contract.toLowerCase() !== target) {
      return token;
    }
    if (status === 'error' || status === 'loading') {
      return Object.assign({}, token, {
        balance: '0',
        balancef: '0',
        usdBalance: '0',
        usdBalancef: '0',
        balanceStatus: status
      });
    }
    return Object.assign({}, token, { balanceStatus: status });
  });
  Vue.set(state.tokens, network.type.name, updated);
};

const DELETE_CUSTOM_TOKEN = function (state, { token, rootGetters }) {
  const network = rootGetters['global/network'];
  const currentCustomTokens = state.tokens[network.type.name].filter(
    currentTokens => {
      const found = token.find(item => {
        if (item.address === currentTokens.contract) {
          return item;
        }
      });
      // Check if token is in hiddenTokens
      const hiddenTokens = rootGetters['custom/hiddenTokens'];
      if (found && hiddenTokens.length > 0) {
        const newHiddenTokens = hiddenTokens.filter(item => {
          return found.address !== item.address;
        });
        Vue.set(state.hiddenTokens, network.type.name, newHiddenTokens);
      }
      if (!found) {
        return currentTokens;
      }
    }
  );
  Vue.set(state.tokens, network.type.name, currentCustomTokens);
};

const SET_HIDDEN_TOKEN = function (state, { token, rootGetters }) {
  const network = rootGetters['global/network'];
  let hiddenTokensByNetwork = state.hiddenTokens[network.type.name];
  if (!state.hiddenTokens[network.type.name]) {
    hiddenTokensByNetwork = [];
  }
  const found = hiddenTokensByNetwork.findIndex(
    t => t.address.toLowerCase() === token.address.toLowerCase()
  );
  if (found !== -1) {
    hiddenTokensByNetwork[found] = token;
  } else {
    hiddenTokensByNetwork.unshift(token);
  }
  Vue.set(state.hiddenTokens, network.type.name, hiddenTokensByNetwork);
};

const DELETE_HIDDEN_TOKEN = function (state, { token, rootGetters }) {
  const network = rootGetters['global/network'];
  const currentHiddenTokens = state.hiddenTokens[network.type.name].filter(
    currentTokens => {
      const found = token.find(item => {
        if (item.address === currentTokens.address) {
          return item;
        }
      });
      if (!found) {
        return currentTokens;
      }
    }
  );
  Vue.set(state.hiddenTokens, network.type.name, currentHiddenTokens);
};

const SET_CUSTOM_TOKENS_LOADING = function (state, { rootGetters }) {
  const network = rootGetters && rootGetters['global/network'];
  if (!network || !network.type) return;
  const existing = state.tokens[network.type.name];
  if (!Array.isArray(existing) || existing.length === 0) return;
  const updated = existing.map(token =>
    Object.assign({}, token, {
      balance: '0',
      balancef: '0',
      usdBalance: '0',
      usdBalancef: '0',
      balanceStatus: 'loading'
    })
  );
  Vue.set(state.tokens, network.type.name, updated);
};

const CLEAR_CUSTOM_TOKEN_BALANCES = function (state) {
  if (!state.tokens || typeof state.tokens !== 'object') return;
  Object.keys(state.tokens).forEach(netName => {
    const list = state.tokens[netName];
    if (!Array.isArray(list)) return;
    const cleared = list.map(token =>
      Object.assign({}, token, {
        balance: '0',
        balancef: '0',
        usdBalance: '0',
        usdBalancef: '0',
        balanceStatus: 'loading'
      })
    );
    Vue.set(state.tokens, netName, cleared);
  });
};

const DELETE_ALL_TOKENS = function (state, { rootGetters }) {
  const network = rootGetters['global/network'];
  let customTokensByNetwork = state.tokens[network.type.name];
  customTokensByNetwork = [];
  Vue.set(state.tokens, network.type.name, customTokensByNetwork);
};

const SET_ADDRESS_BOOK = function (state, val) {
  state.addressBook = val;
};

const ADD_CUSTOM_PATH = function (state, path) {
  state.paths.push(path);
};

const DELETE_CUSTOM_PATH = function (state, path) {
  state.paths = state.paths.filter(p => p.value !== path.value);
};

const DELETE_ALL_CUSTOM_PATHS = function (state) {
  state.paths = [];
};

export default {
  SET_CUSTOM_TOKEN,
  SET_CUSTOM_TOKEN_STATUS,
  SET_CUSTOM_TOKENS_LOADING,
  CLEAR_CUSTOM_TOKEN_BALANCES,
  DELETE_ALL_TOKENS,
  DELETE_CUSTOM_TOKEN,
  INIT_STORE,
  SET_ADDRESS_BOOK,
  ADD_CUSTOM_PATH,
  DELETE_CUSTOM_PATH,
  DELETE_ALL_CUSTOM_PATHS,
  SET_HIDDEN_TOKEN,
  DELETE_HIDDEN_TOKEN
};
