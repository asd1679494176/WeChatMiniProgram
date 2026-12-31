const dock = require('../../lib/presentation').dock
const store = require('../../lib/store')
const auction = require('../../lib/auction')
const view = require('../../lib/presentation')
const shops = require('../../lib/shops')

Page({
  switchDock: dock.switchDock,
  data: {theme:'folio', dockTabs: dock.tabs, filters:['全部店铺','已关注','我的店铺'], filter:0, category:0, categories:['全部'].concat(auction.categories), rows:[]},
  onShow() {
    view.syncTheme(this)

    dock.show()
    this.refresh()
    this.timer = setInterval(() => this.refresh(), 1000)
  },
  onHide() { clearInterval(this.timer) },
  onUnload() { clearInterval(this.timer) },

  refresh() {
    const {state, now} = store.getView()
    const {filter, categories, category} = this.data
    const rows = shops(state, now).filter(shop => {
      if (filter === 1 && !shop.followed) return false
      if (filter === 2 && !shop.own) return false
      return !category || shop.active.some(lot => lot.category === categories[category])
    })
    const cards = rows.map(shop => {
      const active = shop.active.filter(lot => !category || lot.category === categories[category])
      return {
        id: shop.id, name: shop.name, cover: shop.cover, initial: shop.initial,
        fans: shop.fans, score: shop.score, followed: shop.followed, own: shop.own,
        count: active.length, previews: active.slice(0, 3), review: shop.reviews[0] || null
      }
    })
    const signature = JSON.stringify(cards, (key,value) => key === 'clock' ? undefined : value)
    if (signature !== this.signature) {
      this.signature = signature
      this.setData({rows:cards})
    }
  },
  openLot(event) { view.openLot(event.currentTarget.dataset.id) },
  openShop(event) { wx.navigateTo({url:'/pages/shop/index?id=' + event.currentTarget.dataset.id}) },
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