'use strict';

const photoViewer = $('#receipt-viewer');
const photoViewerImage = $('#receipt-view-image');
const acceptedPhotoTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
let draftPhotoUrl;
let receiptViewerFocus;
let acceptedMatchKey;

function normalizedInvoice(value) {
  return String(value ?? '').normalize('NFKC').toUpperCase().replace(/[-\s]/g, '');
}

function matchingReceipts(draft, records = savedRecords) {
  if (!draft.date || (!draft.invoice && !(draft.amount > 0))) return [];
  const title = String(draft.title ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const matches = [];
  for (const record of records) {
    if (record.id === draft.id || record.type !== 'expense' || record.date !== draft.date) continue;
    const exact = draft.invoice && record.invoice === draft.invoice;
    if (!exact && (record.amount !== draft.amount || (draft.invoice && record.invoice))) continue;
    const existingTitle = record.title.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
    const titleMatches = title && existingTitle && (title.includes(existingTitle) || existingTitle.includes(title));
    matches.push({ record, exact: Boolean(exact), score: exact ? 2 : titleMatches ? 1 : 0 });
  }
  return matches.sort((a, b) => b.score - a.score);
}

function existingReceiptButtons(record, allowUse = true) {
  const id = escapeText(record.id);
  return [
    record.photo ? `<button class="receipt-link" type="button" data-receipt-action="photo" data-record="${id}">看原照片</button>` : '',
    allowUse ? `<button class="receipt-link" type="button" data-receipt-action="use" data-record="${id}">沿用原帳目</button>` : '',
    `<button class="receipt-link delete-record" type="button" data-receipt-action="delete" data-record="${id}">刪除原帳目</button>`,
  ].join('');
}

function receiptCandidateMarkup(match, allowUse = true) {
  const { record, exact } = match;
  const owner = people.get(record.person) ?? '未指定';
  const project = projects.get(record.project);
  return `<div class="receipt-match"><span>${exact ? '發票已入帳' : '同日同金額'} · ${escapeText(record.title).replaceAll('\n', ' · ')} · ${formatMoney(record.amount)} · ${owner} · ${record.category}${project ? ` · ${escapeText(project)}` : ''}</span><div>${existingReceiptButtons(record, allowUse)}</div></div>`;
}

function showReceiptMatches(matches = null) {
  fields.invoice.disabled = fields.type.value !== 'expense';
  const draft = { id: draftId, title: fields.title.value, date: fields.date.value, amount: fields.amount.valueAsNumber, invoice: normalizedInvoice(fields.invoice.value) };
  const candidates = fields.invoice.disabled ? [] : matches ?? matchingReceipts(draft);
  $('#receipt-matches').hidden = !candidates.length;
  $('#receipt-match-list').innerHTML = candidates.slice(0, 6).map((match) => receiptCandidateMarkup(match)).join('');
}

function resetReceiptConfirmation() {
  acceptedMatchKey = undefined;
  $('#save-record').textContent = '儲存記錄';
  if (editor.open) $('#editor-error').hidden = true;
  showReceiptMatches();
}

function clearDraftPhoto() {
  if (draftPhotoUrl) URL.revokeObjectURL(draftPhotoUrl);
  draftPhotoUrl = undefined;
  $('#editor-new-photo').hidden = true;
  $('#new-photo-preview').removeAttribute('src');
}

function prepareReceiptEditor(record) {
  clearDraftPhoto();
  fields.invoice.value = record?.invoice ?? '';
  fields.invoice.setCustomValidity('');
  $('#editor-old-photo').hidden = $('#remove-photo-label').hidden = !record?.photo;
  $('#receipt-file-error').hidden = true;
  resetReceiptConfirmation();
}

function selectReceiptPhoto() {
  clearDraftPhoto();
  const file = fields.photo.files[0];
  const errorText = $('#receipt-file-error');
  errorText.hidden = true;
  if (!file) return;
  if (file.size > 8 * 1024 * 1024 || !acceptedPhotoTypes.has(file.type)) {
    errorText.textContent = '請選擇 8 MB 以內的 JPG、PNG 或 WebP 照片。';
    errorText.hidden = false;
    fields.photo.value = '';
    return;
  }
  fields.removePhoto.checked = false;
  draftPhotoUrl = URL.createObjectURL(file);
  $('#new-photo-preview').src = draftPhotoUrl;
  $('#editor-new-photo').hidden = false;
}

function openReceiptPhoto(record, localUrl) {
  receiptViewerFocus = document.activeElement;
  $('#receipt-view-title').textContent = record ? `發票照片｜${recordLabel(record.title)}` : '新發票照片';
  $('#receipt-view-error').hidden = true;
  photoViewerImage.classList.remove('zoomed');
  $('#receipt-zoom').setAttribute('aria-pressed', 'false');
  $('#receipt-zoom').textContent = '放大照片';
  if (localUrl) photoViewerImage.src = localUrl;
  else {
    photoViewerImage.removeAttribute('src');
    window.ledgerPhotoUrl(record).then((url) => { if (photoViewer.open) photoViewerImage.src = url; })
      .catch(() => { $('#receipt-view-error').hidden = false; });
  }
  photoViewer.showModal();
}

async function confirmReceiptDraft(draft, previous) {
  if (draft.invoice && !/^[A-Z]{2}\d{8}$/.test(draft.invoice)) {
    fields.invoice.setCustomValidity('請輸入兩個英文字母與八個數字。');
    fields.invoice.reportValidity();
    return false;
  }
  if (draft.type !== 'expense' || (previous?.type === draft.type && previous.date === draft.date && previous.amount === draft.amount && previous.invoice === draft.invoice)) return true;
  const records = await request('/api/records');
  savedRecords = records;
  const matches = matchingReceipts(draft, records);
  showReceiptMatches(matches);
  if (!matches.length) return true;
  const error = $('#editor-error');
  if (matches.some(({ exact }) => exact)) {
    error.textContent = '這張發票已入帳。請使用比對結果裡的「沿用原帳目」。';
    error.hidden = false;
    $('#receipt-matches').scrollIntoView({ block: 'nearest' });
    return false;
  }
  const key = JSON.stringify([draft.date, draft.amount, draft.title, draft.invoice, matches.map(({ record }) => record.id).sort()]);
  if (acceptedMatchKey === key) return true;
  acceptedMatchKey = key;
  $('#save-record').textContent = '確認另存';
  error.textContent = '請先核對上方記錄。如果是另一筆支出，按「確認另存」。';
  error.hidden = false;
  $('#receipt-matches').scrollIntoView({ block: 'nearest' });
  return false;
}

async function changeReceiptPhoto(record, file, remove = false) {
  if (!file && !remove) return record;
  return readApiResponse(await fetch(`/api/records/${record.id}/photo`, {
    method: file ? 'PUT' : 'DELETE', body: file, headers: { 'x-ledger-revision': String(record.revision) },
    signal: AbortSignal.timeout(25000), cache: 'no-store',
  }));
}

function updateReceiptPhoto(record) {
  return changeReceiptPhoto(record, fields.photo.files[0], fields.removePhoto.checked);
}

async function attachInvoiceToOriginal(record, invoice) {
  if (!invoice || record.invoice || !/^[A-Z]{2}\d{8}$/.test(invoice)) return record;
  return request(`/api/records/${record.id}`, 'PUT', { ...record, invoice });
}

$('#close-receipt-view').addEventListener('click', () => photoViewer.close());
photoViewer.addEventListener('close', () => {
  photoViewerImage.removeAttribute('src');
  if (receiptViewerFocus?.isConnected) receiptViewerFocus.focus();
});
photoViewerImage.addEventListener('error', () => { if (photoViewer.open) $('#receipt-view-error').hidden = false; });
$('#receipt-zoom').addEventListener('click', (event) => {
  const zoomed = photoViewerImage.classList.toggle('zoomed');
  event.currentTarget.setAttribute('aria-pressed', String(zoomed));
  event.currentTarget.textContent = zoomed ? '縮回照片' : '放大照片';
});
$('#editor-old-photo').addEventListener('click', () => { if (editingRecord?.photo) openReceiptPhoto(editingRecord); });
$('#editor-new-photo').addEventListener('click', () => { if (draftPhotoUrl) openReceiptPhoto(null, draftPhotoUrl); });
fields.photo.addEventListener('change', selectReceiptPhoto);
fields.removePhoto.addEventListener('change', () => {
  if (fields.removePhoto.checked) { fields.photo.value = ''; clearDraftPhoto(); }
});
fields.invoice.addEventListener('input', () => fields.invoice.setCustomValidity(''));
form.addEventListener('input', (event) => {
  if (['title', 'date', 'amount', 'invoice', 'type'].includes(event.target.name)) resetReceiptConfirmation();
});
$('#receipt-match-list').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-receipt-action]');
  const original = savedRecords.find(({ id }) => id === button?.dataset.record);
  if (!original) return;
  if (button.dataset.receiptAction === 'photo') { openReceiptPhoto(original); return; }
  if (button.dataset.receiptAction === 'delete') { openDeletion(original, button); return; }
  if (editingRecord) { openEditor(original); return; }
  button.disabled = true;
  $('#save-record').disabled = true;
  try {
    const file = fields.photo.files[0];
    let saved = await attachInvoiceToOriginal(original, normalizedInvoice(fields.invoice.value));
    rememberRecord(saved);
    if (file && !saved.photo) saved = await changeReceiptPhoto(saved, file);
    rememberRecord(saved);
    editor.close();
    render();
    toast(file && !original.photo ? '照片已附到原帳目' : '已沿用原帳目');
  } catch (error) {
    const output = $('#editor-error');
    output.textContent = message(error);
    output.hidden = false;
    void refreshRecords().then(showReceiptMatches);
  } finally {
    button.disabled = false;
    $('#save-record').disabled = false;
  }
});
