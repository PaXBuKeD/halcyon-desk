// แหล่งข้อมูลกฎ ให้ตรงกับ js/config.js ของ Character Builder
export const CONFIG = {
  dataBase: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/',
  homebrewBase: 'https://raw.githubusercontent.com/TheGiddyLimit/homebrew/master/',
  homebrewFiles: [
    'collection/D&D Beyond; D&D Beyond Drops.json',
    "collection/Griffin Macaulay; The Griffon's Saddlebag, Book 1 - 2024.json",
    "collection/Ghostfire Gaming; Grim Hollow - Player's Guide - 2024.json",
    'collection/Avantris; Crooked Moon.json',
    'collection/Keith Baker; Exploring Eberron - 2024.json',
    'class/Mage Hand Press; Gunslinger.json',
    "collection/MonkeyDM; Steinhardt's Guide to the Eldritch Hunt Player Pack.json",
    "collection/Mage Hand Press; Valda's Spire of Secrets - Player Pack.json",
    "collection/Mage Hand Press; Valda's Spire of Secrets - Player Pack 2.json",
    'collection/Keith Baker; Frontiers of Eberron Quickstone.json',
    'collection/Kobold Press; Northlands Worldbook.json',
  ],
  // Partner books the campaign uses only a few entries from: load just the listed arrays,
  // so their items, species and spells do not show up in the pickers
  homebrewPartial: [
    { file: 'collection/Hit Point Press; Humblewood Tales.json', keep: ['optionalfeature'] },
    { file: "collection/Loot Tavern; Heliana's Guide To Monster Hunting.json", keep: ['optionalfeature'] },
    // Tal'Dorei Reborn: Subclasses only (C03 opens Juggernaut, Blood Domain, Moon Domain)
    { file: "collection/Darrington Press; Tal'Dorei Campaign Setting Reborn.json", keep: ['subclass', 'subclassFeature'] },
  ],
  classFiles: ['artificer', 'barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue',
    'sorcerer', 'warlock', 'wizard'],
  ignoreSources: ['CrookedMoon14'],
  cacheDays: 7,
};
