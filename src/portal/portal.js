import { initSessionTimeout } from './session-timeout.js'
import { initCursor } from '../lib/cursor.js'

const TERMS_VERSION = '2026-06-14'

let deals = []
let investments = []
let closedDeals = []
let currentRoster = []
let selectedDeal = null
let userRole = 'investor'
let isCreating = false

function $(selector) { return document.querySelector(selector) }

async function apiGet(url) {
  const response = await fetch(url, { credentials: 'include', cache: 'no-store' })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'request_failed')
  return payload
}

async function apiPost(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'request_failed')
  return payload
}

async function apiPut(url, body) {
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'request_failed')
  return payload
}

async function apiDelete(url, body) {
  const response = await fetch(url, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'request_failed')
  return payload
}

function dollars(value) {
  if (!value) return 'By allocation'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value)
}

function pps(value) {
  if (!value) return '—'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

function investAmount(value) {
  if (value == null) return '—'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

function fmtPct(value) {
  if (value == null || value === '') return '—'
  const n = parseFloat(value)
  if (Number.isNaN(n)) return '—'
  return `${parseFloat(n.toFixed(2))}%`
}

function investStatusLabel(status) {
  if (!status) return 'Held'
  return status.charAt(0).toUpperCase() + status.slice(1)
}

function typeLabel(type) {
  if (type === 'primary') return 'Primary'
  if (type === 'secondary') return 'Secondary'
  if (type === 'both') return 'Primary & Secondary'
  return type || 'Opportunity'
}

function statusLabel(deal) {
  if (deal.status === 'draft') return 'Draft'
  if (deal.status === 'closed') return 'Closed'
  if (deal.permissionStatus === 'materials_approved') return 'Materials available'
  if (deal.permissionStatus === 'materials_requested') return 'Materials requested'
  if (deal.permissionStatus === 'interest_indicated') return 'Interest indicated'
  if (deal.status === 'closing_soon') return 'Closing soon'
  return 'Live'
}

function ctaLabel(deal) {
  if (deal.permissionStatus === 'materials_approved') return 'View materials'
  if (deal.permissionStatus === 'materials_requested') return 'Request pending'
  if (deal.permissionStatus === 'interest_indicated') return 'Interest indicated'
  return deal.status === 'closing_soon' ? 'Indicate interest' : 'Request materials'
}

function setBanner(text, tone = 'neutral') {
  const banner = $('#portal-banner')
  banner.textContent = text
  banner.dataset.tone = tone
  banner.hidden = !text
}

function renderInvestments() {
  const section = $('#your-investments')
  const grid = $('#investments-grid')
  if (!investments.length) {
    section.hidden = true
    return
  }
  section.hidden = false
  grid.innerHTML = investments.map(inv => `
    <article class="investment-card" data-cursor data-investment-deal-id="${inv.deal?.id || ''}">
      <div class="investment-card-head">
        <h3>${inv.deal?.title || '—'}</h3>
        <span class="pill ${inv.status === 'completed' ? 'approved' : ''}">${investStatusLabel(inv.status)}</span>
      </div>
      <div class="investment-amount">${investAmount(inv.amount)}<span>invested</span></div>
      <div class="investment-meta">
        <div><span>Date</span><strong>${inv.date || '—'}</strong></div>
        <div><span>Carry</span><strong>${fmtPct(inv.carryPct)}</strong></div>
        <div><span>Management fee</span><strong>${fmtPct(inv.managementFeePct)}</strong></div>
      </div>
      <span class="investment-more">View details →</span>
    </article>
  `).join('')

  grid.querySelectorAll('[data-investment-deal-id]').forEach(el => {
    const id = el.dataset.investmentDealId
    if (id) el.addEventListener('click', () => openDeal(id))
  })
}

function renderClosedDeals() {
  const section = $('#closed-deals-section')
  const grid = $('#closed-deal-grid')
  const isAdmin = userRole === 'admin' || userRole === 'super_admin'
  if (!isAdmin || !closedDeals.length) {
    section.hidden = true
    return
  }
  section.hidden = false
  grid.innerHTML = closedDeals.map(({ deal, investors }) => {
    const total = investors.reduce((sum, i) => sum + (i.amount || 0), 0)
    return `
    <article class="deal-card" data-closed-deal-id="${deal.id}">
      <div class="deal-card-header">
        <div class="deal-card-meta">
          <span class="deal-type-tag">${typeLabel(deal.type)} · ${deal.stage || 'Private'}</span>
          <span class="pill">Closed</span>
        </div>
      </div>
      <h3 class="deal-card-title">${deal.title}</h3>
      <div class="deal-card-terms">
        <div><span>Investors</span><strong>${investors.length}</strong></div>
        <div><span>Raised</span><strong>${investAmount(total)}</strong></div>
        <div><span>Status</span><strong>Funded</strong></div>
      </div>
      <button class="secondary deal-card-cta" type="button" data-closed-deal-id="${deal.id}">Review &amp; edit →</button>
    </article>`
  }).join('')

  grid.querySelectorAll('[data-closed-deal-id]').forEach(el => {
    el.addEventListener('click', () => openDeal(el.dataset.closedDealId))
  })
}

function renderDeals() {
  const root = $('#deal-grid')
  const isAdmin = userRole === 'admin' || userRole === 'super_admin'
  const addCard = isAdmin ? `
    <button class="add-deal-card" type="button" id="add-deal-card">
      <span class="add-deal-plus">+</span>
      <span class="add-deal-label">Add a deal</span>
    </button>` : ''

  if (!deals.length) {
    root.innerHTML = addCard || '<p class="empty-state">No opportunities available at this time.</p>'
    wireAddDealCard()
    return
  }
  root.innerHTML = addCard + deals.map(deal => `
    <article class="deal-card" data-deal-id="${deal.id}">
      <div class="deal-card-header">
        ${deal.logoDomain
          ? `<img class="deal-logo" src="https://logo.clearbit.com/${deal.logoDomain}" alt="${deal.title}" onerror="this.style.display='none'">`
          : ''
        }
        <div class="deal-card-meta">
          <span class="deal-type-tag">${typeLabel(deal.type)} · ${deal.stage || 'Private'}</span>
          <span class="pill ${deal.status === 'closing_soon' ? 'pill-urgent' : ''}">${statusLabel(deal)}</span>
        </div>
      </div>
      <h3 class="deal-card-title">${deal.title}</h3>
      <div class="deal-card-terms">
        <div><span>Sector</span><strong>${deal.sector || '—'}</strong></div>
        <div><span>Minimum</span><strong>${dollars(deal.minimumCheck)}</strong></div>
        <div><span>Target close</span><strong>${deal.targetCloseDate || 'TBD'}</strong></div>
      </div>
      <button class="secondary deal-card-cta" type="button" data-deal-id="${deal.id}">${ctaLabel(deal)} →</button>
    </article>
  `).join('')

  root.querySelectorAll('[data-deal-id]').forEach(el => {
    el.addEventListener('click', () => openDeal(el.dataset.dealId))
  })
  wireAddDealCard()
}

function wireAddDealCard() {
  const add = $('#add-deal-card')
  if (add) add.addEventListener('click', openCreateDeal)
}

function renderDrawerView() {
  const deal = selectedDeal
  if (!deal) return

  // logo
  const logo = $('#drawer-logo')
  if (deal.logoDomain) {
    logo.src = `https://logo.clearbit.com/${deal.logoDomain}`
    logo.style.display = ''
  } else {
    logo.style.display = 'none'
  }

  $('#drawer-status').textContent = statusLabel(deal)
  $('#drawer-title').textContent = deal.title
  $('#drawer-summary').textContent = deal.summary
  $('#drawer-sector').textContent = deal.sector || '—'
  $('#drawer-type').textContent = typeLabel(deal.type)
  $('#drawer-minimum').textContent = dollars(deal.minimumCheck)
  $('#drawer-close-date').textContent = deal.targetCloseDate || 'TBD'

  // Closed deals (e.g. a held SPV opened from "Your investments") aren't
  // actionable — hide the request/indicate CTA and its materials note.
  const closed = deal.status === 'closed'
  $('#drawer-cta').style.display = closed ? 'none' : ''
  $('#drawer-role-note').style.display = closed ? 'none' : ''
  if (!closed) $('#drawer-cta').textContent = ctaLabel(deal)

  // edit button visibility
  const isAdmin = userRole === 'admin' || userRole === 'super_admin'
  $('#drawer-edit-btn').style.display = isAdmin ? '' : 'none'

  // admin "view as investor" — populate the roster dropdown (sorted by size)
  renderPerspectiveBar(isAdmin)

  // terms section
  const termsSection = $('#drawer-terms-section')
  const t = deal.terms
  if (t) {
    termsSection.style.display = ''

    // pricing grid
    const pricingRows = []
    if (t.ppsFullBlock) pricingRows.push(`<div class="info"><span>Full block${t.blockSizeM ? ` ($${t.blockSizeM}M)` : ''}</span><strong>${pps(t.ppsFullBlock)} PPS</strong></div>`)
    if (t.ppsSmaller) pricingRows.push(`<div class="info"><span>Smaller allocations</span><strong>${pps(t.ppsSmaller)} PPS</strong></div>`)
    if (t.lastRoundPPS) pricingRows.push(`<div class="info"><span>Last round PPS</span><strong>${pps(t.lastRoundPPS)}</strong></div>`)
    if (t.lastRoundValuation) pricingRows.push(`<div class="info"><span>Last round valuation</span><strong>${t.lastRoundValuation}</strong></div>`)
    if (t.premiumToLastRound) pricingRows.push(`<div class="info"><span>Premium to last round</span><strong>${t.premiumToLastRound}</strong></div>`)
    $('#drawer-pricing-grid').innerHTML = pricingRows.join('')

    // share class
    const shareClassLabel = $('#drawer-share-class-label')
    const shareClassEl = $('#drawer-share-class')
    if (t.shareClass) {
      shareClassLabel.style.display = ''
      shareClassEl.style.display = ''
      shareClassEl.textContent = t.shareClass
    } else {
      shareClassLabel.style.display = 'none'
      shareClassEl.style.display = 'none'
    }

    // structure
    const structureEl = $('#drawer-structure')
    if (t.structure?.length) {
      structureEl.innerHTML = t.structure.map(item => `<li>${item}</li>`).join('')
    } else {
      structureEl.innerHTML = ''
    }
  } else {
    termsSection.style.display = 'none'
  }
}

function renderPerspectiveBar(isAdmin) {
  const bar = $('#perspective-bar')
  const position = $('#perspective-position')
  const select = $('#perspective-select')
  if (!isAdmin || !currentRoster.length) {
    bar.style.display = 'none'
    position.style.display = 'none'
    return
  }
  bar.style.display = ''
  position.style.display = 'none'
  select.innerHTML = '<option value="">— Deal overview —</option>'
    + currentRoster.map((inv, i) => `<option value="${i}">${inv.name} — ${investAmount(inv.amount)}</option>`).join('')
  select.value = ''
}

function renderPerspectivePosition() {
  const position = $('#perspective-position')
  const idx = $('#perspective-select').value
  if (idx === '') {
    position.style.display = 'none'
    return
  }
  const inv = currentRoster[Number(idx)]
  if (!inv) { position.style.display = 'none'; return }
  position.style.display = ''
  position.innerHTML = `
    <p class="perspective-tag">Viewing as ${inv.name}${inv.email ? ` · ${inv.email}` : ''}</p>
    <div class="investment-amount">${investAmount(inv.amount)}<span>invested</span></div>
    <div class="investment-meta">
      <div><span>Date</span><strong>${inv.date || '—'}</strong></div>
      <div><span>Carry</span><strong>${fmtPct(inv.carryPct)}</strong></div>
      <div><span>Management fee</span><strong>${fmtPct(inv.managementFeePct)}</strong></div>
    </div>`
}

function findDeal(id) {
  return deals.find(d => d.id === id)
    || closedDeals.map(cd => cd.deal).find(d => d && d.id === id)
    || investments.map(inv => inv.deal).find(d => d && d.id === id)
    || null
}

function openDeal(id) {
  selectedDeal = findDeal(id)
  if (!selectedDeal) return
  currentRoster = closedDeals.find(cd => cd.deal.id === id)?.investors || []
  showDrawerView()
  renderDrawerView()
  $('#drawer').classList.add('open')
  $('#drawer-backdrop').classList.add('open')
}

function closeDrawer() {
  $('#drawer').classList.remove('open')
  $('#drawer-backdrop').classList.remove('open')
  showDrawerView()
}

function showDrawerView() {
  $('#drawer-view').style.display = ''
  $('#drawer-edit').style.display = 'none'
}

function showDrawerEdit() {
  isCreating = false
  $('#edit-heading').textContent = 'Edit deal'
  $('#edit-save-btn').textContent = 'Save changes'
  const danger = $('#edit-danger-zone')
  if (danger) danger.style.display = ''
  $('#drawer-view').style.display = 'none'
  $('#drawer-edit').style.display = ''
  populateEditForm()
}

function openCreateDeal() {
  isCreating = true
  selectedDeal = null
  clearEditForm()
  $('#edit-heading').textContent = 'Add deal'
  $('#edit-save-btn').textContent = 'Create deal'
  const danger = $('#edit-danger-zone')
  if (danger) danger.style.display = 'none'
  $('#drawer-view').style.display = 'none'
  $('#drawer-edit').style.display = ''
  $('#drawer').classList.add('open')
  $('#drawer-backdrop').classList.add('open')
}

function clearEditForm() {
  $('#edit-title').value = ''
  $('#edit-summary').value = ''
  $('#edit-logo-domain').value = ''
  $('#edit-sector').value = ''
  $('#edit-type').value = 'secondary'
  $('#edit-minimum').value = ''
  $('#edit-close-date').value = ''
  $('#edit-status').value = 'draft'
  $('#edit-share-class').value = ''
  $('#edit-pps-block').value = ''
  $('#edit-block-size').value = ''
  $('#edit-pps-small').value = ''
  $('#edit-pps-last').value = ''
  $('#edit-valuation').value = ''
  $('#edit-premium').value = ''
  $('#edit-structure').value = ''
}

function populateEditForm() {
  const deal = selectedDeal
  if (!deal) return
  $('#edit-title').value = deal.title || ''
  $('#edit-summary').value = deal.summary || ''
  $('#edit-logo-domain').value = deal.logoDomain || ''
  $('#edit-sector').value = deal.sector || ''
  $('#edit-type').value = deal.type || 'secondary'
  $('#edit-minimum').value = deal.minimumCheck || ''
  $('#edit-close-date').value = deal.targetCloseDate || ''
  $('#edit-status').value = deal.status || 'live'

  const t = deal.terms || {}
  $('#edit-share-class').value = t.shareClass || ''
  $('#edit-pps-block').value = t.ppsFullBlock || ''
  $('#edit-block-size').value = t.blockSizeM || ''
  $('#edit-pps-small').value = t.ppsSmaller || ''
  $('#edit-pps-last').value = t.lastRoundPPS || ''
  $('#edit-valuation').value = t.lastRoundValuation || ''
  $('#edit-premium').value = t.premiumToLastRound || ''
  $('#edit-structure').value = (t.structure || []).join('\n')
}

async function saveEditForm() {
  const btn = $('#edit-save-btn')
  const creating = isCreating

  const title = $('#edit-title').value.trim()
  const summary = $('#edit-summary').value.trim()
  if (!title || !summary) {
    setBanner('Title and teaser summary are required.', 'error')
    return
  }

  btn.textContent = creating ? 'Creating…' : 'Saving…'
  btn.disabled = true

  const structureRaw = $('#edit-structure').value.trim()
  const structure = structureRaw ? structureRaw.split('\n').map(s => s.trim()).filter(Boolean) : []

  const terms = {
    shareClass: $('#edit-share-class').value.trim() || undefined,
    ppsFullBlock: parseFloat($('#edit-pps-block').value) || undefined,
    blockSizeM: parseFloat($('#edit-block-size').value) || undefined,
    ppsSmaller: parseFloat($('#edit-pps-small').value) || undefined,
    lastRoundPPS: parseFloat($('#edit-pps-last').value) || undefined,
    lastRoundValuation: $('#edit-valuation').value.trim() || undefined,
    premiumToLastRound: $('#edit-premium').value.trim() || undefined,
    structure: structure.length ? structure : undefined,
  }

  const fields = {
    title,
    summary,
    logoDomain: $('#edit-logo-domain').value.trim() || undefined,
    sector: $('#edit-sector').value.trim() || undefined,
    type: $('#edit-type').value,
    minimumCheck: parseInt($('#edit-minimum').value) || undefined,
    targetCloseDate: $('#edit-close-date').value || undefined,
    status: $('#edit-status').value,
    terms,
  }

  try {
    if (creating) {
      await apiPost('/api/admin/deal', fields)
      await loadDeals()
      isCreating = false
      closeDrawer()
      setBanner('Deal created.', 'success')
    } else {
      await apiPut('/api/admin/deal', { dealId: selectedDeal.id, ...fields })
      Object.assign(selectedDeal, {
        title,
        summary,
        logoDomain: fields.logoDomain || null,
        sector: fields.sector || null,
        type: fields.type,
        minimumCheck: fields.minimumCheck || selectedDeal.minimumCheck,
        targetCloseDate: fields.targetCloseDate || selectedDeal.targetCloseDate,
        status: fields.status,
        terms,
      })
      renderDeals()
      renderInvestments()
      renderClosedDeals()
      showDrawerView()
      renderDrawerView()
      setBanner('Deal updated.', 'success')
    }
  } catch (error) {
    setBanner(creating
      ? 'Could not create deal. Check the fields and try again.'
      : 'Could not save changes. Check your connection and try again.', 'error')
  } finally {
    btn.textContent = creating ? 'Create deal' : 'Save changes'
    btn.disabled = false
  }
}

async function deleteDeal() {
  if (!selectedDeal) return
  const ok = window.confirm(`Permanently remove “${selectedDeal.title}”?\n\nThis also deletes every investor interest, materials request, and recorded investment tied to it. This cannot be undone.`)
  if (!ok) return

  const btn = $('#edit-delete-btn')
  const removedId = selectedDeal.id
  btn.textContent = 'Removing…'
  btn.disabled = true
  try {
    await apiDelete('/api/admin/deal', { dealId: removedId })
    deals = deals.filter(d => d.id !== removedId)
    investments = investments.filter(inv => inv.deal?.id !== removedId)
    closedDeals = closedDeals.filter(cd => cd.deal.id !== removedId)
    selectedDeal = null
    renderDeals()
    renderInvestments()
    renderClosedDeals()
    closeDrawer()
    setBanner('Deal removed.', 'success')
  } catch (error) {
    setBanner('Could not remove deal. Try again.', 'error')
  } finally {
    btn.textContent = 'Remove deal'
    btn.disabled = false
  }
}

async function submitDealAction() {
  if (!selectedDeal) return
  const deal = selectedDeal
  if (deal.permissionStatus === 'materials_approved') {
    setBanner('Materials would open here once documents are attached.', 'success')
    return
  }
  const action = deal.status === 'closing_soon' ? 'indicate_interest' : 'request_materials'
  try {
    await apiPost('/api/portal/deal-action', { dealId: deal.id, action })
    selectedDeal.permissionStatus = action === 'indicate_interest' ? 'interest_indicated' : 'materials_requested'
    renderDeals()
    renderDrawerView()
    setBanner(action === 'indicate_interest' ? 'Interest recorded.' : 'Materials request submitted.', 'success')
  } catch (error) {
    setBanner('Could not record action. Try again.', 'error')
  }
}

function showTermsGate() {
  const gate = $('#terms-gate')
  gate.style.display = 'flex'
  document.body.style.overflow = 'hidden'

  const checkbox = $('#terms-gate-checkbox')
  const acceptBtn = $('#terms-gate-accept')
  const message = $('#terms-gate-message')

  acceptBtn.addEventListener('click', async () => {
    if (!checkbox.checked) {
      message.textContent = 'Please check the box above to continue.'
      message.style.display = 'block'
      return
    }
    message.style.display = 'none'
    acceptBtn.disabled = true
    acceptBtn.textContent = 'Saving…'
    try {
      await apiPost('/api/portal/accept-terms', { version: TERMS_VERSION })
      gate.style.display = 'none'
      document.body.style.overflow = ''
    } catch (err) {
      message.textContent = 'Could not save — ' + (err.message || 'please try again.')
      message.style.display = 'block'
      acceptBtn.disabled = false
      acceptBtn.textContent = 'Continue to portal →'
    }
  })
}

async function loadUser() {
  try {
    const me = await apiGet('/api/me')
    if (me.user.status !== 'approved_for_portal' && me.user.role !== 'admin' && me.user.role !== 'super_admin') {
      window.location.href = '/investor-login'
      return
    }
    userRole = me.user.role
    $('#portal-email').textContent = me.user.email
    if (userRole === 'admin' || userRole === 'super_admin') {
      $('#admin-tabs').hidden = false
    }
    initSessionTimeout(me.sessionExpiresAt)
    if (me.user.termsVersion !== TERMS_VERSION) {
      showTermsGate()
    }
  } catch {
    window.location.href = '/investor-login'
  }
}

async function loadDeals() {
  try {
    const payload = await apiGet('/api/portal/deals')
    deals = payload.deals || []
    investments = payload.investments || []
    closedDeals = payload.closedDeals || []
  } catch {
    setBanner('Could not load opportunities. Try refreshing.', 'error')
  }
  renderInvestments()
  renderClosedDeals()
  renderDeals()
}

$('#drawer-backdrop').addEventListener('click', closeDrawer)
$('#drawer-close-button').addEventListener('click', closeDrawer)
$('#drawer-cta').addEventListener('click', submitDealAction)
$('#drawer-edit-btn').addEventListener('click', showDrawerEdit)
$('#perspective-select').addEventListener('change', renderPerspectivePosition)
$('#edit-cancel-btn').addEventListener('click', () => {
  if (isCreating) { isCreating = false; closeDrawer() } else { showDrawerView() }
})
$('#edit-save-btn').addEventListener('click', saveEditForm)
$('#edit-delete-btn').addEventListener('click', deleteDeal)

async function initPortal() {
  initCursor()
  await loadUser()
  await loadDeals()
}

initPortal()
