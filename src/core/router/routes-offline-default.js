import { ROUTES_HOME } from '../configs/configRoutes';
import { accessWalletProps, accessRouteGuard } from './helpers';

export default {
  path: '/',
  component: () => import('@/views/TheOfflineDefaultView'),
  props: true,
  children: [
    {
      path: ROUTES_HOME.HOME.PATH,
      name: ROUTES_HOME.HOME.NAME,
      component: () => import('@/views/layouts-default/TheAccessWalletLayout'),
      meta: {
        noAuth: true,
        title: 'Offline Access Wallet | MEW by cp0x'
      }
    },
    {
      path: ROUTES_HOME.HELP.PATH,
      name: ROUTES_HOME.HELP.NAME,
      component: () => import('@/views/layouts-default/TheHelpLayout'),
      meta: {
        noAuth: true,
        title: 'Help & Offline Guide | MEW by cp0x'
      }
    },
    {
      path: ROUTES_HOME.ACCESS_WALLET.PATH,
      name: ROUTES_HOME.ACCESS_WALLET.NAME,
      component: () => import('@/views/layouts-default/TheAccessWalletLayout'),
      props: accessWalletProps,
      meta: {
        noAuth: true,
        title: 'Offline Access Wallet | MEW by cp0x'
      },
      beforeEnter: accessRouteGuard
    },
    {
      path: ROUTES_HOME.CREATE_WALLET.PATH,
      component: () => import('@/views/layouts-default/TheCreateWalletLayout'),
      meta: {
        noAuth: true,
        title: 'Create Offline Wallet | MEW by cp0x',
        description:
          'Generate an Ethereum Keystore file or Mnemonic phrase offline.'
      },
      children: [
        {
          path: '',
          name: ROUTES_HOME.CREATE_WALLET.NAME,
          component: () =>
            import('@/modules/create-wallet/components/CreateWalletButtons'),
          meta: {
            noAuth: true,
            title: 'Create Offline Wallet | MEW by cp0x'
          }
        },
        {
          path: ROUTES_HOME.CREATE_WALLET_SOFTWARE_OVERVIEW.PATH,
          name: ROUTES_HOME.CREATE_WALLET_SOFTWARE_OVERVIEW.NAME,
          component: () =>
            import(
              '@/modules/create-wallet/components/CreateWalletSoftwareOverview.vue'
            ),
          meta: {
            noAuth: true,
            title: 'Create Offline Wallet | MEW by cp0x'
          }
        },
        {
          path: ROUTES_HOME.CREATE_WALLET_SOFTWARE_MNEMONIC.PATH,
          name: ROUTES_HOME.CREATE_WALLET_SOFTWARE_MNEMONIC.NAME,
          component: () =>
            import(
              '@/modules/create-wallet/components/CreateWalletMnemonicPhrase'
            ),
          meta: {
            noAuth: true,
            title: 'Create Mnemonic Wallet | MEW by cp0x'
          }
        },
        {
          path: ROUTES_HOME.CREATE_WALLET_SOFTWARE_KEYSTORE.PATH,
          name: ROUTES_HOME.CREATE_WALLET_SOFTWARE_KEYSTORE.NAME,
          component: () =>
            import(
              '@/modules/create-wallet/components/CreateWalletKeystore.vue'
            ),
          meta: {
            noAuth: true,
            title: 'Create Keystore Wallet | MEW by cp0x'
          }
        }
      ]
    }
  ]
};
