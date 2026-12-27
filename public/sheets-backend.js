'use strict';
// The ledger's data layer on Google Sheets + Drive. It answers the same /api/... requests the old
// Cloudflare Worker served, so app.js, project-import.js and receipts.js keep working unchanged.
// Sheet "記帳" tabs: 帳目 (records), 專案 (projects), 已忽略發票 (ignored invoices). Photos: folder 收據照片.
(() => {
  const config = window.SITE_CONFIG;
  const expenseCategories = new Set(['餐飲', '交通', '購物', '娛樂', '居住', '醫療', '教育', '其他']);
  const incomeCategories = new Set(['薪資', '獎金', '投資', '其他']);
  const people = new Set(['self', 'wife']);
  const builtInProject = { id: 'honeymoon', name: '蜜月' };
  const columns = ['id', 'title', 'type', 'category', 'amount', 'date', 'person', 'project', 'invoice_number', 'receipt_photo', 'created_order', 'revision'];
  const TAB = { records: '帳目', projects: '專案', ignored: '已忽略發票' };
  const photoLimit = 8 * 1024 * 1024;
  const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
  let place = null;

  class ApiError extends Error {
    constructor(status, message, extra = {}) { super(message); Object.assign(this, { status, ...extra }); }
  }

  async function locate() {
    if (place) return place;
    const folder = await GDrive.resolveFolder([config.driveRoot, config.driveFolder]);
    const [sheet, receipts] = await Promise.all([
      GDrive.findChild(folder.id, config.spreadsheetName, 'application/vnd.google-apps.spreadsheet'),
      GDrive.findChild(folder.id, config.receiptsFolder, GDrive.FOLDER),
    ]);
    const meta = await GDrive.api(SHEETS + sheet.id + '?fields=sheets.properties(sheetId,title)');
    const sheetIds = Object.fromEntries(meta.sheets.map(({ properties }) => [properties.title, properties.sheetId]));
    for (const title of Object.values(TAB)) if (!(title in sheetIds)) throw new ApiError(503, '試算表「' + config.spreadsheetName + '」缺少「' + title + '」分頁。');
    place = { spreadsheetId: sheet.id, receiptsFolderId: receipts.id, sheetIds };
    return place;
  }

  const range = (tab, cells) => encodeURIComponent("'" + tab + "'!" + cells);

  async function readTab(tab, cells) {
    const { spreadsheetId } = await locate();
    const data = await GDrive.api(SHEETS + spreadsheetId + '/values/' + range(tab, cells) + '?valueRenderOption=UNFORMATTED_VALUE');
    return data.values || [];
  }

  async function writeRow(tab, row, values) {
    const { spreadsheetId } = await locate();
    const end = String.fromCharCode(64 + values.length);
    await GDrive.api(SHEETS + spreadsheetId + '/values/' + range(tab, 'A' + row + ':' + end + row) + '?valueInputOption=RAW', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ values: [values] }),
    });
  }

  async function appendRows(tab, rows) {
    if (!rows.length) return;
    const { spreadsheetId } = await locate();
    await GDrive.api(SHEETS + spreadsheetId + '/values/' + range(tab, 'A1') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ values: rows }),
    });
  }

  async function deleteRow(tab, row) {
    const { spreadsheetId, sheetIds } = await locate();
    await GDrive.api(SHEETS + spreadsheetId + ':batchUpdate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{ deleteDimension: { range: { sheetId: sheetIds[tab], dimension: 'ROWS', startIndex: row - 1, endIndex: row } } }] }),
    });
  }

  // Dates typed by hand in Sheets arrive as serial numbers; the ledger stores YYYY-MM-DD text.
  function dateText(value) {
    if (typeof value === 'number') return new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000).toISOString().slice(0, 10);
    return String(value ?? '').trim();
  }
  const orNull = (value) => (value === '' || value == null ? null : String(value));
  // Keep real line breaks from the sheet; only normalize Windows/Mac newlines so later writes stay stable.
  const sheetTitle = (value) => String(value ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const normalizeTitle = (value) => sheetTitle(value).trim();

  function fromRow(values, row) {
    const cell = Object.fromEntries(columns.map((name, index) => [name, values[index] ?? '']));
    if (!cell.id) return null;
    return {
      row,
      id: String(cell.id), title: sheetTitle(cell.title), type: String(cell.type), category: String(cell.category),
      amount: Number(cell.amount), date: dateText(cell.date), person: orNull(cell.person), project: orNull(cell.project),
      invoice: orNull(cell.invoice_number), photo: orNull(cell.receipt_photo),
      order: Number(cell.created_order) || 0, revision: Number(cell.revision) || 1,
    };
  }

  const toRow = (record) => [record.id, record.title, record.type, record.category, record.amount, record.date, record.person ?? '',
    record.project ?? '', record.invoice ?? '', record.photo ?? '', record.order, record.revision];

  const publicRecord = ({ row, ...record }) => record;

  async function readRecords() {
    return (await readTab(TAB.records, 'A2:L')).map((values, index) => fromRow(values, index + 2)).filter(Boolean);
  }

  async function readProjects() {
    return (await readTab(TAB.projects, 'A2:B')).filter(([id, name]) => id && name).map(([id, name]) => ({ id: String(id), name: String(name) }));
  }

  function validId(id) {
    return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
  }

  function validRecord(record, isImport = false) {
    if (!record || !validId(record.id)) return false;
    const { type, title, category, amount, date, person, project, invoice, order } = record;
    if (type !== 'expense' && type !== 'income') return false;
    const categories = type === 'expense' ? expenseCategories : incomeCategories;
    if (typeof title !== 'string' || !normalizeTitle(title) || normalizeTitle(title).length > 1000 || !categories.has(category)) return false;
    if (!Number.isInteger(amount) || amount < 1 || amount > 999999999) return false;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return false;
    if (!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) return false;
    if (!people.has(person) && !(isImport && person == null)) return false;
    if (project != null && !validId(project)) return false;
    if (invoice != null && (type !== 'expense' || typeof invoice !== 'string' || !/^[A-Z]{2}\d{8}$/.test(invoice))) return false;
    return !isImport || (Number.isSafeInteger(order) && order >= 0);
  }

  function sortRecords(records) {
    return records.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.order - a.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
  }

  async function projectsExist(ids) {
    const custom = [...new Set(ids.filter((id) => id && id !== builtInProject.id))];
    if (!custom.length) return true;
    const known = new Set((await readProjects()).map(({ id }) => id));
    return custom.every((id) => known.has(id));
  }

  function invoiceConflict(records, date, invoice, id) {
    if (!invoice) return;
    const match = records.find((record) => record.date === date && record.invoice === invoice && record.id !== id);
    if (match) throw new ApiError(409, '帳本已經有同一天、同號碼的發票。請查看原帳目。', { duplicateId: match.id });
  }

  const stale = () => new ApiError(409, '這筆記錄已在另一台裝置更新或刪除，請關閉視窗並重新開啟記錄。');

  async function createRecord(data) {
    if (!validRecord(data)) throw new ApiError(400, '請檢查項目、日期、金額、分類與記帳人。');
    const { title, type, category, amount, date, person, project = null, invoice = null } = data;
    if (!await projectsExist([project])) throw new ApiError(400, '找不到所選專案，請重新選擇。');
    const records = await readRecords();
    const existing = records.find((record) => record.id === data.id);
    if (existing) {
      const same = existing.title === normalizeTitle(title) && existing.type === type && existing.category === category && existing.amount === amount &&
        existing.date === date && existing.person === person && existing.project === project && existing.invoice === invoice;
      if (same) return { status: 201, data: publicRecord(existing) };
      invoiceConflict(records, date, invoice, data.id);
      throw new ApiError(409, '這個新增操作已處理。請重新開啟新增視窗。');
    }
    invoiceConflict(records, date, invoice, data.id);
    const record = { id: data.id, title: normalizeTitle(title), type, category, amount, date, person, project, invoice, photo: null, order: Date.now(), revision: 1 };
    await appendRows(TAB.records, [toRow(record)]);
    return { status: 201, data: record };
  }

  async function currentRow(id, revision) {
    const records = await readRecords();
    return { records, record: records.find((record) => record.id === id && record.revision === revision) };
  }

  async function updateRecord(id, data) {
    if (!validId(id) || !Number.isSafeInteger(data?.revision) || data.revision < 1) throw new ApiError(400, '記錄版本有誤，請重新載入。');
    if (!validRecord(data) || id !== data.id) throw new ApiError(400, '請檢查項目、日期、金額、分類與記帳人。');
    const { title, type, category, amount, date, person, project, revision } = data;
    if (!await projectsExist([project])) throw new ApiError(400, '找不到所選專案，請重新選擇。');
    const { records, record } = await currentRow(id, revision);
    const invoice = type === 'expense' ? (Object.hasOwn(data, 'invoice') ? data.invoice : record?.invoice) ?? null : null;
    invoiceConflict(records, date, invoice, id);
    if (!record) throw stale();
    const updated = {
      ...record, title: normalizeTitle(title), type, category, amount, date, person,
      project: Object.hasOwn(data, 'project') ? project ?? null : record.project, invoice, revision: record.revision + 1,
    };
    await writeRow(TAB.records, record.row, toRow(updated));
    return { status: 200, data: publicRecord(updated) };
  }

  // Re-reads the row right before deleting it, so a row that moved is not removed by mistake.
  async function removeRow(record) {
    const [values] = await readTab(TAB.records, 'A' + record.row + ':L' + record.row);
    const check = values && fromRow(values, record.row);
    if (!check || check.id !== record.id || check.revision !== record.revision) throw stale();
    await deleteRow(TAB.records, record.row);
  }

  async function discardPhoto(fileId) {
    if (!fileId) return;
    try { await GDrive.trashFile(fileId); } catch { /* Only the owner can trash it; the ledger no longer links to it. */ }
  }

  async function deleteRecord(id, data) {
    if (!validId(id) || !Number.isSafeInteger(data?.revision) || data.revision < 1) throw new ApiError(400, '記錄版本有誤，請重新載入。');
    const { record } = await currentRow(id, data.revision);
    if (!record) throw stale();
    if (record.invoice) {
      const ignored = await readTab(TAB.ignored, 'A2:B');
      if (!ignored.some(([date, invoice]) => dateText(date) === record.date && invoice === record.invoice)) await appendRows(TAB.ignored, [[record.date, record.invoice]]);
    }
    await removeRow(record);
    await discardPhoto(record.photo);
    return { status: 200, data: { id } };
  }

  async function listProjects() {
    const projects = (await readProjects()).sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
    return { status: 200, data: [builtInProject, ...projects] };
  }

  async function createProject(data) {
    const name = typeof data?.name === 'string' ? data.name.normalize('NFC').trim() : '';
    if (!name || name.length > 40 || /[\p{Cc}]/u.test(name)) throw new ApiError(400, '請輸入 1 至 40 個字元的專案名稱。');
    if (name === builtInProject.name) return { status: 200, data: builtInProject };
    const existing = (await readProjects()).find((project) => project.name.toLowerCase() === name.toLowerCase());
    if (existing) return { status: 200, data: existing };
    const project = { id: crypto.randomUUID(), name };
    await appendRows(TAB.projects, [[project.id, project.name]]);
    return { status: 200, data: project };
  }

  async function importBackup(backup) {
    if (backup?.format !== 'daily-ledger-backup-v1' || !Array.isArray(backup.records) || backup.records.length < 1 || backup.records.length > 10000 || !backup.records.every((record) => validRecord(record, true))) {
      throw new ApiError(400, '請選擇由「日常帳本」下載的有效備份。每個備份最多 10,000 筆。');
    }
    if (!await projectsExist(backup.records.map(({ project }) => project))) throw new ApiError(400, '匯入資料包含這個帳本沒有的專案。');
    const records = await readRecords();
    const ids = new Set(records.map(({ id }) => id));
    const invoices = new Set(records.filter(({ invoice }) => invoice).map(({ date, invoice }) => date + '|' + invoice));
    const rows = [];
    for (const { id, title, type, category, amount, date, person, project, invoice, order } of backup.records) {
      const invoiceKey = invoice ? date + '|' + invoice : null;
      if (ids.has(id) || (invoiceKey && invoices.has(invoiceKey))) continue;
      ids.add(id);
      if (invoiceKey) invoices.add(invoiceKey);
      rows.push(toRow({ id, title: normalizeTitle(title), type, category, amount, date, person: person ?? null, project: project ?? null, invoice: invoice ?? null, photo: null, order, revision: 1 }));
    }
    await appendRows(TAB.records, rows);
    return { status: 200, data: { added: rows.length, skipped: backup.records.length - rows.length } };
  }

  function imageType(bytes) {
    const header = [...bytes.subarray(0, 12)];
    const matches = (values) => values.every((value, index) => header[index] === value);
    if (matches([255, 216, 255])) return 'image/jpeg';
    if (matches([137, 80, 78, 71, 13, 10, 26, 10])) return 'image/png';
    if (matches([82, 73, 70, 70]) && String.fromCharCode(...header.slice(8)) === 'WEBP') return 'image/webp';
    return null;
  }

  async function writePhoto(method, id, body, headers) {
    const revision = Number(headers.get('x-ledger-revision'));
    if (!Number.isSafeInteger(revision) || revision < 1) throw new ApiError(400, '記錄版本有誤，請重新開啟。');
    const { record } = await currentRow(id, revision);
    if (!record) throw new ApiError(409, '這筆記錄已在另一台裝置更新或刪除。請重新開啟記錄。');
    let photo = null;
    if (method === 'PUT') {
      if (!(body instanceof Blob) || body.size > photoLimit) throw new ApiError(413, '發票照片最大為 8 MB。');
      const type = imageType(new Uint8Array(await body.slice(0, 12).arrayBuffer()));
      if (!type) throw new ApiError(415, '請使用 JPG、PNG 或 WebP 照片。');
      const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type];
      const name = (record.date + '_' + record.title).replace(/[\\/:*?"<>|\p{Cc}]/gu, '_').slice(0, 60) + '_' + record.id + '.' + extension;
      const { receiptsFolderId } = await locate();
      photo = (await GDrive.uploadFile(receiptsFolderId, name, new Blob([body], { type }))).id;
    }
    const updated = { ...record, photo, revision: record.revision + 1 };
    try {
      const [values] = await readTab(TAB.records, 'A' + record.row + ':L' + record.row);
      const check = values && fromRow(values, record.row);
      if (!check || check.id !== record.id || check.revision !== record.revision) throw stale();
      await writeRow(TAB.records, record.row, toRow(updated));
    } catch (error) {
      await discardPhoto(photo);
      throw error;
    }
    await discardPhoto(record.photo);
    return { status: 200, data: publicRecord(updated) };
  }

  const photoUrls = new Map();
  async function photoUrl(record) {
    const current = (await readRecords()).find(({ id }) => id === record.id);
    if (!current?.photo) throw new ApiError(404, '這筆記錄沒有發票照片。');
    if (!photoUrls.has(current.photo)) photoUrls.set(current.photo, URL.createObjectURL(await GDrive.downloadBlob(current.photo)));
    return photoUrls.get(current.photo);
  }

  async function handle(method, path, body, headers) {
    const recordId = path.match(/^\/api\/records\/([a-zA-Z0-9_-]{1,80})$/)?.[1];
    const photoRecordId = path.match(/^\/api\/records\/([a-zA-Z0-9_-]{1,80})\/photo$/)?.[1];
    if (method === 'GET' && path === '/api/records') return { status: 200, data: sortRecords(await readRecords()).map(publicRecord) };
    if (method === 'GET' && path === '/api/projects') return listProjects();
    if (path.startsWith('/api/invos')) throw new ApiError(501, '發票存摺匯入改由 Google Apps Script 排程處理，目前尚未設定。');
    if (photoRecordId && (method === 'PUT' || method === 'DELETE')) return writePhoto(method, photoRecordId, body, headers);
    const json = () => { try { return typeof body === 'string' ? JSON.parse(body) : body; } catch { throw new ApiError(400, '資料格式有誤。'); } };
    if (method === 'POST' && path === '/api/import') {
      if (typeof body === 'string' && body.length > 1500000) throw new ApiError(413, '檔案或資料超過可匯入大小。');
      return importBackup(json());
    }
    if (method === 'POST' && path === '/api/projects') return createProject(json());
    if (method === 'POST' && path === '/api/records') return createRecord(json());
    if (recordId && method === 'PUT') return updateRecord(recordId, json());
    if (recordId && method === 'DELETE') return deleteRecord(recordId, json());
    throw new ApiError(404, '找不到這個頁面。');
  }

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const path = typeof input === 'string' && input.startsWith('/api/') ? input.split('?')[0] : null;
    if (!path) return nativeFetch(input, init);
    try {
      const { status, data } = await handle((init.method || 'GET').toUpperCase(), path, init.body, new Headers(init.headers));
      return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      const status = error instanceof ApiError || error.auth ? error.status : 503;
      const message = error instanceof ApiError || error.auth ? error.message : '目前無法讀寫 Google 試算表：' + (error.message || '請稍後再試。');
      return Response.json({ error: message, duplicateId: error.duplicateId }, { status });
    }
  };
  window.ledgerPhotoUrl = photoUrl;

  // Loads the ledger UI only after a successful, allow-listed Google sign-in.
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('無法載入 ' + src));
      document.body.append(script);
    });
  }

  GDrive.start('日常帳本', async () => {
    await locate();
    for (const src of ['ledger-title.js', 'app.js', 'project-import.js', 'receipts.js']) await loadScript(src);
  });
})();
