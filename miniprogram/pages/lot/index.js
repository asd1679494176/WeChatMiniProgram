const store = require('../../lib/store')
const auction = require('../../lib/auction')
const view = require('../../lib/presentation')

Page({
  data: {theme:'folio', ready: false, lot: null, imageIndex: 0, showRules: false, showAll: false,
    bidSheet: false, bidAmount: '', busy: false},

  onLoad(options) {
    this.lotId = options.id
    if (store.getView().state.lots.some(item => item.id === options.id)) store.visit(options.id)
  },

  shop() { wx.navigateTo({url: '/pages/shop/index?id=' + this.data.lot.sellerId}) },

  offer() {
    wx.showModal({
      title:'向卖家报价', editable:true, placeholderText:'输入低于一口价的金额（元）',
      confirmText:'提交报价',
      success: result => {
        if (!result.confirm) return
        try {
          store.offer(this.lotId,result.content)
          wx.navigateTo({url:'/pages/services/index?mode=offers'})
        } catch (error) { view.notify(error) }
      }
    })
  },

  buy() {
    const lot = this.data.lot
    wx.showModal({
      title: '确认购买',
      content: lot.title + ' · ¥' + lot.price + (lot.shippingFree ? ' 包邮' : '，另付运费 ¥' + lot.shipping),
      confirmText: '创建订单',
      success: result => {
        if (!result.confirm) return
        try {
          const id = store.buy(lot.id)
          this.refresh()
          view.openOrder(id)
        } catch (error) { view.notify(error) }
      }
    })
  },

  onShow() {
    view.syncTheme(this)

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
    const lot = state.lots.find(item => item.id === this.lotId)
    if (!lot) {
      this.setData({ready: true, lot: null, bidSheet: false})
      return
    }
    const card = view.lotView(lot, state, now)
    const owner = lot.sellerId === state.profileId
    const last = auction.latestBid(lot)
    const leading = Boolean(last && last.userId === state.profileId)
    const exhausted = auction.minimumBid(lot) > auction.MAX_AMOUNT
    const open = card.status === 'live'
    const canBid = !lot.fixed && open && !owner && !leading && !exhausted
    const order = state.orders.find(item => item.lotId === lot.id &&
      [item.buyerId, item.sellerId].includes(state.profileId))

    let actionText = card.statusLabel
    if (open) {
      if (owner) actionText = '我的拍品'
      else if (leading) actionText = '你已领先'
      else if (exhausted) actionText = '已达出价上限'
      else actionText = lot.fixed ? '立即购买' : '立即出价'
    }
    if (card.status === 'upcoming') actionText = '尚未开拍'
    this.setData({
      ready: true,
      lot: Object.assign(card, {
        sellerId: lot.sellerId, canBuy: Boolean(lot.fixed) && open && !owner,
        images: lot.images,
        description: lot.description,
        startsLabel: view.date(lot.startsAt),
        endsLabel: view.date(lot.cancelledAt || lot.endsAt),
        startPrice: auction.money(lot.startPrice),
        increment: auction.money(lot.increment),
        shipping: auction.money(lot.shipping),
        shippingFree: lot.shipping === 0,
        minimum: auction.money(auction.minimumBid(lot)),
        owner, canBid, actionText,
        canCancel: owner && ['live', 'upcoming'].includes(card.status) && !lot.bids.length,
        orderId: order ? order.id : '',
        history: lot.bids.slice().reverse().map((item, index) => ({
          key: index,
          name: item.userId === state.profileId ? '我' : item.name,
          amount: auction.money(item.amount),
          time: view.date(item.at),
          lead: index === 0 && !['unsold', 'cancelled'].includes(card.status)
        }))
      }),
      bidSheet: canBid && this.data.bidSheet
    })
  },

  swipeImage(event) {
    const imageIndex = event.detail.current
    if (imageIndex !== this.data.imageIndex) this.setData({imageIndex})
  },

  previewImage(event) {
    wx.previewImage({current: event.currentTarget.dataset.src, urls: this.data.lot.images})
  },

  toggleWatch() {
    try {
      const watching = store.watch(this.lotId)
      this.refresh()
      wx.showToast({title: watching ? '已关注拍品' : '已取消关注', icon: 'none'})
    } catch (error) {
      view.notify(error)
    }
  },

  toggleRules() { this.setData({showRules: !this.data.showRules}) },
  toggleHistory() { this.setData({showAll: !this.data.showAll}) },

  startBid() {
    this.refresh()
    if (!this.data.lot || !this.data.lot.canBid) return
    this.setData({bidSheet: true, bidAmount: this.data.lot.minimum})
  },

  closeBid() { if (!this.data.busy) this.setData({bidSheet: false}) },
  stopTap() {},
  changeBid(event) { this.setData({bidAmount: event.detail.value}) },

  stepBid(event) {
    const sign = Number(event.currentTarget.dataset.step)
    const {lot, bidAmount} = this.data
    const minimum = Math.round(Number(lot.minimum) * 100)
    const increment = Math.round(Number(lot.increment) * 100)
    const amount = bidAmount && Number.isFinite(Number(bidAmount))
      ? Math.round(Number(bidAmount) * 100) : minimum
    const next = Math.max(minimum, Math.min(auction.MAX_AMOUNT, amount + sign * increment))
    this.setData({bidAmount: auction.money(next)})
  },

  confirmBid() {
    if (this.data.busy) return
    this.setData({busy: true})
    try {
      store.bid(this.lotId, this.data.bidAmount)
      this.setData({bidSheet: false})
      wx.showToast({title: '出价成功', icon: 'success'})
    } catch (error) {
      view.notify(error)
    } finally {
      this.setData({busy: false})
      this.refresh()
    }
  },

  cancelLot() {
    wx.showModal({
      title: '撤下这个拍品？',
      content: '撤拍后，其他人将无法继续查看或出价。',
      confirmText: '撤拍',
      success: result => {
        if (!result.confirm) return
        try {
          store.cancel(this.lotId)
          this.refresh()
        } catch (error) {
          view.notify(error)
        }
      }
    })
  },

  openOrder() { view.openOrder(this.data.lot.orderId) },
  openMarket() { wx.switchTab({url: '/pages/market/index'}) }
})
