import BigNumber from 'bignumber.js';
import { mapGetters, mapState, mapActions } from 'vuex';
import { gasPriceTypes, estimatedTime } from '@/core/helpers/gasPriceHelper';
import { fromWei, toWei } from 'web3-utils';
import { formatFiatValue } from '@/core/helpers/numberFormatHelper';

const gasPriceMixin = {
  data() {
    return {
      localGas: null,
      convertedGasPrice: '0'
    };
  },
  computed: {
    ...mapState('wallet', ['web3', 'isOfflineApp']),
    ...mapGetters('global', [
      'gasPrice',
      'network',
      'gasPriceByType',
      'hasValidGasQuote'
    ]),
    ...mapGetters('external', ['fiatValue']),
    ...mapState('global', ['gasPriceType', 'baseGasPrice', 'online']),
    gasButtons() {
      if (!this.gasPrice) return [];
      const economy = fromWei(this.gasPriceByType(gasPriceTypes.ECONOMY));
      const regular = fromWei(this.gasPriceByType(gasPriceTypes.REGULAR));
      const fast = fromWei(this.gasPriceByType(gasPriceTypes.FAST));
      return [
        {
          title: gasPriceTypes.ECONOMY,
          gas: `${economy}`,
          usd: `$ ${
            formatFiatValue(
              BigNumber(this.fiatValue).times(fromWei(toWei(economy)))
            ).value
          }`,
          time: estimatedTime(gasPriceTypes.ECONOMY),
          priority: 'Normal priority'
        },
        {
          title: gasPriceTypes.REGULAR,
          gas: `${regular}`,
          usd: `$ ${
            formatFiatValue(
              BigNumber(this.fiatValue).times(fromWei(toWei(regular)))
            ).value
          }`,
          time: estimatedTime(gasPriceTypes.REGULAR),
          priority: 'Higher priority'
        },
        {
          title: gasPriceTypes.FAST,
          gas: `${fast}`,
          usd: `$ ${
            formatFiatValue(
              BigNumber(this.fiatValue).times(fromWei(toWei(fast)))
            ).value
          }`,
          time: estimatedTime(gasPriceTypes.FAST),
          priority: 'Highest priority'
        }
      ];
    }
  },
  watch: {
    web3() {
      this.fetchGasPrice();
    }
  },
  mounted() {
    this.fetchGasPrice();
  },
  methods: {
    ...mapActions('global', ['setGasPriceType', 'updateGasPrice']),
    setSelected(selected) {
      this.setGasPriceType(selected);
    },
    fetchGasPrice() {
      const prov = this.web3 && this.web3.currentProvider;
      if (this.online && !this.isOfflineApp && prov && !prov.isBlocked) {
        this.updateGasPrice().catch(() => {});
      }
    }
  }
};

export default gasPriceMixin;
