<template>
  <div
    class="cp0x-default-footer-wrap"
    :class="{ 'cp0x-default-footer-wrap--dark': darkSurface }"
  >
    <cp0x-footer :is-offline-app="isOfflineApp" :dark="darkSurface" />
  </div>
</template>

<script>
import { mapState } from 'vuex';
import Cp0xFooter from '@/core/components/Cp0xFooter.vue';
import { isDarkDefaultSection } from '@/core/router/defaultSection';

export default {
  name: 'TheDefaultFooter',
  components: {
    Cp0xFooter
  },
  computed: {
    ...mapState('wallet', ['isOfflineApp']),
    darkSurface() {
      return isDarkDefaultSection(this.$route, this.isOfflineApp);
    }
  }
};
</script>

<style lang="scss" scoped>
.cp0x-default-footer-wrap {
  background: #f2f4fa;

  &--dark {
    background: #16161f;
  }
}
</style>
