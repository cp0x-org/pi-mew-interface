class MEWPClass {
  constructor(providerName, web3, supportednetworks, chain) {
    this.web3 = web3;
    this.provider = providerName;
    this.supportednetworks = supportednetworks;
    this.chain = chain;
  }
  isSupportedNetwork() {
    return false;
  }
  getSupportedTokens() {
    return Promise.resolve([]);
  }
  getQuote() {
    return Promise.resolve([]);
  }
  getTrade() {
    return Promise.reject(new Error('Swap is disabled'));
  }
  getStatus() {
    return Promise.resolve(null);
  }
}

MEWPClass.supportedDexes = {
  PARASWAP: 'PARASWAP',
  ONE_INCH: 'ONE_INCH',
  ZERO_X: 'ZERO_X'
};

export default MEWPClass;
