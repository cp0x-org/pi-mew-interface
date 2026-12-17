import { Toast, ERROR } from '@/modules/toast/handler/handlerToast';
import { MAIN_TOKEN_ADDRESS } from '@/core/helpers/common';
import BigNumber from 'bignumber.js';
import {
  formatFiatValue,
  formatFloatingPointValue,
  formatIntegerValue
} from '@/core/helpers/numberFormatHelper';
import { toBN } from 'web3-utils';
import getTokenInfo from '@/core/helpers/tokenInfo';
import WALLET_TYPES from '@/modules/access-wallet/common/walletTypes';
import {
  resolveEffectiveRpc,
  normalizeRpcUrl
} from '@/core/helpers/runtimeConfig';

const DEFAULT_BALANCE_TIMEOUT_MS = 20000;
const CHAIN_CONFIRM_TIMEOUT_MS = 8000;
let balanceRequestSeq = 0;
let activeBalanceReq = null;
import { fromBase } from '../../helpers/unit';

const parseProviderChainId = val => {
  if (typeof val === 'number') {
    return Number.isSafeInteger(val) && val >= 0 ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^0x[0-9a-fA-F]+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 16);
      return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
    }
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
    }
  }
  return null;
};

const setCurrency = async function ({ commit }) {
  commit('SET_CURRENCY_RATE', {
    data: {},
    timestamp: Date.now()
  });
};
const setLastPath = function ({ commit }, val) {
  commit('SET_LAST_PATH', val);
};
const setCoinGeckoTokens = function ({ commit }, params) {
  commit('SET_COIN_GECKO_TOKENS', params);
};

const setCoinGeckoNetworkIds = function ({ commit }, params) {
  commit('SET_COIN_GECKO_NETWORK_IDS', params);
};
const setNetworkTokens = function ({ commit }, params) {
  commit('SET_NETWORK_TOKENS', params);
};
const setTokenAndEthBalance = function (
  { rootGetters, getters, dispatch, commit, rootState },
  payload
) {
  const force = Boolean(payload && payload.force);
  const network = rootGetters['global/network'];
  const isTokenBalanceApiSupported = network.type.balanceApi !== '';
  const address = rootState.wallet.address;

  const _formatBalance = (balance, decimals) => {
    let n = new BigNumber(balance);
    if (decimals) {
      n = formatFloatingPointValue(fromBase(n, decimals));
    } else {
      n = formatIntegerValue(n);
    }
    return n;
  };

  const reqAddress = address;
  const reqChainId = network.type.chainID;
  const reqWeb3 = rootState.wallet.web3;
  const currentProvider =
    (reqWeb3 && reqWeb3.eth && reqWeb3.eth.currentProvider) ||
    (reqWeb3 && reqWeb3.currentProvider) ||
    null;
  const providerBudgetMs =
    currentProvider && typeof currentProvider.getMaxReadTimeoutMs === 'function'
      ? currentProvider.getMaxReadTimeoutMs() + 5000
      : DEFAULT_BALANCE_TIMEOUT_MS;
  const timeoutMs =
    payload && typeof payload.timeoutMs === 'number' && payload.timeoutMs > 0
      ? payload.timeoutMs
      : providerBudgetMs;
  const balanceKey = `${reqAddress || ''}:${reqChainId}`;

  if (
    !isTokenBalanceApiSupported &&
    !force &&
    activeBalanceReq &&
    activeBalanceReq.key === balanceKey &&
    activeBalanceReq.web3 === reqWeb3 &&
    Date.now() - activeBalanceReq.startedAt < activeBalanceReq.timeoutMs &&
    currentProvider &&
    !currentProvider.isBlocked
  ) {
    activeBalanceReq.needsTrailingRefresh = true;
    return;
  }

  const reqSeq = ++balanceRequestSeq;
  activeBalanceReq = null;

  const isStaleBalanceReq = () =>
    reqSeq !== balanceRequestSeq ||
    rootState.wallet.address !== reqAddress ||
    rootGetters['global/network'].type.chainID !== reqChainId ||
    rootState.wallet.web3 !== reqWeb3;

  const releaseActiveIfOwned = () => {
    if (activeBalanceReq && activeBalanceReq.seq === reqSeq) {
      const needsTrailing = activeBalanceReq.needsTrailingRefresh;
      activeBalanceReq = null;
      return needsTrailing;
    }
    return false;
  };

  const getBalanceWithTimeout = () => {
    let timerId = null;
    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        reject(new Error('Balance RPC request timed out'));
      }, timeoutMs);
    });
    let balancePromise;
    try {
      balancePromise = Promise.resolve(reqWeb3.eth.getBalance(reqAddress));
    } catch (syncErr) {
      balancePromise = Promise.reject(syncErr);
    }
    return Promise.race([balancePromise, timeoutPromise]).then(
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

  const _getBalance = () => {
    activeBalanceReq = {
      seq: reqSeq,
      key: balanceKey,
      web3: reqWeb3,
      startedAt: Date.now(),
      timeoutMs,
      needsTrailingRefresh: false
    };
    commit(
      'wallet/SET_BALANCE_STATUS',
      { status: 'loading', error: '' },
      {
        root: true
      }
    );
    commit('wallet/SET_LOADING_WALLET_INFO', true, { root: true });
    return getBalanceWithTimeout()
      .then(res => {
        if (isStaleBalanceReq()) {
          releaseActiveIfOwned();
          return;
        }
        const token = getters.contractToToken(MAIN_TOKEN_ADDRESS);
        const usdBalance = new BigNumber(fromBase(res, token.decimals))
          .times(token.price)
          .toString();
        return dispatch(
          'wallet/setTokens',
          [
            Object.assign(
              {
                balance: res,
                balancef: _formatBalance(res, token.decimals).value,
                usdBalance: usdBalance,
                usdBalancef: formatFiatValue(usdBalance).value
              },
              token
            )
          ],
          { root: true }
        )
          .then(() => {
            if (isStaleBalanceReq()) {
              releaseActiveIfOwned();
              return;
            }
            return dispatch('wallet/setAccountBalance', toBN(res), {
              root: true
            });
          })
          .then(() => {
            if (isStaleBalanceReq()) {
              releaseActiveIfOwned();
              return;
            }
            const needsTrailing = releaseActiveIfOwned();
            if (needsTrailing && !isStaleBalanceReq()) {
              dispatch(
                'external/setTokenAndEthBalance',
                { force: true },
                { root: true }
              );
              return;
            }
            // dispatch can't be blank
            dispatch('custom/updateCustomTokenBalances', false, { root: true });
            commit(
              'wallet/SET_BALANCE_STATUS',
              { status: 'loaded', error: '' },
              { root: true }
            );
            commit('wallet/SET_LOADING_WALLET_INFO', false, { root: true });
          });
      })
      .catch(err => {
        const needsTrailing = releaseActiveIfOwned();
        if (isStaleBalanceReq()) {
          return;
        }
        dispatch('custom/invalidateCustomTokenBalances', null, { root: true });
        commit('wallet/SET_BALANCE', '0', { root: true });
        commit('wallet/SET_TOKENS', [], { root: true });
        commit(
          'wallet/SET_BALANCE_STATUS',
          {
            status: 'error',
            error:
              (err && err.message) ||
              'Unable to read balance from the active RPC endpoint.'
          },
          { root: true }
        );
        commit('wallet/SET_LOADING_WALLET_INFO', false, { root: true });
        if (needsTrailing && !isStaleBalanceReq()) {
          dispatch(
            'external/setTokenAndEthBalance',
            { force: true },
            { root: true }
          );
        }
      });
  };

  if (!isTokenBalanceApiSupported) {
    if (!currentProvider || currentProvider.isBlocked) {
      if (currentProvider && currentProvider.isPendingVerification) {
        commit(
          'wallet/SET_BALANCE_STATUS',
          { status: 'loading', error: '' },
          {
            root: true
          }
        );
        commit('wallet/SET_LOADING_WALLET_INFO', true, { root: true });
      } else {
        dispatch('custom/invalidateCustomTokenBalances', null, { root: true });
        commit('wallet/SET_BALANCE', '0', { root: true });
        commit('wallet/SET_TOKENS', [], { root: true });
        commit(
          'wallet/SET_BALANCE_STATUS',
          {
            status: 'error',
            error:
              (currentProvider && currentProvider.blockReason) ||
              'RPC endpoint is unavailable.'
          },
          { root: true }
        );
        commit('wallet/SET_LOADING_WALLET_INFO', false, { root: true });
      }
      return;
    }
    // Prevent stale cross-chain balance display and 'Invalid return values'
    // when an injected wallet switches networks or reports a stale chainId.
    if (
      rootState.wallet.identifier === WALLET_TYPES.WEB3_WALLET &&
      network.type.chainID !== parseProviderChainId(currentProvider.chainId)
    ) {
      dispatch('custom/invalidateCustomTokenBalances', null, { root: true });
      commit('wallet/SET_BALANCE', '0', { root: true });
      commit('wallet/SET_TOKENS', [], { root: true });
      commit(
        'wallet/SET_BALANCE_STATUS',
        { status: 'loading', error: '' },
        { root: true }
      );
      commit('wallet/SET_LOADING_WALLET_INFO', true, { root: true });

      const commitChainMismatch = reason => {
        if (isStaleBalanceReq()) return;
        commit('wallet/SET_BALANCE', '0', { root: true });
        commit('wallet/SET_TOKENS', [], { root: true });
        commit(
          'wallet/SET_BALANCE_STATUS',
          {
            status: 'error',
            error:
              reason || 'Wallet network does not match the selected network.'
          },
          { root: true }
        );
        commit('wallet/SET_LOADING_WALLET_INFO', false, { root: true });
      };

      if (typeof currentProvider.request !== 'function') {
        commitChainMismatch();
        return;
      }

      let chainTimer = null;
      const chainTimeout = new Promise((_, reject) => {
        chainTimer = setTimeout(() => {
          reject(new Error('Timed out confirming injected wallet chain ID'));
        }, CHAIN_CONFIRM_TIMEOUT_MS);
      });
      let chainPromise;
      try {
        chainPromise = Promise.resolve(
          currentProvider.request({ method: 'eth_chainId' })
        );
      } catch (syncErr) {
        chainPromise = Promise.reject(syncErr);
      }
      return Promise.race([chainPromise, chainTimeout]).then(
        rawChainId => {
          clearTimeout(chainTimer);
          if (isStaleBalanceReq()) return;
          const liveChainId = parseProviderChainId(rawChainId);
          if (liveChainId === reqChainId) {
            return _getBalance();
          }
          commitChainMismatch();
        },
        err => {
          clearTimeout(chainTimer);
          commitChainMismatch(err && err.message);
        }
      );
    }
    if (rootState.wallet.identifier !== WALLET_TYPES.WEB3_WALLET) {
      const activeRawUrl =
        currentProvider.effectiveUrl ||
        (currentProvider.connection && currentProvider.connection.url) ||
        currentProvider.host ||
        '';
      const expectedRpc = resolveEffectiveRpc(network);
      const normalizedActive = normalizeRpcUrl(activeRawUrl);
      const allowedUrls = [expectedRpc.url]
        .concat(expectedRpc.fallbackUrls || [])
        .map(u => normalizeRpcUrl(u))
        .filter(Boolean);
      if (
        allowedUrls.length > 0 &&
        (!normalizedActive || !allowedUrls.includes(normalizedActive))
      ) {
        dispatch('wallet/setWeb3Instance', undefined, { root: true }).then(
          res => {
            const sameContext =
              reqSeq === balanceRequestSeq &&
              rootState.wallet.address === reqAddress &&
              rootGetters['global/network'].type.chainID === reqChainId;
            if (!sameContext) return;
            if (res && res.ok) {
              dispatch('external/setTokenAndEthBalance', undefined, {
                root: true
              });
            } else if (!res || !res.stale) {
              commit('wallet/SET_LOADING_WALLET_INFO', false, { root: true });
            }
          }
        );
        return;
      }
    }
    return _getBalance();
  }
  commit('wallet/SET_LOADING_WALLET_INFO', true, { root: true });
  let mainTokenBalance = toBN('0');
  const isQuery = network.type.balanceApi.includes('partners.mewapi')
    ? '?'
    : '&';
  const TOKEN_BALANCE_API = `${network.type.balanceApi}${address}${isQuery}type=internal&platform=web`;
  fetch(TOKEN_BALANCE_API)
    .then(res => res.json())
    .then(res => res.result)
    .then(preTokens => {
      const hasPreTokens = preTokens ? preTokens : [];
      if (hasPreTokens.length === 0) {
        _getBalance();
        return [];
      }
      const includedUserBalance = hasPreTokens.filter(item => {
        if (
          item.contract.toLowerCase() ===
          '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'
        )
          return item;
      });
      if (!hasPreTokens.length || !includedUserBalance.length) {
        hasPreTokens.push({
          contract: MAIN_TOKEN_ADDRESS,
          balance: '0x0'
        });
      }
      const promises = [];
      hasPreTokens.forEach(t => {
        if (!t.contract) return;
        const token = getters.contractToToken(t.contract);
        if (!token) {
          promises.push(
            getTokenInfo(t.contract, rootState.wallet.web3).then(info => {
              if (info) {
                rootState.external.networkTokens.set({
                  name: info.name,
                  symbol: info.symbol,
                  decimals: info.decimals,
                  address: t.contract,
                  balance: t.balance
                });
              }
            })
          );
        }
      });
      return Promise.all(promises).then(() => {
        return hasPreTokens;
      });
    })
    .then(tokens => {
      const formattedList = [];
      tokens.forEach(t => {
        const token = getters.contractToToken(t.contract);
        if (t.contract === MAIN_TOKEN_ADDRESS) {
          mainTokenBalance = toBN(t.balance);
        }
        if ((t.name && t.hasOwnProperty('decimals')) || t.balance) {
          const price = t.price ? t.price : token.price ? token.price : 0;
          const decimal = t.decimals
            ? t.decimals
            : token.decimals
            ? token.decimals
            : 18;
          const img =
            t.logo_url && !t.logo_url.includes('null') ? t.logo_url : token.img;
          const base = fromBase(BigNumber(t.balance), decimal);
          const usdBalance = new BigNumber(base).times(price).toString();
          formattedList.push(
            Object.assign(
              {
                balance: BigNumber(t.balance),
                balancef: _formatBalance(t.balance, decimal).value,
                usdBalance: usdBalance,
                usdBalancef: formatFiatValue(usdBalance).value
              },
              token,
              t,
              {
                img: img,
                price: price,
                pricef: formatFiatValue(price).value
              }
            )
          );
        }
      });
      const newList = formattedList
        .sort(function (x, y) {
          return x.contract == MAIN_TOKEN_ADDRESS
            ? -1
            : y.contract == MAIN_TOKEN_ADDRESS
            ? 1
            : 0;
        })
        .filter(item => {
          if (item.name !== '') return item;
        });
      dispatch('wallet/setTokens', newList, { root: true }).then(() =>
        dispatch('wallet/setAccountBalance', mainTokenBalance, {
          root: true
        }).then(() => {
          // dispatch can't be blank
          dispatch('custom/updateCustomTokenBalances', false, {
            root: true
          }).catch(e => Toast(e, {}, ERROR));
          commit('wallet/SET_LOADING_WALLET_INFO', false, { root: true });
        })
      );
    })
    .catch(e => {
      Toast(e.message, {}, ERROR);
      _getBalance();
      return [];
    });
};

const storeEIP6963Wallet = function ({ commit }, params) {
  commit('STORE_EIP6963_WALLET', params);
};
const setSelectedEIP6963Provider = function ({ commit }, params) {
  commit('SET_SELECTED_EIP6963_PROVIDER', params);
};

const setSelectedEIP6963Info = function ({ commit }, params) {
  commit('SET_SELECTED_EIP6963_INFO', params);
};

const clearEIP963Providers = function ({ commit }) {
  commit('CLEAR_EIP6963_PROVIDERS');
};
export default {
  setLastPath,
  setCurrency,
  setCoinGeckoTokens,
  setCoinGeckoNetworkIds,
  setTokenAndEthBalance,
  setNetworkTokens,
  storeEIP6963Wallet,
  setSelectedEIP6963Info,
  setSelectedEIP6963Provider,
  clearEIP963Providers
};
