var config = require('../shared/config');
var http = require('../shared/http');
var tmdb = require('../shared/tmdb');
var text = require('../shared/text');
var quality = require('../shared/quality');
var CryptoJS = require('crypto-js');

var SITE = config.sites.kotoplay;
var DATA = SITE + '/data';
var MEGA = config.sites.megaplay;
var CIPHER_KEY = 'i?LMTAx0Q6,:}50U';
var CIPHER_IV = "W0;27ToaUpl_P%'c";

function apiHeaders() {
  return http.headers({ Origin: SITE, Referer: SITE + '/', Accept: 'application/json' });
}

function megaHeaders(extra) {
  return http.headers(extra || { Referer: MEGA + '/' });
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/&#(\d+);/g, function (all, code) {
      try { return String.fromCharCode(Number(code)); } catch (e) { return all; }
    })
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&');
}

function names(item) {
  var out = [item.english || item.title || '', item.romaji || item.alternative || ''];
  var extra = String(item.titles || '');
  if (extra) out = out.concat(extra.split(/[;,]/));
  return out;
}

async function search(title) {
  var data = await http.fetchJson(DATA + '/suggest?q=' + encodeURIComponent(title), {
    headers: apiHeaders()
  });
  var list = (data && Array.isArray(data.anime)) ? data.anime : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var item = list[i] || {};
    if (!item.slug) continue;
    out.push({
      id: item.id,
      slug: item.slug,
      names: names(item),
      sub: Number(item.is_sub) || 0,
      dub: Number(item.is_dub) || 0
    });
  }
  return out;
}

function score(item, titles) {
  var best = 0;
  for (var i = 0; i < item.names.length; i++) {
    for (var j = 0; j < titles.length; j++) {
      var value = text.score(titles[j], item.names[i]);
      if (value > best) best = value;
    }
  }
  return best;
}

async function findShow(info) {
  // Turkish TMDB metadata often lacks the real English title, and its US
  // alternative can be an odd one ("One Piece Log: ...").
  var en = info.englishTitle || '';
  if (info.id) {
    var type = info.isTv ? 'tv' : 'movie';
    var data = await http.fetchJson(
      'https://api.themoviedb.org/3/' + type + '/' + info.id +
        '?api_key=' + encodeURIComponent(config.tmdbKey()) + '&language=en-US',
      { headers: http.headers({ Accept: 'application/json' }) }
    );
    if (data) en = data.name || data.title || en;
  }
  var titles = [en, info.englishTitle, info.originalTitle, info.title];
  for (var i = 0; i < titles.length; i++) {
    if (!titles[i]) continue;
    var results = await search(titles[i]);
    if (!results.length) continue;
    var best = null;
    var bestScore = 0;
    for (var j = 0; j < results.length; j++) {
      var value = score(results[j], titles);
      if (info.isTv && results[j].sub === 1) value -= 5;
      if (value > bestScore) {
        bestScore = value;
        best = results[j];
      }
    }
    if (best && bestScore >= 60) return best;
    if (results.length === 1) return results[0];
  }
  return null;
}

async function chapters(slug) {
  var data = await http.fetchJson(DATA + '/anime?slug=' + encodeURIComponent(slug), {
    headers: apiHeaders()
  });
  var list = (data && Array.isArray(data.anime)) ? data.anime : [];
  var show = list[0] || {};
  var out = [];
  var source = Array.isArray(show.chapters) ? show.chapters : [];
  for (var i = 0; i < source.length; i++) {
    out.push({
      id: source[i].id,
      number: Number(source[i].chapter_number) || 0,
      sub: source[i].is_sub !== 0,
      dub: source[i].is_dub !== 0
    });
  }
  return out;
}

async function servers(chapterId) {
  var data = await http.fetchJson(DATA + '/servers?chapter=' + encodeURIComponent(chapterId), {
    headers: apiHeaders()
  });
  if (!data || !data.servers) return [];
  var out = [];
  var groups = ['sub', 'dub'];
  for (var g = 0; g < groups.length; g++) {
    var list = data.servers[groups[g]] || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].link) out.push({ lang: groups[g], link: list[i].link, name: list[i].name });
    }
  }
  return out;
}

function decryptSource(encoded) {
  try {
    var b64 = String(encoded || '').replace(/-/g, '+').replace(/_/g, '/');
    var pad = b64.length % 4;
    if (pad) b64 += '===='.slice(pad);
    var keyWords = CryptoJS.enc.Utf8.parse(CIPHER_KEY).words.concat([0, 0, 0, 0]);
    var key = CryptoJS.lib.WordArray.create(keyWords, 32);
    var iv = CryptoJS.enc.Utf8.parse(CIPHER_IV);
    var bytes = CryptoJS.AES.decrypt(
      { ciphertext: CryptoJS.enc.Base64.parse(b64) },
      key,
      { iv: iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }
    );
    var result = JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
    return result && result.file ? result.file : null;
  } catch (e) {
    return null;
  }
}

async function resolveSource(link) {
  var html = await http.fetchText(link, { headers: megaHeaders({ Referer: SITE + '/' }) });
  if (!html) return null;
  var id = html.match(/data-id="(\d+)"/);
  var base = html.match(/base_url:\s*['"]([^'"]+)['"]/);
  if (!id || !base) return null;

  var data = await http.fetchJson(
    base[1] + 'stream/getSources?id=' + id[1] + '&platform=OTHER&st=other',
    { headers: megaHeaders() }
  );
  if (!data) return null;
  var file = data.enc ? decryptSource(data.enc) : null;
  if (!file) return null;

  var tracks = [];
  var list = Array.isArray(data.tracks) ? data.tracks : [];
  for (var i = 0; i < list.length; i++) {
    if (!list[i].file || list[i].kind === 'thumbnails') continue;
    var label = list[i].label || 'Subtitle';
    var lower = label.toLowerCase();
    tracks.push({
      id: 'koto-sub-' + i,
      url: list[i].file,
      lang: lower.indexOf('english') !== -1 ? 'en' : (lower.indexOf('türk') !== -1 ? 'tr' : 'en'),
      label: label
    });
  }
  return { url: file, subtitles: tracks };
}

async function getStreams(id, mediaType, season, episode) {
  try {
    var info = await tmdb.resolveTmdbInfo(id, mediaType || 'tv');
    var show = await findShow(info);
    if (!show) {
      console.log('[KotoPlay] no show for ' + info.title + ' (' + info.originalTitle + ')');
      return [];
    }

    var list = await chapters(show.slug);
    var number = Number(episode) || 1;
    if (season != null && Number(season) > 1) {
      number = await tmdb.absoluteEpisode(info.id, Number(season), number, info.seasons);
    }
    var chapter = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].number === number) {
        chapter = list[i];
        break;
      }
    }
    if (!chapter) {
      console.log('[KotoPlay] no chapter ' + number + ' for ' + show.slug);
      return [];
    }

    var sources = await servers(chapter.id);
    var streams = [];
    var seenLang = {};
    for (var s = 0; s < sources.length; s++) {
      var source = sources[s];
      if (seenLang[source.lang]) continue;
      seenLang[source.lang] = true;
      var resolved = await resolveSource(source.link);
      if (!resolved) continue;
      var dubbed = source.lang === 'dub';
      var label = dubbed ? 'Dub' : 'Sub';
      var url = resolved.url.indexOf('#') === -1 ? resolved.url + '#.m3u8' : resolved.url;
      var headers = megaHeaders();
      streams.push({
        name: 'KotoPlay - ' + label,
        title: label + ' (1080p)' + (dubbed ? '' : ' - altyazı Nuvio’dan seçilir'),
        url: url,
        quality: '1080p',
        format: 'hls',
        isHls: true,
        language: 'en',
        provider: 'kotoplay',
        headers: headers,
        behaviorHints: { notWebReady: true, proxyHeaders: { request: headers } },
        subtitles: dubbed ? [] : resolved.subtitles
      });
    }

    console.log('[KotoPlay] ' + show.slug + ' chapter ' + number + ' -> ' + streams.length + ' stream(s)');
    return quality.sortStreamsByQuality(streams);
  } catch (e) {
    console.log('[KotoPlay] error: ' + (e && e.message ? e.message : e));
    return [];
  }
}

module.exports = { getStreams: getStreams };
