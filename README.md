# amiibo-link-dex

A local-first amiibo catalog and companion for Bluetooth keychains.

Search by game or amiibo, see what each figure unlocks, and write amiibo data to a compatible keychain. You can also import an existing `.bin` file.

<p align='center'>
<img src='./assets/detail.png' alt="Link’s Tears of the Kingdom rewards, including the Mirror of Twilight Fabric and the three pieces of the Twilight armor set" />
</p>

## Features

- Browse games by series. Pick a cartridge to see compatible amiibo and search rewards for that game.
- Search figures and compatible games from one field and see rewards and scan conditions by game.
- Generate standard NTAG215 data in your browser and keep each figure’s identity between writes. Import local `.bin` files for amiibo outside the catalog.
- Write NTAG215 data to compatible AmiiboLink keychains. Send 2,048-byte files using Pixl.js File Transfer on compatible firmware.
- Remember keychains, change their operating modes, and restore factory settings on supported devices. Bluetooth disconnects after each operation.
- Use the interface in English, Simplified Chinese, Traditional Chinese, Japanese, or Korean, with official localized names where available.

## Credits

- Nintendo for the game cover artwork.
- [AmiiboAPI](https://github.com/8bitDream/AmiiboAPI) and [N3evin](https://github.com/N3evin/AmiiboAPI) for catalog metadata, game-effect records, and product image links.
- [Pixl.js](https://github.com/solosky/pixl.js) for the Simplified Chinese names used where an official name has not been matched, and the public AmiiboLink BLE protocol documentation.
- [Super Smash Bros. Ultimate fighter data](https://www.smashbros.com/assets_v2/data/fighter.json) and the Nintendo [Traditional Chinese](https://www.nintendo.com/tw/amiibo/lineup), [Japanese](https://www.nintendo.com/jp/hardware/amiibo/lineup/series.html), and [Korean](https://www.nintendo.com/kr/amiibo/lineup) product listings for localized names.
- [amiitool](https://github.com/socram8888/amiitool) and [amiitool-rs](https://github.com/TheDrawingCoder-Gamer/amiitool-rs) for the NFC layout, authentication, and blank tag template. See the [MIT notices](./third-party-licenses/amiitool.txt).
- Zelda Wiki’s [Breath of the Wild](https://zeldawiki.wiki/wiki/Amiibo_in_Breath_of_the_Wild) and [Tears of the Kingdom](https://zeldawiki.wiki/wiki/Amiibo_in_Tears_of_the_Kingdom) drop tables for featured rewards and progression conditions, plus [Breath of the Wild](https://zeldawiki.wiki/wiki/Category:Breath_of_the_Wild_Sprites) and [Tears of the Kingdom](https://zeldawiki.wiki/wiki/Category:Tears_of_the_Kingdom_Sprites) item icons. [botw-totk-tracker](https://github.com/jinghaihan/botw-totk-tracker) and [nJOY](https://i-njoy.net/zdtk_54.html) for localized item names.
- [Nookipedia](https://nookipedia.com/wiki/Amiibo#In_New_Horizons) for New Horizons amiibo effects and item icons, and [ACNH Spreadsheet](https://docs.google.com/spreadsheets/d/13d_LAJPlxMa_DubPTuirkIV4DERBMXbrWQsmSh8ReK4/edit) and its [translations](https://docs.google.com/spreadsheets/d/1MMbsvDfu59OY9YBEAfHhFJ6O8vRTllNFgMrX7RBZuyI/edit) for item prices and in-game names.
- [Icônes](https://icones.js.org/) and [Geist](https://vercel.com/geist) for interaction and design references.
- Wikipedia’s platform game lists and game articles for version-specific first release dates. Sources are recorded with the [release-date data](./apps/web/src/domain/game-releases.json).

Product imagery and game content belong to their respective rights holders. Catalog sources and third-party terms are documented in [sources.json](./apps/web/public/catalogs/sources.json) and [NOTICE](./apps/web/public/catalogs/NOTICE.txt).

## License

Project code is licensed under the [MIT](./LICENSE.md) License © [jinghaihan](https://github.com/jinghaihan).
