import ApiRepository from "./ApiRepository";
import StoryLink from "../apiModels/StoryLink";

// The API returns a token only when it is created, so remember it until the page reloads.
// The fingerprint changes with each token, so a link reset elsewhere is not filled with a dead token.
const knownTokens = {};

export default class StoryLinkRepository extends ApiRepository {
    async list(story) {
        const response = await this.api.get(`stories/${story.id}/links`);

        return response.data.data.map(link => this.remember(link));
    }

    async createReadOnly(story) {
        const response = await this.api.post(`stories/${story.id}/links`, {read_only: true});

        return this.remember(response.data.data);
    }

    async reset(story, link, keepSessions = false) {
        const response = await this.api.post(`stories/${story.id}/links/${link.id}/reset`, {keep_sessions: keepSessions});

        return this.remember(response.data.data);
    }

    remember(properties) {
        const key = `${properties.id}:${properties.fingerprint}`;
        if (properties.token) {
            knownTokens[key] = properties.token;
        }

        return new StoryLink({...properties, token: properties.token ?? knownTokens[key] ?? null});
    }
}
