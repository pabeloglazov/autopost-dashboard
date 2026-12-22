/**
 * Autopost — Павел Белоглазов
 * Instagram Stories (@pabeloglazov = "imm", @pabeloglazov_injury = "pi", @futurepeoplemusic = "future")
 * + Threads (@pabeloglazov = "main", Threads ФЬЮЧЕ = "future", @pabeloglazov_eventhost = "host")
 * + журнал публикаций, сбор статистики и данные для панели/задач.
 *
 * Script Properties (Project Settings → Script properties):
 *   SECRET        — ключ ежедневных задач Claude (публикация, очередь, сводка)
 *   READ_KEY      — ключ панели (только чтение статистики); создаётся в setup()
 *   TOKEN_IMM     — токен Instagram @pabeloglazov
 *   TOKEN_PI      — токен Instagram @pabeloglazov_injury
 *   TOKEN_THREADS — токен Threads @pabeloglazov
 *   TOKEN_FUTURE  — токен Instagram @futurepeoplemusic (ФЬЮЧЕ)
 *   TOKEN_THREADS_FUTURE — токен Threads ФЬЮЧЕ
 *   TOKEN_THREADS_HOST — токен Threads @pabeloglazov_eventhost (ведущий)
 *   FOLDER_ID     — создаётся автоматически (папка в Google Drive)
 */

const API = 'https://graph.instagram.com/v21.0';
const THREADS_API = 'https://graph.threads.net/v1.0';
const PROPS = PropertiesService.getScriptProperties();

/* ===================== HTTP ===================== */

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad json' }); }
  try {
    if (body.action === 'future_feed_status') {
      if (!body.read_key || body.read_key !== PROPS.getProperty('READ_KEY')) return out_({ok:false,error:'forbidden'});
      return out_(futureStatus_());
    }
    // панель: только чтение по READ_KEY
    if (body.action === 'analytics') {
      if (!body.read_key || body.read_key !== PROPS.getProperty('READ_KEY')) return out_({ ok: false, error: 'forbidden' });
      return out_(analytics_(body.days || 30));
    }
    // панель: удалённые посты, журнал выводов, стоп-лист и чистка (только чтение)
    if (body.action === 'dash_extra') {
      if (!body.read_key || body.read_key !== PROPS.getProperty('READ_KEY')) return out_({ ok: false, error: 'forbidden' });
      return out_(dashExtra_(body.days || 30));
    }
    // панель: входящие комментарии и лиды (чтение по READ_KEY, решения по APPROVE_KEY)
    if (body.action === 'dash_inbox') {
      if (!body.read_key || body.read_key !== PROPS.getProperty('READ_KEY')) return out_({ ok: false, error: 'forbidden' });
      return out_(dashInbox_());
    }
    if (['approve_check', 'inbox_decide', 'lead_set'].indexOf(body.action) >= 0) return out_(approveAction_(body));
    // панель: профиль Threads и поиск по ключевым словам (только чтение)
    if (body.action === 'threads_me' || body.action === 'threads_search') {
      const ok = (body.read_key && body.read_key === PROPS.getProperty('READ_KEY')) || (body.key && body.key === PROPS.getProperty('SECRET'));
      if (!ok) return out_({ ok: false, error: 'forbidden' });
      return out_(body.action === 'threads_me' ? threadsMe_() : threadsSearch_(body.q, body.search_type, body.limit));
    }
    if (!body.key || body.key !== PROPS.getProperty('SECRET')) return out_({ ok: false, error: 'forbidden' });
    const inbox = inboxAction_(body); if (inbox) return out_(inbox);
    if (body.action === 'news_set') { PROPS.setProperty('NEWS_OFF_' + body.account, body.on ? '0' : '1'); return out_({ ok: true, account: body.account, news: !newsOff_(body.account) }); }
    if (body.action === 'ping' && newsOff_(body.account)) return out_({ ok: false, disabled: true, error: NEWS_OFF_MSG_ });
    if (body.action === 'story' && newsOff_(body.account) && String((body.meta || {}).format || 'news') === 'news') return out_({ ok: false, disabled: true, error: NEWS_OFF_MSG_ });
    if (body.action === 'ping') return out_(ping_(body.account));
    if (body.action === 'story') return out_(publishStory_(body.account, body.image_b64, body.name || 'story', body.meta || {}));
    if (body.action === 'threads_ping') return out_(threadsPing_(body.account));
    if (body.action === 'topics_get') return out_(topicsGet_(body.days || 14, body.dir));
    if (body.action === 'topics_add') return out_(topicsAdd_(body.topics || []));
    if (body.action === 'lessons_get') return out_(lessonsGet_(body.scope));
    if (body.action === 'lessons_set') return out_(lessonsSet_(body.scope, body.lessons || []));
    if (body.action === 'threads_deleted') return out_(threadsDeleted_(body.account, body.days));
    if (body.action === 'stop_get') return out_(stopGet_(body.scope));
    if (body.action === 'stop_set') return out_(stopSet_(body.scope, body.items || []));
    if (body.action === 'reels_sync') return out_(reelsSync(true));
    if (body.action === 'followers_sync') return out_(followersSync_());
    if (body.action === 'night_status_set') return out_(nightStatusSet_(body));
    if (body.action === 'night_status_get') return out_({ ok: true, status: nightStatusGet_() });
    if (body.action === 'ideas_set') return out_(ideasSet_(body.date, body.items || []));
    if (body.action === 'ideas_get') return out_({ ok: true, days: ideasGet_(body.days || 3) });
    if (body.action === 'bench_add') return out_(benchAdd_(body.items || []));
    if (body.action === 'bench_get') return out_({ ok: true, items: benchGet_(body.days || 14, body.platform || '', body.scope || '') });
    if (body.action === 'threads_auth_url') return out_({ ok: true, url: threadsAuthUrl_(body.account || 'future') });
    if (body.action === 'comp_list') return out_({ ok: true, list: compList_() });
    if (body.action === 'comp_add') return out_({ ok: true, list: compAdd_(body.items || body.usernames || []) });
    if (body.action === 'comp_remove') return out_({ ok: true, list: compRemove_(body.usernames || []) });
    if (body.action === 'comp_sync') return out_(compSync(true));
    if (body.action === 'comp_feed') return out_(compFeed_(body.days || 30, body.group || '', !!body.full));
    if (body.action === 'comp_mark') return out_(compMark_(body.ids || [], body.note));
    if (body.action === 'fb_token_expires') { if (body.date) PROPS.setProperty('TOKEN_FB_EXPIRES', String(body.date)); ensureCompTrigger_(); return out_({ ok: true, token: fbTokenInfo_() }); }
    if (body.action === 'fb_check') return out_({ ok: true, me: fbGet_(FB_IG_ID, { fields: 'username,followers_count' }), token: fbTokenInfo_() });
    if (body.action === 'reels_summary') return out_(reelsSummary_(body.account, body.days));
    if (body.action === 'reels_meta') return out_(reelsMeta_(body.items || []));
    if (body.action === 'threads_queue') return out_(threadsQueue_(body.posts || [], body.account));
    if (body.action === 'threads_status') return out_(threadsStatus_(body.account));
    if (body.action === 'threads_prune') return out_(threadsPrune_(body.account, body.min_hours, body.max_hours, body.dry_run));
    if (body.action === 'prune_status') return out_(pruneStatus_());
    if (body.action === 'prune_now') return out_(Object.assign({ ok: true }, autoPrune(true)));
    if (body.action === 'prune_auto') { PROPS.setProperty('AUTO_PRUNE_OFF', body.on === false ? '1' : '0'); return out_(pruneStatus_()); }
    if (body.action === 'insights_summary') return out_(insightsSummary_(body.days || 14, body.scope));
    if (body.action === 'collect_now') { collectInsights(); return out_({ ok: true, last: JSON.parse(PROPS.getProperty('INSIGHTS_LAST') || 'null') }); }
    if (body.action === 'records_add') {
      (body.records || []).forEach(function (r) { addRecord_(Object.assign({ metrics: {}, metrics_at: null }, r)); });
      return out_({ ok: true, added: (body.records || []).length });
    }
    return out_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

/* ---------- Вход в Threads со всеми правами (включая удаление) ---------- */
const THREADS_APP_ID = '2163376634237253';
const AUTOPOST_URL = 'https://script.google.com/macros/s/AKfycbxb8j2Bj9GO_wBpSwGGP6z9xsxTX8thxRUcG_1RUZf6wU_Zp8TLBSEoxB5lL5laygPw/exec';
const THREADS_SCOPES = 'threads_basic,threads_content_publish,threads_manage_replies,threads_read_replies,threads_manage_insights,threads_delete,threads_keyword_search';
function threadsAuthUrl_(account) {
  const state = thAcc_(account) + '.' + Utilities.getUuid().slice(0, 8);
  PROPS.setProperty('TH_OAUTH_STATE', state);
  CacheService.getScriptCache().put('TH_OAUTH_STATE', state, 21600);
  return 'https://threads.net/oauth/authorize?client_id=' + THREADS_APP_ID + '&redirect_uri=' + encodeURIComponent(AUTOPOST_URL) +
    '&scope=' + encodeURIComponent(THREADS_SCOPES) + '&response_type=code&state=' + encodeURIComponent(state);
}
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.code || p.error) return threadsOauthDone_(p);
  return out_({ ok: true, service: 'autopost' });
}
function threadsOauthDone_(p) {
  const esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  const html = function (t) { return HtmlService.createHtmlOutput('<div style="font:16px system-ui,sans-serif;padding:40px;max-width:560px;line-height:1.5">' + esc(t) + '</div>'); };
  if (p.error) return html('Вход отменён: ' + (p.error_description || p.error));
  const st = CacheService.getScriptCache().get('TH_OAUTH_STATE') || PROPS.getProperty('TH_OAUTH_STATE') || '';
  if (!p.state || p.state !== st) return html('Ссылка устарела. Попросите новую.');
  const acc = st.split('.')[0];
  const secret = PROPS.getProperty('THREADS_APP_SECRET');
  if (!secret) return html('В свойствах скрипта нет THREADS_APP_SECRET.');
  try {
    const r = UrlFetchApp.fetch('https://graph.threads.net/oauth/access_token', { method: 'post', muteHttpExceptions: true,
      payload: { client_id: THREADS_APP_ID, client_secret: secret, grant_type: 'authorization_code', redirect_uri: AUTOPOST_URL, code: String(p.code).replace(/#_$/, '') } });
    const j = JSON.parse(r.getContentText() || '{}');
    if (!j.access_token) throw new Error('обмен кода: ' + r.getContentText().slice(0, 300));
    const r2 = UrlFetchApp.fetch('https://graph.threads.net/access_token?grant_type=th_exchange_token&client_secret=' + encodeURIComponent(secret) + '&access_token=' + encodeURIComponent(j.access_token), { muteHttpExceptions: true });
    const j2 = JSON.parse(r2.getContentText() || '{}');
    if (!j2.access_token) throw new Error('долгий токен: ' + r2.getContentText().slice(0, 300));
    const me = JSON.parse(UrlFetchApp.fetch('https://graph.threads.net/v1.0/me?fields=username&access_token=' + encodeURIComponent(j2.access_token), { muteHttpExceptions: true }).getContentText() || '{}');
    const want = { future: 'futurepeoplemusic', host: 'pabeloglazov_eventhost' }[acc] || 'pabeloglazov';
    if (me.username !== want) return html('Вы вошли как @' + me.username + ', а нужен @' + want + '. Переключите аккаунт в Threads и попросите новую ссылку.');
    PROPS.setProperty(thTokenKey_(acc), j2.access_token);
    PROPS.deleteProperty('TH_OAUTH_STATE');
    CacheService.getScriptCache().remove('TH_OAUTH_STATE');
    return html('Готово: токен @' + me.username + ' обновлён со всеми правами, включая удаление. Окно можно закрыть.');
  } catch (err) { return html('Ошибка: ' + String(err.message || err)); }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================== Хранилище (JSON в Google Drive) ===================== */

function folder_() {
  let id = PROPS.getProperty('FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder('IG Autopost (не удалять)');
  PROPS.setProperty('FOLDER_ID', f.getId());
  return f;
}
function jsonFile_(name) {
  const it = folder_().getFilesByName(name);
  if (it.hasNext()) return it.next();
  return folder_().createFile(name, '[]', 'application/json');
}
function readJson_(name) { return JSON.parse(jsonFile_(name).getBlob().getDataAsString() || '[]'); }
function writeJson_(name, data) { jsonFile_(name).setContent(JSON.stringify(data)); }
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ===================== Журнал публикаций ===================== */
// запись: {id, platform:'ig'|'threads', account, kind:'story'|'news'|'trend', dir:'IMM'|'PI'|'USA', format, tag, title, text, at, metrics:{}, metrics_at}

function addRecord_(rec) {
  withLock_(function () {
    const all = readJson_('analytics.json');
    all.push(rec);
    const keep = Date.now() - 120 * 24 * 3600 * 1000;
    writeJson_('analytics.json', all.filter(function (r) { return new Date(r.at).getTime() >= keep; }));
  });
}

/* ===================== Instagram Stories ===================== */

function token_(account) {
  const key = account === 'pi' ? 'TOKEN_PI' : account === 'imm' ? 'TOKEN_IMM' : account === 'future' ? 'TOKEN_FUTURE' : null;
  if (!key) throw new Error('unknown account: ' + account);
  const t = PROPS.getProperty(key);
  if (!t) throw new Error(key + ' is not set');
  return t;
}

function ping_(account) {
  const r = api_('get', '/me?fields=user_id,username,account_type', token_(account));
  return { ok: true, account: account, username: r.username, account_type: r.account_type, user_id: r.user_id };
}

function publishStory_(account, b64, name, meta) {
  if (!b64) throw new Error('no image');
  const token = token_(account);
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', name + '.jpg');
  const file = folder_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const url = 'https://lh3.googleusercontent.com/d/' + file.getId();

  const c = api_('post', '/me/media', token, { image_url: url, media_type: 'STORIES' });
  let status = '';
  for (let i = 0; i < 20; i++) {
    status = api_('get', '/' + c.id + '?fields=status_code', token).status_code;
    if (status === 'FINISHED') break;
    if (status === 'ERROR' || status === 'EXPIRED') throw new Error('container ' + status);
    Utilities.sleep(3000);
  }
  if (status !== 'FINISHED') throw new Error('container not ready: ' + status);
  const p = api_('post', '/me/media_publish', token, { creation_id: c.id });
  addRecord_({
    id: p.id, platform: 'ig', account: account, kind: 'story',
    dir: meta.dir || '', format: meta.format || 'news', tag: meta.tag || '', title: meta.title || '', text: meta.text || '',
    name: name, at: new Date().toISOString(), metrics: {}, metrics_at: null
  });
  return { ok: true, account: account, media_id: p.id, name: name };
}

function api_(method, path, token, payload) {
  const sep = path.indexOf('?') >= 0 ? '&' : '?';
  const opts = { method: method, muteHttpExceptions: true };
  let url = API + path;
  if (method === 'get') {
    url += sep + 'access_token=' + encodeURIComponent(token);
  } else {
    opts.payload = Object.assign({}, payload || {}, { access_token: token });
  }
  const res = UrlFetchApp.fetch(url, opts);
  const data = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() >= 400 || data.error) {
    throw new Error('IG API ' + res.getResponseCode() + ': ' + (data.error ? data.error.message : res.getContentText()));
  }
  return data;
}

/* ===================== Журнал тем (защита от повторов) ===================== */

/** dir не указан — темы Павла (всё, кроме FUT*); dir = 'FUT' / 'FUTTH' — только темы ФЬЮЧЕ (сторис / Threads). */
function topicsGet_(days, dir) {
  const cutoff = Date.now() - days * 24 * 3600 * 1000;
  const all = readJson_('topics_log.json');
  return { ok: true, topics: all.filter(function (t) {
    if (new Date(t.date).getTime() < cutoff) return false;
    return dir ? t.dir === dir : String(t.dir || '').indexOf('FUT') !== 0;
  }) };
}

function topicsAdd_(items) {
  return withLock_(function () {
    const all = readJson_('topics_log.json');
    const keep = Date.now() - 60 * 24 * 3600 * 1000;
    const merged = all.concat(items).filter(function (t) { return new Date(t.date).getTime() >= keep; });
    writeJson_('topics_log.json', merged);
    return { ok: true, added: items.length, total: merged.length };
  });
}

/* ===================== Журнал выводов (чему научились) ===================== */
// scope: 'future' (ФЬЮЧЕ) или 'pavel'. Урок: {area:'threads'|'stories', rule, evidence, added, updated}.
// lessons_set заменяет весь список (так задача может и добавлять, и удалять устаревшие выводы), максимум 40.

function scope_(s) { return s === 'future' || s === 'host' ? s : 'pavel'; }
function lessonsFile_(scope) { return 'lessons_' + scope_(scope) + '.json'; }

function lessonsGet_(scope) {
  return { ok: true, scope: scope_(scope), lessons: readJson_(lessonsFile_(scope)) };
}

function lessonsSet_(scope, lessons) {
  if (!Array.isArray(lessons)) throw new Error('lessons must be an array');
  // Правила reels и feed пишут отдельные ночные задачи: если в новом списке правил этой area нет, сохраняем прежние.
  let old = null;
  ['reels', 'feed'].forEach(function (area) {
    if (lessons.some(function (l) { return l && l.area === area; })) return;
    if (old === null) { try { old = readJson_(lessonsFile_(scope)); } catch (e) { old = []; } if (!Array.isArray(old)) old = []; }
    const keep = old.filter(function (l) { return l && l.area === area; });
    lessons = keep.concat(lessons);
  });
  const now = new Date().toISOString();
  const clean = lessons.slice(0, 60).map(function (l) {
    return { area: String(l.area || ''), rule: String(l.rule || '').slice(0, 400), evidence: String(l.evidence || '').slice(0, 300),
      added: l.added || now, updated: now };
  }).filter(function (l) { return l.rule; });
  return withLock_(function () {
    const f = lessonsFile_(scope);
    const hist = readJson_(f.replace('.json', '_history.json'));
    hist.push({ at: now, lessons: readJson_(f) });
    writeJson_(f.replace('.json', '_history.json'), hist.slice(-60));
    writeJson_(f, clean);
    return { ok: true, scope: scope_(scope), count: clean.length };
  });
}

/* ===================== Threads: очередь и публикация ===================== */
// Аккаунты Threads: 'main' (@pabeloglazov, по умолчанию) и 'future' (ФЬЮЧЕ). У каждого своя очередь и свой таймер-интервал.

function thAcc_(account) { return account === 'future' || account === 'host' ? account : 'main'; }
function thSuffix_(account) { const a = thAcc_(account); return a === 'main' ? '' : '_' + a; }
function thQueueFile_(account) { return 'threads_queue' + thSuffix_(account) + '.json'; }
function thLogFile_(account) { return 'threads_log' + thSuffix_(account) + '.json'; }
function thTokenKey_(account) { return 'TOKEN_THREADS' + thSuffix_(account).toUpperCase(); }
function thLastKey_(account) { return 'THREADS' + thSuffix_(account).toUpperCase() + '_LAST_AT'; }
function thRecAccount_(account) { const a = thAcc_(account); return a === 'main' ? 'threads' : a; }

function threadsPing_(account) {
  const t = PROPS.getProperty(thTokenKey_(account));
  if (!t) throw new Error(thTokenKey_(account) + ' is not set');
  const me = threadsApi_('get', '/me?fields=id,username', t);
  return { ok: true, account: thAcc_(account), username: me.username, id: me.id };
}

function threadsQueue_(posts, account) {
  return withLock_(function () {
    const q = readJson_(thQueueFile_(account));
    posts.forEach(function (p) {
      const o = typeof p === 'string' ? { text: p } : p;
      const text = String(o.text || '').trim().slice(0, 490);
      if (text) q.push({ text: text, kind: o.kind || '', dir: o.dir || '', format: o.format || '', added: new Date().toISOString() });
    });
    writeJson_(thQueueFile_(account), q);
    return { ok: true, account: thAcc_(account), queued: posts.length, queue_length: q.length };
  });
}

function threadsStatus_(account) {
  const q = readJson_(thQueueFile_(account));
  const log = readJson_(thLogFile_(account));
  return { ok: true, account: thAcc_(account), queue_length: q.length, last: log.slice(-5), token_set: !!PROPS.getProperty(thTokenKey_(account)) };
}

/** Таймер (каждые 10 минут): по одному посту в каждый аккаунт Threads, очередь распределяется равномерно до 22:00 PT. */
function threadsTick() {
  ['main', 'future', 'host'].forEach(function (a) {
    try { threadsTickFor_(a); } catch (e) { console.warn('threadsTick ' + a + ': ' + (e.message || e)); }
    try { inboxSend_(a, 3); } catch (e) { console.warn('inboxSend ' + a + ': ' + (e.message || e)); }
  });
  try { futureTick_(); } catch (_) { console.warn('Check Future feed status'); }
}

// Окно публикации: Павел — 7:00–22:00 по Калифорнии, ФЬЮЧЕ — 9:00–23:00 по Москве (аудитория в России и СНГ).
function thWindow_(account) {
  if (thAcc_(account) === 'host') return { tz: 'America/Los_Angeles', from: 8, to: 21, maxGap: 240 };
  return thAcc_(account) === 'future' ? { tz: 'Europe/Moscow', from: 9, to: 23 } : { tz: 'America/Los_Angeles', from: 7, to: 22 };
}

function threadsTickFor_(account) {
  const now = new Date();
  const w = thWindow_(account);
  const hour = Number(Utilities.formatDate(now, w.tz, 'H'));
  const minute = Number(Utilities.formatDate(now, w.tz, 'm'));
  if (hour < w.from || hour >= w.to) return;
  const token = PROPS.getProperty(thTokenKey_(account));
  if (!token) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  let published = null;
  try {
    const q = readJson_(thQueueFile_(account));
    if (!q.length) return;
    const remaining = w.to * 60 - (hour * 60 + minute);
    const interval = Math.min(w.maxGap || 30, Math.max(10, remaining / q.length));
    const last = Number(PROPS.getProperty(thLastKey_(account)) || 0);
    if (last && (now.getTime() - last) / 60000 < interval - 1) return;
    const item = q[0];
    const log = readJson_(thLogFile_(account));
    try {
      const p = thPublish_(token, item);
      q.shift();
      PROPS.setProperty(thLastKey_(account), String(Date.now()));
      log.push({ at: new Date().toISOString(), ok: true, id: p.id, text: item.text.slice(0, 80) });
      published = { id: p.id, item: item };
    } catch (err) {
      item.tries = (item.tries || 0) + 1;
      if (item.tries >= 3) q.shift();
      log.push({ at: new Date().toISOString(), ok: false, error: String(err.message || err), text: item.text.slice(0, 80) });
    }
    writeJson_(thQueueFile_(account), q);
    writeJson_(thLogFile_(account), log.slice(-300));
  } finally { lock.releaseLock(); }
  if (published) {
    const it = published.item;
    addRecord_({
      id: published.id, platform: 'threads', account: thRecAccount_(account), kind: it.kind || 'post',
      dir: it.dir || '', format: it.format || '', tag: '', title: '', text: it.text,
      media: it.poll ? 'poll' : it.image ? 'image' : 'text', topic: it.topic_tag || '', reuse_of: it.reuse_of || '',
      at: new Date().toISOString(), metrics: {}, metrics_at: null
    });
  }
}

function threadsApi_(method, path, token, payload) {
  let url = THREADS_API + path;
  const opts = { method: method, muteHttpExceptions: true };
  if (method === 'get' || method === 'delete') url += (path.indexOf('?') >= 0 ? '&' : '?') + 'access_token=' + encodeURIComponent(token);
  else opts.payload = Object.assign({}, payload || {}, { access_token: token });
  const res = UrlFetchApp.fetch(url, opts);
  const data = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() >= 400 || data.error) throw new Error('Threads API ' + res.getResponseCode() + ': ' + (data.error ? data.error.message : res.getContentText()));
  return data;
}

/**
 * Чистка Threads: удаляет опубликованные посты без единого ответа (комментария).
 * Берёт посты аккаунта возрастом от min_hours (по умолчанию 20) до max_hours (по умолчанию 72) часов,
 * перед удалением заново читает replies из API. dry_run = true — только список, без удаления.
 * Запись в analytics.json остаётся (с пометкой deleted_at), чтобы статистика и журнал выводов учились и на удалённых.
 * Нужен scope threads_delete у токена.
 */
function threadsPrune_(account, minHours, maxHours, dryRun) {
  const acc = thAcc_(account);
  const recAcc = thRecAccount_(acc);
  const token = PROPS.getProperty(thTokenKey_(acc));
  if (!token) throw new Error(thTokenKey_(acc) + ' is not set');
  const minH = Number(minHours) > 0 ? Number(minHours) : 20;
  const maxH = Number(maxHours) > 0 ? Number(maxHours) : 72;
  const now = Date.now();
  const cands = readJson_('analytics.json').filter(function (r) {
    if (r.platform !== 'threads' || r.account !== recAcc || r.deleted_at) return false;
    const age = (now - new Date(r.at).getTime()) / 3600000;
    return age >= minH && age <= maxH;
  });
  const deleted = [], kept = [], errors = [];
  cands.forEach(function (r) {
    let m = r.metrics || {};
    try { m = Object.assign({}, m, threadsInsights_(r)); } catch (e) { errors.push({ id: r.id, error: String(e.message || e).slice(0, 160) }); return; }
    const short = { id: r.id, kind: r.kind, text: String(r.text || '').slice(0, 100), views: m.views || 0, replies: m.replies || 0 };
    if (acc === 'host') { // ведущий: удаляем только посты совсем без реакций; без цифр от API не трогаем
      if (typeof m.likes !== 'number' || typeof m.replies !== 'number') { errors.push({ id: r.id, error: 'no metrics' }); return; }
      if (m.likes + m.replies + (m.reposts || 0) + (m.quotes || 0) + (m.shares || 0) > 0) { kept.push(short); return; }
    } else if ((m.replies || 0) > 0) { kept.push(short); return; }
    if (dryRun) { deleted.push(short); return; }
    try { threadsApi_('delete', '/' + r.id, token); r.deleted_at = new Date().toISOString(); r.metrics = m; r.metrics_at = r.deleted_at; deleted.push(short); }
    catch (e) { errors.push({ id: r.id, error: String(e.message || e).slice(0, 160) }); }
  });
  if (!dryRun && deleted.length) {
    const byId = {};
    cands.forEach(function (r) { if (r.deleted_at) byId[r.id] = r; });
    withLock_(function () {
      const cur = readJson_('analytics.json');
      cur.forEach(function (r) { const d = byId[r.id]; if (d && r.account === recAcc) { r.deleted_at = d.deleted_at; r.metrics = d.metrics; r.metrics_at = d.metrics_at; } });
      writeJson_('analytics.json', cur);
    });
  }
  return { ok: true, account: acc, dry_run: !!dryRun, checked: cands.length, deleted: deleted, kept: kept.length, errors: errors };
}

/* ===================== Threads: профиль и поиск трендов ===================== */

function threadsMe_() {
  const token = PROPS.getProperty('TOKEN_THREADS');
  const me = threadsApi_('get', '/me?fields=id,username,name,threads_profile_picture_url', token);
  return { ok: true, profile: me };
}

/** Поиск публичных постов Threads по ключевому слову (threads_keyword_search). search_type: TOP | RECENT */
function threadsSearch_(q, searchType, limit) {
  q = String(q || '').trim().slice(0, 100);
  if (!q) throw new Error('empty query');
  const token = PROPS.getProperty('TOKEN_THREADS');
  const st = searchType === 'RECENT' ? 'RECENT' : 'TOP';
  const n = Math.min(50, Math.max(1, Number(limit) || 25));
  const fields = 'id,text,media_type,permalink,timestamp,username,has_replies,is_quote_post,is_reply';
  const r = threadsApi_('get', '/keyword_search?q=' + encodeURIComponent(q) + '&search_type=' + st + '&limit=' + n + '&fields=' + fields, token);
  return { ok: true, q: q, search_type: st, posts: r.data || [] };
}

/* ===================== Сбор статистики ===================== */

function metricValues_(data) {
  const m = {};
  (data.data || []).forEach(function (d) {
    let v = null;
    if (d.total_value && d.total_value.value != null) v = d.total_value.value;
    else if (d.values && d.values.length) v = d.values[d.values.length - 1].value;
    if (typeof v === 'number') m[d.name] = v;
  });
  return m;
}

function igInsights_(rec) {
  const token = token_(rec.account);
  const sets = ['reach,replies,shares,total_interactions,views,navigation', 'reach,replies,shares,total_interactions,views', 'reach,replies'];
  for (let i = 0; i < sets.length; i++) {
    try { return metricValues_(api_('get', '/' + rec.id + '/insights?metric=' + sets[i], token)); } catch (e) { if (i === sets.length - 1) throw e; }
  }
}

function threadsInsights_(rec) {
  const token = PROPS.getProperty(thTokenKey_(rec.account));
  return metricValues_(threadsApi_('get', '/' + rec.id + '/insights?metric=views,likes,replies,reposts,quotes,shares', token));
}

/** Таймер (каждый час): обновляет метрики. Сторис — первые 24 часа (потом Instagram их не отдаёт), Threads — 7 дней. */
function collectInsights() {
  const all = withLock_(function () { return readJson_('analytics.json'); });
  const now = Date.now();
  const updates = {};
  const errors = [];
  all.forEach(function (r) {
    const age = (now - new Date(r.at).getTime()) / 3600000;
    const fresh = r.platform === 'ig' ? age <= 24 : age <= 24 * 7;
    if (!fresh || r.deleted_at) return;
    if (r.metrics_at && (now - new Date(r.metrics_at).getTime()) < 50 * 60000) return;
    try {
      const m = r.platform === 'ig' ? igInsights_(r) : threadsInsights_(r);
      updates[r.id + '|' + r.account] = m;
    } catch (e) { errors.push(String(e.message || e).slice(0, 160)); }
  });
  withLock_(function () {
    const cur = readJson_('analytics.json');
    cur.forEach(function (r) {
      const m = updates[r.id + '|' + r.account];
      if (m) { r.metrics = Object.assign({}, r.metrics || {}, m); r.metrics_at = new Date().toISOString(); }
    });
    writeJson_('analytics.json', cur);
  });
  PROPS.setProperty('INSIGHTS_LAST', JSON.stringify({ at: new Date().toISOString(), updated: Object.keys(updates).length, errors: errors.slice(0, 5) }));
  try { ensurePruneTrigger_(); } catch (e) {} try { ensureCompTrigger_(); } catch (e) {}
}


/* ===== Авточистка Threads: раз в день удаляет посты без комментариев ===== */
const AUTO_PRUNE_PLAN = [
  { account: 'main', tz: 'America/Los_Angeles', hour: 6 },
  { account: 'future', tz: 'Europe/Moscow', hour: 8 },
  { account: 'host', tz: 'America/Los_Angeles', hour: 6 }
];

function ensurePruneTrigger_() {
  const have = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'autoPrune'; });
  if (!have) ScriptApp.newTrigger('autoPrune').timeBased().everyHours(1).create();
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'reelsSync'; })) ScriptApp.newTrigger('reelsSync').timeBased().everyHours(6).create();
  return !have;
}

/** Таймер раз в час; для каждого аккаунта чистка срабатывает один раз в день после указанного часа. */
function autoPrune(force) {
  const forced = force === true;
  const res = {};
  AUTO_PRUNE_PLAN.forEach(function (p) {
    if (PROPS.getProperty('AUTO_PRUNE_OFF') === '1' && !forced) { res[p.account] = { skipped: 'off' }; return; }
    const now = new Date();
    const day = Utilities.formatDate(now, p.tz, 'yyyy-MM-dd');
    const hour = Number(Utilities.formatDate(now, p.tz, 'H'));
    const key = 'PRUNE_LAST_' + p.account;
    if (!forced && (hour < p.hour || PROPS.getProperty(key) === day)) { res[p.account] = { skipped: 'not due' }; return; }
    PROPS.setProperty(key, day);
    let r;
    try {
      const x = threadsPrune_(p.account, 10, 48, false);
      r = { date: day, at: now.toISOString(), checked: x.checked, deleted: x.deleted.length, kept: x.kept, errors: x.errors.length, error_sample: x.errors.slice(0, 2), deleted_sample: x.deleted.slice(0, 5) };
    } catch (e) {
      r = { date: day, at: now.toISOString(), error: String(e.message || e).slice(0, 200) };
    }
    PROPS.setProperty('PRUNE_RESULT_' + p.account, JSON.stringify(r));
    res[p.account] = r;
  });
  return res;
}

function pruneStatus_() {
  const created = ensurePruneTrigger_();
  const o = { ok: true, off: PROPS.getProperty('AUTO_PRUNE_OFF') === '1', trigger_created_now: created };
  AUTO_PRUNE_PLAN.forEach(function (p) {
    const v = PROPS.getProperty('PRUNE_RESULT_' + p.account);
    o[p.account] = Object.assign({ tz: p.tz, hour: p.hour, last_day: PROPS.getProperty('PRUNE_LAST_' + p.account) }, v ? { last: JSON.parse(v) } : {});
  });
  return o;
}

/* ===== Удалённые посты и стоп-лист тем ===== */
/** Посты Threads, удалённые чисткой (без комментариев), за последние N дней. */
function threadsDeleted_(account, days) {
  const acc = thAcc_(account);
  const recAcc = thRecAccount_(acc);
  const d = Number(days) > 0 ? Number(days) : 30;
  const since = Date.now() - d * 86400000;
  const posts = readJson_('analytics.json').filter(function (r) {
    return r.platform === 'threads' && r.account === recAcc && r.deleted_at && new Date(r.deleted_at).getTime() >= since;
  }).map(function (r) {
    const m = r.metrics || {};
    return { id: r.id, at: r.at, deleted_at: r.deleted_at, kind: r.kind || '', dir: r.dir || '', format: r.format || '', text: String(r.text || ''), views: m.views || 0, likes: m.likes || 0 };
  });
  posts.sort(function (a, b) { return new Date(b.deleted_at) - new Date(a.deleted_at); });
  return { ok: true, account: acc, days: d, count: posts.length, posts: posts.slice(0, 200) };
}

function stopFile_(scope) { return 'stop_' + scope_(scope) + '.json'; }

/** Активный стоп-лист: темы и заходы, которые провалились и временно не используются. */
function stopGet_(scope) {
  const today = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
  let all = [];
  try { all = readJson_(stopFile_(scope)); } catch (e) { all = []; }
  if (!Array.isArray(all)) all = [];
  const items = all.filter(function (x) { return !x.until || String(x.until) >= today; });
  return { ok: true, scope: scope_(scope), count: items.length, items: items };
}

function stopSet_(scope, items) {
  if (!Array.isArray(items)) throw new Error('items must be an array');
  const now = new Date().toISOString();
  const clean = items.slice(0, 60).map(function (x) {
    return { topic: String(x.topic || '').slice(0, 200), hook: String(x.hook || '').slice(0, 120), reason: String(x.reason || '').slice(0, 300), until: String(x.until || '').slice(0, 10), added: String(x.added || now).slice(0, 25) };
  }).filter(function (x) { return x.topic; });
  withLock_(function () { writeJson_(stopFile_(scope), clean); });
  return { ok: true, scope: scope_(scope), count: clean.length };
}

/** Данные для панели: журналы выводов, стоп-листы, итоги чистки. */
function dashExtra_(days) {
  const prune = {};
  AUTO_PRUNE_PLAN.forEach(function (p) {
    const v = PROPS.getProperty('PRUNE_RESULT_' + p.account);
    prune[p.account] = Object.assign({ tz: p.tz, hour: p.hour }, v ? { last: JSON.parse(v) } : {});
  });
  return {
    ok: true,
    lessons: { pavel: lessonsGet_('pavel').lessons, future: lessonsGet_('future').lessons, host: lessonsGet_('host').lessons },
    stop: { pavel: stopGet_('pavel').items, future: stopGet_('future').items, host: stopGet_('host').items },
    prune: prune,
    comp: (function () { try { return compFeed_(Math.max(days || 30, 14)); } catch (e) { return { ok: false, error: String(e.message || e) }; } })(),
    reels: reelsForDash_(days),
    reels_last: JSON.parse(PROPS.getProperty('REELS_LAST') || 'null'),
    followers: readJsonSafe_('followers.json', {}),
    night: nightStatusGet_(),
    ideas: (function () { try { return ideasGet_(3); } catch (e) { return []; } })(),
    bench: (function () { try { return benchGet_(Math.max(days || 30, 14), '', '').slice(0, 300); } catch (e) { return []; } })(),
    auto_prune_off: PROPS.getProperty('AUTO_PRUNE_OFF') === '1'
  };
}

/* ===== Reels: сбор статистики роликов Instagram ===== */
const REELS_ACCOUNTS = ['imm', 'pi', 'future'];
const REEL_FIELDS = 'id,caption,media_type,media_product_type,permalink,thumbnail_url,timestamp,like_count,comments_count';

function reelsList_(account, max) {
  const token = token_(account);
  const out = [];
  let after = '', pages = 0;
  while (pages < 4 && out.length < (max || 100)) {
    const r = api_('get', '/me/media?fields=' + REEL_FIELDS + '&limit=50' + (after ? '&after=' + encodeURIComponent(after) : ''), token);
    (r.data || []).forEach(function (x) { if (x.media_product_type === 'REELS' || x.media_type === 'VIDEO') out.push(x); });
    after = r.paging && r.paging.cursors && r.paging.next ? r.paging.cursors.after : '';
    pages++;
    if (!after) break;
  }
  return out;
}

function reelInsights_(id, token) {
  const sets = [
    'views,reach,likes,comments,shares,saved,total_interactions,ig_reels_avg_watch_time,ig_reels_video_view_total_time',
    'views,reach,likes,comments,shares,saved,total_interactions',
    'reach,likes,comments,saved'
  ];
  for (let i = 0; i < sets.length; i++) {
    try { return metricValues_(api_('get', '/' + id + '/insights?metric=' + sets[i], token)); } catch (e) { if (i === sets.length - 1) throw e; }
  }
}

/** Таймер раз в 6 часов: список роликов и их статистика. Свежие ролики обновляются чаще. */
function reelsSync(force) {
  try { followersSync_(); } catch (e) {}
  const forced = force === true;
  const started = Date.now();
  const byId = {};
  let all = [];
  try { all = readJson_('reels.json'); } catch (e) { all = []; }
  if (!Array.isArray(all)) all = [];
  all.forEach(function (r) { byId[r.id + '|' + r.account] = r; });
  const errors = [];
  let calls = 0, updated = 0, seen = 0;
  REELS_ACCOUNTS.forEach(function (acc) {
    let token, list;
    try { token = token_(acc); list = reelsList_(acc, 120); } catch (e) { errors.push(acc + ': ' + String(e.message || e).slice(0, 160)); return; }
    list.forEach(function (x) {
      seen++;
      const k = x.id + '|' + acc;
      const r = byId[k] || { id: x.id, account: acc, first_seen: new Date().toISOString() };
      r.caption = String(x.caption || '').slice(0, 1200);
      r.permalink = x.permalink || r.permalink || '';
      r.thumb = x.thumbnail_url || r.thumb || '';
      r.at = x.timestamp || r.at;
      r.like_count = x.like_count || 0;
      r.comments_count = x.comments_count || 0;
      byId[k] = r;
      const ageD = (Date.now() - new Date(r.at).getTime()) / 86400000;
      const sinceH = r.metrics_at ? (Date.now() - new Date(r.metrics_at).getTime()) / 3600000 : 1e9;
      const due = forced ? sinceH > 1 : (ageD < 3 ? sinceH > 5 : ageD < 30 ? sinceH > 23 : sinceH > 24 * 7);
      if (!due || calls >= 150 || Date.now() - started > 300000) return;
      calls++;
      try { r.metrics = Object.assign({}, r.metrics || {}, reelInsights_(x.id, token)); r.metrics_at = new Date().toISOString(); updated++; }
      catch (e) { if (errors.length < 8) errors.push(acc + ' ' + x.id + ': ' + String(e.message || e).slice(0, 140)); }
    });
  });
  const merged = Object.keys(byId).map(function (k) { return byId[k]; });
  withLock_(function () { writeJson_('reels.json', merged); });
  const res = { ok: true, at: new Date().toISOString(), seen: seen, updated: updated, total: merged.length, errors: errors };
  PROPS.setProperty('REELS_LAST', JSON.stringify(res));
  return res;
}

/** Ночная смена и задачи передают, о чём ролик: тема, заход, источник. */
function reelsMeta_(items) {
  if (!Array.isArray(items)) throw new Error('items must be an array');
  let meta = {};
  try { meta = readJson_('reels_meta.json'); } catch (e) { meta = {}; }
  if (Array.isArray(meta)) meta = {};
  items.slice(0, 200).forEach(function (x) {
    if (!x || !x.id) return;
    meta[String(x.id)] = Object.assign({}, meta[String(x.id)] || {}, {
      source: String(x.source || 'manual').slice(0, 30), topic: String(x.topic || '').slice(0, 200),
      hook: String(x.hook || '').slice(0, 300), format: String(x.format || '').slice(0, 40),
      dir: String(x.dir || '').slice(0, 10), duration: Number(x.duration) || null, updated: new Date().toISOString()
    });
  });
  withLock_(function () { writeJson_('reels_meta.json', meta); });
  return { ok: true, count: Object.keys(meta).length };
}

function reelsJoined_(days) {
  let all = [], meta = {};
  try { all = readJson_('reels.json'); } catch (e) { all = []; }
  try { meta = readJson_('reels_meta.json'); } catch (e) { meta = {}; }
  if (!Array.isArray(all)) all = [];
  if (Array.isArray(meta)) meta = {};
  const since = Date.now() - (Number(days) > 0 ? Number(days) : 30) * 86400000;
  return all.filter(function (r) { return new Date(r.at).getTime() >= since; }).map(function (r) {
    const m = r.metrics || {}, md = meta[r.id] || {};
    const views = m.views || 0;
    const eng = (m.likes || r.like_count || 0) + 3 * (m.comments || r.comments_count || 0) + 4 * (m.shares || 0) + 4 * (m.saved || 0);
    return { id: r.id, account: r.account, at: r.at, caption: r.caption, permalink: r.permalink, thumb: r.thumb,
      views: views, reach: m.reach || 0, likes: m.likes || r.like_count || 0, comments: m.comments || r.comments_count || 0,
      shares: m.shares || 0, saved: m.saved || 0, avg_watch_ms: m.ig_reels_avg_watch_time || 0, total_watch_ms: m.ig_reels_video_view_total_time || 0,
      eng_rate: views ? Math.round(eng / views * 1000) / 10 : 0, metrics_at: r.metrics_at || null,
      source: md.source || 'manual', topic: md.topic || '', hook: md.hook || '', format: md.format || '', dir: md.dir || '', duration: md.duration || null };
  });
}

function reelsForDash_(days) { return reelsJoined_(Math.max(Number(days) || 30, 30)); }

/** Сводка для задач и ночной смены: что заходит в Reels. */
function reelsSummary_(account, days) {
  const acc = account || 'imm';
  const list = reelsJoined_(days || 30).filter(function (r) { return r.account === acc && r.metrics_at; });
  const grp = function (key) {
    const g = {};
    list.forEach(function (r) { const k = r[key] || '—'; g[k] = g[k] || []; g[k].push(r); });
    return Object.keys(g).map(function (k) {
      const v = g[k], n = v.length, sum = function (f) { return v.reduce(function (s, r) { return s + (r[f] || 0); }, 0); };
      return { key: k, reels: n, avg_views: Math.round(sum('views') / n), avg_watch_s: Math.round(sum('avg_watch_ms') / n / 100) / 10, avg_eng_rate: Math.round(sum('eng_rate') / n * 10) / 10, shares: sum('shares'), saved: sum('saved') };
    }).sort(function (a, b) { return b.avg_views - a.avg_views; });
  };
  const sorted = list.slice().sort(function (a, b) { return b.views - a.views; });
  const short = function (r) { return { id: r.id, at: r.at, views: r.views, avg_watch_s: Math.round(r.avg_watch_ms / 100) / 10, eng_rate: r.eng_rate, shares: r.shares, saved: r.saved, source: r.source, topic: r.topic, hook: r.hook, format: r.format, caption: String(r.caption || '').slice(0, 220), permalink: r.permalink }; };
  return { ok: true, account: acc, days: days || 30, measured: list.length,
    by_source: grp('source'), by_dir: grp('dir'), by_format: grp('format'),
    top: sorted.slice(0, 8).map(short), bottom: sorted.slice(-8).reverse().map(short), last_sync: JSON.parse(PROPS.getProperty('REELS_LAST') || 'null') };
}

/** Единая оценка поста для сравнения. */
function score_(r) {
  const m = r.metrics || {};
  if (r.platform === 'threads') return (m.likes || 0) + 3 * (m.replies || 0) + 4 * (m.reposts || 0) + 3 * (m.quotes || 0) + 2 * (m.shares || 0);
  return (m.reach || 0) * 0.05 + 3 * (m.replies || 0) + 4 * (m.shares || 0) + (m.total_interactions || 0);
}
function views_(r) { const m = r.metrics || {}; return r.platform === 'threads' ? (m.views || 0) : (m.reach || m.views || 0); }

/* ===================== Данные для панели и задач ===================== */

function analytics_(days) {
  const cutoff = Date.now() - days * 24 * 3600 * 1000;
  const recs = readJson_('analytics.json').filter(function (r) { return new Date(r.at).getTime() >= cutoff; });
  recs.forEach(function (r) { r.score = Math.round(score_(r) * 10) / 10; r.views = views_(r); });
  const qm = readJson_('threads_queue.json').map(function (x) { return { account: 'main', text: x.text, kind: x.kind, dir: x.dir, format: x.format }; });
  const qf = readJson_('threads_queue_future.json').map(function (x) { return { account: 'future', text: x.text, kind: x.kind, dir: x.dir, format: x.format }; });
  return {
    ok: true, generated: new Date().toISOString(), days: days, records: recs,
    queue: qm.concat(qf, readJson_('threads_queue_host.json').map(function (x) { return { account: 'host', text: x.text, kind: x.kind, dir: x.dir, format: x.format }; })),
    insights_last: JSON.parse(PROPS.getProperty('INSIGHTS_LAST') || 'null')
  };
}

function group_(recs, key) {
  const g = {};
  recs.forEach(function (r) {
    const k = (r[key] || '—');
    g[k] = g[k] || { n: 0, score: 0, views: 0 };
    g[k].n++; g[k].score += score_(r); g[k].views += views_(r);
  });
  return Object.keys(g).map(function (k) {
    return { key: k, posts: g[k].n, avg_score: Math.round(g[k].score / g[k].n * 10) / 10, avg_views: Math.round(g[k].views / g[k].n) };
  }).sort(function (a, b) { return b.avg_score - a.avg_score; });
}

/** Сводка для ежедневных задач: что заходит лучше всего за N дней. */
/** scope не указан — только аккаунты Павла; scope = 'future' — только ФЬЮЧЕ (Instagram и Threads). */
function insightsSummary_(days, scope) {
  const cutoff = Date.now() - days * 24 * 3600 * 1000;
  const sc = scope_(scope);
  const recs = readJson_('analytics.json').filter(function (r) {
    return new Date(r.at).getTime() >= cutoff && r.metrics_at && scope_(r.account) === sc;
  });
  const th = recs.filter(function (r) { return r.platform === 'threads'; });
  const ig = recs.filter(function (r) { return r.platform === 'ig'; });
  const sortS = function (a, b) { return score_(b) - score_(a); };
  const brief = function (r) { return { text: (r.title || r.text || '').slice(0, 160), tag: r.tag, dir: r.dir, format: r.format, kind: r.kind, account: r.account, score: Math.round(score_(r) * 10) / 10, metrics: r.metrics }; };
  return {
    ok: true, days: days, scope: sc, measured_posts: recs.length,
    threads: { by_format: group_(th, 'format'), by_dir: group_(th, 'dir'), by_kind: group_(th, 'kind'), by_media: group_(th, 'media'), by_topic: group_(th, 'topic'),
      top: th.slice().sort(sortS).slice(0, 10).map(brief), bottom: th.slice().sort(sortS).reverse().slice(0, 5).map(brief) },
    stories: { by_tag: group_(ig, 'tag'), by_dir: group_(ig, 'dir'), by_account: group_(ig, 'account'),
      top: ig.slice().sort(sortS).slice(0, 10).map(brief), bottom: ig.slice().sort(sortS).reverse().slice(0, 5).map(brief) }
  };
}

/* ===================== Токены и обслуживание ===================== */

function refreshTokens() {
  ['TOKEN_IMM', 'TOKEN_PI', 'TOKEN_FUTURE'].forEach(function (k) {
    const t = PROPS.getProperty(k);
    if (!t) return;
    const res = UrlFetchApp.fetch('https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=' + encodeURIComponent(t), { muteHttpExceptions: true });
    const d = JSON.parse(res.getContentText() || '{}');
    if (d.access_token) PROPS.setProperty(k, d.access_token);
    else console.warn(k + ' refresh failed: ' + res.getContentText());
  });
}

function refreshThreadsToken() {
  ['TOKEN_THREADS', 'TOKEN_THREADS_FUTURE', 'TOKEN_THREADS_HOST'].forEach(function (k) {
    const t = PROPS.getProperty(k);
    if (!t) return;
    const res = UrlFetchApp.fetch('https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=' + encodeURIComponent(t), { muteHttpExceptions: true });
    const d = JSON.parse(res.getContentText() || '{}');
    if (d.access_token) PROPS.setProperty(k, d.access_token);
    else console.warn(k + ' refresh failed: ' + res.getContentText());
  });
}

/** Удаляет картинки старше 7 дней (JSON-файлы не трогает). */
function cleanup() {
  const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
  const it = folder_().getFiles();
  while (it.hasNext()) { const f = it.next(); if (!/\.json$/.test(f.getName()) && f.getDateCreated().getTime() < cutoff) f.setTrashed(true); }
}

/** Таймеры Threads (существующие другие не трогает). */
function setupThreads() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'threadsTick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('threadsTick').timeBased().everyMinutes(10).create();
  const have = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  if (have.indexOf('refreshThreadsToken') < 0) ScriptApp.newTrigger('refreshThreadsToken').timeBased().everyDays(7).atHour(3).create();
  jsonFile_('threads_queue.json'); jsonFile_('threads_log.json');
  jsonFile_('threads_queue_future.json'); jsonFile_('threads_log_future.json');
}

/** Запустить один раз после обновления: аналитика (READ_KEY, analytics.json, ежечасный сбор). */
function setupAnalytics() {
  if (!PROPS.getProperty('READ_KEY')) PROPS.setProperty('READ_KEY', Utilities.getUuid().replace(/-/g, '').slice(0, 16));
  jsonFile_('analytics.json');
  const have = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  if (have.indexOf('collectInsights') < 0) ScriptApp.newTrigger('collectInsights').timeBased().everyHours(1).create();
  console.log('READ_KEY: ' + PROPS.getProperty('READ_KEY'));
}

/** Полная первичная настройка (удаляет и пересоздаёт все таймеры). */
function setup() {
  if (!PROPS.getProperty('SECRET')) PROPS.setProperty('SECRET', Utilities.getUuid().replace(/-/g, ''));
  folder_();
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('refreshTokens').timeBased().everyDays(7).atHour(3).create();
  ScriptApp.newTrigger('cleanup').timeBased().everyDays(1).atHour(4).create();
  setupThreads();
  setupAnalytics();
}


/* ===================== Конкуренты: Business Discovery ===================== */
const FB_GRAPH = 'https://graph.facebook.com/v26.0/';
const FB_APP_ID = '1505579327498585';
const FB_IG_ID = '17841410946586795'; // @pabeloglazov, через него смотрим чужие аккаунты
const COMP_GROUPS = ['imm', 'usa', 'pi', 'future'];

function compList_() { try { const l = readJson_('competitors.json'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
function compSet_(list) { writeJson_('competitors.json', list); return list; }
function compAdd_(items) {
  return withLock_(function () {
    const list = compList_(); const have = {};
    list.forEach(function (c) { have[c.username] = c; });
    (items || []).forEach(function (it) {
      if (typeof it === 'string') it = { username: it };
      const u = String(it.username || '').replace(/^@/, '').trim().toLowerCase();
      if (!u) return;
      const g = COMP_GROUPS.indexOf(it.group) >= 0 ? it.group : 'imm';
      if (have[u]) { if (it.group) have[u].group = g; if (it.note) have[u].note = it.note; }
      else { const c = { username: u, group: g, note: it.note || '', added: new Date().toISOString() }; list.push(c); have[u] = c; }
    });
    return compSet_(list);
  });
}
function compRemove_(usernames) {
  return withLock_(function () {
    const rm = {};
    (usernames || []).forEach(function (u) { rm[String(u).replace(/^@/, '').trim().toLowerCase()] = 1; });
    return compSet_(compList_().filter(function (c) { return !rm[c.username]; }));
  });
}

function fbToken_() { const t = PROPS.getProperty('TOKEN_FB'); if (!t) throw new Error('Нет TOKEN_FB в свойствах скрипта'); return t; }
function fbGet_(path, params) {
  params = params || {};
  if (!params.access_token) params.access_token = fbToken_();
  const q = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
  const r = UrlFetchApp.fetch(FB_GRAPH + path + '?' + q, { muteHttpExceptions: true });
  const j = JSON.parse(r.getContentText() || '{}');
  if (j.error) throw new Error('FB ' + (j.error.code || '') + ': ' + j.error.message);
  return j;
}
function fbTokenInfo_() {
  const t = PROPS.getProperty('TOKEN_FB'), exp = PROPS.getProperty('TOKEN_FB_EXPIRES') || '';
  return { set: !!t, expires: exp, days_left: exp ? Math.floor((new Date(exp).getTime() - Date.now()) / 864e5) : null, auto_refresh: !!PROPS.getProperty('FB_APP_SECRET') };
}
// Продление долгого токена: нужен FB_APP_SECRET в свойствах. Без него панель заранее предупреждает.
function fbRefreshToken_() {
  const secret = PROPS.getProperty('FB_APP_SECRET'); if (!secret) return { ok: false, error: 'нет FB_APP_SECRET' };
  const j = fbGet_('oauth/access_token', { grant_type: 'fb_exchange_token', client_id: FB_APP_ID, client_secret: secret, fb_exchange_token: fbToken_(), access_token: fbToken_() });
  if (!j.access_token) return { ok: false, error: 'пустой ответ' };
  PROPS.setProperty('TOKEN_FB', j.access_token);
  const exp = new Date(Date.now() + (j.expires_in || 60 * 86400) * 1000).toISOString().slice(0, 10);
  PROPS.setProperty('TOKEN_FB_EXPIRES', exp);
  return { ok: true, expires: exp };
}

const COMP_MEDIA_FIELDS = 'id,caption,media_type,media_product_type,like_count,comments_count,view_count,permalink,timestamp,thumbnail_url,media_url';
function compFetch_(username) {
  const f = 'business_discovery.username(' + username + '){username,name,followers_count,media_count,profile_picture_url,media.limit(30){' + COMP_MEDIA_FIELDS + '}}';
  try { return fbGet_(FB_IG_ID, { fields: f }).business_discovery; }
  catch (e) {
    if (/thumbnail_url|media_url/.test(e.message)) return fbGet_(FB_IG_ID, { fields: f.replace(',thumbnail_url,media_url', '') }).business_discovery;
    throw e;
  }
}
function median_(a) {
  a = a.filter(function (x) { return x > 0; }).sort(function (x, y) { return x - y; });
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function readJsonSafe_(name, dflt) { try { const v = readJson_(name); return (v && !Array.isArray(v)) ? v : dflt; } catch (e) { return dflt; } }

function compSync(force) {
  const started = Date.now();
  try { const ti = fbTokenInfo_(); if (ti.set && ti.auto_refresh && (ti.days_left === null || ti.days_left < 20)) fbRefreshToken_(); } catch (e) {}
  const list = compList_();
  const prev = readJsonSafe_('comp_feed.json', { accounts: [], items: [] });
  const prevAcc = {}; (prev.accounts || []).forEach(function (a) { prevAcc[a.username] = a; });
  const prevItems = {}; (prev.items || []).forEach(function (it) { prevItems[it.id] = it; });
  const accounts = [], items = {}, errors = [];
  list.forEach(function (c) {
    if (Date.now() - started > 4.5 * 60000) { if (prevAcc[c.username]) accounts.push(prevAcc[c.username]); return; }
    try {
      const d = compFetch_(c.username);
      const media = (d.media && d.media.data) || [];
      const reels = media.filter(function (m) { return m.media_product_type === 'REELS'; });
      const med = median_(reels.map(function (m) { return m.view_count || 0; }));
      const medLikes = median_(media.map(function (m) { return m.like_count || 0; }));
      accounts.push({ username: d.username, name: d.name || '', group: c.group, note: c.note || '', followers: d.followers_count || 0, media_count: d.media_count || 0, pic: d.profile_picture_url || '', median_views: med, median_likes: medLikes, at: new Date().toISOString() });
      media.forEach(function (m) {
        const v = m.view_count || 0, p = prevItems[m.id];
        items[m.id] = {
          id: m.id, username: d.username, group: c.group, at: m.timestamp, type: m.media_product_type,
          caption: (m.caption || '').slice(0, 1500), permalink: m.permalink,
          thumb: m.thumbnail_url || (m.media_type === 'IMAGE' ? (m.media_url || '') : ''),
          views: v, likes: m.like_count || 0, comments: m.comments_count || 0, followers: d.followers_count || 0,
          lift: med && v ? Math.round(v / med * 100) / 100 : null,
          lift_likes: medLikes ? Math.round((m.like_count || 0) / medLikes * 100) / 100 : null,
          seen: (p && p.seen) || new Date().toISOString(), adapted: (p && p.adapted) || ''
        };
      });
      Utilities.sleep(300);
    } catch (e) {
      const msg = String(e.message || e).slice(0, 200);
      errors.push({ username: c.username, error: msg });
      accounts.push(Object.assign({}, prevAcc[c.username] || { username: c.username, group: c.group }, { error: msg }));
    }
  });
  const tracked = {}; list.forEach(function (c) { tracked[c.username] = 1; });
  Object.keys(prevItems).forEach(function (id) {
    const it = prevItems[id];
    if (!items[id] && tracked[it.username] && Date.now() - new Date(it.at).getTime() < 60 * 864e5) items[id] = it;
  });
  const arr = Object.keys(items).map(function (k) { return items[k]; }).sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
  const res = { at: new Date().toISOString(), accounts: accounts, items: arr, errors: errors };
  writeJson_('comp_feed.json', res);
  PROPS.setProperty('COMP_LAST', JSON.stringify({ at: res.at, accounts: accounts.length, items: arr.length, errors: errors.length, ms: Date.now() - started }));
  return { ok: true, at: res.at, accounts: accounts.length, items: arr.length, errors: errors };
}
function compMark_(ids, note) {
  return withLock_(function () {
    const f = readJsonSafe_('comp_feed.json', { accounts: [], items: [] }); const set = {};
    (ids || []).forEach(function (i) { set[i] = 1; });
    f.items.forEach(function (it) { if (set[it.id]) it.adapted = note || new Date().toISOString().slice(0, 10); });
    writeJson_('comp_feed.json', f);
    return { ok: true };
  });
}
function compFeed_(days, group, full) {
  const f = readJsonSafe_('comp_feed.json', { accounts: [], items: [] });
  const since = Date.now() - (days || 30) * 864e5;
  let items = (f.items || []).filter(function (it) { return new Date(it.at).getTime() >= since && (!group || it.group === group); });
  if (!full) items = items.slice(0, 500).map(function (it) { return Object.assign({}, it, { caption: (it.caption || '').slice(0, 400) }); });
  return { ok: true, at: f.at || null, accounts: f.accounts || [], items: items, errors: f.errors || [], token: fbTokenInfo_(), list: compList_() };
}
function ensureCompTrigger_() {
  const has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'compSync'; });
  if (!has) ScriptApp.newTrigger('compSync').timeBased().everyHours(12).create();
}


/* ===== Подписчики по дням: новые подписки (follower_count) и снимок общего числа ===== */
function followersSync_() {
  const all = readJsonSafe_('followers.json', {});
  const out = { ok: true, accounts: {}, errors: [] };
  const tz = 'America/Los_Angeles';
  REELS_ACCOUNTS.forEach(function (acc) {
    let token; try { token = token_(acc); } catch (e) { out.errors.push(acc + ': нет токена'); return; }
    const a = all[acc] || { days: {}, snap: {} };
    a.days = a.days || {}; a.snap = a.snap || {};
    try {
      const me = api_('get', '/me?fields=followers_count', token);
      a.snap[Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd')] = me.followers_count;
      a.followers = me.followers_count;
    } catch (e) { out.errors.push(acc + ' count: ' + String(e.message || e).slice(0, 160)); }
    try {
      const until = Math.floor(Date.now() / 1000), since = until - 29 * 86400;
      const r = api_('get', '/me/insights?metric=follower_count&period=day&since=' + since + '&until=' + until, token);
      const vals = (r.data && r.data[0] && r.data[0].values) || [];
      vals.forEach(function (v) {
        const d = Utilities.formatDate(new Date(new Date(v.end_time).getTime() - 3600 * 1000), tz, 'yyyy-MM-dd');
        a.days[d] = Number(v.value) || 0;
      });
      out.accounts[acc] = { days: vals.length, followers: a.followers };
    } catch (e) { out.errors.push(acc + ' insights: ' + String(e.message || e).slice(0, 200)); }
    const keep = Utilities.formatDate(new Date(Date.now() - 120 * 86400000), tz, 'yyyy-MM-dd');
    Object.keys(a.days).forEach(function (k) { if (k < keep) delete a.days[k]; });
    Object.keys(a.snap).forEach(function (k) { if (k < keep) delete a.snap[k]; });
    a.at = new Date().toISOString();
    all[acc] = a;
  });
  writeJson_('followers.json', all);
  return out;
}


/* ===== Бенчмарки из лент Threads и Instagram (их собирают задачи в Chrome Павла) ===== */
function benchList_() { try { const v = readJson_('bench.json'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function benchAdd_(items) {
  const all = benchList_(), seen = {};
  all.forEach(function (x) { seen[x.url || x.id] = x; });
  let added = 0, updated = 0;
  (items || []).slice(0, 80).forEach(function (it) {
    const url = String(it.url || '').slice(0, 300); if (!url) return;
    const rec = {
      id: url, url: url,
      platform: it.platform === 'reels' ? 'reels' : 'threads',
      scope: scope_(it.scope),
      author: String(it.author || '').slice(0, 80),
      text: String(it.text || '').slice(0, 600),
      views: Number(it.views) || 0, likes: Number(it.likes) || 0, replies: Number(it.replies) || 0,
      reposts: Number(it.reposts) || 0, shares: Number(it.shares) || 0,
      hook: String(it.hook || '').slice(0, 40), topic: String(it.topic || '').slice(0, 80),
      why: String(it.why || '').slice(0, 400), idea: String(it.idea || '').slice(0, 400),
      posted: String(it.posted || '').slice(0, 30),
      at: new Date().toISOString()
    };
    if (seen[url]) { Object.assign(seen[url], rec, { first_at: seen[url].first_at || seen[url].at }); updated++; }
    else { rec.first_at = rec.at; seen[url] = rec; all.push(rec); added++; }
  });
  const keep = Date.now() - 45 * 86400000;
  const out = all.filter(function (x) { return new Date(x.at).getTime() >= keep; })
    .sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }).slice(0, 800);
  writeJson_('bench.json', out);
  return { ok: true, added: added, updated: updated, total: out.length };
}
function benchGet_(days, platform, scope) {
  const from = Date.now() - days * 86400000;
  return benchList_().filter(function (x) {
    return new Date(x.first_at || x.at).getTime() >= from && (!platform || x.platform === platform) && (!scope || x.scope === scope);
  });
}


/* ===== «Что снять сегодня»: идеи роликов для съёмки Павлом (пишет ночной разбор Reels) ===== */
function ideasList_() { try { const v = readJson_('ideas.json'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function ideasSet_(date, items) {
  const d = String(date || Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd')).slice(0, 10);
  const clean = (items || []).slice(0, 12).map(function (it) {
    return {
      account: ['imm', 'pi', 'future'].indexOf(it.account) >= 0 ? it.account : 'imm',
      title: String(it.title || '').slice(0, 120),
      hook: String(it.hook || '').slice(0, 300),
      points: (Array.isArray(it.points) ? it.points : []).slice(0, 6).map(function (x) { return String(x).slice(0, 200); }),
      shoot: String(it.shoot || '').slice(0, 300),
      length: String(it.length || '').slice(0, 40),
      why: String(it.why || '').slice(0, 400),
      ref: String(it.ref || '').slice(0, 300)
    };
  }).filter(function (x) { return x.hook; });
  const all = ideasList_().filter(function (x) { return x.date !== d; });
  all.unshift({ date: d, at: new Date().toISOString(), items: clean });
  writeJson_('ideas.json', all.slice(0, 14));
  return { ok: true, date: d, saved: clean.length };
}
function ideasGet_(days) { return ideasList_().slice(0, Math.max(1, days)); }


/* ===== Итог ночной смены роликов: сколько сделано и почему нет (пишет Mac Павла) ===== */
function nightStatusGet_() { try { return JSON.parse(PROPS.getProperty('NIGHT_STATUS') || '{}'); } catch (e) { return {}; } }
function nightStatusSet_(b) {
  const acc = b.account === 'pi' ? 'pi' : 'imm', st = nightStatusGet_(), prev = st[acc] || {};
  const made = Number(b.made) || 0, now = new Date().toISOString();
  st[acc] = { at: now, made: made, planned: Number(b.planned) || 0, error: String(b.error || '').slice(0, 400), last_ok: made > 0 ? now : (prev.last_ok || '') };
  PROPS.setProperty('NIGHT_STATUS', JSON.stringify(st));
  return { ok: true, status: st };
}

/* ===== Выключатель новостных сторис по аккаунту (action news_set, on true/false) ===== */
const NEWS_OFF_MSG_ = 'Новостные сторис в этом аккаунте выключены Павлом. Это не сбой: сюда не публикуй и не повторяй.';
function newsOff_(acc) { return PROPS.getProperty('NEWS_OFF_' + acc) === '1'; }
