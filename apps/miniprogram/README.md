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

Wake the keychain and add it under Devices. Standard NTAG215 figures can be generated and written directly from a figure page, keeping each figure's identity in local storage between writes. In **Local files**, import one or more amiibo files from a WeChat chat. Files stay on the phone for reuse. Select a file, choose the target and tap **Write**. Importing a file or adding a device never starts a write. Imports from a figure page must match that figure. The Mini Program accepts 540-, 572- and 2,048-byte files and requires a compatible device for each format.

Device records, generated figure UIDs, theme, language and reward stages stay on the phone. Bluetooth connections close after each operation. Catalog data and the retail amiibo key ship with the app. Images load from external hosts.
