var config = require('../shared/config');
var http = require('../shared/http');
var tmdb = require('../shared/tmdb');
var text = require('../shared/text');
var quality = require('../shared/quality');

var API = config.sites.justanimeApi;
var SITE = config.sites.justanimeSite;

// Every request goes to JustAnime's own API and IDs are Anilist IDs.
// onyx serves the playlist from core.justanime.to; momo is the backup on a
// different CDN. An episode a server lacks answers 502, so a wrong guess
// just falls through to the next candidate.
var SERVERS = ['onyx', 'momo'];

function apiHeaders() {
  return http.headers({ Origin: SITE, Referer: SITE + '/', Accept: 'application/json' });
}

function entryNames(item) {
  var out = [];
  var title = item.title || {};
  if (title.english) out.push(title.english);
  if (title.romaji && title.romaji !== title.english) out.push(title.romaji);
  return out;
}

async function search(query) {
  var data = await http.fetchJson(API + '/search?query=' + encodeURIComponent(query) + '&page=1', {
    headers: apiHeaders()
  });
  var results = (data && Array.isArray(data.results)) ? data.results : [];
  var out = [];
  for (var i = 0; i < results.length; i++) {
    var item = results[i] || {};
    out.push({
      id: item.id,
      type: String(item.type || '').toUpperCase(),
      episodes: Number(item.episodes) || 0,
      names: entryNames(item)
    });
  }
  return out;
}

function entryScore(item, titles) {
  var best = 0;
  for (var i = 0; i < item.names.length; i++) {
    for (var j = 0; j < titles.length; j++) {
      var value = text.score(titles[j], item.names[i]);
      if (value > best) best = value;
    }
  }
  return best;
}

function pickBase(results, titles, isTv) {
  var best = null;
  var bestScore = 0;
  for (var i = 0; i < results.length; i++) {
    var item = results[i];
    if (!item.id) continue;
    if (isTv ? item.type === 'MOVIE' : item.type !== 'MOVIE') continue;
    var value = entryScore(item, titles);
    if (value > bestScore) {
      bestScore = value;
      best = item;
    }
  }
  // The entry's title has to be the title, or start with it.
  return bestScore >= 60 ? best : null;
}

// TMDB is asked for Turkish metadata. Its US alternative title can be an
// odd one ("One Piece Log: ..."), so the en-US name comes first.
async function englishName(info) {
  var fallback = info.englishTitle || '';
  if (!info.id) return fallback;
  var type = info.isTv ? 'tv' : 'movie';
  var data = await http.fetchJson(
    'https://api.themoviedb.org/3/' + type + '/' + info.id +
      '?api_key=' + encodeURIComponent(config.tmdbKey()) + '&language=en-US',
    { headers: http.headers({ Accept: 'application/json' }) }
  );
  return data ? (data.name || data.title || fallback) : fallback;
}

async function findBase(info) {
  var titles = [await englishName(info), info.englishTitle, info.originalTitle, info.title];
  for (var i = 0; i < titles.length; i++) {
    if (!titles[i]) continue;
    var results = await search(titles[i]);
    if (!results.length) continue;
    var base = pickBase(results, titles, info.isTv);
    if (base) return { base: base, results: results };
  }
  return null;
}

async function details(id) {
  var data = await http.fetchJson(API + '/anime/' + id, { headers: apiHeaders() });
  var entry = data && data.data ? data.data : data;
  return entry && entry.id ? entry : null;
}

// JustAnime labels the sequel chain itself: "Season 2", "Season 3 Part 2".
// Spin-offs get other labels (OVA, Movie, Special, ONA), so they stay out.
function seasonChain(entry) {
  var chain = [{ id: entry.id, season: 1, part: 1, year: 0 }];
  var list = Array.isArray(entry.relations) ? entry.relations : [];
  for (var i = 0; i < list.length; i++) {
    var relation = list[i] || {};
    var match = String(relation.relationType || '').match(/^Season\s+(\d+)(?:\s+Part\s+(\d+))?/i);
    if (!match || !relation.node || !relation.node.id || relation.node.id === entry.id) continue;
    chain.push({
      id: relation.node.id,
      season: Number(match[1]),
      part: Number(match[2]) || 1,
      year: 0
    });
  }
  chain.sort(function (a, b) {
    return (a.season - b.season) || (a.part - b.part);
  });
  return chain;
}

// Everything learned about an entry while resolving one title.
function Tracker(results) {
  this.results = results;
  this.entries = {};
  this.chain = null;
}

Tracker.prototype.entry = async function (id) {
  if (!this.entries[id]) this.entries[id] = await details(id);
  return this.entries[id];
};

Tracker.prototype.getChain = async function (baseId) {
  if (!this.chain) {
    var entry = await this.entry(baseId);
    this.chain = entry ? seasonChain(entry) : [{ id: baseId, season: 1, part: 1 }];
  }
  return this.chain;
};

Tracker.prototype.count = async function (id) {
  var known = this.entries[id];
  if (known && Number(known.episodes)) return Number(known.episodes);
  for (var i = 0; i < this.results.length; i++) {
    if (this.results[i].id === id && this.results[i].episodes) return this.results[i].episodes;
  }
  var entry = await this.entry(id);
  return entry && Number(entry.episodes) ? Number(entry.episodes) : 0;
};

// Episode `number` counted from `chain[from]` onwards, crossing into the
// next entries (parts) when a number runs past the end of one.
Tracker.prototype.walk = async function (chain, from, number) {
  for (var i = from; i < chain.length; i++) {
    var count = await this.count(chain[i].id);
    if (!count || number <= count) return { id: chain[i].id, episode: number };
    number -= count;
  }
  return null;
};

// Ordered attempts for the entry + episode behind a TMDB season/episode.
function plans(info, base, tracker, season, episode) {
  var e = Number(episode) || 1;
  var s = season == null ? 1 : Number(season);
  var out = [];

  if (s <= 1) {
    out.push(async function () {
      return { id: base.id, episode: e };
    });
    // TMDB sometimes merges two entries into one season.
    out.push(async function () {
      return tracker.walk(await tracker.getChain(base.id), 0, e);
    });
    return out;
  }

  // Numbering that stays inside the base entry (Naruto, One Piece). The
  // season labels count sequels, and TMDB often keeps those as one show.
  out.push(async function () {
    var absolute = await tmdb.absoluteEpisode(info.id, s, e, info.seasons);
    var count = await tracker.count(base.id);
    return count && absolute <= count ? { id: base.id, episode: absolute } : null;
  });

  out.push(async function () {
    var chain = await tracker.getChain(base.id);
    var targets = [];
    for (var i = 0; i < chain.length; i++) {
      if (chain[i].season === s) targets.push(i);
    }
    if (targets.length !== 1) return null;
    return { id: chain[targets[0]].id, episode: e };
  });

  out.push(async function () {
    var absolute = await tmdb.absoluteEpisode(info.id, s, e, info.seasons);
    var chain = await tracker.getChain(base.id);
    var from = -1;
    for (var i = 0; i < chain.length; i++) {
      if (chain[i].season === s) {
        from = i;
        break;
      }
    }
    // No such season label: count the absolute episode from the start.
    return from === -1
      ? tracker.walk(chain, 0, absolute)
      : tracker.walk(chain, from, e);
  });

  out.push(async function () {
    var absolute = await tmdb.absoluteEpisode(info.id, s, e, info.seasons);
    return { id: base.id, episode: absolute };
  });

  return out;
}

var LANGS = [
  ['english', 'en'], ['thai', 'th'], ['ภาษาไทย', 'th'], ['việt', 'vi'], ['viet', 'vi'],
  ['indonesia', 'id'], ['bahasa', 'id'], ['español', 'es'], ['spanish', 'es'], ['latino', 'es'],
  ['portugu', 'pt'], ['français', 'fr'], ['french', 'fr'], ['deutsch', 'de'], ['german', 'de'],
  ['italiano', 'it'], ['italian', 'it'], ['русский', 'ru'], ['russian', 'ru'],
  ['العربية', 'ar'], ['arabic', 'ar'], ['hindi', 'hi'], ['polski', 'pl'], ['polish', 'pl'],
  ['türkçe', 'tr'], ['turkish', 'tr'], ['한국어', 'ko'], ['korean', 'ko'],
  ['中文', 'zh'], ['chinese', 'zh']
];

function langFor(label) {
  var lower = String(label || '').toLowerCase();
  for (var i = 0; i < LANGS.length; i++) {
    if (lower.indexOf(LANGS[i][0]) !== -1) return LANGS[i][1];
  }
  return 'en';
}

function subtitlesFor(group, headers) {
  var list = (group && Array.isArray(group.subtitles)) ? group.subtitles : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var track = list[i];
    if (!track || !track.file || track.kind === 'thumbnails') continue;
    var label = track.label || 'Subtitle';
    out.push({
      id: 'justanime-sub-' + i,
      url: track.file,
      lang: langFor(label),
      label: label,
      headers: headers
    });
  }
  return out;
}

function row(server, lang, group, backup) {
  if (!group || !Array.isArray(group.sources) || !group.sources.length) return null;
  var source = group.sources[0];
  if (!source || !source.url) return null;

  var url = String(source.url);
  var isHls = source.isM3U8 === true || /\.m3u8/i.test(url);
  var playUrl = isHls && url.indexOf('#') === -1 ? url + '#.m3u8' : url;
  var headers = http.headers(group.headers || {});
  var level = /^\d{3,4}p$/.test(String(source.quality || '')) ? source.quality : '1080p';
  var kind = lang === 'dub' ? 'English Dub' : 'Sub';

  return {
    name: 'JustAnime',
    title: 'JustAnime - ' + kind + ' (' + level + (backup ? ', backup' : '') + ')',
    url: playUrl,
    quality: level,
    format: isHls ? 'hls' : 'mp4',
    isHls: isHls,
    language: lang === 'dub' ? 'en' : 'ja',
    provider: 'justanime',
    server: server,
    headers: headers,
    behaviorHints: { notWebReady: true, proxyHeaders: { request: headers } },
    subtitles: subtitlesFor(group, headers)
  };
}

async function loadEpisode(id, episode) {
  var responses = await Promise.all(SERVERS.map(function (server) {
    return http.fetchJson(API + '/watch/' + id + '/episode/' + episode + '/' + server, {
      headers: apiHeaders()
    });
  }));

  var streams = [];
  for (var i = 0; i < SERVERS.length; i++) {
    var data = responses[i];
    if (!data) continue;
    var backup = streams.length > 0;
    for (var l = 0; l < 2; l++) {
      var lang = l === 0 ? 'sub' : 'dub';
      var stream = row(SERVERS[i], lang, data[lang], backup);
      if (stream) streams.push(stream);
    }
  }
  return streams;
}

async function getStreams(id, mediaType, season, episode) {
  try {
    var raw = String(id == null ? '' : id).trim();
    var steps = [];
    var label = 'anilist:' + raw.replace(/^anilist:/, '');

    if (raw.indexOf('anilist:') === 0) {
      // Absolute anime ID: the episode number is already the entry's own.
      steps.push(async function () {
        return { id: Number(raw.slice(8).split(/[:/]/)[0]), episode: Number(episode) || 1 };
      });
    } else {
      var info = await tmdb.resolveTmdbInfo(id, mediaType || 'tv');
      var found = await findBase(info);
      if (!found) {
        console.log('[JustAnime] no entry for ' + info.title + ' (' + info.originalTitle + ')');
        return [];
      }
      label = (found.base.names[0] || '') + ' S' + (season == null ? '-' : season) + 'E' + episode;
      steps = plans(info, found.base, new Tracker(found.results), season, episode);
    }

    var seen = {};
    var tried = [];
    for (var i = 0; i < steps.length; i++) {
      var candidate = await steps[i]();
      if (!candidate || !candidate.id) continue;
      var key = candidate.id + ':' + candidate.episode;
      if (seen[key]) continue;
      seen[key] = true;
      tried.push(key);

      var streams = await loadEpisode(candidate.id, candidate.episode);
      if (!streams.length) continue;
      console.log(
        '[JustAnime] ' + label + ' -> anilist ' + candidate.id +
        ' episode ' + candidate.episode + ' (' + streams.length + ' stream(s))'
      );
      return quality.sortStreamsByQuality(streams);
    }
    console.log('[JustAnime] no stream for ' + label + ' (' + tried.join(', ') + ')');
    return [];
  } catch (e) {
    console.log('[JustAnime] error: ' + (e && e.message ? e.message : e));
    return [];
  }
}

module.exports = { getStreams: getStreams };
