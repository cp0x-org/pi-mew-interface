<template>
  <div class="mew-component--side-info-network">
    <white-sheet :sideinfo="!mobile" class="py-5">
      <div class="textDark--text px-5 px-lg-7 mew-heading-2 mb-2">
        {{ $t('common.network') }}
      </div>
      <div class="px-3">
        <v-btn
          v-if="show"
          depressed
          color="buttonGrayLight"
          class="title-button bs-button"
          width="100%"
          height="70px"
          @click.native="openNetworkOverlay"
        >
          <div
            class="d-flex align-center justify-space-between text-transform--none text-decoration--none"
            style="width: 100%"
          >
            <div class="text-left">
              <div class="mew-heading-3 mb-1">{{ fullName }}</div>
              <div class="textMedium--text" style="font-size: 12px">
                Last Block: {{ lastBlock }}
              </div>
              <div class="greenPrimary--text" style="font-size: 11px">
                {{ rpcSourceLabel }}
              </div>
            </div>
            <div
              class="custom-token-container d-flex align-center justify-center"
            >
              <img width="40px" :src="icon" />
            </div>
          </div>
        </v-btn>
      </div>
    </white-sheet>
  </div>
</template>

<script>
import { mapGetters, mapState } from 'vuex';

import { formatIntegerToString } from '@/core/helpers/numberFormatHelper';
import WALLET_TYPES from '../access-wallet/common/walletTypes';
import { ROUTES_HOME, ROUTES_WALLET } from '@/core/configs/configRoutes';
import { EventBus } from '@/core/plugins/eventBus';
import { resolveEffectiveRpc } from '@/core/helpers/runtimeConfig';

export default {
  name: 'ModuleNetwork',
  beforeRouteLeave(to, from, next) {
    if (to.name == ROUTES_HOME.ACCESS_WALLET.NAME) {
      next({ name: ROUTES_WALLET.DASHBOARD.NAME });
    } else {
      next();
    }
  },
  props: {
    mobile: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      rpcTick: 0
    };
  },
  computed: {
    ...mapState('wallet', [
      'blockNumber',
      'identifier',
      'isHardware',
      'isOfflineApp'
    ]),
    ...mapState('global', ['validNetwork']),
    ...mapState('external', ['selectedEIP6963Provider', 'selectedEIP6963Info']),
    ...mapGetters('global', ['network']),
    rpcSourceLabel() {
      void this.rpcTick;
      if (this.isOfflineApp) return 'Offline mode';
      if (this.identifier === WALLET_TYPES.WEB3_WALLET) {
        return (
          (this.selectedEIP6963Info && this.selectedEIP6963Info.name) ||
          'Browser Extension'
        );
      }
      return resolveEffectiveRpc(this.network).source;
    },
    fullName() {
      return this.network.type.name_long;
    },
    lastBlock() {
      return formatIntegerToString(this.blockNumber);
    },
    icon() {
      return this.network.type.icon;
    },
    show() {
      let switchNetworkWeb3Supported = false;
      if (this.selectedEIP6963Provider) {
        const isMetaMask =
          this.selectedEIP6963Provider.isMetaMask &&
          !this.selectedEIP6963Provider.hasOwnProperty('isTrust') &&
          !this.selectedEIP6963Provider.hasOwnProperty('isMEWwallet');
        const isMEWwallet =
          this.selectedEIP6963Provider.isMetaMask &&
          this.selectedEIP6963Provider.isMEWwallet &&
          this.selectedEIP6963Provider.isTrust;
        switchNetworkWeb3Supported = isMetaMask || isMEWwallet;
      }

      return (
        this.identifier !== WALLET_TYPES.WEB3_WALLET ||
        switchNetworkWeb3Supported
      );
    }
  },
  mounted() {
    EventBus.$on('rpcConfigChanged', this.bumpRpcTick);
  },
  beforeDestroy() {
    EventBus.$off('rpcConfigChanged', this.bumpRpcTick);
  },
  methods: {
    bumpRpcTick() {
      this.rpcTick += 1;
    },
    openNetworkOverlay() {
      EventBus.$emit('openNetwork');
    }
  }
};
</script>

<style lang="scss" scoped>
.custom-token-container {
  border: 2px solid #edf0f5;
  border-radius: 12px;
  width: 52px;
  height: 52px;
  background-color: white;
}
</style>

<style lang="scss">
.mew-component--side-info-network {
  .title-button {
    padding: 8px 16px;
    width: 294px;
    height: 68px;
    border-radius: 10px;

    &:hover {
      .custom-token-container {
        background-color: white;
      }
    }
  }
}
</style>
