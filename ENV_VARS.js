const version = require('./package.json').version;

module.exports = {
  VERSION: JSON.stringify(version),
  ROUTER_MODE: JSON.stringify(process.env.ROUTER_MODE || 'hash'),
  NODE_ENV: JSON.stringify(process.env.NODE_ENV),
  BTC_DONATION_ADDRESS: JSON.stringify('3G38fhKSPVfEWQ3GdrfAYjz8VgPfd5LHBm'),
  ETH_DONATION_ADDRESS: JSON.stringify(
    '0x4c82cfF7398f3D43b36e41B10fF6F42b14DD9385'
  ),
  FULL_SOURCEMAPS: JSON.stringify(process.env.FULL_SOURCEMAPS || 'false'),
  BUILD: JSON.stringify(process.env.BUILD || 'web'),
  INTERCOM_ID: JSON.stringify(process.env.INTERCOM_ID || ''),
  WALLET_CONNECT_PROJECT_ID: JSON.stringify(
    process.env.WALLET_CONNECT_PROJECT_ID || ''
  )
};
