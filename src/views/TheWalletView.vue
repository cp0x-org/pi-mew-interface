<template>
  <div class="wallet-main">
    <the-wallet-side-menu />
    <v-main>
      <div class="cp0x-wallet-layout">
        <v-container class="pa-2 pa-md-3 flex-grow-1" fluid>
          <the-wallet-header />
          <module-confirmation v-if="address" />
          <router-view />
        </v-container>
        <the-wallet-footer :is-offline-app="isOfflineApp" />
      </div>
    </v-main>
    <module-paper-wallet
      :open="showPaperWallet"
      :close="closePaperWallet"
      @close="closePaperWallet"
    />
  </div>
</template>

<script>
import { mapGetters, mapState, mapActions } from 'vuex';
import { toBN } from 'web3-utils';
import { debounce } from 'lodash';

import handlerWallet from '@/core/mixins/handlerWallet.mixin';
import nodeList from '@/utils/networks';
import {
  ERROR,
  SUCCESS,
  Toast,
  WARNING
} from '@/modules/toast/handler/handlerToast';
import { Web3Wallet } from '@/modules/access-wallet/common';
import { ROUTES_HOME } from '@/core/configs/configRoutes';
import handlerAnalytics from '@/modules/analytics-opt-in/handlers/handlerAnalytics.mixin';
import matchNetwork from '@/core/helpers/matchNetwork';
import { EventBus } from '@/core/plugins/eventBus';

import WALLET_TYPES from '@/modules/access-wallet/common/walletTypes';
import { ROUTES_WALLET } from '@/core/configs/configRoutes';
import HybridWalletInterface from '@/modules/access-wallet/hybrid/handlers/walletInterface';
import sanitizeHex from '@/core/helpers/sanitizeHex';
const INTERVAL = 14000;

export default {
  components: {
    TheWalletSideMenu: () => import('./components-wallet/TheWalletSideMenu'),
    TheWalletHeader: () => import('./components-wallet/TheWalletHeader'),
    TheWalletFooter: () => import('./components-wallet/TheWalletFooter'),
    ModuleConfirmation: () =>
      import('@/modules/confirmation/ModuleConfirmation'),
    ModulePaperWallet: () => import('@/modules/balance/ModulePaperWallet.vue')
  },
  mixins: [handlerWallet, handlerAnalytics],
  data() {
    return {
      showPaperWallet: false,
      manualBlockSubscription: null,
      blockHeaderSub: null,
      rpcEpoch: 0
    };
  },
  computed: {
    ...mapState('wallet', [
      'address',
      'web3',
      'identifier',
      'isOfflineApp',
      'instance'
    ]),
    ...mapState('global', [
      'online',
      'gasPriceType',
      'baseGasPrice',
      'darkMode'
    ]),
    ...mapState('external', [
      'coinGeckoTokens',
      'selectedEIP6963Provider',
      'selectedEIP6963Info'
    ]),
    ...mapGetters('global', [
      'network',
      'gasPrice',
      'isEIP1559SupportedNetwork',
      'hasValidGasQuote'
    ]),
    ...mapGetters('wallet', ['balanceInWei'])
  },
  watch: {
    address(newVal) {
      if (!newVal) {
        this.$router.push({ name: ROUTES_HOME.ACCESS_WALLET.NAME });
      } else {
        const prov = this.web3 && this.web3.currentProvider;
        if (prov && !prov.isBlocked) {
          this.setup();
          this.setTokensAndBalance();
        }
      }
    },
    web3(newVal, oldVal) {
      if (oldVal && oldVal !== newVal) {
        this.teardownSubscriptions(oldVal);
      }
      const prov = newVal && newVal.currentProvider;
      if (
        this.online &&
        !this.isOfflineApp &&
        this.address &&
        newVal &&
        prov &&
        !prov.isBlocked
      ) {
        this.setup();
        this.setTokensAndBalance();
      }
    },
    network(newVal, oldVal) {
      if (this.online && !this.isOfflineApp) {
        this.teardownSubscriptions(this.web3);
        this.setup();
        if (
          (this.identifier === WALLET_TYPES.WALLET_CONNECT ||
            this.identifier === WALLET_TYPES.MEW_WALLET) &&
          newVal.type.chainID !== this.instance.connection.chainId
        ) {
          this.instance.connection.sendAsync(
            {
              method: 'wallet_switchEthereumChain',
              params: [{ chainId: newVal.type.chainID.toString(16) }]
            },
            err => {
              if (err) {
                Toast(
                  'Selected network may not be supported by wallet',
                  {},
                  WARNING
                );
                this.instance.connection.switchEthereumChain(
                  oldVal.type.chainID
                );

                setTimeout(() => {
                  this.setNetwork({
                    network: oldVal,
                    walletType: this.identifier
                  }).then(() => {
                    this.setWeb3Instance();
                  });
                }, 1000);
              }
            }
          );
        }
      }
    }
  },
  mounted() {
    this.$vuetify.theme.dark = this.darkMode;
    EventBus.$on('rpcConfigChanged', this.handleRpcConfigChanged);
    EventBus.$on('openPaperWallet', () => {
      this.showPaperWallet = true;
      this.$router.push({
        name: ROUTES_WALLET.PRINT.NAME
      });
    });
    if (this.online && !this.isOfflineApp) {
      this.setup();
      this.setTokensAndBalance();
      if (this.identifier === WALLET_TYPES.WEB3_WALLET) {
        this.web3Listeners();
      }
      this.checkNetwork();
    }

    if (
      this.identifier === WALLET_TYPES.WALLET_CONNECT ||
      this.identifier === WALLET_TYPES.MEW_WALLET
    ) {
      this.instance.connection.on('session_update', () => {
        this.instance.connection.sendAsync(
          { method: 'eth_requestAccounts' },
          (err, res) => {
            if (res[0].toLowerCase() !== this.address.toLowerCase()) {
              const newWallet = new HybridWalletInterface(
                sanitizeHex(res[0]),
                this.instance.isHardware,
                this.identifier,
                this.instance.txSigner,
                this.instance.msgSigner,
                this.instance.connection,
                this.instance.errorHandler,
                this.instance.meta
              );
              this.setWallet([newWallet]);
            }
          }
        );
      });
    }
  },
  beforeDestroy() {
    EventBus.$off('openPaperWallet');
    EventBus.$off('rpcConfigChanged', this.handleRpcConfigChanged);
    this.teardownSubscriptions(this.web3);
  },
  methods: {
    ...mapActions('wallet', [
      'setBlockNumber',
      'setTokens',
      'setWallet',
      'setWeb3Instance'
    ]),
    ...mapActions('global', [
      'setNetwork',
      'setBaseFeePerGas',
      'updateGasPrice',
      'setValidNetwork'
    ]),
    ...mapActions('external', ['setTokenAndEthBalance', 'setNetworkTokens']),
    teardownSubscriptions(web3Inst) {
      this.rpcEpoch += 1;
      if (this.manualBlockSubscription) {
        clearInterval(this.manualBlockSubscription);
        this.manualBlockSubscription = null;
      }
      if (this.blockHeaderSub) {
        try {
          if (typeof this.blockHeaderSub.unsubscribe === 'function') {
            this.blockHeaderSub.unsubscribe();
          }
        } catch (e) {
          // ignore cleanup failures
        }
        this.blockHeaderSub = null;
      }
      if (web3Inst && web3Inst.eth) {
        try {
          web3Inst.eth.clearSubscriptions();
        } catch (e) {
          // ignore cleanup failures
        }
      }
    },
    handleRpcConfigChanged() {
      // The web3 watcher is the single refresh owner when a replacement
      // verified provider commits; only refresh here if web3 did not change
      // (for example, an explicit manual refresh event on an already-active provider).
      const prov = this.web3 && this.web3.currentProvider;
      if (this.online && !this.isOfflineApp && prov && !prov.isBlocked) {
        if (!this.blockHeaderSub && !this.manualBlockSubscription) {
          this.setup();
        }
      }
    },
    /**
     * set showPaperWallet to false
     * to close the modal
     */
    closePaperWallet() {
      if (this.showPaperWallet) this.$router.go(-1);
      this.showPaperWallet = false;
    },
    setup() {
      this.teardownSubscriptions(this.web3);
      this.processNetworkTokens();
      this.subscribeToBlockNumber();
    },
    async checkNetwork() {
      const matched = await matchNetwork(
        this.network.type.chainID,
        this.identifier,
        this.selectedEIP6963Provider
      );
      this.setValidNetwork(matched);
    },
    processNetworkTokens() {
      this.network.type.tokens.then(res => {
        const tokenMap = new Map();
        res.forEach(item => {
          tokenMap.set(item.address.toLowerCase(), item);
        });
        this.setNetworkTokens(tokenMap);
      });
    },
    setTokensAndBalance() {
      if (this.coinGeckoTokens?.get) {
        this.setTokenAndEthBalance();
      } else {
        this.setTokens([]);
      }
    },
    checkAndSetBaseFee(baseFee) {
      if (baseFee) {
        this.setBaseFeePerGas(toBN(baseFee));
      } else {
        this.setBaseFeePerGas(toBN('0'));
      }
      this.updateGasPrice().catch(() => {});
    },
    pollLatestBlock(epoch, activeWeb3) {
      if (
        epoch !== this.rpcEpoch ||
        !activeWeb3 ||
        activeWeb3 !== this.web3 ||
        !activeWeb3.eth
      ) {
        return;
      }
      if (activeWeb3.currentProvider && activeWeb3.currentProvider.isBlocked) {
        return;
      }
      activeWeb3.eth
        .getBlockNumber()
        .then(bNumber => {
          if (epoch !== this.rpcEpoch || activeWeb3 !== this.web3) return;
          this.setBlockNumber(bNumber);
          return activeWeb3.eth
            .getBlock(bNumber)
            .then(block => {
              if (epoch !== this.rpcEpoch || activeWeb3 !== this.web3) return;
              if (block) {
                this.checkAndSetBaseFee(block.baseFeePerGas);
              }
            })
            .catch(() => {});
        })
        .catch(() => {});
    },
    subscribeToBlockNumber: debounce(function () {
      const activeWeb3 = this.web3;
      if (
        !activeWeb3 ||
        !activeWeb3.eth ||
        (activeWeb3.currentProvider && activeWeb3.currentProvider.isBlocked)
      ) {
        return;
      }
      const epoch = this.rpcEpoch;
      const supportsSub =
        activeWeb3.currentProvider &&
        typeof activeWeb3.currentProvider.supportsSubscriptions === 'function'
          ? activeWeb3.currentProvider.supportsSubscriptions()
          : true;

      if (!supportsSub) {
        this.manualBlockSub(epoch, activeWeb3);
        this.pollLatestBlock(epoch, activeWeb3);
        return;
      }

      this.pollLatestBlock(epoch, activeWeb3);
      const sub = activeWeb3.eth
        .subscribe('newBlockHeaders')
        .on('data', res => {
          if (epoch !== this.rpcEpoch || activeWeb3 !== this.web3) return;
          if (res && res.baseFeePerGas) {
            this.checkAndSetBaseFee(toBN(res.baseFeePerGas));
          } else if (!this.hasValidGasQuote) {
            this.updateGasPrice().catch(() => {});
          }
          if (res && res.number !== undefined) {
            this.setBlockNumber(res.number);
          }
        })
        .on('error', () => {
          if (epoch !== this.rpcEpoch || activeWeb3 !== this.web3) return;
          if (this.blockHeaderSub === sub) {
            this.blockHeaderSub = null;
          }
          try {
            if (typeof sub.unsubscribe === 'function') sub.unsubscribe();
          } catch (e) {
            // ignore cleanup errors
          }
          this.manualBlockSub(epoch, activeWeb3);
        });
      this.blockHeaderSub = sub;
    }, 500),
    /**
     * Checks Metamask chainID on load, switches current network if it doesn't match
     * and setup listeners for metamask changes
     */
    web3Listeners() {
      if (this.selectedEIP6963Provider?.on) {
        this.selectedEIP6963Provider.on('chainChanged', this.findAndSetNetwork);
        this.selectedEIP6963Provider.on('accountsChanged', this.setWeb3Account);
      }
    },
    /**
     * sets an interval that will query the block number
     * functioning similarly to eth_subscribe newHeads
     */
    manualBlockSub(epoch, activeWeb3) {
      if (this.manualBlockSubscription) {
        clearInterval(this.manualBlockSubscription);
        this.manualBlockSubscription = null;
      }
      const targetEpoch = epoch !== undefined ? epoch : this.rpcEpoch;
      const targetWeb3 = activeWeb3 || this.web3;
      this.manualBlockSubscription = setInterval(() => {
        if (targetEpoch !== this.rpcEpoch || targetWeb3 !== this.web3) {
          clearInterval(this.manualBlockSubscription);
          this.manualBlockSubscription = null;
          return;
        }
        this.pollLatestBlock(targetEpoch, targetWeb3);
      }, INTERVAL);
    },
    async findAndSetNetwork() {
      if (
        this.selectedEIP6963Provider &&
        this.identifier === WALLET_TYPES.WEB3_WALLET
      ) {
        const networkId = await this.selectedEIP6963Provider?.request({
          method: 'eth_chainId'
        });

        const foundNetwork = Object.values(nodeList).find(item => {
          if (toBN(networkId).eq(toBN(item[0].type.chainID))) return item;
        });
        if (this.selectedEIP6963Provider) {
          try {
            if (foundNetwork) {
              this.web3.eth.clearSubscriptions();
              await this.setNetwork({
                network: foundNetwork[0],
                walletType: this.identifier
              });
              await this.setWeb3Instance(this.selectedEIP6963Provider);
              this.setValidNetwork(true);
              this.$emit('newNetwork');
              Toast(
                `Switched network to: ${foundNetwork[0].type.name}`,
                {},
                SUCCESS
              );
            } else {
              this.setValidNetwork(false);
              Toast("Current wallet's network is unsupported", {}, ERROR);
            }
          } catch (er) {
            Toast('There was an error switching networks', {}, ERROR);
          }
        } else {
          Toast(
            "Can't find matching nodes for selected Web3 Wallet node! Web3 Wallet may not function properly. Please select a supported node",
            {},
            WARNING
          );
        }
      }
    },
    setWeb3Account(acc) {
      const wallet = new Web3Wallet(acc[0]);
      this.setWallet([wallet, this.selectedEIP6963Provider]);
    }
  }
};
</script>

<style lang="scss">
.survey-dialog {
  &.position-right {
    position: absolute !important;
    right: 30px !important;
    top: 55% !important;
  }

  .v-expansion-panel-content__wrap {
    padding: 0 0 32px 0 !important;
  }
}
</style>

<style lang="scss" scoped>
.inner-container {
  background-color: white;
  border-top: 8px solid var(--v-greenPrimary-base);
}

.wallet-main {
  background-color: var(--v-bgWallet-base);
  min-height: 100vh;
  display: flex;
  flex-direction: column;

  ::v-deep .v-main {
    flex: 1 1 auto;
  }

  ::v-deep .v-main__wrap {
    display: flex;
    flex-direction: column;
  }
}

.cp0x-wallet-layout {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
}
</style>
