// Architecture rules, checked on the source and the game data without a build: `npm run test:arch`.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '../resources/js');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sources = fs.readdirSync(root, {recursive: true})
    .filter(file => /\.(js|vue)$/.test(file) && !/^(lang|games)\//.test(file));

const games = Object.fromEntries(fs.readdirSync(path.join(root, 'games'))
    .map(file => [path.basename(file, '.json'), JSON.parse(read(`games/${file}`))]));

// Keys each standalone game has data for.
const filled = {
    gh: ['scenarios', 'chapters', 'regions', 'achievements', 'quests', 'personalQuests', 'items', 'abilities', 'characters',
        'characterOrder', 'attackModifierDecks', 'classEvents', 'decks', 'prosperity', 'rules', 'enhancements', 'map'],
    gh2: ['scenarios', 'chapters', 'achievements', 'personalQuests', 'items', 'abilities', 'characters', 'characterOrder',
        'events', 'classEvents', 'decks', 'prosperity', 'rules', 'enhancements', 'sections', 'map'],
    fh: ['scenarios', 'chapters', 'overlays', 'buildings', 'achievements', 'quests', 'personalQuests', 'items', 'abilities',
        'characters', 'characterOrder', 'attackModifierDecks', 'townGuard', 'alchemy', 'decks', 'prosperity', 'shop', 'rules',
        'enhancements', 'map'],
    jotl: ['scenarios', 'chapters', 'quests', 'items', 'abilities', 'characters', 'characterOrder', 'attackModifierDecks',
        'decks', 'prosperity', 'shop', 'rules', 'enhancements', 'map'],
    cs: ['scenarios', 'chapters', 'regions', 'achievements', 'personalQuests', 'items', 'abilities', 'characters',
        'characterOrder', 'classEvents', 'decks', 'prosperity', 'rules', 'enhancements', 'map'],
};

// GH, FC, CS and the packs share one achievement list (see GameData).
const ghFamily = [...games.gh.achievements, ...games.cs.achievements];
const achievements = {gh: ghFamily, fc: ghFamily, cs: ghFamily, mp: ghFamily, cq: ghFamily};
const requirementTokens = ['rope', 'boat', 'sled', 'calendar', 'puzzle'];

// The persisted campaign format: `key()` prefixes and stored field names per Storable model.
// A removed or renamed entry loses the data of existing campaigns, locally and on the server.
const storage = {
    Achievement: {keys: ['achievement-'], fields: ['version', 'hash', 'awarded', 'count', 'lost', 'manual_awarded']},
    AchievementGroup: {keys: ['achievementgroup-'], fields: ['achievements']},
    Building: {keys: ['building-'], fields: ['version', 'hash', 'state', 'level']},
    CampaignSheet: {
        keys: ['campaign-'],
        fields: ['version', 'hash', 'calendar', 'checks', 'perks', 'morale', 'resources', 'soldiers', 'inspiration',
            'totalDefense', 'prosperityIndex', 'summerRoad', 'summerOutpost', 'winterRoad', 'winterOutpost', 'boat', 'notes',
            'deckOrder', 'unlocks', 'scenarioLevel', 'eventHistory', 'itemDesigns', 'crossGameItemsEnabled', 'crossGameItems',
            'removedItems', 'recipes', 'characterUnlocks', 'characters', 'archivedCharacters', 'hidePersonalQuests',
            'enhancementsEnabled', 'enhancements'],
    },
    Character: {
        keys: ['character-'],
        fields: ['uuid', 'id', 'version', 'hash', 'name', 'level', 'xp', 'gold', 'retirements', 'items', 'resources', 'notes',
            'checks', 'masteries', 'perks', 'quest', 'abilities', 'abilityPerLevel', 'milestone', 'sortOrder'],
    },
    Overlay: {keys: ['overlay-'], fields: ['version', 'hash', 'name', 'present']},
    Scenario: {
        keys: ['scenario-'],
        fields: ['version', 'hash', 'state', 'choice', 'promptChoice', 'notes', 'treasures', 'random_item_treasure'],
    },
    Sheet: {
        keys: ['sheet', 'sheet-'],
        fields: ['version', 'hash', 'reputation', 'donations', 'prosperityIndex', 'city', 'road', 'rift', 'notes', 'deckOrder',
            'unlocks', 'scenarioLevel', 'eventHistory', 'factionReputation', 'inspiration', 'imbuement', 'edition', 'bothEditions',
            'itemDesigns',
            'crossGameItemsEnabled', 'crossGameItems', 'removedItems', 'xResult', 'characterUnlocks', 'characters',
            'archivedCharacters', 'hidePersonalQuests', 'enhancementsEnabled', 'enhancements', 'classEventsAdded'],
    },
};

test('every game file has the same top-level keys', () => {
    Object.entries(games).forEach(([game, data]) => {
        assert.deepEqual(Object.keys(data), Object.keys(games.gh), `${game} keys`);
    });
});

test('each standalone game has data where it needs it', () => {
    Object.entries(filled).forEach(([game, keys]) => keys.forEach(key => {
        assert.notEqual(Object.keys(games[game][key]).length, 0, `${game} ${key} is empty`);
    }));
});

test('scenario references resolve', () => {
    const broken = [];

    Object.entries(games).forEach(([game, data]) => {
        const ids = data.scenarios.map(scenario => scenario.id);
        const chapters = data.chapters.map(chapter => chapter.id);
        const known = (achievements[game] || data.achievements).map(achievement => achievement.id);
        const isScenario = id => ids.includes(id);
        const isAchievement = id => known.includes(id);
        const check = (scenario, field, values, isValid) => [].concat(values ?? [])
            .filter(value => !isValid(value))
            .forEach(value => broken.push(`${game} ${scenario.id} ${field}: ${value}`));

        assert.equal(new Set(ids).size, ids.length, `${game} has duplicate scenario ids`);

        data.scenarios.forEach(scenario => {
            ['links_to', 'linked_from', 'coupled', 'treasures_from']
                .forEach(field => check(scenario, field, scenario[field], isScenario));
            // Treasure id → the scenarios it reveals.
            check(scenario, 'treasures_to', Object.values(scenario.treasures_to || {}).flat(), isScenario);
            check(scenario, 'chapter_id', scenario.chapter_id, id => chapters.includes(id));
            ['achievements_awarded', 'achievements_lost']
                .forEach(field => check(scenario, field, scenario[field], isAchievement));
            (scenario.required_by || []).forEach(group => ['complete', 'incomplete'].forEach(state => {
                check(scenario, `required_by.${state}`, group[state], value => typeof value === 'number'
                    ? isScenario(value)
                    : isAchievement(value) || requirementTokens.includes(value));
            }));
        });
        (data.buildings || []).forEach(building => building.levels.forEach(level =>
            check({id: `building ${building.id}`}, 'alternate_sticker.linked_from', level.alternate_sticker?.linked_from, isScenario)));
    });

    assert.deepEqual(broken, []);
});

test('every image the game data points to exists', () => {
    const img = path.join(__dirname, '../resources');
    // ponytail: mirrors slugify(), matches it on every current name; import slugify if a new name differs.
    const slug = name => name.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s$*_+~.()'"!:@-]/g, '')
        .trim().replace(/\s+/g, '-').toLowerCase();
    const cardFolders = {R: 'road', C: 'city', Q: 'quest', RIFT: 'rift', SR: 'summerRoad', SO: 'summerOutpost',
        WR: 'winterRoad', WO: 'winterOutpost', B: 'boat'};
    const deckTypes = Object.fromEntries(Object.entries(cardFolders).map(([type, folder]) => [folder, type]));
    // The path logic of models/Card.js
    const cardImages = (card, game) => {
        const [, type, id] = card.match(/^([^-]+)-(.+?)(?:-(\D.*))?$/);
        const folder = `/img/cards/${game === 'fc' ? 'gh' : game}/${cardFolders[type.toUpperCase()]}`;
        if (game === 'gh2' && type === 'Q') return [`${folder}/${id}.jpg`];
        return type === 'Q' ? [`${folder}/${id}.jpg`, `${folder}/back.jpg`] : [`${folder}/${id}-f.jpg`, `${folder}/${id}-b.jpg`];
    };
    // No scans of these yet.
    const knownMissing = [
        ...[59, 60, 63, 64, 65, 66, 67, 68, 69, 82].flatMap(id => cardImages(`R-${id}`, 'gh')),
    ];

    const images = Object.entries(games).flatMap(([file, data]) => [
        ...(data.items || []).flatMap(item => {
            const image = `/img/items/${item.game || file}/${slug(item.name.replaceAll("'", ''))}`;
            return [`${image}.jpg`, ...(item.backDesc ? [`${image}-back.jpg`] : [])];
        }),
        ...Object.values(data.abilities || {}).flatMap(ability => {
            const folder = `/img/abilities/${ability.game}/${ability.character_id}`;
            const code = slug(ability.name.replaceAll("'", '').replaceAll('.', ''));
            return [`${folder}/${code}.jpg`, ...(ability.variations || []).map(variation => `${folder}/${variation}-${code}.jpg`)];
        }),
        ...Object.values(data.characters || {}).flatMap(character => [
            `/img/abilities/${character.game}/${character.id}/back.jpg`,
            // Character.hasMat
            ...(['SA', 'CA', 'AN'].includes(character.id) ? [] : ['front', 'back', 'art']
                .map(side => `/img/character-mats/${character.game}/${character.id}-${side}.jpg`)),
        ]),
        ...(data.scenarios || []).filter(scenario => scenario.coordinates?.x !== undefined).flatMap(scenario =>
            ['', '_c'].map(state => `/img/scenarios/${scenario.game || file}/${scenario.id}${state}.png`)),
        ...(data.scenarios || []).flatMap(scenario => (scenario.cards || []).flatMap(card => cardImages(card, scenario.game || file))),
        ...(data.achievements || []).flatMap(achievement => (achievement.cards || []).flatMap(card => cardImages(card, achievement.game || file))),
        ...(data.personalQuests || []).flatMap(quest => cardImages(`Q-${quest.id}`, quest.game || file)),
        ...Object.entries(data.decks || {}).filter(([folder]) => deckTypes[folder]).flatMap(([folder, deck]) => {
            const ids = [...Array(deck.last).keys()].map(index => index + 1)
                .concat(deck.extra || [], ...Object.values(deck.bonus || {}));
            return ids.flatMap(id => cardImages(`${deckTypes[folder]}-${id}`, file));
        }),
        // Level 0 is unbuilt and has no sticker.
        ...(data.buildings || []).flatMap(building => building.levels.filter(level => level.level > 0).flatMap(level =>
            ['', '-front', '-back', ...(level.alternate_sticker ? ['-alternate'] : [])].map(side => `/img/buildings/${building.game}/${building.id}-level-${level.level}${side}.png`))),
        ...(data.overlays || []).map(overlay => `/img/overlays/${overlay.game || file}/${overlay.id}.png`),
    ]);
    const monsters = Object.values(require('../resources/js/monster-images.json')).flatMap(Object.values)
        .flatMap(image => [image, image.replace('/', '/thumbs/')]).map(image => `/img/monsters/${image}`);

    // The webp component loads the .webp where the browser supports it, the original otherwise.
    const missing = [...new Set([...images, ...monsters])]
        .filter(image => !knownMissing.includes(image))
        .flatMap(image => [image, image.replace(/\.\w+$/, '.webp')])
        .filter(image => !fs.existsSync(img + image));

    assert.deepEqual(missing, [], 'a missing .webp: `cwebp -q 75 <image> -o <image>.webp`');
});

test('the persisted campaign format is unchanged', () => {
    const current = Object.fromEntries(Object.keys(storage).map(model => {
        const source = read(`models/${model}.js`);
        const fields = source.match(/this\.fieldsToStore = \{([\s\S]*?)\n {8}\};/)[1];

        return [model, {
            keys: [...source.match(/\n {4}key\(\) \{[\s\S]*?\n {4}\}/)[0].matchAll(/return '([^']*)'/g)].map(match => match[1]),
            fields: [
                ...[...fields.matchAll(/^ {12}"?(\w+)"?:/gm)].map(match => match[1]),
                ...[...source.matchAll(/this\.fieldsToStore\.(\w+) =/g)].map(match => match[1]),
            ],
        }];
    }));

    assert.deepEqual(current, storage, 'Keep reading the old format (or migrate it), then update `storage` in this test');

    const storable = sources.filter(file => file.startsWith('models/') && read(file).includes('this.fieldsToStore ='));
    assert.deepEqual(storable.map(file => path.basename(file, '.js')).sort(), Object.keys(storage).sort());
});

test('only pages and components import pages and components', () => {
    const offenders = sources
        .filter(file => !/^(components|pages)\//.test(file) && file.includes('/'))
        .filter(file => /(from|import\()\s*['"][^'"]*\/(components|pages)\//.test(read(file)));

    assert.deepEqual(offenders, []);
});

test('components subscribe to the bus with $listen', () => {
    const offenders = sources.filter(file => file.endsWith('.vue') && /\$bus\.\$(on|once|off)\(/.test(read(file)));

    assert.deepEqual(offenders, [], '$listen unsubscribes when the component unmounts');
});

test('every bus event has an emitter and a listener', () => {
    const events = pattern => new Set(sources.flatMap(file => [...read(file).matchAll(pattern)].map(match => match[1])));
    const emitted = events(/bus\.\$emit\(\s*'([^']+)'/gi);
    const listened = events(/(?:bus\.\$on|bus\.\$once|\$listen)\(\s*'([^']+)'/gi);

    assert.deepEqual([...emitted].filter(event => !listened.has(event)), [], 'emitted, never listened to');
    assert.deepEqual([...listened].filter(event => !emitted.has(event)), [], 'listened to, never emitted');
});

test('component file names are unique', () => {
    const names = sources.filter(file => file.startsWith('components/') && file.endsWith('.vue')).map(file => path.basename(file));

    assert.deepEqual(names.filter((name, index) => names.indexOf(name) !== index), [], 'components register globally by file name');
});

test('components and pages use global components without importing them', () => {
    // Picked dynamically with `<component :is>`, so they need the import.
    const allowed = ['components/modals/BuildingModal.vue'];
    const offenders = sources
        .filter(file => /^(components|pages)\//.test(file) && !allowed.includes(file))
        .filter(file => /from\s+['"][^'"]*components\/[^'"]+\.vue['"]/.test(read(file)));

    assert.deepEqual(offenders, []);
});

test('every material icon is in the font subset', () => {
    const fonts = fs.readFileSync(path.join(__dirname, '../resources/sass/_fonts.scss'), 'utf8');
    const subset = fonts.match(/icon_names=([\w,]+)/)[1].split(',');
    const used = new Set(sources.flatMap(file => [...read(file).matchAll(/material-icons[^>]*>\s*(\w+)\s*</g)].map(match => match[1])));

    assert.deepEqual([...used].filter(icon => !subset.includes(icon)), [], 'add it to icon_names in _fonts.scss (see the comment there)');
});

// Topic files are plain object literals; `{locale}.js` spreads general and storyline at the top and nests the rest.
const lang = path.join(root, 'lang');
const messages = locale => Object.fromEntries(fs.readdirSync(path.join(lang, locale))
    .filter(file => file !== `${locale}.js`)
    .map(file => [path.basename(file, '.js'),
        new Function(`return ${fs.readFileSync(path.join(lang, locale, file), 'utf8').replace('export default', '')}`)()]));
const flatten = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) => value && typeof value === 'object'
    ? flatten(value, `${prefix}${key}.`)
    : [[`${prefix}${key}`, value]]);

test('every locale has the keys, tokens and plural forms of English', () => {
    const english = Object.fromEntries(flatten(messages('en')));
    const tokens = text => (String(text).match(/\{\w+\}/g) || []).sort().join();
    const broken = [];

    fs.readdirSync(lang).filter(locale => locale !== 'en').forEach(locale => {
        const translated = Object.fromEntries(flatten(messages(locale)));
        const keys = new Set([...Object.keys(english), ...Object.keys(translated)]);

        keys.forEach(key => {
            if (!(key in english) || !(key in translated)) {
                broken.push(`${locale} ${key}: ${key in english ? 'missing' : 'not in English'}`);
            } else if (tokens(english[key]) !== tokens(translated[key])) {
                broken.push(`${locale} ${key}: tokens differ`);
            } else if (String(english[key]).split('|').length !== String(translated[key]).split('|').length) {
                broken.push(`${locale} ${key}: plural forms differ`);
            }
        });
    });

    assert.deepEqual(broken, []);
});

test('every translation key used in the source exists in English', () => {
    const {general, storyline, ...namespaces} = messages('en');
    const english = {...general, ...storyline, ...namespaces};
    // vue-i18n tries the key as a path first, then as a literal.
    const exists = key => key in english || key.split('.').reduce((value, part) => value?.[part], english) !== undefined;
    const used = new Set(sources.flatMap(file => [...read(file).matchAll(/\$t\(\s*'([^'{]+)'\s*[,)]/g)].map(match => match[1])));

    assert.deepEqual([...used].filter(key => !exists(key)), [], 'add the key to lang/en and, in English, to every other locale');
});

// The scenario modal joins the translated rewards; flat, or one array per conclusion decision.
test('every scenario reward has an English translation of the same shape', () => {
    const scenarios = messages('en').scenarios;
    const shape = rewards => Array.isArray(rewards[0]) ? rewards.length : 'flat';
    const broken = Object.values(games).flatMap(data => data.scenarios)
        .filter(scenario => scenario.rewards?.length)
        .filter(scenario => {
            const translated = scenarios[`${scenario.game}-${scenario.id}`]?.rewards;
            return !Array.isArray(translated) || JSON.stringify(shape(translated)) !== JSON.stringify(shape(scenario.rewards));
        })
        .map(scenario => `${scenario.game}-${scenario.id}`);

    assert.deepEqual(broken, [], 'add the rewards to lang/en/scenarios.js, or remove them from the game JSON');
});

// ItemTextParser only unlocks an item written as “Name” (Item N); a bare number after the name unlocks nothing.
test('every item reward names its item in the format the parser reads', () => {
    const broken = Object.values(games).flatMap(data => data.scenarios)
        .filter(scenario => /[”»」] \d{2,3}\b/.test(JSON.stringify(scenario.rewards || [])))
        .map(scenario => `${scenario.game}-${scenario.id}`);

    assert.deepEqual(broken, [], 'write the item as “Name” (Item N)');
});

// Looting a treasure unlocks the items its text names in the current locale, so every locale names the same items as English.
// Mirrors ItemTextParser; ids longer than an item id are prose the pattern happens to match ("page 25 of the main book").
test('every treasure names the same items in every locale', () => {
    const pattern = /[“„«「][^“”»」()（）]+[”“»」][^“”„«»「」()（）]*[(（][\p{L}\p{M}]+ (?:[a-z]+-)?[\w ]+[)）]/gu;
    const items = text => (String(text ?? '').match(pattern) || [])
        .map(item => item.match(/[(（][\p{L}\p{M}]+ ((?:[a-z]+-)?[\w ]+)[)）]$/u)[1])
        .filter(id => id.length <= 8)
        .map(id => isNaN(id) ? id : String(parseInt(id)))
        .sort().join(',');
    const english = messages('en').treasures;
    const broken = fs.readdirSync(lang).filter(locale => locale !== 'en').flatMap(locale => {
        const treasures = messages(locale).treasures;
        return Object.keys(english)
            .filter(key => items(english[key].name) !== items(treasures[key]?.name))
            .map(key => `${locale} ${key}: ${items(treasures[key]?.name) || '-'} instead of ${items(english[key].name) || '-'}`);
    });

    assert.deepEqual(broken, [], 'write the item as “Name” (Item N) in every locale, or in none');
});
