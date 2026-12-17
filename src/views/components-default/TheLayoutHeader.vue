<template>
  <v-sheet
    tile
    class="page-title-container pb-6 pb-md-8"
    :class="transparent ? 'pt-6 pt-md-8' : 'pt-12 pb-10'"
    :color="transparent ? 'transparent' : '#16161f'"
  >
    <v-container class="text-center white--text pt-4 pt-md-6">
      <h1 class="mb-3">{{ title }}</h1>
      <div
        v-if="subtitleLineOne || subtitleLineTwo || hasLink"
        style="max-width: 550px"
        class="mx-auto"
      >
        <h4 v-if="subtitleLineOne" class="cp0x-layout-subtitle">
          {{ subtitleLineOne }}
        </h4>
        <h4 v-if="subtitleLineTwo || hasLink" class="cp0x-layout-subtitle">
          {{ subtitleLineTwo }}
          <router-link
            v-if="hasLink"
            :to="{ name: routeObj.routeName }"
            class="cp0x-layout-link text-decoration--underline"
            @click.native="routeObj.func ? routeObj.func : () => {}"
          >
            {{ routeObj.text }}
          </router-link>
        </h4>
      </div>
    </v-container>
  </v-sheet>
</template>

<script>
export default {
  name: 'TheLayoutHeader',
  props: {
    title: { default: '', type: String },
    subtitleLineOne: { default: '', type: String },
    subtitleLineTwo: { default: '', type: String },
    /**
     * If you use this prop set hasLink to true, otherwise it will not be dispalyed.
     * routeObj should have the following:
     * {
     * @text string // text to be displayed
     * @rounteName string // route name of the router.js
     * }
     */
    routeObj: {
      default: function () {
        return {};
      },
      type: Object
    },
    hasLink: { default: false, type: Boolean },
    transparent: { default: false, type: Boolean }
  }
};
</script>

<style lang="scss" scoped>
.cp0x-layout-subtitle {
  color: #c9c9d6;
  font-weight: 400;
}

.cp0x-layout-link {
  color: #2cfffe !important;
  font-weight: 600;
}
</style>
