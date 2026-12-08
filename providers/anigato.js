/** Mecra provider: anigato | v0.2.2 */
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
    function details(id, type) {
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
            data = yield details(numericId, type);
          }
        } else if (/^\d+$/.test(raw)) {
          numericId = raw;
          data = yield details(raw, type);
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

// src/anigato/index.js
var config = require_config();
var http = require_http();
var tmdb = require_tmdb();
var text = require_text();
var quality = require_quality();
var SITE = config.sites.anigato;
function apiHeaders() {
  return http.headers({ Referer: SITE + "/", Accept: "application/json" });
}
function streamHeaders() {
  return http.headers({ Referer: SITE + "/", Accept: "*/*" });
}
var CODES = [
  ["english", "en"],
  ["t\xFCrk\xE7e", "tr"],
  ["turkish", "tr"],
  ["chinese", "zh"],
  ["\u4E2D\u6587", "zh"],
  ["indonesian", "id"],
  ["malay", "ms"],
  ["thai", "th"],
  ["\u0E44\u0E17\u0E22", "th"],
  ["vietnamese", "vi"],
  ["ti\u1EBFng vi\u1EC7t", "vi"],
  ["spanish", "es"],
  ["espa\xF1ol", "es"],
  ["portuguese", "pt"],
  ["portugu\xEAs", "pt"],
  ["french", "fr"],
  ["fran\xE7ais", "fr"],
  ["german", "de"],
  ["deutsch", "de"],
  ["italian", "it"],
  ["italiano", "it"],
  ["dutch", "nl"],
  ["nederlands", "nl"],
  ["polish", "pl"],
  ["polski", "pl"],
  ["romanian", "ro"],
  ["rom\xE2n\u0103", "ro"],
  ["czech", "cs"],
  ["\u010De\u0161tina", "cs"],
  ["albanian", "sq"],
  ["shqip", "sq"],
  ["russian", "ru"],
  ["\u0440\u0443\u0441\u0441\u043A\u0438\u0439", "ru"],
  ["ukrainian", "uk"],
  ["\u0443\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u0430", "uk"],
  ["arabic", "ar"],
  ["\u0627\u0644\u0639\u0631\u0628\u064A\u0629", "ar"],
  ["hindi", "hi"],
  ["\u0939\u093F\u0928\u094D\u0926\u0940", "hi"],
  ["japanese", "ja"],
  ["\u65E5\u672C\u8A9E", "ja"],
  ["korean", "ko"],
  ["\uD55C\uAD6D\uC5B4", "ko"]
];
function codeFor(value) {
  var lower = String(value || "").toLowerCase();
  if (/^[a-z]{2}(-[a-z0-9]+)?$/.test(lower)) return lower.split("-")[0];
  for (var i = 0; i < CODES.length; i++) {
    if (lower.indexOf(CODES[i][0]) !== -1) return CODES[i][1];
  }
  return "";
}
function search(title) {
  return __async(this, null, function* () {
    var data = yield http.fetchJson(
      SITE + "/api/search/all?q=" + encodeURIComponent(title) + "&limit=12&kind=all",
      { headers: apiHeaders() }
    );
    var list = data && Array.isArray(data.results) ? data.results : [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || item.kind !== "anime" || !item.id) continue;
      if (/MANGA|NOVEL/i.test(String(item.format || ""))) continue;
      out.push({ id: item.id, title: String(item.title || ""), year: Number(item.year) || 0 });
    }
    return out;
  });
}
function findShow(info) {
  return __async(this, null, function* () {
    var en = info.englishTitle || "";
    if (info.id) {
      var type = info.isTv ? "tv" : "movie";
      var detail = yield http.fetchJson(
        "https://api.themoviedb.org/3/" + type + "/" + info.id + "?api_key=" + encodeURIComponent(config.tmdbKey()) + "&language=en-US",
        { headers: http.headers({ Accept: "application/json" }) }
      );
      if (detail) en = detail.name || detail.title || en;
    }
    var titles = [en, info.englishTitle, info.originalTitle, info.title];
    for (var i = 0; i < titles.length; i++) {
      if (!titles[i]) continue;
      var results = yield search(titles[i]);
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
  });
}
function subtitleList(allStreams) {
  var list = [];
  for (var s = 0; s < allStreams.length; s++) {
    var subs = allStreams[s] && allStreams[s].subtitles || [];
    for (var a = 0; a < subs.length; a++) list.push(subs[a]);
  }
  var seen = {};
  var out = [];
  var preferred = ["tr", "en"];
  for (var p = 0; p < preferred.length; p++) {
    for (var i = 0; i < list.length; i++) {
      var track = list[i];
      if (!track || !track.url) continue;
      var lang = codeFor(track.lang);
      if (lang !== preferred[p] || seen[lang]) continue;
      if (/\.ass(\?|$)/i.test(track.url)) continue;
      seen[lang] = true;
      var url = track.url.indexOf("http") === 0 ? track.url : new URL(track.url, SITE).href;
      out.push({
        id: "anigato-" + lang + "-" + i,
        url,
        lang,
        headers: streamHeaders()
      });
    }
  }
  return out;
}
function workingStream(streams) {
  return __async(this, null, function* () {
    var count = Math.min(4, streams.length);
    for (var i = 0; i < count; i++) {
      var url = streams[i].url;
      if (!url) continue;
      if (url.indexOf("http") !== 0) url = new URL(url, SITE).href;
      var body = yield http.fetchText(url, { headers: streamHeaders() });
      if (body && body.indexOf("#EXTM3U") === 0) return url;
    }
    return null;
  });
}
function getStreams(id, mediaType, season, episode) {
  return __async(this, null, function* () {
    try {
      var info = yield tmdb.resolveTmdbInfo(id, mediaType || "tv");
      var show = yield findShow(info);
      if (!show) {
        console.log("[AniGato] no show for " + info.title + " (" + info.originalTitle + ")");
        return [];
      }
      var number = Number(episode) || 1;
      if (season != null && Number(season) > 1) {
        number = yield tmdb.absoluteEpisode(info.id, Number(season), number, info.seasons);
      }
      var title = info.englishTitle || info.title || show.title;
      var streams = [];
      var langs = ["sub", "dub"];
      for (var l = 0; l < langs.length; l++) {
        var data = yield http.fetchJson(
          SITE + "/api/watch/" + show.id + "/" + langs[l] + "/" + number + "?title=" + encodeURIComponent(title),
          { headers: apiHeaders() }
        );
        if (!data || !Array.isArray(data.streams) || !data.streams.length) continue;
        var url = yield workingStream(data.streams);
        if (!url) continue;
        var dubbed = langs[l] === "dub";
        streams.push({
          name: "AniGato - " + (dubbed ? "Dub" : "Sub"),
          title: (dubbed ? "Dub" : "Sub") + " (1080p) - T\xFCrk\xE7e altyaz\u0131 mevcut",
          url: url.indexOf("#") === -1 ? url + "#.m3u8" : url,
          quality: "1080p",
          format: "hls",
          isHls: true,
          language: dubbed ? "en" : "ja",
          provider: "anigato",
          headers: streamHeaders(),
          behaviorHints: { notWebReady: true, proxyHeaders: { request: streamHeaders() } },
          subtitles: subtitleList(data.streams)
        });
      }
      console.log("[AniGato] " + show.title + " episode " + number + " -> " + streams.length + " stream(s)");
      return quality.sortStreamsByQuality(streams);
    } catch (e) {
      console.log("[AniGato] error: " + (e && e.message ? e.message : e));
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

