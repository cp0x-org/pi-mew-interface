<template>
  <the-wrapper-wallet :total-left-col-items="1" :total-right-col-items="0">
    <template #leftColItem1>
      <module-contract-deploy />
    </template>
  </the-wrapper-wallet>
</template>

<script>
export default {
  name: 'TheDeployContractLayout',
  components: {
    TheWrapperWallet: () =>
      import('@/views/components-wallet/TheWrapperWallet'),
    ModuleContractDeploy: () =>
      import('@/modules/contract/ModuleContractDeploy')
  }
};
</script>
