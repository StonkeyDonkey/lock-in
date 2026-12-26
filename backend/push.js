// Notifications (web push, free). Each phone or laptop that turns them on gives us a private address at
// Apple, Google or Microsoft plus keys. We encrypt each notification for it (webPushLib.js) and they deliver it.
// Sending needs Google's "external service" permission, given once with Lock-in > Turn on.

// Only real push services, so the server can't be pointed at some other address.
var PUSH_ENDPOINT = /^(https:\/\/(?:(?:[\w-]+\.)*push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com))\/\S+$/;
var HER = 'PUSH_SUBS', PARENTS = 'PUSH_PARENTS'; // two lists of devices: hers and her parents'
var MAX_DEVICES = 6; // each list has to fit in one 9 KB property

/** n random bytes. getUuid is Apps Script's only secure random source. */
function randomBytes_(n) {
  var out = [];
  while (out.length < n) {
    out = out.concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid(), Utilities.Charset.UTF_8));
  }
  return out.slice(0, n).map(function (b) { return b & 255; });
}

/** Our sender keys, made once. Changing them would silence every device until it subscribes again. */
function pushKeys_() {
  var props = PropertiesService.getScriptProperties();
  var read = function () { return JSON.parse(props.getProperty('PUSH_KEYS') || 'null'); };
  return read() || withLock_(function () {
    var keys = read() || WebPush.makeKeys(randomBytes_(48));
    props.setProperty('PUSH_KEYS', JSON.stringify(keys));
    return keys;
  });
}

function pushSubs_(who) { return JSON.parse(PropertiesService.getScriptProperties().getProperty(who) || '[]'); }

function changePushSubs_(who, change) {
  withLock_(function () { PropertiesService.getScriptProperties().setProperty(who, JSON.stringify(change(pushSubs_(who)))); });
}

/** Remembers this device. The app calls it at every start, so a lost subscription repairs itself. */
function notifyOn_(who, sub) {
  var keys = (sub && sub.keys) || {}, endpoint = String((sub && sub.endpoint) || '');
  if (endpoint.length > 600 || !PUSH_ENDPOINT.test(endpoint) || !WebPush.validKeys(keys.p256dh, keys.auth)) throw apiErr('bad_input');
  if (pushSubs_(who).some(function (s) { return s.endpoint === endpoint && s.p256dh === keys.p256dh && s.auth === keys.auth; })) return null;
  notifyOff_(who === HER ? PARENTS : HER, endpoint); // a device belongs to the link it opened last
  changePushSubs_(who, function (list) {
    return list.filter(function (s) { return s.endpoint !== endpoint; }).concat({ endpoint: endpoint, p256dh: keys.p256dh, auth: keys.auth }).slice(-MAX_DEVICES);
  });
  return null;
}

function notifyOff_(who, endpoint) {
  changePushSubs_(who, function (list) { return list.filter(function (s) { return s.endpoint !== endpoint; }); });
  return null;
}

/** One notification to every device of `who`. code is the push service's answer (0 = none). page: what a tap opens. */
function sendPush_(title, body, page, who) {
  var text = JSON.stringify({ web_push: 8030, notification: { title: title, body: body, navigate: APP_URL + (page ? '#' + page : '') } });
  var out = { sent: false, code: 0 }, gone = [];
  pushSubs_(who).forEach(function (sub) {
    var r = deliver_(sub, text);
    if (r.ok) out.sent = true;
    if (r.ok || !out.sent) out.code = r.code;
    if (r.code === 404 || r.code === 410) gone.push(sub.endpoint); // notifications were turned off there
    else if (!r.ok) console.error('Push refused: ' + r.code + ' ' + r.error);
  });
  if (gone.length) changePushSubs_(who, function (list) { return list.filter(function (s) { return gone.indexOf(s.endpoint) < 0; }); });
  return out;
}

function deliver_(sub, text) {
  var r = { ok: false, code: 0, error: '' };
  for (var tries = 0; tries < 2 && !r.ok; tries++) {
    if (tries) Utilities.sleep(800);
    try {
      var sealed = WebPush.encrypt(text, sub.p256dh, sub.auth, WebPush.makeKeys(randomBytes_(48)), randomBytes_(16));
      var res = UrlFetchApp.fetch(sub.endpoint, {
        method: 'post', muteHttpExceptions: true, contentType: 'application/octet-stream',
        headers: { Authorization: vapidHeader_(sub.endpoint.match(PUSH_ENDPOINT)[1]), 'Content-Encoding': 'aes128gcm', TTL: '86400', Urgency: 'high' },
        payload: Array.from(sealed, function (b) { return b > 127 ? b - 256 : b; }) // Apps Script bytes are signed
      });
      r.code = res.getResponseCode();
      r.ok = r.code >= 200 && r.code < 300;
      r.error = r.ok ? '' : String(res.getContentText()).slice(0, 200);
    } catch (e) { r.code = 0; r.error = String(e && e.message).slice(0, 200); }
    if (r.code >= 400 && r.code < 500 && r.code !== 429) break; // asking again won't help
  }
  return r;
}

/** Signed for 12 hours and reused for 6: Apple asks senders not to make a new one each time. */
function vapidHeader_(audience) {
  var cache = CacheService.getScriptCache(), header = cache.get('vapid_' + audience);
  if (!header) {
    header = WebPush.vapid(audience, APP_URL, Math.floor(Date.now() / 1000) + 43200, pushKeys_());
    cache.put('vapid_' + audience, header, 21600);
  }
  return header;
}
