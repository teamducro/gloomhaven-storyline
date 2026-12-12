<template>
    <div id="copy"
         class="bg-dark-gray2-75 p-4 rounded-lg m-auto mt-8 w-full max-w-3xl">
        <h1 class="text-2xl sm:text-3xl mb-4 text-center md:text-left flex items-center">
            <i class="material-icons mr-4" aria-hidden="true">content_copy</i>
            {{ $t('transfer.title') }}
        </h1>

        <p class="text-base">
            {{ $t('transfer.text') }}
        </p>

        <alert v-if="campaignId && !hasMultipleStories" type="warning">
            {{ $t('transfer.warning.text') }}<br>
            <router-link to="/campaigns" class="link">{{ $t('Please consider purchasing a license') }}.</router-link>
            <div class="mt-2">{{ $t('Alternatively you may') }}
                <a @click.stop="$bus.$emit('open-share-modal')" class="link">{{ $t('share') }}</a>
                {{ $t('a campaign link') }}.
            </div>
        </alert>

        <alert v-if="campaignId && appData.read_only" type="warning">
            {{ $t('transfer.warning.read-only') }}
        </alert>

        <template v-if="canTransfer">
            <div class="mt-4 flex flex-col md:flex-row md:items-center w-full">
                <div class="my-4 md:mr-4 md:my-0">
                    <campaign-switch ref="campaign-switch" :with-transparency="false"></campaign-switch>
                </div>
                <span class="material-icons">forward</span>
                <div class="mt-4 md:mx-4 md:mt-1">
                    <material-select class="copy-switch" :label="$t('Transfer to')" :options="targets"
                                     v-model="target">
                        <template #after="{option}">
                            <span class="ml-4 mt-1" :class="option.value === 'local' ? 'cloud-off' : 'cloud-on'"></span>
                        </template>
                    </material-select>
                </div>
                <div>
                    <button @click.stop="transfer" type="button" class="mt-4 mb-6 mdc-button mdc-button--raised">
                        <span class="mdc-button__ripple"></span>
                        <i class="material-icons mdc-button__icon" aria-hidden="true">content_copy</i>
                        <span class="mdc-button__label">{{ $t('Transfer') }}</span>
                    </button>
                </div>
            </div>
        </template>
    </div>
</template>

<script>
import StoryRepository from "../../../repositories/StoryRepository";

export default {
    inject: ['appData'],
    props: {},
    data() {
        return {
            stories: collect(),
            campaignId: null,
            story: null,
            target: '',
            hasMultipleStories: null,
            storyRepository: new StoryRepository,
        }
    },
    computed: {
        canTransfer() {
            return this.hasMultipleStories && !this.appData.read_only;
        },
        targets() {
            return [{value: 'local', label: this.$t('local')}]
                .concat(this.stories.items.map(story => ({value: story.campaignId, label: story.name})));
        },
    },
    mounted() {
        this.setStories();
        this.$listen('campaigns-changed', this.setStories);
    },
    methods: {
        async setStories() {
            this.story = this.storyRepository.current();
            this.campaignId = app.campaignId;
            this.stories = app.stories;
            this.hasMultipleStories = app.stories.count() > 0;

            await this.$nextTick();

            if (this.canTransfer) {
                this.$refs['campaign-switch'].applyData();
            }
        },
        async transfer() {
            if (this.target === '' || this.campaignId === this.target) {
                return;
            }

            this.$bus.$emit('open-transfer-modal', this.target);
        }
    }
}
</script>
