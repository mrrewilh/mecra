var config = require('../shared/config');
var http = require('../shared/http');
var tmdb = require('../shared/tmdb');
var text = require('../shared/text');
var quality = require('../shared/quality');

var SITE = config.sites.anigato;

function apiHeaders() {
  return http.headers({ Referer: SITE + '/', Accept: 'application/json' });
}

function streamHeaders() {
  return http.headers({ Referer: SITE + '/', Accept: '*/*' });
}

var CODES = [
  ['english', 'en'], ['türkçe', 'tr'], ['turkish', 'tr'], ['chinese', 'zh'], ['中文', 'zh'],
  ['indonesian', 'id'], ['malay', 'ms'], ['thai', 'th'], ['ไทย', 'th'], ['vietnamese', 'vi'],
  ['tiếng việt', 'vi'], ['spanish', 'es'], ['español', 'es'], ['portuguese', 'pt'],
  ['português', 'pt'], ['french', 'fr'], ['français', 'fr'], ['german', 'de'], ['deutsch', 'de'],
  ['italian', 'it'], ['italiano', 'it'], ['dutch', 'nl'], ['nederlands', 'nl'], ['polish', 'pl'],
  ['polski', 'pl'], ['romanian', 'ro'], ['română', 'ro'], ['czech', 'cs'], ['čeština', 'cs'],
  ['albanian', 'sq'], ['shqip', 'sq'], ['russian', 'ru'], ['русский', 'ru'], ['ukrainian', 'uk'],
  ['українська', 'uk'], ['arabic', 'ar'], ['العربية', 'ar'], ['hindi', 'hi'], ['हिन्दी', 'hi'],
  ['japanese', 'ja'], ['日本語', 'ja'], ['korean', 'ko'], ['한국어', 'ko']
];

function codeFor(value) {
  var lower = String(value || '').toLowerCase();
  if (/^[a-z]{2}(-[a-z0-9]+)?$/.test(lower)) return lower.split('-')[0];
  for (var i = 0; i < CODES.length; i++) {
    if (lower.indexOf(CODES[i][0]) !== -1) return CODES[i][1];
  }
  return '';
}

async function search(title) {
  var data = await http.fetchJson(
    SITE + '/api/search/all?q=' + encodeURIComponent(title) + '&limit=12&kind=all',
    { headers: apiHeaders() }
  );
  var list = (data && Array.isArray(data.results)) ? data.results : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var item = list[i];
    if (!item || item.kind !== 'anime' || !item.id) continue;
    if (/MANGA|NOVEL/i.test(String(item.format || ''))) continue;
    out.push({ id: item.id, title: String(item.title || ''), year: Number(item.year) || 0 });
  }
  return out;
}

async function findShow(info) {
  // TMDB's US alternative for One Piece is "One Piece Log: ..."; use the
  // en-US name first, like the other anime providers.
  var en = info.englishTitle || '';
  if (info.id) {
    var type = info.isTv ? 'tv' : 'movie';
    var detail = await http.fetchJson(
      'https://api.themoviedb.org/3/' + type + '/' + info.id +
        '?api_key=' + encodeURIComponent(config.tmdbKey()) + '&language=en-US',
      { headers: http.headers({ Accept: 'application/json' }) }
    );
    if (detail) en = detail.name || detail.title || en;
  }
  var titles = [en, info.englishTitle, info.originalTitle, info.title];
  for (var i = 0; i < titles.length; i++) {
    if (!titles[i]) continue;
    var results = await search(titles[i]);
    if (!results.length) continue;
    var best = null;
    var bestScore = 0;
    for (var j = 0; j < results.length; j++) {
      for (var k = 0; k < titles.length; k++) {
        var value = text.score(titles[k], results[j].title);
        if (info.year && results[j].year && Math.abs(results[j].year - Number(info.year)) > 1) {
          value -= 25;
        }
        if (value > bestScore) {
          bestScore = value;
          best = results[j];
        }
      }
    }
    if (best && bestScore >= 60) return best;
    if (results.length === 1) return results[0];
  }
  return null;
}

function subtitleList(allStreams) {
  var list = [];
  for (var s = 0; s < allStreams.length; s++) {
    var subs = (allStreams[s] && allStreams[s].subtitles) || [];
    for (var a = 0; a < subs.length; a++) list.push(subs[a]);
  }
  var seen = {};
  var out = [];
  // Turkish first: those addon subtitle rows that only show "Bilinmeyen"
  // are not from us. This provider carries real VTT tracks with ISO codes.
  var preferred = ['tr', 'en'];
  for (var p = 0; p < preferred.length; p++) {
    for (var i = 0; i < list.length; i++) {
      var track = list[i];
      if (!track || !track.url) continue;
      var lang = codeFor(track.lang);
      if (lang !== preferred[p] || seen[lang]) continue;
      if (/\.ass(\?|$)/i.test(track.url)) continue;
      seen[lang] = true;
      var url = track.url.indexOf('http') === 0 ? track.url : new URL(track.url, SITE).href;
      out.push({
        id: 'anigato-' + lang + '-' + i,
        url: url,
        lang: lang,
        headers: streamHeaders()
      });
    }
  }
  return out;
}

async function workingStream(streams) {
  var count = Math.min(4, streams.length);
  for (var i = 0; i < count; i++) {
    var url = streams[i].url;
    if (!url) continue;
    if (url.indexOf('http') !== 0) url = new URL(url, SITE).href;
    var body = await http.fetchText(url, { headers: streamHeaders() });
    if (body && body.indexOf('#EXTM3U') === 0) return url;
  }
  return null;
}

async function getStreams(id, mediaType, season, episode) {
  try {
    var info = await tmdb.resolveTmdbInfo(id, mediaType || 'tv');
    var show = await findShow(info);
    if (!show) {
      console.log('[AniGato] no show for ' + info.title + ' (' + info.originalTitle + ')');
      return [];
    }

    var number = Number(episode) || 1;
    if (season != null && Number(season) > 1) {
      number = await tmdb.absoluteEpisode(info.id, Number(season), number, info.seasons);
    }
    var title = info.englishTitle || info.title || show.title;

    var streams = [];
    var langs = ['sub', 'dub'];
    for (var l = 0; l < langs.length; l++) {
      var data = await http.fetchJson(
        SITE + '/api/watch/' + show.id + '/' + langs[l] + '/' + number + '?title=' + encodeURIComponent(title),
        { headers: apiHeaders() }
      );
      if (!data || !Array.isArray(data.streams) || !data.streams.length) continue;
      var url = await workingStream(data.streams);
      if (!url) continue;
      var dubbed = langs[l] === 'dub';
      streams.push({
        name: 'AniGato - ' + (dubbed ? 'Dub' : 'Sub'),
        title: (dubbed ? 'Dub' : 'Sub') + ' (1080p) - Türkçe altyazı mevcut',
        url: url.indexOf('#') === -1 ? url + '#.m3u8' : url,
        quality: '1080p',
        format: 'hls',
        isHls: true,
        language: dubbed ? 'en' : 'ja',
        provider: 'anigato',
        headers: streamHeaders(),
        behaviorHints: { notWebReady: true, proxyHeaders: { request: streamHeaders() } },
        subtitles: subtitleList(data.streams)
      });
    }

    console.log('[AniGato] ' + show.title + ' episode ' + number + ' -> ' + streams.length + ' stream(s)');
    return quality.sortStreamsByQuality(streams);
  } catch (e) {
    console.log('[AniGato] error: ' + (e && e.message ? e.message : e));
    return [];
  }
}

module.exports = { getStreams: getStreams };
