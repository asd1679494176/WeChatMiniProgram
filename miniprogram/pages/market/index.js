const dock = require('../../lib/presentation').dock
const store = require('../../lib/store')
const auction = require('../../lib/auction')
const view = require('../../lib/presentation')

const states = [
  {id: 'all', label: '全部拍品'},
  {id: 'live', label: '竞拍中'},
  {id: 'fixed', label: '一口价'},
  {id: 'upcoming', label: '预展'},
  {id: 'closed', label: '已截拍'}
]
const sorts = ['推荐排序', '结束最早', '价格从低到高', '最新发布']

Page({
  switchDock: dock.switchDock,
  data: {theme:'folio', dockTabs: dock.tabs, compact: false, query: '', category: '全部', categories: ['全部'].concat(auction.categories), status: 'all',
    states, sorts, sortIndex: 0, focus: false, lots: []},

  onLoad() {
    this.setData({compact: wx.getStorageSync('market-layout') === 'list'})
  },

  toggleLayout() {
    const compact = !this.data.compact
    this.setData({compact})
    wx.setStorageSync('market-layout', compact ? 'list' : 'grid')
  },

  onShow() {
    view.syncTheme(this)

    dock.show()
    const app = getApp()
    const filters = app.globalData.marketFilters
    if (filters) {
      app.globalData.marketFilters = null
      this.setData({query: '', category: filters.category || '全部', status: filters.status || 'all',
        focus: Boolean(filters.focus), sortIndex: 0})
    }
    this.refresh()
    this.timer = setInterval(() => this.refresh(), 1000)
  },

  onHide() {
    clearInterval(this.timer)
    if (this.data.focus) this.setData({focus: false})
  },

  onUnload() { clearInterval(this.timer) },

  onPullDownRefresh() {
    this.refresh()
    wx.stopPullDownRefresh()
  },

  refresh() {
    const {state, now} = store.getView()
    const {query, category, status, sortIndex} = this.data
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const lots = state.lots.filter(lot => {
      const phase = auction.stateAt(lot, now)
      if (phase === 'cancelled') return false
      if (category !== '全部' && category !== lot.category) return false
      if (status === 'fixed' && (!lot.fixed || phase !== 'live')) return false
      if (status === 'live' && lot.fixed) return false
      if (status !== 'fixed' && (status === 'closed' ? !['sold', 'unsold'].includes(phase) : status !== 'all' && status !== phase)) return false
      const searchable = [lot.title, lot.category, lot.seller, (state.members[lot.sellerId] || {}).shop, lot.description].join(' ').toLowerCase()
      return words.every(word => searchable.includes(word))
    })

    const comparisons = [
      (first, second) => auction.stateAt(first, now) === auction.stateAt(second, now)
        ? second.bids.length - first.bids.length
        : phaseRank(first, now) - phaseRank(second, now),
      (first, second) => first.endsAt - second.endsAt,
      (first, second) => currentPrice(first) - currentPrice(second),
      (first, second) => second.createdAt - first.createdAt
    ]
    lots.sort(comparisons[sortIndex])
    this.setData({lots: lots.map(lot => view.lotView(lot, state, now))})
  },

  queryChange(event) { this.setData({query: event.detail.value});    this.refresh()
  },
  clearQuery() { this.setData({query: ''}); this.refresh() },
  chooseCategory(event) { this.setData({category: event.currentTarget.dataset.category}); this.refresh() },
  chooseStatus(event) { this.setData({status: event.currentTarget.dataset.status}); this.refresh() },
  chooseSort(event) { this.setData({sortIndex: Number(event.detail.value)}); this.refresh() },
  clearFilters() { this.setData({query: '', status: 'all', category: '全部', sortIndex: 0}); this.refresh() },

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

function currentPrice(lot) {
  const last = auction.latestBid(lot)
  return last ? last.amount : lot.startPrice
}

function phaseRank(lot, now) {
  return ['live', 'upcoming', 'sold', 'unsold'].indexOf(auction.stateAt(lot, now))
}
