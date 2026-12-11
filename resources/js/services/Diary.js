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
        // Entries this browser made or merged into since it loaded.
        this.own = new Set();
        this.flushSoon = _.debounce(() => this.flush(), 300);
    }

    // Models hand out their own arrays and objects, so compare with a copy taken after the last load.
    record(key, values) {
        if (this.paused || key.startsWith('diary-')) {
            return;
        }

        this.snapshot ??= this.readSnapshot();
        const before = this.snapshot[key] ?? this.readSheet(key);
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
                this.snapshot = this.readSnapshot();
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
        const all = this.entries(app.game);
        const touched = new Set();
        this.forget(all, pending.filter(change => change.t === 'event-forgotten'), touched);
        const changes = pending.filter(change => change.t !== 'event-forgotten'
            && !(change.t === 'character' && !change.v && leaving.includes(change.s)));
        // On a shared campaign another device may be merging into the same entry: only merge into our own.
        const entries = all.filter(entry => !entry.baseline && !entry.text && (!app.story || this.own.has(entry.id)));
        const lastCompletion = Math.max(0, ...entries.filter(entry => entry.changes.some(isCompletion)).map(entry => entry.created));
        // A completion starts a new chapter with everything it caused; un-completing merges back into it.
        const startsChapter = changes.some(isCompletion);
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
            const entry = new DiaryEntry({id: uuidv4(), game: app.game, date: now, created: now, updated: now, changes: fresh});
            entry.store();
            this.own.add(entry.id);
        }
        touched.forEach(entry => this.own.add(entry.id));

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
        const changes = keys.flatMap(key => this.changes(key, undefined, this.snapshot?.[key] ?? app.campaignData[key]))
            // Draws keep their own date; open scenarios are only the next steps.
            .filter(change => !['event', 'event-removed'].includes(change.t) && (change.t !== 'scenario' || isCompletion(change)));

        // A new campaign only has the default city rule: an empty baseline just marks where its diary starts.
        const hasProgress = changes.some(change => change.t !== 'achievement') || sheet.eventHistory?.length;
        new DiaryEntry({id, game, date: now, created: now, updated: now, changes: hasProgress ? changes : [], baseline: true}).store();
        (sheet.eventHistory || []).forEach(draw => {
            const date = Date.parse(draw.date) || now;
            // A fixed key per draw: two devices backfilling the same campaign write the same entries.
            new DiaryEntry({
                id: `${id}-${date}-${draw.card}`, game, date, created: date, updated: date,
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

    update(entry) {
        entry.store();
        this.changed();
    }

    // A split chapter's lines go back to the baseline instead of out of the diary; the baseline itself stays.
    remove(entry) {
        if (entry.baseline) {
            return;
        }
        const baseline = entry.split && this.baseline(entry.game);
        if (baseline) {
            baseline.changes.push(...entry.changes);
            baseline.store();
        }
        entry.delete();
        this.changed();
    }

    // A scenario completed before the diary started gets its own chapter, with what it gave from the baseline.
    split(baseline, scenarioId, date) {
        const belongs = this.causedBy(scenarioId);
        const entry = new DiaryEntry({
            id: uuidv4(), game: baseline.game, date, created: date, updated: Date.now(), split: true,
            changes: _.remove(baseline.changes, change => (change.t === 'scenario' && String(change.s) === String(scenarioId)) || belongs(change)),
        });
        entry.store();
        baseline.store();
        this.changed();

        return entry;
    }

    // Undoes a split: the baseline gets its lines back in their old order.
    unsplit(entry, changes) {
        const baseline = this.baseline(entry.game);
        baseline.changes = changes;
        baseline.store();
        new DiaryEntry({id: entry.id}).delete();
        this.changed();
    }

    // A note of the player's own, written today.
    addNote(game, text) {
        const now = Date.now();
        new DiaryEntry({id: uuidv4(), game, date: now, created: now, updated: now, text}).store();
        this.changed();
    }

    // A completion moving to another day takes along what its scenario gave later in its chapter; the rest stays.
    takeAlong(entry) {
        const entries = this.entries(entry.game).filter(other => !other.baseline);
        const index = entries.findIndex(other => other.id === entry.id);
        const next = entries.findIndex((other, i) => i > index && other.changes.some(isCompletion));
        entry.changes.filter(isCompletion).forEach(completion => {
            const belongs = this.causedBy(completion.s);
            entries.slice(index + 1, next < 0 ? undefined : next).forEach(other => {
                const taken = _.remove(other.changes, belongs);
                if (taken.length) {
                    entry.changes.push(...taken);
                    other.changes.length || other.note ? other.store() : other.delete();
                }
            });
        });
    }

    // What completing a scenario gave: its treasures, choice, decision and achievements.
    causedBy(scenarioId) {
        const scenario = app.scenarios?.first(scenario => String(scenario.id) === String(scenarioId));
        const achievements = scenario ? [
            ...scenario.achievements_awarded.all(),
            ...Object.values(scenario.achievements_from_treasures.all()).flat(),
        ] : [];

        return change => (['choice', 'decision'].includes(change.t) && String(change.s) === String(scenarioId))
            || (change.t === 'treasure' && String(change.s).split('|')[0] === String(scenarioId))
            || (['achievement', 'achievement-count'].includes(change.t) && achievements.includes(change.s));
    }

    // Puts a line in the entry it belongs to; an entry left without lines or a note goes. Returns how to undo it.
    move(from, change, to) {
        const index = from.changes.indexOf(change);
        _.pull(from.changes, change);
        to.changes.push(change);
        to.store();
        const kept = from.changes.length || from.note || from.baseline;
        kept ? from.store() : from.delete();
        this.changed();

        return () => {
            const target = new DiaryEntry({id: to.id});
            _.pullAt(target.changes, _.findLastIndex(target.changes, other => _.isEqual(other, change)));
            target.store();
            // An emptied entry's key is a tombstone now: it comes back under a new one.
            const source = kept ? new DiaryEntry({id: from.id}) : new DiaryEntry({..._.pick(from, ['game', 'date', 'created', 'updated', 'text', 'note', 'split']), id: uuidv4()});
            source.changes.splice(index, 0, change);
            source.store();
            this.changed();
        };
    }

    // The scenarios that award an achievement on completion, by a choice or with a treasure.
    achievementSources(id) {
        return (app.scenarios?.all() || []).filter(scenario => [
            ...scenario._achievements_awarded.all(),
            ...scenario.achievements_awarded_by_choice.flatten().all(),
            ...Object.values(scenario.achievements_from_treasures.all()).flat(),
        ].includes(id)).map(scenario => String(scenario.id));
    }

    baseline(game) {
        const id = 'baseline-' + game;

        return app.campaignData['diary-' + id] ? new DiaryEntry({id}) : null;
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

    // A forgotten draw takes its line out of the diary, wherever it is.
    forget(entries, forgotten, touched) {
        forgotten.forEach(draw => entries.forEach(entry => {
            const index = entry.changes.findIndex(change => change.t === 'event' && change.s === draw.s && change.d === draw.d);
            if (index >= 0) {
                entry.changes = entry.changes.filter(change => !(['event', 'event-removed'].includes(change.t) && change.s === draw.s));
                touched.add(entry);
            }
        }));
    }

    // Sheets fix old data when read and store it on the next edit: compare with the sheet as read, not as stored.
    readSnapshot() {
        const snapshot = _.cloneDeep(app.campaignData);
        Object.keys(snapshot).filter(key => snapshot[key] && /^(sheet|sheet-\w+|campaign-\w+)$/.test(key))
            .forEach(key => snapshot[key] = _.cloneDeep(this.readSheet(key)));

        return snapshot;
    }

    // A sheet as its model reads it: with defaults when it was never stored, so its first edit isn't compared with nothing.
    readSheet(key) {
        const game = key === 'sheet' ? Game.gh : key.match(/^(?:sheet|campaign)-(\w+)$/)?.[1];
        try {
            return game ? new SheetRepository().make(game).valuesToStore() : undefined;
        } catch {
            // Never let the diary break a load: compare with the stored data instead.
            return app.campaignData[key] ?? undefined;
        }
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
