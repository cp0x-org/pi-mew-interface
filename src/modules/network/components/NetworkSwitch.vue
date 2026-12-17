<template>
  <div class="module-network-switch full-width">
    <v-row
      v-if="!shouldFilter && hasNetworks"
      class="align-end justify-center justify-sm-space-between pa-0"
    >
      <!-- ===================================================================================== -->
      <!-- Toggle: Main/Test/All -->
      <!-- ===================================================================================== -->
      <div
        class="align-center align-sm-end justify-center pr-sm-3 pb-sm-3 order-sm-2 mt-10 mt-sm-0"
      >
        <v-btn-toggle
          v-model="toggleType"
          mandatory
          active-class="buttonToggleDark white--text alig-end"
        >
          <v-btn small>Main</v-btn>
          <v-btn small>Test</v-btn>
          <v-btn small>All</v-btn>
        </v-btn-toggle>
      </div>

      <!-- ===================================================================================== -->
      <!-- Search Data -->
      <!-- ===================================================================================== -->
      <v-col cols="12" sm="7" class="order-sm-1">
        <mew-search
          placeholder="Find Network"
          :value="searchInput"
          @input="setSearch"
        />
      </v-col>
    </v-row>

    <!-- ===================================================================================== -->
    <!-- Empty Search Message -->
    <!-- ===================================================================================== -->
    <app-user-msg-block
      v-if="showEmptySearch || shouldFilter"
      :message="emptySearchMes"
      :is-alert="shouldFilter"
      class="mt-5"
    />

    <!-- ===================================================================================== -->
    <!-- Networks -->
    <!-- ===================================================================================== -->
    <v-radio-group
      v-model="networkSelected"
      :class="networks.length > 10 ? 'network-container' : ''"
    >
      <v-container
        v-for="(network, i) in networks"
        :key="network.name + network.chainID"
        :class="[
          { 'network-border-first': i === 0 },
          { 'network-border-last': i + 1 === networks.length },
          'py-4 px-5 network-border'
        ]"
      >
        <v-row class="pa-0 mew-body align-center justify-start">
          <!-- ===================================================================================== -->
          <!-- Icon -->
          <!-- ===================================================================================== -->
          <mew-token-container :img="network.icon" size="24px" />
          <!-- ===================================================================================== -->
          <!-- Symbol/Name -->
          <!-- ===================================================================================== -->
          <div class="textDark--text Capitalize pl-3">
            {{ network.name }}
          </div>
          <div class="px-2 textLight--text">-</div>
          <div
            :class="[
              'textLight--text',
              $vuetify.breakpoint.smAndDown ? 'network-long-name' : ''
            ]"
          >
            {{ network.name_long }}
          </div>
          <v-spacer />

          <!-- ===================================================================================== -->
          <!-- Radio -->
          <!-- ===================================================================================== -->
          <v-radio
            :value="network.name"
            :class="['py-2 mb-0']"
            :disabled="networkLoading"
          >
          </v-radio>
        </v-row>
      </v-container>
    </v-radio-group>

    <div v-if="!isOfflineApp && isWallet" class="cp0x-custom-rpc mt-6 pa-4">
      <template v-if="isWeb3Wallet">
        <div class="d-flex align-center justify-space-between mb-1 flex-wrap">
          <div class="mew-heading-4 font-weight-bold textDark--text">
            RPC Connection ({{ network.type.name_long }})
          </div>
          <span class="cp0x-custom-rpc__source">
            Active: {{ activeRpcInfo.source }}
          </span>
        </div>
        <div class="textMedium--text" style="font-size: 12px">
          Connected via browser extension. Network RPC endpoints are managed
          directly inside your wallet extension.
        </div>
      </template>
      <template v-else>
        <div class="d-flex align-center justify-space-between mb-2 flex-wrap">
          <div class="mew-heading-4 font-weight-bold textDark--text">
            Custom RPC for {{ network.type.name_long }} (Chain ID
            {{ network.type.chainID }})
          </div>
          <span class="cp0x-custom-rpc__source">
            Active: {{ activeRpcInfo.source }}
          </span>
        </div>
        <div class="textMedium--text mb-3" style="font-size: 12px">
          Enter an HTTPS or HTTP endpoint (for example, http://localhost:8545).
          Saved locally in this browser only.
        </div>
        <v-text-field
          v-model="customRpcInput"
          outlined
          dense
          hide-details="auto"
          placeholder="https://... or http://localhost:8545"
          :error-messages="customRpcError"
          :disabled="customRpcSaving"
        />
        <div class="d-flex align-center mt-3 flex-wrap">
          <v-btn
            color="greenPrimary"
            class="white--text text-none mr-2 mb-1"
            depressed
            small
            :loading="customRpcSaving"
            :disabled="!customRpcInput || customRpcSaving || networkLoading"
            @click="saveCustomRpc"
          >
            Verify &amp; Save RPC
          </v-btn>
          <v-btn
            v-if="hasCustomRpc"
            outlined
            color="textMedium"
            class="text-none mb-1"
            small
            :disabled="customRpcSaving || networkLoading"
            @click="resetCustomRpc"
          >
            Reset to default
          </v-btn>
        </div>
      </template>
    </div>
  </div>
</template>

<script>
import { mapActions, mapGetters, mapState } from 'vuex';
import { debounce } from 'lodash';

import * as nodes from '@/utils/networks/nodes';
import * as types from '@/utils/networks/types';
import { Toast, SUCCESS, ERROR } from '@/modules/toast/handler/handlerToast';
import { EventBus } from '@/core/plugins/eventBus';
import {
  getRawCustomRpc,
  restoreRawCustomRpc,
  isValidRpcUrl,
  setCustomRpc,
  clearCustomRpc,
  resolveEffectiveRpc,
  verifyRpcChainId
} from '@/core/helpers/runtimeConfig';

import handlerAnalytics from '@/modules/analytics-opt-in/handlers/handlerAnalytics.mixin';
import WALLET_TYPES from '@/modules/access-wallet/common/walletTypes';

export default {
  name: 'NetworkSwitch',
  mixins: [handlerAnalytics],
  props: {
    isWallet: { type: Boolean, default: true },
    /** Set this prop to pass specific networks to be displayed */
    filterTypes: { type: Array, default: () => [] },
    /** Set this prop to false if device does not support networks */
    hasNetworks: { type: Boolean, default: true }
  },
  data() {
    return {
      networkSelectedBefore: null,
      networkSelected: null,
      nodes: nodes,
      toggleType: 0,
      searchInput: '',
      networkLoading: false,
      customRpcInput: '',
      customRpcError: '',
      customRpcSaving: false,
      rpcRefreshTick: 0
    };
  },
  computed: {
    ...mapGetters('global', ['network']),
    ...mapState('global', ['validNetwork']),
    ...mapState('external', ['selectedEIP6963Provider', 'selectedEIP6963Info']),
    ...mapState('wallet', ['identifier', 'instance', 'isOfflineApp']),
    isWeb3Wallet() {
      return this.identifier === WALLET_TYPES.WEB3_WALLET;
    },
    activeRpcInfo() {
      void this.rpcRefreshTick;
      if (this.isWeb3Wallet) {
        return {
          source:
            (this.selectedEIP6963Info && this.selectedEIP6963Info.name) ||
            'Browser Extension',
          isCustom: false
        };
      }
      return resolveEffectiveRpc(this.network);
    },
    hasCustomRpc() {
      void this.rpcRefreshTick;
      return Boolean(getRawCustomRpc(this.network.type.chainID));
    },
    isSwap() {
      return this.$route.name === 'Swap';
    },
    isNFTManager() {
      return this.$route.name === 'NFTManager';
    },
    shouldFilter() {
      return this.isSwap || this.isNFTManager;
    },
    /**
     * Property returns sorted network names alphabetically in this order: ETH, main and then test networks
     * @returns {string[]}
     */
    typeNames() {
      if (this.hasNetworks) {
        const unsorted =
          this.filterTypes.length > 0
            ? [...this.filterTypes]
            : Object.keys(types);
        unsorted.splice(unsorted.indexOf('ETH'), 1);
        unsorted.sort();
        const test = unsorted.filter(item => {
          return types[item].isTestNetwork;
        });
        const main = unsorted.filter(item => {
          return !types[item].isTestNetwork;
        });
        const sorted = main.concat(test);
        sorted.unshift('ETH');
        return sorted;
      }
      return [];
    },
    /**
     * Property returns filter networks list based on search input and toggle  type
     * @returns {object[]}
     */
    networks() {
      let allNetworks = [];
      this.typeNames.forEach(item => {
        allNetworks.push(types[item]);
      });
      if (this.identifier === WALLET_TYPES.MEW_WALLET) {
        allNetworks = allNetworks.filter(
          item =>
            item.name === types.ETH.name ||
            item.name === types.BSC.name ||
            item.name === types.POL.name ||
            item.name === types.BASE.name ||
            item.name === types.ARB.name ||
            item.name === types.OP.name
        );
      } else if (this.isSwap) {
        allNetworks = allNetworks.filter(
          item =>
            item.name === types.ETH.name ||
            item.name === types.BSC.name ||
            item.name === types.POL.name ||
            item.name === types.ROOTSTOCK.name ||
            item.name === types.ETC.name ||
            item.name === types.XDC.name ||
            item.name === types.MOONBEAM.name ||
            item.name === types.MOONRIVER.name ||
            item.name === types.AURORA.name ||
            item.name === types.ARB.name ||
            item.name === types.FTM.name ||
            item.name === types.OP.name ||
            item.name === types.COTI.name
        );
      } else if (this.isNFTManager) {
        allNetworks = allNetworks.filter(
          item =>
            item.name === types.ETH.name ||
            item.name === types.BSC.name ||
            item.name === types.POL.name ||
            item.name === types.XLAYER.name ||
            item.name === types.MOONBEAM.name ||
            item.name === types.MOONRIVER.name ||
            item.name === types.AURORA.name ||
            item.name === types.ARB.name ||
            item.name === types.FTM.name ||
            item.name === types.OP.name
        );
      }
      if (this.searchInput && this.searchInput !== '') {
        return allNetworks.filter(item =>
          this.hasString(item.name, item.name_long)
        );
      }
      if (this.toggleType === 0) {
        return allNetworks.filter(item => !item.isTestNetwork);
      }
      if (this.toggleType === 1) {
        return allNetworks.filter(item => item.isTestNetwork);
      }
      return allNetworks;
    },
    /**
     * Property shows invalid search if user included input and networks length is 0
     * @returns {boolean}
     */
    showEmptySearch() {
      return (
        this.searchInput &&
        this.searchInput !== '' &&
        this.networks.length === 0
      );
    },
    /**
     * Property shows search input string
     * @returns {object}
     */
    emptySearchMes() {
      const msgTitle = this.$route.name === 'Swap' ? 'Swap' : 'NFT Manager';
      if (this.shouldFilter && this.typeNames.length === 0) {
        return {
          title: `${msgTitle} is not supported on your device`,
          subtitle: ''
        };
      }
      if (this.typeNames.length === 0) {
        return {
          title: 'Changing a network is not supported on your device',
          subtitle: ''
        };
      }
      return {
        title: this.shouldFilter
          ? `${msgTitle} is only available on these networks`
          : '',
        subtitle: this.shouldFilter
          ? 'Select different feature to see all networks.'
          : 'We do not have a network with this name.'
      };
    }
  },
  watch: {
    network: {
      handler: function (newVal, oldVal) {
        if (newVal.type.name !== oldVal.type.name) {
          this.networkSelected = newVal.type.name;
          this.syncCustomRpcInput();
        }
      },
      deep: true
    },
    networkSelected(value) {
      if (!!value && (value !== this.network.type.name || !this.validNetwork)) {
        this.networkLoading = true;
        this.setNetworkDebounced(value);
      }
    },
    searchInput(newVal, oldVal) {
      /**
       * Set current network to prevent undefined networkSelected value
       */
      if (this.networks.length > 0) {
        this.networkSelected = this.networkSelectedBefore;
      }

      if (newVal != oldVal && (!oldVal || oldVal === '')) {
        this.toggleType = 2;
      }
    },
    validNetwork(val) {
      this.networkSelected = val ? this.network.type.name : null;
    },
    /**
     * Set networkSelected on toggle change, if network is in the list
     */
    toggleType() {
      if (!this.networkSelected) {
        if (
          this.networks.filter(item => item.name === this.network.type.name)
            .length > 0
        ) {
          this.networkSelected = this.validNetwork
            ? this.network.type.name
            : '';
        }
      }
    }
  },
  mounted() {
    this.networkSelected = this.validNetwork ? this.network.type.name : '';
    this.networkSelectedBefore = this.networkSelected;
    this.syncCustomRpcInput();
  },
  methods: {
    ...mapActions('wallet', ['setWeb3Instance']),
    ...mapActions('global', ['setNetwork', 'setValidNetwork']),
    /**
     * Method checks whether symbol or name has searchInput substring
     * @returns {boolean}
     */
    hasString(symbol, name) {
      return (
        symbol.toLowerCase().includes(this.searchInput.toLowerCase()) ||
        name.toLowerCase().includes(this.searchInput.toLowerCase())
      );
    },
    /**
     * Method sets SearchInout on mew-search input event
     * @returns {boolean}
     */
    setSearch(newVal) {
      this.searchInput = newVal;
    },
    /**
     * Debounce network switch from user input
     * @return {void}
     */
    setNetworkDebounced: debounce(function (value) {
      this.savePreviousNetwork();

      const found = Object.values(this.nodes).filter(item => {
        if (item.type.name === value) {
          return item;
        }
      });
      this.setValidNetwork(true);
      this.setNetwork({
        network: found[0],
        walletType: this.instance?.identifier || ''
      })
        .then(() => {
          this.networkLoading = false;
          if (this.isWallet) {
            this.networkSelected = this.validNetwork
              ? this.network.type.name
              : '';
            const setNetworkCall =
              this.identifier === WALLET_TYPES.WEB3_WALLET
                ? this.setWeb3Instance(this.selectedEIP6963Provider)
                : this.setWeb3Instance();
            setNetworkCall.then(res => {
              if (!res || res.ok !== false) {
                Toast(
                  `Switched network to: ${found[0].type.name}`,
                  {},
                  SUCCESS
                );
                this.$emit('newNetwork');
              }
            });
          } else {
            this.setWeb3Instance();
          }
        })
        .catch(e => {
          this.setValidNetwork(false);
          this.networkSelected = this.validNetwork
            ? this.network.type.name
            : '';
          this.networkLoading = false;
          Toast(e, {}, ERROR);
        });
    }, 1000),
    /**
     * Backup current network value
     */
    savePreviousNetwork() {
      if (this.networkSelected) {
        this.networkSelectedBefore = this.networkSelected;
      }
    },
    syncCustomRpcInput() {
      const raw = getRawCustomRpc(this.network.type.chainID);
      this.customRpcInput = raw;
      this.customRpcError =
        raw && !isValidRpcUrl(raw)
          ? 'Saved Custom RPC uses an unsupported protocol. Update to an https:// URL or click Reset to default.'
          : '';
    },
    async saveCustomRpc() {
      if (this.isWeb3Wallet || this.networkLoading) return;
      const candidate = (this.customRpcInput || '').trim();
      const chainId = this.network.type.chainID;
      const prevCustom = getRawCustomRpc(chainId);
      this.customRpcError = '';
      this.customRpcSaving = true;
      try {
        await verifyRpcChainId(candidate, chainId);
        setCustomRpc(chainId, candidate);
        this.rpcRefreshTick += 1;
        const result = await this.setWeb3Instance({
          preserveOnFailure: true
        });
        if (!result || !result.ok) {
          try {
            restoreRawCustomRpc(chainId, prevCustom);
          } catch (rollbackErr) {
            // ignore rollback error
          }
          this.rpcRefreshTick += 1;
          if (result && result.wasPendingPlaceholder && !result.stale) {
            await this.setWeb3Instance();
          }
          throw (
            (result && result.error) ||
            new Error('Failed to activate Custom RPC endpoint')
          );
        }
        EventBus.$emit('rpcConfigChanged');
        Toast(
          `Connected to Custom RPC for ${this.network.type.name}`,
          {},
          SUCCESS
        );
        this.$emit('newNetwork');
      } catch (e) {
        this.customRpcError =
          e && e.message ? e.message : 'Failed to verify Custom RPC';
      } finally {
        this.customRpcSaving = false;
      }
    },
    async resetCustomRpc() {
      if (this.isWeb3Wallet || this.networkLoading) return;
      const chainId = this.network.type.chainID;
      const prevCustom = getRawCustomRpc(chainId);
      this.customRpcError = '';
      this.customRpcSaving = true;
      try {
        clearCustomRpc(chainId);
        this.rpcRefreshTick += 1;
        const result = await this.setWeb3Instance({
          preserveOnFailure: true
        });
        if (!result || !result.ok) {
          if (prevCustom) {
            try {
              restoreRawCustomRpc(chainId, prevCustom);
            } catch (rollbackErr) {
              // ignore rollback error
            }
            this.rpcRefreshTick += 1;
          }
          if (result && result.wasPendingPlaceholder && !result.stale) {
            await this.setWeb3Instance();
          }
          throw (
            (result && result.error) ||
            new Error('Failed to activate default RPC endpoint')
          );
        }
        this.customRpcInput = '';
        EventBus.$emit('rpcConfigChanged');
        Toast(
          `Restored default RPC for ${this.network.type.name}`,
          {},
          SUCCESS
        );
      } catch (e) {
        this.customRpcError =
          e && e.message ? e.message : 'Failed to reset Custom RPC';
      } finally {
        this.customRpcSaving = false;
      }
    }
  }
};
</script>

<style lang="scss" scoped>
$borderNetwork: 1px solid #ececec;

.network-container {
  max-height: 300px;
  overflow-y: scroll;
  overflow-x: hidden;
}

.network-border {
  border-bottom: $borderNetwork;
  border-right: $borderNetwork;
  border-left: $borderNetwork;
}

.network-border-first {
  border-top: $borderNetwork;
  border-radius: 4px 4px 0px 0px;
}

.network-border-last {
  border-radius: 0px 0px 4px 4px;
}

.mint-me-color {
  filter: brightness(0) saturate(100%) invert(90%) sepia(3%) saturate(5171%)
    hue-rotate(348deg) brightness(92%) contrast(63%);
}

.network-long-name {
  max-width: 90px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cp0x-custom-rpc {
  border: 1px solid var(--v-greyMedium-base);
  border-radius: 10px;
  background: var(--v-bgWalletBlockDark-base);

  &__source {
    font-size: 12px;
    font-weight: 600;
    color: var(--v-greenPrimary-base);
  }
}
</style>
