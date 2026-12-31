const store = require('../../lib/store')
const view = require('../../lib/presentation')
const auction = require('../../lib/auction')
const shops = require('../../lib/shops')
const titles = {offers:'议价记录', history:'我的足迹', following:'关注店铺', shop:'店铺管理', address:'默认收货地址', wallet:'交易账单', logistics:'快递中心', bids:'出价明细'}

Page({
  data: {theme:'folio', mode:'', rows:[], form:{}},
  onLoad(options) {
    this.setData({mode:options.mode})
    wx.setNavigationBarTitle({title:titles[options.mode]})
  },
  onShow() {
    view.syncTheme(this)
    this.refresh()
  },
  refresh() {
    const {state, now} = store.getView()
    const id = state.profileId
    const user = state.members[id]
    const {mode} = this.data
    const rows = []
    const orders = state.orders.filter(order => [order.sellerId,order.buyerId].includes(id))
    let income = 0
    let expense = 0
    if (mode === 'offers') {
      const labels = {pending:'待处理', rejected:'已拒绝', accepted:'已成交', withdrawn:'已撤回', expired:'已失效'}
      for (const offer of state.offers || []) {
        if (![offer.sellerId,offer.buyerId].includes(id)) continue
        const lot = auction.getLot(state,offer.lotId)
        const expired = offer.status === 'pending' && auction.stateAt(lot,now) !== 'live'
        const status = expired ? 'expired' : offer.status
        const buyer = offer.buyerId === id
        const info = (buyer ? '我报价' : '收到报价') + ' ¥' + auction.money(offer.amount) + ' · ' + labels[status]
        rows.push({id:lot.id, offerId:offer.id, buyer, status, image:lot.images[0], name:lot.title, info})
      }
    }
    if (mode === 'history') {
      for (const key of user.history) {
        const lot = auction.getLot(state,key)
        const card = view.lotView(lot,state,now)
        rows.push({id:key, name:lot.title, image:card.image, info:card.statusLabel + ' · ¥' + card.price})
      }
    }
    if (mode === 'bids') {
      for (const lot of state.lots) {
        if (lot.fixed) continue
        lot.bids.filter(bid => bid.userId === id).forEach(bid => {
          rows.push({id:lot.id, name:lot.title, image:lot.images[0], at:bid.at, info:view.date(bid.at) + ' · ¥' + auction.money(bid.amount)})
        })
      }
    }
    if (mode === 'following') {
      shops(state, now).filter(shop => shop.followed).forEach(shop => {
        rows.push({id:shop.id, name:shop.name, info:shop.active.length + ' 件在售或预展'})
      })
    }
    if (mode === 'wallet' || mode === 'logistics') {
      for (const order of orders) {
        if (!order.paidAt || (mode === 'logistics' && !order.logistics)) continue
        const lot = auction.getLot(state,order.lotId)
        const amount = order.amount + order.shipping
        const buyer = order.buyerId === id
        if (order.status !== 'refunded') {
          if (buyer) expense += amount
          else if (order.status === 'complete') income += amount
        }
        const flow = buyer ? '支出' : order.status === 'complete' ? '入账' : '待结算'
        const label = order.status === 'refunded' ? '已退款' : flow
        const info = mode === 'wallet' ? label + ' ¥' + auction.money(amount) + ' · ' + view.date(order.paidAt)
          : order.logistics.carrier + ' · ' + order.logistics.tracking + ' · ' + auction.orderStatuses[order.status]
        rows.push({id:order.id, name:lot.title, image:lot.images[0], info, at:order.paidAt})
      }
    }
    if (['wallet','logistics','bids'].includes(mode)) rows.sort((a,b) => b.at - a.at)
    const form = mode === 'shop' ? {shop:user.shop || auction.profiles[id].name + '的店',bio:user.bio}
      : user.address || {recipient:'',phone:'',address:''}
    this.setData({rows, form, id, income:auction.money(income), expense:auction.money(expense)})
  },
  respond(event) {
    const {id, action} = event.currentTarget.dataset
    const handle = () => {
      try {
        store.respond(id,action)
        this.refresh()
      } catch (error) { view.notify(error) }
    }
    if (action !== 'accepted') return handle()
    wx.showModal({title:'按报价成交？', content:'接受后商品将下架并生成订单。', success:result => {
      if (result.confirm) handle()
    }})
  },
  open(event) {
    const id = event.currentTarget.dataset.id
    const mode = this.data.mode
    if (mode === 'following' || mode === 'shop') wx.navigateTo({url:'/pages/shop/index?id=' + id})
    else if (mode === 'logistics' || mode === 'wallet') view.openOrder(id)
    else view.openLot(id)
  },
  input(event) { this.setData({['form.' + event.currentTarget.dataset.field]:event.detail.value}) },
  save() {
    const {mode,form} = this.data
    try {
      if (mode === 'shop') store.saveShop(form.shop,form.bio)
      else store.saveAddress(form)
      wx.showToast({title:'已保存'})
    } catch (error) { view.notify(error) }
  },
  clear() {
    wx.showModal({title:this.data.mode === 'address' ? '删除默认地址？' : '清空浏览足迹？',success:result => {
      if (!result.confirm) return
      if (this.data.mode === 'address') store.saveAddress(null)
      else store.clearHistory()
      this.refresh()
    }})
  }
})