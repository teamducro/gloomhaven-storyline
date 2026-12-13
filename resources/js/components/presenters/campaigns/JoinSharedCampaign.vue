<template>
    <div id="join-shared-campaign">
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
        if (this.initToken || this.initCode) {
            this.join();
        }
    },
    methods: {
        join() {
            this.sending = true;
            this.errors = null;

            // A legacy `?code=` link still works until the existing codes expire.
            const request = this.initToken
                ? this.auth.submitShareLink(this.initToken)
                : this.auth.submitShareCode(this.initCode);

            request.then(response => this.selectCampaign(response.data)).catch(e => {
                const data = e.response?.data;
                this.errors = data?.message ? data : {message: window.app.$t('reload-campaign-failed')};
                this.$scrollTo("#join-shared-campaign");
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
                this.$bus.$emit('toast', window.app.$t('Your campaign has been synced!'));

                // The campaign may not include the game the player came from (e.g. a Frosthaven-only campaign joined from Gloomhaven)
                const wanted = this.gameData.validate(this.game) ? this.game : window.app.game;
                const game = story.games?.length && !this.gameData.isAvailableIn(wanted, story) ? story.games[0] : wanted;
                if (this.gameData.validate(this.game) || game !== wanted) {
                    this.$bus.$emit('game-selected', game);
                }

                await this.$nextTick();
                await this.$router.push('/' + this.redirectToPage);
            }
        }
    }
}
</script>
