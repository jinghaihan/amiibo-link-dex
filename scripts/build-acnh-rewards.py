"""Build New Horizons rewards from the ACNH Spreadsheet data and translations XLSX exports."""

import json
import sys
import unicodedata
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
LOCALES = {"en": "USen", "zh-Hans": "CNzh", "zh-Hant": "TWzh", "ja": "JPja", "ko": "KRko"}
SANRIO = {
    "gor11": "Hello Kitty", "cbr18": "Pompompurin", "shp14": "Kiki & Lala",
    "elp11": "Cinnamoroll", "der10": "My Melody", "rbt20": "Kerokerokeroppi",
}
CROSSOVER = {"brd20": "Zelda", "der12": "Zelda", "squ19": "Splatoon", "squ20": "Splatoon"}
ZELDA_WEARABLES_AND_TOOLS = {
    "ancient princess costume", "ancient princess sandals", "ancient princess wig",
    "champion outfit", "champion wig", "hero's sword and shield", "hylian boots",
    "hylian trousers", "link hat", "link outfit", "majora's mask", "mineru costume",
    "ocarina of time", "tri headband", "tri rod", "tulin outfit",
}
HOTEL_UNAVAILABLE = {
    "Blathers", "Brewster", "Don", "Grams", "Kapp'n", "Leila", "Leilani", "Luna",
    "Isabelle", "Mabel", "Orville", "Mr. Resetti", "Resetti", "Sable", "Timmy", "Tommy", "Tom Nook", "Wilbur",
}


class Workbook:
    def __init__(self, path):
        self.archive = ZipFile(path)
        self.strings = []
        if "xl/sharedStrings.xml" in self.archive.namelist():
            self.strings = [
                "".join(node.itertext())
                for node in ET.fromstring(self.archive.read("xl/sharedStrings.xml")).findall("{*}si")
            ]
        relationships = {
            item.get("Id"): item.get("Target").lstrip("/")
            for item in ET.fromstring(self.archive.read("xl/_rels/workbook.xml.rels"))
        }
        self.sheets = {}
        for sheet in ET.fromstring(self.archive.read("xl/workbook.xml")).findall(".//{*}sheet"):
            ref = relationships[next(value for key, value in sheet.attrib.items() if key.endswith("}id"))]
            self.sheets[sheet.get("name")] = ref if ref.startswith("xl/") else f"xl/{ref}"

    def rows(self, sheet):
        def cells(row):
            for cell in row:
                column = cell.get("r").rstrip("0123456789")
                value = cell.findtext("{*}v")
                if cell.get("t") == "s":
                    value = self.strings[int(value)]
                elif cell.get("t") == "inlineStr":
                    value = "".join(cell.find("{*}is").itertext())
                if value is not None:
                    yield column, value

        rows = ET.fromstring(self.archive.read(self.sheets[sheet])).iterfind(".//{*}row")
        headers = dict(cells(next(rows)))
        for row in rows:
            yield {headers[col]: value for col, value in cells(row) if headers.get(col)}


def key(value):
    return "".join(c for c in unicodedata.normalize("NFKD", value.casefold()) if c.isalnum())


def names(row):
    return {locale: row[col] for locale, col in LOCALES.items() if row.get(col) not in (None, "", "NA")}


def find_collection(row):
    name, series, version = row["Name"], row.get("HHA Series"), row.get("Version Added")
    if row.get("Source Notes") == "Scan the associated Sanrio amiibo card":
        return next(theme for theme in SANRIO.values() if name.startswith(f"{theme} "))
    if version != "3.0.0" or "LEGO" in name or row.get("Source") != "Nook Shopping Promotion":
        return None
    if series == "The Legend of Zelda" or name.lower() in ZELDA_WEARABLES_AND_TOOLS:
        return "Zelda"
    return "Splatoon"


def build(data, translations):
    catalog = json.loads((ROOT / "apps/web/public/catalogs/catalog.json").read_text())
    game_indices = {
        index for index, game in enumerate(catalog["games"])
        if game["name"].startswith("Animal Crossing: New Horizons")
    }
    villagers = {row["Id"]: names(row) for row in translations.rows("Villagers")}
    special = {row["Id"]: names(row) for row in translations.rows("Special NPCs")}
    actors = villagers | special

    posters = {}
    item_names = {}
    for sheet in translations.sheets:
        if sheet == "Readme":
            continue
        for row in translations.rows(sheet):
            if row.get("USen"):
                item_names.setdefault(key(row["USen"]), names(row))

    for row in data.rows("Posters"):
        if row["Filename"].startswith("PosterNpc"):
            actor = row["Filename"].removeprefix("PosterNpcNml").removeprefix("PosterNpcSp").lower()
            posters.setdefault(actor, []).append({"names": item_names[key(row["Name"])], "price": int(float(row["Buy"]))})

    by_name = {}
    for code, actor in actors.items():
        name = key(actor["en"])
        if name not in by_name or code.lower() in posters:
            by_name[name] = code
    by_name.update({"donresetti": "mob", "kkslider": "tkkA", "sporkcrackle": "pig05"})
    posters[by_name["wisp"].lower()] = posters["gst"]

    promotions = {group: {} for group in ("Zelda", "Splatoon", *SANRIO.values())}
    for sheet in ("Housewares", "Miscellaneous", "Wall-mounted", "Ceiling Decor", "Interior Structures",
                  "Wallpaper", "Floors", "Rugs", "Posters", "ToolsGoods", "Tops", "Bottoms", "Dress-Up",
                  "Headwear", "Accessories", "Socks", "Shoes", "Bags", "Umbrellas"):
        for row in data.rows(sheet):
            if row.get("Buy") in (None, "NA"):
                continue
            collection = find_collection(row)
            if not collection:
                continue
            item = row["Name"]
            promotions[collection][item] = {
                "names": item_names.get(key(item), {"en": item}),
                "price": int(float(row["Buy"])),
            }

    entries = {}
    used_actors = set()
    for figure in catalog["figures"]:
        effects = {
            catalog["descriptions"][description]
            for index, uses in figure.get("games", []) if index in game_indices
            for description, _ in uses
        }
        if not effects:
            continue
        crossover = [
            code for code in CROSSOVER
            if any(f"villager {actors[code]['en']} /" in effect for effect in effects)
        ]
        if crossover:
            codes = crossover
        elif figure["name"] == "Villager":
            codes = ["villager"]
        elif figure["character"] == "Timmy & Tommy":
            codes = ["rcm", "rct"]
        else:
            codes = [by_name.get(key(figure["character"])) or by_name.get(key(figure["name"]))]
        if None in codes:
            raise ValueError(f"Unknown New Horizons character: {figure['id']} {figure['name']}")
        collection = CROSSOVER[codes[0]] if crossover else SANRIO.get(codes[0])
        entries[figure["id"]] = {"actors": codes, **({"shop": collection} if collection else {})}
        used_actors.update(codes)

    actors["villager"] = {"en": "Villager"}
    villager_poster = next(row for row in data.rows("Posters") if row["Name"] == "Villager's poster")
    posters["villager"] = [{"names": item_names[key(villager_poster["Name"])], "price": int(float(villager_poster["Buy"]))}]
    result = {
        "entries": dict(sorted(entries.items())),
        "actors": {
            code: {
                "names": actors[code],
                **({"posters": posters[code.lower()]} if code.lower() in posters else {}),
                **({"resident": True} if code in villagers else {}),
                **({"hotel": True} if code != "villager" and actors[code]["en"] not in HOTEL_UNAVAILABLE else {}),
            }
            for code in sorted(used_actors)
        },
        "shops": {
            collection: [items[name] for name in sorted(items, key=str.casefold)]
            for collection, items in promotions.items()
        },
    }
    output = ROOT / "apps/web/src/locales/acnh-rewards.json"
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(entries)} amiibo, {len(used_actors)} characters, {sum(map(len, promotions.values()))} collaboration items")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(f"Usage: {sys.argv[0]} DATA.xlsx TRANSLATIONS.xlsx")
    build(Workbook(sys.argv[1]), Workbook(sys.argv[2]))
