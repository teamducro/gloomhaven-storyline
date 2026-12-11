<template>
    <div id="add-shared-campaign">
        <h2 class="text-xl">{{ $t('Received a campaign code?') }}</h2>

        <p class="mt-2">
            {{ $t('Fill in your campaign code, you\'ll get access to the shared campaign.') }}
        </p>
        <form @submit.prevent="submitCampaignCode" class="flex items-center">
            <text-field ref="code" class="flex flex-1" id="code" :label="$t('Campaign code')" :auto-disable="false"
                        v-model:value="code"/>
            <div class="relative">
                <button type="submit" class="mdc-button mdc-button--raised ml-3">
                    <span class="mdc-button__ripple"></span>
                    <span class="mdc-button__label">{{ $t('Add Campaign') }}</span>
                </button>
            </div>
        </form>
        <loader class="mt-4" v-if="sending"></loader>
        <validation-errors :response="errors" field="code"/>
        <transition name="fade">
            <alert v-if="success" class="inline-block">
                {{ $t('Your campaign has been synced!') }} 🎉
            </alert>
        </transition>
    </div>
</template>

<script>
import AuthRepository from "../../../apiRepositories/AuthRepository";
import StoryRepository from "../../../apiRepositories/StoryRepository";
import GameData from "../../../services/GameData";

export default {
    props: {
        initCode: {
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
            code: '',
            errors: null,
            sending: false,
            success: false,
            gameData: new GameData,
            auth: new AuthRepository,
            storyRepository: new StoryRepository
        }
    },
    mounted() {
        if (this.initCode) {
            this.code = this.initCode;
            this.submitCampaignCode();
        }
    },
    methods: {
        submitCampaignCode() {
            if (this.sending) {
                return;
            }
            this.sending = true;
            this.errors = null;
            let isShared = this.code === this.initCode;

            this.auth.submitShareCode(this.code).then(response => {
                this.sending = false;
                this.code = '';
                return this.selectCampaign(response.data, isShared);
            }).catch(e => {
                this.sending = false;
                this.errors = e.response?.data?.message
                    ? {...e.response.data, message: 'Please request a new code. ' + e.response.data.message}
                    : {message: this.$t('reload-campaign-failed')};
                this.$refs['code'].focus();
                if (isShared) {
                    this.$scrollTo("#add-shared-campaign");
                }
            });
        },
        async selectCampaign(data, isShared = false) {
            const stories = await this.storyRepository.stories(data.access_token);
            if (stories) {
                const story = stories.first();
                this.storyRepository.storeCampaignData(story);
                this.$bus.$emit('campaign-selected', stories.first().campaignId);

                this.success = true;
                setTimeout(() => {
                    this.success = false;
                }, 5000);

                // Select the game if it is valid
                if (this.gameData.validate(this.game)) {
                    this.$bus.$emit('game-selected', this.game);
                }

                await this.$nextTick();

                // Redirect to the correct path
                if (isShared) {
                    await this.$router.push('/' + this.redirectToPage);
                } else {
                    this.$scrollTo('#campaigns');
                }
            }
        }
    }
}
</script>
