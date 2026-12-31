const view = require('./presentation')
const auction = require('./auction')

const covers = {
  lin: 'glass', zhou: 'vase', archive: 'camera', clock: 'watch',
  studio: 'lamp', clay: 'teapot', stitch: 'bag'
}

function shops(state, now) {
  const ids = Array.from(new Set(Object.keys(state.members).concat(state.lots.map(lot => lot.sellerId))))
  return ids.map(id => {
    const member = state.members[id] || {}
    const lots = state.lots.filter(lot => lot.sellerId === id && !lot.cancelledAt)
      .map(lot => view.lotView(lot, state, now))
    const reviews = state.orders.filter(order => order.sellerId === id && order.review)
      .map(order => Object.assign({title: auction.getLot(state, order.lotId).title}, order.review))
      .sort((a,b) => b.at - a.at)
    const active = lots.filter(lot => ['live','upcoming'].includes(lot.status))
    const name = member.shop || (auction.profiles[id] ? auction.profiles[id].name + '的店' : lots[0].seller)
    return {
      id, name, cover: '/assets/items/' + (covers[id] || 'celadon') + '.jpg', bio: member.bio || '', initial: name[0], lots, active,
      reviews, score: reviews.length ? (reviews.reduce((sum,r) => sum + r.stars, 0) / reviews.length).toFixed(1) : '',
      followed: state.members[state.profileId].following.includes(id), own: id === state.profileId,
      fans: Object.values(state.members).filter(item => item.following.includes(id)).length
    }
  }).sort((a,b) => b.active.length - a.active.length)
}

module.exports = shops
