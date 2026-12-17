import { ROUTES_HOME } from '../configs/configRoutes';
import { accessWalletProps, accessRouteGuard } from './helpers';

export default {
  path: '/',
  component: () => import('@/views/TheDefaultView'),
  props: true,
  children: [
    {
      path: ROUTES_HOME.HOME.PATH,
      name: ROUTES_HOME.HOME.NAME,
      component: () => import('@/views/layouts-default/TheHomeLayout'),
      meta: {
        noAuth: true,
        title: 'MEW Permissionless Interface by cp0x',
        description:
          'Open-source, permissionless Ethereum wallet interface by cp0x. No geoblocking, no tracking, direct RPC and offline signing.'
      }
    },
    {
      path: ROUTES_HOME.HELP.PATH,
      name: ROUTES_HOME.HELP.NAME,
      component: () => import('@/views/layouts-default/TheHelpLayout'),
      meta: {
        noAuth: true,
        title: 'Help & FAQ | MEW by cp0x',
        description:
          'How mew cp0x works, how it differs from the official MEW site, custom RPC setup, and offline signing guide.'
      }
    },
    {
      path: ROUTES_HOME.TOOLS.PATH,
      name: ROUTES_HOME.TOOLS.NAME,
      component: () => import('@/views/layouts-default/TheToolsLayout'),
      meta: {
        noAuth: true,
        title: 'Ethereum Tools | Verify Message & Send Offline | MEW by cp0x',
        description:
          'Verify Ethereum messages, convert Ether units, and prepare or broadcast offline transactions via your chosen RPC.'
      }
    },
    {
      path: ROUTES_HOME.CONVERT_UNITS.PATH,
      name: ROUTES_HOME.CONVERT_UNITS.NAME,
      component: () => import('@/views/layouts-default/TheConvertUnitsLayout'),
      meta: {
        noAuth: true,
        title: 'Convert Ether Units | MEW by cp0x',
        description: 'Convert Wei, Gwei, and ETH units locally in your browser.'
      }
    },
    {
      path: ROUTES_HOME.CREATE_WALLET.PATH,
      component: () => import('@/views/layouts-default/TheCreateWalletLayout'),
      meta: {
        noAuth: true,
        title: 'Create Wallet | MEW by cp0x',
        description:
          'Generate an Ethereum Keystore file or Mnemonic phrase locally in your browser.'
      },
      children: [
        {
          path: '',
          name: ROUTES_HOME.CREATE_WALLET.NAME,
          component: () =>
            import('@/modules/create-wallet/components/CreateWalletButtons'),
          meta: {
            noAuth: true,
            title: 'Create Wallet | MEW by cp0x',
            description:
              'Generate an Ethereum Keystore file or Mnemonic phrase locally in your browser.'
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
            title: 'Create Software Wallet | MEW by cp0x',
            description:
              'Generate a Keystore file or Mnemonic phrase locally in your browser.'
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
            title: 'Create Mnemonic Wallet | MEW by cp0x',
            description:
              'Generate a BIP-39 Mnemonic wallet locally in your browser.'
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
            title: 'Create Keystore Wallet | MEW by cp0x',
            description:
              'Generate an encrypted Keystore V3 JSON file locally in your browser.'
          }
        }
      ]
    },
    {
      path: ROUTES_HOME.ACCESS_WALLET.PATH,
      name: ROUTES_HOME.ACCESS_WALLET.NAME,
      component: () => import('@/views/layouts-default/TheAccessWalletLayout'),
      props: accessWalletProps,
      meta: {
        noAuth: true,
        title: 'Access Wallet | MEW by cp0x',
        description:
          'Access your Ethereum wallet using a hardware wallet, browser extension, WalletConnect, Keystore, Mnemonic phrase, or Private Key.'
      },
      beforeEnter: accessRouteGuard
    }
  ]
};
