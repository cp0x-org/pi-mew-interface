<template>
  <form class="full-width pt-6" @submit.prevent="onSubmit">
    <h3 class="mb-6">Enter your private key</h3>
    <mew-input
      v-model="privateKey"
      class="PrivateKeyInput"
      label="Private Key"
      placeholder="Enter your Private Key (64 hex chars, with or without 0x)"
      :rules="privKeyRules"
      type="password"
    />
    <div class="text-center pt-4">
      <v-row dense class="align-center justify-center">
        <v-col cols="12" sm="4">
          <mew-button
            class="PrivateKeyAccess"
            has-full-width
            title="Access Wallet"
            btn-size="xlarge"
            :disabled="!isPrivKey"
            @click.native="unlockBtn"
          />
        </v-col>
      </v-row>
    </div>
  </form>
</template>

<script>
import { isValidPrivate } from 'ethereumjs-util';
import { isString } from 'lodash';

import { isPrivateKey } from '../handlers/helpers';
import {
  getBufferFromHex,
  sanitizeHex
} from '../../../access-wallet/common/helpers';

export default {
  name: 'AccessWalletPrivateKey',
  props: {
    handlerAccessWallet: {
      type: Object,
      default: () => {
        return {};
      }
    }
  },
  data() {
    return {
      privateKey: ''
    };
  },
  computed: {
    isPrivKey() {
      if (!isPrivateKey(this.privateKey)) return false;
      const _privKey = Buffer.isBuffer(this.actualPrivateKey)
        ? this.actualPrivateKey
        : getBufferFromHex(sanitizeHex(this.actualPrivateKey));
      return isValidPrivate(_privKey);
    },
    actualPrivateKey() {
      if (!isString(this.privateKey)) return '';
      const trimmed = this.privateKey.trim();
      return trimmed.startsWith('0x') || trimmed.startsWith('0X')
        ? trimmed.slice(2)
        : trimmed;
    },
    privKeyRules() {
      return [
        value => !!value || 'Required',
        value => isPrivateKey(value) || 'This is not a valid private key'
      ];
    }
  },
  methods: {
    onSubmit() {
      if (this.isPrivKey) {
        this.unlockBtn();
      }
    },
    unlockBtn() {
      if (!this.isPrivKey) return;
      this.handlerAccessWallet.unlockPrivateKeyWallet(this.actualPrivateKey);
      this.$emit('unlock');
      this.privateKey = '';
    }
  }
};
</script>
