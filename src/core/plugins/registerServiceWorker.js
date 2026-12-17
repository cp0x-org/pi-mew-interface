const WALLET_CACHE_PREFIXES = ['mew-cp0x-', 'myetherwallet-'];

const getWalletTargets = () => {
  const baseUrl = process.env.BASE_URL ? process.env.BASE_URL : './';
  const appScope = new URL(baseUrl, window.location.href).href;
  const originScope = new URL('/', window.location.origin).href;
  const expectedWorkerUrl = new URL('service-worker.js', appScope).href;
  const allowedScopes =
    appScope === originScope ? [appScope] : [appScope, originScope];
  return { appScope, allowedScopes, expectedWorkerUrl };
};

const isWalletRegistration = (registration, targets) => {
  if (!registration || !targets.allowedScopes.includes(registration.scope)) {
    return false;
  }
  const workerUrls = [
    registration.active,
    registration.waiting,
    registration.installing
  ]
    .filter(Boolean)
    .map(worker => worker.scriptURL);
  return workerUrls.includes(targets.expectedWorkerUrl);
};

const isWalletCache = (cacheName, cacheScopes) => {
  const hasWalletPrefix = WALLET_CACHE_PREFIXES.some(prefix =>
    cacheName.startsWith(prefix)
  );
  if (!hasWalletPrefix) {
    return false;
  }
  return cacheScopes.some(scope => cacheName.endsWith(`-${scope}`));
};

export const unregisterServiceWorkers = () => {
  if (typeof window === 'undefined' || !window.navigator || !window.location) {
    return Promise.resolve();
  }
  if (
    window.location.protocol !== 'http:' &&
    window.location.protocol !== 'https:'
  ) {
    return Promise.resolve();
  }

  const targets = getWalletTargets();
  const matchedScopes = new Set();
  const retainedScopes = new Set();
  const sw = window.navigator.serviceWorker;
  const unregisterPromise =
    sw && typeof sw.getRegistrations === 'function'
      ? sw.getRegistrations().then(registrations => {
          const toUnregister = [];
          registrations.forEach(registration => {
            if (isWalletRegistration(registration, targets)) {
              if (registration.scope) {
                matchedScopes.add(registration.scope);
              }
              toUnregister.push(registration.unregister());
            } else if (registration && registration.scope) {
              retainedScopes.add(registration.scope);
            }
          });
          return Promise.all(toUnregister);
        })
      : Promise.resolve();

  return unregisterPromise
    .then(() => {
      if (!window.caches || typeof window.caches.keys !== 'function') {
        return undefined;
      }
      if (!retainedScopes.has(targets.appScope)) {
        matchedScopes.add(targets.appScope);
      }
      const cacheScopes = Array.from(matchedScopes).filter(
        scope => !retainedScopes.has(scope)
      );
      if (cacheScopes.length === 0) {
        return undefined;
      }
      return window.caches
        .keys()
        .then(cacheNames =>
          Promise.all(
            cacheNames
              .filter(name => isWalletCache(name, cacheScopes))
              .map(name => window.caches.delete(name))
          )
        );
    })
    .catch(() => {});
};

if (process.env.NODE_ENV === 'production') {
  unregisterServiceWorkers();
}
