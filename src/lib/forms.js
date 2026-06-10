// All forms post to Web3Forms when VITE_WEB3FORMS_KEY is set. Without a key,
// submit composes a mailto: instead — the site never ships a broken form.
const KEY = import.meta.env.VITE_WEB3FORMS_KEY
const FALLBACK_TO = 'rohan@rauxmontcapital.com'

export function initForms() {
  for (const form of document.querySelectorAll('[data-form]')) {
    const note = form.querySelector('[data-form-note]')
    const subject = form.dataset.formSubject || 'Rauxmont site inquiry'

    if (!KEY) {
      const hint = document.createElement('p')
      hint.className = 'form-note'
      hint.textContent = `Direct line: ${FALLBACK_TO}`
      form.appendChild(hint)
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      const data = Object.fromEntries(new FormData(form).entries())
      delete data.botcheck

      if (!KEY) {
        const body = Object.entries(data).map(([k, v]) => `${k}: ${v}`).join('\n')
        location.href =
          `mailto:${FALLBACK_TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
        return
      }

      const btn = form.querySelector('[type="submit"]')
      const label = btn.textContent
      btn.disabled = true
      btn.textContent = 'Sending…'
      try {
        const res = await fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            access_key: KEY,
            subject,
            from_name: 'rauxmontcapital.com',
            botcheck: form.querySelector('[name="botcheck"]')?.checked || false,
            ...data,
          }),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        form.querySelectorAll('label, button').forEach((el) => { el.style.display = 'none' })
        note.textContent = 'Received. We respond to qualified inquiries within two business days.'
      } catch {
        note.innerHTML =
          `Something went wrong. Reach us directly: <a href="mailto:${FALLBACK_TO}">${FALLBACK_TO}</a>`
        btn.disabled = false
        btn.textContent = label
      }
    })
  }
}
