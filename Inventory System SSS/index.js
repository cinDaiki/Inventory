/*
  script ng Inventory Dashboard.
  login check, records rendering, search/filter/pagination, import/export, at audit trail.
  localStorage = records/audit, sessionStorage = login session.
*/

(function () {
            var AUTH_KEY = 'sss_inventory_authed_v1';
            var USER_KEY = 'sss_inventory_user_v1';
            var RECORDS_KEY = 'sss_inventory_records_v1';
            var AUDIT_KEY = 'sss_inventory_audit_v1';
            var SEED_FLAG_KEY = 'sss_inventory_seed_davao_v1';
            var TOAST_KEY = 'sss_inventory_toast_v1';
            var CUSTOM_FIELDS_KEY = 'sss_inventory_custom_fields_v1';
            var CUSTOM_FIELDS_ADMIN_USERS = { 'admin': true, 'jhoanna': true };
            

            if (sessionStorage.getItem(AUTH_KEY) !== '1') {
                window.location.replace('login.html');
                return;
            }

            var user = sessionStorage.getItem(USER_KEY) || 'User';
            var userChip = document.getElementById('userChip');
            var logoutBtn = document.getElementById('logoutBtn');
            var toast = document.getElementById('toast');
            var search = document.getElementById('search');
            var deptFilter = document.getElementById('deptFilter');
            var costFilter = document.getElementById('costFilter');
            var resetFiltersBtn = document.getElementById('resetFiltersBtn');
            var table = document.getElementById('invTable');
            var tbody = document.getElementById('recordsBody');
            var pagination = document.getElementById('pagination');
            var exportFormat = document.getElementById('exportFormat');
            var exportBtn = document.getElementById('exportBtn');
            var clearRecordsBtn = document.getElementById('clearRecordsBtn');
            var emptyState = document.getElementById('emptyState');
            var noMatchState = document.getElementById('noMatchState');
            var tableWrap = document.getElementById('tableWrap');
            var totalAcqcstEl = document.getElementById('totalAcqcst');
            var totalAccdepEl = document.getElementById('totalAccdep');

            var importFile = document.getElementById('importFile');
            var parseImportBtn = document.getElementById('parseImportBtn');
            var importConfirmBtn = document.getElementById('importConfirmBtn');
            var downloadImportReportBtn = document.getElementById('downloadImportReportBtn');
            var importBody = document.getElementById('importBody');
            var importMapping = document.getElementById('importMapping');
            var importHint = document.getElementById('importHint');
            var importPreviewWrap = document.getElementById('importPreviewWrap');
            var importPreviewHead = document.getElementById('importPreviewHead');
            var importPreviewBody = document.getElementById('importPreviewBody');

            var PAGE_SIZE = 10;
            var PAGE_WINDOW_SIZE = 5;
            var SHOW_NO_LAST_NAME_LABEL = false;
            var NO_LAST_NAME_LABEL = 'No Last Name';
            var currentPage = 1;

            var AUDIT_PAGE_SIZE = 10;
            var auditCurrentPage = 1;

            var auditSearch = document.getElementById('auditSearch');
            var auditDateFrom = document.getElementById('auditDateFrom');
            var auditDateTo = document.getElementById('auditDateTo');
            var auditUserFilter = document.getElementById('auditUserFilter');
            var auditActionFilter = document.getElementById('auditActionFilter');
            var auditModuleFilter = document.getElementById('auditModuleFilter');
            var clearAuditBtn = document.getElementById('clearAuditBtn');
            var auditBody = document.getElementById('auditBody');
            var auditPagination = document.getElementById('auditPagination');
            var auditExportFormat = document.getElementById('auditExportFormat');
            var auditExportBtn = document.getElementById('auditExportBtn');

            var recordAuditModal = document.getElementById('recordAuditModal');
            var recordAuditCloseBtn = document.getElementById('recordAuditCloseBtn');
            var recordAuditSubtitle = document.getElementById('recordAuditSubtitle');
            var recordAuditSummary = document.getElementById('recordAuditSummary');
            var recordAuditNoChanges = document.getElementById('recordAuditNoChanges');
            var recordAuditChangesWrap = document.getElementById('recordAuditChangesWrap');
            var recordAuditChangesBody = document.getElementById('recordAuditChangesBody');

            var auditCache = [];
            var auditFilteredEntries = [];

            userChip.textContent = 'Signed in as ' + user;

            function isCustomFieldsAdmin() {
                return !!CUSTOM_FIELDS_ADMIN_USERS[String(user || '')];
            }

            function readCustomFields() {
                try {
                    var raw = localStorage.getItem(CUSTOM_FIELDS_KEY);
                    if (!raw) return [];
                    var data = JSON.parse(raw);
                    return Array.isArray(data) ? data : [];
                } catch (e) {
                    return [];
                }
            }

            function writeCustomFields(fields) {
                localStorage.setItem(CUSTOM_FIELDS_KEY, JSON.stringify(fields || []));
            }

            function normalizeCustomFieldName(value) {
                return normalizeHeader(value);
            }

            function customFieldsForUse() {
                var list = readCustomFields();
                list.sort(function (a, b) {
                    var an = String(a && a.name || '');
                    var bn = String(b && b.name || '');
                    return an.localeCompare(bn);
                });
                return list;
            }

            window.addEventListener('storage', function (e) {
                try {
                    if (!e) return;
                    if (String(e.key || '') !== String(CUSTOM_FIELDS_KEY)) return;
                    if (importBody && importBody.style.display !== 'none' && importState && importState.headers && importState.headers.length) {
                        importState.mapping = defaultMapping(importState.headers);
                        renderImportMapping(importState.headers);
                        readMappingFromUi();
                        var stats = validateImport();
                        renderImportPreview(stats);
                    }
                    var records = currentRecords();
                    renderRecords(records);
                    applyFilter(search.value);
                } catch (err) {
                }
            });

            function showToast(message) {
                if (!toast) return;
                toast.textContent = message;
                toast.classList.remove('is-hide');
                toast.style.display = 'block';
                setTimeout(function () {
                    toast.classList.add('is-show');
                }, 0);

                setTimeout(function () {
                    toast.classList.remove('is-show');
                    toast.classList.add('is-hide');
                    setTimeout(function () {
                        toast.style.display = 'none';
                    }, 220);
                }, 2500);
            }

            try {
                var rawToast = sessionStorage.getItem(TOAST_KEY);
                if (rawToast) {
                    sessionStorage.removeItem(TOAST_KEY);
                    var t = JSON.parse(rawToast);
                    if (t && t.message) showToast(String(t.message));
                }
            } catch (e) {
            }

            logoutBtn.addEventListener('click', function () {
                appendAudit({
                    action: 'logout',
                    module: 'auth',
                    user: user,
                    tsIso: new Date().toISOString(),
                    details: 'User signed out'
                });
                sessionStorage.removeItem(AUTH_KEY);
                sessionStorage.removeItem(USER_KEY);
                window.location.replace('login.html');
            });

            function normalize(value) {
                return (value || '').toLowerCase().trim();
            }

            function parseStatusSearch(query) {
                var q = normalize(query);
                var status = '';

                if (q.indexOf('no change') !== -1) {
                    status = 'no_change';
                    q = q.replace(/no\s+change/g, ' ');
                }

                if (q.indexOf('nochange') !== -1) {
                    status = 'no_change';
                    q = q.replace(/nochange/g, ' ');
                }

                if (q.indexOf('unchanged') !== -1) {
                    status = 'no_change';
                    q = q.replace(/unchanged/g, ' ');
                }

                if (q.indexOf('updated') !== -1) {
                    status = 'updated';
                    q = q.replace(/updated/g, ' ');
                }

                q = normalize(q.replace(/\s+/g, ' '));
                var tokens = q ? q.split(' ') : [];
                return { status: status, tokens: tokens };
            }

            function recordLabelFromRecord(rec) {
                var a = String(rec && rec.deptcd != null ? rec.deptcd : '').trim();
                var b = String(rec && rec.tmnum != null ? rec.tmnum : '').trim();
                if (!a && !b) return '';
                return a + ' / ' + b;
            }

            function findLatestUpdateAuditForRecordId(recordId) {
                if (!recordId) return null;
                var list = auditCache && auditCache.length ? auditCache : readAudit();
                var best = null;
                for (var i = 0; i < list.length; i++) {
                    var e = list[i] || {};
                    if (String(e.recordId || '') !== String(recordId)) continue;
                    if (normalize(e.action || '') !== 'update') continue;
                    if (!e.changes || !e.changes.length) continue;
                    if (!best) {
                        best = e;
                        continue;
                    }
                    var bt = Date.parse(best.tsIso || best.ts || '') || 0;
                    var et = Date.parse(e.tsIso || e.ts || '') || 0;
                    if (et > bt) best = e;
                }
                return best;
            }

            function findRecordById(recordId) {
                if (!recordId) return null;
                var list = currentRecords();
                for (var i = 0; i < list.length; i++) {
                    if (String(list[i] && list[i].id || '') === String(recordId)) return list[i];
                }
                return null;
            }

            function openRecordAuditModal(auditEntry, recordLabel, recordId) {
                if (!recordAuditModal) return;

                recordAuditModal.style.display = 'block';
                recordAuditModal.setAttribute('aria-hidden', 'false');

                if (recordAuditSubtitle) recordAuditSubtitle.textContent = recordLabel ? ('RECORD: ' + recordLabel) : '';

                var record = recordId ? findRecordById(recordId) : null;
                var customDefs = customFieldsForUse();
                var customValues = (record && record.custom && typeof record.custom === 'object') ? record.custom : {};
                var customLines = [];
                if (customDefs && customDefs.length) {
                    customLines.push('<div class="line"><span class="label">CUSTOM FIELDS:</span></div>');
                    for (var c = 0; c < customDefs.length; c++) {
                        var d = customDefs[c] || {};
                        var fid = String(d.id || '');
                        if (!fid) continue;
                        var v = customValues[fid];
                        var vs = v == null ? '' : String(v);
                        customLines.push('<div class="line"><span class="label">' + htmlEscape(String(d.name || '')) + ':</span> ' + htmlEscape(vs || '-') + '</div>');
                    }
                }

                if (!auditEntry) {
                    if (recordAuditSummary) {
                        var s = [];
                        if (recordLabel) s.push('<div class="line"><span class="label">RECORD:</span> ' + htmlEscape(recordLabel) + '</div>');
                        if (customLines.length) s = s.concat(customLines);
                        recordAuditSummary.innerHTML = s.join('');
                    }
                    if (recordAuditNoChanges) recordAuditNoChanges.style.display = 'block';
                    if (recordAuditChangesWrap) recordAuditChangesWrap.style.display = 'none';
                    if (recordAuditChangesBody) recordAuditChangesBody.innerHTML = '';
                    return;
                }

                var e = buildAuditEntry(auditEntry);
                var filteredChanges = [];
                if (e.changes && e.changes.length) {
                    for (var ci = 0; ci < e.changes.length; ci++) {
                        var ch0 = e.changes[ci] || {};
                        var ov0 = ch0.oldValue == null ? '' : String(ch0.oldValue);
                        var nv0 = ch0.newValue == null ? '' : String(ch0.newValue);
                        if (ov0 === nv0) continue;
                        filteredChanges.push(ch0);
                    }
                }

                var actionLabel = String(e.action || '').toUpperCase() + (filteredChanges.length ? ' – Changes' : '');
                var summaryLines = [];
                summaryLines.push('<div class="line"><span class="label">TIME:</span> ' + htmlEscape(e.tsPht || formatPht(e.tsIso)) + ' (PHT)</div>');
                summaryLines.push('<div class="line"><span class="label">USER:</span> ' + htmlEscape(e.user || '') + '</div>');
                summaryLines.push('<div class="line"><span class="label">ACTION:</span> ' + htmlEscape(actionLabel) + '</div>');
                summaryLines.push('<div class="line"><span class="label">MODULE:</span> ' + htmlEscape(e.module || '') + '</div>');
                summaryLines.push('<div class="line"><span class="label">RECORD:</span> ' + htmlEscape(recordLabel || e.recordLabel || e.recordId || '') + '</div>');
                summaryLines.push('<div class="line"><span class="label">DETAILS:</span> ' + htmlEscape(e.details || '') + '</div>');
                if (customLines.length) summaryLines = summaryLines.concat(customLines);
                if (recordAuditSummary) recordAuditSummary.innerHTML = summaryLines.join('');

                var hasChanges = filteredChanges.length > 0;
                if (recordAuditNoChanges) recordAuditNoChanges.style.display = hasChanges ? 'none' : 'block';
                if (recordAuditChangesWrap) recordAuditChangesWrap.style.display = hasChanges ? 'block' : 'none';
                if (recordAuditChangesBody) recordAuditChangesBody.innerHTML = '';

                if (hasChanges && recordAuditChangesBody) {
                    for (var i = 0; i < filteredChanges.length; i++) {
                        var ch = filteredChanges[i] || {};
                        var tr = document.createElement('tr');
                        var td1 = document.createElement('td');
                        td1.textContent = ch.field || '';
                        var td2 = document.createElement('td');
                        td2.textContent = ch.oldValue == null ? '' : String(ch.oldValue);
                        var td3 = document.createElement('td');
                        td3.textContent = ch.newValue == null ? '' : String(ch.newValue);
                        tr.appendChild(td1);
                        tr.appendChild(td2);
                        tr.appendChild(td3);
                        recordAuditChangesBody.appendChild(tr);
                    }
                }
            }

            function closeRecordAuditModal() {
                if (!recordAuditModal) return;
                recordAuditModal.style.display = 'none';
                recordAuditModal.setAttribute('aria-hidden', 'true');
            }

            function formatPht(iso) {
                try {
                    var d = iso ? new Date(iso) : new Date();
                    return new Intl.DateTimeFormat('en-PH', {
                        timeZone: 'Asia/Manila',
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                        hour12: true
                    }).format(d);
                } catch (e) {
                    return iso || new Date().toISOString();
                }
            }

            function phtDate(iso) {
                try {
                    var d = iso ? new Date(iso) : new Date();
                    var parts = new Intl.DateTimeFormat('en-CA', {
                        timeZone: 'Asia/Manila',
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit'
                    }).formatToParts(d);

                    var y = '';
                    var m = '';
                    var da = '';
                    for (var i = 0; i < parts.length; i++) {
                        if (parts[i].type === 'year') y = parts[i].value;
                        if (parts[i].type === 'month') m = parts[i].value;
                        if (parts[i].type === 'day') da = parts[i].value;
                    }
                    return y + '-' + m + '-' + da;
                } catch (e) {
                    return '';
                }
            }

            function normalizeAuditAction(action) {
                var a = normalize(action);
                if (a === 'export_audit') return 'export';
                if (a === 'clear_all') return 'clear';
                if (a === 'seed') return 'import';
                if (a === 'event') return 'system';
                if (a === 'clear') return 'clear';
                if (a === 'create') return 'create';
                if (a === 'update') return 'update';
                if (a === 'delete') return 'delete';
                if (a === 'import') return 'import';
                if (a === 'export') return 'export';
                if (a === 'login') return 'login';
                if (a === 'logout') return 'logout';
                return a || 'system';
            }

            function normalizeAuditModule(module) {
                var m = normalize(module);
                if (m === 'auth') return 'auth';
                if (m === 'records') return 'records';
                if (m === 'import') return 'import';
                if (m === 'audit') return 'audit';
                if (m === 'system') return 'system';
                return m || 'system';
            }

            function buildAuditEntry(entry) {
                var tsIso = entry.tsIso || entry.ts || new Date().toISOString();
                var action = normalizeAuditAction(entry.action);
                var module = normalizeAuditModule(entry.module);
                var userName = entry.user || user;
                var changes = Array.isArray(entry.changes) ? entry.changes : [];
                var id = entry.id || (Date.now() + '-' + Math.random().toString(16).slice(2));

                return {
                    id: id,
                    tsIso: tsIso,
                    tsPht: entry.tsPht || formatPht(tsIso),
                    datePht: entry.datePht || phtDate(tsIso),
                    user: userName,
                    action: action,
                    module: module,
                    recordId: entry.recordId || '',
                    recordLabel: entry.recordLabel || '',
                    changes: changes,
                    details: entry.details || ''
                };
            }

            function compareRecordsByLastName(a, b) {
                function isBlankKeyRecord(r) {
                    function isBlankText(v) {
                        return String(v == null ? '' : v).trim() === '';
                    }

                    function isZeroOrBlankNumber(v) {
                        var s = String(v == null ? '' : v).trim();
                        if (!s) return true;
                        var n = Number(s.replace(/,/g, ''));
                        return !isFinite(n) || n === 0;
                    }

                    if (!r) return true;

                    var blankTextFields =
                        isBlankText(r.deptcd) &&
                        isBlankText(r.deptbranch) &&
                        isBlankText(r.tmnum) &&
                        isBlankText(r.pronum) &&
                        isBlankText(r.acqdte) &&
                        isBlankText(r.usercd) &&
                        isBlankText(r.lastname) &&
                        isBlankText(r.firstname) &&
                        isBlankText(r.middlename);

                    if (!blankTextFields) return false;

                    return (
                        isZeroOrBlankNumber(r.acqcst) &&
                        isZeroOrBlankNumber(r.accdep) &&
                        isZeroOrBlankNumber(r.bvalue)
                    );
                }

                function classifyLastName(v) {
                    var raw = String(v == null ? '' : v).trim();
                    if (!raw) return { group: 1, key: '' };

                    var s = normalize(raw);
                    if (s === normalize(NO_LAST_NAME_LABEL)) return { group: 2, key: '' };
                    if (s === '#n/a' || s === 'n/a') return { group: 2, key: '' };

                    var lettersOnly = s.replace(/[^a-z]/g, '');
                    if (s.charAt(0) === '#' && lettersOnly === 'na') return { group: 2, key: '' };

                    var hasLetter = /[a-z]/i.test(raw);
                    if (!hasLetter) return { group: 2, key: '' };

                    return { group: 0, key: s };
                }

                var aBlank = isBlankKeyRecord(a);
                var bBlank = isBlankKeyRecord(b);
                if (aBlank !== bBlank) return aBlank ? 1 : -1;

                var aa = classifyLastName(a && a.lastname);
                var bb = classifyLastName(b && b.lastname);

                if (aa.group !== bb.group) return aa.group - bb.group;

                if (aa.group === 0) {
                    var c = aa.key.localeCompare(bb.key);
                    if (c !== 0) return c;
                }

                var af = normalize(a && a.firstname);
                var bf = normalize(b && b.firstname);
                var c0 = af.localeCompare(bf);
                if (c0 !== 0) return c0;

                var am = normalize(a && a.middlename);
                var bm = normalize(b && b.middlename);
                var c0m = am.localeCompare(bm);
                if (c0m !== 0) return c0m;

                var aid = String(a && a.id ? a.id : '');
                var bid = String(b && b.id ? b.id : '');
                return aid.localeCompare(bid);
            }

            function normalizeHeader(value) {
                return String(value == null ? '' : value)
                    .toLowerCase()
                    .replace(/\s+/g, '')
                    .replace(/[^a-z0-9]/g, '');
            }

            function dateToTs(value) {
                var s = (value || '').trim();
                if (!s) return NaN;

                var m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
                if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));

                m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
                if (m) {
                    var a = Number(m[1]);
                    var b = Number(m[2]);
                    var y = Number(m[3]);

                    var month = a;
                    var day = b;

                    if (a > 12 && b <= 12) {
                        day = a;
                        month = b;
                    } else if (b > 12 && a <= 12) {
                        month = a;
                        day = b;
                    }

                    return Date.UTC(y, month - 1, day);
                }

                var parsed = Date.parse(s);
                if (!isFinite(parsed)) return NaN;
                var d = new Date(parsed);
                return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
            }

            function tsToIsoDate(ts) {
                if (!isFinite(ts)) return '';
                var d = new Date(ts);
                var yyyy = String(d.getUTCFullYear());
                var mm = String(d.getUTCMonth() + 1).padStart(2, '0');
                var dd = String(d.getUTCDate()).padStart(2, '0');
                return yyyy + '-' + mm + '-' + dd;
            }

            function normalizeNumber(value) {
                var s = (value == null ? '' : String(value)).trim();
                if (!s) return '';
                if (s.replace(/\s/g, '') === '-') return '';
                s = s.replace(/,/g, '');
                var n = Number(s);
                return isFinite(n) ? String(n) : '';
            }

            function normalizeDate(value) {
                var s = (value == null ? '' : String(value)).trim();
                if (!s) return '';
                if (s.replace(/\s/g, '') === '-') return '';
                var ts = dateToTs(s);
                return tsToIsoDate(ts);
            }

            function excelSerialToIso(serial) {
                if (!isFinite(serial)) return '';
                try {
                    if (window.XLSX && XLSX.SSF && XLSX.SSF.parse_date_code) {
                        var dc = XLSX.SSF.parse_date_code(serial);
                        if (dc && dc.y && dc.m && dc.d) {
                            var mm = String(dc.m).padStart(2, '0');
                            var dd = String(dc.d).padStart(2, '0');
                            return String(dc.y) + '-' + mm + '-' + dd;
                        }
                    }
                } catch (e) {
                }

                var base = Date.UTC(1899, 11, 30);
                var ts = base + Math.round(serial) * 86400000;
                return tsToIsoDate(ts);
            }

            function cellToText(cell, fieldKey) {
                if (cell == null) return '';
                if (cell instanceof Date) {
                    var y = cell.getFullYear();
                    var m = String(cell.getMonth() + 1).padStart(2, '0');
                    var d = String(cell.getDate()).padStart(2, '0');
                    return String(y) + '-' + m + '-' + d;
                }
                if (typeof cell === 'number') {
                    if (fieldKey === 'acqdte') return excelSerialToIso(cell);
                    return String(cell);
                }
                return String(cell);
            }

            function setImportHint(message) {
                if (!importHint) return;
                importHint.textContent = message || '';
            }

            if (recordAuditModal) {
                recordAuditModal.addEventListener('click', function (e) {
                    var t = e.target;
                    if (!t) return;
                    if (t.matches('[data-action="close-record-audit"]')) {
                        closeRecordAuditModal();
                    }
                });
            }

            if (recordAuditCloseBtn) {
                recordAuditCloseBtn.addEventListener('click', function () {
                    closeRecordAuditModal();
                });
            }

            document.addEventListener('keydown', function (e) {
                if (!recordAuditModal) return;
                if (recordAuditModal.style.display === 'none') return;
                if (e.key === 'Escape') {
                    closeRecordAuditModal();
                }
            });

            function stringifyChanges(changes) {
                if (!changes || !changes.length) return '';
                var parts = [];
                for (var i = 0; i < changes.length; i++) {
                    var c = changes[i] || {};
                    var field = c.field || '';
                    var ov = c.oldValue == null ? '' : String(c.oldValue);
                    var nv = c.newValue == null ? '' : String(c.newValue);
                    parts.push(field + ': ' + ov + ' -> ' + nv);
                }
                return parts.join(' | ');
            }

            function getAuditExportSnapshot() {
                return auditFilteredEntries.slice();
            }

            function exportAuditToDelimited(format, entries) {
                var delimiter = format === 'tsv' ? '\t' : ',';
                var extension = format === 'tsv' ? 'tsv' : 'csv';

                var headers = ['TIME (PHT)', 'USER', 'ACTION', 'MODULE', 'RECORD', 'DETAILS', 'CHANGES'];
                var lines = [];
                lines.push(headers.map(function (h) { return escapeDelimited(excelSafeText(h), delimiter); }).join(delimiter));

                for (var i = 0; i < entries.length; i++) {
                    var e = entries[i] || {};
                    var out = [];
                    out.push(escapeDelimited(excelSafeText(e.tsPht || formatPht(e.tsIso)), delimiter));
                    out.push(escapeDelimited(excelSafeText(e.user || ''), delimiter));
                    out.push(escapeDelimited(excelSafeText(e.action || ''), delimiter));
                    out.push(escapeDelimited(excelSafeText(e.module || ''), delimiter));
                    out.push(escapeDelimited(excelSafeText(e.recordLabel || e.recordId || ''), delimiter));
                    out.push(escapeDelimited(excelSafeText(e.details || ''), delimiter));
                    out.push(escapeDelimited(excelSafeText(stringifyChanges(e.changes || [])), delimiter));
                    lines.push(out.join(delimiter));
                }

                var content = '\ufeff' + lines.join('\r\n');
                var mime = format === 'tsv' ? 'text/tab-separated-values;charset=utf-8;' : 'text/csv;charset=utf-8;';
                var blob = new Blob([content], { type: mime });
                var url = URL.createObjectURL(blob);

                var d = new Date();
                var yyyy = String(d.getFullYear());
                var mm = String(d.getMonth() + 1).padStart(2, '0');
                var dd = String(d.getDate()).padStart(2, '0');
                var filename = 'sss-audit-trail-' + yyyy + '-' + mm + '-' + dd + '.' + extension;

                var a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () {
                    URL.revokeObjectURL(url);
                }, 0);
            }

            function exportAuditToSpreadsheetXml(entries) {
                var headers = ['TIME (PHT)', 'USER', 'ACTION', 'MODULE', 'RECORD', 'DETAILS', 'CHANGES'];

                var parts = [];
                parts.push('<?xml version="1.0" encoding="UTF-8"?>');
                parts.push('<?mso-application progid="Excel.Sheet"?>');
                parts.push('<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" xmlns:html="http://www.w3.org/TR/REC-html40">');
                parts.push('<Worksheet ss:Name="Audit">');
                parts.push('<Table>');

                parts.push('<Row>');
                for (var h = 0; h < headers.length; h++) {
                    parts.push('<Cell><Data ss:Type="String">' + xmlEscape(headers[h]) + '</Data></Cell>');
                }
                parts.push('</Row>');

                for (var i = 0; i < entries.length; i++) {
                    var e = entries[i] || {};
                    var row = [
                        e.tsPht || formatPht(e.tsIso),
                        e.user || '',
                        e.action || '',
                        e.module || '',
                        e.recordLabel || e.recordId || '',
                        e.details || '',
                        stringifyChanges(e.changes || [])
                    ];
                    parts.push('<Row>');
                    for (var c = 0; c < row.length; c++) {
                        parts.push('<Cell><Data ss:Type="String">' + xmlEscape(excelSafeText(row[c] || '')) + '</Data></Cell>');
                    }
                    parts.push('</Row>');
                }

                parts.push('</Table>');
                parts.push('</Worksheet>');
                parts.push('</Workbook>');

                var xml = parts.join('');
                var blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
                var url = URL.createObjectURL(blob);

                var d = new Date();
                var yyyy = String(d.getFullYear());
                var mm = String(d.getMonth() + 1).padStart(2, '0');
                var dd = String(d.getDate()).padStart(2, '0');
                var filename = 'sss-audit-trail-' + yyyy + '-' + mm + '-' + dd + '.xml';

                var a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () {
                    URL.revokeObjectURL(url);
                }, 0);
            }

            function exportAuditToPdf(entries) {
                var now = new Date();
                var yyyy = String(now.getFullYear());
                var mm = String(now.getMonth() + 1).padStart(2, '0');
                var dd = String(now.getDate()).padStart(2, '0');
                var dateStr = yyyy + '-' + mm + '-' + dd;

                var ths = ['TIME (PHT)', 'USER', 'ACTION', 'MODULE', 'RECORD', 'DETAILS', 'CHANGES'].map(function (h) {
                    return '<th>' + htmlEscape(h) + '</th>';
                });

                var bodyRowsHtml = [];
                for (var i = 0; i < entries.length; i++) {
                    var e = entries[i] || {};
                    var row = [
                        e.tsPht || formatPht(e.tsIso),
                        e.user || '',
                        e.action || '',
                        e.module || '',
                        e.recordLabel || e.recordId || '',
                        e.details || '',
                        stringifyChanges(e.changes || [])
                    ];
                    var tds = [];
                    for (var c = 0; c < row.length; c++) {
                        tds.push('<td>' + htmlEscape(row[c] || '') + '</td>');
                    }
                    bodyRowsHtml.push('<tr>' + tds.join('') + '</tr>');
                }

                var logoSrc = 'images/logo-v1.png';
                var reportHtml = '';
                reportHtml += '<!doctype html><html><head><meta charset="utf-8">';
                reportHtml += '<title>SSS Audit Trail - ' + htmlEscape(dateStr) + '</title>';
                reportHtml += '<style>';
                reportHtml += 'body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:24px;}';
                reportHtml += '.header{display:flex;align-items:center;gap:14px;margin-bottom:16px;}';
                reportHtml += '.header img{height:40px;width:auto;}';
                reportHtml += '.title{font-size:18px;font-weight:700;line-height:1.2;}';
                reportHtml += '.sub{font-size:12px;color:#475569;margin-top:2px;}';
                reportHtml += 'table{width:100%;border-collapse:collapse;font-size:11px;}';
                reportHtml += 'th,td{border:1px solid #cbd5e1;padding:6px 8px;vertical-align:top;}';
                reportHtml += 'th{background:#f1f5f9;font-weight:700;text-align:left;position:sticky;top:0;}';
                reportHtml += '@page{size:portrait;margin:12mm;}';
                reportHtml += '@media print{body{margin:0;} .no-print{display:none;}}';
                reportHtml += '</style>';
                reportHtml += '</head><body>';
                reportHtml += '<div class="header">';
                reportHtml += '<img src="' + htmlEscape(logoSrc) + '" alt="SSS">';
                reportHtml += '<div><div class="title">SSS Audit Trail</div><div class="sub">Export date: ' + htmlEscape(dateStr) + ' | Rows: ' + String(entries.length) + '</div></div>';
                reportHtml += '</div>';
                reportHtml += '<table><thead><tr>' + ths.join('') + '</tr></thead><tbody>' + bodyRowsHtml.join('') + '</tbody></table>';
                reportHtml += '<script>window.onload=function(){setTimeout(function(){window.print();},200);};<\/script>';
                reportHtml += '</body></html>';

                var win = window.open('', '_blank');
                if (!win) {
                    alert('Popup blocked. Please allow popups to export PDF.');
                    return;
                }
                win.document.open();
                win.document.write(reportHtml);
                win.document.close();
            }

            if (auditExportBtn) {
                auditExportBtn.addEventListener('click', function () {
                    var entries = getAuditExportSnapshot();
                    var format = auditExportFormat ? auditExportFormat.value : 'csv';

                    appendAudit({
                        action: 'export',
                        module: 'audit',
                        user: user,
                        tsIso: new Date().toISOString(),
                        details: 'Format: ' + String(format) + ' | Rows: ' + String(entries.length)
                    });

                    if (format === 'pdf') {
                        exportAuditToPdf(entries);
                    } else if (format === 'excel') {
                        exportAuditToSpreadsheetXml(entries);
                    } else {
                        exportAuditToDelimited('csv', entries);
                    }
                });
            }

            function readRecords() {
                try {
                    var raw = localStorage.getItem(RECORDS_KEY);
                    if (!raw) return [];
                    var data = JSON.parse(raw);
                    return Array.isArray(data) ? data : [];
                } catch (e) {
                    return [];
                }
            }

            function writeRecords(records) {
                localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
            }

            function readAudit() {
                try {
                    var raw = localStorage.getItem(AUDIT_KEY);
                    if (!raw) return [];
                    var data = JSON.parse(raw);
                    var list = Array.isArray(data) ? data : [];
                    var normalized = [];
                    for (var i = 0; i < list.length; i++) {
                        normalized.push(buildAuditEntry(list[i] || {}));
                    }
                    return normalized;
                } catch (e) {
                    return [];
                }
            }

            function writeAudit(entries) {
                localStorage.setItem(AUDIT_KEY, JSON.stringify(entries));
            }

            function appendAudit(entry) {
                var entries = auditCache.length ? auditCache.slice() : readAudit();
                var next = [buildAuditEntry(entry || {})];
                for (var i = 0; i < entries.length; i++) next.push(entries[i]);
                if (next.length > 2000) next.length = 2000;
                auditCache = next;
                writeAudit(next);
                auditCurrentPage = 1;
                applyAuditFilters();
            }

            function formatMoney(value) {
                var s = value == null ? '' : String(value).trim();
                if (!s) return '0.00';
                if (s.replace(/\s/g, '') === '-') return '0.00';
                s = s.replace(/,/g, '');
                var num = Number(s);
                if (!isFinite(num)) return '0.00';
                return num.toFixed(2);
            }

            function toNumber(value) {
                var s = (value == null ? '' : String(value)).trim();
                if (!s) return 0;
                if (s.replace(/\s/g, '') === '-') return 0;
                s = s.replace(/,/g, '');
                var n = Number(s);
                return isFinite(n) ? n : 0;
            }

            function costBucket(record) {
                var acqcstRaw = record && record.acqcst != null ? String(record.acqcst).trim() : '';
                var accdepRaw = record && record.accdep != null ? String(record.accdep).trim() : '';
                var maxValue = Math.max(toNumber(acqcstRaw), toNumber(accdepRaw));
                if (maxValue >= 50000) return 'capex';
                if (maxValue > 5000) return 'semi_high';
                return 'semi_low';
            }

            function formatTotal(value) {
                var n = Number(value);
                if (!isFinite(n)) n = 0;
                try {
                    return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                } catch (e) {
                    return n.toFixed(2);
                }
            }

            function updateTotals(records) {
                var totalAcqcst = 0;
                var totalAccdep = 0;

                for (var i = 0; i < records.length; i++) {
                    totalAcqcst += toNumber(records[i].acqcst);
                    totalAccdep += toNumber(records[i].accdep);
                }

                if (totalAcqcstEl) totalAcqcstEl.textContent = formatTotal(totalAcqcst);
                if (totalAccdepEl) totalAccdepEl.textContent = formatTotal(totalAccdep);
            }

            var importState = {
                headers: [],
                rows: [],
                mapping: {},
                validRecords: [],
                failures: [],
                blocked: false,
                blockedReasons: [],
                reportCsv: '',
                sourceFileName: ''
            };

            var IMPORT_FIELDS = [
                { key: 'deptcd', label: 'DEPTCD' },
                { key: 'deptbranch', label: 'DEPT/BRANCH' },
                { key: 'tmnum', label: 'TMNUM' },
                { key: 'description', label: 'DESCRIPTION' },
                { key: 'sernum', label: 'SERNUM' },
                { key: 'oldppronum', label: 'OLD PPRONUM' },
                { key: 'pronum', label: 'PRONUM' },
                { key: 'acqdte', label: 'ACQDTE' },
                { key: 'acqcst', label: 'ACQCST' },
                { key: 'accdep', label: 'ACCDEP' },
                { key: 'bvalue', label: 'BVALUE' },
                { key: 'usercd', label: 'USERCD' },
                { key: 'lastname', label: 'LAST NAME' },
                { key: 'firstname', label: 'FIRST NAME' },
                { key: 'middlename', label: 'MIDDLE NAME' }
            ];

            function sanitizeRecord(rec) {
                var out = {};
                if (rec && rec.id != null && String(rec.id) !== '') {
                    out.id = rec.id;
                } else {
                    out.id = Date.now() + '-' + Math.random().toString(16).slice(2);
                }

                for (var i = 0; i < IMPORT_FIELDS.length; i++) {
                    var k = IMPORT_FIELDS[i].key;
                    if (!rec) continue;
                    if (rec[k] == null) continue;
                    out[k] = rec[k];
                }

                var defs = customFieldsForUse();
                var srcCustom = (rec && rec.custom && typeof rec.custom === 'object') ? rec.custom : {};
                var nextCustom = {};
                for (var ci = 0; ci < defs.length; ci++) {
                    var fid = String(defs[ci] && defs[ci].id ? defs[ci].id : '');
                    if (!fid) continue;
                    if (srcCustom && srcCustom[fid] != null) nextCustom[fid] = srcCustom[fid];
                }
                out.custom = nextCustom;
                return out;
            }

            function sanitizeRecords(list) {
                var out = [];
                for (var i = 0; i < (list || []).length; i++) {
                    out.push(sanitizeRecord(list[i] || {}));
                }
                return out;
            }

            function labelForImportKey(key) {
                if (String(key || '').indexOf('custom:') === 0) {
                    var fid = String(key || '').slice('custom:'.length);
                    var defs = customFieldsForUse();
                    for (var ci = 0; ci < defs.length; ci++) {
                        if (String(defs[ci] && defs[ci].id || '') === fid) return String(defs[ci].name || fid);
                    }
                    return fid;
                }
                for (var i = 0; i < IMPORT_FIELDS.length; i++) {
                    if (IMPORT_FIELDS[i].key === key) return IMPORT_FIELDS[i].label;
                }
                return key;
            }

            function customImportFields() {
                var defs = customFieldsForUse();
                var out = [];
                for (var i = 0; i < defs.length; i++) {
                    var d = defs[i] || {};
                    var fid = String(d.id || '');
                    if (!fid) continue;
                    out.push({
                        key: 'custom:' + fid,
                        id: fid,
                        label: String(d.name || '').trim(),
                        type: String(d.type || 'text'),
                        required: !!d.required
                    });
                }
                return out;
            }

            function cellToTextForImportTarget(cell, targetType) {
                if (cell == null) return '';
                if (cell instanceof Date) {
                    var y = cell.getFullYear();
                    var m = String(cell.getMonth() + 1).padStart(2, '0');
                    var d = String(cell.getDate()).padStart(2, '0');
                    return String(y) + '-' + m + '-' + d;
                }
                if (typeof cell === 'number') {
                    if (targetType === 'date') return excelSerialToIso(cell);
                    return String(cell);
                }
                return String(cell);
            }

            function defaultMapping(headers) {
                var normalizedToIndex = {};
                for (var i = 0; i < headers.length; i++) {
                    var n = normalizeHeader(headers[i]);
                    if (!n) continue;
                    if (normalizedToIndex[n] == null) normalizedToIndex[n] = i;
                }

                function pick(key, candidates) {
                    for (var j = 0; j < candidates.length; j++) {
                        var c = normalizeHeader(candidates[j]);
                        if (normalizedToIndex[c] != null) return normalizedToIndex[c];
                    }
                    return '';
                }

                var map = {};
                map.deptcd = pick('deptcd', ['deptcd', 'dept', 'departmentcode']);
                map.deptbranch = pick('deptbranch', ['dept/branch', 'deptbranch', 'departmentbranch', 'branch']);
                map.tmnum = pick('tmnum', ['tmnum', 'tm', 'transactionnumber', 'transactionno']);
                map.description = pick('description', ['description', 'desc', 'itemdescription']);
                map.sernum = pick('sernum', ['sernum', 'serialnumber', 'serial']);
                map.oldppronum = pick('oldppronum', ['oldppronum', 'oldpprono', 'oldpronum', 'oldpo']);
                map.pronum = pick('pronum', ['pronum', 'pro', 'po', 'purchaseordernumber', 'purchaseorder']);
                map.acqdte = pick('acqdte', ['acqdte', 'acquisitiondate', 'dateacquired']);
                map.acqcst = pick('acqcst', ['acqcst', 'acquisitioncost', 'cost']);
                map.accdep = pick('accdep', ['accdep', 'accountdeposit', 'deposit']);
                map.bvalue = pick('bvalue', ['bvalue', 'bookvalue']);
                map.usercd = pick('usercd', ['usercd', 'usercode']);
                map.lastname = pick('lastname', ['lastname', 'last', 'surname']);
                map.firstname = pick('firstname', ['firstname', 'first', 'givenname']);
                map.middlename = pick('middlename', ['middlename', 'middle', 'mi']);

                var customDefs = customImportFields();
                for (var cf = 0; cf < customDefs.length; cf++) {
                    var c = customDefs[cf] || {};
                    var key = String(c.key || '');
                    if (!key) continue;
                    var name = String(c.label || '').trim();
                    var nc = normalizeHeader(name);
                    if (nc && normalizedToIndex[nc] != null) {
                        map[key] = normalizedToIndex[nc];
                    } else {
                        map[key] = '';
                    }
                }
                return map;
            }

            function renderImportMapping(headers) {
                if (!importMapping) return;

                importMapping.innerHTML = '';

                function renderSectionTitle(text) {
                    var title = document.createElement('div');
                    title.className = 'field field-span-2';
                    var strong = document.createElement('div');
                    strong.style.fontWeight = '900';
                    strong.textContent = text;
                    title.appendChild(strong);
                    importMapping.appendChild(title);
                }

                function renderMappingField(labelText, fieldKey, required) {
                    var wrap = document.createElement('div');
                    wrap.className = 'field';

                    var label = document.createElement('label');
                    label.textContent = labelText + (required ? ' (Required)' : '');
                    label.setAttribute('for', 'map_' + fieldKey);
                    wrap.appendChild(label);

                    var sel = document.createElement('select');
                    sel.className = 'input input-select';
                    sel.id = 'map_' + fieldKey;
                    sel.setAttribute('data-field', fieldKey);

                    var optNone = document.createElement('option');
                    optNone.value = '';
                    optNone.textContent = 'Not Mapped';
                    sel.appendChild(optNone);

                    for (var c = 0; c < headers.length; c++) {
                        var opt = document.createElement('option');
                        opt.value = String(c);
                        opt.textContent = String(headers[c]);
                        sel.appendChild(opt);
                    }

                    sel.value = importState.mapping[fieldKey] === '' ? '' : String(importState.mapping[fieldKey]);
                    wrap.appendChild(sel);

                    var status = document.createElement('div');
                    status.className = 'muted';
                    status.setAttribute('data-map-status-for', fieldKey);
                    status.textContent = sel.value === '' ? 'Not Mapped' : 'Mapped';
                    wrap.appendChild(status);

                    importMapping.appendChild(wrap);
                }

                renderSectionTitle('Standard Fields');
                for (var i = 0; i < IMPORT_FIELDS.length; i++) {
                    var f = IMPORT_FIELDS[i];
                    renderMappingField(f.label, f.key, false);
                }

                var customDefs = customImportFields();
                if (customDefs.length) {
                    renderSectionTitle('Custom Fields');
                    for (var cf = 0; cf < customDefs.length; cf++) {
                        var c = customDefs[cf] || {};
                        renderMappingField(c.label, c.key, !!c.required);
                    }
                }
            }

            function readMappingFromUi() {
                var map = {};
                var selects = importMapping ? importMapping.querySelectorAll('select[data-field]') : [];
                for (var i = 0; i < selects.length; i++) {
                    var key = selects[i].getAttribute('data-field');
                    var v = selects[i].value;
                    map[key] = v === '' ? '' : Number(v);
                }
                importState.mapping = map;

                var statuses = importMapping ? importMapping.querySelectorAll('[data-map-status-for]') : [];
                for (var s = 0; s < statuses.length; s++) {
                    var k = statuses[s].getAttribute('data-map-status-for');
                    var idx = importState.mapping ? importState.mapping[k] : '';
                    statuses[s].textContent = (idx === '' || idx == null) ? 'Not Mapped' : 'Mapped';
                }
            }

            function mappedCell(rowArray, key) {
                var idx = importState.mapping[key];
                if (idx === '' || idx == null) return '';
                if (!rowArray || !rowArray.length) return '';
                return rowArray[idx];
            }

            function validateImport() {
                importState.validRecords = [];
                importState.failures = [];
                importState.reportCsv = '';
                importState.blocked = false;
                importState.blockedReasons = [];

                function isMapped(key) {
                    var idx = importState.mapping ? importState.mapping[key] : '';
                    return !(idx === '' || idx == null);
                }

                var customDefs = customImportFields();
                var customBlockSeen = {};
                for (var ci = 0; ci < customDefs.length; ci++) {
                    var cd = customDefs[ci] || {};
                    if (cd.required && !isMapped(cd.key)) {
                        importState.blocked = true;
                        var r0 = 'Required custom field not mapped: ' + String(cd.label || '');
                        if (!customBlockSeen[r0]) {
                            customBlockSeen[r0] = true;
                            importState.blockedReasons.push(r0);
                        }
                    }
                }

                var existing = currentRecords();
                var existingSernum = {};
                for (var i = 0; i < existing.length; i++) {
                    existingSernum[normalize(existing[i].sernum)] = true;
                }

                var batchSernum = {};

                for (var r = 0; r < importState.rows.length; r++) {
                    var row = importState.rows[r];
                    var warnings = [];

                    var rec = {
                        id: Date.now() + '-' + Math.random().toString(16).slice(2),
                        custom: {}
                    };

                    for (var fi = 0; fi < IMPORT_FIELDS.length; fi++) {
                        var key0 = IMPORT_FIELDS[fi].key;
                        if (!isMapped(key0)) continue;
                        rec[key0] = String(cellToText(mappedCell(row, key0), key0) || '').trim();
                    }

                    for (var cfi = 0; cfi < customDefs.length; cfi++) {
                        var cf = customDefs[cfi] || {};
                        if (!isMapped(cf.key)) continue;
                        var raw = mappedCell(row, cf.key);
                        var text = String(cellToTextForImportTarget(raw, cf.type) || '').trim();

                        if (cf.required && !text) {
                            warnings.push('Missing ' + String(cf.label || 'custom field'));
                            importState.blocked = true;
                            var r1 = 'Missing required custom values for: ' + String(cf.label || '');
                            if (!customBlockSeen[r1]) {
                                customBlockSeen[r1] = true;
                                importState.blockedReasons.push(r1);
                            }
                        }

                        if (text) {
                            if (cf.type === 'date') {
                                var d = normalizeDate(text);
                                if (!d) {
                                    warnings.push('Invalid ' + String(cf.label || 'custom field'));
                                    importState.blocked = true;
                                    var r2 = 'Invalid date values for: ' + String(cf.label || '');
                                    if (!customBlockSeen[r2]) {
                                        customBlockSeen[r2] = true;
                                        importState.blockedReasons.push(r2);
                                    }
                                }
                                rec.custom[cf.id] = d;
                            } else if (cf.type === 'number') {
                                var n0 = normalizeNumber(text);
                                var n1 = n0 ? Number(n0) : NaN;
                                if (!n0 || !isFinite(n1) || Math.floor(n1) !== n1) {
                                    warnings.push('Invalid ' + String(cf.label || 'custom field'));
                                    importState.blocked = true;
                                    var r3 = 'Invalid number values for: ' + String(cf.label || '');
                                    if (!customBlockSeen[r3]) {
                                        customBlockSeen[r3] = true;
                                        importState.blockedReasons.push(r3);
                                    }
                                }
                                rec.custom[cf.id] = n0;
                            } else if (cf.type === 'decimal') {
                                var dn = normalizeNumber(text);
                                if (text && !dn) {
                                    warnings.push('Invalid ' + String(cf.label || 'custom field'));
                                    importState.blocked = true;
                                    var r4 = 'Invalid decimal values for: ' + String(cf.label || '');
                                    if (!customBlockSeen[r4]) {
                                        customBlockSeen[r4] = true;
                                        importState.blockedReasons.push(r4);
                                    }
                                }
                                rec.custom[cf.id] = dn;
                            } else {
                                rec.custom[cf.id] = text;
                            }
                        }
                    }

                    if (isMapped('pronum') && !rec.pronum) warnings.push('Missing PRONUM');
                    if (isMapped('sernum') && !rec.sernum) warnings.push('Missing SERNUM');
                    if (isMapped('usercd') && !rec.usercd) warnings.push('Missing USERCD');
                    if (isMapped('acqdte') && !rec.acqdte) warnings.push('Missing ACQDTE');

                    if (isMapped('acqdte')) {
                        var acqdteNorm = normalizeDate(rec.acqdte);
                        if (rec.acqdte && !acqdteNorm) warnings.push('Invalid ACQDTE');
                        rec.acqdte = acqdteNorm;
                    }

                    if (isMapped('acqcst')) {
                        var acqcstNorm = normalizeNumber(rec.acqcst);
                        if (rec.acqcst && !acqcstNorm) warnings.push('Invalid ACQCST');
                        rec.acqcst = acqcstNorm;
                    }

                    if (isMapped('accdep')) {
                        var accdepNorm = normalizeNumber(rec.accdep);
                        if (rec.accdep && !accdepNorm) warnings.push('Invalid ACCDEP');
                        rec.accdep = accdepNorm;
                    }

                    if ((isMapped('acqcst') || isMapped('accdep')) && !rec.acqcst && !rec.accdep) warnings.push('Missing ACQCST and ACCDEP');

                    if (isMapped('bvalue')) {
                        var bvalueNorm = normalizeNumber(rec.bvalue);
                        if (rec.bvalue && !bvalueNorm) warnings.push('Invalid BVALUE');
                        rec.bvalue = bvalueNorm;
                    }

                    var nSernum = isMapped('sernum') ? normalize(rec.sernum) : '';
                    var nPronum = isMapped('pronum') ? normalize(rec.pronum) : '';
                    var nUsercd = isMapped('usercd') ? normalize(rec.usercd) : '';

                    if (nSernum) {
                        if (existingSernum[nSernum]) warnings.push('Duplicate SERNUM (already exists)');
                        if (batchSernum[nSernum]) warnings.push('Duplicate SERNUM (within file)');
                        batchSernum[nSernum] = true;
                    }

                    importState.validRecords.push(rec);
                    if (warnings.length) {
                        importState.failures.push({
                            rowNumber: r + 2,
                            warnings: warnings,
                            record: rec
                        });
                    }
                }

                var reportLines = [];
                var reportHeaders = ['Row', 'Errors'];
                for (var h = 0; h < IMPORT_FIELDS.length; h++) reportHeaders.push(IMPORT_FIELDS[h].label);
                for (var ch = 0; ch < customDefs.length; ch++) reportHeaders.push(String(customDefs[ch].label || ''));
                reportLines.push(reportHeaders.join(','));

                for (var f = 0; f < importState.failures.length; f++) {
                    var fail = importState.failures[f];
                    var rowOut = [];
                    rowOut.push(String(fail.rowNumber));
                    rowOut.push(escapeDelimited((fail.warnings || []).join(' | '), ','));
                    for (var k = 0; k < IMPORT_FIELDS.length; k++) {
                        var key = IMPORT_FIELDS[k].key;
                        rowOut.push(escapeDelimited(excelSafeText(fail.record[key] || ''), ','));
                    }
                    for (var ck = 0; ck < customDefs.length; ck++) {
                        var cid = String(customDefs[ck] && customDefs[ck].id ? customDefs[ck].id : '');
                        var cv = (fail.record && fail.record.custom && typeof fail.record.custom === 'object') ? fail.record.custom[cid] : '';
                        rowOut.push(escapeDelimited(excelSafeText(cv || ''), ','));
                    }
                    reportLines.push(rowOut.join(','));
                }
                importState.reportCsv = '\ufeff' + reportLines.join('\r\n');

                return {
                    total: importState.rows.length,
                    imported: importState.validRecords.length,
                    warnings: importState.failures.length,
                    blocked: importState.blocked
                };
            }

            function renderImportPreview(stats) {
                if (!importPreviewHead || !importPreviewBody || !importPreviewWrap) return;
                importPreviewHead.innerHTML = '';
                importPreviewBody.innerHTML = '';

                function isMapped(key) {
                    var idx = importState.mapping ? importState.mapping[key] : '';
                    return !(idx === '' || idx == null);
                }

                var colMeta = [];
                var customDefs = customImportFields();
                var allKeys = [];
                for (var ak = 0; ak < IMPORT_FIELDS.length; ak++) allKeys.push(IMPORT_FIELDS[ak].key);
                for (var ck = 0; ck < customDefs.length; ck++) allKeys.push(customDefs[ck].key);

                function customTypeForKey(key) {
                    if (String(key || '').indexOf('custom:') !== 0) return '';
                    for (var i = 0; i < customDefs.length; i++) {
                        if (String(customDefs[i] && customDefs[i].key || '') === String(key)) return String(customDefs[i].type || 'text');
                    }
                    return '';
                }
                for (var c0 = 0; c0 < (importState.headers || []).length; c0++) {
                    var mappedKeys = [];
                    for (var mk = 0; mk < allKeys.length; mk++) {
                        var k0 = allKeys[mk];
                        if (importState.mapping && importState.mapping[k0] === c0) mappedKeys.push(k0);
                    }
                    colMeta.push({
                        idx: c0,
                        header: String(importState.headers[c0] == null ? '' : importState.headers[c0]),
                        mappedKeys: mappedKeys
                    });
                }

                var anyMapped = false;
                for (var am = 0; am < allKeys.length; am++) {
                    if (isMapped(allKeys[am])) {
                        anyMapped = true;
                        break;
                    }
                }

                var warnMap = {};
                for (var w = 0; w < importState.failures.length; w++) {
                    warnMap[String(importState.failures[w].rowNumber)] = importState.failures[w].warnings || [];
                }

                var headRow = document.createElement('tr');
                var thStatus = document.createElement('th');
                thStatus.textContent = 'STATUS';
                headRow.appendChild(thStatus);

                for (var i = 0; i < colMeta.length; i++) {
                    var th = document.createElement('th');
                    var suffix = '';
                    if (!colMeta[i].mappedKeys.length) {
                        suffix = ' (Not Mapped)';
                    } else {
                        suffix = ' (Mapped: ' + colMeta[i].mappedKeys.map(labelForImportKey).join(' / ') + ')';
                    }
                    th.textContent = (colMeta[i].header || ('Column ' + String(i + 1))) + suffix;
                    headRow.appendChild(th);
                }
                var thead = document.createElement('thead');
                thead.appendChild(headRow);
                importPreviewHead.appendChild(headRow);

                function td(text, cls) {
                    var cell = document.createElement('td');
                    if (cls) cell.className = cls;
                    cell.textContent = text == null ? '' : String(text);
                    return cell;
                }

                var previewCount = Math.min(8, importState.rows.length);
                for (var r = 0; r < previewCount; r++) {
                    var row = importState.rows[r];

                    var rowNumber = r + 2;
                    var warnings = warnMap[String(rowNumber)] || [];

                    var tr = document.createElement('tr');
                    tr.appendChild(td(warnings.length ? 'WARN' : 'OK', warnings.length ? 'badge warn' : 'badge ok'));

                    for (var c = 0; c < colMeta.length; c++) {
                        var meta = colMeta[c];
                        var cell = (row && row.length > meta.idx) ? row[meta.idx] : '';
                        if (meta.mappedKeys && meta.mappedKeys.length) {
                            var k0 = meta.mappedKeys[0];
                            if (String(k0 || '').indexOf('custom:') === 0) {
                                tr.appendChild(td(String(cellToTextForImportTarget(cell, customTypeForKey(k0)) || '').trim()));
                            } else {
                                tr.appendChild(td(String(cellToText(cell, k0) || '').trim()));
                            }
                        } else {
                            tr.appendChild(td(cell == null ? '' : String(cell)));
                        }
                    }
                    importPreviewBody.appendChild(tr);
                }

                importPreviewWrap.style.display = 'block';
                importConfirmBtn.disabled = !(stats && stats.total) || !anyMapped || !!(stats && stats.blocked);
                downloadImportReportBtn.disabled = !(stats && stats.warnings);

                if (stats && stats.blocked) {
                    setImportHint((importState.blockedReasons || []).join(' | ') || 'Import blocked. Fix required custom fields.' );
                }
            }

            function downloadImportReport() {
                if (!importState.reportCsv) return;
                var blob = new Blob([importState.reportCsv], { type: 'text/csv;charset=utf-8;' });
                var url = URL.createObjectURL(blob);
                var d = new Date();
                var yyyy = String(d.getFullYear());
                var mm = String(d.getMonth() + 1).padStart(2, '0');
                var dd = String(d.getDate()).padStart(2, '0');
                var filename = 'sss-inventory-import-report-' + yyyy + '-' + mm + '-' + dd + '.csv';
                var a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () {
                    URL.revokeObjectURL(url);
                }, 0);
            }

            function doImport() {
                if (!importState.validRecords.length) return;
                if (importState.blocked) {
                    alert((importState.blockedReasons || []).join('\n') || 'Import blocked due to required/invalid custom field values.');
                    return;
                }
                var existing = currentRecords();
                var next = sanitizeRecords(importState.validRecords).concat(sanitizeRecords(existing));
                writeRecords(next);
                renderRecords(next);
                currentPage = 1;
                applyFilter(search.value);

                appendAudit({
                    action: 'import',
                    module: 'import',
                    user: user,
                    tsIso: new Date().toISOString(),
                    recordLabel: importState.sourceFileName || (importFile && importFile.files && importFile.files[0] ? importFile.files[0].name : ''),
                    details: (function () {
                        var c = customImportFields();
                        var mapped = [];
                        for (var i = 0; i < c.length; i++) {
                            var k = c[i].key;
                            if (importState.mapping && importState.mapping[k] !== '' && importState.mapping[k] != null) {
                                mapped.push(String(c[i].label || ''));
                            }
                        }
                        var base = 'Imported: ' + String(importState.validRecords.length) + ' | Warnings: ' + String(importState.failures.length);
                        if (!mapped.length) return base;
                        return base + ' | Custom fields mapped: ' + mapped.join(' / ');
                    })()
                });

                showToast('Imported ' + String(importState.validRecords.length) + ' record(s). Warnings: ' + String(importState.failures.length) + '.');

                importState.headers = [];
                importState.rows = [];
                importState.mapping = {};
                importState.validRecords = [];
                importState.failures = [];
                importState.reportCsv = '';
                importState.sourceFileName = '';

                if (importFile) importFile.value = '';
                if (importHint) importHint.textContent = '';
                if (importMapping) importMapping.innerHTML = '';
                if (importPreviewHead) importPreviewHead.innerHTML = '';
                if (importPreviewBody) importPreviewBody.innerHTML = '';
                if (importPreviewWrap) importPreviewWrap.style.display = 'none';
                if (importBody) importBody.style.display = 'none';
                importConfirmBtn.disabled = true;
                downloadImportReportBtn.disabled = true;
            }

            function ensureRecordsTableColumns() {
                if (!table || !table.tHead || !table.tHead.rows || !table.tHead.rows.length) return;
                var headerRow = table.tHead.rows[0];
                var ths = headerRow.querySelectorAll('th[data-custom-field-id]');
                for (var i = 0; i < ths.length; i++) ths[i].remove();

                var statusIdx = headerRow.cells.length;
                for (var c = 0; c < headerRow.cells.length; c++) {
                    var t = (headerRow.cells[c].innerText || '').trim();
                    if (normalize(t) === 'status') {
                        statusIdx = c;
                        break;
                    }
                }

                var fields = customFieldsForUse();
                for (var j = 0; j < fields.length; j++) {
                    var f = fields[j] || {};
                    var fid = String(f.id || '');
                    if (!fid) continue;
                    var th = document.createElement('th');
                    th.textContent = String(f.name || '').trim();
                    th.setAttribute('data-custom-field-id', fid);
                    th.setAttribute('data-col-type', String(f.type || 'text'));
                    headerRow.insertBefore(th, headerRow.cells[statusIdx] || null);
                    statusIdx++;
                }

                for (var k = 0; k < headerRow.cells.length; k++) {
                    var cell = headerRow.cells[k];
                    if (!cell) continue;
                    if (cell.getAttribute('data-custom-field-id')) continue;

                    var text = (cell.innerText || '').trim();
                    var nk = normalizeHeader(text);
                    var isStandard = false;
                    for (var si = 0; si < IMPORT_FIELDS.length; si++) {
                        if (IMPORT_FIELDS[si].key === nk) {
                            isStandard = true;
                            break;
                        }
                    }
                    if (isStandard) {
                        cell.setAttribute('data-standard-key', nk);
                        continue;
                    }

                    if (normalize(text) === 'status') {
                        cell.setAttribute('data-system-col', 'status');
                    }
                    if (normalize(text) === 'action') {
                        cell.setAttribute('data-system-col', 'action');
                    }
                }
            }

            function updateRecordTableColumnVisibility(records) {
                if (!table || !table.tHead || !table.tHead.rows || !table.tHead.rows.length) return;

                function isBlankValue(v) {
                    if (v == null) return true;
                    var s = String(v).trim();
                    if (!s) return true;
                    if (s.replace(/\s/g, '') === '-') return true;
                    return false;
                }

                var hasAnyValueByField = {};
                for (var i = 0; i < IMPORT_FIELDS.length; i++) {
                    hasAnyValueByField[IMPORT_FIELDS[i].key] = false;
                }

                var customDefs = customFieldsForUse();
                var hasAnyValueByCustomId = {};
                for (var ci = 0; ci < customDefs.length; ci++) {
                    var fid = String(customDefs[ci] && customDefs[ci].id ? customDefs[ci].id : '');
                    if (!fid) continue;
                    hasAnyValueByCustomId[fid] = false;
                }

                for (var r = 0; r < (records || []).length; r++) {
                    var rec = records[r] || {};
                    for (var k = 0; k < IMPORT_FIELDS.length; k++) {
                        var key = IMPORT_FIELDS[k].key;
                        if (hasAnyValueByField[key]) continue;
                        if (!isBlankValue(rec[key])) hasAnyValueByField[key] = true;
                    }

                    var csrc = (rec.custom && typeof rec.custom === 'object') ? rec.custom : {};
                    for (var cfi = 0; cfi < customDefs.length; cfi++) {
                        var cid = String(customDefs[cfi] && customDefs[cfi].id ? customDefs[cfi].id : '');
                        if (!cid) continue;
                        if (hasAnyValueByCustomId[cid]) continue;
                        if (!isBlankValue(csrc[cid])) hasAnyValueByCustomId[cid] = true;
                    }
                }

                var headerCells = table.tHead.rows[0].cells;
                var visibleByIndex = [];
                for (var c = 0; c < headerCells.length; c++) {
                    var th = headerCells[c];
                    if (!th) {
                        visibleByIndex[c] = true;
                        continue;
                    }

                    var stdKey = th.getAttribute('data-standard-key') || '';
                    var customId = th.getAttribute('data-custom-field-id') || '';

                    if (customId && hasAnyValueByCustomId.hasOwnProperty(customId)) {
                        visibleByIndex[c] = hasAnyValueByCustomId[customId];
                    } else if (stdKey && hasAnyValueByField.hasOwnProperty(stdKey)) {
                        visibleByIndex[c] = hasAnyValueByField[stdKey];
                    } else {
                        visibleByIndex[c] = true;
                    }
                }

                for (var c = 0; c < headerCells.length; c++) {
                    headerCells[c].style.display = visibleByIndex[c] === false ? 'none' : '';
                }

                var bodyRows = table.tBodies && table.tBodies.length ? table.tBodies[0].rows : [];
                for (var rr = 0; rr < bodyRows.length; rr++) {
                    var rowCells = bodyRows[rr].cells;
                    for (var cc = 0; cc < rowCells.length; cc++) {
                        rowCells[cc].style.display = visibleByIndex[cc] === false ? 'none' : '';
                    }
                }
            }

            function renderRecords(records) {
                ensureRecordsTableColumns();
                var recordsForRender = (records || []).slice();
                recordsForRender.sort(compareRecordsByLastName);

                var latestUpdateById = {};
                var list = auditCache && auditCache.length ? auditCache : [];
                for (var ai = 0; ai < list.length; ai++) {
                    var e = list[ai] || {};
                    if (normalize(e.action || '') !== 'update') continue;
                    if (!e.changes || !e.changes.length) continue;
                    var rid = String(e.recordId || '');
                    if (!rid) continue;

                    var cur = latestUpdateById[rid];
                    if (!cur) {
                        latestUpdateById[rid] = e;
                        continue;
                    }
                    var ct = Date.parse(cur.tsIso || cur.ts || '') || 0;
                    var et = Date.parse(e.tsIso || e.ts || '') || 0;
                    if (et > ct) latestUpdateById[rid] = e;
                }

                tbody.innerHTML = '';

                emptyState.style.display = recordsForRender.length ? 'none' : 'block';
                tableWrap.style.display = recordsForRender.length ? 'block' : 'none';

                for (var i = 0; i < recordsForRender.length; i++) {
                    var r = recordsForRender[i];
                    var tr = document.createElement('tr');

                    var customDefs = customFieldsForUse();
                    var customValues = (r.custom && typeof r.custom === 'object') ? r.custom : {};

                    var latestUpdateForRow = latestUpdateById[String(r.id)] || null;
                    tr.dataset.status = latestUpdateForRow ? 'updated' : 'no_change';

                    tr.dataset.deptbranch = normalize(r.deptbranch);
                    tr.dataset.acqdte = r.acqdte || '';
                    tr.dataset.costbucket = costBucket(r);
                    tr.dataset.search = normalize(
                        [
                            r.deptcd,
                            r.deptbranch,
                            r.tmnum,
                            r.description,
                            r.sernum,
                            r.oldppronum,
                            r.pronum,
                            r.acqdte,
                            formatMoney(r.acqcst),
                            formatMoney(r.accdep),
                            formatMoney(r.bvalue),
                            r.usercd,
                            r.lastname,
                            r.firstname,
                            r.middlename,
                            customDefs.map(function (d) {
                                var id = String(d && d.id ? d.id : '');
                                if (!id) return '';
                                return customValues[id] == null ? '' : String(customValues[id]);
                            }).join(' '),
                            (latestUpdateForRow ? 'updated' : 'no change nochange unchanged')
                        ].join(' ')
                    );

                    function td(text, cls) {
                        var cell = document.createElement('td');
                        if (cls) cell.className = cls;
                        cell.textContent = text == null ? '' : String(text);
                        return cell;
                    }

                    tr.appendChild(td(r.deptcd));
                    tr.appendChild(td(r.deptbranch));
                    tr.appendChild(td(r.tmnum));
                    tr.appendChild(td(r.description, 'desc'));
                    tr.appendChild(td(r.sernum));
                    tr.appendChild(td(r.oldppronum));
                    tr.appendChild(td(r.pronum));
                    tr.appendChild(td(r.acqdte));
                    tr.appendChild(td(formatMoney(r.acqcst), 'num'));
                    tr.appendChild(td(formatMoney(r.accdep), 'num'));
                    tr.appendChild(td(formatMoney(r.bvalue), 'num'));
                    tr.appendChild(td(r.usercd));

                    var lastNameText = r.lastname;
                    if (!String(r.lastname || '').trim() && SHOW_NO_LAST_NAME_LABEL) lastNameText = NO_LAST_NAME_LABEL;
                    tr.appendChild(td(lastNameText));
                    tr.appendChild(td(r.firstname));
                    tr.appendChild(td(r.middlename));

                    for (var cfi = 0; cfi < customDefs.length; cfi++) {
                        var def = customDefs[cfi] || {};
                        var cid = String(def.id || '');
                        var val = cid ? (customValues[cid] == null ? '' : String(customValues[cid])) : '';
                        tr.appendChild(td(val));
                    }

                    var statusTd = document.createElement('td');
                    if (latestUpdateForRow) {
                        var btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = 'btn-link';
                        btn.setAttribute('data-action', 'open-record-audit');
                        btn.setAttribute('data-id', String(r.id));
                        btn.setAttribute('data-label', recordLabelFromRecord(r));
                        var badge = document.createElement('span');
                        badge.className = 'badge status status-updated';
                        badge.textContent = 'Updated';
                        btn.appendChild(badge);
                        statusTd.appendChild(btn);
                    } else {
                        var btn2 = document.createElement('button');
                        btn2.type = 'button';
                        btn2.className = 'btn-link';
                        btn2.setAttribute('data-action', 'open-record-audit');
                        btn2.setAttribute('data-id', String(r.id));
                        btn2.setAttribute('data-label', recordLabelFromRecord(r));
                        var badge2 = document.createElement('span');
                        badge2.className = 'badge status status-nochange';
                        badge2.textContent = 'No Change';
                        btn2.appendChild(badge2);
                        statusTd.appendChild(btn2);
                    }
                    tr.appendChild(statusTd);

                    var actionTd = document.createElement('td');
                    actionTd.className = 'row-actions';

                    var editLink = document.createElement('a');
                    editLink.className = 'btn btn-secondary btn-sm';
                    editLink.textContent = 'Edit';
                    editLink.href = 'add-record.html?id=' + encodeURIComponent(r.id);
                    actionTd.appendChild(editLink);

                    var delBtn = document.createElement('button');
                    delBtn.type = 'button';
                    delBtn.className = 'btn btn-danger btn-sm';
                    delBtn.textContent = 'Delete';
                    delBtn.setAttribute('data-action', 'delete');
                    delBtn.setAttribute('data-id', r.id);
                    actionTd.appendChild(delBtn);
                    tr.appendChild(actionTd);

                    tbody.appendChild(tr);
                }

                updateDeptFilterOptions(recordsForRender);
                updateTotals(recordsForRender);
                updateRecordTableColumnVisibility(recordsForRender);
            }

            function updateDeptFilterOptions(records) {
                var selected = deptFilter.value || '';
                var seen = {};
                var options = [{ value: '', label: 'All DEPT/BRANCH' }];

                for (var i = 0; i < records.length; i++) {
                    var v = String(records[i].deptbranch || '').trim();
                    if (!v) continue;
                    var k = normalize(v);
                    if (seen[k]) continue;
                    seen[k] = true;
                    options.push({ value: v, label: v });
                }

                options.sort(function (a, b) {
                    if (a.value === '') return -1;
                    if (b.value === '') return 1;
                    return a.label.localeCompare(b.label);
                });

                deptFilter.innerHTML = '';
                for (var j = 0; j < options.length; j++) {
                    var opt = document.createElement('option');
                    opt.value = options[j].value;
                    opt.textContent = options[j].label;
                    deptFilter.appendChild(opt);
                }

                deptFilter.value = selected;
            }

            function renderPagination(totalMatches) {
                var totalPages = Math.max(1, Math.ceil(totalMatches / PAGE_SIZE));
                if (currentPage > totalPages) currentPage = totalPages;

                if (totalMatches <= PAGE_SIZE) {
                    pagination.style.display = 'none';
                    pagination.innerHTML = '';
                    return;
                }

                pagination.style.display = 'flex';
                pagination.innerHTML = '';
                pagination.setAttribute('data-total-pages', String(totalPages));

                var backBtn = document.createElement('button');
                backBtn.type = 'button';
                backBtn.className = 'btn btn-secondary btn-sm';
                backBtn.textContent = 'Back';
                backBtn.setAttribute('data-action', 'back');
                if (currentPage <= 1) backBtn.disabled = true;
                pagination.appendChild(backBtn);

                var WINDOW_SIZE = PAGE_WINDOW_SIZE;
                var startPage = currentPage;
                var maxStart = Math.max(1, totalPages - WINDOW_SIZE + 1);
                if (startPage > maxStart) startPage = maxStart;
                var endPage = Math.min(totalPages, startPage + WINDOW_SIZE - 1);

                for (var p = startPage; p <= endPage; p++) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'btn btn-secondary btn-sm' + (p === currentPage ? ' is-active' : '');
                    btn.textContent = String(p);
                    btn.setAttribute('data-page', String(p));
                    pagination.appendChild(btn);
                }

                if (endPage < totalPages) {
                    var dots = document.createElement('button');
                    dots.type = 'button';
                    dots.className = 'btn btn-secondary btn-sm';
                    dots.textContent = '...';
                    dots.disabled = true;
                    pagination.appendChild(dots);
                }

                var nextBtn = document.createElement('button');
                nextBtn.type = 'button';
                nextBtn.className = 'btn btn-secondary btn-sm';
                nextBtn.textContent = 'Next';
                nextBtn.setAttribute('data-action', 'next');
                if (currentPage >= totalPages) nextBtn.disabled = true;
                pagination.appendChild(nextBtn);
            }

            function currentRecords() {
                return readRecords();
            }

            function applyFilter(query) {
                var parsed = parseStatusSearch(query == null ? search.value : query);
                var tokens = parsed.tokens;
                var statusFilter = parsed.status;
                var dept = normalize(deptFilter.value);
                var cost = (costFilter && costFilter.value) ? String(costFilter.value) : '';
                var rows = table.tBodies[0].rows;
                var matches = [];

                for (var i = 0; i < rows.length; i++) {
                    var rowText = rows[i].dataset.search || '';
                    var matchesText = true;
                    if (tokens.length) {
                        for (var t = 0; t < tokens.length; t++) {
                            if (!tokens[t]) continue;
                            if (rowText.indexOf(tokens[t]) === -1) {
                                matchesText = false;
                                break;
                            }
                        }
                    }

                    var matchesStatus = !statusFilter || String(rows[i].dataset.status || '') === statusFilter;
                    var matchesDept = !dept || normalize(rows[i].dataset.deptbranch || '') === dept;
                    var matchesCost = !cost || String(rows[i].dataset.costbucket || '') === cost;

                    var isMatch = matchesText && matchesStatus && matchesDept && matchesCost;
                    if (isMatch) matches.push(rows[i]);
                    rows[i].style.display = 'none';
                }

                renderPagination(matches.length);

                var start = (currentPage - 1) * PAGE_SIZE;
                var end = start + PAGE_SIZE;
                var pageVisible = 0;

                for (var j = start; j < end && j < matches.length; j++) {
                    matches[j].style.display = '';
                    pageVisible++;
                }

                if (tableWrap.style.display === 'none') {
                    noMatchState.style.display = 'none';
                    return;
                }

                noMatchState.style.display = matches.length ? 'none' : 'block';
                if (!matches.length) {
                    pagination.style.display = 'none';
                    pagination.innerHTML = '';
                }
            }

            search.addEventListener('input', function (e) {
                currentPage = 1;
                applyFilter(e.target.value);
            });

            deptFilter.addEventListener('change', function () {
                currentPage = 1;
                applyFilter();
            });

            if (costFilter) {
                costFilter.addEventListener('change', function () {
                    currentPage = 1;
                    applyFilter();
                });
            }

            resetFiltersBtn.addEventListener('click', function () {
                search.value = '';
                deptFilter.value = '';
                if (costFilter) costFilter.value = '';
                currentPage = 1;
                applyFilter('');
            });

            if (parseImportBtn) {
                parseImportBtn.addEventListener('click', function () {
                    setImportHint('');
                    if (!importFile || !importFile.files || !importFile.files[0]) {
                        setImportHint('Please select an .xlsx file first.');
                        return;
                    }

                    if (!(window.XLSX && XLSX.read)) {
                        setImportHint('Excel import library not loaded. Please check your internet connection.');
                        return;
                    }

                    var file = importFile.files[0];
                    importState.sourceFileName = file && file.name ? String(file.name) : '';
                    var reader = new FileReader();
                    reader.onload = function (evt) {
                        try {
                            var data = evt.target.result;
                            var wb = XLSX.read(data, { type: 'array', cellDates: true });
                            var sheetName = wb.SheetNames && wb.SheetNames.length ? wb.SheetNames[0] : null;
                            if (!sheetName) {
                                setImportHint('No sheets found in workbook.');
                                return;
                            }
                            var ws = wb.Sheets[sheetName];
                            var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
                            if (!aoa || aoa.length < 2) {
                                setImportHint('No data rows found.');
                                return;
                            }

                            var headers = aoa[0];
                            var cleanedHeaders = [];
                            for (var i = 0; i < headers.length; i++) {
                                var h = String(headers[i] == null ? '' : headers[i]).trim();
                                cleanedHeaders.push(h || ('Column ' + String(i + 1)));
                            }

                            var rows = [];
                            for (var r = 1; r < aoa.length; r++) {
                                var row = aoa[r];
                                var any = false;
                                for (var c = 0; c < row.length; c++) {
                                    if (String(row[c] == null ? '' : row[c]).trim() !== '') {
                                        any = true;
                                        break;
                                    }
                                }
                                if (any) rows.push(row);
                            }

                            importState.headers = cleanedHeaders;
                            importState.rows = rows;
                            importState.mapping = defaultMapping(cleanedHeaders);

                            if (importBody) importBody.style.display = 'block';
                            renderImportMapping(cleanedHeaders);
                            setImportHint('Loaded rows: ' + String(rows.length) + '. Review mapping then click Import.');

                            readMappingFromUi();
                            var stats = validateImport();
                            if (stats && stats.blocked) {
                                setImportHint((importState.blockedReasons || []).join(' | ') || 'Import blocked. Fix required custom fields.');
                            } else {
                                setImportHint('Loaded rows: ' + String(stats.total) + ' | Ready to import: ' + String(stats.imported) + ' | Warnings: ' + String(stats.warnings));
                            }
                            renderImportPreview(stats);
                        } catch (e) {
                            setImportHint('Failed to read file. Please verify it is a valid .xlsx.');
                        }
                    };
                    reader.readAsArrayBuffer(file);
                });
            }

            if (importMapping) {
                importMapping.addEventListener('change', function (e) {
                    if (!e || !e.target) return;
                    if (!e.target.matches('select[data-field]')) return;
                    readMappingFromUi();
                    var stats = validateImport();
                    if (stats && stats.blocked) {
                        setImportHint((importState.blockedReasons || []).join(' | ') || 'Import blocked. Fix required custom fields.');
                    } else {
                        setImportHint('Loaded rows: ' + String(stats.total) + ' | Ready to import: ' + String(stats.imported) + ' | Warnings: ' + String(stats.warnings));
                    }
                    renderImportPreview(stats);
                });
            }

            if (importConfirmBtn) {
                importConfirmBtn.addEventListener('click', function () {
                    if (!importState.rows.length) return;
                    if (!confirm('Import ' + String(importState.validRecords.length) + ' record(s)? Rows with warnings will still be imported.')) return;
                    doImport();
                });
            }

            if (downloadImportReportBtn) {
                downloadImportReportBtn.addEventListener('click', function () {
                    downloadImportReport();
                });
            }

            pagination.addEventListener('click', function (e) {
                var target = e.target;
                if (!target) return;
                if (target.matches('button[data-page]')) {
                    var p = Number(target.getAttribute('data-page'));
                    if (!isFinite(p) || p < 1) return;
                    currentPage = p;
                    applyFilter();
                    return;
                }

                if (target.matches('button[data-action="next"]')) {
                    var totalPages = Number(pagination.getAttribute('data-total-pages'));
                    if (!isFinite(totalPages) || totalPages < 1) totalPages = 1;
                    if (currentPage >= totalPages) return;
                    currentPage = currentPage + 1;
                    applyFilter();
                    return;
                }

                if (target.matches('button[data-action="back"]')) {
                    if (currentPage <= 1) return;
                    currentPage = currentPage - 1;
                    applyFilter();
                }
            });

            function renderAudit(entries) {
                if (!auditBody) return;
                auditBody.innerHTML = '';

                function td(text, cls) {
                    var cell = document.createElement('td');
                    if (cls) cell.className = cls;
                    cell.textContent = text == null ? '' : String(text);
                    return cell;
                }

                for (var i = 0; i < entries.length; i++) {
                    var e = entries[i] || {};
                    var tr = document.createElement('tr');
                    tr.className = 'audit-row';

                    var actionCell = document.createElement('td');
                    var badge = document.createElement('span');
                    badge.className = 'badge audit audit-' + String(e.action || 'system');
                    badge.textContent = String(e.action || '').toUpperCase();
                    actionCell.appendChild(badge);

                    if (e.changes && e.changes.length) {
                        var toggle = document.createElement('button');
                        toggle.type = 'button';
                        toggle.className = 'btn btn-secondary btn-sm audit-toggle';
                        toggle.textContent = 'Changes';
                        toggle.setAttribute('data-action', 'toggle-audit');
                        toggle.setAttribute('data-id', String(e.id || ''));
                        actionCell.appendChild(toggle);
                    }

                    tr.appendChild(td(e.tsPht || formatPht(e.tsIso)));
                    tr.appendChild(td(e.user));
                    tr.appendChild(actionCell);
                    tr.appendChild(td(e.module));
                    tr.appendChild(td(e.recordLabel || e.recordId));
                    tr.appendChild(td(e.details, 'desc'));
                    tr.setAttribute('data-id', String(e.id || ''));
                    tr.dataset.search = normalize([
                        e.tsPht,
                        e.datePht,
                        e.user,
                        e.action,
                        e.module,
                        e.recordLabel,
                        e.recordId,
                        e.details,
                        stringifyChanges(e.changes || [])
                    ].join(' '));
                    auditBody.appendChild(tr);

                    if (e.changes && e.changes.length) {
                        var dtr = document.createElement('tr');
                        dtr.className = 'audit-detail';
                        dtr.style.display = 'none';
                        dtr.setAttribute('data-parent-id', String(e.id || ''));

                        var dtd = document.createElement('td');
                        dtd.colSpan = 6;

                        var wrap = document.createElement('div');
                        wrap.className = 'audit-detail-wrap';
                        var innerTable = document.createElement('table');
                        innerTable.className = 'audit-changes';
                        var thead = document.createElement('thead');
                        var thr = document.createElement('tr');
                        thr.appendChild(td('FIELD'));
                        thr.appendChild(td('OLD'));
                        thr.appendChild(td('NEW'));
                        thead.appendChild(thr);
                        innerTable.appendChild(thead);

                        var tbody2 = document.createElement('tbody');
                        for (var c = 0; c < e.changes.length; c++) {
                            var ch = e.changes[c] || {};
                            var rr = document.createElement('tr');
                            rr.appendChild(td(ch.field || ''));
                            rr.appendChild(td(ch.oldValue == null ? '' : String(ch.oldValue)));
                            rr.appendChild(td(ch.newValue == null ? '' : String(ch.newValue)));
                            tbody2.appendChild(rr);
                        }
                        innerTable.appendChild(tbody2);
                        wrap.appendChild(innerTable);
                        dtd.appendChild(wrap);
                        dtr.appendChild(dtd);
                        auditBody.appendChild(dtr);
                    }
                }
            }

            function applyAuditFilters() {
                var q = normalize(auditSearch ? auditSearch.value : '');
                var dateFrom = auditDateFrom && auditDateFrom.value ? String(auditDateFrom.value) : '';
                var dateTo = auditDateTo && auditDateTo.value ? String(auditDateTo.value) : '';
                var userQ = normalize(auditUserFilter ? auditUserFilter.value : '');
                var actionQ = normalize(auditActionFilter ? auditActionFilter.value : '');
                var moduleQ = normalize(auditModuleFilter ? auditModuleFilter.value : '');

                var src = auditCache.length ? auditCache : readAudit();
                if (!auditCache.length) auditCache = src.slice();

                var filtered = [];
                for (var i = 0; i < src.length; i++) {
                    var e = src[i] || {};
                    var datePht = e.datePht || phtDate(e.tsIso);

                    if (dateFrom && (!datePht || datePht < dateFrom)) continue;
                    if (dateTo && (!datePht || datePht > dateTo)) continue;

                    if (userQ && normalize(e.user || '').indexOf(userQ) === -1) continue;
                    if (actionQ && normalize(e.action || '') !== actionQ) continue;
                    if (moduleQ && normalize(e.module || '') !== moduleQ) continue;

                    var hay = normalize([
                        e.tsPht,
                        e.datePht,
                        e.user,
                        e.action,
                        e.module,
                        e.recordLabel,
                        e.recordId,
                        e.details,
                        stringifyChanges(e.changes || [])
                    ].join(' '));
                    if (q && hay.indexOf(q) === -1) continue;
                    filtered.push(e);
                }

                auditFilteredEntries = filtered;
                var totalPages = Math.max(1, Math.ceil(filtered.length / AUDIT_PAGE_SIZE));
                if (auditCurrentPage > totalPages) auditCurrentPage = totalPages;

                renderAuditPagination(filtered.length);

                var start = (auditCurrentPage - 1) * AUDIT_PAGE_SIZE;
                var end = start + AUDIT_PAGE_SIZE;
                var page = filtered.slice(start, end);
                renderAudit(page);
            }

            function renderAuditPagination(totalMatches) {
                if (!auditPagination) return;

                var totalPages = Math.max(1, Math.ceil(totalMatches / AUDIT_PAGE_SIZE));
                if (auditCurrentPage > totalPages) auditCurrentPage = totalPages;

                if (totalMatches <= AUDIT_PAGE_SIZE) {
                    auditPagination.style.display = 'none';
                    auditPagination.innerHTML = '';
                    return;
                }

                auditPagination.style.display = 'flex';
                auditPagination.innerHTML = '';
                auditPagination.setAttribute('data-total-pages', String(totalPages));

                var backBtn = document.createElement('button');
                backBtn.type = 'button';
                backBtn.className = 'btn btn-secondary btn-sm';
                backBtn.textContent = 'Back';
                backBtn.setAttribute('data-action', 'back');
                if (auditCurrentPage <= 1) backBtn.disabled = true;
                auditPagination.appendChild(backBtn);

                var WINDOW_SIZE = PAGE_WINDOW_SIZE;
                var startPage = auditCurrentPage;
                var maxStart = Math.max(1, totalPages - WINDOW_SIZE + 1);
                if (startPage > maxStart) startPage = maxStart;
                var endPage = Math.min(totalPages, startPage + WINDOW_SIZE - 1);

                for (var p = startPage; p <= endPage; p++) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'btn btn-secondary btn-sm' + (p === auditCurrentPage ? ' is-active' : '');
                    btn.textContent = String(p);
                    btn.setAttribute('data-page', String(p));
                    auditPagination.appendChild(btn);
                }

                if (endPage < totalPages) {
                    var dots = document.createElement('button');
                    dots.type = 'button';
                    dots.className = 'btn btn-secondary btn-sm';
                    dots.textContent = '...';
                    dots.disabled = true;
                    auditPagination.appendChild(dots);
                }

                var nextBtn = document.createElement('button');
                nextBtn.type = 'button';
                nextBtn.className = 'btn btn-secondary btn-sm';
                nextBtn.textContent = 'Next';
                nextBtn.setAttribute('data-action', 'next');
                if (auditCurrentPage >= totalPages) nextBtn.disabled = true;
                auditPagination.appendChild(nextBtn);
            }

            function allMatchingRecordRows() {
                var parsed = parseStatusSearch(search.value);
                var tokens = parsed.tokens;
                var statusFilter = parsed.status;
                var dept = normalize(deptFilter.value);
                var cost = (costFilter && costFilter.value) ? String(costFilter.value) : '';
                var rows = table.tBodies[0].rows;
                var matches = [];

                for (var i = 0; i < rows.length; i++) {
                    var rowText = rows[i].dataset.search || '';
                    var matchesText = true;
                    if (tokens.length) {
                        for (var t = 0; t < tokens.length; t++) {
                            if (!tokens[t]) continue;
                            if (rowText.indexOf(tokens[t]) === -1) {
                                matchesText = false;
                                break;
                            }
                        }
                    }

                    var matchesStatus = !statusFilter || String(rows[i].dataset.status || '') === statusFilter;
                    var matchesDept = !dept || normalize(rows[i].dataset.deptbranch || '') === dept;
                    var matchesCost = !cost || String(rows[i].dataset.costbucket || '') === cost;
                    if (matchesText && matchesStatus && matchesDept && matchesCost) matches.push(rows[i]);
                }

                return matches;
            }

            if (auditSearch) {
                auditSearch.addEventListener('input', function () {
                    auditCurrentPage = 1;
                    applyAuditFilters();
                });
            }

            if (auditDateFrom) {
                auditDateFrom.addEventListener('change', function () {
                    auditCurrentPage = 1;
                    applyAuditFilters();
                });
            }

            if (auditDateTo) {
                auditDateTo.addEventListener('change', function () {
                    auditCurrentPage = 1;
                    applyAuditFilters();
                });
            }

            if (auditUserFilter) {
                auditUserFilter.addEventListener('input', function () {
                    auditCurrentPage = 1;
                    applyAuditFilters();
                });
            }

            if (auditActionFilter) {
                auditActionFilter.addEventListener('change', function () {
                    auditCurrentPage = 1;
                    applyAuditFilters();
                });
            }

            if (auditModuleFilter) {
                auditModuleFilter.addEventListener('change', function () {
                    auditCurrentPage = 1;
                    applyAuditFilters();
                });
            }

            clearAuditBtn.addEventListener('click', function () {
                if (!confirm('Clear audit trail?')) return;
                writeAudit([]);
                auditCurrentPage = 1;
                auditCache = [];
                appendAudit({
                    action: 'clear',
                    module: 'audit',
                    user: user,
                    tsIso: new Date().toISOString(),
                    details: 'Cleared audit trail'
                });
            });

            if (auditBody) {
                auditBody.addEventListener('click', function (e) {
                    var target = e.target;
                    if (!target) return;
                    if (!target.matches('button[data-action="toggle-audit"][data-id]')) return;
                    var id = target.getAttribute('data-id');
                    if (!id) return;
                    var rows = auditBody.querySelectorAll('tr.audit-detail');
                    for (var i = 0; i < rows.length; i++) {
                        if (String(rows[i].getAttribute('data-parent-id') || '') !== String(id)) continue;
                        rows[i].style.display = rows[i].style.display === 'none' ? '' : 'none';
                    }
                });
            }

            if (auditPagination) {
                auditPagination.addEventListener('click', function (e) {
                    var target = e.target;
                    if (!target) return;

                    if (target.matches('button[data-page]')) {
                        var page = Number(target.getAttribute('data-page'));
                        if (!isFinite(page) || page < 1) return;
                        auditCurrentPage = page;
                        applyAuditFilters();
                        return;
                    }

                    if (target.matches('button[data-action="next"]')) {
                        var totalPages = Number(auditPagination.getAttribute('data-total-pages'));
                        if (!isFinite(totalPages) || totalPages < 1) totalPages = 1;
                        if (auditCurrentPage >= totalPages) return;
                        auditCurrentPage = auditCurrentPage + 1;
                        applyAuditFilters();
                        return;
                    }

                    if (target.matches('button[data-action="back"]')) {
                        if (auditCurrentPage <= 1) return;
                        auditCurrentPage = auditCurrentPage - 1;
                        applyAuditFilters();
                    }
                });
            }

            function escapeDelimited(value, delimiter) {
                var s = value == null ? '' : String(value);
                var del = delimiter;
                var delClass = del === '\t' ? '\\t' : del.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                var pattern = new RegExp('["\\n\\r' + delClass + ']');
                var needsQuotes = pattern.test(s) || /^\s|\s$/.test(s);
                s = s.replace(/"/g, '""');
                return needsQuotes ? '"' + s + '"' : s;
            }

            function excelSafeText(value) {
                var s = value == null ? '' : String(value);
                if (!s) return '';
                if (/^[=+\-@]/.test(s)) return "'" + s;
                return s;
            }

            function xmlEscape(value) {
                return String(value)
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&apos;');
            }

            function htmlEscape(value) {
                return String(value)
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&#39;');
            }

            function exportVisibleRowsToPdf() {
                var headCells = table.tHead ? table.tHead.rows[0].cells : [];
                var colHeaders = [];
                var colIndices = [];
                for (var h = 0; h < headCells.length; h++) {
                    var headerText = (headCells[h].innerText || '').trim();
                    if (headCells[h].style.display === 'none') continue;
                    if (normalize(headerText) === 'status') continue;
                    if (normalize(headerText) === 'action') continue;
                    colHeaders.push(headerText);
                    colIndices.push(h);
                }

                var rows = allMatchingRecordRows();
                var bodyRowsHtml = [];

                for (var r = 0; r < rows.length; r++) {
                    var tr = rows[r];
                    var tds = [];
                    for (var c = 0; c < colHeaders.length; c++) {
                        var txt = '';
                        var idx = colIndices[c];
                        if (tr.cells[idx]) txt = (tr.cells[idx].innerText || '').trim();
                        tds.push('<td>' + htmlEscape(txt) + '</td>');
                    }
                    bodyRowsHtml.push('<tr>' + tds.join('') + '</tr>');
                }

                var now = new Date();
                var yyyy = String(now.getFullYear());
                var mm = String(now.getMonth() + 1).padStart(2, '0');
                var dd = String(now.getDate()).padStart(2, '0');
                var dateStr = yyyy + '-' + mm + '-' + dd;

                var ths = [];
                for (var i = 0; i < colHeaders.length; i++) {
                    ths.push('<th>' + htmlEscape(colHeaders[i]) + '</th>');
                }

                var logoSrc = 'images/logo-v1.png';
                var reportHtml = '';
                reportHtml += '<!doctype html><html><head><meta charset="utf-8">';
                reportHtml += '<title>SSS Inventory Records - ' + htmlEscape(dateStr) + '</title>';
                reportHtml += '<style>';
                reportHtml += 'body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:24px;}';
                reportHtml += '.header{display:flex;align-items:center;gap:14px;margin-bottom:16px;}';
                reportHtml += '.header img{height:40px;width:auto;}';
                reportHtml += '.title{font-size:18px;font-weight:700;line-height:1.2;}';
                reportHtml += '.sub{font-size:12px;color:#475569;margin-top:2px;}';
                reportHtml += 'table{width:100%;border-collapse:collapse;font-size:11px;}';
                reportHtml += 'th,td{border:1px solid #cbd5e1;padding:6px 8px;vertical-align:top;}';
                reportHtml += 'th{background:#f1f5f9;font-weight:700;text-align:left;position:sticky;top:0;}';
                reportHtml += '@page{size:landscape;margin:12mm;}';
                reportHtml += '@media print{body{margin:0;} .no-print{display:none;}}';
                reportHtml += '</style>';
                reportHtml += '</head><body>';
                reportHtml += '<div class="header">';
                reportHtml += '<img src="' + htmlEscape(logoSrc) + '" alt="SSS">';
                reportHtml += '<div><div class="title">SSS Inventory Records</div><div class="sub">Export date: ' + htmlEscape(dateStr) + ' | Rows: ' + String(bodyRowsHtml.length) + '</div></div>';
                reportHtml += '</div>';
                reportHtml += '<table><thead><tr>' + ths.join('') + '</tr></thead><tbody>' + bodyRowsHtml.join('') + '</tbody></table>';
                reportHtml += '<script>window.onload=function(){setTimeout(function(){window.print();},200);};<\/script>';
                reportHtml += '</body></html>';

                var win = window.open('', '_blank');
                if (!win) {
                    alert('Popup blocked. Please allow popups to export PDF.');
                    return;
                }
                win.document.open();
                win.document.write(reportHtml);
                win.document.close();
            }

            function exportVisibleRowsToSpreadsheetXml() {
                var headCells = table.tHead ? table.tHead.rows[0].cells : [];
                var colHeaders = [];
                var colKeys = [];
                var colIndices = [];
                var colTypes = [];

                for (var h = 0; h < headCells.length; h++) {
                    var headerText = (headCells[h].innerText || '').trim();
                    if (headCells[h].style.display === 'none') continue;
                    if (normalize(headerText) === 'status') continue;
                    if (normalize(headerText) === 'action') continue;
                    colHeaders.push(headerText);
                    colKeys.push(normalize(headerText));
                    colIndices.push(h);
                    colTypes.push(String(headCells[h].getAttribute('data-col-type') || ''));
                }

                var rows = table.tBodies[0].rows;
                var visibleRows = [];
                for (var r = 0; r < rows.length; r++) {
                    if (rows[r].style.display === 'none') continue;
                    visibleRows.push(rows[r]);
                }

                var parts = [];
                parts.push('<?xml version="1.0" encoding="UTF-8"?>');
                parts.push('<?mso-application progid="Excel.Sheet"?>');
                parts.push('<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" xmlns:html="http://www.w3.org/TR/REC-html40">');
                parts.push('<Worksheet ss:Name="Records">');
                parts.push('<Table>');

                parts.push('<Row>');
                for (var i = 0; i < colHeaders.length; i++) {
                    parts.push('<Cell><Data ss:Type="String">' + xmlEscape(colHeaders[i]) + '</Data></Cell>');
                }
                parts.push('</Row>');

                for (var vr = 0; vr < visibleRows.length; vr++) {
                    var tr = visibleRows[vr];
                    parts.push('<Row>');
                    for (var c = 0; c < colKeys.length; c++) {
                        var cellText = '';
                        var idx = colIndices[c];
                        if (tr.cells[idx]) cellText = (tr.cells[idx].innerText || '').trim();

                        var key = colKeys[c];
                        var colType = colTypes[c] || '';
                        if (key === 'acqcst' || key === 'accdep' || key === 'bvalue' || colType === 'number' || colType === 'decimal') {
                            var n = Number(String(cellText).replace(/,/g, ''));
                            if (isFinite(n)) {
                                parts.push('<Cell><Data ss:Type="Number">' + String(n) + '</Data></Cell>');
                            } else {
                                parts.push('<Cell><Data ss:Type="String">' + xmlEscape(excelSafeText(cellText)) + '</Data></Cell>');
                            }
                        } else {
                            parts.push('<Cell><Data ss:Type="String">' + xmlEscape(excelSafeText(cellText)) + '</Data></Cell>');
                        }
                    }
                    parts.push('</Row>');
                }

                parts.push('</Table>');
                parts.push('</Worksheet>');
                parts.push('</Workbook>');

                var xml = parts.join('');
                var blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
                var url = URL.createObjectURL(blob);

                var d = new Date();
                var yyyy = String(d.getFullYear());
                var mm = String(d.getMonth() + 1).padStart(2, '0');
                var dd = String(d.getDate()).padStart(2, '0');
                var filename = 'sss-inventory-records-' + yyyy + '-' + mm + '-' + dd + '.xml';

                var a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () {
                    URL.revokeObjectURL(url);
                }, 0);
            }

            function exportVisibleRowsToDelimited(format) {
                var delimiter = ',';
                var extension = 'csv';
                var addSepLine = false;

                if (format === 'excel_csv_sep') {
                    delimiter = ',';
                    extension = 'csv';
                    addSepLine = true;
                } else if (format === 'calc_csv') {
                    delimiter = ';';
                    extension = 'csv';
                } else if (format === 'tsv') {
                    delimiter = '\t';
                    extension = 'tsv';
                }

                var headCells = table.tHead ? table.tHead.rows[0].cells : [];
                var headers = [];
                var colIndices = [];
                var colHeaderNames = [];
                var colTypes = [];
                for (var h = 0; h < headCells.length; h++) {
                    if (headCells[h].style.display === 'none') continue;
                    var name = excelSafeText(headCells[h].innerText);
                    if (normalize(name) === 'status') continue;
                    if (normalize(name) === 'action') continue;
                    headers.push(escapeDelimited(name, delimiter));
                    colIndices.push(h);
                    colHeaderNames.push(normalize(headCells[h].innerText));
                    colTypes.push(String(headCells[h].getAttribute('data-col-type') || ''));
                }

                var lines = [];
                if (addSepLine) {
                    lines.push('sep=' + delimiter);
                }
                lines.push(headers.join(delimiter));

                var rows = table.tBodies[0].rows;
                for (var r = 0; r < rows.length; r++) {
                    if (rows[r].style.display === 'none') continue;

                    var out = [];
                    for (var c = 0; c < colIndices.length; c++) {
                        var idx = colIndices[c];
                        var text = rows[r].cells[idx] ? rows[r].cells[idx].innerText : '';
                        var headerName = colHeaderNames[c] || '';
                        var colType = colTypes[c] || '';

                        if (headerName === 'acqcst' || headerName === 'accdep' || headerName === 'bvalue' || colType === 'number' || colType === 'decimal') {
                            out.push(escapeDelimited(text.replace(/,/g, ''), delimiter));
                        } else {
                            out.push(escapeDelimited(excelSafeText(text), delimiter));
                        }
                    }
                    lines.push(out.join(delimiter));
                }

                var content = '\ufeff' + lines.join('\r\n');
                var mime = format === 'tsv' ? 'text/tab-separated-values;charset=utf-8;' : 'text/csv;charset=utf-8;';
                var blob = new Blob([content], { type: mime });
                var url = URL.createObjectURL(blob);

                var d = new Date();
                var yyyy = String(d.getFullYear());
                var mm = String(d.getMonth() + 1).padStart(2, '0');
                var dd = String(d.getDate()).padStart(2, '0');
                var filename = 'sss-inventory-records-' + yyyy + '-' + mm + '-' + dd + '.' + extension;

                var a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () {
                    URL.revokeObjectURL(url);
                }, 0);
            }

            exportBtn.addEventListener('click', function () {
                var visibleCount = 0;
                if (exportFormat.value === 'pdf') {
                    visibleCount = allMatchingRecordRows().length;
                } else {
                    var rows = table.tBodies[0].rows;
                    for (var i = 0; i < rows.length; i++) {
                        if (rows[i].style.display === 'none') continue;
                        visibleCount++;
                    }
                }

                appendAudit({
                    action: 'export',
                    module: 'records',
                    user: user,
                    tsIso: new Date().toISOString(),
                    details: 'Format: ' + exportFormat.value + ' | Rows: ' + String(visibleCount)
                });

                if (exportFormat.value === 'spreadsheet_xml') {
                    exportVisibleRowsToSpreadsheetXml();
                } else if (exportFormat.value === 'pdf') {
                    exportVisibleRowsToPdf();
                } else {
                    exportVisibleRowsToDelimited(exportFormat.value);
                }
            });

            clearRecordsBtn.addEventListener('click', function () {
                if (!confirm('Clear all saved records?')) return;
                var count = currentRecords().length;
                appendAudit({
                    action: 'clear',
                    module: 'records',
                    user: user,
                    tsIso: new Date().toISOString(),
                    details: 'Cleared records: ' + String(count)
                });
                writeRecords([]);
                renderRecords([]);
                applyFilter(search.value);
            });

            tbody.addEventListener('click', function (e) {
                var target = e.target;
                if (!target) return;

                var auditBtn = target.closest ? target.closest('button[data-action="open-record-audit"][data-id]') : null;
                if (auditBtn) {
                    var rid = auditBtn.getAttribute('data-id');
                    var label = auditBtn.getAttribute('data-label') || '';
                    var latest = findLatestUpdateAuditForRecordId(rid);
                    if (!latest) {
                        openRecordAuditModal(null, label, rid);
                    } else {
                        openRecordAuditModal(latest, label, rid);
                    }
                    return;
                }

                if (target.matches('button[data-action="delete"][data-id]')) {
                    var id = target.getAttribute('data-id');
                    var records = currentRecords();
                    var deleted = null;
                    for (var j = 0; j < records.length; j++) {
                        if (String(records[j].id) === String(id)) {
                            deleted = records[j];
                            break;
                        }
                    }
                    var next = [];
                    for (var i = 0; i < records.length; i++) {
                        if (String(records[i].id) !== String(id)) next.push(records[i]);
                    }

                    var changes = [];
                    if (deleted) {
                        var keys = ['deptcd', 'deptbranch', 'tmnum', 'description', 'sernum', 'oldppronum', 'pronum', 'acqdte', 'acqcst', 'accdep', 'bvalue', 'usercd', 'lastname', 'firstname', 'middlename'];
                        for (var k = 0; k < keys.length; k++) {
                            var key = keys[k];
                            changes.push({
                                field: key,
                                oldValue: deleted[key] == null ? '' : String(deleted[key]),
                                newValue: ''
                            });
                        }
                    }

                    appendAudit({
                        action: 'delete',
                        module: 'records',
                        user: user,
                        tsIso: new Date().toISOString(),
                        recordId: id,
                        recordLabel: deleted ? (String(deleted.deptcd || '') + ' / ' + String(deleted.tmnum || '')) : '',
                        changes: changes,
                        details: deleted ? ('Deleted record PRONUM: ' + String(deleted.pronum || '')) : 'Deleted record'
                    });

                    writeRecords(next);
                    renderRecords(next);
                    applyFilter(search.value);
                }
            });

            var initial = currentRecords();
            auditCache = readAudit();
            renderRecords(initial);
            currentPage = 1;
            applyFilter(search.value);
            applyAuditFilters();
        })();

