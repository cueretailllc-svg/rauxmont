import { initSessionTimeout } from './session-timeout.js'
import { initCursor } from '../lib/cursor.js'

const demoRequests = [
  {
    id: 'demo-1',
    email: 'arjun@pateloffice.com',
    firstName: 'Arjun',
    lastName: 'Patel',
    status: 'pending_review',
    emailVerifiedAt: 'Today · 3:14 PM',
    createdAt: '6 min ago',
    accreditation: { selectedOption: 'A family office, with total assets exceeding $5 million.', certifiedAt: 'Today · 3:16 PM' },
  },
  {
    id: 'demo-2',
    email: 'melissa@northbayfo.com',
    firstName: 'Melissa',
    lastName: 'Chen',
    status: 'pending_review',
    emailVerifiedAt: 'Today · 2:56 PM',
    createdAt: '24 min ago',
    accreditation: { selectedOption: 'A business entity each of whose equity owners are accredited investors.', certifiedAt: 'Today · 2:59 PM' },
  },
  {
    id: 'demo-3',
    email: 'daniel@rosenventures.com',
    firstName: 'Daniel',
    lastName: 'Rosen',
    status: 'pending_review',
    emailVerifiedAt: 'Today · 2:02 PM',
    createdAt: '1 hr ago',
    accreditation: { selectedOption: 'An investment adviser registered with the SEC or any U.S. State.', certifiedAt: 'Today · 2:05 PM' },
  },
]

let requests = []
let selected = null
let previewMode = false
let activeTab = 'pending_review'

const TAB_STATUS = {
  'Pending': 'pending_review',
  'Approved': 'approved_for_portal',
  'Denied': 'denied',
}

function $(selector) {
  return document.querySelector(selector)
}

function fullName(request) {
  return [request.firstName, request.lastName].filter(Boolean).join(' ') || request.email
}

async function apiGet(url) {
  const response = await fetch(url, { credentials: 'include' })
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

function setBanner(text, tone = 'neutral') {
  const banner = $('#admin-banner')
  banner.textContent = text
  banner.dataset.tone = tone
  banner.hidden = !text
}

function renderMetrics() {
  $('#metric-pending').textContent = requests.filter(request => request.status === 'pending_review').length
  $('#metric-approved').textContent = requests.filter(request => request.status === 'approved_for_portal').length
  $('#metric-denied').textContent = requests.filter(request => request.status === 'denied').length
}

function renderTabs() {
  document.querySelectorAll('.tab').forEach(tab => {
    const isActive = TAB_STATUS[tab.textContent.trim()] === activeTab
    tab.classList.toggle('active', isActive)
  })
}

function renderList() {
  const root = $('#request-list')
  const visible = requests.filter(r => r.status === activeTab)

  if (!visible.length) {
    root.innerHTML = '<div class="empty-state">No requests found.</div>'
    return
  }

  root.innerHTML = visible.map(request => `
    <button class="request-row ${selected?.id === request.id ? 'active' : ''}" type="button" data-request-id="${request.id}">
      <div class="who">
        <strong>${fullName(request)}</strong>
        <span>${request.email}</span>
        <div class="row-meta">
          <span class="pill">${request.status.replaceAll('_', ' ')}</span>
          <span class="pill approved">Email verified</span>
        </div>
      </div>
      <span class="time">${request.createdAt || 'Submitted'}</span>
    </button>
  `).join('')

  root.querySelectorAll('[data-request-id]').forEach(button => {
    button.addEventListener('click', () => selectRequest(button.dataset.requestId))
  })
}

function renderDetail() {
  if (!selected) return
  $('#detail-name').textContent = fullName(selected)
  $('#detail-email').textContent = selected.email
  $('#detail-verified').textContent = selected.emailVerifiedAt || 'Verified'
  $('#detail-status').textContent = selected.status.replaceAll('_', ' ')
  $('#detail-accreditation').textContent = selected.accreditation?.selectedOption || 'No self-accreditation found.'
  $('#notes').value = selected.notes || ''
  $('#audit').innerHTML = `
    <div class="audit-row"><span>Email code verified</span><span>${selected.emailVerifiedAt || 'Verified'}</span></div>
    <div class="audit-row"><span>Self-certification submitted</span><span>${selected.accreditation?.certifiedAt || 'Submitted'}</span></div>
    <div class="audit-row"><span>Access request created</span><span>${selected.createdAt || 'Submitted'}</span></div>
  `
}

function selectRequest(id) {
  selected = requests.find(request => request.id === id) || requests[0]
  renderList()
  renderDetail()
}

function switchTab(status) {
  activeTab = status
  renderTabs()
  const visible = requests.filter(r => r.status === activeTab)
  selected = visible[0] || null
  renderList()
  renderDetail()
}

function localDecision(decision, status) {
  selected.status = status
  selected.notes = $('#notes').value
  renderMetrics()
  switchTab(status)
  $('#detail-status').textContent = status.replaceAll('_', ' ')
}

function wireTabs() {
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const status = TAB_STATUS[tab.textContent.trim()]
      if (status) switchTab(status)
    })
  })
}

async function submitDecision(decision) {
  if (!selected) return
  const statusMap = {
    approved: 'approved_for_portal',
    denied: 'denied',
    request_more_info: 'pending_review',
    suspended: 'suspended',
  }
  setBanner(`${decision.replaceAll('_', ' ')}…`)
  try {
    if (!previewMode) {
      await apiPost('/api/admin/decision', {
        userId: selected.id,
        decision,
        notes: $('#notes').value,
      })
    }
    localDecision(decision, statusMap[decision])
    setBanner(`Decision logged: ${decision.replaceAll('_', ' ')}`, 'success')
  } catch (error) {
    setBanner('Could not save decision. You may not be logged in as an admin, or backend env vars may be missing.', 'error')
  }
}

async function loadAdmin() {
  try {
    const me = await apiGet('/api/me')
    if (me.user.role !== 'admin' && me.user.role !== 'super_admin') {
      window.location.href = '/investor-login'
      return
    }
    $('#admin-email').textContent = me.user.email
    $('#admin-role').textContent = me.user.role.replace('_', ' ')
    initSessionTimeout(me.sessionExpiresAt)
  } catch (error) {
    window.location.href = '/investor-login'
  }
}

async function loadRequests() {
  try {
    const payload = await apiGet('/api/admin/requests')
    requests = payload.requests || []
  } catch (error) {
    setBanner('Could not load investor requests.', 'error')
  }
  const visible = requests.filter(r => r.status === activeTab)
  selected = visible[0] || null
  renderMetrics()
  renderTabs()
  renderList()
  renderDetail()
}

$('#approve').addEventListener('click', () => submitDecision('approved'))
$('#deny').addEventListener('click', () => submitDecision('denied'))
$('#more-info').addEventListener('click', () => submitDecision('request_more_info'))

// ---- Investor directory (exportable mailing list) ----
let directoryList = []
let directorySearch = ''

function directoryName(inv) {
  return [inv.first_name, inv.last_name].filter(Boolean).join(' ') || inv.email
}

function statusText(status) {
  return String(status || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

function shortDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toISOString().slice(0, 10)
}

function lastLoginText(inv) {
  const iso = inv.last_login_at
  if (!iso) return 'Never'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} · ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function visibleInvestors() {
  const q = directorySearch.trim().toLowerCase()
  if (!q) return directoryList
  return directoryList.filter(inv =>
    directoryName(inv).toLowerCase().includes(q) || String(inv.email || '').toLowerCase().includes(q))
}

async function loadDirectory() {
  const status = $('#directory-filter').value
  try {
    const url = status ? `/api/admin/investors?status=${encodeURIComponent(status)}` : '/api/admin/investors'
    const payload = await apiGet(url)
    directoryList = payload.investors || []
  } catch {
    setBanner('Could not load the investor directory.', 'error')
    directoryList = []
  }
  renderDirectory()
}

function renderDirectory() {
  const body = $('#directory-body')
  const count = $('#directory-count')
  const visible = visibleInvestors()
  if (!visible.length) {
    body.innerHTML = `<tr><td colspan="5" class="directory-empty">${directorySearch.trim() ? 'No investors match your search.' : 'No investors in this view yet.'}</td></tr>`
    count.textContent = ''
    return
  }
  body.innerHTML = visible.map(inv => `
    <tr>
      <td>${directoryName(inv)}</td>
      <td>${inv.email}</td>
      <td>${statusText(inv.status)}</td>
      <td>${shortDate(inv.created_at)}</td>
      <td>${lastLoginText(inv)}</td>
    </tr>`).join('')
  count.textContent = directorySearch.trim() && visible.length !== directoryList.length
    ? `${visible.length} of ${directoryList.length} investors`
    : `${visible.length} investor${visible.length === 1 ? '' : 's'}`
}

function csvCell(value) {
  const s = String(value ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function exportDirectoryCSV() {
  const visible = visibleInvestors()
  if (!visible.length) {
    setBanner('Nothing to export in this view.', 'error')
    return
  }
  const header = ['Name', 'Email', 'Status', 'Joined', 'Last login']
  const rows = visible.map(inv => [directoryName(inv), inv.email, statusText(inv.status), shortDate(inv.created_at), lastLoginText(inv)])
  const csv = [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n')
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `rauxmont-investors-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

$('#directory-filter').addEventListener('change', loadDirectory)
$('#directory-search').addEventListener('input', (e) => { directorySearch = e.target.value; renderDirectory() })
$('#export-csv-btn').addEventListener('click', exportDirectoryCSV)

async function initAdminConsole() {
  initCursor()
  wireTabs()
  await loadAdmin()
  await loadRequests()
  await loadDirectory()
}

initAdminConsole()