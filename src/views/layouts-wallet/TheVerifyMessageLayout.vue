<template>
  <the-wrapper-wallet :total-left-col-items="1" :total-right-col-items="0">
    <template #leftColItem1>
      <module-message />
    </template>
  </the-wrapper-wallet>
</template>

<script>
export default {
  components: {
    ModuleMessage: () => import('@/modules/message/ModuleMessageVerify'),
    TheWrapperWallet: () => import('@/views/components-wallet/TheWrapperWallet')
  }
};
</script>
