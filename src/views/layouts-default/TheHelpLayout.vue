<template>
  <div class="cp0x-help-page">
    <div class="cp0x-help-hero">
      <v-container class="cp0x-help-container">
        <div class="cp0x-help-eyebrow">Help &amp; Transparency</div>
        <h1 class="cp0x-help-title">MEW Permissionless Interface by cp0x</h1>
        <p class="cp0x-help-lead">
          An independent, open-source Ethereum wallet interface maintained by
          cp0x on top of the audited open-source MyEtherWallet v6 codebase
          (MIT). Built to preserve open, censorship-resistant access to
          Ethereum.
        </p>
      </v-container>
    </div>

    <v-container class="cp0x-help-container py-10">
      <v-card class="cp0x-help-card mb-6 pa-6 pa-md-8" outlined>
        <h2 class="cp0x-help-section-title mb-3">
          How mew cp0x differs from the official MEW site
        </h2>
        <p class="cp0x-help-body mb-4">
          This open-source build keeps the proven client-side MEW wallet
          interface accessible without regional restrictions, address screening,
          ads, analytics, or mandatory third-party backends.
        </p>
        <ul class="cp0x-help-list">
          <li>
            <strong>No geoblocking or address screening:</strong> regional IP
            blocks and wallet screening checks are removed.
          </li>
          <li>
            <strong>No telemetry, ads, or upsells:</strong> analytics trackers,
            ad banners, and proprietary promotional funnels are stripped out.
          </li>
          <li>
            <strong>Direct HTTPS RPC &amp; Custom RPC:</strong> transactions are
            broadcast directly to the active RPC node (no forced third-party
            broadcast proxy). You can connect your own HTTP or HTTPS RPC node
            (including local <code>http://localhost:8545</code>) at any time.
          </li>
          <li>
            <strong>Unchanged signing core:</strong> the keystore, BIP-39/HD
            derivation, transaction signing, ABI encoding, and hardware wallet
            handlers from open-source MEW are preserved intact.
          </li>
          <li>
            <strong>True offline build:</strong> the standalone offline release
            runs with zero network calls for air-gapped transaction signing,
            message signing, and verification.
          </li>
        </ul>
        <div v-if="!isOfflineApp" class="cp0x-help-links mt-5">
          <a
            href="https://github.com/cp0x-org/pi-mew-interface"
            target="_blank"
            rel="noopener noreferrer"
          >
            Source code on GitHub
          </a>
          <span aria-hidden="true"> · </span>
          <a href="https://pi.cp0x.com">All cp0x Permissionless Interfaces</a>
        </div>
      </v-card>

      <v-card class="cp0x-help-card mb-6 pa-6 pa-md-8" outlined>
        <h2 class="cp0x-help-section-title mb-4">Frequently Asked Questions</h2>

        <div class="cp0x-faq-item">
          <h3>Which wallets are supported?</h3>
          <p>
            Hardware wallets (Ledger, Trezor, KeepKey, BitBox02, CoolWallet),
            browser extensions (MetaMask, Rabby, and other EIP-6963 wallets),
            WalletConnect mobile wallets (when configured), and software methods
            (Keystore file, Mnemonic phrase, Private key).
          </p>
        </div>

        <div class="cp0x-faq-item">
          <h3>How should I use Private Key, Keystore, or Mnemonic safely?</h3>
          <p>
            Software access methods are available under
            <strong>Access Wallet &rarr; Software</strong>. Keys remain in
            browser memory and are never sent to cp0x. For large balances, use a
            hardware wallet or download the Offline build and sign transactions
            on an air-gapped computer via <strong>Send Offline</strong>.
          </p>
        </div>

        <div class="cp0x-faq-item">
          <h3>How do I use my own RPC node?</h3>
          <p>
            Open the <strong>Network</strong> selector inside the wallet, pick
            your chain, and enter any HTTP or HTTPS RPC endpoint (for example,
            <code>http://localhost:8545</code>). The interface verifies
            <code>eth_chainId</code> before saving the endpoint locally in your
            browser.
          </p>
        </div>

        <div class="cp0x-faq-item">
          <h3>How are transaction fees determined?</h3>
          <p>
            Gas fees are set by the Ethereum network (base fee + priority fee)
            and paid solely to network validators. Neither cp0x nor this
            interface adds any extra fee on top of network gas.
          </p>
        </div>

        <div class="cp0x-faq-item mb-0">
          <h3>How do I sign and broadcast an offline transaction?</h3>
          <p>
            Use <strong>Tools &rarr; Send Offline Helper</strong> online to
            fetch nonce and gas parameters, sign the transaction in the offline
            build under <strong>Send Offline</strong>, then paste the signed raw
            transaction back into <strong>Send Offline Helper</strong> to
            broadcast directly through your chosen RPC.
          </p>
        </div>
      </v-card>

      <div class="d-flex flex-wrap gap-3">
        <v-btn
          color="greenPrimary"
          class="white--text text-none mr-3 mb-2"
          depressed
          large
          :to="{ name: routes.ACCESS_WALLET.NAME }"
        >
          Access my wallet
        </v-btn>
        <v-btn
          v-if="!isOfflineApp"
          outlined
          color="greenPrimary"
          class="text-none mb-2"
          large
          :to="{ name: routes.TOOLS.NAME }"
        >
          Open Tools
        </v-btn>
      </div>
    </v-container>
  </div>
</template>

<script>
import { mapState } from 'vuex';
import { ROUTES_HOME } from '@/core/configs/configRoutes';

export default {
  name: 'TheHelpLayout',
  data() {
    return {
      routes: ROUTES_HOME
    };
  },
  computed: {
    ...mapState('wallet', ['isOfflineApp'])
  }
};
</script>

<style lang="scss" scoped>
.cp0x-help-page {
  background: #f2f4fa;
}

.cp0x-help-hero {
  background: #16161f;
  color: #e8e8ef;
  padding: 40px 0 44px;
}

.cp0x-help-container {
  max-width: 920px;
}

.cp0x-help-eyebrow {
  color: #2cfffe;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  margin-bottom: 10px;
}

.cp0x-help-title {
  font-size: 32px;
  line-height: 1.2;
  font-weight: 700;
  color: #ffffff;
  margin: 0 0 14px;
}

.cp0x-help-lead {
  font-size: 16px;
  line-height: 1.6;
  color: #c9c9d6;
  margin: 0;
  max-width: 720px;
}

.cp0x-help-card {
  border-radius: 14px !important;
  border-color: #e4e7ed !important;
  background: #ffffff !important;
}

.cp0x-help-section-title {
  font-size: 20px;
  font-weight: 700;
  color: #1f242f;
}

.cp0x-help-body {
  font-size: 15px;
  line-height: 1.6;
  color: #474d5b;
}

.cp0x-help-list {
  padding-left: 20px;
  color: #333945;
  font-size: 15px;
  line-height: 1.65;

  li {
    margin-bottom: 10px;
  }

  code {
    background: #edf0f5;
    color: #0b2840;
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 13px;
  }
}

.cp0x-help-links {
  font-size: 14px;
  color: #626978;

  a {
    color: #00718d !important;
    font-weight: 500;
    text-decoration: underline;
  }
}

.cp0x-faq-item {
  margin-bottom: 20px;

  h3 {
    font-size: 16px;
    font-weight: 600;
    color: #1f242f;
    margin: 0 0 6px;
  }

  p {
    font-size: 14px;
    line-height: 1.6;
    color: #474d5b;
    margin: 0;
  }

  code {
    background: #edf0f5;
    color: #0b2840;
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 12.5px;
  }
}
</style>
