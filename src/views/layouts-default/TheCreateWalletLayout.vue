<template>
  <div class="cp0x-create-bg pt-10 pb-12">
    <v-container>
      <!--
    =====================================================================================
        Layout Title
    =====================================================================================
    -->
      <the-layout-header
        :title="$t('home.create-wallet.title')"
        :subtitle-line-one="$t('home.create-wallet.subtitle-one')"
        :subtitle-line-two="$t('home.create-wallet.subtitle-two')"
        :route-obj="titleRoute"
        has-link
        transparent
      />
      <!--
    =====================================================================================
        Options
    =====================================================================================
    -->
      <div>
        <router-view />
      </div>
    </v-container>
    <div class="spacer-y-medium" />
  </div>
</template>

<script>
export default {
  name: 'TheCreateWalletLayout',
  components: {
    TheLayoutHeader: () => import('../components-default/TheLayoutHeader')
  },
  data: () => ({
    titleRoute: {
      text: 'Access Wallet',
      routeName: 'AccessWallet'
    }
  })
};
</script>

<style lang="scss" scoped>
.cp0x-create-bg {
  background: #16161f;
}
</style>
