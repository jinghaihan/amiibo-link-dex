export function artwork() {
  Component({
    properties: {
      src: String,
      mode: { type: String, value: 'aspectFit' },
      lazy: { type: Boolean, value: true },
    },
    data: { loaded: '', failed: '' },
    observers: {
      src(value: string) {
        const previous = this.data.loaded || this.data.failed
        if (previous && previous !== value)
          this.setData({ loaded: '', failed: '' })
      },
    },
    methods: {
      reveal(event: WechatMiniprogram.BaseEvent) {
        const { src } = event.currentTarget.dataset
        if (src === this.data.src)
          this.setData({ loaded: src })
      },
      fail(event: WechatMiniprogram.BaseEvent) {
        const { src } = event.currentTarget.dataset
        if (src === this.data.src)
          this.setData({ failed: src })
      },
    },
  })
}
