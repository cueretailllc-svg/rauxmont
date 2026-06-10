import './styles/main.css'
import { initReveals } from './lib/reveal.js'
import { initParallax } from './lib/parallax.js'
import { initCountups } from './lib/countup.js'
import { initScrollspy } from './lib/scrollspy.js'
import { initMenu } from './lib/menu.js'
import { initCursor } from './lib/cursor.js'
import { initAccordion } from './lib/accordion.js'
import { initForms } from './lib/forms.js'

export function initShared() {
  if (document.body.hasAttribute('data-dark-page')) {
    document.documentElement.dataset.theme = 'dark'
  }
  // font-variant comparison: /?font=pure|serifcaps|space (see main.css variants)
  const font = new URLSearchParams(location.search).get('font')
  if (font) document.documentElement.dataset.font = font
  initReveals()
  initParallax()
  initCountups()
  initScrollspy()
  initMenu()
  initAccordion()
  initForms()
  initCursor()
}
