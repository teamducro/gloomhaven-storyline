import md5 from "js-md5";
import Storable from "./Storable";

// Versionable models, can be applied on storable models.
export default {
    increaseVersion() {
        // A reset leaves a floor: what starts again has to be newer than the server's copy from before it.
        this.version = Math.max(this.version || 0, app.campaignData.floor_version || 0) + 1;
        this.hash = this.makeHash();
    },

    hasChanged() {
        return this.hash !== this.makeHash();
    },

    makeHash() {
        const data = this.valuesToStore();
        delete data.version;
        delete data.hash;
        return md5(JSON.stringify(data));
    },

    store() {
        // Hack to make sure the version is updated on other instances of the same model
        this.version = app.campaignData[this.key()]?.version;
        this.hash = app.campaignData[this.key()]?.hash;
        Storable.store.call(this);
    }
}
