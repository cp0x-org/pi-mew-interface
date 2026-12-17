<template>
  <div class="core--components--app-transaction-fee">
    <!--
    =====================================================
      AppModal
    =====================================================
    -->
    <app-modal
      :show="openHighFeeNote"
      :close="closeHighFeeNote"
      :has-buttons="false"
    >
      <template #dialogBody>
        <div class="mew-heading-1 mb-2">How are fees determined?</div>
        <div class="mt-6 textLight--text">
          Transaction fees are set by the Ethereum network, not by cp0x. We
          cannot influence network gas prices and receive zero fee from your
          transactions.
        </div>
        <div class="mew-heading-1 my-2 mt-6">What should I do?</div>
        <div class="mt-6 textLight--text">
          If you are not in a hurry, you can choose the “Normal” priority
          setting, or switch to a supported L2 network such as Arbitrum,
          Optimism, Base, or Polygon.
        </div>
      </template>
    </app-modal>
    <!--
    =====================================================
      AppNetworkSettings
    =====================================================
    -->
    <app-network-settings-modal
      :close="closeGasPrice"
      :gas-price-modal="gasPriceModal"
      :not-enough-eth="notEnoughEth"
      :cost-in-eth="costInEth"
      :tx-fee-formatted="txFeeFormatted"
      :tx-fee-usd="feeInUsd"
      :total-gas-limit="totalGasLimit"
      @onLocalGasPrice="handleLocalGasPrice"
      @close="closeGasPrice"
    />

    <!--
    =====================================================
      Title
    =====================================================
    -->
    <div class="d-flex align-center mb-2">
      <div class="mew-heading-3 ml-2">
        {{ hasGasPriceOption ? 'Estimated Fee' : 'Transaction Fee' }}
      </div>
    </div>

    <!--
    =====================================================
      Loader: present when loading Fee
    =====================================================
    -->
    <div v-show="gettingFee || !showFee" style="max-width: 556px">
      <v-skeleton-loader type="heading" class="mt-2 px-sm-2 align-center" />
      <v-skeleton-loader
        type="heading"
        class="mt-2 px-sm-2 align-center d-block d-sm-none"
      />
      <div
        v-if="showFee && !hasValidGasQuote"
        class="d-flex align-center justify-space-between mt-2 px-2"
      >
        <span class="mew-label textLight--text">
          {{
            gasQuoteFailed
              ? 'Unable to fetch current network fee from RPC.'
              : 'Fetching current network fee...'
          }}
        </span>
        <v-btn
          x-small
          text
          color="greenPrimary"
          :loading="retryingGasQuote"
          @click="retryGasQuote"
        >
          Retry
        </v-btn>
      </div>
    </div>

    <v-row v-if="!gettingFee && showFee">
      <v-col cols="12">
        <!--
      =====================================================
        Transaction fee selector button
      =====================================================
      -->
        <div class="d-flex align-center justify-space-between flex-wrap mb-2">
          <div class="d-flex align-center flex-wrap flex-grow-1">
            <v-btn
              color="buttonGrayLight"
              depressed
              class="text-transform--initial"
              :disabled="hasGasPriceOption || error !== ''"
              @click="openGasPriceModal"
            >
              <div class="d-flex align-center">
                <div
                  :class="hasError ? 'redPrimary--text' : 'textMedium--text'"
                >
                  {{ feeInUsd }}
                </div>
                <v-icon
                  :color="hasError ? 'redPrimary' : ''"
                  small
                  class="mx-2"
                >
                  mdi-arrow-right
                </v-icon>
                <div class="d-flex align-center">
                  <v-icon :color="hasError ? 'redPrimary' : ''" small>
                    mdi-clock-outline
                  </v-icon>
                  <div :class="hasError ? 'redPrimary--text' : ''">
                    {{ timeWillTake }}
                  </div>
                </div>
                <v-icon
                  v-if="!hasGasPriceOption"
                  :color="hasError ? 'redPrimary' : ''"
                  class="ml-3"
                >
                  mdi-chevron-down
                </v-icon>
              </div>
            </v-btn>
            <div
              :class="hasError ? 'redPrimary--text' : 'textLight--text'"
              class="ml-3 py-1"
            >
              {{ txFeeFormatted }} {{ network.type.currencyName }}
            </div>
          </div>
          <div v-if="fromEth">
            <div class="py-2 ml-2 text-right">
              <div class="textMedium--text">
                <span class="mr-2 textMedium--text">Total:</span>
                {{ actualCostFormatted }} {{ network.type.currencyName }}
              </div>
            </div>
          </div>
        </div>

        <!--
      =====================================================
        Not enough balance warning / Error
      =====================================================
      -->
        <div class="d-flex flex-wrap justify-space-between">
          <div
            v-if="!gettingFee && hasError"
            :class="[hasError ? 'redPrimary--text' : '']"
            class="ml-2"
          >
            {{ error }}
          </div>
          <div>
            <div
              v-if="isEthNetwork"
              class="ml-2 greenPrimary--text cursor--pointer user-select--none"
              @click="showHighNote"
            >
              How are fees determined?
            </div>
          </div>
        </div>
      </v-col>
    </v-row>
  </div>
</template>

<script>
import { mapGetters, mapActions, mapState } from 'vuex';
import BigNumber from 'bignumber.js';
import { fromWei } from 'web3-utils';

import {
  formatFiatValue,
  formatFloatingPointValue
} from '@/core/helpers/numberFormatHelper';
import { estimatedTime } from '@/core/helpers/gasPriceHelper';
import { Toast, ERROR } from '@/modules/toast/handler/handlerToast';

export default {
  name: 'AppTransactionFee',
  components: {
    AppNetworkSettingsModal: () => import('./AppNetworkSettingsModal.vue')
  },
  props: {
    showFee: {
      type: Boolean,
      default: false
    },
    gettingFee: {
      type: Boolean,
      default: false
    },
    error: {
      type: String,
      default: ''
    },
    txFee: {
      type: String,
      default: '0'
    },
    totalCost: {
      type: String,
      default: '0'
    },
    notEnoughEth: {
      type: Boolean,
      default: false
    },
    fromEth: {
      type: Boolean,
      default: false
    },
    totalGasLimit: {
      type: String,
      default: '0'
    }
  },
  data() {
    return {
      gasPriceModal: false,
      openHighFeeNote: false,
      interval: null,
      retryInterval: null,
      retryingGasQuote: false,
      gasQuoteFailed: false
    };
  },
  computed: {
    ...mapGetters('external', ['fiatValue']),
    ...mapGetters('global', [
      'network',
      'isEthNetwork',
      'gasPriceByType',
      'hasValidGasQuote'
    ]),
    ...mapGetters('wallet', ['hasGasPriceOption']),
    ...mapState('wallet', ['web3', 'isOfflineApp']),
    ...mapState('global', ['gasPriceType', 'preferredCurrency', 'online']),
    txFeeInEth() {
      return fromWei(this.txFee);
    },
    costInEth() {
      const cost = new BigNumber(this.totalCost).toFixed();
      return fromWei(cost);
    },
    txFeeFormatted() {
      return formatFloatingPointValue(this.txFeeInEth).value;
    },
    actualCostFormatted() {
      return formatFloatingPointValue(this.costInEth).value;
    },
    feeInUsd() {
      const value = formatFiatValue(
        BigNumber(this.txFeeInEth).times(this.fiatValue).toFixed(2),
        { currency: this.preferredCurrency }
      ).value;
      return value;
    },
    hasError() {
      return this.error !== '';
    },
    timeWillTake() {
      return estimatedTime(this.gasPriceType);
    }
  },
  watch: {
    gasPriceModal() {
      clearInterval(this.interval);
      this.interval = this.setGasPriceInterval();
    },
    hasValidGasQuote(val) {
      if (val) {
        this.gasQuoteFailed = false;
      }
    }
  },
  mounted() {
    // update gasprice every 2 minutes
    this.interval = this.setGasPriceInterval();
    this.retryInterval = setInterval(() => {
      const prov = this.web3 && this.web3.currentProvider;
      if (
        !this.hasValidGasQuote &&
        this.online &&
        !this.isOfflineApp &&
        prov &&
        !prov.isBlocked
      ) {
        this.updateGasPrice()
          .then(() => {
            if (this.hasValidGasQuote) {
              this.gasQuoteFailed = false;
            }
          })
          .catch(() => {
            this.gasQuoteFailed = true;
          });
      }
    }, 15000);
  },
  beforeDestroy() {
    clearInterval(this.interval);
    clearInterval(this.retryInterval);
  },
  methods: {
    ...mapActions('global', ['updateGasPrice']),
    retryGasQuote() {
      if (this.retryingGasQuote) return;
      this.retryingGasQuote = true;
      this.updateGasPrice()
        .then(() => {
          this.gasQuoteFailed = !this.hasValidGasQuote;
        })
        .catch(err => {
          this.gasQuoteFailed = true;
          Toast(
            (err && err.message) || 'Unable to fetch current gas price.',
            {},
            ERROR
          );
        })
        .finally(() => {
          this.retryingGasQuote = false;
        });
    },
    setGasPriceInterval() {
      return setInterval(() => {
        if (this.hasValidGasQuote) {
          this.handleLocalGasPrice(this.gasPriceByType(this.gasPriceType));
        }
      }, 60 * 2000);
    },
    closeGasPrice() {
      this.gasPriceModal = false;
    },
    openGasPriceModal() {
      this.updateGasPrice()
        .then(() => {
          if (this.hasValidGasQuote) {
            this.gasPriceModal = true;
          }
        })
        .catch(err => {
          Toast(
            (err && err.message) || 'Unable to fetch current gas price.',
            {},
            ERROR
          );
        });
    },
    handleLocalGasPrice(val) {
      this.$emit('onLocalGasPrice', val);
    },
    showHighNote() {
      this.openHighFeeNote = true;
    },
    closeHighFeeNote() {
      this.openHighFeeNote = false;
    }
  }
};
</script>

<style lang="scss">
.core--components--app-transaction-fee {
  .v-skeleton-loader__heading {
    width: 100% !important;
  }
}
</style>
