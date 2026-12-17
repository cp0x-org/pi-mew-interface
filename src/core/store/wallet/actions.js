import url from 'url';
import web3 from 'web3';
import { formatters } from 'web3-core-helpers';
import { toBN } from 'web3-utils';

import MEWProvider from '@/utils/web3-provider';
import BlockedRpcProvider from '@/utils/web3-provider/providers/blocked-provider';
import WALLET_TYPES from '@/modules/access-wallet/common/walletTypes';
import EventNames from '@/utils/web3-provider/events';
import { EventBus } from '@/core/plugins/eventBus';
import { Toast, ERROR } from '@/modules/toast/handler/handlerToast';
import {
  resolveEffectiveRpc,
  resolveVerifiedRpc
} from '@/core/helpers/runtimeConfig';

let web3InitSeq = 0;

/**
 * Tears down a Web3 instance based strictly on ownership tracked on that
 * instance (__mewOwned), never on the incoming wallet identifier.
 */
const teardownWeb3Instance = web3Instance => {
  if (!web3Instance) return;
  try {
    if (
      web3Instance.eth &&
      typeof web3Instance.eth.clearSubscriptions === 'function'
    ) {
      web3Instance.eth.clearSubscriptions();
    }
  } catch (e) {
    // ignore cleanup failures
  }
  if (!web3Instance.__mewOwned) return;
  const prov = web3Instance.currentProvider;
  if (!prov) return;
  try {
    if (typeof prov.disconnect === 'function') {
      prov.disconnect(1000, 'provider replaced');
    } else if (prov.connection && typeof prov.connection.close === 'function') {
      prov.connection.close();
    }
  } catch (e) {
    // ignore cleanup failures
  }
};

const resetFeeContext = dispatch => {
  if (!dispatch) return;
  dispatch('global/setBaseFeePerGas', toBN('0'), { root: true });
  dispatch('global/setMaxPriorityFeePerGas', toBN('0'), { root: true });
  dispatch('global/invalidateGasQuote', null, { root: true });
};

const clearChainWalletState = (commit, dispatch, statusObj) => {
  const status = (statusObj && statusObj.status) || 'loading';
  const error = (statusObj && statusObj.error) || '';
  commit('SET_BLOCK_NUMBER', 0);
  commit('SET_BALANCE', '0');
  commit('SET_TOKENS', []);
  commit('SET_BALANCE_STATUS', { status, error });
  commit('SET_LOADING_WALLET_INFO', status === 'loading');
  resetFeeContext(dispatch);
  if (dispatch) {
    dispatch('custom/invalidateCustomTokenBalances', null, { root: true });
  }
};

const attachMewHelpers = (web3Instance, state, rootGetters, isOwned) => {
  web3Instance.__mewOwned = Boolean(isOwned);
  web3Instance.eth.transactionConfirmationBlocks = 1;
  web3Instance['mew'] = {};
  web3Instance['mew'].sendBatchTransactions = arr => {
    // eslint-disable-next-line no-async-promise-executor
    return new Promise(async (resolve, reject) => {
      const nonce = await (arr[0].nonce === undefined
        ? web3Instance.eth.getTransactionCount(state.address)
        : arr[0].nonce);
      for (let i = 0; i < arr.length; i++) {
        const gasPrice = rootGetters['global/gasPrice'];

        const localTx = {
          to: arr[i].to,
          data: arr[i].data,
          from: arr[i].from,
          value: arr[i].value
        };
        const gas = await (arr[i].gas === undefined
          ? web3Instance.eth.estimateGas(localTx)
          : arr[i].gas);
        arr[i].nonce = web3.utils.toBN(nonce).addn(i).toString();
        arr[i].gas = gas;
        arr[i].gasLimit = gas;
        arr[i].chainId = !arr[i].chainId
          ? rootGetters['global/network'].type.chainID
          : arr[i].chainId;
        arr[i].gasPrice =
          arr[i].gasPrice === undefined ? gasPrice : arr[i].gasPrice;
        arr[i] = formatters.inputCallFormatter(arr[i]);
      }
      const batchSignCallback = promises => {
        if (promises instanceof Error) {
          reject(promises);
        }
        if (promises && promises.rejected)
          reject(new Error('User rejected transaction'));
        if (state.identifier === WALLET_TYPES.WEB3_WALLET) {
          Promise.all(promises)
            .then(values => {
              resolve(values);
            })
            .catch(e => reject(e));
        } else resolve(promises);
      };
      EventBus.$emit(
        EventNames.SHOW_BATCH_TX_MODAL,
        arr,
        batchSignCallback,
        state.isHardware
      );
    });
  };
};

const removeWallet = function ({ commit, state, dispatch, rootState }) {
  if (
    state.identifier === WALLET_TYPES.WALLET_CONNECT ||
    state.identifier === WALLET_TYPES.MEW_WALLET ||
    state.identifier === WALLET_TYPES.WALLET_LINK
  ) {
    const connection = state.instance.getConnection();
    if (connection) {
      if (connection.disconnect) {
        connection.disconnect();
      }
      if (connection.killSession) {
        connection.killSession();
      }
    }
  }

  if (state.identifier === WALLET_TYPES.WEB3_WALLET) {
    if (
      rootState.external.selectedEIP6963Provider &&
      typeof rootState.external.selectedEIP6963Provider.removeAllListeners ===
        'function'
    ) {
      rootState.external.selectedEIP6963Provider.removeAllListeners();
    }
    dispatch('external/setSelectedEIP6963Provider', null, { root: true });
    dispatch('external/setSelectedEIP6963Info', null, { root: true });
    dispatch('external/clearEIP963Providers', null, { root: true });
  }
  teardownWeb3Instance(state.web3);
  commit('REMOVE_WALLET');
  // Re-initialize a fresh public-tools Web3 provider when online so SPA tools
  // like Send Offline Helper remain usable after logging out.
  if (!state.isOfflineApp && rootState.global.online) {
    dispatch('setWeb3Instance');
  }
};

const setWallet = async function ({ commit, dispatch }, params) {
  commit('SET_WALLET', params[0]);
  dispatch('external/setSelectedEIP6963Provider', params[1], { root: true });
  await dispatch('setWeb3Instance', params[1]);
};

const setTokens = function ({ commit }, params) {
  commit('SET_TOKENS', params);
};

const setAccountBalance = function ({ commit }, balance) {
  commit('SET_BALANCE', balance);
};

const setLedgerBluetooth = function ({ commit }, ledgerBLE) {
  commit('SET_LEDGER_BLUETOOTH', ledgerBLE);
};

const isProviderArg = val => {
  return (
    val &&
    typeof val === 'object' &&
    (typeof val.request === 'function' ||
      typeof val.send === 'function' ||
      typeof val.sendAsync === 'function' ||
      typeof val.enable === 'function')
  );
};

const setWeb3Instance = async function (
  { commit, dispatch, state, rootState, rootGetters },
  arg
) {
  const seq = ++web3InitSeq;
  const previousWeb3 = state.web3;
  const currentIdentifier = state.identifier;

  let explicitProvider = null;
  let preserveOnFailure = false;
  if (isProviderArg(arg)) {
    explicitProvider = arg;
  } else if (arg && typeof arg === 'object') {
    explicitProvider = isProviderArg(arg.provider) ? arg.provider : null;
    preserveOnFailure = Boolean(arg.preserveOnFailure);
  }

  if (state.isOfflineApp) {
    teardownWeb3Instance(previousWeb3);
    resetFeeContext(dispatch);
    const offlineWeb3 = new web3();
    attachMewHelpers(offlineWeb3, state, rootGetters, true);
    commit('SET_WEB3_INSTANCE', offlineWeb3);
    return { ok: true, offline: true };
  }

  if (currentIdentifier === WALLET_TYPES.WEB3_WALLET) {
    const injectedProvider =
      explicitProvider || rootState.external.selectedEIP6963Provider;
    if (!injectedProvider) {
      teardownWeb3Instance(previousWeb3);
      clearChainWalletState(commit, dispatch, {
        status: 'error',
        error: 'Injected wallet provider is not connected'
      });
      const blocked = new web3(
        new BlockedRpcProvider('Injected wallet provider is not connected')
      );
      attachMewHelpers(blocked, state, rootGetters, true);
      commit('SET_WEB3_INSTANCE', blocked);
      return {
        ok: false,
        error: new Error('Injected wallet provider is not connected')
      };
    }
    teardownWeb3Instance(previousWeb3);
    clearChainWalletState(commit, dispatch, { status: 'loading', error: '' });
    const web3Instance = new web3(new MEWProvider(injectedProvider, {}));
    attachMewHelpers(web3Instance, state, rootGetters, false);
    commit('SET_WEB3_INSTANCE', web3Instance);
    return { ok: true, injected: true };
  }

  if (explicitProvider) {
    teardownWeb3Instance(previousWeb3);
    clearChainWalletState(commit, dispatch, { status: 'loading', error: '' });
    const web3Instance = new web3(new MEWProvider(explicitProvider, {}));
    attachMewHelpers(web3Instance, state, rootGetters, false);
    commit('SET_WEB3_INSTANCE', web3Instance);
    return { ok: true, injected: true };
  }

  const currentNet =
    rootGetters['global/network'] || rootGetters['global/Networks']['ETH'][0];
  const expectedChainId =
    currentNet && currentNet.type ? currentNet.type.chainID : null;
  const effectivePreview = resolveEffectiveRpc(currentNet);

  const prevIsPendingPlaceholder = Boolean(
    previousWeb3 &&
      previousWeb3.currentProvider &&
      previousWeb3.currentProvider.isPendingVerification
  );
  // Never preserve a temporary verification placeholder as if it were a live
  // working provider; only preserve an already-verified/active provider.
  const canPreservePrevious = preserveOnFailure && !prevIsPendingPlaceholder;

  // Immediately isolate the previous chain BEFORE async verification starts so
  // no polling, balance fetch, or nonce lookup can touch the old chain under
  // the new network context (unless caller explicitly requested preserveOnFailure
  // on a live same-chain provider).
  if (!canPreservePrevious) {
    teardownWeb3Instance(previousWeb3);
    clearChainWalletState(commit, dispatch, { status: 'loading', error: '' });
    const pendingBlocked = new web3(
      new BlockedRpcProvider(
        `Verifying RPC connection for ${currentNet.type.name_long}...`,
        effectivePreview.url,
        { isPendingVerification: true }
      )
    );
    attachMewHelpers(pendingBlocked, state, rootGetters, true);
    commit('SET_WEB3_INSTANCE', pendingBlocked);
  }

  let verifiedRpc;
  try {
    verifiedRpc = await resolveVerifiedRpc(currentNet);
  } catch (err) {
    if (seq !== web3InitSeq) {
      return { ok: false, stale: true, error: err };
    }
    const reason =
      err && err.message ? err.message : 'RPC endpoint failed chain validation';
    if (!canPreservePrevious) {
      clearChainWalletState(commit, dispatch, {
        status: 'error',
        error: reason
      });
      const blockedWeb3 = new web3(
        new BlockedRpcProvider(reason, effectivePreview.url)
      );
      attachMewHelpers(blockedWeb3, state, rootGetters, true);
      commit('SET_WEB3_INSTANCE', blockedWeb3);
      if (state.address) {
        Toast(reason, {}, ERROR);
      }
    }
    return {
      ok: false,
      error: err,
      wasPendingPlaceholder: prevIsPendingPlaceholder
    };
  }

  if (seq !== web3InitSeq) {
    return { ok: false, stale: true };
  }

  const targetUrl = verifiedRpc.url || rootState.global.currentNetwork.url;
  const hostUrl = targetUrl ? url.parse(targetUrl) : null;
  const options = {};
  if (expectedChainId !== null) {
    options.expectedChainId = expectedChainId;
  }
  if (verifiedRpc.fallbackUrls && verifiedRpc.fallbackUrls.length > 0) {
    options.fallbackUrls = verifiedRpc.fallbackUrls;
  }
  const hasExplicitPort = hostUrl && hostUrl.host && hostUrl.host.includes(':');
  const shouldAppendPort =
    !verifiedRpc.isCustom &&
    !verifiedRpc.isConfigured &&
    !hasExplicitPort &&
    rootState.global.currentNetwork.port &&
    rootState.global.currentNetwork.port !== 443 &&
    rootState.global.currentNetwork.port !== 80;
  const parsedUrl = hostUrl
    ? `${hostUrl.protocol}//${hostUrl.host}${
        shouldAppendPort ? ':' + rootState.global.currentNetwork.port : ''
      }${hostUrl.pathname ? hostUrl.pathname : ''}${
        hostUrl.search ? hostUrl.search : ''
      }`
    : targetUrl;
  if (
    !verifiedRpc.isCustom &&
    !verifiedRpc.isConfigured &&
    rootState.global.currentNetwork.username !== '' &&
    rootState.global.currentNetwork.password !== ''
  ) {
    options['headers'] = {
      authorization: `Basic: ${btoa(
        rootState.global.currentNetwork.username +
          ':' +
          rootState.global.currentNetwork.password
      )}`
    };
  }

  // Construct replacement provider BEFORE tearing down the active one so
  // construction errors (e.g. unsupported URL rejection in MEWProvider) roll
  // back cleanly without leaving the wallet disconnected.
  let web3Instance;
  try {
    const newProvider = new MEWProvider(parsedUrl, options);
    web3Instance = new web3(newProvider);
    attachMewHelpers(web3Instance, state, rootGetters, true);
  } catch (constructErr) {
    const reason =
      constructErr && constructErr.message
        ? constructErr.message
        : 'Failed to initialize RPC provider';
    if (!canPreservePrevious) {
      clearChainWalletState(commit, dispatch, {
        status: 'error',
        error: reason
      });
      const blockedWeb3 = new web3(
        new BlockedRpcProvider(reason, effectivePreview.url)
      );
      attachMewHelpers(blockedWeb3, state, rootGetters, true);
      commit('SET_WEB3_INSTANCE', blockedWeb3);
      if (state.address) {
        Toast(reason, {}, ERROR);
      }
    }
    return {
      ok: false,
      error: constructErr,
      wasPendingPlaceholder: prevIsPendingPlaceholder
    };
  }

  if (canPreservePrevious) {
    teardownWeb3Instance(previousWeb3);
    resetFeeContext(dispatch);
  }
  commit('SET_WEB3_INSTANCE', web3Instance);
  return { ok: true, url: parsedUrl };
};

const setOwnedDomains = function ({ commit }, ownedDomains) {
  commit('SET_OWNED_DOMAINS', ownedDomains);
};

const setBlockNumber = function ({ commit }, val) {
  commit('SET_BLOCK_NUMBER', val);
};

const setOfflineApp = function ({ commit }, val) {
  commit('SET_OFFLINE_APP', val);
};

const setLedgerApp = function ({ commit }, val) {
  commit('SET_LEDGER_APP', val);
};
const setSwapRates = function ({ commit }, val) {
  commit('SET_SWAP_RATES', val);
};

export default {
  removeWallet,
  setWallet,
  setLedgerBluetooth,
  setAccountBalance,
  setWeb3Instance,
  setBlockNumber,
  setOwnedDomains,
  setTokens,
  setOfflineApp,
  setLedgerApp,
  setSwapRates
};
