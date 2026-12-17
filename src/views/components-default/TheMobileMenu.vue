<template>
  <v-navigation-drawer
    :value="isOpen"
    temporary
    right
    fixed
    width="280"
    dark
    color="#16161f"
    @input="onDrawerInput"
  >
    <div class="pa-4 d-flex align-center justify-space-between">
      <cp0x-brand-logo :height="20" product="MEW" />
      <v-btn icon aria-label="Close menu" @click="closeMenu">
        <v-icon color="white">mdi-close</v-icon>
      </v-btn>
    </div>

    <v-divider class="mx-4" />

    <v-list nav dense class="pa-3">
      <template v-if="!isOfflineApp">
        <v-list-item href="https://pi.cp0x.com" @click="closeMenu">
          <v-list-item-title>Permissionless Interfaces</v-list-item-title>
        </v-list-item>
        <v-list-item
          href="https://cp0x.com"
          target="_blank"
          rel="noopener noreferrer"
          @click="closeMenu"
        >
          <v-list-item-title>cp0x Referrals</v-list-item-title>
        </v-list-item>
        <v-divider class="my-3" />
      </template>

      <v-list-item :to="{ name: routes.ACCESS_WALLET.NAME }" @click="closeMenu">
        <v-list-item-title>Access Wallet</v-list-item-title>
      </v-list-item>
      <v-list-item :to="{ name: routes.CREATE_WALLET.NAME }" @click="closeMenu">
        <v-list-item-title>Create Wallet</v-list-item-title>
      </v-list-item>
      <v-list-item
        v-if="!isOfflineApp"
        :to="{ name: routes.TOOLS.NAME }"
        @click="closeMenu"
      >
        <v-list-item-title>Tools</v-list-item-title>
      </v-list-item>
      <v-list-item :to="{ name: routes.HELP.NAME }" @click="closeMenu">
        <v-list-item-title>Help</v-list-item-title>
      </v-list-item>
    </v-list>
  </v-navigation-drawer>
</template>

<script>
import { mapState } from 'vuex';
import Cp0xBrandLogo from '@/core/components/Cp0xBrandLogo.vue';
import { ROUTES_HOME } from '@/core/configs/configRoutes';

export default {
  name: 'TheMobileMenu',
  components: {
    Cp0xBrandLogo
  },
  props: {
    isOpen: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      routes: ROUTES_HOME
    };
  },
  computed: {
    ...mapState('wallet', ['isOfflineApp'])
  },
  mounted() {
    window.addEventListener('resize', this.handleResize);
  },
  beforeDestroy() {
    window.removeEventListener('resize', this.handleResize);
  },
  methods: {
    handleResize() {
      if (this.isOpen && window.innerWidth >= 1024) {
        this.closeMenu();
      }
    },
    onDrawerInput(val) {
      if (!val) {
        this.closeMenu();
      }
    },
    closeMenu() {
      this.$emit('closeMobileMenu');
    }
  }
};
</script>
