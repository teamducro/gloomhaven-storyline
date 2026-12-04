import {ScenarioState} from "../models/ScenarioState";

// A change is {t: type, s: subject, f: from, v: to}, character changes add n (name) and c (class), so they still read after the character is gone.
export const categories = {
    scenario: 'scenarios', treasure: 'scenarios', choice: 'scenarios', decision: 'scenarios',
    achievement: 'achievements', 'achievement-lost': 'achievements', 'achievement-count': 'achievements',
    prosperity: 'party', reputation: 'party', donations: 'party', 'sheet-unlock': 'party', morale: 'party',
    defense: 'party', soldiers: 'party', week: 'party',
    character: 'characters', retired: 'characters', abandoned: 'characters', renamed: 'characters', level: 'characters',
    perks: 'characters', quest: 'characters', 'class-unlock': 'characters',
    item: 'items', design: 'items', sacrificed: 'items',
    event: 'events', 'event-removed': 'events',
    building: 'buildings', 'building-state': 'buildings', overlay: 'buildings', recipe: 'buildings',
};

export const categoryNames = ['scenarios', 'achievements', 'party', 'characters', 'items', 'events', 'buildings', 'notes'];

// Changes to the same thing merge; a draw is its own moment.
export const mergeKey = change => ['event', 'event-removed', 'event-forgotten', 'retired', 'abandoned'].includes(change.t) ? null : change.t + '|' + change.s;

export const isCompletion = change => change.t === 'scenario' && change.v === ScenarioState.complete;

const visible = [ScenarioState.incomplete, ScenarioState.required, ScenarioState.blocked];
const sheetCounters = {prosperityIndex: 'prosperity', reputation: 'reputation', donations: 'donations', morale: 'morale', totalDefense: 'defense', soldiers: 'soldiers'};
// What the sheet models read a missing value as.
const counterDefaults = {prosperityIndex: 1, soldiers: 4};

export function changesFor(key, before, after) {
    const b = before || {};
    const a = after || {};
    const [type, ...rest] = key.split('-');

    switch (type) {
        case 'scenario':
            return scenarioChanges(rest.slice(1).join('-'), b, a);
        case 'achievement':
            return achievementChanges(rest.join('-'), b, a);
        case 'sheet':
        case 'campaign':
            return sheetChanges(b, a);
        case 'character':
            return key === 'character-demo' ? [] : characterChanges(rest.join('-'), before, after);
        case 'building':
            return buildingChanges(rest.slice(1).join('-'), b, a);
        case 'overlay':
            return a.present === b.present || (!a.present && !b.present) ? [] : [{t: 'overlay', s: rest.slice(1).join('-'), f: !!b.present, v: !!a.present}];
        default:
            return [];
    }
}

function scenarioChanges(id, b, a) {
    const changes = [];
    const from = b.state || ScenarioState.hidden;
    const to = a.state || ScenarioState.hidden;
    const wasComplete = from === ScenarioState.complete;
    const isComplete = to === ScenarioState.complete;
    // Between incomplete, required and blocked only the requirements changed, not the story.
    const toggledVisible = (from === ScenarioState.hidden && visible.includes(to)) || (visible.includes(from) && to === ScenarioState.hidden);
    if (wasComplete !== isComplete || toggledVisible) {
        changes.push({t: 'scenario', s: id, f: from, v: to});
    }
    changes.push(...setChanges('treasure', id, b.treasures, a.treasures));
    if (a.choice && a.choice !== b.choice) {
        changes.push({t: 'choice', s: id, f: b.choice ?? null, v: a.choice});
    }
    if (a.promptChoice && a.promptChoice !== b.promptChoice) {
        changes.push({t: 'decision', s: id, f: b.promptChoice ?? null, v: a.promptChoice});
    }

    return changes;
}

function achievementChanges(id, b, a) {
    const changes = [];
    if (!!a.awarded !== !!b.awarded) {
        changes.push({t: 'achievement', s: id, f: !!b.awarded, v: !!a.awarded});
    }
    if (!!a.lost !== !!b.lost) {
        changes.push({t: 'achievement-lost', s: id, f: !!b.lost, v: !!a.lost});
    }
    if (a.awarded && b.awarded && (a.count || 0) !== (b.count || 0)) {
        changes.push({t: 'achievement-count', s: id, f: b.count || 0, v: a.count || 0});
    }

    return changes;
}

function sheetChanges(b, a) {
    const changes = [];
    Object.entries(sheetCounters).forEach(([field, t]) => {
        const from = b[field] ?? counterDefaults[field] ?? 0;
        const to = a[field] ?? counterDefaults[field] ?? 0;
        if (from !== to) {
            changes.push({t, s: '', f: from, v: to});
        }
    });
    if ((a.calendar?.week || 0) !== (b.calendar?.week || 0)) {
        changes.push({t: 'week', s: '', f: b.calendar?.week || 0, v: a.calendar?.week || 0});
    }
    changes.push(...keyChanges('sheet-unlock', b.unlocks, a.unlocks));
    changes.push(...keyChanges('design', b.itemDesigns, a.itemDesigns));
    // Numeric keys are the old format, read as class ids.
    changes.push(...keyChanges('class-unlock', b.characterUnlocks, a.characterUnlocks).filter(change => isNaN(change.s)));
    changes.push(...keyChanges('recipe', b.recipes, a.recipes));
    changes.push(...countChanges('sacrificed', b.removedItems, a.removedItems));
    changes.push(...eventChanges(b.eventHistory || [], a.eventHistory || []));

    return changes;
}

function characterChanges(uuid, before, after) {
    const b = before || {};
    const a = after || {};
    // A new character is stored once before its name is translated.
    const name = character => character.name?.startsWith('characters.') ? '' : character.name;
    const who = {s: uuid, n: name(a) || name(b) || '', c: a.id || b.id};
    if (!b.id && !a.id) {
        return [];
    }
    const changes = [];
    if (!b.id || !a.id) {
        changes.push({t: 'character', ...who, f: !!b.id, v: !!a.id, ...(a.id ? {l: a.level || 1} : {})});
        if (!a.id) {
            return changes;
        }
    }

    if (b.id && name(b) && name(a) !== name(b)) {
        changes.push({t: 'renamed', ...who, f: name(b), v: name(a)});
    }
    if (b.id && (a.level || 1) !== (b.level || 1)) {
        changes.push({t: 'level', ...who, f: b.level || 1, v: a.level || 1});
    }
    if (b.id && perkCount(a.perks) !== perkCount(b.perks)) {
        changes.push({t: 'perks', ...who, f: perkCount(b.perks), v: perkCount(a.perks)});
    }
    if (b.id && a.quest?.id && a.quest.id !== b.quest?.id) {
        changes.push({t: 'quest', ...who, f: b.quest?.id ?? null, v: a.quest.id});
    }
    countChanges('item', itemIds(b.items, a.items), a.items).forEach(change => changes.push({...change, ...who, s: uuid + '|' + change.s, i: change.s}));

    return changes;
}

function buildingChanges(id, b, a) {
    const changes = [];
    if ((a.level || 0) !== (b.level || 0)) {
        changes.push({t: 'building', s: id, f: b.level || 0, v: a.level || 0});
    }
    if (a.state && b.state && a.state !== b.state) {
        changes.push({t: 'building-state', s: id, f: b.state, v: a.state});
    }

    return changes;
}

function eventChanges(b, a) {
    const drawn = entry => entry.date + entry.card;
    const before = Object.fromEntries(b.map(entry => [drawn(entry), entry]));
    const after = new Set(a.map(drawn));
    // Taken out of the history: the draw leaves the diary too.
    const forgotten = b.filter(entry => !after.has(drawn(entry))).map(entry => ({t: 'event-forgotten', s: entry.card, d: entry.date}));

    return [...forgotten, ...a.flatMap(entry => {
        const old = before[drawn(entry)];
        if (!old) {
            return [{t: 'event', s: entry.card, v: entry.choice || null, d: entry.date}];
        }

        return entry.removed && !old.removed ? [{t: 'event-removed', s: entry.card, v: true}] : [];
    })];
}

// Items stored before ids had a game prefix are read as {game}-{number}.
function itemIds(before = {}, after = {}) {
    return Object.fromEntries(Object.entries(before || {}).map(([id, count]) => [
        isNaN(id) ? id : Object.keys(after || {}).find(key => key.endsWith('-' + id)) ?? id, count,
    ]));
}

function keyChanges(t, b = {}, a = {}) {
    const keys = new Set([...Object.keys(b || {}), ...Object.keys(a || {})]);

    return [...keys].filter(key => !!a?.[key] !== !!b?.[key])
        .map(key => ({t, s: key, f: !!b?.[key], v: !!a?.[key]}));
}

function countChanges(t, b = {}, a = {}) {
    const count = value => value === true ? 1 : (parseInt(value) || 0);
    const keys = new Set([...Object.keys(b || {}), ...Object.keys(a || {})]);

    return [...keys].filter(key => count(a?.[key]) !== count(b?.[key]))
        .map(key => ({t, s: key, f: count(b?.[key]), v: count(a?.[key])}));
}

function setChanges(t, id, b = [], a = []) {
    const from = b || [];
    const to = a || [];

    return [
        ...to.filter(value => !from.includes(value)).map(value => ({t, s: id + '|' + value, f: false, v: true})),
        ...from.filter(value => !to.includes(value)).map(value => ({t, s: id + '|' + value, f: true, v: false})),
    ];
}

function perkCount(perks = {}) {
    return Object.values(perks || {}).flat().filter(Boolean).length;
}
