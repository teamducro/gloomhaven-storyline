// Architecture rules, checked on the source and the game data without a build (the template rules need node_modules): `npm run test:arch`.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {parse, babelParse} = require('vue/compiler-sfc');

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
            'removedItems', 'ignoreItemStock', 'recipes', 'characterUnlocks', 'characters', 'archivedCharacters', 'hidePersonalQuests',
            'enhancementsEnabled', 'enhancements'],
    },
    Character: {
        keys: ['character-'],
        fields: ['uuid', 'id', 'version', 'hash', 'name', 'level', 'xp', 'gold', 'retirements', 'items', 'resources', 'notes',
            'checks', 'masteries', 'perks', 'quest', 'abilities', 'abilityPerLevel', 'milestone', 'sortOrder'],
    },
    DiaryEntry: {keys: ['diary-'], fields: ['version', 'hash', 'game', 'date', 'created', 'updated', 'changes', 'text', 'note', 'baseline', 'split']},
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
            'crossGameItemsEnabled', 'crossGameItems', 'removedItems', 'ignoreItemStock', 'xResult', 'characterUnlocks', 'characters',
            'archivedCharacters', 'hidePersonalQuests', 'enhancementsEnabled', 'enhancements', 'classEventsAdded'],
    },
};

// The imports that are part of a cycle today, importer → imported. The list may only shrink.
const cycles = {
    'models/Building': ['repositories/ScenarioRepository'],
    'models/CampaignSheet': ['models/Character', 'repositories/BuildingRepository', 'repositories/CharacterRepository'],
    'models/Character': ['repositories/PersonalQuestRepository'],
    'models/Scenario': ['repositories/ScenarioRepository'],
    'models/Sheet': ['models/Character', 'repositories/AchievementRepository', 'repositories/CharacterRepository'],
    'repositories/AchievementRepository': ['repositories/ScenarioRepository', 'repositories/SheetRepository'],
    'repositories/BuildingRepository': ['models/Building'],
    'repositories/CharacterRepository': ['models/Character', 'repositories/SheetRepository', 'validators/PersonalQuestValidator'],
    'repositories/OverlayRepository': ['validators/ScenarioValidator'],
    'repositories/PersonalQuestRepository': ['repositories/BuildingRepository'],
    'repositories/ScenarioRepository': ['models/Scenario', 'repositories/AchievementRepository', 'repositories/OverlayRepository',
        'repositories/SheetRepository', 'services/ScenarioCompletedService', 'validators/ScenarioValidator'],
    'repositories/SheetRepository': ['models/CampaignSheet', 'models/Sheet'],
    'services/ChoiceService': ['repositories/AchievementRepository', 'repositories/ScenarioRepository'],
    'services/QuestValidator': ['repositories/ScenarioRepository'],
    'services/ScenarioCompletedService': ['repositories/AchievementRepository', 'repositories/ScenarioRepository'],
    'services/StorySyncer': ['models/Building', 'models/CampaignSheet', 'models/Character', 'models/Scenario', 'models/Sheet'],
    'validators/AchievementValidator': ['repositories/AchievementRepository'],
    'validators/PersonalQuestValidator': ['repositories/BuildingRepository', 'repositories/CharacterRepository',
        'repositories/ScenarioRepository', 'validators/ScenarioValidator'],
    'validators/ScenarioValidator': ['repositories/AchievementRepository', 'repositories/OverlayRepository',
        'repositories/ScenarioRepository', 'repositories/SheetRepository', 'services/ChoiceService',
        'services/QuestValidator', 'services/StorySyncer', 'validators/AchievementValidator'],
};

test('every game file has the same top-level keys', () => {
    Object.entries(games).forEach(([game, data]) => {
        assert.deepEqual(Object.keys(data), Object.keys(games.gh),
            `games/${game}.json: its keys must be those of gh.json, in that order. Add a new key to every game file, empty ([] or {}) where the game has no data`);
    });
});

test('each standalone game has data where it needs it', () => {
    Object.entries(filled).forEach(([game, keys]) => keys.forEach(key => {
        assert.notEqual(Object.keys(games[game][key]).length, 0, `games/${game}.json: ${key} is empty; restore its data, or remove the key from \`filled\` in this test when the game no longer has any`);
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
            // Both directions of a link: links_to shows the next scenarios, linked_from unlocks them.
            const find = id => data.scenarios.find(other => other.id === id);
            check(scenario, 'links_to without its linked_from', scenario.links_to,
                id => find(id)?.linked_from?.includes(scenario.id));
            check(scenario, 'linked_from without its links_to', scenario.linked_from,
                id => [find(id)?.links_to, find(id)?.treasures_to].flatMap(to => Object.values(to || {})).flat().includes(scenario.id));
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

    assert.deepEqual(broken, [], 'an id that does not exist: correct it. A link without its other side: look up in the scenario book which side is right, '
        + 'then add the missing side (a links_to also needs its edge in resources/svg/storylines/{game}.svg) or remove the wrong one. '
        + 'Removing a linked_from can hide the scenario in existing campaigns, so ask the user first');
});

test('ability names are unique per class', () => {
    // A character's cards and enhancements are stored by the code of the name; the id is not read. Mirrors Ability.code.
    const names = Object.values(games).flatMap(data => Object.values(data.abilities || {})
        .map(ability => `${ability.game} ${ability.character_id}: ${ability.name.replace(/['.]/g, '').toLowerCase()}`));

    assert.deepEqual(names.filter((name, index) => names.indexOf(name) !== index), [],
        'two cards of one class with the same name share their selection, enhancements and image: rename one in the game JSON');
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
        .flatMap(image => [image, image.replace(/\.\w+$/, '.webp')])
        .filter(image => !fs.existsSync(img + image));

    assert.deepEqual(missing, [], 'the original is missing: the name in the game data must match the file in resources/img, or add the image. '
        + 'Only the .webp is missing: `cwebp -q 75 <image> -o <image>.webp`');
});

test('the logos, manifests and html point to images that exist', () => {
    const resources = path.join(__dirname, '../resources');
    const missing = file => !fs.existsSync(path.join(resources, file));
    const pages = ['gh', 'fh'].flatMap(site => ['index.html', 'tracker/index.html', 'manifest.json']
        .map(file => [`public-${site}/${file}`, fs.readFileSync(path.join(resources, `public-${site}`, file), 'utf8')]));

    const broken = pages.flatMap(([file, source]) => [...source.matchAll(/"(\/img\/[^"]+)"/g)]
        .filter(match => missing(match[1])).map(match => `${file}: ${match[1]}`));
    // The webp component asks for the .webp first
    const logos = fs.readdirSync(path.join(resources, 'img/logos')).map(file => `img/logos/${path.parse(file).name}.webp`).filter(missing);

    assert.deepEqual([...broken, ...new Set(logos)], [], 'fix the path, or add the .webp with cwebp');
});

test('every personal quest has the images of its card', () => {
    const cards = Object.entries(games).flatMap(([game, data]) => (data.personalQuests || []).map(({id}) => `${game}/quest/${id}`));
    const missing = cards.flatMap(card => [`${card}.webp`, `${card}.jpg`])
        .filter(file => !fs.existsSync(path.join(__dirname, '../resources/img/cards', file)));

    assert.ok(cards.length > 100);
    assert.deepEqual(missing, [], 'add the front of the card');
});

test('every class has a colour and its colour utilities', () => {
    const sass = file => fs.readFileSync(path.join(__dirname, '../resources/sass', file), 'utf8');
    const themed = [...sass('tailwind.css').matchAll(/--color-character-(\w+):/g)].map(match => match[1]);
    const utilities = [...sass('_constants.scss').match(/\$characters: \(([\s\S]*?)\);/)[1].matchAll(/"(\w+)"/g)].map(match => match[1]);

    assert.deepEqual(utilities, themed, '$characters in _constants.scss must list the same classes, in the same order, as --color-character-* in tailwind.css, so border-character-* and the like exist');
    const classes = Object.values(games).flatMap(data => Object.keys(data.characters || {})).map(id => id.toLowerCase());
    assert.deepEqual(classes.filter(id => !themed.includes(id)), [], 'give the class a --color-character-* in tailwind.css');
});

test('the persisted campaign format is unchanged', () => {
    const gone = Object.keys(storage).filter(model => !sources.includes(`models/${model}.js`) || !read(`models/${model}.js`).includes('this.fieldsToStore ='));
    assert.deepEqual(gone, [], 'a removed Storable model loses the data of existing campaigns: restore it, or first migrate its keys (see services/app/migrate*.js)');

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

    Object.keys(storage).forEach(model => assert.deepEqual(current[model], storage[model], `models/${model}.js: a new field: add it to \`storage\` in this test. `
        + 'A removed or renamed field or key(): existing campaigns still hold the old one, so keep reading it (see services/app/migrate*.js), then update `storage`'));

    const storable = sources.filter(file => file.startsWith('models/') && read(file).includes('this.fieldsToStore ='));
    assert.deepEqual(storable.map(file => path.basename(file, '.js')).sort(), Object.keys(storage).sort(),
        'a new Storable model: add its keys and fields to `storage` in this test');
});

test('only pages and components import pages and components', () => {
    const offenders = sources
        .filter(file => !/^(components|pages)\//.test(file) && file.includes('/'))
        .filter(file => /(from|import\()\s*['"][^'"]*\/(components|pages)\//.test(read(file)));

    assert.deepEqual(offenders, [], 'move the logic both need to services/ and import it from there in the component too');
});

test('components subscribe to the bus with $listen', () => {
    const offenders = sources.filter(file => file.endsWith('.vue') && /\$bus\.\$(on|once|off)\(/.test(read(file)));

    assert.deepEqual(offenders, [], '$listen unsubscribes when the component unmounts');
});

test('components create tooltips with $tippy', () => {
    const offenders = sources.filter(file => file !== 'services/app/registerGlobals.js' && /['"]tippy\.js['"]/.test(read(file)));

    assert.deepEqual(offenders, [], 'this.$tippy(targets, props) destroys the tooltip when the component unmounts; one that is showing would stay on screen');
});

test('every bus event has an emitter and a listener', () => {
    const events = pattern => new Set(sources.flatMap(file => [...read(file).matchAll(pattern)].map(match => match[1])));
    const emitted = events(/bus\.\$emit\(\s*'([^']+)'/gi);
    const listened = events(/(?:bus\.\$on|bus\.\$once|\$listen)\(\s*'([^']+)'/gi);

    assert.deepEqual([...emitted].filter(event => !listened.has(event)), [], 'emitted, never listened to: correct the event name, or remove the $emit');
    assert.deepEqual([...listened].filter(event => !emitted.has(event)), [], 'listened to, never emitted: correct the event name, or remove the listener');
});

test('component file names are unique', () => {
    const names = sources.filter(file => file.startsWith('components/') && file.endsWith('.vue')).map(file => path.basename(file));

    assert.deepEqual(names.filter((name, index) => names.indexOf(name) !== index), [], 'components register globally by file name, so one replaces the other: rename the newest and its tags');
});

test('components and pages use global components without importing them', () => {
    // Picked dynamically with `<component :is>`, so they need the import.
    const allowed = ['components/modals/BuildingModal.vue'];
    const offenders = sources
        .filter(file => /^(components|pages)\//.test(file) && !allowed.includes(file))
        .filter(file => /from\s+['"][^'"]*components\/[^'"]+\.vue['"]/.test(read(file)));

    assert.deepEqual(offenders, [], 'remove the import and its `components` entry: CheckboxWithLabel.vue is <checkbox-with-label> everywhere, '
        + 'and <component :is> takes that name as a string');
});

// UI consistency: the elements are the building blocks, everything else composes them.
const composing = sources.filter(file => /^(components|pages)\/.*\.vue$/.test(file) && !file.startsWith('components/elements/'));
const offenders = count => composing.filter(file => count(read(file)));

test('form fields use the element components', () => {
    const fields = offenders(source => /<(input|select|textarea)(?=[\s>/])|\bmdc-select(?=[\s"])/.test(source));

    assert.deepEqual(fields, [], 'use <text-field>, <number-field>, <select-field>, <material-select>, <checkbox>, <radio>, '
        + '<autocomplete> or <notes>, or add the missing one to components/elements');
});

test('buttons are material buttons', () => {
    // The opening tag, also when an attribute holds a `>` (arrow functions).
    const buttons = offenders(source => (source.match(/<button\b(?:"[^"]*"|'[^']*'|[^'">])*>/g) || [])
        .some(tag => !/\bmdc-(icon-)?button\b/.test(tag)));

    assert.deepEqual(buttons, [], 'give the <button> the mdc-button class (mdc-button--raised for a primary action) or mdc-icon-button');
});

// Comments blanked, so a rule only sees code and line numbers stay right. A `/*` after a path character is a glob, not a comment.
const code = file => read(file).replace(/(?<![\w*.\/])\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<![:'"`\\])\/\/.*/g,
    comment => comment.replace(/[^\n]/g, ''));
const inLayer = (...layers) => file => layers.includes(file.split('/')[0]);
const vue = sources.filter(file => file.endsWith('.vue'));

// name → [which files, what must not appear in them, how to fix it].
const banned = {
    'game data is read through GameData': [file => file !== 'services/GameData.js', /games\/\w+\.json/,
        'add a method to services/GameData.js'],
    'only services use axios': [file => !file.startsWith('services/'), /\baxios\b/, 'go through services/ApiClient.js'],
    'storage goes through store': [() => true, /\blocalStorage\./, 'use `store` (store/dist/store.modern), as models/Storable.js does; in a component or page go through services/DeviceSettings.js'],
    'components and pages leave storage to the services': [inLayer('components', 'pages'), /store\/dist\/store/,
        'read and write it through services/DeviceSettings.js, which names the storage key'],
    'the local and the api layers stay apart': [inLayer('models', 'repositories', 'validators'),
        /['"][^'"]*\/api(Models|Repositories)\//, 'let a service or the component bring the two together'],
    'the api layers do not import the local layers': [inLayer('apiModels', 'apiRepositories'),
        /['"][^'"]*\/(models|repositories|validators)\//, 'let a service or the component bring the two together'],
    'the local and the api layers stay out of the DOM': [inLayer('models', 'repositories', 'validators', 'apiModels', 'apiRepositories'),
        /\bdocument\.|\bwindow\.(?!app\b)/, 'DOM work belongs in a component or a service'],
    // Snapshot: the cloud sync and the achievement reminder still do; nothing else may start.
    'the local and the api layers leave toasts and translating to their caller': [
        file => inLayer('models', 'repositories', 'validators', 'apiModels', 'apiRepositories')(file)
            && !['apiRepositories/StoryRepository.js', 'repositories/AchievementRepository.js'].includes(file),
        /\$bus\b|\$tc?\(/, 'return the result or the translation key (`$tPrefix`) and let the component or service toast and translate'],
    'components use the Options API': [file => file.endsWith('.vue'), /<script setup|\bsetup\s*\(|\bprops:\s*\[/,
        'Options API, with props declared as an object'],
    'no debugging leftovers': [() => true, /\bdebugger\b|console\.(log|debug|info)\(/, 'remove it (console.error is fine)'],
    'a failed request may have no response': [() => true, /\.response\.\w+/,
        'offline there is no response: read `e.response?.data`, and show a message of your own when it is empty'],
    'splice says how many to remove': [() => true, /\.splice\((?:[^(),]|\([^()]*\))*\)/,
        'splice(index) removes everything after the index too: use splice(index, 1), or `length = index` to cut the rest off'],
    'tooltips are created on elements, not on a selector': [() => true, /(\$tippy|copyTooltip)\(\s*['"`]/,
        'a selector also matches the elements of other components: put a `ref` on the element and pass this.$refs'],
    'no Object.hasOwn': [() => true, /\bObject\.hasOwn\(/,
        'browsers from before 2021-09 lack it and the build adds no polyfill: use Object.prototype.hasOwnProperty.call(object, key)'],
    'components do not reach into their parent': [() => true, /\$parent\b|\$forceUpdate\b/, 'use props, emits or the bus'],
};

Object.entries(banned).forEach(([name, [applies, pattern, fix]]) => test(name, () => {
    const found = sources.filter(applies).flatMap(file => {
        const source = code(file);

        return [...source.matchAll(new RegExp(pattern, 'g'))]
            .map(match => `${file}:${source.slice(0, match.index).split('\n').length}: ${match[0]}`);
    });

    assert.deepEqual(found, [], fix);
}));

test('every component event is declared in emits', () => {
    const undeclared = vue.flatMap(file => {
        const source = read(file);
        const declared = source.match(/emits:\s*\[([^\]]*)\]/)?.[1] || '';

        return [...source.matchAll(/(?<!bus\.)\$emit\(\s*['"]([^'"]+)/g)]
            .filter(match => !declared.includes(`'${match[1]}'`))
            .map(match => `${file}: ${match[1]}`);
    });

    assert.deepEqual(undeclared, [], 'add the event to the `emits: [...]` of the component; undeclared, it also lands on the root element as a native listener');
});

test('every component is used', () => {
    // The root templates live in the index.html of each site.
    const html = ['gh', 'fh'].flatMap(game => fs.globSync(path.join(root, `../public-${game}/**/*.html`)))
        .map(file => fs.readFileSync(file, 'utf8'));
    const contents = Object.fromEntries(sources.map(file => [file, read(file)]));
    const kebab = name => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    const others = file => sources.filter(other => other !== file).map(other => contents[other]).concat(html);
    const unused = vue.filter(file => file.startsWith('components/')).filter(file => {
        const name = path.basename(file, '.vue');
        // A tag or an import.
        const used = new RegExp(`<${kebab(name)}[\\s>/]|/${name}\\.vue['"]`);

        return !others(file).some(source => used.test(source));
    });

    // Registered by the glob in services/app/components.js, so they have no import.
    assert.deepEqual(unused, [], 'remove it, or use it');
});

test('comparisons are strict', () => {
    // A comparison with null also matches undefined, the one loose comparison worth keeping. `!=]` is a regex class.
    const loose = /[^=!<>]==(?!=|\s*null\b)|!=(?!=|\]|\s*null\b)/;
    const withoutStrings = file => code(file).replace(/'(?:\\.|[^'\\\n])*'/g, "''");
    const found = sources.flatMap(file => withoutStrings(file).split('\n')
        .flatMap((line, index) => loose.test(line) ? [`${file}:${index + 1}`] : []));

    assert.deepEqual(found, [], 'use === or !== on that line; check the types first, a strict comparison of \'0\' with 0 is false');
});

test('every module is imported', () => {
    const imported = new Set(sources.flatMap(file => [...read(file).matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)]
        .map(match => path.join(path.dirname(file), match[1]).replace(/(\.\w+)?$/, extension => extension || '.js'))));
    const modules = sources.filter(file => file.endsWith('.js') && file.includes('/') && !/^(pages|components)\//.test(file));

    assert.deepEqual(modules.filter(file => !imported.has(file)), [], 'no file imports it by a relative path: delete it, or import it where it is needed');
});

test('no new import cycles', () => {
    const imports = file => [...read(file).matchAll(/(?:from|^\s*import)\s+['"](\.[^'"]+)['"]/gm)]
        .map(match => path.join(path.dirname(file), match[1]))
        .map(target => ['', '.js', '.vue'].map(extension => target + extension).find(candidate => sources.includes(candidate)))
        .filter(Boolean);
    const graph = Object.fromEntries(sources.map(file => [file, imports(file)]));
    const reaches = (from, to, seen = new Set()) => from === to
        || (!seen.has(from) && !!seen.add(from) && graph[from].some(next => reaches(next, to, seen)));
    const name = file => file.replace(/\.js$/, '');
    const current = {};
    sources.forEach(file => graph[file].filter(target => reaches(target, file))
        .forEach(target => (current[name(file)] ??= []).push(name(target))));
    Object.values(current).forEach(targets => targets.sort());

    assert.deepEqual(current, cycles, 'a new import closes a cycle: move the shared logic to the lower layer, or pass the dependency in. '
        + 'An import that left the cycle: remove it from `cycles` in this test');
});

const {default: sentryHooks} = require('../resources/js/services/app/sentryHooks.js');

test('Sentry gets no login or join token', () => {
    assert.match(code('app.js'), /Sentry\.init\(\{[^}]*\.\.\.sentryHooks,\s*\}\)/, 'pass sentryHooks to Sentry.init, last');

    const crumb = {
        message: 'from /tracker/?join=s3cret#/a to /tracker/?join=s3cret#/b',
        data: {from: '/tracker/#/login/12/s3cret', to: '/tracker/#/LOGIN/12/s3cret', url: 'https://api.example.com/login/12/s3cret?a=b', arguments: ['/login/12/s3cret']},
    };
    assert.deepEqual(sentryHooks.beforeBreadcrumb(crumb), {
        message: 'from /tracker/#/a to /tracker/#/b',
        data: {from: '/tracker/#/login/12/[token]', to: '/tracker/#/LOGIN/12/[token]', url: 'https://api.example.com/login/12/[token]'},
    });
    assert.deepEqual(sentryHooks.beforeBreadcrumb({data: {url: 'https://api.example.com/login/story-link'}}), {data: {url: 'https://api.example.com/login/story-link'}});

    const event = (page, referrer) => ({
        request: {url: page, headers: {Referer: referrer}},
        exception: {values: [{value: 'Oops', stacktrace: {frames: [{filename: page}]}}]},
    });
    assert.deepEqual(sentryHooks.beforeSend(event('/tracker/#/login/12/s3cret', '/?join=s3cret'), {}), event('/tracker/#/login/12/[token]', '/'));
    assert.equal(sentryHooks.attachProps, false);
});

test('Sentry gets every error of our own', t => {
    const isSent = message => sentryHooks.beforeSend({exception: {values: [{value: message}]}}, {originalException: new Error(message)}) !== null;
    const online = value => Object.defineProperty(navigator, 'onLine', {value, configurable: true});
    t.after(() => delete navigator.onLine);

    online(true);
    assert.deepEqual(['Network Error', "Couldn't resolve component"].map(isSent), [true, true]);
    online(false);
    assert.deepEqual(['Network Error', "Couldn't resolve component"].map(isSent), [false, true], 'only failed requests while offline are dropped');

    const fix = 'fix the cause instead of ignoring the error; archive an error from outside our code in Sentry';
    assert.deepEqual(sentryHooks.denyUrls.map(String), ['/^iabjs:\\/\\//', '/^(chrome|moz|safari|safari-web)-extension:\\/\\//'], fix);
    const filters = /\b(ignoreErrors|ignoreTransactions|inboundFilters\w*|allowUrls|sampleRate|add(Global)?EventProcessor)\b/i;
    assert.deepEqual(sources.filter(file => filters.test(code(file))), [], fix);
    const hooks = /\b(beforeSend|beforeBreadcrumb|denyUrls)\b/;
    assert.deepEqual(sources.filter(file => hooks.test(code(file))), ['services/app/sentryHooks.js'], 'keep these in sentryHooks.js, where this test checks them');
});

test('no empty catch', () => {
    // Only the try/catch block: a promise's `.catch(() => {})` has no body to explain itself in.
    const empty = sources.filter(file => /catch\s*(\([^)]*\))?\s*\{\s*\}/.test(read(file)));

    assert.deepEqual(empty, [], 'handle the error, or put a comment inside the catch saying why it is safe to ignore');
});

test('components clean up their timers and listeners', () => {
    const leaks = vue.flatMap(file => {
        const count = pattern => (code(file).match(pattern) || []).length;

        return [
            count(/setInterval\(/g) > count(/clearInterval\(/g) && `${file}: a setInterval without clearInterval`,
            count(/\b(document|window)\.addEventListener\(/g) > count(/\b(document|window)\.removeEventListener\(/g)
                && `${file}: a document/window addEventListener without removeEventListener`,
        ].filter(Boolean);
    });

    assert.deepEqual(leaks, [], 'keep the timer id or the handler on `this` and clear or remove it in unmounted()');
});

// `this.<something>` in a component that runs after an await or in a promise or timer callback, when it may have unmounted.
const usedOnceAwaited = isUse => {
    const isFunction = node => /Function|Method/.test(node.type);
    const isDeferred = node => node.type === 'CallExpression' && (
        ['then', 'catch', 'finally', '$nextTick', 'setTimeout', 'requestAnimationFrame'].includes(node.callee.property?.name)
        || ['setTimeout', 'requestAnimationFrame'].includes(node.callee.name));

    return vue.flatMap(file => {
        const script = parse(read(file)).descriptor.script;
        if (!script) {
            return [];
        }
        const found = [];
        // `deferred`: inside a promise or timer callback; `fn.awaited`: after an await in the same function.
        const walk = (node, deferred, fn) => {
            if (isUse(node) && (deferred || fn.awaited)) {
                found.push(`${file}:${script.loc.start.line + node.loc.start.line - 1}`);
            }
            if (isFunction(node)) {
                const own = {awaited: false};
                [...node.params, node.body].forEach(child => walk(child, deferred, own));
                return;
            }
            if (isDeferred(node)) {
                walk(node.callee, deferred, fn);
                node.arguments.forEach(arg => walk(arg, deferred || isFunction(arg), fn));
                return;
            }
            Object.entries(node).filter(([key]) => key !== 'loc')
                .flatMap(([, value]) => Array.isArray(value) ? value : [value])
                .filter(child => typeof child?.type === 'string')
                .forEach(child => walk(child, deferred, fn));
            if (node.type === 'AwaitExpression') {
                fn.awaited = true;
            }
        };
        walk(babelParse(script.content, {sourceType: 'module'}).program, false, {awaited: false});

        return found;
    });
};
const isOwn = (node, name) => node.type === 'MemberExpression' && node.object.type === 'ThisExpression' && name.test(node.property.name);

test('components translate with window.app.$t once they await', () => {
    // vue-i18n deletes these from a component when it unmounts, which can happen while a request is pending.
    assert.deepEqual(usedOnceAwaited(node => isOwn(node, /^\$(t|tc|te|tm|rt|d|n)$/)), [], 'vue-i18n removes this.$t (and $tc, $te, $d, …) when the component unmounts, which can happen while it awaits: '
        + 'after an await or in a then/catch/finally/timer callback call window.app.$t (window.app.$tc, …) instead; keep this.$t in sync code');
});

test('components read a ref with ?. once they await', () => {
    // `this.$refs[x].y`; with `?.` it is an OptionalMemberExpression.
    const offenders = usedOnceAwaited(node => node.type === 'MemberExpression' && node.object.type === 'MemberExpression'
        && isOwn(node.object.object, /^\$refs$/));

    assert.deepEqual(offenders, [], 'the element can be gone after an await or in a then/catch/finally/timer callback (page left, v-if turned false): '
        + 'use this.$refs[x]?.y. When it should be there, first make the condition around the call match the v-if in the template');
});

test('v-html stays where its content is trusted', () => {
    // Toast: callers escape the names and server messages they pass. FAQ: our own translations.
    const allowed = ['components/elements/Toast.vue', 'pages/sections/FAQ.vue'];

    assert.deepEqual(vue.filter(file => !allowed.includes(file) && /\bv-html\b/.test(read(file))), [],
        'render it with {{ }} or a component such as <add-links-and-icons>; if it must be HTML, '
        + 'escape everything interpolated into it and add the file to `allowed` in this test with the reason');
});

// Every node of a template with its parent, through Vue's own parser: tags span lines and attributes hold a `>`.
const TEXT = 2, ATTRIBUTE = 6, DIRECTIVE = 7;
const templateNodes = file => {
    const nodes = [];
    const walk = (node, parent) => {
        nodes.push([node, parent]);
        (node.children || []).forEach(child => walk(child, node));
    };
    const template = parse(read(file)).descriptor.template;
    if (template) walk(template.ast);

    return nodes;
};

test('every v-for has a key', () => {
    const directive = (node, name) => (node.props || []).find(prop => prop.type === DIRECTIVE && prop.name === name);
    const hasKey = node => node.props.some(prop => prop.name === 'key' || (prop.name === 'bind' && prop.arg?.content === 'key'));
    // A `<template v-for v-slot>` builds slots, not elements: nothing to key.
    const found = vue.flatMap(file => templateNodes(file)
        .filter(([node]) => directive(node, 'for') && !directive(node, 'slot') && !hasKey(node))
        .map(([node]) => `${file}:${node.loc.start.line}: <${node.tag} ${directive(node, 'for').loc.source}>`));

    assert.deepEqual(found, [], 'add :key with what identifies the item (an id, the key of the object); the index only when '
        + 'the list never reorders or the items can repeat. On a <template v-for> the key goes on the template');
});

test('a ref is used once per template', () => {
    // Only add a ref here when its elements have v-if conditions that exclude each other, so at most one is rendered at a time.
    const allowed = [
        'pages/PartyFh.vue: boat-events', // In the row of the current season: `isSummer` and `!isSummer`
    ];
    const found = vue.flatMap(file => {
        const refs = templateNodes(file).flatMap(([node]) => (node.props || [])
            .filter(prop => prop.type === ATTRIBUTE && prop.name === 'ref').map(prop => prop.value?.content));

        return refs.filter((ref, index) => refs.indexOf(ref) !== index).map(ref => `${file}: ${ref}`);
    }).filter(ref => !allowed.includes(ref));

    assert.deepEqual(found, [], 'when both are on the page, $refs only holds the last one: give each its own ref, or remove it when nothing reads it. '
        + 'Only when their v-if conditions exclude each other, so at most one is rendered at a time, add it to `allowed` in this test with the reason');
});

test('template text goes through $t', () => {
    // Snapshot: the marketing site and the pages around the purchase are English only.
    const english = /^pages\/(sections\/|(Home|Campaigns|Info)\.vue$)/;
    const isText = text => /[A-Za-z]{2}/.test(text || '');
    const isIcon = element => (element.props || [])
        .some(prop => prop.type === ATTRIBUTE && prop.name === 'class' && /\bmaterial-icons\b/.test(prop.value?.content));
    const at = (file, node) => `${file}:${node.loc.start.line}: ${node.loc.source.trim().replace(/\s+/g, ' ').slice(0, 60)}`;
    const found = vue.filter(file => !english.test(file)).flatMap(file => templateNodes(file).flatMap(([node, parent]) => [
        ...(node.type === TEXT && isText(node.content) && !isIcon(parent) ? [at(file, node)] : []),
        ...(node.props || [])
            .filter(prop => prop.type === ATTRIBUTE && ['label', 'placeholder', 'title', 'aria-label'].includes(prop.name)
                && isText(prop.value?.content))
            .map(prop => at(file, prop)),
    ]));

    assert.deepEqual(found, [], 'use {{ $t(\'key\') }} or :label="$t(\'key\')", with the key in lang/en and every other locale');
});

test('links that open a new tab have a rel', () => {
    const tags = file => code(file).match(/<a\b(?:"[^"]*"|'[^']*'|[^'">])*>/g) || [];
    const found = vue.flatMap(file => tags(file)
        .filter(tag => /target="_blank"/.test(tag) && !/\brel="[^"]*no(opener|referrer)/.test(tag))
        .map(tag => `${file}: ${tag.replace(/\s+/g, ' ')}`));

    assert.deepEqual(found, [], 'add rel="noopener" (or "noreferrer"), so the opened page gets no handle on this one');
});

test('every material icon is in the font subset', () => {
    const fonts = fs.readFileSync(path.join(__dirname, '../resources/sass/_fonts.scss'), 'utf8');
    const subset = fonts.match(/icon_names=([\w,]+)/)[1].split(',');
    const used = new Set(sources.flatMap(file => [...read(file).matchAll(/material-icons[^>]*>\s*(\w+)\s*</g)].map(match => match[1])));

    assert.deepEqual([...used].filter(icon => !subset.includes(icon)), [], 'reuse an icon from icon_names in resources/sass/_fonts.scss, or add it there and download the new font file as the comment there says');
});

// Topic files are plain object literals; `{locale}.js` spreads general and storyline at the top and nests the rest.
const lang = path.join(root, 'lang');
// Directories only: macOS leaves a .DS_Store
const locales = fs.readdirSync(lang, {withFileTypes: true}).filter(entry => entry.isDirectory()).map(entry => entry.name);
const messages = locale => Object.fromEntries(fs.readdirSync(path.join(lang, locale))
    .filter(file => file.endsWith('.js') && file !== `${locale}.js`)
    .map(file => [path.basename(file, '.js'),
        new Function(`return ${fs.readFileSync(path.join(lang, locale, file), 'utf8').replace('export default', '')}`)()]));
const flatten = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) => value && typeof value === 'object'
    ? flatten(value, `${prefix}${key}.`)
    : [[`${prefix}${key}`, value]]);

test('every locale has the keys, tokens and plural forms of English', () => {
    const english = Object.fromEntries(flatten(messages('en')));
    const tokens = text => (String(text).match(/\{\w+\}/g) || []).sort().join();
    const broken = [];

    locales.filter(locale => locale !== 'en').forEach(locale => {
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

    assert.deepEqual(broken, [], 'missing: add the key at the same place with the English text, and ask the user before translating it. '
        + 'not in English: a key renamed in lang/en gets the same rename here, keeping its translation; otherwise add it to lang/en, or remove it when nothing uses it. '
        + 'tokens or plural forms differ: keep every {token} and | of the English text');
});

test('every ability has a name', () => {
    // Mirrors Ability.code for the names in use; import slugify if a new name differs.
    const code = name => name.replace(/['.]/g, '').trim().replace(/\s+/g, '-').toLowerCase();
    const names = messages('en').abilities;
    const missing = Object.values(games).flatMap(data => data.abilities)
        .map(ability => [ability.game, code(ability.name)])
        .filter(([game, key]) => !names[game]?.[key])
        .map(([game, key]) => `${game}.${key}`);

    assert.deepEqual([...new Set(missing)], [], 'add the name to lang/en/abilities.js and every other locale, without apostrophes in the key');
});

test('every building that has a wrecked effect has it at every built level', () => {
    const missing = locales.flatMap(locale => Object.entries(messages(locale).buildings)
        .filter(([, {levels}]) => levels?.some(level => level.wrecked))
        .flatMap(([id, {levels}]) => levels.map((level, index) => index > 0 && !level.wrecked && `${locale} ${id} level ${index}`).filter(Boolean)));

    assert.deepEqual(missing, [], 'the text is missing, or stored under another key such as downtime');
});

test('the pressure and trophy icons have their own alt texts', () => {
    const textIcons = new Function(read('services/TextIcons.js').replace('export default', 'return'))();
    const icons = textIcons(key => key);
    const alt = name => icons[name].match(/alt="([^"]*)"/)[1];

    assert.deepEqual(['PRESSURE_LOW_ICON', 'PRESSURE_UP_ICON', 'PRESSURE_DOWN_ICON', 'TROPHY_ICON', 'TIDE_ICON'].map(alt),
        ['Low pressure', 'Pressure up', 'Pressure down', 'Trophy', 'Tide']);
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

    assert.deepEqual(broken, [], 'copy the rewards of the game JSON to lang/en/scenarios.js in the same shape: flat, or one array per conclusion decision');
});

// ItemTextParser only unlocks an item written as “Name” (Item N); a bare number after the name unlocks nothing.
test('every item reward names its item in the format the parser reads', () => {
    const broken = Object.values(games).flatMap(data => data.scenarios)
        .filter(scenario => /[”»」] \d{2,3}\b/.test(JSON.stringify(scenario.rewards || [])))
        .map(scenario => `${scenario.game}-${scenario.id}`);

    assert.deepEqual(broken, [], 'write the item as “Name” (Item N)');
});

// A treasure's text links the items it names, so every locale names the same items as English (looting unlocks the English ones).
// Ids longer than an item id are prose the parser happens to match ("page 25 of the main book").
test('every treasure names the same items in every locale', () => {
    // The parser itself: an ES module that expects the global `collect`
    const ItemTextParser = new Function('collect', read('services/ItemTextParser.js').replace('export default', 'return'))(require('collect.js'));
    const items = text => new ItemTextParser().ids(String(text ?? '')).all()
        .map(String).filter(id => id.length <= 8)
        .sort().join(',');
    const english = messages('en').treasures;
    const broken = locales.filter(locale => locale !== 'en').flatMap(locale => {
        const treasures = messages(locale).treasures;
        return Object.keys(english)
            .filter(key => items(english[key]) !== items(treasures[key]))
            .map(key => `${locale} ${key}: ${items(treasures[key]) || '-'} instead of ${items(english[key]) || '-'}`);
    });

    assert.deepEqual(broken, [], 'name the same items as lang/en, each written as “Name” (Item N): looting unlocks the ones the English text names');
});

// The models build these keys from the game data, so a missing one shows as a raw key.
test('every name built from the game data exists in English', () => {
    const english = messages('en');
    const names = Object.values(games).flatMap(({scenarios, achievements, overlays}) => [
        ...scenarios.flatMap(({game, treasures}) => (treasures || []).map(id => ['treasures', `${game}-${id}`])),
        ...achievements.map(({game, id}) => ['achievements', `${game}-${id}`]),
        ...overlays.filter(({name}) => name).map(({game, id}) => ['overlays', `${game}-${id}`]),
    ]);

    assert.deepEqual(names.filter(([group, key]) => typeof english[group][key] !== 'string').map(name => name.join('.')), [],
        'add the name as a string to lang/en and every other locale');
});

test('every conclusion decision has a title, a text and exactly the options it offers', () => {
    const promptOptions = new Function(`return ${read('services/ChoiceService.js').match(/const promptOptions = (\{[\s\S]*?\n\});/)[1]}`)();
    const prompts = messages('en').prompts;
    const broken = Object.values(games).flatMap(({scenarios}) => scenarios)
        .filter(({prompt}) => prompt)
        .filter(({prompt, prompt_unlocks: unlocks}) => {
            // Mirrors ChoiceService.getPromptConfig
            const options = unlocks?.length ?? promptOptions[prompt] ?? 2;
            const count = Array.isArray(options) ? options.length : options;
            const expected = [...Array.from({length: count}, (_, index) => String(index + 1)), 'title', 'text'].sort();
            return Object.keys(prompts[prompt] || {}).sort().join() !== expected.join()
                || Object.values(prompts[prompt]).some(text => typeof text !== 'string');
        })
        .map(({game, id, prompt}) => `${game}-${id} ${prompt}`);

    assert.deepEqual(broken, [], 'match promptOptions in ChoiceService (or prompt_unlocks) with lang/en/prompts.js');
});
