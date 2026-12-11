import ApiRepository from "./ApiRepository";
import StoryLink from "../apiModels/StoryLink";

export default class StoryLinkRepository extends ApiRepository {
    async list(story) {
        const response = await this.api.get(`stories/${story.id}/links`);

        return response.data.data.map(link => new StoryLink(link));
    }

    async createReadOnly(story) {
        const response = await this.api.post(`stories/${story.id}/links`, {read_only: true});

        return new StoryLink(response.data.data);
    }

    async reset(story, link) {
        const response = await this.api.post(`stories/${story.id}/links/${link.id}/reset`);

        return new StoryLink(response.data.data);
    }

    async destroy(story, link) {
        await this.api.delete(`stories/${story.id}/links/${link.id}`);
    }
}
