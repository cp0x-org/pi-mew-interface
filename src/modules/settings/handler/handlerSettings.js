import vuexStore from '@/core/store';
import { IMPORTABLE_GLOBAL_KEYS } from '@/core/store/global/mutations';
import { mapActions } from 'vuex';
import { isString, keys } from 'lodash';
import xss from 'xss';

export default class Settings {
  constructor() {
    this.$store = vuexStore;
    this.validFields = Array.from(IMPORTABLE_GLOBAL_KEYS);
    Object.assign(this, mapActions('global', ['setImportedState']));
  }

  // Receives object from file read in module
  // Returns a promise so the module can react accordingly
  importStore(file) {
    return new Promise((resolve, reject) => {
      const _this = this;
      try {
        const reader = new FileReader();
        reader.onerror = () => {
          reject(
            new Error(
              (reader.error && reader.error.message) ||
                'Failed to read settings file'
            )
          );
        };
        reader.onloadend = evt => {
          if (reader.error) return;
          const file = evt.target.result;
          try {
            const obj = JSON.parse(file);
            const parsedObj = _this._validateImportObject(obj);
            // sets the imported state to the store
            _this
              .setImportedState(parsedObj)
              .then(() => {
                resolve();
              })
              .catch(err => {
                reject(err);
              });
          } catch (err) {
            reject(
              new Error(
                'Invalid JSON: ' + ((err && err.message) || String(err))
              )
            );
          }
        };
        reader.readAsBinaryString(file);
      } catch (e) {
        reject(e.message);
      }
    });
  }

  exportStore() {
    const body = document.body;
    const time = new Date();
    const filename = `Store-Export-${time.getTime()}.json`;
    const newObj = {};
    this.validFields.forEach(field => {
      if (
        Object.prototype.hasOwnProperty.call(this.$store.state.global, field)
      ) {
        newObj[field] = this.$store.state.global[field];
      }
    });
    const el = document.createElement('a');
    el.setAttribute(
      'href',
      `data:text/plain;charset=utf-8,${encodeURIComponent(
        JSON.stringify(newObj)
      )}`
    );
    el.setAttribute('download', filename);
    body.appendChild(el);
    el.click();
    body.removeChild(el);
  }

  // Validates the passed object for import
  // strips strings and only accepts safe preference keys
  _validateImportObject(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('Imported settings root must be a JSON object');
    }
    const newObj = {};
    keys(obj).forEach(item => {
      if (IMPORTABLE_GLOBAL_KEYS.has(item)) {
        newObj[item] = isString(obj[item]) ? xss(obj[item]) : obj[item];
      }
    });
    return newObj;
  }
}
