# Mecra

Turkish Nuvio plugin: movies, series, anime, and cartoons.

## Providers

| Provider | Content | Notes |
|---|---|---|
| LiderFilm | movie + TV | dual TR/English HLS + VTT |
| DiziYou | TV | separate TR sub/dub rows (diziyou.love) |
| YabancıDizi | TV | VidMoly HLS |
| ÇizgiMax | anime/cartoon | Dzen/Tau MP4, site HLS relay, embeds |
| JustAnime | movie + TV anime | Anilist catalog, sub/dub 1080p HLS, 2 servers |
| WebFilmİzle | movie | Türkçe dublaj 1080p HLS, tek part |
| KotoPlay | movie + TV anime | Anilist kataloğu, ham 1080p HLS, yumuşak altyazı |
| AniGato | movie + TV anime | Anilist kataloğu, ham 1080p HLS, Türkçe altyazı seçeneği |
| HDFilmCehennemi | movie + TV | **disabled** — site is Cloudflare-challenged |
| Anizium | anime | **disabled** — site now requires a premium login |

## Install

Add this manifest URL in Nuvio → Settings → Content & Discovery → Plugins:

```
https://raw.githubusercontent.com/<your-user>/mecra/main/manifest.json
```

Only sideloaded Nuvio builds support plugins.

## Develop

```bash
. .deps/env.sh
npm install --prefix .deps
node build.js        # build src/<provider>/index.js -> providers/<name>.js
npm test             # scrape real sites and probe the first stream
```

## Debug & compare

`npm run debug` runs a provider with Nuvio's contract, traces every request, and
can emulate Nuvio's 1 MB fetch cap and 60 s timeout:

```bash
# One provider
npm run debug -- mecra/justanime 37854 tv 23 1173 --trace

# Compare two providers
npm run debug -- compare 37854 tv 23 1173 \
  --providers mecra/justanime,mecra/cizgimax --trace

# JSON output
npm run debug -- compare 37854 tv 23 1173 --providers mecra/justanime,mecra/cizgimax --json
```

It reports time, request count, downloaded bytes, truncation, stream count, and
the first stream. Reference repos live under `reference/repos/`.

To test the real app off-screen:

```bash
scripts/nuvio-desktop.sh start
scripts/nuvio-desktop.sh shot .deps/gui/shot.png
scripts/nuvio-desktop.sh stop
```

`providers/` is generated but committed: Nuvio loads those bundles.

## License

GPL-3.0. The Anizium provider is adapted from
[falsisdev/anthology](https://github.com/falsisdev/anthology) (GPL-3.0).
