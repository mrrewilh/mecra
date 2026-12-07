var config = require('../shared/config');
var http = require('../shared/http');
var tmdb = require('../shared/tmdb');
var text = require('../shared/text');
var quality = require('../shared/quality');
var CryptoJS = require('crypto-js');

var BASE = config.sites.webfilmizle;
var HOT = config.sites.hotstream;

function siteHeaders(extra) {
  return http.headers(extra || { Referer: BASE + '/' });
}

function hotHeaders() {
  return http.headers({ Referer: HOT + '/', Accept: '*/*' });
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/&#(\d+);/g, function (all, code) {
      try {
        return String.fromCharCode(Number(code));
      } catch (e) {
        return all;
      }
    })
    .replace(/&#x([0-9a-f]+);/gi, function (all, code) {
      try {
        return String.fromCharCode(parseInt(code, 16));
      } catch (e) {
        return all;
      }
    })
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;/g, '-')
    .replace(/&mdash;/g, '-');
}

async function search(query) {
  var data = await http.fetchJson(
    BASE + '/wp-json/wp/v2/search?search=' + encodeURIComponent(query) + '&per_page=5',
    { headers: siteHeaders({ Accept: 'application/json' }) }
  );
  var out = [];
  if (!Array.isArray(data)) return out;
  for (var i = 0; i < data.length; i++) {
    var item = data[i] || {};
    if (!item.url) continue;
    out.push({ url: item.url, title: decodeEntities(item.title) });
  }
  return out;
}

async function findFilm(info) {
  var titles = [info.title, info.englishTitle, info.originalTitle];
  for (var i = 0; i < titles.length; i++) {
    if (!titles[i]) continue;
    var results = await search(titles[i]);
    if (!results.length) continue;

    var best = null;
    var bestScore = 0;
    for (var j = 0; j < results.length; j++) {
      for (var k = 0; k < titles.length; k++) {
        var score = text.score(titles[k], results[j].title);
        if (score > bestScore) {
          bestScore = score;
          best = results[j];
        }
      }
    }
    if (best && bestScore >= 60) return best;
    if (results.length === 1) return results[0];
  }
  return null;
}

function embedFromPage(html) {
  var list = html.match(/<iframe[^>]+src=["']([^"']+)["']/gi) || [];
  for (var i = 0; i < list.length; i++) {
    var match = list[i].match(/src=["']([^"']+)["']/i);
    if (!match || match[1].indexOf('/embed/') === -1) continue;
    if (match[1].indexOf(HOT) === -1) continue;
    return match[1];
  }
  return null;
}

// The player config is AES-encrypted with the videoId as the passphrase.
function playerConfig(html) {
  var match = html.match(/id="be-player-config"[^>]*data-config="([\s\S]*?)"/);
  if (!match) return null;
  var raw = match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  var configData;
  var stored;
  try {
    configData = JSON.parse(raw);
    stored = JSON.parse(configData.settings);
  } catch (e) {
    return null;
  }
  try {
    var params = CryptoJS.lib.CipherParams.create({
      ciphertext: CryptoJS.enc.Base64.parse(stored.ct),
      iv: stored.iv ? CryptoJS.enc.Hex.parse(stored.iv) : undefined,
      salt: stored.s ? CryptoJS.enc.Hex.parse(stored.s) : undefined
    });
    return JSON.parse(CryptoJS.AES.decrypt(params, configData.videoId).toString(CryptoJS.enc.Utf8));
  } catch (e) {
    return null;
  }
}

// The master lists a FULLHD variant; hand the player that URL, not the
// /list/ token, because the token is short-lived and single-use.
function bestVariant(master, base) {
  var lines = String(master).split(/\r?\n/);
  var best = null;
  var bestScore = 0;
  var info = '';
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (/^#EXT-X-STREAM-INF/i.test(line)) {
      info = line;
      continue;
    }
    if (!/^https?:/i.test(line) && line.charAt(0) !== '/') continue;
    var score = /\bFULLHD\b/i.test(info) || /1920x1080|1920x880/i.test(info) ? 1080 :
      (/1280x720|720p/i.test(info) ? 720 : 500);
    if (score > bestScore) {
      bestScore = score;
      best = line.indexOf('http') === 0 ? line : new URL(line, base).href;
    }
  }
  return best;
}

async function resolveFilm(filmUrl) {
  var html = await http.fetchText(filmUrl, {
    headers: siteHeaders({ Accept: 'text/html,*/*' })
  });
  if (!html) return null;
  var embedUrl = embedFromPage(html);
  if (!embedUrl) return null;

  var embed = await http.fetchText(embedUrl, {
    headers: siteHeaders({ Referer: BASE + '/', Accept: 'text/html,*/*' })
  });
  if (!embed) return null;
  var player = playerConfig(embed);
  if (!player || !player.video_location) return null;

  var master = await http.fetchText(player.video_location, { headers: hotHeaders() });
  if (!master || master.indexOf('#EXTM3U') !== 0) return null;
  var variant = bestVariant(master, player.video_location);
  if (!variant) return null;

  return {
    url: variant,
    title: player.title || 'Türkçe Dublaj',
    headers: hotHeaders()
  };
}

async function getStreams(id, mediaType, season, episode) {
  try {
    var info = await tmdb.resolveTmdbInfo(id, mediaType || 'movie');
    if (info.isTv) return [];
    var film = await findFilm(info);
    if (!film) {
      console.log('[WebFilmİzle] no film for ' + info.title + ' (' + info.originalTitle + ')');
      return [];
    }
    var resolved = await resolveFilm(film.url);
    if (!resolved) {
      console.log('[WebFilmİzle] no stream on ' + film.title);
      return [];
    }

    var url = resolved.url.indexOf('#') === -1 ? resolved.url + '#.m3u8' : resolved.url;
    var stream = {
      name: 'WebFilmİzle',
      title: 'WebFilmİzle - Türkçe Dublaj (1080p)',
      url: url,
      quality: '1080p',
      format: 'hls',
      isHls: true,
      language: 'tr',
      provider: 'webfilmizle',
      headers: resolved.headers,
      behaviorHints: { notWebReady: true, proxyHeaders: { request: resolved.headers } },
      subtitles: []
    };
    console.log('[WebFilmİzle] ' + film.title + ' -> ' + resolved.title);
    return quality.sortStreamsByQuality([stream]);
  } catch (e) {
    console.log('[WebFilmİzle] error: ' + (e && e.message ? e.message : e));
    return [];
  }
}

module.exports = { getStreams: getStreams };
