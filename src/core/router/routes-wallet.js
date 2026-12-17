import { ROUTES_WALLET } from '../configs/configRoutes';
import store from '@/core/store';
import { supportsOfflineTxSigning } from '@/core/helpers/walletCapabilities';

export default {
  path: '/wallet',
  component: () => import('@/views/TheWalletView'),
  props: true,
  children: [
    {
      path: ROUTES_WALLET.WALLETS.PATH,
      name: ROUTES_WALLET.WALLETS.NAME,
      component: () => import('@/views/layouts-wallet/TheDashboardLayout'),
      meta: {
        noAuth: false,
        title: 'Portfolio | MEW by cp0x',
        description: 'View balances and manage your Ethereum wallet directly.'
      }
    },
    {
      path: ROUTES_WALLET.DASHBOARD.PATH,
      name: ROUTES_WALLET.DASHBOARD.NAME,
      component: () => import('@/views/layouts-wallet/TheDashboardLayout'),
      meta: {
        noAuth: false,
        title: 'Portfolio | MEW by cp0x',
        description: 'View balances and manage your Ethereum wallet directly.'
      }
    },
    {
      path: ROUTES_WALLET.SETTINGS.PATH,
      name: ROUTES_WALLET.SETTINGS.NAME,
      component: () => import('@/modules/settings/ModuleSettings'),
      meta: {
        noAuth: false,
        title: 'Settings | MEW by cp0x',
        description: 'Manage wallet settings and address book locally.'
      }
    },
    {
      path: ROUTES_WALLET.PRINT.PATH,
      name: ROUTES_WALLET.PRINT.NAME,
      component: () => import('@/modules/balance/ModulePaperWallet'),
      meta: {
        noAuth: false,
        title: 'Paper Wallet | MEW by cp0x'
      }
    },
    {
      path: ROUTES_WALLET.SEND_TX.PATH,
      name: ROUTES_WALLET.SEND_TX.NAME,
      component: () =>
        import('@/views/layouts-wallet/TheSendTransactionLayout'),
      props: true,
      meta: {
        noAuth: false,
        title: 'Send Transaction | MEW by cp0x',
        description: 'Send ETH and ERC-20 tokens directly through your RPC.'
      }
    },
    {
      path: ROUTES_WALLET.SEND_TX_OFFLINE.PATH,
      name: ROUTES_WALLET.SEND_TX_OFFLINE.NAME,
      component: () =>
        import('@/views/layouts-wallet/TheSendTransactionOfflineLayout'),
      props: true,
      beforeEnter: (to, from, next) => {
        const walletState = store.state.wallet || {};
        // Preserve deep links through the global beforeResolve auth guard
        // when no wallet is connected yet; enforce sign-only capability once
        // an active wallet session exists.
        if (!walletState.address) {
          next();
          return;
        }
        if (
          walletState.isOfflineApp ||
          supportsOfflineTxSigning(walletState.identifier)
        ) {
          next();
        } else {
          next({ name: ROUTES_WALLET.DASHBOARD.NAME });
        }
      },
      meta: {
        noAuth: false,
        title: 'Send Offline | MEW by cp0x',
        description: 'Sign raw Ethereum transactions offline.'
      }
    },
    {
      path: ROUTES_WALLET.DEPLOY_CONTRACT.PATH,
      name: ROUTES_WALLET.DEPLOY_CONTRACT.NAME,
      component: () => import('@/views/layouts-wallet/TheDeployContractLayout'),
      meta: {
        noAuth: false,
        title: 'Deploy Contract | MEW by cp0x',
        description: 'Deploy a smart contract directly through your RPC.'
      }
    },
    {
      path: ROUTES_WALLET.INTERACT_WITH_CONTRACT.PATH,
      name: ROUTES_WALLET.INTERACT_WITH_CONTRACT.NAME,
      component: () =>
        import('@/views/layouts-wallet/TheInteractContractLayout'),
      meta: {
        noAuth: false,
        title: 'Interact with Contract | MEW by cp0x',
        description: 'Read and write to Ethereum smart contracts via ABI.'
      }
    },
    {
      path: ROUTES_WALLET.SIGN_MESSAGE.PATH,
      name: ROUTES_WALLET.SIGN_MESSAGE.NAME,
      component: () => import('@/views/layouts-wallet/TheSignMessageLayout'),
      meta: {
        noAuth: false,
        title: 'Sign Message | MEW by cp0x',
        description: 'Sign an Ethereum message locally with your wallet.'
      }
    },
    {
      path: ROUTES_WALLET.VERIFY_MESSAGE.PATH,
      name: ROUTES_WALLET.VERIFY_MESSAGE.NAME,
      component: () => import('@/views/layouts-wallet/TheVerifyMessageLayout'),
      meta: {
        noAuth: false,
        title: 'Verify Message | MEW by cp0x',
        description: 'Verify an Ethereum message signature locally.'
      }
    }
  ]
};
