<template>
  <v-footer
    color="bgWalletBlock"
    elevation="0"
    class="mew-component--wallet-footer pa-0"
  >
    <div class="full-width">
      <cp0x-footer :is-offline-app="isOfflineApp" />
    </div>
  </v-footer>
</template>

<script>
import Cp0xFooter from '@/core/components/Cp0xFooter.vue';

export default {
  name: 'TheWalletFooter',
  components: {
    Cp0xFooter
  },
  props: {
    isOfflineApp: {
      type: Boolean,
      default: false
    }
  }
};
</script>
