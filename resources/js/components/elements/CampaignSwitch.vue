<template>
    <material-select class="campaign-switch" :class="{'with-transparency': withTransparency}"
                     :hint="$t('Selected Campaign')" :options="options"
                     :model-value="campaignId" @update:model-value="selected">
        <template #selected>{{ current === 'local' ? $t('local') : current }}</template>
        <template #after="{option}">
            <span class="ml-4 mt-1" :class="option.cloud"></span>
        </template>
    </material-select>
</template>

<script>
import StoryRepository from "../../repositories/StoryRepository";

export default {
    props: {
        withTransparency: {
            type: Boolean,
            default: true
        }
    },
    data() {
        return {
            stories: collect(),
            campaignId: 'local',
            current: 'local',
            storyRepository: new StoryRepository
        }
    },
    computed: {
        options() {
            return [{value: 'local', label: this.$t('local'), cloud: 'cloud-off'}]
                .concat(this.stories.items.map(story => ({
                    value: story.campaignId,
                    label: story.name,
                    cloud: story.has_expired ? 'cloud-off' : 'cloud-on',
                })));
        },
    },
    mounted() {
        this.$listen('campaigns-changed', this.applyData);
    },
    methods: {
        open() {
            document.querySelector('.campaign-switch .mdc-select__anchor').click();
        },
        applyData() {
            this.campaignId = app.campaignId;
            this.stories = app.stories;
            const story = this.storyRepository.current()
            this.current = story?.name ?? 'local';
        },
        selected(campaignId) {
            this.campaignId = campaignId;
            this.current = campaignId === 'local' ? 'local' : this.storyRepository.find(campaignId).name;
            this.$bus.$emit('campaign-selected', campaignId);

            let name = (campaignId === 'local')
                ? this.$t('local')
                : this.storyRepository.find(campaignId).name;

            this.$bus.$emit('toast', `"${_.escape(name)}" selected!`);
        }
    }
}
</script>
