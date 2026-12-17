<template>
  <header class="cp0x-header">
    <div class="cp0x-header__brand">
      <router-link
        :to="{ name: routes.HOME.NAME }"
        exact-path
        class="cp0x-header__wordmark"
        aria-label="cp0x MEW home"
      >
        <cp0x-brand-logo :height="22" product="MEW" />
      </router-link>

      <span v-if="isOfflineApp" class="cp0x-header__offline-pill">
        Offline mode
      </span>
    </div>

    <nav v-if="!isOfflineApp" class="cp0x-header__nav" aria-label="Site links">
      <a class="cp0x-header__link" href="https://pi.cp0x.com">
        Permissionless Interfaces
      </a>
      <a
        class="cp0x-header__link"
        href="https://cp0x.com"
        target="_blank"
        rel="noopener noreferrer"
      >
        cp0x Referrals
      </a>
    </nav>

    <div class="cp0x-header__actions">
      <router-link
        v-if="!isAccessSection"
        class="cp0x-header__cta"
        :to="{ name: routes.ACCESS_WALLET.NAME }"
      >
        Access my wallet
      </router-link>
      <button
        type="button"
        class="cp0x-header__menu-btn"
        aria-label="Open menu"
        @click="openMobileMenu"
      >
        <v-icon color="white">mdi-menu</v-icon>
      </button>
    </div>
  </header>
</template>

<script>
import { mapState } from 'vuex';
import Cp0xBrandLogo from '@/core/components/Cp0xBrandLogo.vue';
import { ROUTES_HOME } from '@/core/configs/configRoutes';
import { getDefaultSection } from '@/core/router/defaultSection';

export default {
  name: 'TheDefaultHeader',
  components: {
    Cp0xBrandLogo
  },
  data() {
    return {
      routes: ROUTES_HOME
    };
  },
  computed: {
    ...mapState('wallet', ['isOfflineApp']),
    isAccessSection() {
      return getDefaultSection(this.$route, this.isOfflineApp) === 'access';
    }
  },
  methods: {
    openMobileMenu() {
      this.$emit('openMobileMenu');
    }
  }
};
</script>

<style lang="scss" scoped>
.cp0x-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  flex: none;
  align-items: center;
  gap: 16px;
  height: 64px;
  padding: 0 20px;
  background: #16161f;

  @media (min-width: 1024px) {
    padding-inline: 32px;
  }

  @media (min-width: 1680px) {
    height: 60px;
    padding-inline: 40px;
  }

  @media (min-width: 2200px) {
    height: 58px;
    padding-inline: 48px;
  }

  @media (min-width: 2900px) {
    height: 56px;
    padding-inline: 64px;
  }

  &__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  &__wordmark {
    display: inline-flex;
    align-items: center;
    flex: none;
    text-decoration: none;
    transition: opacity 0.2s ease;

    &:hover {
      opacity: 0.85;
    }
  }

  &__offline-pill {
    font-size: 11px;
    font-weight: 600;
    color: #2cfffe;
    background: #0d2a34;
    border: 1px solid #124554;
    padding: 3px 9px;
    border-radius: 999px;
    white-space: nowrap;
  }

  &__nav {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-left: 8px;

    @media (max-width: 1023px) {
      display: none;
    }
  }

  &__link {
    font-size: 15px;
    font-weight: 500;
    color: #8a8a9c !important;
    text-decoration: none;
    white-space: nowrap;
    transition: color 0.16s ease;

    &:hover {
      color: #c9c9d6 !important;
    }

    &[aria-current='page'],
    &.router-link-exact-active {
      color: #e8e8ef !important;
    }
  }

  &__actions {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    margin-inline-start: auto;
  }

  &__cta {
    display: inline-flex;
    align-items: center;
    height: 36px;
    padding: 0 16px;
    border-radius: 999px;
    background: #05c0a5;
    color: #ffffff !important;
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
    transition: opacity 0.16s ease;

    &:hover {
      opacity: 0.88;
    }

    @media (max-width: 600px) {
      display: none;
    }
  }

  &__menu-btn {
    display: none;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    background: transparent;
    border: none;
    cursor: pointer;

    @media (max-width: 1023px) {
      display: inline-flex;
    }
  }
}
</style>
