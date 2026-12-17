import GivenProvider from './providers/given-provider';
import HttpProvider from './providers/http-provider';
import WALLET_TYPES from '@/modules/access-wallet/common/walletTypes';
import VuexStore from '@/core/store';

class MEWProvider {
  constructor(host, options) {
    if (
      VuexStore.state.wallet &&
      VuexStore.state.wallet.identifier === WALLET_TYPES.WEB3_WALLET &&
      host &&
      typeof host !== 'string'
    ) {
      return new GivenProvider(host, options);
    }
    if (host && typeof host === 'string') {
      if (host.includes('etherscan')) {
        throw new Error('Not supported network type');
      }
      if (/^http(s)?:\/\//i.test(host)) {
        return new HttpProvider(host, options);
      }
      if (/^ws(s)?:\/\//i.test(host)) {
        throw new Error(
          'WebSocket RPC endpoints (ws://, wss://) are not supported; use an HTTP(S) RPC URL.'
        );
      }
      throw new Error('Can\'t autodetect provider for "' + host + '"');
    }
    if (host && typeof host === 'object') {
      return new GivenProvider(host, options);
    }
  }
}

export default MEWProvider;
