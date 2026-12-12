import Model from "./Model";

class StoryLink extends Model {

    constructor(properties) {
        super();

        this.id;
        this.read_only;
        this.token;
        this.fingerprint;

        this.map(properties);
    }

    url() {
        return `${import.meta.env.MIX_APP_URL}/?join=${this.token}#/campaigns`;
    }
}

export default StoryLink
