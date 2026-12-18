import store from "store/dist/store.modern";
import migrateDonationProsperity from "./app/migrateDonationProsperity";
import ApiStoryRepository from "../apiRepositories/StoryRepository";

export default class Reseter {
    // Resetting wipes the diary too; the empty campaign starts a new one.
    async reset(campaignId = 'local') {
        // Only a synced campaign waits: an old share link resets the local campaign and writes to it right after.
        const story = app.stories?.firstWhere('campaignId', campaignId);
        if (story && !story.read_only) {
            await this.takeServerCopy(story);
        }
        await app.diary.quietly(() => this.wipe(campaignId));
        app.diary.ensureBaseline(app.game);
    }

    wipe(campaignId) {
        // The Gloomhaven edition settings are campaign choices, not progress
        const old = store.get(campaignId) || {};
        const {edition, bothEditions} = old.sheet || {};
        const sheet = _.pickBy({edition, bothEditions});
        // The server keeps missing keys and its own higher versions: delete with tombstones, start again above the floor.
        const floor = Math.max(old.floor_version || 0, ...Object.values(old).map(value => value?.version || 0));
        const campaignData = _.mapValues(old, () => null);
        if (floor) {
            campaignData.floor_version = floor;
        }
        if (!_.isEmpty(sheet)) {
            campaignData.sheet = sheet;
        }
        app.campaignData = campaignData;
        store.set(campaignId, app.campaignData);
        if (!_.isEmpty(sheet)) {
            // Marks the kept sheet, so donations made after the reset aren't migrated
            app.campaignData = migrateDonationProsperity(campaignId, app.campaignData);
        }

        return Promise.all([app.fetchAchievements(), app.fetchScenarios()]);
    }

    // What another device added, or saved at a higher version, would survive a reset of only what this device last saw.
    async takeServerCopy(story) {
        try {
            await new ApiStoryRepository().reload(story);
        } catch {
            // Offline or failing: reset the copy this device has.
        }
    }
}
