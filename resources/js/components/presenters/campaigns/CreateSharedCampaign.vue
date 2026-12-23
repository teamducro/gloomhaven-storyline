<template>
    <button @click="create" type="button" class="mt-6 mdc-button mdc-button--raised">
        <span class="mdc-button__ripple"></span>
        {{ $t('Add shared campaign') }}
    </button>
</template>

<script>
import StoryRepository from "../../../apiRepositories/StoryRepository";

export default {
    data() {
        return {
            sending: false,
            storyRepository: new StoryRepository
        }
    },
    methods: {
        create() {
            if (this.sending) {
                return;
            }

            this.sending = true;

            this.storyRepository.create().then(story => {
                this.sending = false;
                this.$bus.$emit('campaign-selected', story.campaignId, true);
            }).catch(e => {
                this.sending = false;
            });
        }
    }
}
</script>
