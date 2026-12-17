<template>
  <div>
    <mew-toast
      v-for="toast in toastGenerator"
      :ref="toast.event"
      :key="toast.event + toast.type"
      :persistent="false"
      :duration="toastState[toast.type].duration"
      :toast-type="toast.type"
      :text="toastState[toast.type].text"
      :link-obj="toastState[toast.type].linkObj"
      @closed="onClose(toast.type)"
    />
  </div>
</template>
<script>
import ToastEvents from './handler/toastEvents.js';
import { EventBus } from '@/core/plugins/eventBus.js';

const createToastState = () => ({
  text: '',
  linkObj: {},
  duration: 6000
});

const createInitialToastState = () =>
  Object.keys(ToastEvents).reduce((acc, type) => {
    acc[type] = createToastState();
    return acc;
  }, {});

export default {
  name: 'ModuleToast',
  data() {
    return {
      toastState: createInitialToastState()
    };
  },
  computed: {
    toastGenerator() {
      return Object.keys(ToastEvents).map(type => ({
        type,
        event: ToastEvents[type]
      }));
    }
  },
  beforeMount() {
    this.handlers = {};
    this.pendingSeq = {};
    this.latestSeq = 0;
    Object.keys(ToastEvents).forEach(type => {
      const eventName = ToastEvents[type];
      const handler = (text, obj, duration) => {
        const seq = ++this.latestSeq;
        this.closeOtherToasts(type);
        this.pendingSeq[type] = seq;
        this.$set(this.toastState, type, {
          text: text || '',
          linkObj: obj || {},
          duration: typeof duration === 'number' ? duration : 6000
        });
        this.$nextTick(() => {
          if (this.pendingSeq && this.pendingSeq[type] === seq) {
            this.pendingSeq[type] = null;
          }
          if (!this._isDestroyed && seq === this.latestSeq) {
            this.callToast(eventName);
          }
        });
      };
      this.handlers[eventName] = handler;
      EventBus.$on(eventName, handler);
    });
  },
  beforeDestroy() {
    if (this.handlers) {
      Object.keys(this.handlers).forEach(eventName => {
        EventBus.$off(eventName, this.handlers[eventName]);
      });
      this.handlers = null;
    }
    this.pendingSeq = {};
  },
  methods: {
    closeOtherToasts(activeType) {
      Object.keys(ToastEvents).forEach(otherType => {
        if (otherType === activeType) return;
        if (this.pendingSeq) {
          this.pendingSeq[otherType] = null;
        }
        const ref = ToastEvents[otherType];
        if (
          this.$refs[ref] &&
          this.$refs[ref].length > 0 &&
          typeof this.$refs[ref][0].close === 'function'
        ) {
          this.$refs[ref][0].close();
        }
      });
    },
    onClose(type) {
      if (
        type &&
        Object.prototype.hasOwnProperty.call(this.toastState, type) &&
        !(this.pendingSeq && this.pendingSeq[type])
      ) {
        this.$set(this.toastState, type, createToastState());
      }
    },
    callToast(ref) {
      if (this.$refs[ref] && this.$refs[ref].length > 0) {
        this.$refs[ref][0].showToast();
      }
    }
  }
};
</script>
