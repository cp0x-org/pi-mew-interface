import WALLET_TYPES from '@/modules/access-wallet/common/walletTypes';

const SIGN_ONLY_OFFLINE_WALLETS = new Set([
  WALLET_TYPES.KEYSTORE,
  WALLET_TYPES.MNEMONIC,
  WALLET_TYPES.PRIV_KEY,
  WALLET_TYPES.LEDGER,
  WALLET_TYPES.TREZOR,
  WALLET_TYPES.KEEPKEY,
  WALLET_TYPES.BITBOX2,
  WALLET_TYPES.COOL_WALLET,
  WALLET_TYPES.COOL_WALLET_S,
  WALLET_TYPES.COOL_WALLET_PRO
]);

/**
 * Returns true only for wallet adapters whose signTransaction() returns signed
 * raw transaction bytes without broadcasting to the network.
 * Browser extensions (WEB3_WALLET) and hybrid mobile connectors (WalletConnect,
 * WalletLink, MEW wallet) delegate signTransaction() to eth_sendTransaction.
 */
const supportsOfflineTxSigning = identifier => {
  return Boolean(identifier && SIGN_ONLY_OFFLINE_WALLETS.has(identifier));
};

export { supportsOfflineTxSigning };
