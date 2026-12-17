# Permissionless MEW Interface by cp0x

Live at [mew.cp0x.com](https://mew.cp0x.com/), part of [Permissionless Interfaces by cp0x](https://pi.cp0x.com).

An open-source, permissionless Ethereum wallet interface built on [MyEtherWallet v6.9.29](https://github.com/MyEtherWallet/MyEtherWallet/releases/tag/v6.9.29) (MIT License). The upstream battle-tested cryptography, wallet derivation, and transaction signing handlers are preserved without logic changes while removing geoblocking, address screening, analytics telemetry, and mandatory third-party MEW backends.

## What changed vs upstream MEW v6.9.29

- **Zero changes to crypto and signing core**: software key derivation (`Keystore`, `Mnemonic`, `Private Key`), transaction construction, and hardware wallet signing handlers remain verbatim from `v6.9.29` (only Trezor manifest contact metadata is updated).
- **No geoblocking, screening, or telemetry**: removed EU/IP geo checks, Amplitude/Sentry/Matomo analytics, and proprietary MEW swap/buy-sell/staking/marketing surfaces.
- **Direct HTTPS-only RPCs with runtime configuration**: replaced MEW-hosted WebSocket backends with verified HTTPS JSON-RPC endpoints, automatic endpoint fallback, Custom RPC override (with strict `eth_chainId` verification and fail-closed handling), and runtime `/config.json`.
- **Private Key access and Offline Signing**: restored direct Private Key wallet access alongside Keystore, Mnemonic, Hardware Wallets, Browser Wallets, and optional WalletConnect; supports EIP-1559 Offline Helper and air-gapped `file://` builds with zero network requests.
- **Hardened gas and balance state**: coalesced gas-quote fetching with explicit EIP-1559 `eth_maxPriorityFeePerGas` support, conservative fallback bounds, exact fractional multipliers, and explicit loading/unavailable states for native and custom ERC-20 token balances.

## Runtime configuration (`/config.json`)

`public/config.json` is ignored by git so private RPC keys are never committed. Copy the example for local development:

```bash
cp public/config.example.json public/config.json
```

Schema:

```json
{
  "rpcUrls": {
    "1": ["https://your-eth-rpc.example", "https://ethereum-rpc.publicnode.com"],
    "42161": ["https://arbitrum-one-rpc.publicnode.com"],
    "10": ["https://optimism-rpc.publicnode.com"],
    "8453": ["https://base-rpc.publicnode.com"],
    "137": ["https://polygon-bor-rpc.publicnode.com"],
    "56": ["https://bsc-rpc.publicnode.com"],
    "100": ["https://gnosis-rpc.publicnode.com"],
    "11155111": ["https://ethereum-sepolia-rpc.publicnode.com"]
  },
  "walletConnectProjectId": ""
}
```

- Keys inside `rpcUrls` are decimal EVM chain IDs mapped to a single HTTPS URL or an ordered fallback array of HTTPS URLs (`ws://` and `wss://` are rejected fail-closed).
- `walletConnectProjectId` enables WalletConnect v2 when set; leave empty to hide WalletConnect without broken relay calls.
- Any user can still override the active network RPC directly in the UI via **Select Network & RPC**.

## Local development and builds

Requires **Node.js 14** (`14.21.3`) and **npm 8.8.x** (`.npmrc` sets `legacy-peer-deps=true`):

```bash
npm install
npm run build:detox-online    # Production web build (dist/)
npm run build:detox-offline   # Air-gapped file:// offline build (dist/)
```

### Running unit tests

```bash
NODE_OPTIONS="--unhandled-rejections=strict" npx vue-cli-service test:unit \
  tests/unit/specs/detox-security-rpc.spec.js \
  tests/unit/specs/gas-balance-state.spec.js \
  tests/unit/specs/toast-and-sw.spec.js \
  tests/unit/specs/src/modules/address-book/ModuleAddressBook.mounted.spec.js \
  tests/unit/specs/src/modules/confirmation/parseNftData.spec.js
```

### Offline air-gapped usage

Build with `npm run build:detox-offline`, verify the bundle checksum, transfer `dist/` to an air-gapped machine, and open `dist/index.html` directly via `file://`. The offline build makes zero HTTP, HTTPS, or WebSocket requests and supports creating wallets, signing EIP-1559 / legacy transactions, and exporting signed raw transactions for broadcast via the online Offline Helper.

## Docker deployment

The container serves the static online build via `nginx:1.27-alpine` on port `80` with `Cache-Control: no-store` for `/config.json` and `/index.html` (service worker caching is disabled).

```bash
docker build -t pi-mew-interface .
docker run -d -p 127.0.0.1:3020:80 \
  -v /path/to/config.json:/usr/share/nginx/html/config.json:ro \
  pi-mew-interface
```

If no config volume is mounted, the image falls back to the keyless public RPC endpoints from `public/config.example.json`.

## License and Attribution

Based on [MyEtherWallet](https://github.com/MyEtherWallet/MyEtherWallet) v6.9.29, licensed under the [MIT License](./LICENSE).

## Links

- Website: [mew.cp0x.com](https://mew.cp0x.com/)
- Permissionless Interfaces: [pi.cp0x.com](https://pi.cp0x.com/)
- Twitter: [@cp0xdotcom](https://x.com/cp0xdotcom)
- Telegram: [@cp0xdotcom](https://t.me/cp0xdotcom)
