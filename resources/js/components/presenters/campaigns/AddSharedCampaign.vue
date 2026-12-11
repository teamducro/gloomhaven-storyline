<template>
    <div id="add-shared-campaign">
        <loader class="mt-4" v-if="sending"></loader>
        <validation-errors :response="errors"/>
    </div>
</template>

<script>
import AuthRepository from "../../../apiRepositories/AuthRepository";
import StoryRepository from "../../../apiRepositories/StoryRepository";
import GameData from "../../../services/GameData";

// Joins a shared campaign from a `?join=` link or a legacy `?code=` link; renders only the progress and errors.
export default {
    props: {
        initCode: {
            type: String,
            default: ''
        },
        initToken: {
            type: String,
            default: ''
        },
        redirectToPage: {
            type: String,
            default: 'story'
        },
        game: {
            type: String,
            default: ''
        }
    },
    data() {
        return {
            errors: null,
            sending: false,
            gameData: new GameData,
            auth: new AuthRepository,
            storyRepository: new StoryRepository
        }
    },
    mounted() {
        if (this.initToken) {
            this.join(() => this.auth.submitShareLink(this.initToken), false);
        } else if (this.initCode) {
            this.join(() => this.auth.submitShareCode(this.initCode), true);
        }
    },
    methods: {
        join(submit, isCode) {
            this.sending = true;
            this.errors = null;

            submit().then(response => this.selectCampaign(response.data)).catch(e => {
                const data = e.response?.data;
                if (!data?.message) {
                    this.errors = {message: this.$t('reload-campaign-failed')};
                } else if (isCode) {
                    this.errors = {...data, message: 'Please request a new code. ' + data.message};
                } else {
                    this.errors = data.errors ? {errors: data.errors} : {message: data.message};
                }
                this.$scrollTo("#add-shared-campaign");
            }).finally(() => {
                this.sending = false;
            });
        },
        async selectCampaign(data) {
            const stories = await this.storyRepository.stories(data.access_token);
            if (stories) {
                const story = stories.firstWhere('token', data.access_token);
                this.storyRepository.storeCampaignData(story);
                this.$bus.$emit('campaign-selected', story.campaignId);
                this.$bus.$emit('toast', this.$t('Your campaign has been synced!'));

                // Select the game if it is valid
                if (this.gameData.validate(this.game)) {
                    this.$bus.$emit('game-selected', this.game);
                }

                await this.$nextTick();
                await this.$router.push('/' + this.redirectToPage);
            }
        }
    }
}
</script>
