import StoryRepository from "../repositories/StoryRepository";
import ApiStoryRepository, {unsynced} from "../apiRepositories/StoryRepository";
import dayjs from "dayjs";
import store from "store/dist/store.modern";
import Sheet from "../models/Sheet";
import Character from "../models/Character";
import CampaignSheet from "../models/CampaignSheet";
import Scenario from "../models/Scenario";
import Achievement from "../models/Achievement";
import Building from "../models/Building";
import Overlay from "../models/Overlay";
import DiaryEntry from "../models/DiaryEntry";
import {Game} from "../models/Game";

// Edits in quick succession send one PUT with the last state; shared by every StorySyncer.
const pending = new Map();
const push = _.debounce(() => {
    const api = new ApiStoryRepository();
    // Skip stories deleted since the edit.
    const stories = [...pending.values()].filter(story => api.getStory(story.id));
    pending.clear();
    return Promise.all(stories.map(story => api.update(story)));
}, 1000, {maxWait: 5000});

// Send a pending edit now; resolves once it's saved (or failed).
export const flushSync = () => push.flush();

export default class StorySyncer {
    store(force = false) {
        const story = this.storyRepository.current();
        if (!story) {
            return;
        }

        story.data = this.getStoryData();
        const hasChanged = story.hasChanged();

        if (hasChanged) {
            story.hash = story.makeHash();
            story.updated_at = dayjs();
            this.apiStoryRepository.storeStory(story);
        }

        if ((hasChanged || force) && !story.read_only) {
            unsynced.add(story.id);
            pending.set(story.id, story);
            push();
        }
    }

    // Migrations change the data without a user edit: take them into the hash without making the local campaign newer,
    // or an offline device would win from the server with stale progress. They're sent along with the next edit.
    absorbMigrations() {
        const story = this.storyRepository.current();
        if (!story || story.read_only) {
            return;
        }

        story.data = this.getStoryData();
        story.hash = story.makeHash();
        this.apiStoryRepository.storeStory(story);
    }

    getStoryData() {
        // clone data to prevent references
        const data = _.clone(app.campaignData);
        const modelMap = {
            'sheet': Sheet,
            'campaign': CampaignSheet,
            'character': Character,
            'scenario': Scenario,
            'achievement': Achievement,
            'building': Building,
            'overlay': Overlay,
            'diary': DiaryEntry,
        };
        let bumped = false;

        for (const key in data) {
            // Remove undefined values
            if (key.endsWith('-undefined') || key === 'character-demo') {
                delete data[key];
                continue;
            }

            // A tombstoned (deleted) key: keep the null as-is, don't try to reconstruct a model from it.
            if (data[key] === null) {
                continue;
            }

            for (const modelName in modelMap) {
                if (key === modelName || key.startsWith(modelName + '-')) {
                    // Copy to avoid leaking the id/game recovered below into app.campaignData
                    const modelData = {...data[key]};

                    // Add game to the sheet data to prevent issues while updating the version.
                    if (modelName === 'sheet' || modelName === 'campaign') {
                        modelData.game = key.includes('-') ? key.split('-')[1] : Game.gh;
                    }

                    // Scenario/Building/Overlay/Achievement don't store id/game; recover them from the key so key() resolves correctly.
                    if (modelName === 'diary') {
                        modelData.id = key.slice('diary-'.length);
                    } else if (['scenario', 'building', 'overlay'].includes(modelName)) {
                        const parts = key.split('-');
                        modelData.game = parts[1];
                        modelData.id = parts.slice(2).join('-');
                    } else if (modelName === 'achievement') {
                        modelData.id = key.split('-').slice(1).join('-');
                    }

                    // Resolve an instance of the model
                    let model = new modelMap[modelName](modelData);

                    // If model is versionable, increase the version if it has changed.
                    if (typeof model.hasChanged === "function" && model.hasChanged()) {
                        model.increaseVersion();
                        app.campaignData[key] = model.valuesToStore();
                        bumped = true;
                    }

                    // Make sure only values to store are kept
                    data[key] = model.valuesToStore();
                }
            }
        }

        // Persist all version bumps in one write instead of one per model
        if (bumped) {
            store.set(app.campaignId, app.campaignData);
        }

        // Data to store
        return data;
    }

    get storyRepository() {
        return this._storyRepository || (this._storyRepository = new StoryRepository);
    }

    get apiStoryRepository() {
        return this._apiStoryRepository || (this._apiStoryRepository = new ApiStoryRepository);
    }
}
