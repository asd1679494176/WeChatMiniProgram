const dock = require('../../lib/presentation').dock
const store = require('../../lib/store')
const auction = require('../../lib/auction')
const view = require('../../lib/presentation')

const durations = [
  {value: 5, label: '5 分钟'},
  {value: 60, label: '1 小时'},
  {value: 360, label: '6 小时'},
  {value: 1440, label: '24 小时'},
  {value: 2880, label: '48 小时'}
]
const startOptions = [
  {value: 0, label: '发布后立即开拍'},
  {value: 30, label: '30 分钟后开拍'},
  {value: 120, label: '2 小时后开拍'}
]

function draftFields() {
  return {
    fixed: false, title: '', description: '', images: [], category: '', condition: '',
    startPrice: '', increment: '', shipping: '', duration: 60, startsIn: 0
  }
}

function copyImage(path, destination) {
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().copyFile({srcPath: path, destPath: destination,
      success: () => resolve(destination),
      fail: () => reject(new Error('保存照片失败，请重新选择照片'))
    })
  })
}

Page({
  switchDock: dock.switchDock,
  data: {theme:'folio', dockTabs: dock.tabs,
    draft: draftFields(), seller: '', categories: auction.categories, conditions: auction.conditions,
    durations, startOptions, durationIndex: 1, startIndex: 0, busy: false
  },

  onShow() {
    view.syncTheme(this)

    dock.show()
    const {state} = store.getView()
    if (!this.drafts) this.drafts = {}
    if (this.profileId && this.profileId !== state.profileId) {
      const {draft, durationIndex, startIndex} = this.data
      this.drafts[this.profileId] = {draft, durationIndex, startIndex}
      this.setData(this.drafts[state.profileId] || {draft: draftFields(), durationIndex: 1, startIndex: 0})
    }
    this.profileId = state.profileId
    this.setData({seller: auction.profiles[state.profileId].name})
  },

  chooseMode(event) {
    this.setData({'draft.fixed': event.currentTarget.dataset.mode === 'fixed'})
  },

  inputField(event) {
    const key = event.currentTarget.dataset.key
    this.setData({['draft.' + key]: event.detail.value})
  },

  chooseCategory(event) { this.setData({'draft.category': auction.categories[Number(event.detail.value)]}) },
  chooseCondition(event) { this.setData({'draft.condition': auction.conditions[Number(event.detail.value)]}) },

  chooseDuration(event) {
    const index = Number(event.detail.value)
    this.setData({durationIndex: index, 'draft.duration': durations[index].value})
  },

  chooseStart(event) {
    const index = Number(event.detail.value)
    this.setData({startIndex: index, 'draft.startsIn': startOptions[index].value})
  },

  addPhotos() {
    const count = 6 - this.data.draft.images.length
    if (count < 1 || this.data.busy) return
    wx.chooseMedia({
      count, mediaType: ['image'], sizeType: ['compressed'], sourceType: ['album', 'camera'],
      success: result => {
        const paths = result.tempFiles.map(file => file.tempFilePath)
        const images = Array.from(new Set(this.data.draft.images.concat(paths))).slice(0, 6)
        this.setData({'draft.images': images})
      },
      fail: error => {
        if (!String(error.errMsg).includes('cancel')) view.notify(new Error('暂时无法选取照片'))
      }
    })
  },

  previewPhoto(event) {
    wx.previewImage({current: event.currentTarget.dataset.path, urls: this.data.draft.images})
  },

  removePhoto(event) {
    if (this.data.busy) return
    const images = this.data.draft.images.filter((path, index) => index !== Number(event.currentTarget.dataset.index))
    this.setData({'draft.images': images})
  },

  useSample() {
    const draft = this.data.draft
    const sample = {
      title: '栗色皮包（示例）', description: '栗色皮质单肩包，四角有轻微使用痕迹。这是一件用于验收发拍流程的示例拍品。',
      images: ['/assets/items/bag.jpg'], category: '配饰', condition: '轻微使用',
      startPrice: '50', increment: '5', shipping: '8'
    }
    const changes = {}
    Object.keys(sample).forEach(key => {
      if (!draft[key].length) changes['draft.' + key] = sample[key]
    })
    this.setData(changes)
  },

  async publishLot() {
    if (this.data.busy) return
    const snapshot = Object.assign({}, this.data.draft)
    const copied = []
    let lot
    try {
      auction.fields(snapshot)
      this.setData({busy: true})
      const images = []
      for (const [index, path] of snapshot.images.entries()) {
        if (path.startsWith('/assets/items/')) {
          images.push(path)
          continue
        }
        const match = /\.(png|jpe?g|webp|gif|heic)$/i.exec(path)
        const filename = 'auction-upload-' + Date.now() + '-' + index + '.' + (match ? match[1].toLowerCase() : 'jpg')
        const saved = await copyImage(path, wx.env.USER_DATA_PATH + '/' + filename)
        copied.push(saved)
        images.push(saved)
      }
      lot = store.publish(Object.assign(snapshot, {images}))
    } catch (error) {
      copied.forEach(filePath => wx.getFileSystemManager().unlink({filePath, fail: () => {}}))
      view.notify(error)
    } finally {
      this.setData({busy: false})
    }
    if (!lot) return

    this.setData({draft: draftFields(), durationIndex: 1, startIndex: 0})
    wx.showToast({title: '拍品已发布', icon: 'success'})
    view.openLot(lot.id)
  }
})
