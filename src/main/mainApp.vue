<template>
  <v-app class="walletBg">
    <router-view />
    <module-toast />
    <module-global-modals />
  </v-app>
</template>

<script>
import { mapActions, mapGetters, mapState } from 'vuex';
import { v4 as uuidv4 } from 'uuid';
import '@formatjs/intl-numberformat/polyfill';
import '@formatjs/intl-numberformat/locale-data/en';

import {
  getInjectedName,
  getInjectedIcon
} from '@/core/helpers/detectProvider.js';
import { EventBus } from '@/core/plugins/eventBus';
import handlerAnalyticsMixin from '@/modules/analytics-opt-in/handlers/handlerAnalytics.mixin.js';
import { SWAP } from '@/modules/analytics-opt-in/handlers/configs/events.js';

export default {
  name: 'App',
  components: {
    ModuleToast: () => import('@/modules/toast/ModuleToast.vue'),
    ModuleGlobalModals: () =>
      import('@/modules/global-modals/ModuleGlobalModals')
  },
  mixins: [handlerAnalyticsMixin],
  computed: {
    ...mapState('custom', ['addressBook']),
    ...mapState('wallet', ['identifier']),
    ...mapState('addressBook', ['isMigrated']),
    ...mapState('global', ['preferredCurrency']),
    ...mapGetters('global', ['network'])
  },
  created() {
    this.$vuetify.theme.dark = false;
  },
  mounted() {
    // manually add web3 wallet detected
    if (window.ethereum) {
      const name = getInjectedName(window.ethereum);
      const info = {
        rdns: 'com.detected.injectedwallet',
        uuid: uuidv4(),
        name: name,
        icon: getInjectedIcon(name)
      };
      const provider = window.ethereum;
      this.storeEIP6963Wallet({ info, provider });
    }
    // epi6963 listener
    window.addEventListener('eip6963:announceProvider', e => {
      this.storeEIP6963Wallet(e.detail);
    });
    EventBus.$on('swapTxBroadcasted', hash => {
      const id = this.network.type.name;
      this.trackSwapAmplitude(SWAP.BROADCASTED, { hash: hash, network: id });
    });
    EventBus.$on('swapTxReceivedReceipt', hash => {
      const id = this.network.type.name;
      this.trackSwapAmplitude(SWAP.RECEIPT, {
        hash: hash,
        network: id,
        wallet: this.identifier
      });
    });
    EventBus.$on('swapTxFailed', hash => {
      const id = this.network.type.name;
      const passedHash = hash === '0x' ? 'no hash' : hash;
      this.trackSwapAmplitude(SWAP.FAILED, { hash: passedHash, network: id });
    });
    EventBus.$on('swapTxNotBroadcastedFailed', () => {
      this.trackSwapAmplitude(SWAP.NOT_BROADCASTED);
    });
    this.logMessage();
    this.setOnlineStatus(window.navigator.onLine);
    if (window.navigator.onLine) {
      this.setCurrency(this.preferredCurrency);
    }
    // Window events to watch out if the online status changes
    window.addEventListener('offline', () => {
      this.setOnlineStatus(false);
    });
    window.addEventListener('online', () => {
      this.setOnlineStatus(true);
      this.setCurrency(this.preferredCurrency);
    });
    if (!this.isMigrated) {
      // this.addressBook is the old one that resides in custom store
      this.setAddressBook(this.addressBook).then(() => {
        this.setMigrated(true);
      });
    }
  },
  beforeDestroy() {
    EventBus.$off('swapTxBroadcasted');
    EventBus.$off('swapTxReceivedReceipt');
    EventBus.$off('swapTxFailed');
    EventBus.$off('swapTxNotBroadcastedFailed');
    document.removeEventListener('visibilitychange');
    window.removeEventListener('mouseout');
    window.removeEventListener('eip6963:announceProvider');
  },
  methods: {
    ...mapActions('global', ['setOnlineStatus']),
    ...mapActions('external', ['setCurrency']),
    ...mapActions('addressBook', ['setMigrated', 'setAddressBook']),
    ...mapActions('popups', ['showSurveyPopup']),
    ...mapActions('external', ['storeEIP6963Wallet']),
    logMessage() {
      /* eslint-disable no-console */
      console.log(
        '%cSecurity Notice (mew cp0x)',
        'font-weight: bold',
        '\n\nThis browser console is intended for developers. Never paste unknown code or expose your private keys here.'
      );
      /* eslint-enable no-console */
    }
  }
};
</script>

<style lang="scss">
@import '@/assets/styles/GlobalStyles.scss';
@import '@/assets/styles/GlobalComponents.scss';
</style>
