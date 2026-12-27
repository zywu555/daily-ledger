'use strict';

const projectDialog = $('#project-import-dialog');
const projectForm = $('#project-import-form');
const importPerson = projectForm.elements.person;
const projectFile = projectForm.elements.csv;
const previewList = $('#project-preview-rows');
const projectError = $('#project-import-error');
const importSubmit = $('#save-project-import');
const invosLoad = $('#load-invos');
const invosReload = $('#refresh-invos');
const invosStatus = $('#invos-page-info');
const invosSelection = $('#invos-selection');
const selectInvos = $('#select-invos');
const clearInvos = $('#clear-invos');
const invosSelectionCount = $('#invos-selection-count');
const invosFields = projectForm.elements;
const invoiceFilters = [invosFields.invoiceRange, invosFields.invoiceStart, invosFields.invoiceEnd, invosFields.period, invosFields.page, invosFields.invosKey];
const hideDuplicates = $('#hide-import-duplicates');
let projectRows = [];
let fileGeneration = 0;
let importingProject = false;
let importSource = 'csv';
let invoiceAutoBusy = false;
let invoiceBatch;
let readingInvoices = false;

function splitCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let quoteClosed = false;
  const csv = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < csv.length; i++) {
    const character = csv[i];
    if (quoted) {
      if (character !== '"') cell += character;
      else if (csv[i + 1] === '"') { cell += '"'; i++; }
      else { quoted = false; quoteClosed = true; }
    } else if (character === ',' || character === '\n' || character === '\r') {
      row.push(cell);
      cell = '';
      quoteClosed = false;
      if (character === ',') continue;
      rows.push(row);
      row = [];
      if (character === '\r' && csv[i + 1] === '\n') i++;
    } else if (character === '"' && cell === '' && !quoteClosed) {
      quoted = true;
    } else {
      if (character === '"' || quoteClosed) throw new Error('CSV 的引號格式有誤，請從試算表重新另存為 UTF-8 CSV。');
      cell += character;
    }
  }
  if (quoted) throw new Error('CSV 有欄位的引號未關閉。');
  if (row.length || cell || quoteClosed) rows.push([...row, cell]);
  return rows;
}

function parseExpenseCsv(text) {
  const rows = splitCsv(text);
  const headerIndex = rows.findIndex((row) => row.some((cell) => cell.trim()));
  if (headerIndex < 0) throw new Error('這個 CSV 沒有內容。');
  const headers = rows[headerIndex].map((cell) => cell.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ''));
  const findColumn = (...names) => headers.findIndex((header) => names.includes(header));
  const dateColumn = findColumn('日期', 'date');
  const titleColumn = findColumn('項目', '項目名稱', 'title');
  const categoryColumn = findColumn('分類', 'category');
  const amountColumn = findColumn('金額', '金額(twd)', '金額(nt$)', 'amount');
  const invoiceColumn = findColumn('發票號碼', '發票號碼(字軌)', 'invoice', 'invoice_number');
  if ([dateColumn, titleColumn, amountColumn].includes(-1)) throw new Error('找不到「日期」、「項目」或「金額」欄位。');
  const expenses = [];
  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.every((cell) => !cell.trim())) continue;
    const value = (column) => row[column]?.trim() ?? '';
    const parts = value(dateColumn).match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    const date = parts ? parts.slice(1).map((part) => part.padStart(2, '0')).join('-') : '';
    const timestamp = Date.parse(date);
    if (!Number.isFinite(timestamp) || date.startsWith('0000') || new Date(timestamp).toISOString().slice(0, 10) !== date) {
      throw new Error(`第 ${i + 1} 筆 CSV 列的日期有誤，請使用 YYYY-MM-DD。`);
    }
    const title = value(titleColumn);
    if (!title || title.length > 1000) throw new Error(`第 ${i + 1} 筆 CSV 列的項目名稱須為 1 至 1000 個字元。`);
    const moneyText = value(amountColumn).normalize('NFKC').replace(/^(?:NT\$|TWD|\$)\s*/i, '');
    const amount = Number(moneyText.replaceAll(',', ''));
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(moneyText) || !Number.isSafeInteger(amount) || amount < 1 || amount > 999999999) {
      throw new Error(`第 ${i + 1} 筆 CSV 列的金額有誤，請填入正整數台幣。`);
    }
    const category = value(categoryColumn);
    const invoice = normalizedInvoice(value(invoiceColumn));
    expenses.push({ date, title, amount, category: Object.hasOwn(categories.expense, category) ? category : '', invoice: /^[A-Z]{2}\d{8}$/.test(invoice) ? invoice : null });
  }
  if (!expenses.length) throw new Error('CSV 沒有可匯入的支出。');
  if (expenses.length > 1000) throw new Error('每批最多匯入 1,000 筆支出。');
  return expenses;
}

function expenseKey({ title, date, amount }, person) {
  return JSON.stringify([person, date, title, amount]);
}

function showProjectError(text) {
  projectError.textContent = text;
  projectError.hidden = !text;
}

const itemNumber = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 6 });

function invoiceDetails(items) {
  const entries = items.map(({ name, quantity, unitPrice, subtotal }) => {
    const figures = [
      quantity !== null ? `數量 ${itemNumber.format(quantity)}` : '',
      unitPrice !== null ? `單價 NT$${itemNumber.format(unitPrice)}` : '',
      subtotal !== null ? `小計 NT$${itemNumber.format(subtotal)}` : '',
    ].filter(Boolean);
    return `<li><span>${escapeText(name || '未提供品名')}</span>${figures.length ? `<small>${figures.join(' · ')}</small>` : ''}</li>`;
  }).join('');
  return `<details class="invoice-details"><summary>查看明細</summary>${entries ? `<ul class="invoice-lines">${entries}</ul>` : '<p class="import-help">發票存摺未提供這張發票的品項明細。</p>'}</details>`;
}

function renderProjectPreview(keepSelection = false) {
  const person = importPerson.value;
  const active = people.has(person) && projectRows.length > 0;
  $('#project-preview').hidden = !active;
  invosSelection.hidden = importSource !== 'invos';
  if (!active) {
    previewList.replaceChildren();
    updateImportSelection();
    return;
  }
  const seen = new Map();
  const recordsByDate = new Map();
  for (const record of savedRecords) {
    if (!recordsByDate.has(record.date)) recordsByDate.set(record.date, []);
    recordsByDate.get(record.date).push(record);
  }
  previewList.innerHTML = projectRows.map((row, index) => {
    const key = row.invoice ? JSON.stringify([row.date, row.invoice]) : expenseKey(row, person);
    row.occurrence = seen.get(key) ?? 0;
    seen.set(key, row.occurrence + 1);
    const matches = matchingReceipts(row, recordsByDate.get(row.date) ?? []);
    const exact = matches.some((match) => match.exact) || Boolean(row.invoice && row.occurrence > 0);
    const duplicate = matches.length > 0 || row.occurrence > 0;
    const hidden = row.ignored || (duplicate && hideDuplicates.checked);
    const selected = !exact && !hidden && (keepSelection ? (row.selected ?? !duplicate) : !duplicate);
    row.selected = selected;
    const options = Object.keys(categories.expense).map((category) => `<option${row.category === category ? ' selected' : ''}>${category}</option>`).join('');
    const details = importSource === 'invos' ? invoiceDetails(row.items ?? []) : '';
    return `<li data-import-row="${index}"${hidden ? ' hidden' : ''}><label class="preview-entry"><input type="checkbox" data-include="${index}"${!duplicate && !hidden ? ' data-selectable' : ''}${exact ? ' disabled' : ''}${selected ? ' checked' : ''}><span>${escapeText(row.title)}<small class="preview-meta">${row.date} · ${formatMoney(row.amount)}${row.invoice ? ` · ${row.invoice}` : ''}${exact ? ' · 發票重複' : duplicate ? ' · 疑似重複' : ''}</small></span></label><label class="field select-field"><span class="sr-only">分類：${escapeText(row.title)}</span><select data-category="${index}"${exact ? ' disabled' : ''}><option value="">請選擇</option>${options}</select></label>${details}${matches.length ? `<div class="import-matches">${matches.slice(0, 3).map((match) => receiptCandidateMarkup(match)).join('')}</div>` : ''}</li>`;
  }).join('');
  updateImportSelection();
}

function updateImportSelection() {
  const selected = previewList.querySelectorAll('[data-include]:checked:not(:disabled)').length;
  const busy = readingInvoices || importingProject;
  importSubmit.disabled = clearInvos.disabled = busy || selected === 0;
  selectInvos.disabled = busy || !previewList.querySelector('[data-selectable]:not(:checked):not(:disabled)');
  invosSelectionCount.textContent = `已選 ${selected} 筆`;
}

function selectInvoiceRows(select) {
  const selector = select ? '[data-selectable]:not(:disabled)' : '[data-include]:checked:not(:disabled)';
  for (const input of previewList.querySelectorAll(selector)) {
    projectRows[Number(input.dataset.include)].selected = input.checked = select;
  }
  updateImportSelection();
}

async function loadProjectCsv() {
  const generation = ++fileGeneration;
  const file = projectFile.files[0];
  projectRows = [];
  showProjectError('');
  renderProjectPreview();
  if (!file) return;
  try {
    if (file.size > 512000) throw new Error('CSV 檔案超過 512 KB，請分成較小批次。');
    const rows = parseExpenseCsv(await file.text());
    if (generation !== fileGeneration) return;
    projectRows = rows;
    renderProjectPreview();
  } catch (error) {
    if (generation === fileGeneration) showProjectError(message(error));
  }
}

async function importProjectExpenses(event) {
  event.preventDefault();
  if (importingProject || readingInvoices) return;
  const person = importPerson.value;
  const selected = [...previewList.querySelectorAll('[data-include]:checked:not(:disabled)')].map((input) => Number(input.dataset.include));
  if (!selected.length) {
    showProjectError('請勾選至少一筆想匯入的支出。');
    return;
  }
  const missing = selected.find((index) => !projectRows[index].category);
  if (missing !== undefined) {
    showProjectError('請為已勾選的支出選擇分類。');
    previewList.querySelector(`[data-category="${missing}"]`).focus();
    return;
  }
  const controls = [importSubmit, importPerson, projectFile, invosLoad, invosReload, selectInvos, clearInvos, hideDuplicates, invosFields.project, ...invoiceFilters, $('#close-project-import'), $('#cancel-project-import'), ...previewList.querySelectorAll('input, select, button')];
  const disabled = controls.map((control) => control.disabled);
  importingProject = true;
  controls.forEach((control) => { control.disabled = true; });
  showProjectError('');
  let added = 0;
  let skipped = 0;
  try {
    const order = Date.now();
    const project = invosFields.project.value || null;
    const records = await Promise.all(selected.map(async (index) => {
      const { date, title, amount, category, occurrence, invoice = null } = projectRows[index];
      const key = invoice ? ['invoice', date, invoice] : [project, expenseKey(projectRows[index], person), occurrence];
      const bytes = new TextEncoder().encode(JSON.stringify(key));
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      const id = `csv-${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
      return { date, title, amount, category, id, person, type: 'expense', project, invoice, order: order + index };
    }));
    for (let start = 0; start < records.length; start += 1000) {
      const result = await request('/api/import', 'POST', { format: 'daily-ledger-backup-v1', records: records.slice(start, start + 1000) });
      added += result.added;
      skipped += result.skipped;
    }
    if (filter === 'income') setFilter('all');
    if (selectedPerson !== 'all' && selectedPerson !== person) setPerson(person);
    setBook(project ?? 'monthly');
    const latestDate = records.map(({ date }) => date).sort().at(-1);
    if (!project) showRecordMonth(latestDate);
    revealTransaction(latestDate);
    projectDialog.close();
    await refreshRecords();
    const projectName = projects.get(project);
    toast(`已匯入 ${added} 筆${projectName ? `「${projectName}」` : ''}支出${skipped ? `，略過 ${skipped} 筆相同記錄` : ''}`);
  } catch (error) {
    showProjectError(added ? `已匯入 ${added} 筆，剩餘資料可再按「確認匯入」。${message(error)}` : message(error));
    if (added) await refreshRecords();
  } finally {
    importingProject = false;
    controls.forEach((control, index) => { control.disabled = disabled[index]; });
    if (projectDialog.open) renderProjectPreview(true);
  }
}

function shiftInvoiceMonth(date, offset) {
  const [year, month, day] = date.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + offset, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

function invoicePeriod(year, month) {
  return `${String(year - 1911).padStart(3, '0')}${String(Math.ceil(month / 2) * 2).padStart(2, '0')}`;
}

function invoiceQuery() {
  const mode = invosFields.invoiceRange.value;
  if (mode === 'page') {
    const period = invosFields.period.value.trim();
    const page = invosFields.page.valueAsNumber;
    if (!/^\d{3}(?:02|04|06|08|10|12)$/.test(period) || !Number.isInteger(page) || page < 1 || page > 999) {
      throw new Error('請確認發票期別與頁碼。');
    }
    return { periods: [period], page };
  }
  const currentDate = today();
  const start = mode === 'custom' ? invosFields.invoiceStart.value : shiftInvoiceMonth(currentDate, mode === 'year' ? -12 : -6);
  const end = mode === 'custom' ? invosFields.invoiceEnd.value : currentDate;
  if (!start || !end || start < '1912-01-01' || start > end || end > currentDate || start < shiftInvoiceMonth(end, -12)) {
    throw new Error('請選擇一年以內的有效日期範圍，結束日期須為今天或更早。');
  }
  const [startYear, startMonth] = start.split('-').map(Number);
  const [endYear, endMonth] = end.split('-').map(Number);
  const periods = [];
  for (let month = startYear * 12 + Math.floor((startMonth - 1) / 2) * 2; month <= endYear * 12 + endMonth - 1; month += 2) {
    periods.push(invoicePeriod(Math.floor(month / 12), month % 12 + 1));
  }
  return { periods, start, end };
}

function updateInvoiceControls() {
  for (const field of [...invoiceFilters, importPerson, invosFields.project]) field.disabled = readingInvoices;
  const mode = invosFields.invoiceRange.value;
  $('#invos-date-fields').hidden = mode !== 'custom';
  $('#invos-period-fields').hidden = mode !== 'page';
  invosFields.invoiceStart.disabled = invosFields.invoiceEnd.disabled = readingInvoices || mode !== 'custom';
  invosFields.period.disabled = invosFields.page.disabled = readingInvoices || mode !== 'page';
  invosLoad.disabled = invosReload.disabled = readingInvoices;
  invosReload.hidden = !invoiceBatch?.complete;
  invosLoad.textContent = invoiceBatch?.complete ? '使用快取重新比對' : invoiceBatch?.pagesRead ? '繼續讀取並比對' : '一鍵讀取並比對';
}

function resetInvoiceBatch() {
  invoiceBatch = undefined;
  readingInvoices = false;
  projectRows = [];
  invosStatus.textContent = '';
  updateInvoiceControls();
  renderProjectPreview();
  showProjectError('');
}

async function loadInvosRange(reload = false) {
  if (readingInvoices || importingProject || invoiceAutoBusy) return;
  const person = importPerson.value;
  const key = invosFields.invosKey.value.trim();
  const generation = ++fileGeneration;
  showProjectError('');
  try {
    if (!people.has(person) || (key && !/^inv_\S+$/.test(key))) throw new Error('請選擇記帳人，並確認唯讀金鑰格式。');
    if (!invoiceBatch || reload) {
      invoiceBatch = { query: invoiceQuery(), periodIndex: 0, nextPage: 1, pagesRead: 0, unavailable: 0, rows: [], complete: false };
      projectRows = [];
    }
    const batch = invoiceBatch;
    const { periods, page: singlePage, start, end } = batch.query;
    const credentials = key ? { key } : { useSavedKey: true, person };
    const fromCache = batch.complete;
    readingInvoices = true;
    updateInvoiceControls();
    renderProjectPreview(true);
    while (batch.periodIndex < periods.length) {
      const period = periods[batch.periodIndex];
      const page = singlePage ?? batch.nextPage;
      invosStatus.textContent = `正在讀取第 ${batch.periodIndex + 1}／${periods.length} 期（${period}），第 ${page} 頁。已讀取 ${batch.rows.length} 筆符合範圍的發票。`;
      const result = await request('/api/invos', 'POST', { ...credentials, period, page });
      if (generation !== fileGeneration) return;
      if (!Number.isInteger(result.totalPages) || result.totalPages < 1 || result.totalPages > 999) throw new Error('發票存摺回傳的頁數有誤。');
      batch.rows.push(...result.rows.filter((row) => singlePage || (row.date >= start && row.date <= end)));
      batch.unavailable += result.unavailable;
      batch.pagesRead++;
      if (singlePage) batch.totalPages = result.totalPages;
      if (singlePage || page >= result.totalPages) {
        batch.periodIndex++;
        batch.nextPage = 1;
      } else {
        batch.nextPage++;
      }
    }
    batch.complete = true;
    invosStatus.textContent = '正在與帳本比對…';
    const refreshed = await refreshRecords();
    if (generation !== fileGeneration) return;
    if (!refreshed) throw new Error('無法讀取最新帳目。請用快取重新比對。');
    projectRows = batch.rows;
    const range = singlePage ? `${periods[0]} 期第 ${singlePage} 頁（共 ${batch.totalPages} 頁）` : `${start} 至 ${end}`;
    invosStatus.textContent = `${range}，共 ${projectRows.length} 筆可比對。${batch.unavailable ? `另有 ${batch.unavailable} 筆格式無法辨識。` : ''}${fromCache ? '已使用這次開啟視窗時讀取的發票。' : ''}`;
  } catch (error) {
    if (generation !== fileGeneration) return;
    invosStatus.textContent = invoiceBatch?.complete ? '發票已暫存。' : invoiceBatch?.pagesRead ? `已暫存 ${invoiceBatch.pagesRead} 頁。按「繼續讀取並比對」可從中斷處接續。` : '';
    showProjectError(message(error));
  } finally {
    if (generation === fileGeneration) {
      readingInvoices = false;
      updateInvoiceControls();
      renderProjectPreview(true);
    }
  }
}

function openImport(source) {
  ++fileGeneration;
  projectForm.reset();
  importSource = source;
  const invos = source === 'invos';
  $('#project-import-title').textContent = invos ? '從發票存摺匯入' : '匯入專案支出';
  $('#invos-fields').hidden = !invos;
  $('#csv-file-field').hidden = $('#csv-import-help').hidden = invos;
  projectFile.disabled = invos;
  const currentDate = today();
  const [year, month] = currentDate.split('-').map(Number);
  invosFields.period.value = invoicePeriod(year, month);
  invosFields.invoiceStart.max = invosFields.invoiceEnd.max = currentDate;
  invosFields.invoiceStart.value = shiftInvoiceMonth(currentDate, -6);
  invosFields.invoiceEnd.value = currentDate;
  invosFields.project.required = !invos;
  invosFields.project.value = activeProject() ?? '';
  importPerson.value = people.has(selectedPerson) ? selectedPerson : '';
  resetInvoiceBatch();
  projectDialog.showModal();
  (importPerson.value ? invos ? projectForm.elements.invosKey : projectFile : importPerson).focus();
  if (invos) void invoiceAuto('status');
}

async function invoiceAuto(action) {
  if (invoiceAutoBusy || readingInvoices || importingProject) return;
  const key = projectForm.elements.invosKey;
  const enable = $('#invoice-auto-enable');
  const run = $('#invoice-auto-run');
  const disable = $('#invoice-auto-disable');
  const status = $('#invoice-auto-status');
  if (action === 'enable' && (!people.has(importPerson.value) || !/^inv_\S+$/.test(key.value.trim()))) {
    status.textContent = '請先選擇記帳人，並輸入唯讀金鑰。';
    return;
  }
  invoiceAutoBusy = true;
  enable.disabled = run.disabled = disable.disabled = true;
  status.textContent = action === 'run' ? '正在查詢並核對新發票…' : '正在讀取設定…';
  const path = '/api/invos/auto';
  try {
    if (action === 'enable') {
      await request(path, 'POST', { key: key.value.trim(), person: importPerson.value });
      key.value = '';
      resetInvoiceBatch();
    }
    if (action === 'disable') {
      await request(path, 'DELETE');
      resetInvoiceBatch();
    }
    if (action === 'run') {
      await request(`${path}/run`, 'POST', {});
      void refreshRecords();
    }
    const { connection } = await request(path);
    run.hidden = disable.hidden = !connection;
    enable.textContent = connection ? '更新金鑰或記帳人' : '啟用自動入帳';
    const day = connection?.last_run && new Date(connection.last_run).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });
    status.textContent = connection ? `已綁定「${people.get(connection.person)}」，自 ${connection.start_date} 起。${day ? `上次 ${day} 新增 ${connection.last_added} 筆，${connection.last_review} 筆待確認。` : ''}${connection.last_error ?? ''}` : '尚未綁定。';
  } catch (error) {
    status.textContent = message(error);
  } finally {
    invoiceAutoBusy = false;
    enable.disabled = run.disabled = disable.disabled = false;
  }
}

$('#invoice-auto-enable').addEventListener('click', () => invoiceAuto('enable'));
$('#invoice-auto-run').addEventListener('click', () => invoiceAuto('run'));
$('#invoice-auto-disable').addEventListener('click', () => invoiceAuto('disable'));

function refreshImportDuplicates() {
  if (projectDialog.open && projectRows.length) renderProjectPreview(true);
}

$('#project-import').addEventListener('click', () => openImport('csv'));
$('#invos').addEventListener('click', () => openImport('invos'));
invosLoad.addEventListener('click', () => loadInvosRange());
invosReload.addEventListener('click', () => loadInvosRange(true));
for (const field of invoiceFilters) field.addEventListener('input', resetInvoiceBatch);
$('#close-project-import').addEventListener('click', () => projectDialog.close());
$('#cancel-project-import').addEventListener('click', () => projectDialog.close());
projectDialog.addEventListener('cancel', (event) => { if (importingProject) event.preventDefault(); });
projectDialog.addEventListener('close', () => {
  ++fileGeneration;
  projectForm.elements.invosKey.value = '';
  resetInvoiceBatch();
  (importSource === 'invos' ? $('#invos') : $('#project-import')).focus();
});
projectFile.addEventListener('change', loadProjectCsv);
importPerson.addEventListener('change', () => importSource === 'invos' ? resetInvoiceBatch() : renderProjectPreview());
hideDuplicates.addEventListener('change', () => renderProjectPreview(true));
selectInvos.addEventListener('click', () => selectInvoiceRows(true));
clearInvos.addEventListener('click', () => selectInvoiceRows(false));
previewList.addEventListener('change', (event) => {
  if (event.target.matches('[data-category]')) projectRows[Number(event.target.dataset.category)].category = event.target.value;
  if (event.target.matches('[data-include]')) {
    projectRows[Number(event.target.dataset.include)].selected = event.target.checked;
    updateImportSelection();
  }
});
previewList.addEventListener('click', async (event) => {
  if (importingProject || readingInvoices) return;
  const button = event.target.closest('[data-receipt-action]');
  const original = savedRecords.find(({ id }) => id === button?.dataset.record);
  if (!original) return;
  if (button.dataset.receiptAction === 'photo') { openReceiptPhoto(original); return; }
  if (button.dataset.receiptAction === 'delete') { openDeletion(original, button); return; }
  const row = projectRows[Number(button.closest('[data-import-row]').dataset.importRow)];
  button.disabled = true;
  try {
    rememberRecord(await attachInvoiceToOriginal(original, row.invoice));
    row.ignored = true;
    render();
    renderProjectPreview(true);
    toast('已沿用原帳目');
  } catch (error) {
    showProjectError(message(error));
    button.disabled = false;
  }
});
projectForm.addEventListener('submit', importProjectExpenses);
