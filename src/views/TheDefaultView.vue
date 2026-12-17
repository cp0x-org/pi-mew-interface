<template>
  <div
    class="cp0x-default-shell d-flex flex-column"
    :class="{ 'cp0x-default-shell--dark': darkSurface }"
  >
    <the-default-header @openMobileMenu="handleOpen" />
    <the-section-nav />
    <v-main class="js-body flex-grow-1">
      <router-view />
    </v-main>
    <the-default-footer />
    <the-mobile-menu :is-open="mobileOpen" @closeMobileMenu="handleClose" />
  </div>
</template>

<script>
import { mapState } from 'vuex';
import { isDarkDefaultSection } from '@/core/router/defaultSection';

export default {
  name: 'TheDefaultView',
  components: {
    TheDefaultHeader: () => import('./components-default/TheDefaultHeader'),
    TheSectionNav: () => import('./components-default/TheSectionNav'),
    TheMobileMenu: () => import('./components-default/TheMobileMenu'),
    TheDefaultFooter: () => import('./components-default/TheDefaultFooter')
  },
  data() {
    return {
      mobileOpen: false
    };
  },
  computed: {
    ...mapState('wallet', ['isOfflineApp']),
    darkSurface() {
      return isDarkDefaultSection(this.$route, this.isOfflineApp);
    }
  },
  methods: {
    handleOpen() {
      this.mobileOpen = true;
    },
    handleClose() {
      this.mobileOpen = false;
    }
  }
};
</script>

<style lang="scss" scoped>
.cp0x-default-shell {
  min-height: 100vh;
  background: #f2f4fa;

  &--dark {
    background: #16161f;
  }
}
</style>
