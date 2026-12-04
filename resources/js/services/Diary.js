import {v4 as uuidv4} from 'uuid';
import store from "store/dist/store.modern";
import DiaryEntry from "../models/DiaryEntry";
import {categories, categoryNames, changesFor, isCompletion, mergeKey} from "./DiaryChanges";
import {Game} from "../models/Game";
import SheetRepository from "../repositories/SheetRepository";
import GameData from "./GameData";

// A change merges into the same thing's last entry until a scenario is completed or this long has passed.
export const mergeWindow = 4 * 60 * 60 * 1000;

const hiddenKey = 'diaryHidden';

// Records the campaign diary: every Storable write is diffed into changes, one burst (an action and what the validators
// do because of it) becomes one entry. Writes that didn't come from this device's player happen inside quietly().
export default class Diary {
    constructor() {
        this.paused = 0;
        this.snapshot = null;
        this.pending = [];
        this.flushSoon = _.debounce(() => this.flush(), 300);
    }

    // Models hand out their own arrays and objects, so compare with a copy taken after the last load.
    record(key, values) {
        if (this.paused || key.startsWith('diary-')) {
            return;
        }

        this.snapshot ??= _.cloneDeep(app.campaignData);
        const before = this.snapshot[key] ?? this.defaultSheet(key);
        this.snapshot[key] = _.cloneDeep(values);
        if (!app.story?.read_only) {
            this.add(this.changes(key, before, values));
        }
    }

    // Moments a diff can't tell apart, like retiring or abandoning a character.
    mark(change) {
        if (!this.paused && !app.story?.read_only) {
            this.add([change]);
        }
    }

    // Startup, loading, syncing and resetting write data the player didn't change on this device.
    async quietly(callback) {
        this.flush();
        this.paused++;
        try {
            return await callback();
        } finally {
            if (!--this.paused) {
                this.snapshot = _.cloneDeep(app.campaignData);
            }
        }
    }

    flush() {
        this.flushSoon.cancel();
        const pending = this.pending;
        this.pending = [];
        if (!pending.length || !app.game) {
            return;
        }

        const now = Date.now();
        const leaving = pending.filter(change => ['retired', 'abandoned'].includes(change.t)).map(change => change.s);
        const changes = pending.filter(change => !(change.t === 'character' && !change.v && leaving.includes(change.s)));
        const entries = this.entries(app.game).filter(entry => !entry.baseline && !entry.text);
        const lastCompletion = Math.max(0, ...entries.filter(entry => entry.changes.some(isCompletion)).map(entry => entry.created));
        // A completion starts a new chapter with everything it caused; un-completing merges back into it.
        const startsChapter = changes.some(isCompletion);
        const touched = new Set();
        const fresh = [];

        changes.forEach(change => {
            const key = mergeKey(change);
            const same = fresh.findIndex(previous => key && mergeKey(previous) === key);
            if (same >= 0) {
                fresh[same] = {...fresh[same], ...change, f: fresh[same].f};
                return;
            }
            const target = key && !startsChapter && entries
                .filter(entry => entry.created >= lastCompletion && entry.updated >= now - mergeWindow)
                .reverse()
                .find(entry => entry.changes.some(previous => mergeKey(previous) === key));
            if (!target) {
                fresh.push(change);
                return;
            }

            const index = target.changes.findIndex(previous => mergeKey(previous) === key);
            const merged = {...target.changes[index], ...change, f: target.changes[index].f};
            if (_.isEqual(merged.f, merged.v)) {
                target.changes.splice(index, 1);
            } else {
                target.changes[index] = merged;
            }
            target.updated = now;
            touched.add(target);
        });

        _.remove(fresh, change => _.isEqual(change.f, change.v));
        touched.forEach(entry => entry.changes.length || entry.note ? entry.store() : entry.delete());
        if (fresh.length) {
            new DiaryEntry({id: uuidv4(), game: app.game, date: now, created: now, updated: now, changes: fresh}).store();
        }

        app.storySyncer.store();
        app.$bus.$emit('diary-updated');
    }

    // Older campaigns start with one entry holding everything so far; its fixed key keeps two devices from making two.
    ensureBaseline(game) {
        const id = 'baseline-' + game;
        if (app.story?.read_only || ('diary-' + id) in app.campaignData) {
            return;
        }

        const now = Date.now();
        const sheetKey = game === Game.fh ? 'campaign-fh' : new SheetRepository().key(game);
        const sheet = app.campaignData[sheetKey] || {};
        const keys = [
            ...[app.scenarios, app.achievements, app.buildings, app.overlays].flatMap(models => models ? models.map(model => model.key()).toArray() : []),
            sheetKey,
            ...Object.keys({...sheet.characters, ...sheet.archivedCharacters}).map(uuid => 'character-' + uuid),
        ];
        const changes = keys.flatMap(key => this.changes(key, undefined, app.campaignData[key]))
            // Draws keep their own date; open scenarios are only the next steps.
            .filter(change => !['event', 'event-removed'].includes(change.t) && (change.t !== 'scenario' || isCompletion(change)));

        // A new campaign only has the default city rule: an empty baseline just marks where its diary starts.
        const hasProgress = changes.some(change => change.t !== 'achievement') || sheet.eventHistory?.length;
        new DiaryEntry({id, game, date: now, created: now, updated: now, changes: hasProgress ? changes : [], baseline: true}).store();
        (sheet.eventHistory || []).forEach(draw => {
            const date = Date.parse(draw.date) || now;
            new DiaryEntry({
                id: uuidv4(), game, date, created: date, updated: date,
                changes: [{t: 'event', s: draw.card, v: draw.choice || null, d: draw.date}, ...(draw.removed ? [{t: 'event-removed', s: draw.card, v: true}] : [])],
            }).store();
        });

        // Like a migration: not an edit, so it mustn't make this copy newer than the server's; it's sent with the next edit.
        app.storySyncer.absorbMigrations();
    }

    entries(game) {
        return Object.keys(app.campaignData)
            .filter(key => key.startsWith('diary-') && app.campaignData[key]?.game === game)
            .map(key => new DiaryEntry({id: key.slice('diary-'.length)}))
            .sort((a, b) => a.date - b.date || a.created - b.created);
    }

    addNote(game, date, text) {
        const now = Date.now();
        new DiaryEntry({id: uuidv4(), game, date, created: now, updated: now, text}).store();
        this.changed();
    }

    update(entry) {
        entry.store();
        this.changed();
    }

    remove(entry) {
        entry.delete();
        this.changed();
    }

    hiddenCategories() {
        return store.get(hiddenKey) || [];
    }

    setHiddenCategories(hidden) {
        store.set(hiddenKey, hidden.filter(category => categoryNames.includes(category)));
    }

    category(change) {
        return categories[change.t];
    }

    // Starting classes are always available: a sheet stored for the first time isn't unlocking them.
    changes(key, before, after) {
        const changes = changesFor(key, before, after);
        if (!changes.some(change => change.t === 'class-unlock')) {
            return changes;
        }
        const starters = new GameData().startingClasses(app.game, new SheetRepository().gloomhavenGame());

        return changes.filter(change => change.t !== 'class-unlock' || !starters.includes(change.s));
    }

    // A sheet is first stored on its first edit; compare that edit with an empty sheet, not with nothing.
    defaultSheet(key) {
        const game = key === 'sheet' ? Game.gh : key.match(/^(?:sheet|campaign)-(\w+)$/)?.[1];

        return game ? new SheetRepository().make(game).valuesToStore() : undefined;
    }

    changed() {
        app.storySyncer.store();
        app.$bus.$emit('diary-updated');
    }

    add(changes) {
        if (changes.length) {
            this.pending.push(...changes);
            this.flushSoon();
        }
    }
}
