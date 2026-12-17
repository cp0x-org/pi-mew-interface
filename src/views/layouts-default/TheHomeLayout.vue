<template>
  <div class="cp0x-home">
    <section class="cp0x-home-hero">
      <v-container class="cp0x-home-container">
        <div class="cp0x-home-pill">
          <span class="cp0x-home-pill__dot" aria-hidden="true" />
          <span
            >No geoblock · No telemetry · Direct RPC &amp; Offline ready</span
          >
          <router-link
            class="cp0x-home-pill__why"
            :to="{ name: routes.HELP.NAME }"
          >
            Why?
          </router-link>
        </div>

        <h1 class="cp0x-home-title">
          Classic MEW interface,<br />open &amp; permissionless by cp0x
        </h1>

        <p class="cp0x-home-subtitle">
          Battle-tested open-source Ethereum wallet interface with hardware
          wallets, browser extensions, Keystore, Mnemonic, Private Key, smart
          contract tools, and offline signing, without geoblocking, address
          screening, ads, or tracking.
        </p>

        <div class="cp0x-home-actions">
          <v-btn
            color="greenPrimary"
            class="white--text cp0x-home-btn cp0x-home-btn--primary HomeAccessWallet"
            depressed
            x-large
            :to="{ name: routes.ACCESS_WALLET.NAME }"
          >
            Access my wallet
          </v-btn>
          <v-btn
            outlined
            color="white"
            class="cp0x-home-btn cp0x-home-btn--secondary HomeCreateWallet"
            x-large
            :to="{ name: routes.CREATE_WALLET.NAME }"
          >
            Create a new wallet
          </v-btn>
        </div>
      </v-container>
    </section>

    <section class="cp0x-home-cards-section">
      <v-container class="cp0x-home-container">
        <v-row>
          <v-col cols="12" md="4">
            <router-link
              class="cp0x-home-card"
              :to="{ name: routes.TOOLS.NAME, query: { tool: 'offline' } }"
            >
              <div class="cp0x-home-card__title">Send Offline Helper</div>
              <div class="cp0x-home-card__desc">
                Fetch nonce and gas parameters online, sign on an air-gapped
                machine, and broadcast raw signed transactions directly to your
                RPC.
              </div>
              <span class="cp0x-home-card__link"
                >Open Offline Helper &rarr;</span
              >
            </router-link>
          </v-col>

          <v-col cols="12" md="4">
            <router-link
              class="cp0x-home-card"
              :to="{ name: routes.TOOLS.NAME, query: { tool: 'verify' } }"
            >
              <div class="cp0x-home-card__title">
                Verify Message &amp; Units
              </div>
              <div class="cp0x-home-card__desc">
                Verify Ethereum signed messages locally and convert Wei, Gwei,
                and Ether units without connecting a wallet.
              </div>
              <span class="cp0x-home-card__link">Open Tools &rarr;</span>
            </router-link>
          </v-col>

          <v-col cols="12" md="4">
            <router-link
              class="cp0x-home-card"
              :to="{ name: routes.HELP.NAME }"
            >
              <div class="cp0x-home-card__title">Offline Air-Gap Build</div>
              <div class="cp0x-home-card__desc">
                Learn how to run the standalone zero-network build on an
                air-gapped machine for cold-storage signing with Keystore,
                Mnemonic, or Private Key.
              </div>
              <span class="cp0x-home-card__link">
                Offline Signing Guide &rarr;
              </span>
            </router-link>
          </v-col>
        </v-row>
      </v-container>
    </section>
  </div>
</template>

<script>
import { ROUTES_HOME } from '@/core/configs/configRoutes';

export default {
  name: 'TheHomeLayout',
  data() {
    return {
      routes: ROUTES_HOME
    };
  }
};
</script>

<style lang="scss" scoped>
.cp0x-home {
  background: #f2f4fa;
}

.cp0x-home-container {
  max-width: 1040px;
}

.cp0x-home-hero {
  background: linear-gradient(180deg, #16161f 0%, #0f2533 70%, #0d3340 100%);
  color: #ffffff;
  padding: 48px 0 60px;
}

.cp0x-home-pill {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(13, 42, 52, 0.9);
  border: 1px solid rgba(45, 255, 254, 0.28);
  color: #e8e8ef;
  font-size: 13px;
  line-height: 1.4;
  margin-bottom: 24px;

  &__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #2cfffe;
    flex-shrink: 0;
  }

  &__why {
    color: #2cfffe !important;
    font-weight: 600;
    text-decoration: underline;
    margin-left: 4px;
  }
}

.cp0x-home-title {
  font-size: 42px;
  line-height: 1.15;
  font-weight: 700;
  color: #ffffff;
  margin: 0 0 18px;
  letter-spacing: -0.02em;

  @media (max-width: 600px) {
    font-size: 30px;
  }
}

.cp0x-home-subtitle {
  font-size: 17px;
  line-height: 1.6;
  color: #c9c9d6;
  max-width: 680px;
  margin: 0 0 32px;
}

.cp0x-home-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
}

.cp0x-home-btn {
  text-transform: none !important;
  font-weight: 600 !important;
  letter-spacing: 0.01em !important;
  border-radius: 12px !important;
  padding: 0 28px !important;

  &--secondary {
    border-color: rgba(255, 255, 255, 0.35) !important;
  }
}

.cp0x-home-cards-section {
  padding: 40px 0 56px;
}

.cp0x-home-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 24px;
  border-radius: 16px;
  background: #ffffff;
  border: 1px solid #e4e7ed;
  text-decoration: none !important;
  transition: transform 0.16s ease, box-shadow 0.16s ease,
    border-color 0.16s ease;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 10px 28px rgba(15, 23, 42, 0.07);
    border-color: #05c0a5;
  }

  &__title {
    font-size: 17px;
    font-weight: 700;
    color: #1f242f;
    margin-bottom: 8px;
  }

  &__desc {
    font-size: 14px;
    line-height: 1.55;
    color: #626978;
    flex-grow: 1;
    margin-bottom: 14px;
  }

  &__link {
    font-size: 13px;
    font-weight: 600;
    color: #00718d;
  }
}
</style>
