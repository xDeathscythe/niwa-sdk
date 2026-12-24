// The browser code of the site: a form and a media player, as custom elements.
// Both editions load this one file, and heavy players arrive only when they come into view.
export {}

class SiteForm extends HTMLElement {
  #ready = performance.now()
  #sending = false

  connectedCallback() {
    this.addEventListener('submit', this)
  }
  disconnectedCallback() {
    this.removeEventListener('submit', this)
  }
  async handleEvent(event: Event) {
    const form = event.target as HTMLFormElement
    event.preventDefault()
    if (this.#sending) return
    this.#sending = true
    const status = form.querySelector<HTMLElement>('[data-status]')
    const button = form.querySelector<HTMLButtonElement>('button[type=submit]')
    const say = (text = '') => {
      if (status) status.textContent = text
    }
    say(form.dataset.sending)
    button?.setAttribute('aria-disabled', 'true')
    const body = new FormData(form)
    body.set('took', String(Math.round(performance.now() - this.#ready)))
    try {
      const answer = await fetch(form.action, { method: 'POST', body, headers: { accept: 'application/json' } })
      const { sent, message } = await answer.json()
      say(message)
      if (sent) form.reset()
    } catch {
      say(form.dataset.failed)
    } finally {
      this.#sending = false
      button?.removeAttribute('aria-disabled')
      // A Turnstile answer is valid once.
      ;(window as { turnstile?: { reset(): void } }).turnstile?.reset()
    }
  }
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

class SiteMedia extends HTMLElement {
  #observer?: IntersectionObserver
  #stop?: () => void

  connectedCallback() {
    this.#observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        this.#observer?.disconnect()
        // The still image stays when a player cannot load.
        this.#start().catch((error) => console.warn('Media:', error))
      },
      { rootMargin: '200px' },
    )
    this.#observer.observe(this)
  }
  disconnectedCallback() {
    this.#observer?.disconnect()
    this.#stop?.()
    this.#stop = undefined
  }

  async #start() {
    const kind = this.getAttribute('kind')
    const src = this.getAttribute('src') ?? ''
    const label = this.getAttribute('label') ?? ''
    const loop = this.getAttribute('loop') === 'true'
    // kit:mux
    if (kind === 'mux') {
      await import('@mux/mux-player')
      const player = document.createElement('mux-player')
      player.setAttribute('playback-id', src)
      player.setAttribute('stream-type', 'on-demand')
      if (label) player.setAttribute('metadata-video-title', label)
      const poster = this.querySelector('img')?.currentSrc
      if (poster) player.setAttribute('poster', poster)
      if (loop)
        for (const name of ['muted', 'loop', 'playsinline', ...(calm() ? [] : ['autoplay'])])
          player.setAttribute(name, '')
      this.#show(player)
      return
    }
    // /kit:mux
    // kit:rive
    if (kind === 'rive') {
      const { Rive } = await import('@rive-app/canvas')
      const canvas = this.#canvas(label)
      const rive = new Rive({
        src,
        canvas,
        autoplay: !calm(),
        onLoad: () => {
          rive.resizeDrawingSurfaceToCanvas()
          this.#show(canvas)
        },
      })
      this.#stop = () => rive.cleanup()
    }
    // /kit:rive
    // kit:lottie
    if (kind === 'lottie') {
      const { default: lottie } = await import('lottie-web/build/player/lottie_light')
      const box = document.createElement('div')
      if (label) {
        box.setAttribute('role', 'img')
        box.setAttribute('aria-label', label)
      } else box.setAttribute('aria-hidden', 'true')
      const animation = lottie.loadAnimation({ container: box, path: src, loop, autoplay: !calm() })
      animation.addEventListener('DOMLoaded', () => this.#show(box))
      this.#stop = () => animation.destroy()
    }
    // /kit:lottie
  }

  // kit:rive
  #canvas(label: string) {
    const canvas = document.createElement('canvas')
    const { width, height } = this.getBoundingClientRect()
    const scale = Math.min(devicePixelRatio, 2)
    canvas.width = width * scale
    canvas.height = height * scale
    if (label) {
      canvas.setAttribute('role', 'img')
      canvas.setAttribute('aria-label', label)
    } else canvas.setAttribute('aria-hidden', 'true')
    return canvas
  }
  // /kit:rive

  /** Puts the player over the still image and hides the image from screen readers and view. */
  #show(player: HTMLElement) {
    if (!this.isConnected) return
    player.classList.add('player')
    this.append(player)
    this.setAttribute('data-playing', '')
  }
}

customElements.get('site-form') ?? customElements.define('site-form', SiteForm)
customElements.get('site-media') ?? customElements.define('site-media', SiteMedia)
