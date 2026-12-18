import store from "store/dist/store.modern";
import migrateDonationProsperity from "./app/migrateDonationProsperity";

export default class Reseter {
    // Resetting wipes the diary too; the empty campaign starts a new one.
    async reset(campaignId = 'local') {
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
        app.campaignData = {..._.mapValues(old, () => null), ...(floor ? {floor_version: floor} : {}), ...(_.isEmpty(sheet) ? {} : {sheet})};
        store.set(campaignId, app.campaignData);
        if (!_.isEmpty(sheet)) {
            // Marks the kept sheet, so donations made after the reset aren't migrated
            app.campaignData = migrateDonationProsperity(campaignId, app.campaignData);
        }

        return Promise.all([app.fetchAchievements(), app.fetchScenarios()]);
    }
}
