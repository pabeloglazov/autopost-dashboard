/**
 * Threads: ответы на комментарии (черновик → одобрение Павла → отправка), лиды,
 * опросы, фото и темы в очереди, повтор удачных постов. Аккаунты: main, future, host.
 * APPROVE_KEY — ключ кнопок «Отправить / Пропустить» на панели. Задачи Claude его не знают
 * и сами ничего не одобряют: без него ответ не уходит.
 */
const TH_ACCS = ['main', 'future', 'host'];
const INBOX_DAY_CAP = 60; // не больше стольких ответов в сутки с одного аккаунта

function inboxFile_(acc) { return 'inbox_' + thAcc_(acc) + '.json'; }
function strictAcc_(a) { if (TH_ACCS.indexOf(a) < 0) throw new Error('account must be main, future or host'); return a; }

/** Действия по ключу одобрения. null — ключ не подошёл. */
function approveAction_(body) {
  const k = PROPS.getProperty('APPROVE_KEY');
  if (!k || !body.approve_key || body.approve_key !== k) return { ok: false, error: 'forbidden' };
  if (body.action === 'approve_check') return { ok: true };
  if (body.action === 'inbox_decide') return inboxDecide_(strictAcc_(body.account), body.items || []);
  if (body.action === 'lead_set') return leadSet_(body.id, body.status);
  return { ok: false, error: 'unknown action' };
}

/** Действия задач Claude (по SECRET). undefined — не наше действие. */
function inboxAction_(body) {
  switch (body.action) {
    case 'approve_key_new': { const k = Utilities.getUuid().replace(/-/g, '').slice(0, 20); PROPS.setProperty('APPROVE_KEY', k); return { ok: true, approve_key: k }; }
    case 'inbox_scan': return inboxScan_(strictAcc_(body.account), body.days);
    case 'inbox_get': return inboxGet_(strictAcc_(body.account), body.status || 'new', body.limit);
    case 'inbox_draft': return inboxDraft_(strictAcc_(body.account), body.items || []);
    case 'leads_add': return leadsAdd_(body.items || []);
    case 'leads_get': return { ok: true, items: leadsList_().filter(function (x) { return Date.now() - new Date(x.at).getTime() < (Number(body.days) || 14) * 86400000; }) };
    case 'queue_get': return queueGet_(strictAcc_(body.account));
    case 'queue_update': return queueUpdate_(strictAcc_(body.account), body.items || []);
    case 'photos_list': return photosList_(strictAcc_(body.account));
    case 'hits_get': return hitsGet_(strictAcc_(body.account), body.limit);
    case 'ideas_add': return ideasAdd_(body.items || []);
  }
}

/* ---------- Комментарии под постами ---------- */
function inboxScan_(acc, days) {
  const token = PROPS.getProperty(thTokenKey_(acc));
  if (!token) throw new Error(thTokenKey_(acc) + ' is not set');
  const me = String(threadsApi_('get', '/me?fields=username', token).username || '').toLowerCase();
  const from = Date.now() - Math.min(7, Number(days) || 3) * 86400000, rec = thRecAccount_(acc);
  const posts = readJson_('analytics.json').filter(function (r) {
    return r.platform === 'threads' && r.account === rec && !r.deleted_at && new Date(r.at).getTime() >= from;
  });
  // сначала посты с ответами, затем самые свежие (у них статистика могла ещё не обновиться)
  const replies = function (r) { return (r.metrics || {}).replies || 0; };
  const pick = posts.filter(function (r) { return replies(r) > 0; }).sort(function (a, b) { return replies(b) - replies(a); }).slice(0, 25);
  posts.slice(-6).forEach(function (r) { if (pick.indexOf(r) < 0) pick.push(r); });
  const found = [], answered = {}, errors = [];
  pick.forEach(function (r) {
    try {
      const d = threadsApi_('get', '/' + r.id + '/conversation?fields=id,text,username,permalink,timestamp,is_reply_owned_by_me,replied_to&reverse=true&limit=50', token);
      (d.data || []).forEach(function (x) {
        const own = x.is_reply_owned_by_me === true || String(x.username || '').toLowerCase() === me;
        if (own) { if (x.replied_to && x.replied_to.id) answered[x.replied_to.id] = 1; return; }
        const text = String(x.text || '').trim();
        if (text) found.push({ id: String(x.id), post_id: r.id, post_text: String(r.text || '').slice(0, 300), username: x.username || '', text: text.slice(0, 600), permalink: x.permalink || '', at: x.timestamp || new Date().toISOString(), to_post: !x.replied_to || String(x.replied_to.id) === String(r.id) });
      });
    } catch (e) { errors.push(String(e.message || e).slice(0, 160)); }
  });
  return withLock_(function () {
    const all = readJson_(inboxFile_(acc)), have = {};
    all.forEach(function (x) { have[x.id] = x; if (answered[x.id] && (x.status === 'new' || x.status === 'draft')) x.status = 'answered'; });
    let added = 0;
    found.forEach(function (x) {
      if (have[x.id] || answered[x.id]) return;
      x.status = 'new'; x.seen = new Date().toISOString(); have[x.id] = x; all.push(x); added++;
    });
    const keep = Date.now() - 21 * 86400000;
    writeJson_(inboxFile_(acc), all.filter(function (x) { return new Date(x.seen || x.at).getTime() >= keep; }).slice(-3000));
    return { ok: true, account: acc, posts_checked: pick.length, added: added, waiting: all.filter(function (x) { return x.status === 'new'; }).length, errors: errors.slice(0, 3) };
  });
}

function inboxGet_(acc, status, limit) {
  const items = readJson_(inboxFile_(acc)).filter(function (x) { return x.status === status; })
    .sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
  return { ok: true, account: acc, status: status, count: items.length, items: items.slice(0, Math.min(150, Number(limit) || 60)) };
}

/** Задача пишет черновик или помечает комментарий как не требующий ответа. Отправить она не может. */
function inboxDraft_(acc, items) {
  return withLock_(function () {
    const all = readJson_(inboxFile_(acc)), by = {}; let drafts = 0, skipped = 0;
    all.forEach(function (x) { by[x.id] = x; });
    items.forEach(function (it) {
      const x = by[String(it.id)]; if (!x || (x.status !== 'new' && x.status !== 'draft')) return;
      if (it.skip) { x.status = 'skipped'; x.by = 'auto'; skipped++; return; }
      const t = String(it.draft || '').trim().slice(0, 490); if (!t) return;
      x.draft = t; x.status = 'draft'; x.prio = Math.max(1, Math.min(3, Number(it.prio) || 2)); x.note = String(it.note || '').slice(0, 200); x.drafted_at = new Date().toISOString(); drafts++;
    });
    writeJson_(inboxFile_(acc), all);
    return { ok: true, account: acc, drafts: drafts, skipped: skipped };
  });
}

function inboxDecide_(acc, items) {
  const r = withLock_(function () {
    const all = readJson_(inboxFile_(acc)), by = {}; let approved = 0, skipped = 0;
    all.forEach(function (x) { by[x.id] = x; });
    items.slice(0, 60).forEach(function (it) {
      const x = by[String(it.id)]; if (!x || ['draft', 'new', 'error'].indexOf(x.status) < 0) return;
      if (it.act === 'skip') { x.status = 'skipped'; x.by = 'user'; skipped++; return; }
      const t = String(it.text || '').trim().slice(0, 490);
      if (it.act !== 'send' || !t) return;
      if (x.draft && x.draft !== t) x.edited_from = x.draft; // правки Павла: по ним учатся черновики
      x.draft = t; x.status = 'approved'; x.approved_at = new Date().toISOString(); x.error = ''; approved++;
    });
    writeJson_(inboxFile_(acc), all);
    return { ok: true, approved: approved, skipped: skipped };
  });
  if (r.approved) r.sent = inboxSend_(acc, 1);
  return r;
}

/** Отправляет одобренные ответы. Вызывается кнопкой и таймером threadsTick. */
function inboxSend_(acc, max) {
  const token = PROPS.getProperty(thTokenKey_(acc)); if (!token) return 0;
  let sent = 0;
  for (let i = 0; i < max; i++) {
    const item = withLock_(function () {
      const all = readJson_(inboxFile_(acc)), day = Date.now() - 86400000;
      if (all.filter(function (x) { return x.sent_at && new Date(x.sent_at).getTime() > day; }).length >= INBOX_DAY_CAP) return null;
      const x = all.filter(function (y) { return y.status === 'approved'; })[0]; if (!x) return null;
      x.status = 'sending'; writeJson_(inboxFile_(acc), all); return x;
    });
    if (!item) break;
    let upd;
    try {
      const c = threadsApi_('post', '/me/threads', token, { media_type: 'TEXT', text: item.draft, reply_to_id: item.id });
      Utilities.sleep(3000);
      const p = threadsApi_('post', '/me/threads_publish', token, { creation_id: c.id });
      upd = { status: 'sent', sent_id: p.id, sent_at: new Date().toISOString() }; sent++;
    } catch (e) { upd = { status: 'error', error: String(e.message || e).slice(0, 200) }; } // сам не повторяет, чтобы не задвоить
    withLock_(function () {
      const all = readJson_(inboxFile_(acc));
      all.forEach(function (x) { if (x.id === item.id) Object.assign(x, upd); });
      writeJson_(inboxFile_(acc), all);
    });
  }
  return sent;
}

/* ---------- Лиды: люди, которые ищут ведущего, релиз или помощь ---------- */
function leadsList_() { try { const v = readJson_('leads.json'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function leadsAdd_(items) {
  return withLock_(function () {
    const all = leadsList_(), have = {}; let added = 0;
    all.forEach(function (x) { have[x.id] = 1; });
    items.slice(0, 40).forEach(function (it) {
      const url = String(it.url || '').split('?')[0].slice(0, 300);
      if (!/^https:\/\/(www\.)?threads\.(com|net)\/@[^\/]+\/post\//.test(url) || have[url] || TH_ACCS.indexOf(it.account) < 0) return;
      have[url] = 1; added++;
      all.unshift({ id: url, account: it.account, author: String(it.author || '').replace(/^@/, '').slice(0, 60), text: String(it.text || '').slice(0, 400), reply: String(it.reply || '').slice(0, 490),
        why: String(it.why || '').slice(0, 200), place: String(it.place || '').slice(0, 80), posted: String(it.posted || '').slice(0, 30), hot: !!it.hot, status: 'new', at: new Date().toISOString() });
    });
    writeJson_('leads.json', all.slice(0, 500));
    return { ok: true, added: added };
  });
}
function leadSet_(id, status) {
  if (['done', 'skipped', 'new'].indexOf(status) < 0) throw new Error('bad status');
  return withLock_(function () {
    const all = leadsList_(); let n = 0;
    all.forEach(function (x) { if (x.id === id) { x.status = status; n++; } });
    writeJson_('leads.json', all); return { ok: true, changed: n };
  });
}

/* ---------- Очередь: опросы, фото, темы ---------- */
function queueGet_(acc) {
  return withLock_(function () {
    const q = readJson_(thQueueFile_(acc)); let ch = false;
    q.forEach(function (x) { if (!x.id) { x.id = Utilities.getUuid().slice(0, 8); ch = true; } });
    if (ch) writeJson_(thQueueFile_(acc), q);
    return { ok: true, account: acc, queue_length: q.length, items: q };
  });
}
function cleanPoll_(p) {
  if (!Array.isArray(p)) return null;
  const o = p.map(function (x) { return String(x || '').trim(); }).filter(String);
  if (o.length < 2 || o.length > 4 || o.some(function (x) { return x.length > 25; })) throw new Error('poll: 2–4 варианта до 25 знаков');
  return o;
}
function cleanTopic_(t) { return String(t || '').replace(/[.&#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 50); }

/** Меняет посты, которые уже стоят в очереди. Новых не добавляет, поэтому дневной лимит не растёт. */
function queueUpdate_(acc, items) {
  const photos = items.some(function (i) { return i.image; }) ? photosList_(acc).items.map(function (p) { return p.id; }) : [];
  const errors = [], reused = [];
  const r = withLock_(function () {
    const q = readJson_(thQueueFile_(acc)), by = {}; let n = 0;
    q.forEach(function (x) { if (x.id) by[x.id] = x; });
    items.forEach(function (it) {
      const x = by[it.id]; if (!x) { errors.push(it.id + ': нет в очереди'); return; }
      try {
        const next = {};
        if (it.text != null) { const t = String(it.text).trim(); if (!t || t.length > 490) throw new Error('text: 1–490 знаков'); next.text = t; }
        if (it.poll !== undefined) next.poll = cleanPoll_(it.poll);
        if (it.image !== undefined) { if (it.image && photos.indexOf(it.image) < 0) throw new Error('image: нет в папке фото'); next.image = it.image || null; }
        if (it.topic_tag !== undefined) next.topic_tag = cleanTopic_(it.topic_tag);
        ['kind', 'dir', 'format'].forEach(function (k) { if (it[k]) next[k] = String(it[k]); });
        const poll = next.poll !== undefined ? next.poll : x.poll, img = next.image !== undefined ? next.image : x.image;
        if (poll && img) throw new Error('опрос и фото вместе нельзя');
        Object.assign(x, next); if (it.reuse_of) { x.reuse_of = String(it.reuse_of); reused.push(x.reuse_of); } n++;
      } catch (e) { errors.push(it.id + ': ' + e.message); }
    });
    writeJson_(thQueueFile_(acc), q);
    if (reused.length) {
      const all = readJson_('analytics.json');
      all.forEach(function (x) { if (reused.indexOf(String(x.id)) >= 0) x.reused_at = new Date().toISOString(); });
      writeJson_('analytics.json', all);
    }
    return { ok: true, account: acc, updated: n, queue_length: q.length };
  });
  r.errors = errors; return r;
}

/** Публикует один пост очереди: текст, опрос или фото, с темой. */
function thPublish_(token, item) {
  const base = { media_type: 'TEXT', text: item.text };
  const full = Object.assign({}, base);
  if (item.topic_tag) full.topic_tag = item.topic_tag;
  if (item.poll) { const o = {}; item.poll.forEach(function (v, i) { o['option_' + 'abcd'[i]] = v; }); full.poll_attachment = JSON.stringify(o); }
  if (item.image) {
    DriveApp.getFileById(item.image).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    full.media_type = 'IMAGE'; full.image_url = 'https://lh3.googleusercontent.com/d/' + item.image + '=w1440';
  }
  let c;
  try { c = threadsApi_('post', '/me/threads', token, full); }
  catch (e) { // тема не критична: пробуем без неё; опрос и фото меняют смысл поста, поэтому их не отбрасываем
    if (!full.topic_tag) throw e;
    delete full.topic_tag; c = threadsApi_('post', '/me/threads', token, full);
  }
  if (item.image) {
    let st = '';
    for (let i = 0; i < 7; i++) { Utilities.sleep(3000); st = threadsApi_('get', '/' + c.id + '?fields=status', token).status; if (st === 'FINISHED') break; if (st === 'ERROR' || st === 'EXPIRED') throw new Error('фото: ' + st); }
    if (st !== 'FINISHED') throw new Error('фото ещё обрабатывается');
  } else Utilities.sleep(5000);
  const p = threadsApi_('post', '/me/threads_publish', token, { creation_id: c.id });
  if (item.image) { const used = readJsonSafe_('photos_used.json', {}); used[item.image] = new Date().toISOString(); writeJson_('photos_used.json', used); }
  return p;
}

/* ---------- Папки с фото ---------- */
function photoFolder_(acc) {
  const key = 'PHOTOS_' + acc.toUpperCase(), id = PROPS.getProperty(key);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = folder_().createFolder({ main: 'Фото для Threads: @pabeloglazov', future: 'Фото для Threads: ФЬЮЧЕ', host: 'Фото для Threads: ведущий' }[acc]);
  PROPS.setProperty(key, f.getId()); return f;
}
function photosList_(acc) {
  const f = photoFolder_(acc), it = f.getFiles(), used = readJsonSafe_('photos_used.json', {}), out = [];
  while (it.hasNext() && out.length < 200) {
    const x = it.next();
    if (['image/jpeg', 'image/png'].indexOf(x.getMimeType()) < 0) continue;
    out.push({ id: x.getId(), name: x.getName(), about: x.getDescription() || '', used_at: used[x.getId()] || null });
  }
  return { ok: true, account: acc, folder_url: f.getUrl(), count: out.length, items: out };
}

/* ---------- Повтор удачного ---------- */
function hitsGet_(acc, limit) {
  const rec = thRecAccount_(acc), now = Date.now();
  const all = readJson_('analytics.json').filter(function (r) { return r.platform === 'threads' && r.account === rec && r.metrics_at; });
  const v = all.map(views_).sort(function (a, b) { return a - b; }), med = v.length ? v[Math.floor(v.length / 2)] : 0;
  const items = all.filter(function (r) {
    const age = (now - new Date(r.at).getTime()) / 86400000;
    return age >= 14 && age <= 90 && !r.deleted_at && !r.reused_at && !r.reuse_of && views_(r) >= Math.max(100, med * 3) && ((r.metrics || {}).replies || 0) >= 5;
  }).sort(function (a, b) { return score_(b) - score_(a); }).slice(0, Math.min(20, Number(limit) || 8))
    .map(function (r) { return { id: r.id, text: r.text, kind: r.kind, dir: r.dir, format: r.format, at: r.at, views: views_(r), replies: (r.metrics || {}).replies || 0, lift: med ? Math.round(views_(r) / med * 10) / 10 : null }; });
  return { ok: true, account: acc, median_views: med, items: items };
}
/** Добавляет идеи к «Что снять сегодня», не стирая уже записанные. */
function ideasAdd_(items) {
  const d = Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
  const today = ideasList_().filter(function (x) { return x.date === d; })[0];
  return ideasSet_(d, ((today && today.items) || []).concat(items));
}

/* ---------- Данные для панели ---------- */
function dashInbox_() {
  const o = { ok: true, accounts: {}, leads: leadsList_().filter(function (x) { return x.status === 'new'; }).slice(0, 60) };
  TH_ACCS.forEach(function (a) {
    let all = []; try { all = readJson_(inboxFile_(a)); } catch (e) {}
    const day = Date.now() - 86400000;
    o.accounts[a] = {
      drafts: all.filter(function (x) { return x.status === 'draft' || x.status === 'error'; }).sort(function (x, y) { return (x.prio || 2) - (y.prio || 2) || String(y.at).localeCompare(String(x.at)); }).slice(0, 60),
      new_count: all.filter(function (x) { return x.status === 'new'; }).length,
      sending: all.filter(function (x) { return x.status === 'approved' || x.status === 'sending'; }).length,
      sent_day: all.filter(function (x) { return x.sent_at && new Date(x.sent_at).getTime() > day; }).length
    };
  });
  return o;
}
