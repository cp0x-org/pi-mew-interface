<template>
  <footer
    role="contentinfo"
    class="cp0x-footer"
    :class="{ 'cp0x-footer--dark': dark || $vuetify.theme.dark }"
  >
    <template v-if="isOfflineApp">
      <span class="cp0x-footer__item">mew cp0x · Offline build</span>
    </template>
    <template v-else>
      <span class="cp0x-footer__item">
        <a
          class="cp0x-footer__link"
          href="https://github.com/cp0x-org/pi-mew-interface"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open source
        </a>
        <span class="cp0x-footer__sep" aria-hidden="true"> · </span>
      </span>

      <span class="cp0x-footer__item">
        <a class="cp0x-footer__link" href="https://pi.cp0x.com">
          pi.cp0x.com
        </a>
        <span class="cp0x-footer__sep" aria-hidden="true"> · </span>
      </span>

      <span
        v-for="item in donations"
        :key="item.label"
        class="cp0x-footer__item"
      >
        <span class="cp0x-footer__donation">
          {{ item.label }}
          <button
            type="button"
            class="cp0x-footer__address-btn"
            :title="`Copy ${item.label} address`"
            @click="copyAddress(item, $event)"
          >
            {{ item.address }}
          </button>
          <span
            v-if="copyStatus[item.label] === 'copied'"
            role="status"
            class="cp0x-footer__status cp0x-footer__status--copied"
          >
            Copied
          </span>
          <span
            v-else-if="copyStatus[item.label] === 'failed'"
            role="status"
            class="cp0x-footer__status cp0x-footer__status--failed"
          >
            Copy failed: select the address and copy it
          </span>
        </span>
        <span class="cp0x-footer__sep" aria-hidden="true"> · </span>
      </span>

      <span class="cp0x-footer__socials">
        <a
          class="cp0x-footer__social"
          href="https://t.me/cp0xdotcom"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="cp0x on Telegram (opens in a new tab)"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M9.633 14.8632L9.227 19.8558C9.767 19.8558 10.003 19.6218 10.288 19.3378L12.793 16.9498L17.729 20.5378C18.705 21.0858 19.397 20.7978 19.662 19.8838L22.944 5.0838L22.945 5.0818C23.255 3.9318 22.426 3.3458 21.475 3.7098L2.36599 11.0578C1.24299 11.6058 1.26699 12.3938 2.17499 12.7578L7.20799 14.2628L18.392 7.1318C18.973 6.7478 19.505 6.9598 19.068 7.3438L9.633 14.8632Z"
            />
          </svg>
        </a>
        <a
          class="cp0x-footer__social"
          href="https://x.com/cp0xdotcom"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="cp0x on X (opens in a new tab)"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M18.244 2.25H21.552L14.325 10.51L22.827 21.75H16.17L10.956 14.933L4.99 21.75H1.68L9.41 12.915L1.254 2.25H8.08L12.793 8.481L18.244 2.25ZM17.083 19.77H18.916L7.084 4.126H5.117L17.083 19.77Z"
            />
          </svg>
        </a>
        <a
          class="cp0x-footer__social"
          href="https://github.com/cp0x-org"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="cp0x on GitHub (opens in a new tab)"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
            />
          </svg>
        </a>
      </span>
    </template>
  </footer>
</template>

<script>
const COPIED_MS = 1500;
const COPY_FAILED_MS = 4000;

export default {
  name: 'Cp0xFooter',
  props: {
    isOfflineApp: {
      type: Boolean,
      default: false
    },
    dark: {
      type: Boolean,
      default: false
    }
  },
  data() {
    return {
      donations: [
        {
          label: 'ETH',
          address: '0x4c82cfF7398f3D43b36e41B10fF6F42b14DD9385'
        },
        {
          label: 'BTC',
          address: '3G38fhKSPVfEWQ3GdrfAYjz8VgPfd5LHBm'
        }
      ],
      copyStatus: {},
      timers: {}
    };
  },
  beforeDestroy() {
    Object.values(this.timers).forEach(timer => clearTimeout(timer));
  },
  methods: {
    async copyAddress(item, event) {
      const key = item.label;
      if (this.timers[key]) {
        clearTimeout(this.timers[key]);
      }
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
          throw new Error('Clipboard unavailable');
        }
        await navigator.clipboard.writeText(item.address);
        this.$set(this.copyStatus, key, 'copied');
        this.timers[key] = setTimeout(() => {
          this.$set(this.copyStatus, key, null);
        }, COPIED_MS);
      } catch (err) {
        this.$set(this.copyStatus, key, 'failed');
        const button = event && event.currentTarget;
        const selection = window.getSelection && window.getSelection();
        if (button && selection) {
          const range = document.createRange();
          range.selectNodeContents(button);
          selection.removeAllRanges();
          selection.addRange(range);
        }
        this.timers[key] = setTimeout(() => {
          this.$set(this.copyStatus, key, null);
        }, COPY_FAILED_MS);
      }
    }
  }
};
</script>

<style lang="scss" scoped>
.cp0x-footer {
  font-size: 12px;
  font-weight: 400;
  line-height: 1.4;
  color: #626978;
  padding: 20px 16px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 6px;
  text-align: center;
  overflow-x: auto;

  &--dark {
    color: #878797;
  }

  &__item {
    display: inline-flex;
    align-items: center;
    white-space: nowrap;

    @media (max-width: 599px) {
      white-space: normal;
    }
  }

  &__sep {
    margin-inline-start: 6px;
    white-space: normal;
  }

  &__link {
    color: inherit !important;
    text-decoration: underline;

    &:hover {
      opacity: 0.78;
    }
  }

  &__donation {
    display: inline-flex;
    align-items: baseline;
    column-gap: 0.3em;
    flex-wrap: wrap;
    justify-content: center;
    max-width: 100%;
  }

  &__address-btn {
    padding: 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
    user-select: all;
    text-transform: none;

    &:hover {
      text-decoration: underline;
    }

    @media (max-width: 599px) {
      overflow-wrap: anywhere;
    }
  }

  &__status {
    font-size: 11px;
    font-weight: 600;
    margin-inline-start: 4px;

    &--copied {
      color: #047857;
    }

    &--failed {
      flex-basis: 100%;
      white-space: normal;
      text-align: center;
      margin-inline-start: 0;
      color: #c62828;
    }
  }

  &--dark &__status--copied {
    color: #3ddc97;
  }

  &--dark &__status--failed {
    color: #ff5c6f;
  }

  &__socials {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 4px 12px;
  }

  &__social {
    display: inline-flex;
    align-items: center;
    color: inherit !important;
    text-decoration: none;

    &:hover {
      opacity: 0.78;
    }
  }
}
</style>
