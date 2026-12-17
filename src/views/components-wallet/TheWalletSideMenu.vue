<template>
  <div>
    <v-navigation-drawer
      v-model="navOpen"
      app
      class="wallet-sidemenu"
      width="300"
      :dark="$vuetify.theme.dark"
      color="bgSideMenu"
    >
      <template #prepend>
        <mew-popup
          :show="isOpenNetworkOverlay || !validNetwork"
          :title="
            validNetwork
              ? 'Select Network & RPC'
              : 'Current network is not supported. Select a network below.'
          "
          content-size="large"
          :close="validNetwork ? closeNetworkOverlay : null"
          has-body-content
          :has-buttons="false"
          :left-btn="leftBtn"
          hide-close-btn
          :large-title="validNetwork"
        >
          <network-switch
            :filter-types="filterNetworks"
            @newNetwork="closeNetworkOverlay"
          />
        </mew-popup>
        <div class="pa-5 pb-3">
          <div class="mt-2 mb-4 d-flex align-center justify-space-between">
            <router-link
              :to="offlineModeRoute"
              class="text-decoration-none d-inline-flex align-center"
            >
              <cp0x-brand-logo :height="22" product="MEW" />
            </router-link>

            <v-btn
              icon
              class="d-block d-lg-none"
              aria-label="Close navigation menu"
              @click="navOpen = false"
            >
              <v-icon color="white">mdi-close</v-icon>
            </v-btn>
          </div>

          <balance-card :sidemenu-status="navOpen" />
        </div>
      </template>

      <v-list dense>
        <v-list-item-group>
          <template v-for="(item, idx) in sectionOne">
            <v-list-item :key="item.title + idx + 1" :to="item.route">
              <v-list-item-icon class="mx-3">
                <img
                  width="24"
                  height="24"
                  :src="item.icon"
                  :alt="item.title"
                />
              </v-list-item-icon>

              <v-list-item-content>
                <v-list-item-title
                  class="white--text font-weight-regular mew-body"
                >
                  {{ item.title }}
                </v-list-item-title>
              </v-list-item-content>
            </v-list-item>
          </template>
        </v-list-item-group>
      </v-list>

      <v-divider class="my-1 mx-6" />

      <v-list v-if="!isOfflineApp" dense>
        <v-list-item-group>
          <template v-for="(item, idx) in sectionTwo">
            <v-list-item
              :key="item.title + idx"
              :to="item.route"
              :active-class="item.route ? '' : 'remove-active-class'"
              @click="item.fn ? item.fn() : () => {}"
            >
              <v-list-item-icon class="mx-3">
                <img
                  width="24"
                  height="24"
                  :src="item.icon"
                  :alt="item.title"
                />
              </v-list-item-icon>

              <v-list-item-content>
                <v-list-item-title
                  class="white--text mew-body font-weight-regular"
                >
                  {{ item.title }}
                </v-list-item-title>
              </v-list-item-content>
            </v-list-item>
          </template>
        </v-list-item-group>
      </v-list>

      <v-divider v-if="!isOfflineApp" class="my-1 mx-6" />

      <v-list v-if="!isOfflineApp" dense>
        <v-list-item-group>
          <template v-for="(item, idx) in sectionThree">
            <v-list-group
              v-if="item.children"
              :key="item.title + idx + 2"
              prepend-icon=""
              :value="expendSubMenu(item.children)"
            >
              <template #activator>
                <v-list-item-icon class="mx-3">
                  <img
                    width="24"
                    height="24"
                    :src="item.icon"
                    :alt="item.title"
                  />
                </v-list-item-icon>
                <v-list-item-content>
                  <v-list-item-title
                    class="white--text font-weight-regular mew-body"
                  >
                    {{ item.title }}
                  </v-list-item-title>
                </v-list-item-content>
              </template>
              <v-list-item
                v-for="child in item.children"
                :key="child.title"
                dense
                class="pl-4"
                :to="child.route"
              >
                <v-list-item-content>
                  <v-list-item-title
                    class="pl-13 white--text font-weight-regular mew-body"
                  >
                    {{ child.title }}
                  </v-list-item-title>
                </v-list-item-content>
              </v-list-item>
            </v-list-group>
          </template>
        </v-list-item-group>
      </v-list>

      <v-divider v-if="!isOfflineApp" class="my-1 mx-6" />

      <v-list dense>
        <v-list-item
          v-for="(item, idx) in sectionFour"
          :key="item.title + idx"
          :to="item.route"
          @click="item.fn()"
        >
          <v-list-item-icon class="mx-3">
            <img width="24" height="24" :src="item.icon" :alt="item.title" />
          </v-list-item-icon>

          <v-list-item-content>
            <v-list-item-title class="white--text mew-body font-weight-regular">
              {{ item.title }}
            </v-list-item-title>
          </v-list-item-content>
        </v-list-item>

        <div class="mt-3 px-8">
          <v-switch
            v-model="locDarkMode"
            class="tracking-switch"
            hide-details
            dark
            inset
            :label="`Dark theme is ${locDarkMode ? 'On' : 'Off'}`"
            color="white"
            off-icon="mdi-alert-circle"
          />
        </div>

        <div class="mt-3 px-8 pb-4">
          <div class="d-flex align-center justify-space-between">
            <span v-if="isOfflineApp" class="label-text">Offline build</span>
            <a
              v-else-if="online"
              href="https://github.com/cp0x-org/pi-mew-interface"
              target="_blank"
              rel="noopener noreferrer"
              class="label-text"
              >Open source</a
            >
            <span v-else class="label-text">Open source (Disconnected)</span>
          </div>
        </div>
      </v-list>
    </v-navigation-drawer>

    <app-modal
      :show="openQR"
      :close="closeQR"
      :has-buttons="false"
      width="408px"
    >
      <template #dialogBody>
        <app-addr-qr />
      </template>
    </app-modal>

    <mew-popup
      max-width="400px"
      hide-close-btn
      :show="showLogoutPopup"
      :title="$t('interface.menu.logout')"
      :left-btn="{ text: 'Cancel', method: toggleLogout, color: 'basic' }"
      :right-btn="{
        text: 'Log out',
        color: 'error',
        method: onLogout,
        enabled: true
      }"
    ></mew-popup>

    <module-settings :on-settings="onSettings" @closeSettings="closeSettings" />

    <v-system-bar
      v-if="!$vuetify.breakpoint.lgAndUp"
      color="#16161f"
      app
      :height="60"
      class="d-flex d-lg-none"
    >
      <v-row class="pa-3 align-center justify-space-between">
        <app-btn-menu class="mr-3" @click.native="openNavigation" />

        <router-link
          :to="offlineModeRoute"
          class="text-decoration-none d-inline-flex align-center"
        >
          <cp0x-brand-logo :height="20" product="MEW" />
        </router-link>
        <v-spacer />
        <module-notifications v-if="!isOfflineApp" invert-icon />
      </v-row>
    </v-system-bar>
  </div>
</template>

<script>
import { mapActions, mapGetters, mapState } from 'vuex';
import send from '@/assets/images/icons/icon-send.svg';
import portfolio from '@/assets/images/icons/icon-dashboard-enable.svg';
import receive from '@/assets/images/icons/icon-arrow-down-right.svg';
import contract from '@/assets/images/icons/icon-contract-enable.svg';
import message from '@/assets/images/icons/icon-message-enable.svg';
import settings from '@/assets/images/icons/icon-setting-enable.svg';
import logout from '@/assets/images/icons/icon-logout-enable.svg';
import Cp0xBrandLogo from '@/core/components/Cp0xBrandLogo.vue';
import { EventBus } from '@/core/plugins/eventBus';
import { ROUTES_WALLET } from '@/core/configs/configRoutes';
import { supportsOfflineTxSigning } from '@/core/helpers/walletCapabilities';

export default {
  components: {
    Cp0xBrandLogo,
    BalanceCard: () => import('@/modules/balance/ModuleBalanceCard'),
    ModuleSettings: () => import('@/modules/settings/ModuleSettings'),
    ModuleNotifications: () =>
      import('@/modules/notifications/ModuleNotifications'),
    NetworkSwitch: () =>
      import('@/modules/network/components/NetworkSwitch.vue')
  },
  data() {
    const locDarkMode = this.$vuetify.theme.dark;
    return {
      isOpenNetworkOverlay: false,
      navOpen: null,
      openQR: false,
      onSettings: false,
      showLogoutPopup: false,
      locDarkMode: locDarkMode
    };
  },
  computed: {
    ...mapGetters('global', ['network', 'darkMode']),
    ...mapState('wallet', ['isOfflineApp', 'identifier']),
    ...mapState('global', ['online', 'validNetwork']),
    canSignOffline() {
      return this.isOfflineApp || supportsOfflineTxSigning(this.identifier);
    },
    leftBtn() {
      return {
        title: '',
        color: 'primary',
        method: this.validNetwork ? this.closeNetworkOverlay : null
      };
    },
    filterNetworks() {
      return [];
    },
    sectionOne() {
      if (this.online && !this.isOfflineApp) {
        return [
          {
            title: this.$t('interface.menu.portfolio'),
            route: this.offlineModeRoute,
            icon: portfolio
          }
        ];
      }
      return [
        {
          title: this.$t('sendTx.send-offline'),
          route: { name: ROUTES_WALLET.SEND_TX_OFFLINE.NAME },
          icon: send
        },
        {
          title: this.$t('interface.menu.sign-message'),
          route: { name: ROUTES_WALLET.SIGN_MESSAGE.NAME },
          icon: message
        },
        {
          title: this.$t('interface.menu.verify-message'),
          route: { name: ROUTES_WALLET.VERIFY_MESSAGE.NAME },
          icon: message
        }
      ];
    },
    sectionTwo() {
      if (this.online && !this.isOfflineApp) {
        const items = [
          {
            title: this.$t('interface.menu.send'),
            icon: send,
            route: { name: ROUTES_WALLET.SEND_TX.NAME }
          }
        ];
        if (this.canSignOffline) {
          items.push({
            title: this.$t('sendTx.send-offline'),
            icon: send,
            route: { name: ROUTES_WALLET.SEND_TX_OFFLINE.NAME }
          });
        }
        items.push({
          title: this.$t('interface.menu.receive'),
          icon: receive,
          fn: () => {
            this.openQR = true;
          },
          route: undefined
        });
        return items;
      }
      return [];
    },
    sectionThree() {
      if (this.online && !this.isOfflineApp) {
        return [
          {
            title: this.$t('interface.menu.contract'),
            icon: contract,
            children: [
              {
                title: this.$t('interface.menu.deploy'),
                route: { name: ROUTES_WALLET.DEPLOY_CONTRACT.NAME }
              },
              {
                title: this.$t('interface.menu.interact-contract'),
                route: { name: ROUTES_WALLET.INTERACT_WITH_CONTRACT.NAME }
              }
            ]
          },
          {
            title: this.$t('interface.menu.message'),
            icon: message,
            children: [
              {
                title: this.$t('interface.menu.sign-message'),
                route: { name: ROUTES_WALLET.SIGN_MESSAGE.NAME }
              },
              {
                title: this.$t('interface.menu.verify-message'),
                route: { name: ROUTES_WALLET.VERIFY_MESSAGE.NAME }
              }
            ]
          }
        ];
      }
      return [];
    },
    sectionFour() {
      if (this.online && !this.isOfflineApp) {
        return [
          {
            title: this.$t('common.settings'),
            icon: settings,
            fn: this.openSettings,
            route: { name: ROUTES_WALLET.SETTINGS.NAME }
          },
          {
            title: this.$t('common.logout'),
            icon: logout,
            fn: this.toggleLogout
          }
        ];
      }
      return [
        {
          title: this.$t('common.logout'),
          icon: logout,
          fn: this.toggleLogout
        }
      ];
    },
    offlineModeRoute() {
      return this.isOfflineApp
        ? { name: ROUTES_WALLET.WALLETS.NAME }
        : { name: ROUTES_WALLET.DASHBOARD.NAME };
    }
  },
  watch: {
    '$vuetify.theme.dark': function (val) {
      this.locDarkMode = val;
    },
    locDarkMode(val) {
      this.setDarkMode(val);
      this.$vuetify.theme.dark = val;
    },
    navOpen(newVal) {
      if (this.isOpenNetworkOverlay && !newVal)
        this.isOpenNetworkOverlay = false;
    }
  },
  mounted() {
    if (!this.isOfflineApp) {
      this.redirectToDashboard();
    }

    if (this.$route.name == ROUTES_WALLET.SETTINGS.NAME) {
      this.openSettings();
    }
    EventBus.$on('openSettings', () => {
      this.openSettings();
    });
    EventBus.$on('openNetwork', () => {
      this.openNetwork();
    });
  },
  beforeDestroy() {
    EventBus.$off('openSettings');
    EventBus.$off('openNetwork');
  },
  methods: {
    ...mapActions('wallet', ['removeWallet']),
    ...mapActions('global', ['setDarkMode']),
    closeNetworkOverlay() {
      if (this.validNetwork) {
        this.isOpenNetworkOverlay = false;
      }
    },
    openNetwork() {
      this.isOpenNetworkOverlay = true;
    },
    openNavigation() {
      this.navOpen = true;
    },
    openSettings() {
      this.onSettings = true;
    },
    closeSettings() {
      if (this.$router.currentRoute.name === ROUTES_WALLET.SETTINGS.NAME)
        this.$router.go(-1);
      this.onSettings = false;
    },
    onLogout() {
      this.showLogoutPopup = false;
      this.$vuetify.theme.dark = false;
      this.removeWallet();
    },
    toggleLogout() {
      this.showLogoutPopup = !this.showLogoutPopup;
    },
    redirectToDashboard() {
      if (this.$route.name === ROUTES_WALLET.WALLETS.NAME) {
        this.$router.push(this.offlineModeRoute);
      }
    },
    expendSubMenu(children) {
      for (const c of children) {
        if (this.$route.name == c.route.name) return true;
      }
      return false;
    },
    closeQR() {
      this.openQR = false;
    }
  }
};
</script>

<style lang="scss" scoped>
.v-list-item--active .btn-title {
  font-weight: 500;
}

.label-text {
  color: rgba(255, 255, 255, 0.55) !important;
  font-size: 12px;
  text-decoration: none;

  &:hover {
    color: #2cfffe !important;
  }
}
</style>

<style lang="scss">
.wallet-sidemenu {
  .v-system-bar .v-icon {
    font-size: 36px !important;
    color: white !important;
  }

  .v-list-item--dense .v-list-item__title {
    line-height: 20px !important;
  }
  .v-list-item,
  .v-input--switch {
    opacity: 0.78 !important;

    &:hover {
      opacity: 1 !important;
    }
  }

  a.v-item--active,
  .v-input--is-label-active {
    opacity: 1 !important;
    filter: grayscale(0);
  }

  .v-list-item--active.v-list-item:not(
      .v-list-group__header
    ).remove-select-state {
    background-color: transparent !important;

    &:hover {
      background-color: rgba(255, 255, 255, 0.14) !important;
    }
  }

  .v-list-item--link {
    border-top: none;
  }
  .v-list-item--active {
    .v-list-item__content {
      .v-list-item__title {
        font-weight: 500 !important;
      }
    }
  }
  .v-list-group__header__append-icon {
    .v-icon {
      color: var(--v-white-base) !important;
    }
  }
  .v-divider {
    border-color: rgba(255, 255, 255, 0.14) !important;
  }
  .v-list-item--link:hover {
    background-color: rgba(255, 255, 255, 0.1) !important;
  }
  .v-list-item:after {
    min-height: 40px !important;
  }
  .mew-body.font-weight-bold {
    font-weight: 400 !important;
  }
  .v-list-item--active.v-list-item:not(.v-list-group__header) {
    background-color: rgba(45, 255, 254, 0.12) !important;
  }

  .tracking-switch .v-label {
    color: rgba(255, 255, 255, 0.85) !important;
  }
}
</style>
