import store from "store/dist/store.modern";

const setting = (key, fallback) => ({
    get: () => store.get(key, fallback),
    set: value => store.set(key, value),
});

// What components and pages read or write in storage; their keys are named here.
// ponytail: the session keys (user, stories, campaignId) and the 'local' writes of the sync still name their own.
export default {
    font: setting('font'),
    language: setting('lang'),
    gamesEnabled: setting('gamesEnabled', {}),
    integrations: setting('integrations', {}),
    selectedCharacter: setting('selectedCharacter'),
    abilityPrefs: setting('ability-prefs'),
    donationVisits: setting('donations', 0),
    localCampaign: setting('local', {}),
    token: setting('token'),
};
