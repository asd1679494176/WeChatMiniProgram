const store = require('./lib/store')

App({
  globalData: {
    marketFilters: null,
    accountTab: null
  },

  onLaunch() {
    store.getView()
  }
})
