const store = require('../../lib/store')
const auction = require('../../lib/auction')
const view = require('../../lib/presentation')

const hints = {
  buyer: {
    unpaid: '填写演示地址后即可模拟付款。',
    toShip: '付款已记录，等待卖家模拟发货。',
    shipped: '查看物流信息后可模拟确认收货。',
    complete: '已确认收货，演示订单完成。'
  },
  seller: {
    unpaid: '等待买家模拟付款。',
    toShip: '请填写演示物流信息。',
    shipped: '等待买家确认收货。',
    complete: '买家已确认收货，演示订单完成。'
  }
}

Page({
  data: {theme:'folio', order: null, ready: false, hint: '', busy: false,
    form: {stars:5, reason:'', comment:'', recipient: '', phone: '', address: '', carrier: '', tracking: ''}},

  onLoad(options) { this.orderId = options.id },

  onShow() {
    view.syncTheme(this)

    this.refresh()
    const {state} = store.getView()
    const address = state.members[state.profileId].address
    if (address && this.data.order && this.data.order.role === 'buyer' && this.data.order.status === 'unpaid' && !this.data.form.recipient) {
      this.setData({form:Object.assign({}, this.data.form, address)})
    }
  },

  stars(event) { this.setData({'form.stars':Number(event.detail.value)}) },

  refresh() {
    const {state} = store.getView()
    try {
      const raw = auction.getOrder(state, this.orderId)
      const lot = state.lots.find(item => item.id === raw.lotId)
      const order = view.orderView(raw, lot, state)
      this.setData({ready: true, order, demoShop: !auction.profiles[order.sellerId], hint: hints[order.role][order.status] || (order.status === 'refund' ? '等待卖家处理全额退款申请' : '模拟款项已退回')})
    } catch (error) {
      this.setData({ready: true, order: null})
    }
  },

  inputField(event) {
    const field = event.currentTarget.dataset.field
    this.setData({['form.' + field]: event.detail.value})
  },

  fillSample() {
    const {order, form} = this.data
    if (order.role === 'buyer' && order.status === 'unpaid') {
      this.setData({
        'form.recipient': form.recipient || '演示买家',
        'form.phone': form.phone || '13800000000',
        'form.address': form.address || '示例市示例区拾物路 1 号'
      })
    } else if (order.role === 'seller' && order.status === 'toShip') {
      this.setData({'form.carrier': form.carrier || '演示快递', 'form.tracking': form.tracking || 'DEMO2026001'})
    }
  },

  simulateMerchant() {
    try {
      store.simulateMerchant(this.orderId)
      this.refresh()
    } catch (error) { view.notify(error) }
  },

  perform(event) {
    const action = event.currentTarget.dataset.action
    if (action === 'approve') {
      wx.showModal({title:'同意全额退款？',content:'本笔模拟订单将结束。',success:result => {
        if (result.confirm) this.applyAction(action)
      }})
    } else if (action === 'receive') {
      wx.showModal({title: '确认收货？', content: '确认后这笔演示订单将完成。', confirmText: '确认',
        success: result => { if (result.confirm) this.applyAction(action) }
      })
    } else {
      this.applyAction(action)
    }
  },

  applyAction(action) {
    if (this.data.busy) return
    this.setData({busy: true})
    try {
      store.updateOrder(this.orderId, action, this.data.form)
      this.refresh()
      wx.showToast({title: {pay: '模拟付款成功', ship: '已记录发货', receive: '订单已完成'}[action] || '操作成功', icon: 'success'})
    } catch (error) {
      view.notify(error)
    } finally {
      this.setData({busy: false})
    }
  },

  openLot() { view.openLot(this.data.order.lotId) },
  openAccount() {
    getApp().globalData.accountTab = 'orders'
    wx.switchTab({url: '/pages/account/index'})
  }
})
