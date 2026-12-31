const store = require('../../lib/store')
const auction = require('../../lib/auction')
const view = require('../../lib/presentation')
const shops = require('../../lib/shops')

Page({
  data: {theme:'folio', types:['店铺榜','买家榜','人气拍品'], type:0, periods:['近 7 天','近 30 天','近一年'], period:0, rows:[]},
  onShow() {
    view.syncTheme(this)
    this.refresh()
  },
  refresh() {
    const {state, now} = store.getView()
    const {period,type} = this.data
    const cutoff = now - [7,30,365][period] * 86400000
    const totals = new Map()
    const names = shops(state,now)
    if (type === 2) {
      for (const lot of state.lots) {
        if (lot.fixed) continue
        const count = lot.bids.filter(bid => bid.at >= cutoff).length
        if (count) totals.set(lot.id, {id:lot.id, name:lot.title, score:count, image:lot.images[0]})
      }
    } else {
      for (const order of state.orders) {
        if (order.createdAt < cutoff || order.status === 'refunded') continue
        const id = type ? order.buyerId : order.sellerId
        const name = type ? auction.latestBid(auction.getLot(state,order.lotId)).name : names.find(shop => shop.id === id).name
        const entry = totals.get(id) || {id, name, score:0}
        entry.score += order.amount
        totals.set(id, entry)
      }
    }
    const rows = Array.from(totals.values()).sort((a,b) => b.score - a.score)
    rows.forEach(row => { row.value = type === 2 ? row.score + ' 次出价' : '¥' + auction.money(row.score) })
    this.setData({rows})
  },
  inspect(event) {
    if (this.data.type === 0) this.openShop(event)
    if (this.data.type === 2) this.openLot(event)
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