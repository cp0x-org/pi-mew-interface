class BlockedRpcProvider {
  constructor(reason, effectiveUrl, options) {
    const opts = options || {};
    const message =
      reason || 'RPC endpoint failed chain verification and is blocked';
    const provider = {
      host: effectiveUrl || '',
      effectiveUrl: effectiveUrl || '',
      connected: false,
      isBlocked: true,
      isPendingVerification: Boolean(opts.isPendingVerification),
      blockReason: message,
      supportsSubscriptions: () => false,
      disconnect: () => {},
      send: (payload, callback) => {
        if (typeof callback === 'function') {
          callback(new Error(message));
        }
      }
    };
    provider.sendAsync = provider.send;
    provider.request = () => Promise.reject(new Error(message));
    return provider;
  }
}

export default BlockedRpcProvider;
