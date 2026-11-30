import type { Locale } from './languages'

type LocalizedNames = Partial<Record<Locale, string>>

// Nintendo TW/JP/KR product listings for the three Tears of the Kingdom figures.
export const officialFigureNames: Record<string, LocalizedNames> = {
  '0100000004180902': { 'zh-Hant': '林克〖王國之淚〗', 'ja': 'リンク〖ティアーズ オブ ザ キングダム〗', 'ko': '링크〖티어스 오브 더 킹덤〗' },
  '0101000004190902': { 'zh-Hant': '薩爾達〖王國之淚〗', 'ja': 'ゼルダ〖ティアーズ オブ ザ キングダム〗', 'ko': '젤다〖티어스 오브 더 킹덤〗' },
  '01020100041a0902': { 'zh-Hant': '加儂多夫〖王國之淚〗', 'ja': 'ガノンドロフ〖ティアーズ オブ ザ キングダム〗', 'ko': '가논돌프〖티어스 오브 더 킹덤〗' },
}

export const officialGameNames: Record<string, LocalizedNames> = {
  'The Legend of Zelda: Tears of the Kingdom': { 'zh-Hant': '薩爾達傳說 王國之淚', 'ja': 'ゼルダの伝説 ティアーズ オブ ザ キングダム', 'ko': '젤다의 전설 티어스 오브 더 킹덤' },
  'The Legend of Zelda: Breath of the Wild': { 'zh-Hant': '薩爾達傳說 曠野之息', 'ja': 'ゼルダの伝説 ブレス オブ ザ ワイルド', 'ko': '젤다의 전설 브레스 오브 더 와일드' },
  'The Legend of Zelda: Echoes of Wisdom': { 'zh-Hant': '薩爾達傳說 智慧的再現', 'ja': 'ゼルダの伝説 知恵のかりもの', 'ko': '젤다의 전설 지혜의 투영' },
  'The Legend of Zelda: Skyward Sword HD': { 'zh-Hant': '薩爾達傳說 禦天之劍 HD', 'ja': 'ゼルダの伝説 スカイウォードソード HD', 'ko': '젤다의 전설 스카이워드 소드 HD' },
  'The Legend of Zelda: Link’s Awakening': { 'zh-Hant': '薩爾達傳說 夢見島', 'ja': 'ゼルダの伝説 夢をみる島', 'ko': '젤다의 전설 꿈꾸는 섬' },
  'Super Smash Bros. Ultimate': { 'zh-Hant': '任天堂明星大亂鬥 特別版', 'ja': '大乱闘スマッシュブラザーズ SPECIAL', 'ko': '슈퍼 스매시브라더스 얼티밋' },
  'Animal Crossing: New Horizons': { 'zh-Hant': '集合啦！動物森友會', 'ja': 'あつまれ どうぶつの森', 'ko': '모여봐요 동물의 숲' },
  'Mario Kart 8 Deluxe': { 'zh-Hant': '瑪利歐賽車8 豪華版', 'ja': 'マリオカート8 デラックス', 'ko': '마리오 카트 8 디럭스' },
  'Super Mario Odyssey': { 'zh-Hant': '超級瑪利歐 奧德賽', 'ja': 'スーパーマリオ オデッセイ', 'ko': '슈퍼 마리오 오디세이' },
  'Splatoon 3': { 'zh-Hant': '斯普拉遁 3', 'ja': 'スプラトゥーン3', 'ko': '스플래툰 3' },
  'Splatoon 2': { ja: 'スプラトゥーン2', ko: '스플래툰 2' },
  'Kirby and the Forgotten Land': { 'zh-Hant': '星之卡比 探索發現', 'ja': '星のカービィ ディスカバリー', 'ko': '별의 커비 디스커버리' },
  'Super Mario 3D World + Bowser’s Fury': { 'zh-Hant': '超級瑪利歐 3D世界 ＋ 狂怒世界', 'ja': 'スーパーマリオ ３Ｄワールド ＋ フューリーワールド', 'ko': '슈퍼 마리오 3D 월드 + 퓨리 월드' },
  'Xenoblade Chronicles 3': { 'zh-Hant': '異度神劍 3', 'ja': 'ゼノブレイド3', 'ko': '제노블레이드 크로니클스 3' },
  'Fire Emblem Engage': { 'zh-Hant': 'Fire Emblem Engage', 'ja': 'ファイアーエムブレム エンゲージ', 'ko': '파이어 엠블렘 Engage' },
  'Metroid Dread': { 'zh-Hant': '密特羅德 生存恐懼', 'ja': 'メトロイド ドレッド', 'ko': '메트로이드 드레드' },
}

export const officialSeriesNames: Record<string, LocalizedNames> = {
  'Super Smash Bros.': { 'zh-Hans': '大乱斗', 'zh-Hant': '大亂鬥', 'ja': 'スマブラ', 'ko': '슈퍼 스매시브라더스' },
  'Legend Of Zelda': { 'zh-Hans': '塞尔达传说', 'zh-Hant': '薩爾達傳說', 'ja': 'ゼルダの伝説', 'ko': '젤다의 전설' },
  'Super Mario Bros.': { 'zh-Hans': '超级马力欧', 'zh-Hant': '超級瑪利歐', 'ja': 'スーパーマリオ', 'ko': '슈퍼 마리오' },
}
