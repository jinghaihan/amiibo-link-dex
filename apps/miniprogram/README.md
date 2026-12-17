# AmiiboLink Dex for WeChat

Run `pnpm mini:build` from the repository root. Import `apps/miniprogram` into WeChat DevTools with a Mini Program [test account](https://developers.weixin.qq.com/miniprogram/dev/devtools/sandbox.html) and base library 3.0.0 or newer. Keep your AppID local. The checked-in guest ID is for the simulator.

## Preview

Use Preview in DevTools or select the imported project in `mpqr`. For a comparison on the same phone, rebuild and generate a new preview for each mode.

| Command | Catalog and game lists | Details and devices |
| --- | --- | --- |
| `pnpm mini:build` | Skyline | WebView |
| `pnpm mini:skyline` | Skyline | Skyline |
| `pnpm mini:webview` | WebView | WebView |

All pages use WXML and WXSS. WeChat can fall back to its traditional renderer on unsupported clients. Check the renderer in the route logs when comparing builds.

## Keychains

Wake the keychain and add it under Devices. Select an amiibo file from a WeChat chat, choose the target and tap Write. Imports from a figure page must match that figure. The Mini Program accepts 540-, 572- and 2,048-byte files and requires a compatible device for each format.

Device records, theme, language and reward stages stay on the phone. Bluetooth connections close after each operation. The Mini Program does not generate files or bundle keys. Catalog data ships with the app. Images load from external hosts.
