<template>
    <modal ref="modal" :titleDivider="true">
        <template v-if="story" v-slot:title>
            <span class="inline-flex w-full">
                {{ $t('Change name') }}
                <span class="flex ml-auto items-center space-x-4">
                    <campaign-badge class="hidden sm:block" :story="story"></campaign-badge>
                    <span class="ml-auto material-icons" :class="{outlined: !story.has_expired}">
                        {{ story.has_expired ? 'cloud_off' : 'cloud' }}
                    </span>
                </span>
            </span>
        </template>
        <template v-if="story" v-slot:content>
            <campaign-badge class="pt-4 flex justify-end sm:hidden" :story="story"></campaign-badge>

            <div>
                <text-field class="flex mt-4" :id="'name-label'+story.id" :label="$t('Campaign name')" :auto-disable="false"
                            v-model:value="name" @update:value="changeName"/>
                <validation-errors class="mt-4" :response="errors"/>
            </div>
        </template>
    </modal>
</template>

<script>
import StoryRepository from "../../apiRepositories/StoryRepository";

export default {
    data() {
        return {
            story: null,
            storyRepository: new StoryRepository,
            name: null,
            errors: null,
        }
    },
    mounted() {
        this.$listen('open-edit-campaign-modal', this.open);
    },
    methods: {
        changeName: _.debounce(async function () {
            const story = this.story;
            const name = this.name;
            this.errors = null;
            story.name = name;
            if (await this.storyRepository.update(story)) {
                // An earlier rename that failed meanwhile has put the stored name back
                story.name = name;
                this.$bus.$emit('load-campaign-data');
                return;
            }

            // The campaign list shows this story, and a retry sends the stored name.
            story.name = this.storyRepository.getStory(story.id)?.name ?? story.name;
            // A later rename shows its own result
            if (story === this.story && name === this.name) {
                this.errors = {message: window.app.$t('rename-campaign-failed')};
            }
        }, 500),
        async open(story) {
            this.story = story;
            this.errors = null;
            this.name = this.story.name;
            this.$refs['modal'].open();
        }
    }
}
</script>
