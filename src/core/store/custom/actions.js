import BigNumber from 'bignumber.js';
import { fromBase } from '@/core/helpers/unit';
import {
  formatFloatingPointValue,
  formatIntegerValue
} from '@/core/helpers/numberFormatHelper';
import abi from '@/modules/balance/handlers/abiERC20.js';
import { ERROR, Toast } from '@/modules/toast/handler/handlerToast';
import { isAddress } from '@/core/helpers/addressUtils.js';

let customTokenReqSeq = 0;

const invalidateCustomTokenBalances = function ({ commit } = {}) {
  customTokenReqSeq += 1;
  if (typeof commit === 'function') {
    commit('CLEAR_CUSTOM_TOKEN_BALANCES');
  }
};

const setCustomToken = function ({ rootGetters, commit }, token) {
  commit('SET_CUSTOM_TOKEN', { token, rootGetters });
};

const deleteToken = function ({ rootGetters, commit }, token) {
  commit('DELETE_CUSTOM_TOKEN', { token, rootGetters });
};

const deleteAll = function ({ rootGetters, commit }) {
  commit('DELETE_ALL_TOKENS', { rootGetters });
};

const setHiddenToken = function ({ rootGetters, commit }, token) {
  commit('SET_HIDDEN_TOKEN', { token, rootGetters });
};

const deleteHiddenToken = function ({ rootGetters, commit }, token) {
  commit('DELETE_HIDDEN_TOKEN', { token, rootGetters });
};

const setAddressBook = function ({ commit }, addressBook) {
  commit('SET_ADDRESS_BOOK', addressBook);
};

const addCustomPath = function ({ commit }, val) {
  commit('ADD_CUSTOM_PATH', val);
};

const deleteCustomPath = function ({ commit }, val) {
  commit('DELETE_CUSTOM_PATH', val);
};
const deleteAllCustomPaths = function ({ commit }) {
  commit('DELETE_ALL_CUSTOM_PATHS');
};

const updateCustomTokenBalances = function ({
  commit,
  dispatch,
  getters,
  rootState,
  rootGetters
}) {
  const _getTokenBalance = (balance, decimals) => {
    let n = new BigNumber(balance);
    if (decimals) {
      n = fromBase(balance, decimals);
      n = formatFloatingPointValue(n);
    } else {
      n = formatIntegerValue(n);
    }
    return n;
  };
  const reqSeq = ++customTokenReqSeq;
  const reqWeb3 = rootState.wallet.web3;
  const reqAddress = rootState.wallet.address;
  const reqNet = rootGetters && rootGetters['global/network'];
  const reqChainId = reqNet && reqNet.type ? reqNet.type.chainID : null;

  const isStale = () => {
    const curNet = rootGetters && rootGetters['global/network'];
    const curChainId = curNet && curNet.type ? curNet.type.chainID : null;
    return (
      reqSeq !== customTokenReqSeq ||
      rootState.wallet.web3 !== reqWeb3 ||
      rootState.wallet.address !== reqAddress ||
      curChainId !== reqChainId
    );
  };

  if (
    !getters.hasCustom ||
    !reqWeb3 ||
    !reqWeb3.eth ||
    !reqAddress ||
    (reqWeb3.currentProvider && reqWeb3.currentProvider.isBlocked)
  ) {
    return Promise.resolve();
  }

  if (typeof commit === 'function') {
    commit('SET_CUSTOM_TOKENS_LOADING', { rootGetters });
  }

  const calls = getters.customTokens.map(item => {
    if (!isAddress(item.contract)) return Promise.resolve();
    const newToken = Object.assign({}, item);
    const newContract = new reqWeb3.eth.Contract(
      abi,
      item.contract.toLowerCase()
    );
    return newContract.methods
      .balanceOf(reqAddress)
      .call()
      .then(res => {
        if (isStale()) return;
        newToken.balancef = _getTokenBalance(res, item.decimals).value;
        newToken.balance = res;
        newToken.balanceStatus = 'loaded';
        return dispatch('setCustomToken', newToken);
      })
      .catch(e => {
        if (!isStale()) {
          if (typeof commit === 'function') {
            commit('SET_CUSTOM_TOKEN_STATUS', {
              contract: item.contract,
              status: 'error',
              rootGetters
            });
          }
          Toast(e.message, {}, ERROR);
        }
      });
  });

  return Promise.all(calls);
};

export default {
  setAddressBook,
  setCustomToken,
  deleteAll,
  deleteToken,
  addCustomPath,
  deleteCustomPath,
  deleteAllCustomPaths,
  updateCustomTokenBalances,
  invalidateCustomTokenBalances,
  setHiddenToken,
  deleteHiddenToken
};
