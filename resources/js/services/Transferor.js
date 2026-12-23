import deviceSettings from "./DeviceSettings";
import StoryRepository from "../apiRepositories/StoryRepository";
import dayjs from "dayjs";

export default class Transferor {
    storyRepository = new StoryRepository();

    async transfer(story) {
        // copy to synced campaign
        if (story) {
            // Stored as an edit of this moment before it's sent: a failed update is sent again from the local copy
            story.data = app.campaignData;
            story.updated_at = dayjs();
            this.storyRepository.storeStory(story);
            this.storyRepository.storeCampaignData(story);
            const saved = await this.storyRepository.update(story);
            if (saved) {
                this.storyRepository.storeCampaignData(saved);
            }
        }
        // copy to local campaign
        else {
            deviceSettings.localCampaign.set(app.campaignData);
        }
    }
}
