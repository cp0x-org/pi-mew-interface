import app from './mainApp';
import '@/assets/fonts/MaterialDesignIcons/css/materialdesignicons.min.css';
import '@/assets/fonts/Roboto/css/Roboto.css';

import './components';

import Vue from 'vue';
import Router from 'vue-router';
import VueSocialSharing from 'vue-social-sharing';

/**Dapps Store */
import { dappStoreBeforeCreate } from '../dapps/dappsStore';

const originalPush = Router.prototype.push;
const originalReplace = Router.prototype.replace;
Router.prototype.push = function push(path) {
  return originalPush.call(this, path).catch(err => err);
};
Router.prototype.replace = function push(path) {
  return originalReplace.call(this, path).catch(err => err);
};
Router.prototype.originalPush = originalPush;
Router.prototype.originalReplace = originalReplace;

import router from '@/core/router';
import store from '@/core/store';
import Vuex from 'vuex';

import LottieAnimation from '@/core/directives/lottie';
import lokalise from '@/core/filters/lokalise';

// etc
import '@/core/plugins/registerServiceWorker';
import vuetify from '@/core/plugins/vuetify';
import apolloProvider from './apolloProvider';
import i18n from './i18n';
import * as locStore from 'store';
import VueLazyLoad from 'vue-lazyload';
import { loadRuntimeConfig } from '@/core/helpers/runtimeConfig';

// Directives
Vue.directive('lottie', LottieAnimation);

// Filters
Vue.filter('lokalise', lokalise);

Vue.use(VueSocialSharing);

//Router
Vue.use(Router);
Vue.use(Vuex);
Vue.config.productionTip = false;

// Detox: disable Amplitude and Intercom telemetry with no-op stubs
Vue.prototype.$amplitude = {
  track: () => {},
  setOptOut: () => {},
  identify: () => {},
  reset: () => {}
};
Vue.prototype.$intercom = {
  boot: () => {},
  update: () => {},
  show: () => {},
  hide: () => {}
};

// Lazy Loader
Vue.use(VueLazyLoad);

loadRuntimeConfig().finally(() => {
  new Vue({
    el: '#app',
    i18n,
    router,
    store,
    apolloProvider,
    vuetify,
    beforeCreate() {
      if (locStore.get('mew-testing') === undefined) {
        locStore.set('mew-testing', false);
      }
      this.$store.commit('custom/INIT_STORE');
      this.$store.commit('global/INIT_STORE');
      this.$store.commit('notifications/INIT_STORE');
      this.$store.commit('addressBook/INIT_STORE');
      this.$store.commit('article/INIT_STORE');
      this.$store.commit('popups/INIT_STORE');
      this.$store.commit('survey/INIT_STORE');
      this.$store.commit('stakingBanner/INIT_STORE');
      dappStoreBeforeCreate(this.$store);
    },
    render: h => h(app)
  });
});
