const auction = require('./auction')

const statusLabels = {
  live: '竞拍中',
  upcoming: '即将开始',
  sold: '已成交',
  unsold: '已流拍',
  cancelled: '已撤拍'
}

function pad(number) {
  return String(number).padStart(2, '0')
}

function countdown(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(seconds / 3600)
  if (hours >= 24) return Math.floor(hours / 24) + '天 ' + (hours % 24) + '时'
  return [hours, Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(':')
}

function date(value) {
  const time = new Date(value)
  return (time.getMonth() + 1) + '月' + time.getDate() + '日 ' + pad(time.getHours()) + ':' + pad(time.getMinutes())
}

function lotView(lot, state, now) {
  const status = auction.stateAt(lot, now)
  const last = auction.latestBid(lot)
  const target = status === 'upcoming' ? lot.startsAt : lot.endsAt
  return {
    id: lot.id,
    title: lot.title,
    image: lot.images[0],
    category: lot.category,
    condition: lot.condition,
    seller: (state.members[lot.sellerId] || {}).shop || lot.seller,
    fixed: Boolean(lot.fixed),
    status,
    statusLabel: lot.fixed && status === 'live' ? '一口价' : lot.fixed && status === 'unsold' ? '已下架' : statusLabels[status],
    clock: ['upcoming', 'live'].includes(status) ? countdown(target - now) : '',
    price: auction.money(last ? last.amount : lot.startPrice),
    priceLabel: status === 'sold' ? '成交价' : lot.fixed ? '一口价' : last ? '当前价' : '起拍价',
    bidCount: lot.bids.length,
    watching: state.watching[state.profileId].includes(lot.id)
  }
}

function orderView(order, lot, state) {
  return Object.assign({}, order, {
    title: lot.title,
    image: lot.images[0],
    amountLabel: auction.money(order.amount),
    shippingLabel: auction.money(order.shipping),
    totalLabel: auction.money(order.amount + order.shipping),
    role: order.buyerId === state.profileId ? 'buyer' : 'seller',
    statusLabel: auction.orderStatuses[order.status],
    dateLabel: date(order.createdAt)
  })
}

function notify(error) {
  wx.showToast({title: error.message || '操作失败，请重试', icon: 'none'})
}

function openLot(id) {
  wx.navigateTo({url: '/pages/lot/index?id=' + encodeURIComponent(id)})
}

function openOrder(id) {
  wx.navigateTo({url: '/pages/order/index?id=' + encodeURIComponent(id)})
}

module.exports = {countdown, date, lotView, orderView, notify, openLot, openOrder}

const tabs = [
  {
    "pagePath": "pages/home/index",
    "ink": "home",
    "text": "首页",
    "iconPath": "assets/icons/sky-home0.png",
    "selectedIconPath": "assets/icons/sky-home1.png"
  },
  {
    "pagePath": "pages/market/index",
    "ink": "browse",
    "text": "逛拍",
    "iconPath": "assets/icons/sky-search0.png",
    "selectedIconPath": "assets/icons/sky-search1.png"
  },
  {
    "pagePath": "pages/publish/index",
    "ink": "add",
    "text": "发拍",
    "iconPath": "assets/icons/sky-add0.png",
    "selectedIconPath": "assets/icons/sky-add1.png"
  },
  {
    "pagePath": "pages/shops/index",
    "ink": "store",
    "text": "优店",
    "iconPath": "assets/icons/sky-store0.png",
    "selectedIconPath": "assets/icons/sky-store1.png"
  },
  {
    "pagePath": "pages/account/index",
    "ink": "person",
    "text": "我的",
    "iconPath": "assets/icons/sky-person0.png",
    "selectedIconPath": "assets/icons/sky-person1.png"
  }
]
function show() {
  if (wx.hideTabBar) wx.hideTabBar({animation: false})
}
function switchDock(event) {
  const tab = tabs[event.currentTarget.dataset.index]
  if (tab) wx.switchTab({url: '/' + tab.pagePath})
}
module.exports.dock = {tabs, show, switchDock}

// One local preference, shared across cached tabs and pushed pages.
const themeKey = 'shiwu-theme'
const themes = [
  {id:'folio', name:'山海', bar:'#F8F8F6', base:'#F8F8F6'},
  {id:'wood', name:'沉香', bar:'#110F0D', base:'#110F0D'},
  {id:'sky', name:'星空', bar:'#090D21', base:'#090D21'}
]

function syncTheme(page) {
  let saved
  try { saved = wx.getStorageSync(themeKey) } catch (_) {}
  const style = themes.find(t => t.id === saved) || themes[0]
  if (page.data.theme !== style.id) page.setData({theme:style.id})
  if (wx.setNavigationBarColor) wx.setNavigationBarColor({frontColor:style.id === 'folio' ? '#000000' : '#ffffff', backgroundColor:style.bar})
  if (wx.setBackgroundColor) wx.setBackgroundColor({backgroundColor:style.base})
}

function toggleTheme() {
  wx.showActionSheet({
    itemList: themes.map(t => t.name + (this.data.theme === t.id ? '  ·  使用中' : '')),
    success: ({tapIndex}) => {
      const choice = themes[tapIndex]
      if (!choice || choice.id === this.data.theme) return
      try { wx.setStorageSync(themeKey, choice.id) }
      catch (_) {
        wx.showToast({title:'主题保存失败，请重试', icon:'none'})
        return
      }
      syncTheme(this)
    }
  })
}
module.exports.syncTheme = syncTheme
module.exports.toggleTheme = toggleTheme
