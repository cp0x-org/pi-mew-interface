<template>
  <v-container class="the-wallet-header">
    <v-row class="d-flex align-center py-2 px-1">
      <v-col cols="12" md="8" class="d-flex align-center flex-wrap py-1">
        <div
          v-if="isOfflineApp"
          class="cp0x-wallet-pill cp0x-wallet-pill--offline"
        >
          <span class="cp0x-wallet-pill__dot" aria-hidden="true" />
          <span>Offline mode &middot; Zero network signing</span>
        </div>
        <button
          v-else
          type="button"
          class="cp0x-wallet-pill"
          title="Switch network or configure Custom RPC"
          @click="openNetwork"
        >
          <span class="cp0x-wallet-pill__dot" aria-hidden="true" />
          <span class="cp0x-wallet-pill__net">{{
            network.type.name_long
          }}</span>
          <span class="cp0x-wallet-pill__sep" aria-hidden="true">&middot;</span>
          <span class="cp0x-wallet-pill__rpc">{{ rpcInfo.source }}</span>
          <v-icon small class="ml-1" color="greenPrimary">
            mdi-chevron-down
          </v-icon>
        </button>
      </v-col>

      <v-col
        cols="12"
        md="4"
        class="d-none d-md-flex align-center justify-end py-1"
      >
        <div v-if="!isOfflineApp" class="align-center d-none d-lg-block">
          <notification-overlay
            v-if="online"
            :invert-icon="$vuetify.theme.dark"
          />
        </div>
      </v-col>
    </v-row>
  </v-container>
</template>

<script>
import { mapGetters, mapState } from 'vuex';
import { EventBus } from '@/core/plugins/eventBus';
import { resolveEffectiveRpc } from '@/core/helpers/runtimeConfig';
import WALLET_TYPES from '@/modules/access-wallet/common/walletTypes';

export default {
  name: 'TheWalletHeader',
  components: {
    notificationOverlay: () =>
      import('@/modules/notifications/ModuleNotifications')
  },
  data() {
    return {
      rpcTick: 0
    };
  },
  computed: {
    ...mapState('wallet', ['isOfflineApp', 'identifier']),
    ...mapState('external', ['selectedEIP6963Info']),
    ...mapState('global', ['online']),
    ...mapGetters('global', ['network']),
    rpcInfo() {
      void this.rpcTick;
      if (this.identifier === WALLET_TYPES.WEB3_WALLET) {
        return {
          source:
            (this.selectedEIP6963Info && this.selectedEIP6963Info.name) ||
            'Browser Extension'
        };
      }
      return resolveEffectiveRpc(this.network);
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
    openNetwork() {
      EventBus.$emit('openNetwork');
    }
  }
};
</script>

<style lang="scss" scoped>
.cp0x-wallet-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--v-greyMedium-base);
  background: var(--v-bgWalletBlock-base);
  color: var(--v-textDark-base);
  font-size: 13px;
  line-height: 1.3;
  cursor: pointer;
  transition: border-color 0.16s ease;

  &:hover {
    border-color: var(--v-greenPrimary-base);
  }

  &--offline {
    cursor: default;
    border-color: rgba(45, 255, 254, 0.35);
  }

  &__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #05c0a5;
    flex-shrink: 0;
  }

  &__net {
    font-weight: 600;
  }

  &__sep {
    opacity: 0.45;
  }

  &__rpc {
    color: var(--v-textMedium-base);
  }
}
</style>
