const store = require('../../lib/store')
const auction = require('../../lib/auction')
const view = require('../../lib/presentation')
const shops = require('../../lib/shops')

Page({
  data: {theme:'folio', filters:['在售','预展','已结束','评价'], filter:0, rows:[]},
  onLoad(options) { this.id = options.id },
  onShow() {
    view.syncTheme(this)

    this.refresh()
    this.timer = setInterval(() => this.refresh(), 1000)
  },
  onHide() { clearInterval(this.timer) },
  onUnload() { clearInterval(this.timer) },

  refresh() {
    const {state, now} = store.getView()
    const shop = shops(state, now).find(item => item.id === this.id)
    if (!shop) return
    const groups = [['live'], ['upcoming'], ['sold','unsold'], []]
    this.setData({shop, rows: shop.lots.filter(lot => groups[this.data.filter].includes(lot.status))})
  },
  manage() { wx.navigateTo({url:'/pages/services/index?mode=shop'}) },
  toggleWatch(event) {
    store.watch(event.currentTarget.dataset.id)
    this.refresh()
  },
  openLot(event) { view.openLot(event.currentTarget.dataset.id) },
  showReviews() {
    this.setData({filter:3})
    this.refresh()
  },
  follow(event) {
    try {
      store.follow(event.currentTarget.dataset.id)
      this.refresh()
    } catch (error) { view.notify(error) }
  },
  select(event) {
    this.setData({[event.currentTarget.dataset.key]: Number(event.currentTarget.dataset.index)})
    this.refresh()
  }
})