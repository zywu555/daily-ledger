'use strict';

const icons = {
  wallet: '<path d="M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6"/><path d="M22 12h-5a2 2 0 0 0 0 4h5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
  chart: '<path d="M4 4v16h16M9 15v-3m5 3V7m5 8v-5"/>',
  pie: '<path d="M11 3a9 9 0 1 0 10 10H11z"/><path d="M14 3.5V10h6.5A9 9 0 0 0 14 3.5Z"/>',
  moon: '<path d="M20.5 14.7A8.8 8.8 0 0 1 9.3 3.5 9 9 0 1 0 20.5 14.7Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  shield: '<path d="m12 22-1.5-.9C6.8 19 4 15.7 4 11V5l8-3 8 3v6c0 4.7-2.8 8-6.5 10.1Z"/><path d="m9 12 2 2 4-4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  downLeft: '<path d="M18 6 6 18m0-8v8h8"/>',
  upRight: '<path d="M6 18 18 6m-8 0h8v8"/>',
  edit: '<path d="m15 5 4 4M4 20l4.8-1 11-11a2.8 2.8 0 0 0-4-4l-11 11z"/>',
  trash: '<path d="M4 7h16m-14 0 1 13h10l1-13M9 7V4h6v3m-5 4v5m4-5v5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  food: '<path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18m10 0V3c-3 2-3 6-3 9h3"/>',
  bus: '<rect x="5" y="4" width="14" height="14" rx="3"/><path d="M7 18v2m10-2v2M5 11h14m-10 3h.01m6 0h.01"/>',
  basket: '<path d="m4 9 2 11h12l2-11zM9 9V7a3 3 0 0 1 6 0v2"/>',
  ticket: '<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 8v2m0 4v2"/>',
  home: '<path d="m3 11 9-8 9 8M5 10v10h14V10m-10 10v-6h6v6"/>',
  heart: '<path d="M20 6a4.5 4.5 0 0 0-8 1 4.5 4.5 0 0 0-8-1c-2 3 0 6 2 8l6 6 6-6c2-2 4-5 2-8Z"/>',
  book: '<path d="M5 4h14v16H6a2 2 0 0 1-1-4V4m0 12h14M9 8h6"/>',
};

const categories = {
  expense: {
    餐飲: ['food', '#8a61e7'], 交通: ['bus', '#54bcb6'], 購物: ['basket', '#f2a74e'],
    娛樂: ['ticket', '#f180a8'], 居住: ['home', '#667ae1'], 醫療: ['heart', '#e3756e'],
    教育: ['book', '#8db264'], 其他: ['wallet', '#9a8aba'],
  },
  income: { 薪資: ['wallet'], 獎金: ['ticket'], 投資: ['chart'], 其他: ['downLeft'] },
};
const people = new Map([['self', '我'], ['wife', '太太']]);
const projects = new Map([['honeymoon', '蜜月']]);

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const icon = (name) => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${icons[name]}</svg>`;
const money = new Intl.NumberFormat('zh-TW', { style: 'currency', currency: 'TWD', maximumFractionDigits: 0 });
const formatMoney = (value) => money.formatToParts(value).map(({ type, value: part }) => type === 'currency' ? 'NT$' : part).join('');
const compact = new Intl.NumberFormat('zh-TW', { notation: 'compact', maximumFractionDigits: 1 });
const dateValues = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' });
const themeKey = 'daily-ledger.theme.v1';
const editor = $('#editor');
const confirmation = $('#confirmation');
const form = $('#entry-form');
const fields = form.elements;
const bookSelect = $('#book-select');
const projectEditor = $('#project-editor');
const newProjectForm = $('#new-project-form');
const reportCategory = $('#report-category');
const recordTable = $('#table');
const recordToolbar = $('.record-controls');
const recordHeaders = [...recordTable.tHead.rows[0].cells];
const recordCards = $('#record-cards');
const expandedRecordIds = new Set();
const DETAIL_PREVIEW_LIMIT = 3;
const TITLE_LIMIT = 1000;
let focusReturn;
let editingRecord;
let draftId;
let deletingRecord;
let toastTimer;
let filter = 'all';
let selectedPerson = 'all';
let selectedBook = 'monthly';
let selectedMonth = today().slice(0, 7);
let selectedYear;
let customViewDates;
let recordPeriod = 'week';
let recordWeekAnchor;
let recordMonthAnchor;
let customRecordDates;
const dateModes = new Map([['monthly', 'month']]);
const dayMillis = 86_400_000;
const firstLedgerDay = '0001-01-01';
const lastLedgerDay = '9999-12-31';
let savedRecords = [];
let refreshGeneration = 0;

function today() {
  const parts = Object.fromEntries(dateValues.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

async function request(path, method = 'GET', payload) {
  const options = { method, cache: 'no-store', signal: AbortSignal.timeout(20000) };
  if (payload !== undefined) {
    options.headers = { 'content-type': 'application/json' };
    options.body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  }
  return readApiResponse(await fetch(path, options));
}

async function readApiResponse(response) {
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('請確認網路連線與登入狀態，然後重新整理頁面。');
  }
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error ?? '共用帳本暫時無法使用。'), { status: response.status, duplicateId: data.duplicateId });
  return data;
}

function message(error) {
  return error.status || error.constructor === Error ? error.message : '連線中斷，請稍後重試。';
}

async function refreshRecords() {
  const generation = ++refreshGeneration;
  const status = $('#sync-status');
  try {
    const [records, projectList] = await Promise.all([request('/api/records'), request('/api/projects')]);
    if (generation !== refreshGeneration) return false;
    savedRecords = records;
    updateProjectOptions(projectList);
    $('#new-project').disabled = $('#add').disabled = $('#empty-add').disabled = $('#export').disabled = $('#project-import').disabled = $('#invos').disabled = false;
    if (!$('#backup-file').value) $('#import').disabled = false;
    status.hidden = true;
    render();
    return true;
  } catch (error) {
    if (generation !== refreshGeneration) return false;
    status.textContent = `同步失敗。${message(error)}`;
    status.hidden = false;
    return false;
  }
}

function toast(message) {
  clearTimeout(toastTimer);
  $('#toast-text').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 3500);
}

function applyTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = dark ? '#151321' : '#f7f7fc';
  const button = $('#theme');
  button.setAttribute('aria-pressed', String(dark));
  button.firstElementChild.innerHTML = icon(dark ? 'sun' : 'moon');
}

function shiftedMonth(monthKey, offset) {
  const [year, month] = monthKey.split('-').map(Number);
  const index = year * 12 + month - 1 + offset;
  const nextYear = Math.floor(index / 12);
  if (nextYear < 1 || nextYear > 9999) return monthKey;
  return `${String(nextYear).padStart(4, '0')}-${String(index % 12 + 1).padStart(2, '0')}`;
}

function moveMonth(offset) {
  selectedMonth = shiftedMonth(selectedMonth, offset);
  render();
}

function monthDateRange(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year + 400, month, 0)).getUTCDate();
  return { start: `${monthKey}-01`, end: `${monthKey}-${lastDay}` };
}

function activeDateRange() {
  switch (dateMode()) {
    case 'month': return monthDateRange(selectedMonth);
    case 'year': return { start: `${selectedYear}-01-01`, end: `${selectedYear}-12-31` };
    case 'custom': return customViewDates;
    default: return null;
  }
}

function activeProject() {
  return selectedBook === 'monthly' ? null : selectedBook;
}

function dateMode() {
  return dateModes.get(selectedBook) ?? 'all';
}

function dateIsInRange(date, range) {
  return !range || (date >= range.start && date <= range.end);
}

function shiftLedgerDate(date, days) {
  const time = Date.parse(date) + days * dayMillis;
  const bounded = Math.max(Date.parse(firstLedgerDay), Math.min(Date.parse(lastLedgerDay), time));
  return new Date(bounded).toISOString().slice(0, 10);
}

function weekDateRange(date) {
  const daysSinceMonday = (new Date(date).getUTCDay() + 6) % 7;
  const start = shiftLedgerDate(date, -daysSinceMonday);
  return { start, end: shiftLedgerDate(start, 6) };
}

function recordDateRange() {
  if (recordPeriod === 'custom') return customRecordDates;
  if (recordPeriod === 'month') return monthDateRange(recordMonthAnchor ?? today().slice(0, 7));
  return weekDateRange(recordWeekAnchor ?? today());
}

function scopedRows(range = activeDateRange(), person = selectedPerson) {
  const project = activeProject();
  return savedRecords.filter((record) => (!project || record.project === project)
    && dateIsInRange(record.date, range) && (person === 'all' || record.person === person));
}

function renderDateControls() {
  const mode = dateMode();
  const modeControl = $('#date-mode');
  const all = modeControl.querySelector('[value="all"]');
  all.hidden = all.disabled = !activeProject();
  modeControl.value = mode;
  $('#month-controls').hidden = mode !== 'month';
  $('#year-control').hidden = mode !== 'year';
  $('#view-date-form').hidden = mode !== 'custom';
  $('#current-month').disabled = mode === 'month' && selectedMonth === today().slice(0, 7);
  if (mode === 'month') {
    const [year, month] = selectedMonth.split('-').map(Number);
    $('#month-label').textContent = `${year} 年 ${month} 月`;
    $('#prev').disabled = selectedMonth === '0001-01';
    $('#next').disabled = selectedMonth === '9999-12';
  } else if (mode === 'year') {
    const years = [...new Set([today().slice(0, 4), selectedYear, ...savedRecords.map(({ date }) => date.slice(0, 4))])].sort().reverse();
    const select = $('#view-year');
    if (select.options.length !== years.length || years.some((year, index) => select.options[index].value !== year)) {
      select.replaceChildren(...years.map((year) => new Option(`${Number(year)} 年`, year)));
    }
    select.value = selectedYear;
  }
}

function setDateMode(mode) {
  const oldRange = activeDateRange();
  dateModes.set(selectedBook, mode);
  if (mode === 'year') selectedYear ??= selectedMonth.slice(0, 4);
  if (mode === 'custom') {
    customViewDates ??= oldRange ?? monthDateRange(selectedMonth);
    $('#view-start').value = customViewDates.start;
    $('#view-end').value = customViewDates.end;
    $('#view-end').setCustomValidity('');
    showAppliedDates();
  }
  render();
}

function showAppliedDates() {
  const { start, end } = customViewDates;
  $('#applied-dates').textContent = `顯示 ${start.replaceAll('-', '/')} 至 ${end.replaceAll('-', '/')}`;
}

function readDateFields(startField, endField) {
  const start = startField.value;
  const end = endField.value;
  if (start > end) {
    endField.setCustomValidity('結束日期須為開始日期當天或之後。');
    endField.reportValidity();
    return null;
  }
  return { start, end };
}

function applyCustomDates(event) {
  event.preventDefault();
  const dates = readDateFields($('#view-start'), $('#view-end'));
  if (!dates) return;
  customViewDates = dates;
  showAppliedDates();
  render();
}

function showRecordMonth(date) {
  if (dateMode() === 'month') selectedMonth = date.slice(0, 7);
}

function revealTransaction(date) {
  if (dateIsInRange(date, recordDateRange())) return;
  if (recordPeriod === 'week') recordWeekAnchor = date;
  if (recordPeriod === 'month') recordMonthAnchor = date.slice(0, 7);
}

function setRecordPeriod(mode) {
  if (mode === recordPeriod) return;
  const previousRange = recordDateRange();
  recordPeriod = mode;
  $$('[data-record-period]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.recordPeriod === mode)));
  if (mode === 'custom') {
    customRecordDates ??= previousRange;
    $('#record-start').value = customRecordDates.start;
    $('#record-end').value = customRecordDates.end;
    $('#record-end').setCustomValidity('');
  }
  renderRecordView();
}

function moveRecordPeriod(offset) {
  const { start } = recordDateRange();
  if (recordPeriod === 'week') {
    const weekStart = weekDateRange(shiftLedgerDate(start, offset * 7)).start;
    recordWeekAnchor = weekStart === weekDateRange(today()).start ? undefined : weekStart;
  } else if (recordPeriod === 'month') {
    const month = shiftedMonth(start.slice(0, 7), offset);
    recordMonthAnchor = month === today().slice(0, 7) ? undefined : month;
  }
  renderRecordView();
}

function applyRecordDates(event) {
  event.preventDefault();
  const dates = readDateFields($('#record-start'), $('#record-end'));
  if (!dates) return;
  customRecordDates = dates;
  renderRecordView();
}

function renderRecordView() {
  const range = recordDateRange();
  const { start, end } = range;
  const custom = recordPeriod === 'custom';
  $('#record-period-nav').hidden = custom;
  $('#record-date-form').hidden = !custom;
  if (custom) {
    const rangeText = `顯示 ${start.replaceAll('-', '/')} 至 ${end.replaceAll('-', '/')}`;
    const applied = $('#record-applied-dates');
    if (applied.textContent !== rangeText) applied.textContent = rangeText;
  } else {
    const month = recordPeriod === 'month';
    const [year, monthNumber] = start.split('-').map(Number);
    const endLabel = (start.slice(0, 4) === end.slice(0, 4) ? end.slice(5) : end).replaceAll('-', '/');
    const label = month ? `${year} 年 ${monthNumber} 月` : `${start.replaceAll('-', '/')} – ${endLabel}`;
    const status = $('#record-period-label');
    if (status.textContent !== label) status.textContent = label;
    const prev = $('#record-prev');
    const next = $('#record-next');
    prev.setAttribute('aria-label', month ? '上個交易月份' : '上一週');
    next.setAttribute('aria-label', month ? '下個交易月份' : '下一週');
    prev.disabled = start === firstLedgerDay;
    next.disabled = end === lastLedgerDay;
  }
  renderTable(scopedRows(range), range);
}

function sum(records) {
  return records.reduce((total, { amount }) => total + amount, 0);
}

function render() {
  const project = activeProject();
  const projectName = projects.get(project);
  const mode = dateMode();
  const range = activeDateRange();
  renderDateControls();
  $('#project-import').hidden = $('#project-summary').hidden = !project;
  $('#monthly-summary').hidden = Boolean(project);
  $('#trend-card').hidden = !range;
  $('#charts').classList.toggle('single-chart', !range);
  $('#overview-title').textContent = projectName ? `${projectName}收支概覽` : '收支概覽';
  $('#donut-subtitle').textContent = '各類別占目前檢視的支出比例';
  const records = scopedRows(range);
  const expenses = records.filter(({ type }) => type === 'expense');
  const personLabel = people.get(selectedPerson);
  const prefix = personLabel ? `${personLabel}的` : '';
  $('#reports-title').textContent = `${prefix}${projectName ? `${projectName}支出分析` : mode === 'month' ? '月度分析' : mode === 'year' ? '年度分析' : '支出分析'}`;
  $('#records-title').textContent = `${prefix}${projectName ? `${projectName}交易記錄` : '交易記錄'}`;
  if (project) {
    const allExpenses = scopedRows(range, 'all').filter(({ type }) => type === 'expense');
    const unassigned = allExpenses.filter(({ person }) => !people.has(person)).length;
    $('#project-total').textContent = formatMoney(sum(allExpenses));
    $('#project-total-note').textContent = `${range ? '所選期間' : '全部日期'}合計 · ${allExpenses.length} 筆支出${unassigned ? `（${unassigned} 筆未指定）` : ''}`;
    for (const person of people.keys()) {
      const memberExpenses = allExpenses.filter((record) => record.person === person);
      $(`#project-${person}`).textContent = formatMoney(sum(memberExpenses));
      $(`#project-${person}-note`).textContent = `共 ${memberExpenses.length} 筆支出`;
    }
  } else {
    const incomes = records.filter(({ type }) => type === 'income');
    const income = sum(incomes);
    const expense = sum(expenses);
    const period = mode === 'month' ? '本月' : mode === 'year' ? `${Number(selectedYear)} 年` : '期間';
    $('#balance-label').textContent = `${period}結餘`;
    $('#income-label').textContent = `${period}收入`;
    $('#expense-label').textContent = `${period}支出`;
    $('#balance').textContent = formatMoney(income - expense);
    $('#income').textContent = formatMoney(income);
    $('#expense').textContent = formatMoney(expense);
    $('#income-note').textContent = `共 ${incomes.length} 筆收入`;
    $('#expense-note').textContent = `共 ${expenses.length} 筆支出`;
  }
  if (range) renderTrend(expenses, range, mode);
  renderDonut(expenses, sum(expenses));
  renderCategoryAmount(expenses);
  renderRecordView();
}

function renderCategoryAmount(expenses = scopedRows().filter(({ type }) => type === 'expense')) {
  const total = sum(expenses.filter(({ category }) => category === reportCategory.value));
  const output = $('#category-amount');
  const amount = formatMoney(total);
  if (output.textContent !== amount) output.textContent = amount;
}

function renderDonut(expenses, total) {
  $('#donut-total').textContent = formatMoney(total);
  const totals = new Map();
  for (const { category, amount } of expenses) totals.set(category, (totals.get(category) ?? 0) + amount);
  const segments = [];
  let start = 0;
  const items = [...totals].sort(([, a], [, b]) => b - a).map(([category, amount], index) => {
    const color = categories.expense[category][1];
    const percent = amount / total * 100;
    const end = index === totals.size - 1 ? 100 : start + percent;
    segments.push(`${color} ${start}% ${end}%`);
    start = end;
    return `<li><span class="legend-dot" style="background:${color}"></span><span>${category}</span><span class="legend-figures"><strong>${formatMoney(amount)}</strong><span class="legend-percent">${percent.toFixed(1)}%</span></span></li>`;
  });
  $('#donut').style.background = segments.length ? `conic-gradient(${segments.join(',')})` : '';
  $('#legend').innerHTML = items.join('') || '<li class="chart-empty">目前尚無支出</li>';
}

function trendBuckets({ start, end }, mode) {
  const startMillis = Date.parse(start);
  const endMillis = Date.parse(end);
  const days = (endMillis - startMillis) / dayMillis + 1;
  const dateAt = (time) => new Date(time).toISOString().slice(0, 10);
  const buckets = [];
  if (mode === 'month' || (mode === 'custom' && days <= 42)) {
    for (let first = startMillis; first <= endMillis; first += 7 * dayMillis) {
      const begin = dateAt(first);
      const last = dateAt(Math.min(first + 6 * dayMillis, endMillis));
      const label = mode === 'month' ? `${Number(begin.slice(-2))}–${Number(last.slice(-2))} 日` : begin.slice(5).replace('-', '/');
      buckets.push({ start: begin, end: last, label, total: 0 });
    }
    return { buckets, subtitle: '每七天一組' };
  }
  const [startYear, startMonth] = start.split('-').map(Number);
  const [endYear, endMonth] = end.split('-').map(Number);
  const firstIndex = startYear * 12 + startMonth - 1;
  const lastIndex = endYear * 12 + endMonth - 1;
  if (lastIndex - firstIndex < 12) {
    for (let index = firstIndex; index <= lastIndex; index++) {
      const year = String(Math.floor(index / 12)).padStart(4, '0');
      const month = index % 12 + 1;
      const monthKey = `${year}-${String(month).padStart(2, '0')}`;
      const range = monthDateRange(monthKey);
      const label = startYear === endYear ? `${month}月` : `${year.slice(2)}/${month}`;
      buckets.push({ start: index === firstIndex ? start : range.start, end: index === lastIndex ? end : range.end, label, total: 0 });
    }
    return { buckets, subtitle: '依月份加總' };
  }
  const step = Math.ceil((endYear - startYear + 1) / 12);
  for (let year = startYear; year <= endYear; year += step) {
    const last = Math.min(year + step - 1, endYear);
    const beginDate = year === startYear ? start : `${String(year).padStart(4, '0')}-01-01`;
    const endDate = last === endYear ? end : `${String(last).padStart(4, '0')}-12-31`;
    buckets.push({ start: beginDate, end: endDate, label: String(year), total: 0 });
  }
  return { buckets, subtitle: step === 1 ? '依年份加總' : `每 ${step} 年一組` };
}

function renderTrend(expenses, range, mode) {
  const { buckets, subtitle } = trendBuckets(range, mode);
  $('#trend-subtitle').textContent = subtitle;
  for (const { date, amount } of expenses) {
    const bucket = buckets.find((part) => dateIsInRange(date, part));
    if (bucket) bucket.total += amount;
  }
  const peak = Math.max(...buckets.map(({ total }) => total));
  const power = 10 ** Math.floor(Math.log10(peak / 3 || 1000));
  const interval = Math.max(1, Math.ceil(peak / (3 * power)) * power);
  const max = peak ? interval * 3 : 3000;
  const axis = [max, max * 2 / 3, max / 3, 0].map((value) => `<span>${compact.format(value)}</span>`).join('');
  const bars = buckets.map(({ start, end, label, total }, index) => {
    const dates = start === end ? start : `${start} 至 ${end}`;
    const compactLabel = buckets.length > 8 && index !== buckets.length - 1 && (index % 2 === 1 || index === buckets.length - 2);
    return `<div class="bar-column${total && total === peak ? ' peak' : ''}" role="img" aria-label="${dates}，${formatMoney(total)}" title="${dates}　${formatMoney(total)}"><span class="bar-track" aria-hidden="true"><span class="bar" style="--height:${total / max * 100}%"></span></span><span class="bar-label${compactLabel ? ' minor' : ''}" aria-hidden="true">${label}</span></div>`;
  });
  $('#trend').innerHTML = `<div class="axis" aria-hidden="true">${axis}</div><div class="plot">${bars.join('')}</div>`;
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function normalizeRecordTitle(value) {
  return String(value ?? '').replace(/\r\n?/g, '\n').trim();
}

function trailingParenGroup(text) {
  const value = String(text ?? '').trimEnd();
  const close = value.at(-1);
  const open = close === '）' ? '（' : close === ')' ? '(' : '';
  if (!open) return null;
  let depth = 0;
  for (let index = value.length - 1; index >= 0; index -= 1) {
    const character = value[index];
    if (character === close) depth += 1;
    else if (character === open) {
      depth -= 1;
      if (depth === 0) {
        const shop = value.slice(0, index).trimEnd();
        const note = value.slice(index);
        return shop ? { shop, note } : null;
      }
    }
  }
  return null;
}

function looksLikeShopNote(note) {
  const inner = String(note ?? '').slice(1, -1);
  return /匯率|刷卡|現金|信用卡|悠遊卡|轉帳|付款|支付|\b[A-Za-z]{3}\b|\d/.test(inner);
}

function splitShopNote(shopLine) {
  const text = String(shopLine ?? '').trim();
  if (!text) return { shop: '', note: '' };
  const groups = [];
  let remaining = text;
  while (true) {
    const taken = trailingParenGroup(remaining);
    if (!taken) break;
    groups.unshift(taken);
    remaining = taken.shop;
  }
  if (!groups.length) return { shop: text, note: '' };
  let noteIndex = -1;
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    if (looksLikeShopNote(groups[index].note)) {
      noteIndex = index;
      break;
    }
  }
  if (noteIndex < 0) return { shop: text, note: '' };
  return { shop: groups[noteIndex].shop || text, note: groups[noteIndex].note };
}

function parseRecordTitle(title) {
  const text = normalizeRecordTitle(title);
  if (!text) return { shop: '', note: '', details: [] };
  if (text.includes('\n')) {
    const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
    return { ...splitShopNote(lines[0] ?? ''), details: lines.slice(1) };
  }
  const pipeIndex = text.search(/[｜|]/);
  if (pipeIndex >= 0) {
    const shopLine = text.slice(0, pipeIndex).trim();
    const rest = text.slice(pipeIndex + 1).trim();
    const details = !rest ? [] : rest.includes('、')
      ? rest.split('、').map((item) => item.trim()).filter(Boolean)
      : [rest];
    const parsedShop = splitShopNote(shopLine || text);
    return { shop: parsedShop.shop || text, note: parsedShop.note, details };
  }
  return { ...splitShopNote(text), details: [] };
}

function recordShopMarkup(shop, note, shopTag = 'span') {
  const shopHtml = `<${shopTag} class="record-shop">${escapeText(shop)}</${shopTag}>`;
  return note ? `${shopHtml}<span class="record-shop-note">${escapeText(note)}</span>` : shopHtml;
}

function recordLabel(title) {
  const parsed = parseRecordTitle(title);
  return [parsed.shop, parsed.note].filter(Boolean).join(' ') || normalizeRecordTitle(title).replace(/\s+/g, ' ');
}

function recordDetailLineMarkup(line) {
  const parsed = parseDetailLine(line);
  const price = parsed.price ? `<span class="record-detail-price">${escapeText(parsed.price)}</span>` : '';
  if (parsed.original) {
    return `<li class="record-detail-line record-detail-bilingual"><div class="record-detail-main"><span class="record-detail-text">${escapeText(parsed.primary)}</span>${price}</div><span class="record-detail-original">${escapeText(parsed.original)}</span></li>`;
  }
  if (!parsed.price) return `<li class="record-detail-line"><span class="record-detail-text">${escapeText(parsed.primary)}</span></li>`;
  return `<li class="record-detail-line"><span class="record-detail-text">${escapeText(parsed.primary)}</span>${price}</li>`;
}

function recordDetailsMarkup(id, details) {
  if (!details.length) return '';
  const expanded = expandedRecordIds.has(id);
  const visible = expanded || details.length <= DETAIL_PREVIEW_LIMIT ? details : details.slice(0, DETAIL_PREVIEW_LIMIT);
  const items = visible.map((line) => recordDetailLineMarkup(line)).join('');
  const toggle = details.length > DETAIL_PREVIEW_LIMIT
    ? `<button class="record-details-toggle" type="button" data-action="toggle-details" data-id="${escapeText(id)}" aria-expanded="${expanded}">${expanded ? '收合' : `展開全部（共 ${details.length} 項）`}</button>`
    : '';
  return `<div class="record-details"><span class="record-details-label">明細</span><div class="record-details-body"><ul class="record-detail-list">${items}</ul>${toggle}</div></div>`;
}

function alignRecordControls() {
  const widths = recordHeaders.map((header) => header.getBoundingClientRect().width);
  if (recordTable.hidden || getComputedStyle(recordTable).display === 'none' || !widths[3] || !widths[4]) {
    recordToolbar.classList.remove('columns-aligned');
    return;
  }
  const datePadding = parseFloat(getComputedStyle(recordHeaders[3]).paddingLeft);
  const amountPadding = parseFloat(getComputedStyle(recordHeaders[4]).paddingRight);
  const labelWidth = $('#records-total-label').getBoundingClientRect().width;
  const totalWidth = $('#records-total').getBoundingClientRect().width;
  const filtersWidth = $('.record-controls-end .filters').getBoundingClientRect().width;
  const labelGap = widths[3] + widths[4] - datePadding - labelWidth - amountPadding - totalWidth;
  const filtersGap = widths[5] + amountPadding - filtersWidth;
  const toolbar = recordToolbar.getBoundingClientRect();
  const firstColumn = recordHeaders[0].getBoundingClientRect();
  const lastColumn = recordHeaders[5].getBoundingClientRect();
  const dateControls = recordPeriod === 'custom' ? $('#record-date-form') : $('#record-period-nav');
  const wideDateControls = dateControls.getBoundingClientRect().width + 8 > widths[0] + widths[1] + widths[2];
  const fits = labelGap >= 12 && filtersGap >= 8 && lastColumn.right <= toolbar.right + 1;
  recordToolbar.classList.toggle('columns-aligned', fits);
  if (!fits) return;
  const labelShift = Math.min(8, labelGap - 12);
  recordToolbar.classList.toggle('wide-date-controls', wideDateControls);
  recordToolbar.style.setProperty('--record-columns', widths.map((width) => `${width}px`).join(' '));
  recordToolbar.style.setProperty('--record-table-offset', `${firstColumn.left - toolbar.left}px`);
  recordToolbar.style.setProperty('--record-label-offset', `${datePadding + labelShift}px`);
  recordToolbar.style.setProperty('--record-amount-padding', `${amountPadding}px`);
}

function renderTable(records, range) {
  const inProject = Boolean(activeProject());
  const rows = records.filter(({ type }) => filter === 'all' || type === filter)
    .sort((a, b) => b.date.localeCompare(a.date) || b.order - a.order);
  const totalType = filter === 'income' ? 'income' : 'expense';
  $('#records-total-label').textContent = totalType === 'expense' ? '支出總額' : '收入總額';
  $('#records-total').textContent = formatMoney(sum(rows.filter(({ type }) => type === totalType)));
  $('#empty').hidden = rows.length > 0;
  recordTable.hidden = rows.length === 0;
  recordCards.hidden = rows.length === 0;
  const period = recordPeriod === 'week' ? '這週' : recordPeriod === 'month' ? '這個月' : '所選區間';
  const typeLabel = filter === 'all' ? '交易' : filter === 'income' ? '收入' : '支出';
  const showYear = recordPeriod === 'custom' || range.start.slice(0, 4) !== range.end.slice(0, 4);
  $('#empty-title').textContent = `${period}尚無${typeLabel}記錄`;
  $('#empty-text').textContent = inProject ? '可新增記錄、匯入支出 CSV，或把既有記錄加入這個專案。' : '可切換查看期間，或新增一筆記錄。';
  const rendered = rows.map((record, index) => {
    const { id, type, title, category, date, amount, person, project, photo } = record;
    const itemIcon = categories[type][category][0];
    const parsed = parseRecordTitle(title);
    const shopMarkup = recordShopMarkup(parsed.shop, parsed.note);
    const cardShopMarkup = recordShopMarkup(parsed.shop, parsed.note, 'strong');
    const safeLabel = escapeText(recordLabel(title));
    const safeId = escapeText(id ?? '');
    const actions = `<button class="record-action edit-record" type="button" data-action="edit" data-id="${safeId}" aria-label="修改 ${safeLabel}">${icon('edit')}修改</button><button class="record-action delete-record" type="button" data-action="delete" data-id="${safeId}" aria-label="刪除 ${safeLabel}">${icon('trash')}刪除</button>`;
    const personLabel = people.get(person) ?? '未指定';
    const projectName = projects.get(project);
    const projectLabel = !inProject && projectName ? ` · ${escapeText(projectName)}` : '';
    const dateLabel = (showYear ? date : date.slice(5)).replaceAll('-', '/');
    const photoButton = photo ? `<button class="record-receipt" type="button" data-action="photo" data-id="${safeId}" aria-label="看發票 ${safeLabel}">看發票</button>` : '';
    const details = recordDetailsMarkup(id ?? '', parsed.details);
    const amountText = `${type === 'income' ? '+' : '−'}${formatMoney(amount)}`;
    const tableRow = `<tr><td class="index-cell">${index + 1}</td><td class="item-cell"><div class="record-item"><span class="record-icon" data-icon="${itemIcon}">${icon(itemIcon)}</span><div class="record-copy">${shopMarkup}${details}<span class="record-person">${personLabel}${projectLabel}</span>${photoButton}</div></div></td><td><span class="category-chip">${category}</span></td><td class="date-cell" title="${date}">${dateLabel}</td><td class="amount-cell amount-${type}">${amountText}</td><td class="actions-cell">${actions}</td></tr>`;
    const card = `<article class="record-entry"><div class="record-entry-top"><span class="record-index">#${index + 1}</span><span class="record-icon" data-icon="${itemIcon}">${icon(itemIcon)}</span><div class="record-heading">${cardShopMarkup}</div><span class="amount-cell amount-${type}">${amountText}</span></div><div class="record-entry-meta"><span class="date-cell" title="${date}">${dateLabel}</span><span class="category-chip">${category}</span><span class="record-person">${personLabel}${projectLabel}</span>${photoButton}<div class="record-entry-actions">${actions}</div></div>${details}</article>`;
    return { tableRow, card };
  });
  $('#rows').innerHTML = rendered.map(({ tableRow }) => tableRow).join('');
  recordCards.innerHTML = rendered.map(({ card }) => card).join('');
  alignRecordControls();
}

function updateCategories(type, selected) {
  fields.category.replaceChildren(...Object.keys(categories[type]).map((category) => new Option(category, category)));
  if (selected) fields.category.value = selected;
}

function openEditor(record, type = 'expense', range = activeDateRange()) {
  focusReturn = document.activeElement;
  editingRecord = record;
  draftId = record?.id ?? crypto.randomUUID();
  form.reset();
  fields.title.setCustomValidity('');
  $('#editor-error').hidden = true;
  $('#editor-title').textContent = record ? '修改記錄' : '新增記錄';
  fields.type.value = record?.type ?? type;
  fields.title.value = record?.title ? normalizeRecordTitle(record.title) : '';
  fields.amount.value = record?.amount ?? '';
  const person = record ? record.person : selectedPerson;
  fields.person.value = people.has(person) ? person : '';
  fields.project.value = (record ? record.project : activeProject()) ?? '';
  const now = today();
  fields.date.value = record?.date ?? (dateIsInRange(now, range) ? now : range.start);
  updateCategories(fields.type.value, record?.category);
  prepareReceiptEditor(record);
  editor.showModal();
  fields.title.focus();
}

async function saveEntry(event) {
  event.preventDefault();
  const title = normalizeRecordTitle(fields.title.value);
  if (!title) {
    fields.title.setCustomValidity('請輸入項目名稱。');
    fields.title.reportValidity();
    return;
  }
  if (title.length > TITLE_LIMIT) {
    fields.title.setCustomValidity(`項目名稱最多 ${TITLE_LIMIT} 個字。`);
    fields.title.reportValidity();
    return;
  }
  const previous = editingRecord;
  const record = {
    id: draftId, revision: previous?.revision, title, type: fields.type.value,
    date: fields.date.value, amount: fields.amount.valueAsNumber, category: fields.category.value, person: fields.person.value,
    project: fields.project.value || null, invoice: fields.type.value === 'expense' ? normalizedInvoice(fields.invoice.value) || null : null,
  };
  const buttons = ['#save-record', '#cancel-editor', '#close-editor'].map($);
  if (buttons[0].disabled) return;
  buttons.forEach((button) => { button.disabled = true; });
  const errorText = $('#editor-error');
  errorText.hidden = true;
  let saved;
  try {
    if (!await confirmReceiptDraft(record, previous)) return;
    saved = await (previous ? request(`/api/records/${record.id}`, 'PUT', record) : request('/api/records', 'POST', record));
    editingRecord = saved;
    rememberRecord(saved);
    saved = await updateReceiptPhoto(saved);
    rememberRecord(saved);
    if (activeProject() && saved.project !== activeProject()) setBook(saved.project ?? 'monthly');
    showRecordMonth(saved.date);
    revealTransaction(saved.date);
    if (filter !== 'all' && filter !== saved.type) setFilter('all');
    if (selectedPerson !== 'all' && selectedPerson !== saved.person) setPerson(saved.person);
    editor.close();
    render();
    toast(previous ? '記錄已更新' : '已新增記錄');
    void refreshRecords();
  } catch (error) {
    errorText.textContent = saved ? `帳目已儲存。照片處理失敗：${message(error)}` : message(error);
    errorText.hidden = false;
    if (saved) {
      $('#editor-title').textContent = '修改記錄';
      render();
    }
    if (error.status === 409) void refreshRecords().then(showReceiptMatches);
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

function rememberRecord(record) {
  savedRecords = [...savedRecords.filter(({ id }) => id !== record.id), record];
}

function setFilter(value) {
  filter = value;
  $$('[data-filter]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filter === value)));
}

function setPerson(value) {
  selectedPerson = value;
  $$('[data-person]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.person === value)));
}

function setBook(value) {
  selectedBook = value;
  bookSelect.value = value;
}

function updateProjectOptions(list) {
  const next = new Map(list.map(({ id, name }) => [id, name]));
  if (next.size === projects.size && [...next].every(([id, name]) => projects.get(id) === name)) return;
  projects.clear();
  for (const [id, name] of next) projects.set(id, name);
  bookSelect.replaceChildren(new Option('日常帳本', 'monthly'), ...list.map(({ id, name }) => new Option(name, id)));
  bookSelect.value = selectedBook;
  for (const select of $$('select[name="project"]')) {
    const chosen = select.value;
    select.replaceChildren(new Option('無專案', ''), ...list.map(({ id, name }) => new Option(name, id)));
    select.value = projects.has(chosen) ? chosen : '';
  }
}

async function saveProject(event) {
  event.preventDefault();
  const save = $('#save-new-project');
  if (save.disabled) return;
  const cancel = $('#cancel-new-project');
  const errorText = $('#project-editor-error');
  errorText.hidden = true;
  save.disabled = cancel.disabled = true;
  try {
    const project = await request('/api/projects', 'POST', { name: newProjectForm.elements.projectName.value });
    const updated = new Map(projects).set(project.id, project.name);
    updateProjectOptions([...updated].map(([id, name]) => ({ id, name })));
    setBook(project.id);
    projectEditor.close();
    render();
    void refreshRecords();
  } catch (error) {
    errorText.textContent = message(error);
    errorText.hidden = false;
  } finally {
    save.disabled = cancel.disabled = false;
  }
}

function csvText(value) {
  const input = String(value);
  const safe = /^(?:\s*[=+@-]|[\t\r\n])/.test(input) ? `'${input}` : input;
  return `"${safe.replaceAll('"', '""')}"`;
}

async function exportExpenses() {
  let records;
  try { records = await request('/api/records'); } catch (error) { toast(message(error)); return; }
  const expenses = records.filter(({ type }) => type === 'expense')
    .sort((a, b) => b.date.localeCompare(a.date) || b.order - a.order);
  if (!expenses.length) {
    toast('尚無可匯出的支出記錄');
    return;
  }
  const lines = ['日期,項目,分類,金額（TWD）,記帳人,專案,發票號碼', ...expenses.map(({ date, title, category, amount, person, project, invoice }) => [date, csvText(title), csvText(category), amount, csvText(people.get(person) ?? '未指定'), csvText(projects.get(project) ?? ''), csvText(invoice ?? '')].join(','))];
  const url = URL.createObjectURL(new Blob(['\uFEFF', lines.join('\r\n'), '\r\n'], { type: 'text/csv;charset=utf-8' }));
  const download = document.createElement('a');
  download.href = url;
  download.download = `日常帳本-支出-${today()}.csv`;
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`已匯出 ${expenses.length} 筆支出記錄`);
}

async function uploadBackup(event) {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  const button = $('#import');
  button.disabled = true;
  try {
    if (file.size > 1500000) throw new Error('備份檔太大，最多可匯入 1.5 MB。');
    const { added, skipped } = await request('/api/import', 'POST', await file.text());
    await refreshRecords();
    toast(`已匯入 ${added} 筆${skipped ? `，略過 ${skipped} 筆相同記錄` : ''}`);
  } catch (error) {
    toast(message(error));
  } finally {
    input.value = '';
    button.disabled = false;
  }
}

$$('[data-icon]').forEach((element) => { element.innerHTML = icon(element.dataset.icon); });
$('#today').textContent = new Intl.DateTimeFormat('zh-TW', { dateStyle: 'full', timeZone: 'Asia/Taipei' }).format(new Date());
try { applyTheme(localStorage.getItem(themeKey) === 'dark'); } catch { applyTheme(false); }
$('#theme').addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  applyTheme(dark);
  try { localStorage.setItem(themeKey, dark ? 'dark' : 'light'); } catch { toast('瀏覽器目前無法記住主題設定'); }
});
$('#prev').addEventListener('click', () => moveMonth(-1));
$('#next').addEventListener('click', () => moveMonth(1));
$('#current-month').addEventListener('click', () => {
  selectedMonth = today().slice(0, 7);
  setDateMode('month');
});
$('#date-mode').addEventListener('change', (event) => setDateMode(event.target.value));
$('#view-year').addEventListener('change', (event) => {
  selectedYear = event.target.value;
  render();
});
$('#view-date-form').addEventListener('submit', applyCustomDates);
for (const selector of ['#view-start', '#view-end']) $(selector).addEventListener('input', () => $('#view-end').setCustomValidity(''));
$('#export').addEventListener('click', exportExpenses);
$('#import').addEventListener('click', () => $('#backup-file').click());
$('#backup-file').addEventListener('change', uploadBackup);
$('#add').addEventListener('click', () => openEditor());
$('#empty-add').addEventListener('click', () => openEditor(null, filter === 'income' ? 'income' : 'expense', recordDateRange()));
bookSelect.addEventListener('change', () => {
  setBook(bookSelect.value);
  render();
});
$('#new-project').addEventListener('click', () => {
  newProjectForm.reset();
  $('#project-editor-error').hidden = true;
  projectEditor.showModal();
  newProjectForm.elements.projectName.focus();
});
$('#cancel-new-project').addEventListener('click', () => projectEditor.close());
projectEditor.addEventListener('cancel', (event) => { if ($('#save-new-project').disabled) event.preventDefault(); });
projectEditor.addEventListener('close', () => $('#new-project').focus());
newProjectForm.addEventListener('submit', saveProject);
reportCategory.addEventListener('change', () => renderCategoryAmount());
$$('[data-person]').forEach((button) => button.addEventListener('click', () => {
  setPerson(button.dataset.person);
  render();
}));
$$('[data-filter]').forEach((button) => button.addEventListener('click', () => {
  setFilter(button.dataset.filter);
  renderRecordView();
}));
$$('[data-record-period]').forEach((button) => button.addEventListener('click', () => setRecordPeriod(button.dataset.recordPeriod)));
$('#record-prev').addEventListener('click', () => moveRecordPeriod(-1));
$('#record-next').addEventListener('click', () => moveRecordPeriod(1));
$('#record-date-form').addEventListener('submit', applyRecordDates);
for (const selector of ['#record-start', '#record-end']) $(selector).addEventListener('input', () => $('#record-end').setCustomValidity(''));
function updateNavigation() {
  const hash = location.hash || '#overview';
  $$('nav a').forEach((link) => {
    if (link.hash === hash) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('hashchange', updateNavigation);
$('#close-editor').addEventListener('click', () => editor.close());
$('#cancel-editor').addEventListener('click', () => editor.close());
editor.addEventListener('cancel', (event) => { if ($('#save-record').disabled) event.preventDefault(); });
editor.addEventListener('close', () => {
  clearDraftPhoto();
  (focusReturn?.isConnected ? focusReturn : $('#add')).focus();
});
form.addEventListener('submit', saveEntry);
form.addEventListener('change', (event) => {
  if (event.target.name === 'type') updateCategories(fields.type.value);
});
fields.title.addEventListener('input', () => fields.title.setCustomValidity(''));
$('.record-card').addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'toggle-details') {
    const id = button.dataset.id;
    if (expandedRecordIds.has(id)) expandedRecordIds.delete(id);
    else expandedRecordIds.add(id);
    renderRecordView();
    return;
  }
  const entry = savedRecords?.find(({ id }) => id === button.dataset.id);
  if (!entry) return;
  if (button.dataset.action === 'edit') openEditor(entry);
  else if (button.dataset.action === 'photo') openReceiptPhoto(entry);
  else openDeletion(entry, button);
});

function openDeletion(entry, button) {
  deletingRecord = entry;
  focusReturn = button;
  confirmation.returnValue = 'cancel';
  $('#confirmation-text').textContent = `這會從你們的共用帳本刪除「${recordLabel(entry.title)}」${entry.photo ? '與附上的發票照片' : ''}。`;
  confirmation.showModal();
}
confirmation.addEventListener('close', async () => {
  (focusReturn?.isConnected ? focusReturn : $('#add')).focus();
  if (confirmation.returnValue === 'delete') {
    const { id, revision } = deletingRecord;
    try {
      await request(`/api/records/${id}`, 'DELETE', { revision });
      savedRecords = savedRecords.filter((record) => record.id !== id);
      render();
      if (editor.open) showReceiptMatches();
      refreshImportDuplicates();
      toast('記錄已刪除');
      void refreshRecords();
    } catch (error) {
      toast(message(error));
      if (error.status === 409) void refreshRecords();
    }
  }
});
window.addEventListener('storage', ({ key }) => {
  if (key === themeKey || key === null) applyTheme(localStorage.getItem(themeKey) === 'dark');
});

updateNavigation();
if ('ResizeObserver' in window) {
  const columnsObserver = new ResizeObserver(alignRecordControls);
  recordHeaders.forEach((header) => columnsObserver.observe(header));
}
render();
void refreshRecords();
document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshRecords(); });
window.addEventListener('online', refreshRecords);
setInterval(() => { if (!document.hidden) void refreshRecords(); }, 15000);
