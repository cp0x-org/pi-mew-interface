<template>
  <div style="max-width: 650px" class="mx-auto">
    <div v-for="(btn, key) in buttons" :key="key" class="position--relative">
      <div
        v-if="btn.badge"
        class="cp0x-create-badge d-flex align-center"
        :class="isMobile ? 'note-position-mobile' : 'note-position'"
      >
        {{ btn.badge }}
      </div>
      <mew-button
        has-full-width
        btn-style=""
        :class="['mb-5 py-6', btn.cssClass]"
        style="height: initial; min-height: 148px"
        :color-theme="btn.color"
        @click.native="btn.fn"
      >
        <div class="width--full d-flex align-center text-left">
          <img
            v-if="btn.icon && !isMobile"
            class="ml-5 mr-6"
            :src="btn.icon"
            :alt="btn.alt"
            style="height: 64px"
          />
          <div class="px-3">
            <div class="d-flex align-center">
              <img
                v-if="btn.icon && isMobile"
                class="mr-4"
                :src="btn.icon"
                :alt="btn.alt"
                style="height: 40px"
              />

              <div
                class="mew-heading-2 break-word letter-spacing--initial textAlwaysDark--text"
              >
                {{ btn.title }}
              </div>
            </div>
            <div
              class="mew-heading-4 reset-subtitle break-word letter-spacing--initial text-transform--none textMedium--text mt-3"
            >
              {{ btn.subtitle }}
            </div>
          </div>
        </div>
      </mew-button>
    </div>
  </div>
</template>

<script>
import { Toast, ERROR } from '@/modules/toast/handler/handlerToast';
import { ROUTES_HOME } from '@/core/configs/configRoutes';

export default {
  name: 'CreateWalletButtons',
  computed: {
    isMobile() {
      return this.$vuetify.breakpoint.smAndDown;
    },
    buttons() {
      return [
        {
          color: 'white',
          title: 'Keystore File',
          cssClass: 'CreateWalletKeystoreCard',
          subtitle:
            'Generate a password-encrypted JSON keystore file locally in your browser',
          badge: 'Local generation',
          icon: require('@/assets/images/icons/icon-keystore-file.svg'),
          alt: 'Keystore File',
          fn: () => {
            this.navigateTo(ROUTES_HOME.CREATE_WALLET_SOFTWARE_KEYSTORE.NAME);
          }
        },
        {
          color: 'white',
          title: 'Mnemonic Phrase',
          cssClass: 'CreateWalletMnemonicCard',
          subtitle:
            'Generate a 12-word or 24-word BIP-39 recovery phrase locally in your browser',
          badge: 'Best used offline',
          icon: require('@/assets/images/icons/icon-mnemonic.svg'),
          alt: 'Mnemonic Phrase',
          fn: () => {
            this.navigateTo(ROUTES_HOME.CREATE_WALLET_SOFTWARE_MNEMONIC.NAME);
          }
        }
      ];
    }
  },
  methods: {
    navigateTo(routeName) {
      try {
        this.$router.push({ name: routeName });
      } catch (e) {
        Toast(e, {}, ERROR);
      }
    }
  }
};
</script>

<style lang="scss" scoped>
.reset-subtitle {
  line-height: 24px;
}

.cp0x-create-badge {
  background: #0d2a34;
  color: #2cfffe;
  font-size: 11px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 999px;
  z-index: 1;
}

.note-position {
  position: absolute;
  top: 14px;
  right: 16px;
}

.note-position-mobile {
  position: absolute;
  top: 8px;
  right: 8px;
}
</style>
