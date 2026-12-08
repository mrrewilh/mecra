/** Mecra provider: justanime | v0.2.2 */
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};

// src/shared/config.js
var require_config = __commonJS({
  "src/shared/config.js"(exports2, module2) {
    var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
    function tmdbKey() {
      try {
        if (typeof TMDB_API_KEY !== "undefined" && TMDB_API_KEY) return TMDB_API_KEY;
      } catch (e) {
      }
      try {
        if (typeof globalThis !== "undefined" && globalThis.TMDB_API_KEY) {
          return globalThis.TMDB_API_KEY;
        }
      } catch (e) {
      }
      return "";
    }
    module2.exports = {
      ua: UA,
      tmdbKey,
      sites: {
        hdfilmcehennemi: "https://www.hdfilmcehennemi.nl",
        hdfilmcehennemiEmbed: "https://hdfilmcehennemi.mobi",
        diziyou: "https://www.diziyou.love",
        diziyouStorage: "https://storage.diziyou.love",
        yabancidizi: "https://yabancidizi.news",
        liderfilmizle: "https://liderfilmizle.vip",
        liderfilmPlay: "https://play.liderfilm.cc",
        cizgimax: "https://cizgimax.online",
        tauVideo: "https://tau-video.xyz",
        aniziumApi: "https://api.anizium.co",
        aniziumSite: "https://anizium.co",
        justanimeApi: "https://core.justanime.to/api",
        justanimeSite: "https://justanime.to",
        webfilmizle: "https://webfilmizle.com",
        hotstream: "https://hotstream.club",
        kotoplay: "https://kotoplay.to",
        megaplay: "https://megaplay.buzz",
        anigato: "https://anigato.lol"
      }
    };
  }
});

// src/shared/http.js
var require_http = __commonJS({
  "src/shared/http.js"(exports2, module2) {
    var config2 = require_config();
    function headers(extra) {
      var out = {
        "User-Agent": config2.ua,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8"
      };
      if (extra) {
        for (var key in extra) {
          if (Object.prototype.hasOwnProperty.call(extra, key)) out[key] = extra[key];
        }
      }
      return out;
    }
    function fetchText(url, options) {
      return __async(this, null, function* () {
        try {
          var res = yield fetch(url, options);
          if (!res || !res.ok) return null;
          return yield res.text();
        } catch (e) {
          return null;
        }
      });
    }
    function fetchJson(url, options) {
      return __async(this, null, function* () {
        try {
          var res = yield fetch(url, options);
          if (!res || !res.ok) return null;
          return yield res.json();
        } catch (e) {
          return null;
        }
      });
    }
    function fetchStatus(url, options) {
      return __async(this, null, function* () {
        try {
          var res = yield fetch(url, options);
          return res ? res.status : 0;
        } catch (e) {
          return 0;
        }
      });
    }
    module2.exports = {
      headers,
      fetchText,
      fetchJson,
      fetchStatus
    };
  }
});

// src/shared/tmdb.js
var require_tmdb = __commonJS({
  "src/shared/tmdb.js"(exports2, module2) {
    var config2 = require_config();
    var http2 = require_http();
    function isTv(mediaType) {
      return mediaType === "tv" || mediaType === "series";
    }
    function api(path, params) {
      var query = "api_key=" + encodeURIComponent(config2.tmdbKey());
      if (params) {
        for (var key in params) {
          if (Object.prototype.hasOwnProperty.call(params, key)) {
            query += "&" + key + "=" + encodeURIComponent(params[key]);
          }
        }
      }
      return "https://api.themoviedb.org/3" + path + "?" + query;
    }
    function details2(id, type) {
      return __async(this, null, function* () {
        return http2.fetchJson(
          api("/" + type + "/" + id, {
            language: "tr-TR",
            append_to_response: "alternative_titles"
          })
        );
      });
    }
    function alternativeTitles(data) {
      var alt = data && data.alternative_titles || {};
      var list = alt.results || alt.titles || [];
      var out = [];
      var seen = {};
      for (var i = 0; i < list.length; i++) {
        var title = String(list[i] && list[i].title || "").trim();
        if (!title || seen[title]) continue;
        seen[title] = true;
        out.push({
          title,
          country: String(list[i] && list[i].iso_3166_1 || "").toUpperCase()
        });
      }
      return out;
    }
    function englishTitleFrom(data) {
      var list = alternativeTitles(data);
      for (var i = 0; i < list.length; i++) {
        if (list[i].country === "US" || list[i].country === "GB") return list[i].title;
      }
      return "";
    }
    function resolveTmdbInfo(id, mediaType) {
      return __async(this, null, function* () {
        var raw = String(id == null ? "" : id).trim();
        if (raw.indexOf(":") !== -1) raw = raw.split(":")[0];
        var tv = isTv(mediaType);
        var type = tv ? "tv" : "movie";
        var data = null;
        var numericId = null;
        if (raw.indexOf("tt") === 0) {
          var found = yield http2.fetchJson(
            api("/find/" + raw, { external_source: "imdb_id", language: "tr-TR" })
          );
          var list = found ? tv ? found.tv_results : found.movie_results : null;
          var item = list && list[0];
          if (item) {
            numericId = item.id;
            data = yield details2(numericId, type);
          }
        } else if (/^\d+$/.test(raw)) {
          numericId = raw;
          data = yield details2(raw, type);
        }
        if (!data) {
          return {
            id: numericId,
            type,
            isTv: tv,
            title: "",
            originalTitle: "",
            englishTitle: "",
            alternativeTitles: [],
            year: "",
            imdbId: raw.indexOf("tt") === 0 ? raw : "",
            seasons: []
          };
        }
        var date = data.release_date || data.first_air_date || "";
        return {
          id: data.id,
          type,
          isTv: tv,
          title: data.title || data.name || "",
          originalTitle: data.original_title || data.original_name || "",
          englishTitle: englishTitleFrom(data),
          alternativeTitles: alternativeTitles(data),
          year: date ? String(date).split("-")[0] : "",
          imdbId: data.imdb_id || (raw.indexOf("tt") === 0 ? raw : ""),
          seasons: data.seasons || []
        };
      });
    }
    function absoluteEpisode(tmdbId, season, episode, seasons) {
      return __async(this, null, function* () {
        if (season == null || episode == null) return episode;
        var target = Number(episode);
        var seasonNumber = Number(season);
        var list = seasons;
        if (!list || !list.length) {
          var data = yield http2.fetchJson(api("/tv/" + tmdbId, { language: "en-US" }));
          list = data && data.seasons || [];
        }
        var seasonInfo = null;
        for (var s = 0; s < list.length; s++) {
          if (Number(list[s].season_number) === seasonNumber) {
            seasonInfo = list[s];
            break;
          }
        }
        if (seasonInfo && target > (seasonInfo.episode_count || 0)) return target;
        var total = 0;
        for (var i = 0; i < list.length; i++) {
          var number = list[i].season_number;
          if (number > 0 && number < seasonNumber) {
            total += list[i].episode_count || 0;
          }
        }
        return total + target;
      });
    }
    module2.exports = {
      isTv,
      resolveTmdbInfo,
      absoluteEpisode
    };
  }
});

// src/shared/text.js
var require_text = __commonJS({
  "src/shared/text.js"(exports2, module2) {
    function clean(value) {
      if (!value) return "";
      var s = String(value).toLowerCase();
      try {
        if (typeof s.normalize === "function") {
          s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        }
      } catch (e) {
      }
      return s.replace(/[ıİ]/g, "i").replace(/[üÜ]/g, "u").replace(/[öÖ]/g, "o").replace(/[şŞ]/g, "s").replace(/[ğĞ]/g, "g").replace(/[çÇ]/g, "c").replace(/[âÂ]/g, "a").replace(/[îÎ]/g, "i").replace(/[ûÛ]/g, "u").replace(/[^a-z0-9]/g, "").trim();
    }
    function slugify(value) {
      if (!value) return "";
      var s = String(value).toLowerCase();
      try {
        if (typeof s.normalize === "function") {
          s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        }
      } catch (e) {
      }
      return s.replace(/[ıİ]/g, "i").replace(/[üÜ]/g, "u").replace(/[öÖ]/g, "o").replace(/[şŞ]/g, "s").replace(/[ğĞ]/g, "g").replace(/[çÇ]/g, "c").replace(/[âÂ]/g, "a").replace(/[îÎ]/g, "i").replace(/[ûÛ]/g, "u").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    }
    function score(query, candidate) {
      var q = clean(query);
      var c = clean(candidate);
      if (!q || !c) return 0;
      if (q === c) return 100;
      if (c.indexOf(q) === 0) return 80 - Math.min(20, c.length - q.length);
      if (c.indexOf(q) !== -1) return 60 - Math.min(20, c.length - q.length);
      if (q.indexOf(c) === 0) return 40 - Math.min(20, q.length - c.length);
      return 0;
    }
    function bestMatch(items, titles, getTitle, filter) {
      var best = null;
      var bestScore = 0;
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (filter && !filter(item)) continue;
        var itemTitle = getTitle(item) || "";
        for (var j = 0; j < titles.length; j++) {
          var value = score(titles[j], itemTitle);
          if (value > bestScore) {
            bestScore = value;
            best = item;
          }
        }
      }
      return best;
    }
    module2.exports = {
      clean,
      slugify,
      score,
      bestMatch
    };
  }
});

// src/shared/quality.js
var require_quality = __commonJS({
  "src/shared/quality.js"(exports2, module2) {
    function qualityScore(stream) {
      if (!stream) return 0;
      var text2 = ((stream.quality || "") + " " + (stream.title || "") + " " + (stream.name || "")).toLowerCase();
      if (/\b(4k|2160p?|uhd)\b/.test(text2)) return 2160;
      if (/\b(2k|1440p?|qhd)\b/.test(text2)) return 1440;
      if (/\b(1080p?|fhd)\b/.test(text2)) return 1080;
      if (/\b(720p?)\b/.test(text2)) return 720;
      if (/\b(540p?)\b/.test(text2)) return 540;
      if (/\b(480p?)\b/.test(text2)) return 480;
      if (/\b(360p?)\b/.test(text2)) return 360;
      if (stream.isHls) return 500;
      return 1;
    }
    function sortStreamsByQuality(streams) {
      if (!Array.isArray(streams) || streams.length < 2) return streams || [];
      return streams.slice().sort(function(a, b) {
        return qualityScore(b) - qualityScore(a);
      });
    }
    module2.exports = {
      qualityScore,
      sortStreamsByQuality
    };
  }
});

// src/justanime/index.js
var config = require_config();
var http = require_http();
var tmdb = require_tmdb();
var text = require_text();
var quality = require_quality();
var API = config.sites.justanimeApi;
var SITE = config.sites.justanimeSite;
var SERVERS = ["onyx", "momo"];
function apiHeaders() {
  return http.headers({ Origin: SITE, Referer: SITE + "/", Accept: "application/json" });
}
function entryNames(item) {
  var out = [];
  var title = item.title || {};
  if (title.english) out.push(title.english);
  if (title.romaji && title.romaji !== title.english) out.push(title.romaji);
  return out;
}
function search(query) {
  return __async(this, null, function* () {
    var data = yield http.fetchJson(API + "/search?query=" + encodeURIComponent(query) + "&page=1", {
      headers: apiHeaders()
    });
    var results = data && Array.isArray(data.results) ? data.results : [];
    var out = [];
    for (var i = 0; i < results.length; i++) {
      var item = results[i] || {};
      out.push({
        id: item.id,
        type: String(item.type || "").toUpperCase(),
        episodes: Number(item.episodes) || 0,
        names: entryNames(item)
      });
    }
    return out;
  });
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
    if (isTv ? item.type === "MOVIE" : item.type !== "MOVIE") continue;
    var value = entryScore(item, titles);
    if (value > bestScore) {
      bestScore = value;
      best = item;
    }
  }
  return bestScore >= 60 ? best : null;
}
function englishName(info) {
  return __async(this, null, function* () {
    var fallback = info.englishTitle || "";
    if (!info.id) return fallback;
    var type = info.isTv ? "tv" : "movie";
    var data = yield http.fetchJson(
      "https://api.themoviedb.org/3/" + type + "/" + info.id + "?api_key=" + encodeURIComponent(config.tmdbKey()) + "&language=en-US",
      { headers: http.headers({ Accept: "application/json" }) }
    );
    return data ? data.name || data.title || fallback : fallback;
  });
}
function findBase(info) {
  return __async(this, null, function* () {
    var titles = [yield englishName(info), info.englishTitle, info.originalTitle, info.title];
    for (var i = 0; i < titles.length; i++) {
      if (!titles[i]) continue;
      var results = yield search(titles[i]);
      if (!results.length) continue;
      var base = pickBase(results, titles, info.isTv);
      if (base) return { base, results };
    }
    return null;
  });
}
function details(id) {
  return __async(this, null, function* () {
    var data = yield http.fetchJson(API + "/anime/" + id, { headers: apiHeaders() });
    var entry = data && data.data ? data.data : data;
    return entry && entry.id ? entry : null;
  });
}
function seasonChain(entry) {
  var chain = [{ id: entry.id, season: 1, part: 1, year: 0 }];
  var list = Array.isArray(entry.relations) ? entry.relations : [];
  for (var i = 0; i < list.length; i++) {
    var relation = list[i] || {};
    var match = String(relation.relationType || "").match(/^Season\s+(\d+)(?:\s+Part\s+(\d+))?/i);
    if (!match || !relation.node || !relation.node.id || relation.node.id === entry.id) continue;
    chain.push({
      id: relation.node.id,
      season: Number(match[1]),
      part: Number(match[2]) || 1,
      year: 0
    });
  }
  chain.sort(function(a, b) {
    return a.season - b.season || a.part - b.part;
  });
  return chain;
}
function Tracker(results) {
  this.results = results;
  this.entries = {};
  this.chain = null;
}
Tracker.prototype.entry = function(id) {
  return __async(this, null, function* () {
    if (!this.entries[id]) this.entries[id] = yield details(id);
    return this.entries[id];
  });
};
Tracker.prototype.getChain = function(baseId) {
  return __async(this, null, function* () {
    if (!this.chain) {
      var entry = yield this.entry(baseId);
      this.chain = entry ? seasonChain(entry) : [{ id: baseId, season: 1, part: 1 }];
    }
    return this.chain;
  });
};
Tracker.prototype.count = function(id) {
  return __async(this, null, function* () {
    var known = this.entries[id];
    if (known && Number(known.episodes)) return Number(known.episodes);
    for (var i = 0; i < this.results.length; i++) {
      if (this.results[i].id === id && this.results[i].episodes) return this.results[i].episodes;
    }
    var entry = yield this.entry(id);
    return entry && Number(entry.episodes) ? Number(entry.episodes) : 0;
  });
};
Tracker.prototype.walk = function(chain, from, number) {
  return __async(this, null, function* () {
    for (var i = from; i < chain.length; i++) {
      var count = yield this.count(chain[i].id);
      if (!count || number <= count) return { id: chain[i].id, episode: number };
      number -= count;
    }
    return null;
  });
};
function plans(info, base, tracker, season, episode) {
  var e = Number(episode) || 1;
  var s = season == null ? 1 : Number(season);
  var out = [];
  if (s <= 1) {
    out.push(function() {
      return __async(this, null, function* () {
        return { id: base.id, episode: e };
      });
    });
    out.push(function() {
      return __async(this, null, function* () {
        return tracker.walk(yield tracker.getChain(base.id), 0, e);
      });
    });
    return out;
  }
  out.push(function() {
    return __async(this, null, function* () {
      var absolute = yield tmdb.absoluteEpisode(info.id, s, e, info.seasons);
      var count = yield tracker.count(base.id);
      return count && absolute <= count ? { id: base.id, episode: absolute } : null;
    });
  });
  out.push(function() {
    return __async(this, null, function* () {
      var chain = yield tracker.getChain(base.id);
      var targets = [];
      for (var i = 0; i < chain.length; i++) {
        if (chain[i].season === s) targets.push(i);
      }
      if (targets.length !== 1) return null;
      return { id: chain[targets[0]].id, episode: e };
    });
  });
  out.push(function() {
    return __async(this, null, function* () {
      var absolute = yield tmdb.absoluteEpisode(info.id, s, e, info.seasons);
      var chain = yield tracker.getChain(base.id);
      var from = -1;
      for (var i = 0; i < chain.length; i++) {
        if (chain[i].season === s) {
          from = i;
          break;
        }
      }
      return from === -1 ? tracker.walk(chain, 0, absolute) : tracker.walk(chain, from, e);
    });
  });
  out.push(function() {
    return __async(this, null, function* () {
      var absolute = yield tmdb.absoluteEpisode(info.id, s, e, info.seasons);
      return { id: base.id, episode: absolute };
    });
  });
  return out;
}
var LANGS = [
  ["english", "en"],
  ["thai", "th"],
  ["\u0E20\u0E32\u0E29\u0E32\u0E44\u0E17\u0E22", "th"],
  ["vi\u1EC7t", "vi"],
  ["viet", "vi"],
  ["indonesia", "id"],
  ["bahasa", "id"],
  ["espa\xF1ol", "es"],
  ["spanish", "es"],
  ["latino", "es"],
  ["portugu", "pt"],
  ["fran\xE7ais", "fr"],
  ["french", "fr"],
  ["deutsch", "de"],
  ["german", "de"],
  ["italiano", "it"],
  ["italian", "it"],
  ["\u0440\u0443\u0441\u0441\u043A\u0438\u0439", "ru"],
  ["russian", "ru"],
  ["\u0627\u0644\u0639\u0631\u0628\u064A\u0629", "ar"],
  ["arabic", "ar"],
  ["hindi", "hi"],
  ["polski", "pl"],
  ["polish", "pl"],
  ["t\xFCrk\xE7e", "tr"],
  ["turkish", "tr"],
  ["\uD55C\uAD6D\uC5B4", "ko"],
  ["korean", "ko"],
  ["\u4E2D\u6587", "zh"],
  ["chinese", "zh"]
];
function langFor(label) {
  var lower = String(label || "").toLowerCase();
  for (var i = 0; i < LANGS.length; i++) {
    if (lower.indexOf(LANGS[i][0]) !== -1) return LANGS[i][1];
  }
  return "en";
}
function subtitlesFor(group, headers) {
  var list = group && Array.isArray(group.subtitles) ? group.subtitles : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var track = list[i];
    if (!track || !track.file || track.kind === "thumbnails") continue;
    var label = track.label || "Subtitle";
    out.push({
      id: "justanime-sub-" + i,
      url: track.file,
      lang: langFor(label),
      label,
      headers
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
  var playUrl = isHls && url.indexOf("#") === -1 ? url + "#.m3u8" : url;
  var headers = http.headers(group.headers || {});
  var level = /^\d{3,4}p$/.test(String(source.quality || "")) ? source.quality : "1080p";
  var kind = lang === "dub" ? "English Dub" : "Sub";
  return {
    name: "JustAnime",
    title: "JustAnime - " + kind + " (" + level + (backup ? ", backup" : "") + ")",
    url: playUrl,
    quality: level,
    format: isHls ? "hls" : "mp4",
    isHls,
    language: lang === "dub" ? "en" : "ja",
    provider: "justanime",
    server,
    headers,
    behaviorHints: { notWebReady: true, proxyHeaders: { request: headers } },
    subtitles: subtitlesFor(group, headers)
  };
}
function loadEpisode(id, episode) {
  return __async(this, null, function* () {
    var responses = yield Promise.all(SERVERS.map(function(server) {
      return http.fetchJson(API + "/watch/" + id + "/episode/" + episode + "/" + server, {
        headers: apiHeaders()
      });
    }));
    var streams = [];
    for (var i = 0; i < SERVERS.length; i++) {
      var data = responses[i];
      if (!data) continue;
      var backup = streams.length > 0;
      for (var l = 0; l < 2; l++) {
        var lang = l === 0 ? "sub" : "dub";
        var stream = row(SERVERS[i], lang, data[lang], backup);
        if (stream) streams.push(stream);
      }
    }
    return streams;
  });
}
function getStreams(id, mediaType, season, episode) {
  return __async(this, null, function* () {
    try {
      var raw = String(id == null ? "" : id).trim();
      var steps = [];
      var label = "anilist:" + raw.replace(/^anilist:/, "");
      if (raw.indexOf("anilist:") === 0) {
        steps.push(function() {
          return __async(this, null, function* () {
            return { id: Number(raw.slice(8).split(/[:/]/)[0]), episode: Number(episode) || 1 };
          });
        });
      } else {
        var info = yield tmdb.resolveTmdbInfo(id, mediaType || "tv");
        var found = yield findBase(info);
        if (!found) {
          console.log("[JustAnime] no entry for " + info.title + " (" + info.originalTitle + ")");
          return [];
        }
        label = (found.base.names[0] || "") + " S" + (season == null ? "-" : season) + "E" + episode;
        steps = plans(info, found.base, new Tracker(found.results), season, episode);
      }
      var seen = {};
      var tried = [];
      for (var i = 0; i < steps.length; i++) {
        var candidate = yield steps[i]();
        if (!candidate || !candidate.id) continue;
        var key = candidate.id + ":" + candidate.episode;
        if (seen[key]) continue;
        seen[key] = true;
        tried.push(key);
        var streams = yield loadEpisode(candidate.id, candidate.episode);
        if (!streams.length) continue;
        console.log(
          "[JustAnime] " + label + " -> anilist " + candidate.id + " episode " + candidate.episode + " (" + streams.length + " stream(s))"
        );
        return quality.sortStreamsByQuality(streams);
      }
      console.log("[JustAnime] no stream for " + label + " (" + tried.join(", ") + ")");
      return [];
    } catch (e) {
      console.log("[JustAnime] error: " + (e && e.message ? e.message : e));
      return [];
    }
  });
}
module.exports = { getStreams };

if (typeof globalThis !== "undefined" && typeof module !== "undefined" && module.exports) {
  if (module.exports.getStreams) globalThis.getStreams = module.exports.getStreams;
  if (module.exports.getCatalog) globalThis.getCatalog = module.exports.getCatalog;
  if (module.exports.getMeta) globalThis.getMeta = module.exports.getMeta;
  if (module.exports.getSubtitles) globalThis.getSubtitles = module.exports.getSubtitles;
}

