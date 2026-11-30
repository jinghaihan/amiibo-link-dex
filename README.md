# amiibo-link-dex

A local-first amiibo catalog and companion for compatible Bluetooth keychains.

Search by game or figure, check the rewards a figure can unlock, then generate and write an amiibo to your keychain. You can also import an existing file.

<p align="center">
  <img src="./assets/screenshot.png" alt="AmiiboLink Dex showing its dark catalog grid and full-width search">
</p>

[Search results](./assets/search.png) · [Game rewards and keychain writing](./assets/detail.png)

## Features

- Browse the catalog with consistent AmiiboAPI product photos.
- Search figures and compatible games from one field, with keyboard navigation and removable game filters.
- See game-specific effects, including sourced item names and scan conditions for selected Zelda figures.
- Generate standard NTAG215 amiibo data on demand using Web Crypto.
- Import 540- or 572-byte NTAG215 files and 2,048-byte NTAG I2C Plus files. The catalog-wide import also accepts amiibo missing from the catalog.
- Write NTAG215 data over Web Bluetooth using AmiiboLink V1 or V2. Send 2K files using Pixl.js File Transfer mode on compatible firmware.
- English, Simplified Chinese, Traditional Chinese, Japanese, and Korean interface. The app detects the browser’s preferred language and remembers manual selection.
- Catalog names are resolved when generating the data. Official translations take priority over community translations, with the original AmiiboAPI name used when a translation is unavailable.

## Development

```sh
pnpm install
pnpm dev
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

Connect a compatible device from Chrome or Edge on localhost or HTTPS. The app detects the AmiiboLink protocol automatically before writing or managing a device. Use Device management to connect saved keychains and change their operating mode. For 2K files, open File Transfer mode on a compatible Pixl.js device, then select the uploaded file in its Amiibo Emulator.

For on-demand generation, serve your 160-byte `key_retail.bin` at the site root. During local development, put it in `public/`. Git ignores this file. Build and hosting tools serve any copy in `public/` to visitors. When the key is unavailable, use the catalog-wide import to write an existing .bin file.

Use `pnpm catalog` to rebuild the local catalog snapshot from its documented sources. Photos load from AmiiboAPI's image repository. Use `pnpm screenshots` with a local server on port 4175 to capture the UI in isolated Chromium. Set `DEX_BASE_URL` for another local port and `DEX_CHROMIUM` for a different installed headless Chromium executable.

Write framing, failure handling, and V2 packet encoding are tested with synthetic data. Bluetooth compatibility with a physical keychain still needs verification.

## Credits

- [AmiiboAPI](https://github.com/8bitDream/AmiiboAPI) and [N3evin](https://github.com/N3evin/AmiiboAPI) for catalog metadata, game-effect records, and product image links.
- [Pixl.js](https://github.com/solosky/pixl.js) for the Simplified Chinese names used where an official name has not been matched, and the public AmiiboLink BLE protocol documentation.
- [Super Smash Bros. Ultimate fighter data](https://www.smashbros.com/assets_v2/data/fighter.json) and the Nintendo [Traditional Chinese](https://www.nintendo.com/tw/amiibo/lineup), [Japanese](https://www.nintendo.com/jp/hardware/amiibo/lineup/series.html), and [Korean](https://www.nintendo.com/kr/amiibo/lineup) product listings for localized names.
- [amiitool](https://github.com/socram8888/amiitool) and [amiitool-rs](https://github.com/TheDrawingCoder-Gamer/amiitool-rs) for the NFC layout, authentication, and blank tag template. See the [MIT notices](./third-party-licenses/amiitool.txt).
- [Zelda Wiki](https://zeldawiki.wiki/wiki/Amiibo_in_Tears_of_the_Kingdom) and [amiibo life](https://amiibo.life/games) for checking game-specific effects.
- [Icônes](https://icones.js.org/) and [Geist](https://vercel.com/geist) for interaction and design references.

Data provenance is recorded in [sources.json](./public/catalogs/sources.json) and [NOTICE](./public/catalogs/NOTICE.txt). Product imagery and game content belong to their respective rights holders. The repository contains no amiibo dump files.
