import { disambiguateNames, figureName, gameName, gameSuggestions, searchFigures } from '@amiibo-link/core'
import { figureRewards, newHorizons, newHorizonsRewards, rewardName } from '@amiibo-link/data'
import catalog from '@amiibo-link/data/catalog.json'
import { describe, expect, it } from 'vitest'

describe('amiibo catalog', () => {
  it('distinguishes the Dread and Prime 4 Samus scan rewards', () => {
    const dread = 'Metroid Dread'
    const prime = 'Metroid Prime 4: Beyond'
    expect(figureRewards('05c0000004121302', dread)?.items[0]?.name).toBe('Energy Tank')
    expect(figureRewards('05c00000043b1302', dread)?.items.map(item => item.name)).toEqual(['Health refill'])
    expect(figureRewards('05c00000043b1302', prime)?.items[0]?.name).toBe('Vi-O-La radio')
    const game = catalog.games.findIndex(game => game.name === dread)
    expect(searchFigures(catalog, 'Missile+ Tank', game).figures.map(figure => figure.id)).toEqual(['05c4000004131302'])
  })

  it('uses one image source and unique model/variant keys', () => {
    const ids = new Set(catalog.figures.map(figure => `${figure.id}:${figure.variant ?? ''}`))
    expect(ids.size).toBe(catalog.figures.length)
    expect(catalog.figures.length).toBeGreaterThan(900)
    expect(catalog.figures.every(figure => figure.image.startsWith('https://raw.githubusercontent.com/8bitDream/AmiiboAPI/'))).toBe(true)
  })

  it('looks up the Chinese game alias and filters by compatibility rather than figure series', () => {
    const [option] = gameSuggestions(catalog, '王国之泪', 'zh-Hans')
    expect(option?.game).toBeDefined()
    expect(option?.label).toBe('塞尔达传说 王国之泪')
    const { figures: results } = searchFigures(catalog, '林克', option!.game!)
    const smash = results.find(figure => figure.id === '0100000000040002')
    expect(smash && figureName(smash, 'zh-Hans')).toBe('林克')
    expect(results.length).toBeLessThan(catalog.figures.length)
  })

  it('shows the edition on localized game details and keeps the original title searchable', () => {
    const base = 'The Legend of Zelda: Tears of the Kingdom'
    const edition = catalog.games.find(game => game.name === `${base} – Nintendo Switch 2 Edition`)!
    expect(gameName(edition, 'zh-Hans')).toBe('塞尔达传说 王国之泪 Nintendo Switch 2 Edition')
    expect(gameName(edition, 'ko')).toBe('젤다의 전설 티어스 오브 더 킹덤 Nintendo Switch 2 Edition')
    expect(gameSuggestions(catalog, 'TOTK', 'zh-Hans')[0]?.label).toBe('塞尔达传说 王国之泪')
  })

  it('keeps preferred names in the catalog and uses alternate names for search', () => {
    const knight = catalog.figures.find(figure => figure.id === '1f01000000270002')!
    const cloud = catalog.figures.find(figure => figure.id === '3600000002590002')!
    const link = catalog.figures.find(figure => figure.id === '01000000034d0902')!

    expect(figureName(knight, 'zh-Hans')).toBe('魅塔骑士')
    expect(searchFigures(catalog, '梅塔骑士', null).figures).toContain(knight)
    expect(figureName(cloud, 'zh-Hans')).toBe('克劳德')
    expect(figureName(link, 'ko')).toBe(link.name)
  })

  it('only qualifies identical names in a flat catalog', () => {
    const figures = ['0101000003560902', '01010000000e0002', '0140000003550902']
      .map(id => ({ ...catalog.figures.find(figure => figure.id === id)! }))
    disambiguateNames(figures)
    expect(figures.map(figure => figureName(figure, 'en'))).toEqual([
      'Zelda (Legend Of Zelda)',
      'Zelda (Super Smash Bros.)',
      'Guardian',
    ])
  })

  it('finds the named reward on the compatible figure', () => {
    const rewards = figureRewards('0100000000040002', 'The Legend of Zelda: Tears of the Kingdom')
    expect(rewards?.items.map(item => rewardName(item, 'zh-Hans'))).toContain('阴影之镜的布料')
  })

  it('finds Echoes of Wisdom outfits and keeps Dreaming Island Link’s bonus separate', () => {
    const echoes = catalog.games.findIndex(game => game.name === 'The Legend of Zelda: Echoes of Wisdom')
    expect(gameSuggestions(catalog, '智慧的再现', 'zh-Hans')[0]?.game).toBe(echoes)
    const awakening = 'The Legend of Zelda: Link\'s Awakening'
    const link = '0100000003990902'
    const guardian = '0140000003550902'
    const blackCat = searchFigures(catalog, '黑猫服', echoes).figures.map(figure => figure.id)
    expect(blackCat).toContain(guardian)
    expect(blackCat).not.toContain(link)
    expect(figureRewards(link, awakening)?.items[0]?.name).toBe('Shadow Link Plus Effect')
    expect(figureRewards(guardian, awakening)?.items[0]?.name).toBe('Great Fairy\'s Chamber')
  })

  it('finds Epona by either language and separates the horse from the New Leaf villager', () => {
    const [botw] = gameSuggestions(catalog, '旷野之息', 'zh-Hans')
    const [newLeaf] = gameSuggestions(catalog, '动森新叶', 'zh-Hans')
    const links = ['0100000000040002', '01000000034d0902']
    const crossover = ['01000000034b0902', '01000000034c0902', '0100000003540902', '0101010000170002']
    for (const query of ['Epona', '伊波娜']) {
      const { figures, suggestions } = searchFigures(catalog, query, botw!.game!)
      expect(figures.map(figure => figure.id).sort()).toEqual(links)
      expect(suggestions.map(figure => figure.id).sort()).toEqual(links)
      expect(searchFigures(catalog, query, newLeaf!.game!).figures.map(figure => figure.id).sort())
        .toEqual(crossover)
    }
  })

  it('matches named rewards only within the selected game', () => {
    const [botw] = gameSuggestions(catalog, '旷野之息', 'zh-Hans')
    const [totk] = gameSuggestions(catalog, '王国之泪', 'zh-Hans')
    const [acnh] = gameSuggestions(catalog, newHorizons, 'en')
    expect(searchFigures(catalog, '伊波娜', botw!.game!).figures).toHaveLength(2)
    expect(searchFigures(catalog, 'Ancient Core', totk!.game!).figures).toEqual([])
    expect(searchFigures(catalog, '伊波娜', acnh!.game!).figures).toEqual([])
    expect(searchFigures(catalog, '左纳乌认证纹', acnh!.game!).figures.map(figure => figure.id)).toContain('0100000003540902')
  })

  it('keeps Guardian rewards and progression conditions specific to each game', () => {
    const id = '0140000003550902'
    const breathOfTheWild = figureRewards(id, 'The Legend of Zelda: Breath of the Wild')
    const tearsOfTheKingdom = figureRewards(id, 'The Legend of Zelda: Tears of the Kingdom')

    expect(breathOfTheWild?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Ancient Core', note: 'rare' }),
      expect.objectContaining({ name: 'Ancient Arrow', note: 'rareParaglider' }),
    ]))
    expect(tearsOfTheKingdom?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Ancient-Sheikah Fabric', note: 'rare' }),
      expect.objectContaining({ name: 'Ancient Blade', note: 'commonDepths' }),
    ]))
  })

  it('indexes exchange lists and preserves the chapter requirement separately from drop rates', () => {
    const game = 'Fire Emblem Engage'
    const marth = '21000000000b0002'
    const table = figureRewards(marth, game)?.table
    expect(table?.specials).toHaveLength(3)
    expect(table?.groups.map(group => group.items.length)).toEqual([12, 12, 48])
    expect(table?.groups[1]?.items.find(item => item.name === 'Fódlan Winds')?.value).toBe(14)
    const index = catalog.games.findIndex(entry => entry.name === game)
    expect(searchFigures(catalog, 'Fódlan Winds', index).figures).toHaveLength(13)
  })

  it('indexes the distinct Three Houses music rewards for each Corrin figure', () => {
    const game = catalog.games.findIndex(game => game.name === 'Fire Emblem: Three Houses')
    const { figures: male } = searchFigures(catalog, 'Alight (Storm)', game)
    const { figures: female } = searchFigures(catalog, '譬え闇に堕ちるとも～焔', game)
    expect(male.map(figure => figure.id)).toEqual(['21050000025a0002'])
    expect(female.map(figure => figure.id)).toEqual(['2105010003630002'])
  })

  it('finds Splatoon gear in the game languages and keeps Raiders outfits separate', () => {
    const bigMan = '0809000004350402'
    const raidersBigMan = '0809000004f90402'
    const splatoon3 = catalog.games.findIndex(game => game.name === 'Splatoon 3')
    for (const query of ['Manta Mask', '曼蛇的面具'])
      expect(searchFigures(catalog, query, splatoon3).figures.map(figure => figure.id).sort()).toEqual([bigMan, raidersBigMan])
    expect(figureRewards(bigMan, 'Splatoon Raiders')?.items[0]?.name).toBe('Bite Waders')
    expect(figureRewards(raidersBigMan, 'Splatoon Raiders')?.items[0]?.name).toBe('Manta Fighting Gear')
  })

  it('finds localized Mario Kart suits across the amiibo franchises', () => {
    const game = 'Mario Kart 8 Deluxe'
    const kart = catalog.games.findIndex(entry => entry.name === game)
    const link = '0100000000040002'
    const shiver = '0807000004330402'
    expect(searchFigures(catalog, '海拉鲁赛手服', kart).figures.map(figure => figure.id)).toContain(link)
    expect(figureRewards(shiver, game)?.items[0]?.name).toBe('Inkling Suit')
    expect(figureRewards('0013000002660102', game)?.items[0]?.note).toBe('kartDaisySuit')
  })

  it('keeps the Mario Wonder power-up specific to each edition', () => {
    const poplin = '0025010004c30102'
    const wonder = 'Super Mario Bros. Wonder'
    const park = `${wonder} – Nintendo Switch 2 Edition + Meetup in Bellabel Park`
    expect(figureRewards(poplin, wonder)?.items.map(item => item.name)).toEqual(['Bubble Flower'])
    expect(figureRewards(poplin, park)?.items.map(item => item.name)).toEqual(['Super Flower Pot', 'Camp Central decorations'])
  })

  it('keeps the 3DS Poochy Dash reward out of Wii U Woolly World', () => {
    const poochy = '00800102035d0302'
    const wiiU = 'Yoshi\'s Woolly World'
    const threeDS = `Poochy & ${wiiU}`
    expect(catalog.games).toContainEqual(expect.objectContaining({ name: threeDS, platform: '3DS' }))
    expect(figureRewards(poochy, threeDS)?.items.map(item => item.name)).toEqual(['Call Poochy', 'Poochy Dash Time Attack'])
    expect(figureRewards(poochy, wiiU)?.items.map(item => item.name)).toEqual(['Call Poochy'])
  })

  it('distinguishes Kirby variants in Planet Robobot and includes the newer Air Riders pairs', () => {
    expect(figureRewards('1f00000002540c02', 'Kirby: Planet Robobot')?.items[0]?.name).toBe('UFO')
    expect(figureRewards('1f000000000a0002', 'Kirby: Planet Robobot')?.items[0]?.name).toBe('Smash Bros.')
    const airRiders = catalog.games.findIndex(game => game.name === 'Kirby Air Riders')
    expect(searchFigures(catalog, 'Dragoon', airRiders).figures.map(figure => figure.id)).toEqual(['1f00010004c51e03'])
    expect(figureRewards('1f02010004c81e03', 'Kirby Air Riders')?.items[0]?.name).toBe('Hydra')
  })

  it('shows the right Monster Hunter reward per figure and game', () => {
    const ena = '35060000040d0f02'
    const rise = 'Monster Hunter Rise'
    expect(figureRewards('350b0000042d1802', rise)?.items[0]).toMatchObject({
      name: 'Formal Dragon',
      note: 'mhSunbreakHunter',
    })
    expect(figureRewards('350e000004fc0f02', rise)?.items.map(item => item.name)).toEqual(['amiibo Lottery'])
    expect(figureRewards(ena, rise)?.items[0]?.name).toBe('Monster Hunter Stories 2 Sticker Set')
    expect(figureRewards(ena, 'Monster Hunter Stories 2: Wings of Ruin')?.items.map(item => item.name))
      .toEqual(['Kyle\'s Outfit', 'Ena\'s Outfit', 'Tsukino\'s Lunar Luck'])
    expect(figureRewards('3501000002e30f02', 'Monster Hunter Stories')?.items[0]?.name).toBe('Navtonoth')
  })

  it('finds Fire Emblem characters by Chinese series aliases across amiibo lines', () => {
    for (const query of ['Fire Emblem', '火焰纹章', '火焰之纹章', '火纹', '火紋', '聖火降魔錄', '圣火降魔录']) {
      const { figures } = searchFigures(catalog, query, null)
      expect(figures).toHaveLength(13)
      expect(figures).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: 'Ike', series: 'Super Smash Bros.' }),
        expect.objectContaining({ name: 'Alm', series: 'Fire Emblem' }),
      ]))
    }
    expect(searchFigures(catalog, '火纹 艾克', null).figures.map(figure => figure.id)).toEqual(['2101000000180002'])
  })

  it('finds Xenoblade figures and game suggestions under official and common names', () => {
    for (const query of ['异度神剑', '異度神劍', '异度之刃', '異度之刃', '제노블레이드 크로니클스']) {
      const ids = searchFigures(catalog, query, null).figures.map(figure => figure.id)
      expect(ids).toHaveLength(5)
      expect(ids).toContain('22400000002b0002')
      expect(gameSuggestions(catalog, query, 'zh-Hans').map(option => option.label))
        .toEqual(['异度神剑 3', '异度神剑 终极版 Nintendo Switch 2 Edition', 'Xenoblade Chronicles 3D'])
    }
    expect(gameSuggestions(catalog, '异度之刃3', 'zh-Hans')[0]?.label).toBe('异度神剑 3')
    expect(searchFigures(catalog, '异度之刃 修尔克', null).figures.map(figure => figure.id)).toEqual(['22400000002b0002'])
    expect(gameSuggestions(catalog, '银河战士4', 'zh-Hans')[0]?.label).toBe('密特罗德 究极4 穿越未知')
  })

  it('suggests the individual games for a series name while filtering the franchise figures', () => {
    const zelda = gameSuggestions(catalog, '塞尔达', 'zh-Hans')
    expect(zelda.slice(0, 2).map(option => option.label)).toEqual([
      '塞尔达传说 王国之泪',
      '塞尔达传说 旷野之息',
    ])

    for (const query of ['夢見島', '織夢島']) {
      expect(gameSuggestions(catalog, query, 'zh-Hant')[0]?.label).toBe('薩爾達傳說 織夢島')
    }

    const fireEmblem = gameSuggestions(catalog, '火纹', 'zh-Hans')
    expect(fireEmblem).toHaveLength(6)
    expect(fireEmblem[0]?.label).toBe('Fire Emblem 风花雪月')
    expect(searchFigures(catalog, '火纹', fireEmblem[0]!.game!).figures).toHaveLength(12)

    expect(gameSuggestions(catalog, '动森', 'zh-Hans')[0]?.label).toBe('集合啦！动物森友会')
    expect(searchFigures(catalog, '动森', null).figures.every(figure => figure.gameSeries === 'Animal Crossing')).toBe(true)
  })

  it('treats alternate Mario spellings as the same series and supports a game subtitle', () => {
    const official = searchFigures(catalog, '马力欧', null)
    const common = searchFigures(catalog, '马里奥', null)
    expect(common.figures).toEqual(official.figures)
    expect(common.figures.some(figure => figure.name === 'Mario')).toBe(true)
    expect(gameSuggestions(catalog, '马里奥', 'zh-Hans')).toEqual(gameSuggestions(catalog, '马力欧', 'zh-Hans'))
    expect(gameSuggestions(catalog, '马里奥 奥德赛', 'zh-Hans').map(option => option.label)).toEqual(['超级马力欧 奥德赛'])
  })

  it('covers the Fire Emblem figures already linked to each game in the catalog', () => {
    for (const figure of catalog.figures) {
      for (const [index] of figure.games ?? []) {
        const game = catalog.games[index]!.name
        if (/^Fire Emblem[ :]/.test(game))
          expect(figureRewards(figure.id, game)?.items.every(item => Boolean(item?.name))).toBe(true)
      }
    }
  })

  it('provides New Horizons effects for both catalog editions', () => {
    const [game] = gameSuggestions(catalog, newHorizons, 'en')
    const { figures } = searchFigures(catalog, '', game!.game!)
    expect(figures.length).toBeGreaterThan(500)
    expect(figures.filter(figure => !newHorizonsRewards(figure.id))).toEqual([])
  })

  it('keeps a normal resident separate from Sanrio and special characters', () => {
    const rio = newHorizonsRewards('0a1c000103d30502')
    expect(rio?.residents[0]?.en).toBe('Rio')
    expect(rio?.shop).toBeUndefined()
    expect(rio?.posters).toHaveLength(1)

    const isabelle = newHorizonsRewards('01810000037d0002')
    expect(isabelle?.residents).toEqual([])
    expect(isabelle?.hotel).toBe(false)
    expect(isabelle?.vacationHome).toBe(true)

    const villager = newHorizonsRewards('0180000000080002')
    expect(villager?.photo).toBe(false)
    expect(villager?.posters).toHaveLength(1)
  })

  it('includes exact in-game translations and handles figures with two possible visitors', () => {
    const rider = newHorizonsRewards('0100000003540902')
    expect(rider?.residents[0]?.['zh-Hans']).toBe('米涅鲁')
    expect(rider?.shop).toContainEqual(expect.objectContaining({
      names: expect.objectContaining({ 'zh-Hans': '左纳乌认证纹', 'zh-Hant': '左納烏認證紋' }),
      price: 3000,
    }))

    const bigMan = newHorizonsRewards('0809000004350402')
    expect(bigMan?.residents.map(names => names.en)).toEqual(['Cece', 'Viché'])
    expect(bigMan?.shop).toContainEqual(expect.objectContaining({
      names: expect.objectContaining({ en: 'Big Man bench' }),
      price: 3330,
    }))
  })
})
