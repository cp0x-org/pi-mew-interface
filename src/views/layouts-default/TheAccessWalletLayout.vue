<template>
  <div class="cp0x-access-bg pt-10 pb-12">
    <v-container>
      <the-layout-header
        :title="$t('home.access-my-wallet.title')"
        :subtitle-line-one="$t('home.access-my-wallet.subtitle-one')"
        :subtitle-line-two="$t('home.access-my-wallet.subtitle-two')"
        :route-obj="titleRoute"
        has-link
        transparent
      />

      <div style="max-width: 650px" class="mx-auto">
        <div
          v-for="(btn, key) in buttons"
          :key="key"
          class="position--relative"
        >
          <div
            v-if="btn.badge"
            class="cp0x-access-badge d-flex align-center"
            :class="isMobile ? 'note-position-mobile' : 'note-position'"
          >
            {{ btn.badge }}
          </div>
          <mew-button
            v-if="btn.useBtn"
            has-full-width
            btn-style=""
            :class="[
              btn.title === 'Software'
                ? 'AccessWalletSoftwareButton mb-5 py-6'
                : 'mb-5 py-6'
            ]"
            style="height: initial; min-height: 140px"
            :color-theme="btn.color"
            @click.native="btn.fn"
          >
            <div class="width--full d-flex align-center text-left">
              <img
                v-if="btn.icon && !isMobile"
                class="ml-5 mr-6"
                :src="btn.icon"
                :alt="btn.alt"
                style="height: 64px"
              />
              <div class="px-3">
                <div class="d-flex align-center">
                  <img
                    v-if="btn.icon && isMobile"
                    class="mr-4"
                    :src="btn.icon"
                    :alt="btn.alt"
                    style="height: 40px"
                  />

                  <div
                    class="mew-heading-2 break-word letter-spacing--initial textAlwaysDark--text"
                  >
                    {{ btn.title }}
                  </div>
                </div>
                <div
                  class="mew-heading-4 reset-subtitle break-word letter-spacing--initial text-transform--none textMedium--text mt-3"
                >
                  {{ btn.subtitle }}
                </div>
              </div>
            </div>
          </mew-button>
          <div v-else class="non-button-container mb-5 py-6">
            <div class="width--full d-flex align-center text-left">
              <img
                v-if="btn.icon && !isMobile"
                class="ml-5 mr-6"
                :src="btn.icon"
                :alt="btn.alt"
                style="height: 64px"
              />
              <div class="px-3">
                <div class="d-flex align-center">
                  <img
                    v-if="btn.icon && isMobile"
                    class="mr-4"
                    :src="btn.icon"
                    :alt="btn.alt"
                    style="height: 40px"
                  />

                  <div class="mew-heading-2 break-word letter-spacing--initial">
                    {{ btn.title }}
                  </div>
                </div>
                <div
                  class="mew-heading-4 reset-subtitle break-word letter-spacing--initial text-transform--none mt-2 mb-2"
                >
                  {{ btn.subtitle }}
                </div>
                <div
                  v-if="eip6963Providers.length > 1"
                  class="d-flex align-center justify-start mini-button-container flex-wrap"
                >
                  <div
                    v-for="item in eip6963Providers"
                    :key="item.info.uuid"
                    class="mt-1 mr-2 px-2 py-2 d-flex align-center cursor--pointer mini-buttons"
                    @click="openWeb3WithProvider(item)"
                  >
                    <img
                      v-if="item.info.icon"
                      :src="item.info.icon"
                      :alt="`${item.info.name}-picture`"
                      width="24px"
                    />
                    <span class="pl-2">{{ item.info.name }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="spacer-y-medium" />
      <module-access-wallet-mobile :open="showMobile" :close="close" />
      <module-access-wallet-hardware :open="showHardware" :close="close" />
      <module-access-wallet-software
        :open="showSoftware"
        :close="close"
        :wallet-type="type"
      />
    </v-container>
  </div>
</template>

<script>
import { mapActions, mapState } from 'vuex';
import Web3 from 'web3';

import { Toast, ERROR, WARNING } from '@/modules/toast/handler/handlerToast';
import { ACCESS_VALID_OVERLAYS } from '@/core/router/helpers';
import { Web3Wallet } from '@/modules/access-wallet/common';
import { ROUTES_HOME, ROUTES_WALLET } from '@/core/configs/configRoutes';
import { getWalletConnectProjectId } from '@/core/helpers/runtimeConfig';
import { EventBus } from '@/core/plugins/eventBus';

export default {
  name: 'TheAccessWalletLayout',
  components: {
    ModuleAccessWalletHardware: () =>
      import('@/modules/access-wallet/ModuleAccessWalletHardware'),
    ModuleAccessWalletSoftware: () =>
      import('@/modules/access-wallet/ModuleAccessWalletSoftware'),
    ModuleAccessWalletMobile: () =>
      import('@/modules/access-wallet/ModuleAccessWalletMobile'),
    TheLayoutHeader: () => import('../components-default/TheLayoutHeader')
  },
  props: {
    overlay: {
      type: String,
      default: ''
    },
    type: {
      type: String,
      default: 'overview'
    }
  },
  data() {
    return {
      configTick: 0,
      titleRoute: {
        text: 'Create Wallet',
        routeName: 'CreateWallet'
      }
    };
  },
  computed: {
    ...mapState('external', ['path', 'eip6963Providers']),
    ...mapState('wallet', ['isOfflineApp']),
    showSoftware() {
      return this.overlay === ACCESS_VALID_OVERLAYS.SOFTWARE;
    },
    showHardware() {
      return this.overlay === ACCESS_VALID_OVERLAYS.HARDWARE;
    },
    showMobile() {
      return this.overlay === ACCESS_VALID_OVERLAYS.MOBILE;
    },
    hasWalletConnect() {
      void this.configTick;
      return Boolean(getWalletConnectProjectId());
    },
    buttons() {
      if (!this.isOfflineApp) {
        const list = [
          {
            color: 'white',
            title: 'Hardware wallets',
            subtitle: 'Ledger, Trezor, KeepKey, CoolWallet, BitBox02',
            badge: 'Recommended',
            useBtn: true,
            icon: require('@/assets/images/icons/icon-hardware-wallet.png'),
            alt: 'Hardware Wallets',
            fn: () => {
              this.openOverlay(ACCESS_VALID_OVERLAYS.HARDWARE);
            }
          },
          {
            color: 'white',
            title: 'Browser extension',
            subtitle: 'Connect with MetaMask, Rabby, or any Web3 extension',
            useBtn: this.eip6963Providers.length <= 1,
            icon: require('@/assets/images/icons/icon-extensions.png'),
            alt: 'Browser Extensions',
            fn: () => {
              this.openWeb3Wallet();
            }
          }
        ];

        if (this.hasWalletConnect) {
          list.push({
            color: 'white',
            title: 'Mobile Apps',
            subtitle: 'Connect via WalletConnect',
            useBtn: true,
            icon: require('@/assets/images/icons/icon-mobile-apps.png'),
            alt: 'Mobile Apps',
            fn: () => {
              this.openOverlay(ACCESS_VALID_OVERLAYS.MOBILE);
            }
          });
        }

        list.push({
          color: 'white',
          title: 'Software',
          subtitle: 'Keystore File, Mnemonic Phrase, and Private Key',
          badge: 'Best used offline',
          useBtn: true,
          icon: require('@/assets/images/icons/icon-keystore-file.svg'),
          alt: 'Software Wallet',
          fn: () => {
            this.openOverlay(ACCESS_VALID_OVERLAYS.SOFTWARE);
          }
        });

        return list;
      }

      return [
        {
          color: 'white',
          title: 'Software',
          useBtn: true,
          subtitle: 'Keystore File, Mnemonic Phrase, and Private Key',
          icon: require('@/assets/images/icons/icon-keystore-file.svg'),
          alt: 'Software Wallet',
          fn: () => {
            this.openOverlay(ACCESS_VALID_OVERLAYS.SOFTWARE);
          }
        }
      ];
    },
    isMobile() {
      return this.$vuetify.breakpoint.smAndDown;
    }
  },
  mounted() {
    EventBus.$on('runtimeConfigUpdated', this.bumpConfigTick);
    if (!this.isOfflineApp) {
      window.dispatchEvent(new Event('eip6963:requestProvider'));
    }
    this.$vuetify.theme.dark = false;
  },
  beforeDestroy() {
    EventBus.$off('runtimeConfigUpdated', this.bumpConfigTick);
  },
  methods: {
    ...mapActions('wallet', ['setWallet']),
    ...mapActions('external', [
      'setSelectedEIP6963Info',
      'setSelectedEIP6963Provider'
    ]),
    bumpConfigTick() {
      this.configTick += 1;
    },
    close() {
      try {
        this.$router.push({
          name: ROUTES_HOME.ACCESS_WALLET.NAME
        });
      } catch (e) {
        Toast(e, {}, ERROR);
      }
    },
    openWeb3WithProvider(item) {
      this.openWeb3Wallet(item);
    },
    openOverlay(type) {
      try {
        this.$router.push({
          name: ROUTES_HOME.ACCESS_WALLET.NAME,
          params: { overlay: type },
          query: { type: 'overview' }
        });
      } catch (e) {
        Toast(e, {}, ERROR);
      }
    },
    async openWeb3Wallet(item) {
      if (item || window.ethereum) {
        if (item) {
          this.setSelectedEIP6963Info(item.info);
          this.setSelectedEIP6963Provider(item.provider);
        }
        const providedProvider = item ? item.provider : window.ethereum;
        const web3 = new Web3(providedProvider);
        try {
          await providedProvider.enable();
          const acc = await web3.eth.requestAccounts();
          const wallet = new Web3Wallet(acc[0]);
          await this.setWallet([wallet, providedProvider]);
          if (this.path !== '') {
            this.$router.push({ path: this.path });
          } else {
            this.$router.push({ name: ROUTES_WALLET.DASHBOARD.NAME });
          }
        } catch (e) {
          if (
            e instanceof Error &&
            e.message === 'Already processing eth_requestAccounts. Please wait.'
          )
            Toast(
              'Please open your browser wallet extension and unlock your account.',
              {},
              WARNING
            );
          else Toast(e, {}, WARNING);
        }
      } else {
        Toast('No Web3 browser wallet found.', {}, WARNING);
      }
    }
  }
};
</script>

<style lang="scss" scoped>
.cp0x-access-bg {
  background: #16161f;
}

.reset-subtitle {
  line-height: 24px;
}

.cp0x-access-badge {
  background: #0d2a34;
  color: #2cfffe;
  font-size: 11px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 999px;
  z-index: 1;
}

.note-position {
  position: absolute;
  top: 14px;
  right: 16px;
}

.note-position-mobile {
  position: absolute;
  top: 8px;
  right: 8px;
}

.non-button-container {
  background-color: white;
  border-radius: 10px;
  padding: 24px 20px;
  letter-spacing: 0.5px;
  text-transform: none;
  width: 100%;
  height: initial;
  min-height: 140px;
  align-items: center;
  display: flex;
}

.mini-buttons {
  border: 1px solid var(--v-greenPrimary-base);
  border-radius: 6px;
  min-width: 110px;
  height: 42px;
}

.mini-button-container {
  width: 100%;
  overflow-x: auto;
}
</style>
