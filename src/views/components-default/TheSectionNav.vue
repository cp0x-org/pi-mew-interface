<template>
  <nav class="cp0x-section-nav" aria-label="Wallet sections">
    <div class="cp0x-section-nav__tabs">
      <router-link
        class="cp0x-section-nav__tab"
        :class="{ 'cp0x-section-nav__tab--active': isAccessActive }"
        :to="{ name: routes.ACCESS_WALLET.NAME }"
      >
        Access Wallet
      </router-link>
      <router-link
        class="cp0x-section-nav__tab"
        :class="{ 'cp0x-section-nav__tab--active': isCreateActive }"
        :to="{ name: routes.CREATE_WALLET.NAME }"
      >
        Create Wallet
      </router-link>
      <router-link
        v-if="!isOfflineApp"
        class="cp0x-section-nav__tab"
        :class="{ 'cp0x-section-nav__tab--active': isToolsActive }"
        :to="{ name: routes.TOOLS.NAME }"
      >
        Tools
      </router-link>
      <router-link
        class="cp0x-section-nav__tab"
        :class="{ 'cp0x-section-nav__tab--active': isHelpActive }"
        :to="{ name: routes.HELP.NAME }"
      >
        Help
      </router-link>
    </div>
  </nav>
</template>

<script>
import { mapState } from 'vuex';
import { ROUTES_HOME } from '@/core/configs/configRoutes';
import { getDefaultSection } from '@/core/router/defaultSection';

export default {
  name: 'TheSectionNav',
  data() {
    return {
      routes: ROUTES_HOME
    };
  },
  computed: {
    ...mapState('wallet', ['isOfflineApp']),
    activeSection() {
      return getDefaultSection(this.$route, this.isOfflineApp);
    },
    isAccessActive() {
      return this.activeSection === 'access';
    },
    isCreateActive() {
      return this.activeSection === 'create';
    },
    isToolsActive() {
      return this.activeSection === 'tools';
    },
    isHelpActive() {
      return this.activeSection === 'help';
    }
  }
};
</script>

<style lang="scss" scoped>
.cp0x-section-nav {
  background: #16161f;
  padding: 12px 16px 4px;

  &__tabs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 4px;
    max-width: 100%;
    margin: 0 auto;
  }

  &__tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 40px;
    padding: 0 clamp(12px, 3vw, 24px);
    border-radius: 10px;
    border: 1px solid transparent;
    font-size: 15px;
    font-weight: 600;
    color: #8a8a9c !important;
    text-decoration: none;
    white-space: nowrap;
    transition: color 0.16s ease, background-color 0.16s ease,
      border-color 0.16s ease;

    &:hover {
      color: #c9c9d6 !important;
    }

    &--active,
    &--active:hover {
      color: #e8e8ef !important;
      background: #0d2a34;
      border-color: #124554;
    }

    @media (max-width: 599px) {
      font-size: 14px;
      min-height: 36px;
      padding: 0 clamp(10px, 2.5vw, 18px);
    }
  }
}
</style>
