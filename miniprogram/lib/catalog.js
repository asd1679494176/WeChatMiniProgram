const min = 60000

function makeLots(now) {
  const entries = [
    {
      id: 'celadon', title: '春水青釉手作钵', category: '文玩', condition: '全新',
      sellerId: 'zhou', seller: '周禾', image: 'celadon',
      start: 6000, increment: 2000, shipping: 1200, begins: -70, ends: 46,
      offers: [6000, 10000, 14000, 18000, 22000, 26000],
      description: '灰青色开片釉随光线呈现不同层次，圈足露胎，保留手作修坯痕迹。口径约 15 厘米，高约 7 厘米。内壁有一处自然釉点，介意请先查看图片。'
    },
    {
      id: 'camera', title: '复古 35mm 旁轴胶片机', category: '数码', condition: '正常使用',
      sellerId: 'archive', seller: '底片档案', image: 'camera',
      start: 28000, increment: 2000, shipping: 1500, begins: -55, ends: 18,
      offers: [28000, 34000, 38000, 42000],
      description: '银黑复古机身，快门可释放，过片与回卷机构可用。机身底部有轻微磨痕，未随附电池和胶卷。'
    },
    {
      id: 'watch', title: '银壳小三针机械腕表', category: '腕表', condition: '轻微使用',
      sellerId: 'clock', seller: '时间拾遗', image: 'watch',
      start: 36000, increment: 4000, shipping: 0, begins: -45, ends: 143,
      offers: [36000, 44000, 52000, 56000, 68000],
      description: '奶白表盘、银色表壳，搭配棕色皮带。表径约 36 毫米，日常走时可用，表壳侧面有轻微使用痕迹。'
    },
    {
      id: 'teapot', title: '赤陶束口手作壶', category: '文玩', condition: '全新',
      sellerId: 'clay', seller: '木与陶', image: 'teapot',
      start: 12000, increment: 1000, shipping: 1500, begins: 90, ends: 270, offers: [],
      description: '细砂质陶土带有未经抛光的手感，圆润提梁便于握持。容积约 360 毫升。'
    },
    {
      id: 'lamp', title: '拉丝银蘑菇桌灯', category: '家居', condition: '轻微使用',
      sellerId: 'studio', seller: '北窗旧物', image: 'lamp',
      start: 9000, increment: 1000, shipping: 2000, begins: -30, ends: 305, offers: [],
      description: '半圆灯罩搭配拉丝金属底座，适合床头或书桌。灯罩边缘有浅划纹，带电源线。'
    },
    {
      id: 'bag', title: '栗色植鞣皮单肩包', category: '配饰', condition: '正常使用',
      sellerId: 'stitch', seller: '旧线皮具', image: 'bag',
      start: 8000, increment: 1000, shipping: 0, begins: -186, ends: -6,
      offers: [8000, 10000, 13000],
      description: '栗色皮身，带可调节肩带，内有一层小口袋。边角有自然使用痕迹，可放小册子和手机。'
    }
  ]

  return entries.map((entry, index) => ({
    id: entry.id,
    title: entry.title,
    category: entry.category,
    condition: entry.condition,
    sellerId: entry.sellerId,
    seller: entry.seller,
    images: ['/assets/items/' + entry.image + '.jpg'],
    startPrice: entry.start,
    increment: entry.increment,
    shipping: entry.shipping,
    startsAt: now + entry.begins * min,
    endsAt: now + entry.ends * min,
    createdAt: now - (120 + index) * min,
    description: entry.description,
    bids: entry.offers.map((amount, position) => ({
      amount,
      userId: position % 2 ? 'guest-b' : 'guest-a',
      name: position % 2 ? '拾友 072' : '拾友 019',
      at: now + (Math.min(0, entry.ends) - 12 + position) * min
    }))
  }))
}

module.exports = {makeLots}
