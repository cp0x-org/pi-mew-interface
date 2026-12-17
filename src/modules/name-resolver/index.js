export default class Resolver {
  constructor(network) {
    this.network = network;
  }
  isValidName() {
    return false;
  }
  async resolveName() {
    throw new Error('Invalid Address!');
  }
  async resolveAddress() {
    return { name: '' };
  }
}
