const dock = require('../../lib/presentation').dock
const store = require('../../lib/store')
const auction = require('../../lib/auction')
const view = require('../../lib/presentation')

const categories = [
  {name: '文玩', icon: 'vase'},
  {name: '数码', icon: 'camera'},
  {name: '腕表', icon: 'watch'},
  {name: '家居', icon: 'chair'},
  {name: '配饰', icon: 'bag'}
]

Page({
  toggleTheme: view.toggleTheme,
  switchDock: dock.switchDock,
  data: {theme:'folio', dockTabs: dock.tabs, feed: 0, feeds: ['热门竞拍', '即将结束', '一口价', '最新上架'], categories, headerTop: 28, headerHeight: 48, headline: null, lots: [], upcoming: []},

  onLoad() {
    try {
      const status = wx.getWindowInfo().statusBarHeight || 24
      const capsule = wx.getMenuButtonBoundingClientRect()
      const aligned = capsule.width > 0 && capsule.top >= status
      this.setData({
        headerTop: aligned ? capsule.top : status + 6,
        headerHeight: aligned ? Math.max(36, capsule.height) : 42
      })
    } catch (error) {
      // The default spacing leaves clearance if the device omits screen metrics.
    }
  },

  onShow() {
    view.syncTheme(this)

    dock.show()
    this.refresh()
    clearInterval(this.timer)
    this.timer = setInterval(() => this.tick(), 1000)
  },

  onHide() { clearInterval(this.timer) },
  onUnload() { clearInterval(this.timer) },

  onPullDownRefresh() {
    this.refresh(true)
    wx.stopPullDownRefresh()
  },

  tick() {
    const now = Date.now() + this.clockOffset
    if (now >= this.nextChange) return this.refresh()
    const updates = {}
    for (const timer of this.clocks) {
      const value = view.countdown(timer.end - now)
      if (value !== timer.value) {
        timer.value = value
        updates[timer.path] = value
      }
    }
    if (Object.keys(updates).length) this.setData(updates)
  },

  refresh(reorder = false) {
    const {state, now} = store.getView()
    const today = new Date(now)
    const dateLine = today.getFullYear() + '年' + (today.getMonth()+1) + '月' + today.getDate() + '日  ·  星期' + '日一二三四五六'[today.getDay()]
    const available = state.lots.filter(lot => auction.stateAt(lot, now) === 'live')
    const live = available.filter(lot => !lot.fixed)
    // Keep the current feature and hot ranking while the user browses.
    const keepOrder = !reorder && this.data.feed === 0 && this.lastFeed === 0
    const previous = keepOrder && this.data.headline
    const pinned = previous && (live.length ? live : available).find(lot => lot.id === previous.id)
    const headline = pinned || live.find(lot => lot.id === 'celadon') || live[0] || available[0]
    let lots = live.filter(lot => lot !== headline).sort((a, b) => b.bids.length - a.bids.length)
    if (!live.length) lots = available.filter(lot => lot !== headline)
    if (keepOrder) {
      const remaining = new Map(lots.map(lot => [lot.id, lot]))
      const kept = []
      for (const card of this.data.lots) {
        if (remaining.has(card.id)) kept.push(remaining.get(card.id))
        remaining.delete(card.id)
      }
      lots = kept.concat(Array.from(remaining.values()))
    }
    this.lastFeed = this.data.feed
    if (this.data.feed === 1) lots = live.sort((a, b) => a.endsAt - b.endsAt)
    if (this.data.feed === 2) lots = available.filter(lot => lot.fixed)
    if (this.data.feed === 3) lots = available.sort((a, b) => b.createdAt - a.createdAt)
    const upcoming = state.lots.filter(lot => auction.stateAt(lot, now) === 'upcoming')
      .sort((first, second) => first.startsAt - second.startsAt).slice(0, 2)
    const featured = headline ? view.lotView(headline, state, now) : null
    const cards = lots.map(lot => view.lotView(lot, state, now))
    // Local demo time only changes while this tab is hidden. Rebuild at
    // midnight or when an auction opens/closes, not on every clock tick.
    this.clockOffset = state.clockOffset || 0
    this.nextChange = today.setHours(24, 0, 0, 0)
    for (const lot of state.lots) {
      if (lot.cancelledAt) continue
      if (lot.startsAt > now) this.nextChange = Math.min(this.nextChange, lot.startsAt)
      if (lot.endsAt > now) this.nextChange = Math.min(this.nextChange, lot.endsAt)
    }
    this.clocks = []
    const track = (path, end) => this.clocks.push({path, end, value: view.countdown(end - now)})
    if (headline) track('headline.clock', headline.endsAt)
    lots.forEach((lot, i) => track('lots[' + i + '].clock', lot.endsAt))
    upcoming.forEach((lot, i) => track('upcoming[' + i + '].clock', lot.startsAt))
    this.setData({
      dateLine,
      feeds: [live.length ? '热门竞拍' : '在售精选', '即将结束', '一口价', '最新上架'],
      headline: featured,
      lots: cards,
      upcoming: upcoming.map(lot => view.lotView(lot, state, now))
    })
  },

  changeFeed(event) {
    const feed = Number(event.currentTarget.dataset.index)
    if (feed === this.data.feed) return
    this.setData({feed})
    this.refresh(true)
  },

  discover(event) {
    if (event.currentTarget.dataset.page === 'shops') return wx.switchTab({url: '/pages/shops/index'})
    wx.navigateTo({url: '/pages/' + event.currentTarget.dataset.page + '/index'})
  },

  openMarket(event) {
    const {category, status, focus} = event.currentTarget.dataset
    getApp().globalData.marketFilters = {category, status, focus}
    wx.switchTab({url: '/pages/market/index'})
  },

  openLot(event) { view.openLot(event.currentTarget.dataset.id) },

  toggleWatch(event) {
    try {
      store.watch(event.currentTarget.dataset.id)
      this.refresh()
    } catch (error) {
      view.notify(error)
    }
  }
})
