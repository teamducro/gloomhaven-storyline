import {ScenarioState} from "../models/ScenarioState";
import ScenarioRepository from "../repositories/ScenarioRepository";
import AchievementGroup from "../models/AchievementGroup";
import Helpers from "./Helpers";
import Reseter from "./Reseter";
import ChoiceService from "./ChoiceService";
import LZString from "lz-string";
import {v4 as uuidv4} from 'uuid';
import store from "store/dist/store.modern";
import Sheet from "../models/Sheet";
import {Game} from "../models/Game";
import deviceSettings from "./DeviceSettings";


// Each old-link query parameter holds `id_value-id_value` pairs; the parser turns what follows an id into its value.
const oldLinkParsers = {
    groups: achievements => achievements,
    states: ([state]) => state.substr(0, 1),
    choices: ([choice]) => parseInt(choice),
    promptChoices: ([choice]) => choice,
    treasures: treasures => treasures,
};

export default class ShareState {
    scenarioRepository = new ScenarioRepository();
    choiceService = new ChoiceService();
    reseter = new Reseter();

    constructor() {
        this.version = 1;
        this.compatibleIds = [
            'local'
        ];
    }

    // The campaign of a shared link, or false when the link is incompatible
    decodeLink(version, id, compressed) {
        if (this.version < version || this.compatibleIds.includes(id) === false) {
            return false;
        }

        return this.decodeNewLink(compressed);
    }

    importLink(id, decoded) {
        app.switchLocal(id);
        store.set(id, decoded);
    }

    // A fresh boot stores default scenarios and achievements, those aren't progress worth asking about
    hasProgress(id) {
        return Object.entries(store.get(id) || {}).some(([key, value]) => value !== null
            && (/^(sheet|campaign-|character-|building-)/.test(key) || value.state === 'complete'));
    }

    // The app made these links when it only had the first edition of Gloomhaven
    async openGloomhaven() {
        await app.switchCampaign('local');
        const sheet = new Sheet({game: Game.gh});
        sheet.edition = 1;
        sheet.store();
        await app.switchGame(Game.gh);
    }

    async loadOldLink() {
        const result = this.decodeOldLink();

        if (!result.states) {
            return;
        }

        await this.openGloomhaven();
        await this.reseter.reset();
        app.switchLocal();

        result.groups?.each((achievements, id) => {
            (new AchievementGroup(id)).achievements = achievements;
        });

        result.states.each((state, id) => {
            this.scenarioRepository.changeState(id, ScenarioState.make(state), false);
        });

        // A mistyped link can name a scenario that doesn't exist
        const eachScenario = (values, callback) => values?.each((value, id) => {
            const scenario = this.scenarioRepository.find(id);
            if (scenario) {
                callback(scenario, value);
            }
        });

        eachScenario(result.choices, (scenario, choice) => {
            scenario.choice = choice;
        });

        eachScenario(result.promptChoices, (scenario, choice) => {
            this.choiceService.getPromptConfig(scenario)?.callback(choice);
            scenario.promptChoice = choice;
        });

        eachScenario(result.treasures, (scenario, treasures) => {
            treasures.forEach(treasure => {
                this.scenarioRepository.unlockTreasure(scenario, treasure);
            });
        });

        alert('This shared link is in the old format, these are deprecated and may be removed in the future. Please share your campaign again to get the new link.');

        location.href = this.url() + '#/story';
    }

    link(id = 'local', path = 'story', game = 'gh') {
        return `${this.url()}#/shared/${this.version}/${id}/${this.encode()}/${path}/${game}`;
    }

    // Route of a pasted share link, e.g. '/shared/1/local/<data>/story/gh'
    sharedPath(link) {
        return link?.trim().match(/#(\/shared\/\d+\/[^/]+\/[^/]+.*)$/)?.[1] || null;
    }

    encodeMap() {
        return {
            '"state":': '±st',
            '"sheet":': '±sh',
            '"achievements":': '±as',
            '"achievementgroup-': '±ag',
            '"awarded":': '±aw',
            '"characters":': '±cha',
            '"choice":': '±ch',
            '"count":': '±co',
            '"itemDesigns":': '±id',
            '"promptChoice":': '±pc',
            '"prosperityIndex":': '±pi',
            'false': '±0',
            'true': '±1',
            '"scenario-': '±s',
            '"achievement-': '±a',
            '"complete"': '±c',
            '"incomplete"': '±i',
            '"blocked"': '±b',
            '"hidden"': '±h',
            '"donations":': '±d',
            '"reputation":': '±r',
            '"notes":': '±n',
            '"unlocks":': '±u',
            '"treasures":': '±t',
            '"lost":': '±l',
            '"manual_awarded":': '±ma'
        }
    }

    encode() {
        let input = JSON.stringify(this.packDiary(this.withoutSyncData(this.localCampaign())));

        collect(this.encodeMap()).each((replace, search) => {
            const regEx = new RegExp(search, 'g');
            input = input.replace(regEx, replace);
        });
        const compressed = LZString.compressToEncodedURIComponent(input);

        return compressed;
    }

    // The link holds the local campaign, also when a synced one is open: that one is shared from the server.
    localCampaign() {
        return app.campaignId === 'local' ? app.campaignData : deviceSettings.localCampaign.get();
    }

    // Tombstones, versions and the floor only mean something to the server a campaign syncs with; the floor isn't a
    // model either, so an import refuses it.
    withoutSyncData(campaignData) {
        const models = _.omitBy(campaignData, (value, key) => value === null || key === 'floor_version');

        return _.mapValues(models, value => _.isPlainObject(value) ? _.omit(value, 'version') : value);
    }

    // Each diary entry as one short array: a uuid, version and hash per entry would make long campaigns' links too long to paste.
    packDiary(campaignData) {
        const data = {};
        const diary = [];
        Object.entries(campaignData).forEach(([key, value]) => {
            if (!key.startsWith('diary-')) {
                data[key] = value;
            } else if (value) {
                const time = ms => (ms || 0).toString(36);
                diary.push([value.game, time(value.date), time(value.created), time(value.updated), value.changes || [], value.text || '', value.note || '', value.baseline ? 1 : 0, value.split ? 1 : 0]);
            }
        });
        if (diary.length) {
            data.diary = diary;
        }

        return data;
    }

    unpackDiary(decoded) {
        const {diary, ...data} = decoded;
        (Array.isArray(diary) ? diary : []).forEach(([game, date, created, updated, changes, text, note, baseline, split]) => {
            data['diary-' + (baseline ? 'baseline-' + game : uuidv4())] = _.pickBy({
                game, date: parseInt(date, 36), created: parseInt(created, 36), updated: parseInt(updated, 36),
                changes: changes?.length ? changes : null, text, note, baseline: baseline ? true : null, split: split ? true : null,
            }, value => value !== null && value !== '');
        });

        return data;
    }

    // Only a campaign of the shape this app writes is imported, all of it or nothing: every model an object (or a
    // tombstone or migration flag), every diary entry a row with a list of changes.
    isCampaign(decoded) {
        const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
        if (!isObject(decoded)) {
            return false;
        }
        const {diary = [], ...models} = decoded;

        return Object.values(models).every(value => value === null || typeof value === 'boolean' || isObject(value))
            && Array.isArray(diary)
            && diary.every(row => Array.isArray(row) && typeof row[0] === 'string' && Array.isArray(row[4])
                && row[4].every(change => isObject(change) && typeof change.t === 'string'));
    }

    // False for a truncated or corrupt link.
    decodeNewLink(compressed) {
        try {
            let decompressed = LZString.decompressFromEncodedURIComponent(compressed);
            if (!decompressed) {
                return false;
            }

            collect(this.encodeMap()).each((search, replace) => {
                const regEx = new RegExp(search, 'g');
                decompressed = decompressed.replace(regEx, replace);
            });

            const decoded = JSON.parse(decompressed);
            return this.isCampaign(decoded) ? this.unpackDiary(decoded) : false;
        } catch {
            return false;
        }
    }

    decodeOldLink() {
        const params = _.pick(Object.fromEntries(new URLSearchParams(location.search)), Object.keys(oldLinkParsers));

        return _.mapValues(params, (value, name) => collect(value.split('-')).mapWithKeys(entry => {
            const [id, ...rest] = entry.split('_');

            return [id, oldLinkParsers[name](rest)];
        }));
    }

    url() {
        return Helpers.inProduction()
            ? import.meta.env.MIX_APP_URL
            : location.protocol + '//' + location.host;
    }
}
