import store from "store/dist/store.modern";

const setting = (key, fallback) => ({
    get: () => store.get(key, fallback),
    set: value => store.set(key, value),
});

// What this device remembers outside the campaign. Each storage key is named here, once.
export default {
    font: setting('font'),
    language: setting('lang'),
    gamesEnabled: setting('gamesEnabled', {}),
    integrations: setting('integrations', {}),
    selectedCharacter: setting('selectedCharacter'),
    abilityPrefs: setting('ability-prefs'),
    donationVisits: setting('donations', 0),
    localCampaign: setting('local', {}),
};
