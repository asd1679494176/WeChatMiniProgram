const auction = require('./auction')
const STORAGE_KEY = 'shiwu-auction-v1'

function upgrade(state, now) {
  if (state.edition === 2) return state
  state.edition = 2
  state.members = {}
  for (const id of Object.keys(auction.profiles)) {
    state.members[id] = {following: [], history: [], address: null, shop: '', bio: ''}
  }
  const start = now + state.clockOffset
  const additions = [
    ['jade', '浅青玉石圆条手镯', '配饰', 'zhou', '周禾', 368, true, '内径约 56 毫米，浅青色，内侧可见天然纹理。'],
    ['vase', '青花折枝纹小瓶', '文玩', 'zhou', '周禾', 120, false, '高约 18 厘米，釉面光润，底足有窑烧痕迹。'],
    ['clock', '胡桃木桌面时钟', '家居', 'studio', '北窗旧物', 150, false, '实木外壳，石英机芯，背面有轻微划痕。'],
    ['radio', '奶油色复古收音机', '数码', 'archive', '底片档案', 85, false, '调频收音，旋钮可用，机身边缘轻微磨损。'],
    ['ring', '简约扭绳银戒', '配饰', 'lin', '林青', 98, true, '开口戒圈，轻微氧化，附收纳袋。'],
    ['glass', '琥珀色手吹高脚杯', '家居', 'lin', '林青', 50, false, '手工吹制，杯壁有细微气泡，容量约 180 毫升。']
  ]
  additions.forEach(([id, title, category, sellerId, seller, price, fixed, description], index) => {
    state.lots.push({
      id, title, category, sellerId, seller, fixed, description, condition: '轻微使用',
      images: ['/assets/items/' + id + '.jpg'], startPrice: price * 100, increment: 500,
      shipping: 0, bids: [], createdAt: start - index * 60000, startsAt: start - index * 60000,
      endsAt: start + (fixed ? 30 : 2 + index) * 86400000
    })
  })
  return state
}

function load(realNow) {
  return upgrade(wx.getStorageSync(STORAGE_KEY) || auction.seed(realNow), realNow)
}

function save(state) {
  wx.setStorageSync(STORAGE_KEY, state)
}

function getView() {
  const realNow = Date.now()
  const stored = wx.getStorageSync(STORAGE_KEY)
  const migrate = !stored || stored.edition !== 2
  const state = upgrade(stored || auction.seed(realNow), realNow)
  const now = realNow + state.clockOffset
  const settled = auction.settle(state, now)
  if (migrate || settled) save(state)
  return {state, now}
}

function commit(change) {
  const realNow = Date.now()
  const state = load(realNow)
  const now = realNow + state.clockOffset
  auction.settle(state, now)
  const result = change(state, now)
  auction.settle(state, realNow + state.clockOffset)
  save(state)
  return result
}

function memberChange(change) {
  return commit(state => change(state.members[state.profileId], state))
}

module.exports = {
  offer(id, price) {
    commit((state, now) => {
      const lot = auction.getLot(state, id)
      if (!lot.fixed || auction.stateAt(lot, now) !== 'live' || lot.sellerId === state.profileId) throw new Error('无法议价')
      const amount = auction.cents(price, '报价', 1)
      if (amount >= lot.startPrice) throw new Error('报价须低于一口价')
      if (!state.offers) state.offers = []
      if (state.offers.some(item => item.lotId === id && item.buyerId === state.profileId && item.status === 'pending')) {
        throw new Error('已有待处理报价，请先撤回')
      }
      state.offers.unshift({id:'offer-' + state.offers.length, lotId:id, buyerId:state.profileId,
        sellerId:lot.sellerId, amount, at:now, status:'pending'})
    })
  },
  respond(id, action) {
    commit((state, now) => {
      const offer = (state.offers || []).find(item => item.id === id)
      if (!offer || offer.status !== 'pending') throw new Error('该报价已处理')
      const lot = auction.getLot(state, offer.lotId)
      if (auction.stateAt(lot, now) !== 'live') throw new Error('商品已结束')
      const actor = action === 'withdrawn' ? offer.buyerId : offer.sellerId
      if (actor !== state.profileId || !['withdrawn','accepted','rejected'].includes(action)) throw new Error('无法处理报价')
      if (action === 'accepted') {
        lot.bids.push({userId:offer.buyerId, name:auction.profiles[offer.buyerId].name, amount:offer.amount, at:now})
        lot.endsAt = now
      }
      offer.status = action
    })
  },
  simulateMerchant(id) {
    commit((state, now) => {
      const order = auction.getOrder(state, id)
      if (auction.profiles[order.sellerId] || order.buyerId !== state.profileId) throw new Error('请切换到卖家身份')
      const action = order.status === 'refund' ? 'approve' : 'ship'
      const merchant = Object.assign({}, state, {profileId:order.sellerId})
      auction.updateOrder(merchant, id, action, {carrier:'演示物流', tracking:'DEMO-' + order.lotId}, now)
    })
  },
  buy(id) {
    return commit((state, now) => {
      const lot = auction.getLot(state, id)
      if (!lot.fixed || lot.sellerId === state.profileId || auction.stateAt(lot, now) !== 'live') {
        throw new Error('当前无法购买')
      }
      lot.bids.push({userId: state.profileId, name: auction.profiles[state.profileId].name, amount: lot.startPrice, at: now})
      lot.endsAt = now
      return 'order-' + id
    })
  },
  visit(id) {
    memberChange((member, state) => {
      auction.getLot(state, id)
      member.history = [id].concat(member.history.filter(key => key !== id)).slice(0, 60)
    })
  },
  clearHistory() { memberChange(member => { member.history = [] }) },
  follow(id) {
    memberChange((member, state) => {
      if (id === state.profileId) throw new Error('不能关注自己的店铺')
      if (member.following.includes(id)) member.following = member.following.filter(key => key !== id)
      else member.following.push(id)
    })
  },
  saveShop(name, bio) {
    memberChange(member => {
      if (!name.trim()) throw new Error('请填写店名')
      member.shop = name.trim().slice(0, 18)
      member.bio = bio.trim().slice(0, 100)
    })
  },
  saveAddress(address) {
    memberChange(member => {
      if (address && (address.recipient.trim().length < 2 || !/^1\d{10}$/.test(address.phone) || address.address.trim().length < 5)) {
        throw new Error('请完善姓名、手机号和详细地址')
      }
      member.address = address
    })
  },
  getView,
  bid: (id, amount) => commit((state, now) => auction.bid(state, id, amount, now)),
  publish: values => commit((state, now) => auction.publish(state, values, now)),
  cancel: id => commit((state, now) => auction.cancel(state, id, now)),
  watch: id => commit(state => auction.watch(state, id)),
  switchProfile: id => commit(state => auction.switchProfile(state, id)),
  updateOrder: (id, action, values) => commit((state, now) => auction.updateOrder(state, id, action, values, now)),
  advance(minutes) {
    commit(state => {
      state.clockOffset += minutes * auction.MINUTE
    })
  },
  reset() {
    const {lots} = getView().state
    const ownedAssets = lots.reduce((all, lot) => all.concat(lot.images), [])
    save(auction.seed(Date.now()))
    return ownedAssets.filter(path => path.startsWith(wx.env.USER_DATA_PATH + '/auction-upload-'))
  }
}
