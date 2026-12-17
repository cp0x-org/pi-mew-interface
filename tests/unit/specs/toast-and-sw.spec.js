import Vue from 'vue';
import Vuetify from 'vuetify';
import { mount, shallowMount, createLocalVue } from '@vue/test-utils';
import ModuleToast from '@/modules/toast/ModuleToast.vue';
import MewToast from '@/core/components/MewToast.vue';
import ToastEvents from '@/modules/toast/handler/toastEvents.js';
import { EventBus } from '@/core/plugins/eventBus.js';
import * as swPlugin from '@/core/plugins/registerServiceWorker.js';
import mainApp from '@/main/mainApp.vue';

Vue.use(Vuetify);
const localVue = createLocalVue();

const MewToastStub = {
  name: 'MewToast',
  props: {
    toastType: { type: String, default: '' },
    text: { type: String, default: '' },
    linkObj: { type: Object, default: () => ({}) },
    duration: { type: Number, default: 0 },
    persistent: { type: Boolean, default: false }
  },
  data() {
    return { showsToast: false, showCount: 0 };
  },
  methods: {
    showToast() {
      this.showsToast = true;
      this.showCount += 1;
    },
    close() {
      if (this.showsToast) {
        this.showsToast = false;
        this.$emit('closed');
      }
    }
  },
  template: '<div :data-toast-type="toastType">{{ text }}</div>'
};

const VBottomSheetStub = {
  name: 'VBottomSheet',
  props: { value: { type: Boolean, default: false } },
  methods: {
    showScroll() {}
  },
  template: '<div><slot /></div>'
};

describe('ModuleToast, MewToast and Service Worker cleanup', () => {
  const originalBaseUrl = process.env.BASE_URL;
  const originalCachesDescriptor = Object.getOwnPropertyDescriptor(
    window,
    'caches'
  );
  const originalSwDescriptor = Object.getOwnPropertyDescriptor(
    window.navigator,
    'serviceWorker'
  );

  beforeEach(() => {
    jest.useRealTimers();
    process.env.BASE_URL = './';
  });

  afterEach(() => {
    process.env.BASE_URL = originalBaseUrl;
    if (originalCachesDescriptor) {
      Object.defineProperty(window, 'caches', originalCachesDescriptor);
    } else {
      delete window.caches;
    }
    if (originalSwDescriptor) {
      Object.defineProperty(
        window.navigator,
        'serviceWorker',
        originalSwDescriptor
      );
    } else {
      delete window.navigator.serviceWorker;
    }
    jest.restoreAllMocks();
  });

  test('closing an INFO toast does not wipe text of an active SUCCESS toast', async () => {
    const wrapper = shallowMount(ModuleToast, {
      localVue,
      stubs: {
        'mew-toast': MewToastStub
      }
    });

    EventBus.$emit(ToastEvents.info, 'Downloading update...', {}, 6000);
    await wrapper.vm.$nextTick();

    EventBus.$emit(
      ToastEvents.success,
      'Switched network to: Ethereum',
      { title: 'Details', url: 'https://example.org' },
      4000
    );
    await wrapper.vm.$nextTick();

    const infoToast = wrapper.find('[data-toast-type="info"]');
    const successToast = wrapper.find('[data-toast-type="success"]');

    // INFO is closed cleanly when SUCCESS arrives without wiping SUCCESS text
    expect(infoToast.vm.showsToast).toBe(false);
    expect(infoToast.props('text')).toBe('');
    expect(successToast.vm.showsToast).toBe(true);
    expect(successToast.props('text')).toBe('Switched network to: Ethereum');
    expect(successToast.props('duration')).toBe(4000);
    expect(successToast.props('linkObj')).toEqual({
      title: 'Details',
      url: 'https://example.org'
    });

    // Even an explicit delayed closed event from INFO cannot wipe SUCCESS
    infoToast.vm.$emit('closed');
    await wrapper.vm.$nextTick();
    expect(successToast.props('text')).toBe('Switched network to: Ethereum');

    wrapper.destroy();
  });

  test('ERROR -> SUCCESS -> ERROR with real Vuetify sheets leaves only the latest ERROR active in foreground', async () => {
    const hadShadowRoot = typeof global.ShadowRoot !== 'undefined';
    if (!hadShadowRoot) {
      global.ShadowRoot = function ShadowRoot() {};
    }
    const vuetify = new Vuetify();
    const appHost = document.createElement('div');
    appHost.setAttribute('data-app', 'true');
    const mountPoint = document.createElement('div');
    appHost.appendChild(mountPoint);
    document.body.appendChild(appHost);

    const wrapper = mount(ModuleToast, {
      localVue,
      vuetify,
      attachTo: mountPoint,
      components: {
        'mew-toast': MewToast
      }
    });

    try {
      const errorSheet = wrapper.vm.$refs[ToastEvents.error][0];
      const successSheet = wrapper.vm.$refs[ToastEvents.success][0];

      EventBus.$emit(ToastEvents.error, 'Initial RPC error', {}, 6000);
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();
      expect(errorSheet.showsToast).toBe(true);
      expect(successSheet.showsToast).toBe(false);

      EventBus.$emit(ToastEvents.success, 'Switched network to: ETH', {}, 6000);
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();
      expect(successSheet.showsToast).toBe(true);
      expect(errorSheet.showsToast).toBe(false);

      EventBus.$emit(
        ToastEvents.error,
        "Current wallet's network is unsupported",
        {},
        6000
      );
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();

      // Success sheet must be closed so it never obscures the re-triggered error sheet
      expect(successSheet.showsToast).toBe(false);
      expect(errorSheet.showsToast).toBe(true);
      expect(errorSheet.text).toBe("Current wallet's network is unsupported");

      const activeSheets = Array.from(
        document.querySelectorAll('.v-dialog__content--active')
      );
      expect(activeSheets.length).toBe(1);
      expect(activeSheets[0].textContent).toContain(
        "Current wallet's network is unsupported"
      );
    } finally {
      wrapper.destroy();
      appHost.remove();
      if (!hadShadowRoot) {
        delete global.ShadowRoot;
      }
    }
  });

  test('synchronous ERROR -> SUCCESS -> ERROR burst opens only the latest ERROR', async () => {
    const wrapper = shallowMount(ModuleToast, {
      localVue,
      stubs: {
        'mew-toast': MewToastStub
      }
    });

    EventBus.$emit(ToastEvents.error, 'First error', {}, 6000);
    EventBus.$emit(ToastEvents.success, 'Intermediate success', {}, 6000);
    EventBus.$emit(ToastEvents.error, 'Final error', {}, 6000);
    await wrapper.vm.$nextTick();

    const errorToast = wrapper.find('[data-toast-type="error"]');
    const successToast = wrapper.find('[data-toast-type="success"]');

    expect(errorToast.vm.showsToast).toBe(true);
    expect(errorToast.props('text')).toBe('Final error');
    expect(successToast.vm.showsToast).toBe(false);

    wrapper.destroy();
  });

  test('ModuleToast detaches EventBus listeners on destroy', async () => {
    const wrapper = shallowMount(ModuleToast, {
      localVue,
      stubs: {
        'mew-toast': MewToastStub
      }
    });
    const successListenersBefore = (EventBus._events[ToastEvents.success] || [])
      .length;

    wrapper.destroy();

    const successListenersAfter = (EventBus._events[ToastEvents.success] || [])
      .length;
    expect(successListenersAfter).toBe(successListenersBefore - 1);
  });

  test('MewToast resets previous auto-close timer when showToast is called again', async () => {
    jest.useFakeTimers();

    const wrapper = shallowMount(MewToast, {
      localVue,
      propsData: {
        toastType: 'success',
        text: 'Copied',
        duration: 5000,
        persistent: false
      },
      stubs: {
        'v-bottom-sheet': VBottomSheetStub,
        'v-sheet': true,
        'v-container': true,
        'v-row': true,
        'v-icon': true
      }
    });

    wrapper.vm.showToast();
    expect(wrapper.vm.showsToast).toBe(true);

    jest.advanceTimersByTime(4000);
    // Re-trigger toast at t=4000ms; timer must extend to t=9000ms
    wrapper.vm.showToast();

    jest.advanceTimersByTime(2000); // t=6000ms: old timer would have fired at 5000ms
    expect(wrapper.vm.showsToast).toBe(true);

    jest.advanceTimersByTime(3000); // t=9000ms: new timer fires
    expect(wrapper.vm.showsToast).toBe(false);

    wrapper.destroy();
  });

  test('unregisterServiceWorkers removes only wallet SW and scoped wallet caches', async () => {
    expect(typeof swPlugin.unregisterServiceWorkers).toBe('function');

    const originScope = new URL('/', window.location.origin).href;
    const expectedWorkerUrl = new URL('service-worker.js', originScope).href;

    const unregisterWallet = jest.fn().mockResolvedValue(true);
    const unregisterSiblingApp = jest.fn().mockResolvedValue(true);
    const registerSpy = jest.fn();
    const deleteCache = jest.fn().mockResolvedValue(true);

    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      writable: true,
      value: {
        getRegistrations: jest.fn().mockResolvedValue([
          {
            scope: originScope,
            active: { scriptURL: expectedWorkerUrl },
            unregister: unregisterWallet
          },
          {
            scope: `${originScope}other-app/`,
            active: { scriptURL: `${originScope}other-app/service-worker.js` },
            unregister: unregisterSiblingApp
          }
        ]),
        register: registerSpy
      }
    });
    Object.defineProperty(window, 'caches', {
      configurable: true,
      writable: true,
      value: {
        keys: jest
          .fn()
          .mockResolvedValue([
            `mew-cp0x-6.9.29-precache-v2-${originScope}`,
            `myetherwallet-6.9.29-precache-v2-${originScope}`,
            `mew-cp0x-6.9.29-precache-v2-${originScope}other-app/`,
            `workbox-precache-v2-${originScope}`,
            'unrelated-app-cache'
          ]),
        delete: deleteCache
      }
    });

    await swPlugin.unregisterServiceWorkers();

    expect(unregisterWallet).toHaveBeenCalledTimes(1);
    expect(unregisterSiblingApp).not.toHaveBeenCalled();
    expect(registerSpy).not.toHaveBeenCalled();

    expect(deleteCache).toHaveBeenCalledWith(
      `mew-cp0x-6.9.29-precache-v2-${originScope}`
    );
    expect(deleteCache).toHaveBeenCalledWith(
      `myetherwallet-6.9.29-precache-v2-${originScope}`
    );
    expect(deleteCache).not.toHaveBeenCalledWith(
      `mew-cp0x-6.9.29-precache-v2-${originScope}other-app/`
    );
    expect(deleteCache).not.toHaveBeenCalledWith(
      `workbox-precache-v2-${originScope}`
    );
    expect(deleteCache).not.toHaveBeenCalledWith('unrelated-app-cache');
  });

  test('unregisterServiceWorkers preserves caches when a nonmatching worker owns appScope', async () => {
    const originScope = new URL('/', window.location.origin).href;
    const unregisterForeign = jest.fn().mockResolvedValue(true);
    const deleteCache = jest.fn().mockResolvedValue(true);

    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      writable: true,
      value: {
        getRegistrations: jest.fn().mockResolvedValue([
          {
            scope: originScope,
            active: { scriptURL: `${originScope}other/service-worker.js` },
            unregister: unregisterForeign
          }
        ])
      }
    });
    Object.defineProperty(window, 'caches', {
      configurable: true,
      writable: true,
      value: {
        keys: jest
          .fn()
          .mockResolvedValue([
            `myetherwallet-6.9.29-precache-v2-${originScope}`,
            `mew-cp0x-6.9.29-precache-v2-${originScope}`
          ]),
        delete: deleteCache
      }
    });

    await swPlugin.unregisterServiceWorkers();

    expect(unregisterForeign).not.toHaveBeenCalled();
    expect(deleteCache).not.toHaveBeenCalled();
  });

  test('unregisterServiceWorkers cleans orphaned wallet caches when no SW is registered', async () => {
    const originScope = new URL('/', window.location.origin).href;
    const deleteCache = jest.fn().mockResolvedValue(true);

    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      writable: true,
      value: {
        getRegistrations: jest.fn().mockResolvedValue([])
      }
    });
    Object.defineProperty(window, 'caches', {
      configurable: true,
      writable: true,
      value: {
        keys: jest
          .fn()
          .mockResolvedValue([
            `mew-cp0x-6.9.29-precache-v2-${originScope}`,
            `workbox-precache-v2-${originScope}`
          ]),
        delete: deleteCache
      }
    });

    await swPlugin.unregisterServiceWorkers();

    expect(deleteCache).toHaveBeenCalledWith(
      `mew-cp0x-6.9.29-precache-v2-${originScope}`
    );
    expect(deleteCache).not.toHaveBeenCalledWith(
      `workbox-precache-v2-${originScope}`
    );
  });

  test('unregisterServiceWorkers resolves empty BASE_URL relatively on non-root subpath deployments', async () => {
    const prevPath = window.location.pathname + window.location.hash;
    window.history.replaceState({}, '', '/wallet/#/home');
    process.env.BASE_URL = '';

    const originScope = new URL('/', window.location.origin).href;
    const walletScope = `${originScope}wallet/`;
    const unregisterSubpathWallet = jest.fn().mockResolvedValue(true);
    const unregisterRootOther = jest.fn().mockResolvedValue(true);
    const deleteCache = jest.fn().mockResolvedValue(true);

    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      writable: true,
      value: {
        getRegistrations: jest.fn().mockResolvedValue([
          {
            scope: walletScope,
            active: { scriptURL: `${walletScope}service-worker.js` },
            unregister: unregisterSubpathWallet
          },
          {
            scope: originScope,
            active: { scriptURL: `${originScope}service-worker.js` },
            unregister: unregisterRootOther
          }
        ])
      }
    });
    Object.defineProperty(window, 'caches', {
      configurable: true,
      writable: true,
      value: {
        keys: jest
          .fn()
          .mockResolvedValue([
            `mew-cp0x-6.9.29-precache-v2-${walletScope}`,
            `mew-cp0x-6.9.29-precache-v2-${originScope}`
          ]),
        delete: deleteCache
      }
    });

    try {
      await swPlugin.unregisterServiceWorkers();

      expect(unregisterSubpathWallet).toHaveBeenCalledTimes(1);
      expect(unregisterRootOther).not.toHaveBeenCalled();
      expect(deleteCache).toHaveBeenCalledWith(
        `mew-cp0x-6.9.29-precache-v2-${walletScope}`
      );
      expect(deleteCache).not.toHaveBeenCalledWith(
        `mew-cp0x-6.9.29-precache-v2-${originScope}`
      );
    } finally {
      window.history.replaceState({}, '', prevPath || '/');
    }
  });

  test('mainApp does not attach PWA_UPDATED toast listeners', () => {
    const addListenerSpy = jest.spyOn(window, 'addEventListener');
    const createdHook = mainApp.created;
    const mockVm = {
      $t: key => key,
      $vuetify: { theme: { dark: true } }
    };

    createdHook.call(mockVm);

    const registeredEvents = addListenerSpy.mock.calls.map(call => call[0]);
    expect(registeredEvents).not.toContain('PWA_UPDATED');
    expect(registeredEvents).not.toContain('PWA_UPDATE_FOUND');
    expect(registeredEvents).not.toContain('PWA_MOUNT_ERROR');
  });
});
