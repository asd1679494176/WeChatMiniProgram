const dock = require('../../lib/presentation').dock
const store = require('../../lib/store')
const auction = require('../../lib/auction')
const view = require('../../lib/presentation')

const tabs = [
  {id: 'watching', label: '关注', empty: '还没有关注的拍品', button: '去逛拍'},
  {id: 'bidding', label: '出价', empty: '还没有出价记录', button: '去逛拍'},
  {id: 'selling', label: '发拍', empty: '还没有发布过拍品', button: '去发拍'},
  {id: 'orders', label: '订单', empty: '还没有成交订单', button: '去逛拍'}
]

const services = [
      {mode:'offers', title:'议价记录'}, {mode:'history', title:'我的足迹'}, {mode:'following', title:'关注店铺'},
      {mode:'bids', title:'出价明细'}, {mode:'shop', title:'店铺管理'},
      {mode:'address', title:'收货地址'}, {mode:'wallet', title:'交易账单'},
      {mode:'logistics', title:'快递中心'}, {mode:'rank', title:'拍场榜单'}
    ]

Page({
  toggleTheme: view.toggleTheme,
  switchDock: dock.switchDock,
  data: {theme:'folio', dockTabs: dock.tabs,
    services,
    filters:['全部','待付款','待发货','待收货','售后','完成'],
    roles:['全部身份','我买到的','我售出的'], kinds:['全部订单','拍卖订单','一口价订单'],
    filter:0, role:0, kind:0, tabs, tab: tabs[0], profile: auction.profiles.lin, toolsOpen: false, demoTime: '', rows: []},

  onShow() {
    view.syncTheme(this)

    dock.show()
    const app = getApp()
    const tab = tabs.find(item => item.id === app.globalData.accountTab)
    app.globalData.accountTab = null
    if (tab) this.setData({tab, filter:0, role:0, kind:0})
    this.refresh()
    this.timer = setInterval(() => this.refresh(), 1000)
  },

  onHide() { clearInterval(this.timer) },
  onUnload() { clearInterval(this.timer) },

  onPullDownRefresh() {
    this.refresh()
    wx.stopPullDownRefresh()
  },

  refresh() {
    const {state, now} = store.getView()
    const {profileId} = state
    const watching = state.watching[profileId]
    const watchedLots = state.lots.filter(lot => watching.includes(lot.id))
    const buyerLots = state.lots.filter(lot => !lot.fixed && lot.bids.some(bid => bid.userId === profileId))
    const sellerLots = state.lots.filter(lot => lot.sellerId === profileId)
    const orders = state.orders.filter(order => [order.buyerId, order.sellerId].includes(profileId))
    const rowsByTab = {
      watching: watchedLots,
      bidding: buyerLots,
      selling: sellerLots
    }
    const counts = {watching: watchedLots.length, bidding: buyerLots.length, selling: sellerLots.length, orders: orders.length}
    const active = this.data.tab.id
    let rows
    if (active === 'orders') {
      const {filter,role,kind} = this.data
      const groups = [[],['unpaid'],['toShip'],['shipped'],['refund','refunded'],['complete']]
      rows = orders.filter(order => {
        if (filter && !groups[filter].includes(order.status)) return false
        if (role && (role === 1 ? order.buyerId : order.sellerId) !== profileId) return false
        return !kind || Boolean(auction.getLot(state, order.lotId).fixed) === (kind === 2)
      }).sort((first, second) => second.createdAt - first.createdAt).map(order => {
        const lot = state.lots.find(item => item.id === order.lotId)
        return view.orderView(order, lot, state)
      })
    } else {
      rows = rowsByTab[active].map(lot => {
        const card = view.lotView(lot, state, now)
        if (active === 'bidding') {
          const leading = auction.latestBid(lot).userId === profileId
          const personalBid = lot.bids.slice().reverse().find(bid => bid.userId === profileId)
          card.personalPrice = auction.money(personalBid.amount)
          card.personalStatus = card.status === 'sold' ? (leading ? '已拍得' : '未拍得') : (leading ? '领先' : '已被超越')
        }
        return card
      })
    }

    this.setData({
      rows, demoTime: view.date(now), profile: auction.profiles[profileId],
      tabs: tabs.map(tab => Object.assign({}, tab, {count: counts[tab.id]}))
    })
  },

  service(event) {
    const mode = event.currentTarget.dataset.mode
    wx.navigateTo({url:mode === 'rank' ? '/pages/rank/index' : '/pages/services/index?mode=' + mode})
  },

  filterOrders(event) {
    this.setData({[event.currentTarget.dataset.key]:Number(event.currentTarget.dataset.index)})
    this.refresh()
  },

  chooseTab(event) {
    const tab = tabs.find(item => item.id === event.currentTarget.dataset.tab)
    if (tab) {
      this.setData({tab})
      this.refresh()
    }
  },

  openRow(event) {
    const id = event.currentTarget.dataset.id
    if (this.data.tab.id === 'orders') view.openOrder(id)
    else view.openLot(id)
  },

  emptyAction() {
    const url = this.data.tab.id === 'selling' ? '/pages/publish/index' : '/pages/market/index'
    wx.switchTab({url})
  },

  switchProfile() {
    const other = this.data.profile.id === 'lin' ? auction.profiles.zhou : auction.profiles.lin
    wx.showModal({
      title: '切换为' + other.name,
      content: '切换后可以用这个身份发布、出价和处理成交订单。',
      confirmText: '切换',
      success: result => {
        if (!result.confirm) return
        try {
          store.switchProfile(other.id)
          this.setData({filter:0,role:0,kind:0})
          this.refresh()
        } catch (error) {
          view.notify(error)
        }
      }
    })
  },

  toggleTools() { this.setData({toolsOpen: !this.data.toolsOpen}) },

  advance(event) {
    try {
      store.advance(Number(event.currentTarget.dataset.minutes))
      this.refresh()
      wx.showToast({title: '演示时间已推进', icon: 'none'})
    } catch (error) {
      view.notify(error)
    }
  },

  reset() {
    wx.showModal({
      title: '重置本地演示？',
      content: '将清空两种身份的本地拍品、店铺资料、地址、足迹、关注、报价、订单和评价，恢复示例数据。',
      confirmText: '重置',
      confirmColor: '#9b442b',
      success: result => {
        if (!result.confirm) return
        try {
          store.reset().forEach(filePath => wx.getFileSystemManager().unlink({filePath, fail: () => {}}))
          this.setData({tab: tabs[0], filter:0, kind:0, role:0})
          this.refresh()
          wx.showToast({title: '示例已恢复', icon: 'success'})
        } catch (error) {
          view.notify(error)
        }
      }
    })
  }
})
