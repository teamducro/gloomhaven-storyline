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
        const {edition, bothEditions} = store.get(campaignId)?.sheet || {};
        const sheet = _.pickBy({edition, bothEditions});
        store.remove(campaignId);
        app.campaignData = _.isEmpty(sheet) ? {} : {sheet};
        if (!_.isEmpty(sheet)) {
            // Marks the kept sheet, so donations made after the reset aren't migrated
            app.campaignData = migrateDonationProsperity(campaignId, app.campaignData);
        }

        return Promise.all([app.fetchAchievements(), app.fetchScenarios()]);
    }
}
