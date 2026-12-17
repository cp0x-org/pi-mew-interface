<template>
  <mew-overlay
    :show-overlay="open"
    title="Access Wallet with Mobile Apps"
    content-size="large"
    :close="close"
  >
    <div style="max-width: 650px; width: 100%" class="mx-auto mb-n5 pt-5">
      <div v-for="(btn, key) in buttons" :key="key">
        <mew-button
          has-full-width
          color-theme="greyMedium"
          btn-style="outline"
          style="height: 160px"
          class="mb-5"
          @click.native="btn.fn"
        >
          <div
            class="d-flex align-center justify-space-between px-2"
            style="width: 100%"
          >
            <div class="mew-heading-2 textDark--text">{{ btn.label }}</div>
            <v-img
              :src="btn.icon"
              max-width="90px"
              min-width="40px"
              class="px-4 px-sm-3"
              contain
            />
          </div>
        </mew-button>
      </div>
    </div>
  </mew-overlay>
</template>

<script>
import { mapActions } from 'vuex';

import { Toast, SENTRY } from '@/modules/toast/handler/handlerToast';
import { WalletConnectWallet } from '@/modules/access-wallet/hybrid/handlers';
import { ROUTES_WALLET } from '@/core/configs/configRoutes';
import { getWalletConnectProjectId } from '@/core/helpers/runtimeConfig';
import { EventBus } from '@/core/plugins/eventBus';

export default {
  name: 'ModuleAccessWalletMobile',
  props: {
    open: {
      type: Boolean,
      default: false
    },
    close: {
      type: Function,
      default: () => {}
    }
  },
  data() {
    return {
      configTick: 0
    };
  },
  computed: {
    hasWalletConnect() {
      void this.configTick;
      return Boolean(getWalletConnectProjectId());
    },
    buttons() {
      if (!this.hasWalletConnect) {
        return [];
      }
      return [
        {
          label: 'WalletConnect',
          icon: require('@/assets/images/icons/icon-wallet-connect.svg'),
          fn: () => {
            this.openWalletConnect();
          }
        }
      ];
    }
  },
  mounted() {
    EventBus.$on('runtimeConfigUpdated', this.bumpConfigTick);
  },
  beforeDestroy() {
    EventBus.$off('runtimeConfigUpdated', this.bumpConfigTick);
  },
  methods: {
    ...mapActions('wallet', ['setWallet']),
    bumpConfigTick() {
      this.configTick += 1;
    },
    openWalletConnect() {
      try {
        WalletConnectWallet()
          .then(_newWallet => {
            this.setWallet([_newWallet]).then(() => {
              this.$router.push({ name: ROUTES_WALLET.DASHBOARD.NAME });
            });
          })
          .catch(e => {
            WalletConnectWallet.errorHandler(e);
          });
      } catch (e) {
        Toast(e.message, {}, SENTRY);
      }
    }
  }
};
</script>

<style lang="scss" scoped></style>
