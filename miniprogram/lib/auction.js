const catalog = require('./catalog')

const MINUTE = 60 * 1000
const EXTENSION = 2 * MINUTE
const MAX_AMOUNT = 100000000
const categories = ['文玩', '数码', '腕表', '家居', '配饰', '其他']
const conditions = ['全新', '轻微使用', '正常使用', '有明显瑕疵']
const profiles = {
  lin: {id: 'lin', name: '林青', initial: '林'},
  zhou: {id: 'zhou', name: '周禾', initial: '周'}
}

const orderStatuses = {
  unpaid: '待付款',
  toShip: '待发货',
  shipped: '待收货',
  complete: '已完成', refund: '售后中', refunded: '已退款'
}

function requireThat(condition, message) {
  if (!condition) throw new Error(message)
}

function cents(value, label, min = 0) {
  const raw = String(value === undefined ? '' : value).trim()
  requireThat(/^\d{1,7}(\.\d{1,2})?$/.test(raw), label + '请输入有效金额，最多两位小数')
  const [yuan, decimal = ''] = raw.split('.')
  const amount = Number(yuan) * 100 + Number((decimal + '00').slice(0, 2))
  requireThat(amount >= min && amount <= MAX_AMOUNT, label + '须在 ' + money(min) + ' 至 1000000 元之间')
  return amount
}

function money(amount) {
  return (amount / 100).toFixed(amount % 100 ? 2 : 0)
}

function stateAt(lot, now) {
  if (lot.cancelledAt) return 'cancelled'
  if (lot.startsAt > now) return 'upcoming'
  if (lot.endsAt > now) return 'live'
  return lot.bids.length ? 'sold' : 'unsold'
}

function latestBid(lot) {
  return lot.bids[lot.bids.length - 1]
}

function minimumBid(lot) {
  const last = latestBid(lot)
  return last ? last.amount + lot.increment : lot.startPrice
}

function getLot(state, lotId) {
  const lot = state.lots.find(item => item.id === lotId)
  requireThat(lot, '拍品不存在')
  return lot
}

function seed(realNow) {
  return {
    profileId: 'lin',
    nextLotId: 100,
    clockOffset: 0,
    lots: catalog.makeLots(realNow),
    orders: [],
    watching: {lin: [], zhou: []}
  }
}

function settle(state, now) {
  const orderedLots = new Set(state.orders.map(order => order.lotId))
  let changed = false
  state.lots.forEach(lot => {
    if (stateAt(lot, now) !== 'sold' || orderedLots.has(lot.id)) return
    const winner = latestBid(lot)
    state.orders.push({
      id: 'order-' + lot.id,
      lotId: lot.id,
      buyerId: winner.userId,
      sellerId: lot.sellerId,
      amount: winner.amount,
      shipping: lot.shipping,
      createdAt: lot.endsAt,
      status: 'unpaid'
    })
    changed = true
  })
  return changed
}

function bid(state, lotId, rawAmount, now) {
  const lot = getLot(state, lotId)
  requireThat(stateAt(lot, now) === 'live', '该拍品当前无法出价')
  requireThat(lot.sellerId !== state.profileId, '不能竞拍自己发布的拍品')
  const last = latestBid(lot)
  requireThat(!last || last.userId !== state.profileId, '你已领先，无需重复出价')
  requireThat(!lot.fixed, '一口价商品请直接购买')
  const amount = cents(rawAmount, '出价')
  requireThat(amount >= minimumBid(lot), '最低可出价 ¥' + money(minimumBid(lot)))
  lot.bids.push({userId: state.profileId, name: profiles[state.profileId].name, amount, at: now})
  if (lot.endsAt - now < EXTENSION) lot.endsAt = now + EXTENSION
  return lot
}

function fields(values) {
  const title = (values.title || '').trim()
  const description = (values.description || '').trim()
  requireThat(title.length >= 2 && title.length <= 36, '拍品标题请输入 2 至 36 个字')
  requireThat(description.length >= 5 && description.length <= 600, '拍品描述请输入 5 至 600 个字')
  requireThat(categories.includes(values.category), '请选择拍品分类')
  requireThat(conditions.includes(values.condition), '请选择成色')
  requireThat(Array.isArray(values.images) && values.images.length > 0 && values.images.length <= 6, '请添加 1 至 6 张拍品照片')
  const duration = Number(values.duration)
  requireThat([5, 60, 360, 1440, 2880].includes(duration), '请选择有效的竞拍时长')
  const startsIn = Number(values.startsIn)
  requireThat([0, 30, 120].includes(startsIn), '请选择有效的开拍时间')
  return {
    title, description, duration, startsIn,
    category: values.category,
    condition: values.condition,
    images: values.images.slice(),
    startPrice: cents(values.startPrice, values.fixed ? '售价' : '起拍价', values.fixed ? 1 : 0),
    increment: values.fixed ? 1 : cents(values.increment, '加价幅度', 1),
    shipping: cents(values.shipping === '' ? '0' : values.shipping, '运费')
  }
}

function publish(state, values, now) {
  const draft = fields(values)
  const startsAt = now + draft.startsIn * MINUTE
  const lot = {
    id: 'p' + state.nextLotId,
    fixed: Boolean(values.fixed),
    sellerId: state.profileId,
    seller: profiles[state.profileId].name,
    title: draft.title,
    description: draft.description,
    category: draft.category,
    condition: draft.condition,
    images: draft.images,
    startPrice: draft.startPrice,
    increment: draft.increment,
    shipping: draft.shipping,
    startsAt,
    endsAt: startsAt + draft.duration * MINUTE,
    createdAt: now,
    bids: []
  }
  state.nextLotId += 1
  state.lots.unshift(lot)
  return lot
}

function watch(state, lotId) {
  getLot(state, lotId)
  const list = state.watching[state.profileId]
  const position = list.indexOf(lotId)
  if (position === -1) list.push(lotId)
  else list.splice(position, 1)
  return position === -1
}

function cancel(state, lotId, now) {
  const lot = getLot(state, lotId)
  requireThat(lot.sellerId === state.profileId, '只有发布者可以撤拍')
  requireThat(['live', 'upcoming'].includes(stateAt(lot, now)) && !lot.bids.length, '只有未出价且未结束的拍品可以撤拍')
  lot.cancelledAt = now
}

function switchProfile(state, profileId) {
  requireThat(Object.prototype.hasOwnProperty.call(profiles, profileId), '该演示身份不存在')
  state.profileId = profileId
}

function getOrder(state, orderId) {
  const order = state.orders.find(item => item.id === orderId)
  requireThat(order && [order.buyerId, order.sellerId].includes(state.profileId), '订单不存在')
  return order
}

function updateOrder(state, orderId, action, values, now) {
  const order = getOrder(state, orderId)
  if (action === 'refund') {
    requireThat(order.buyerId === state.profileId && ['toShip', 'shipped'].includes(order.status), '当前无法申请退款')
    requireThat(values.reason && values.reason.trim().length >= 2, '请填写退款原因')
    order.previousStatus = order.status
    order.reason = values.reason.trim().slice(0, 150)
    order.status = 'refund'
    order.decision = ''
  } else if (['approve', 'reject', 'withdraw'].includes(action)) {
    const actor = action === 'withdraw' ? order.buyerId : order.sellerId
    requireThat(order.status === 'refund' && state.profileId === actor, '无法处理该申请')
    order.status = action === 'approve' ? 'refunded' : order.previousStatus
    order.decision = {approve: '已全额退款', reject: '商家已拒绝', withdraw: '买家已撤销'}[action]
  } else if (action === 'review') {
    requireThat(order.status === 'complete' && !order.review && order.buyerId === state.profileId, '无法评价')
    requireThat([1, 2, 3, 4, 5].includes(values.stars) && values.comment.trim(), '请选择星级并填写评价')
    order.review = {stars: values.stars, comment: values.comment.trim().slice(0, 150), at: now}
  } else if (action === 'pay') {
    requireThat(order.buyerId === state.profileId && order.status === 'unpaid', '当前订单无法付款')
    const recipient = (values.recipient || '').trim()
    const phone = (values.phone || '').trim()
    const address = (values.address || '').trim()
    requireThat(recipient.length >= 2 && recipient.length <= 20, '请输入 2 至 20 字的收件人姓名')
    requireThat(/^1\d{10}$/.test(phone), '请输入 11 位演示手机号')
    requireThat(address.length >= 5 && address.length <= 100, '请输入 5 至 100 字的演示地址')
    order.address = {recipient, phone, address}
    order.paidAt = now
    order.status = 'toShip'
  } else if (action === 'ship') {
    requireThat(order.sellerId === state.profileId && order.status === 'toShip', '当前订单无法发货')
    const carrier = (values.carrier || '').trim()
    const tracking = (values.tracking || '').trim()
    requireThat(carrier.length >= 2 && carrier.length <= 20, '请输入快递公司')
    requireThat(/^[a-zA-Z0-9-]{6,30}$/.test(tracking), '请输入 6 至 30 位演示运单号')
    order.logistics = {carrier, tracking}
    order.shippedAt = now
    order.status = 'shipped'
  } else if (action === 'receive') {
    requireThat(order.buyerId === state.profileId && order.status === 'shipped', '当前订单无法确认收货')
    order.receivedAt = now
    order.status = 'complete'
  } else {
    throw new Error('找不到此订单操作')
  }
  return order
}

module.exports = {
  MINUTE, MAX_AMOUNT, categories, conditions, profiles, orderStatuses,
  seed, money, cents, getLot, fields, stateAt, latestBid, minimumBid, settle, bid, publish, watch, cancel,
  switchProfile, getOrder, updateOrder
}

try {
} catch (error) {}
 