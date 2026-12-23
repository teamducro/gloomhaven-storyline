<template>
    <modal ref="modal" :title="$t('Remove')">
        <template v-slot:content>
            <p>{{ $t('reset.text') }}</p>
            <p v-if="loggedIn && current">
                {{ $t('reset.shared', {name: current.name}) }}
            </p>
        </template>
        <template v-slot:buttons>
            <mdc-button type="button" class="mdc-dialog__button" data-mdc-dialog-action="no">{{ $t('Cancel') }}</mdc-button>
            <mdc-button label-class="text-red-700" type="button" class="mdc-dialog__button" data-mdc-dialog-action="yes"
                        @click="reset">{{ $t('Clear all') }}</mdc-button>
        </template>
    </modal>
</template>

<script>
import Reseter from "../../services/Reseter";
import Helpers from "../../services/Helpers";
import StoryRepository from "../../repositories/StoryRepository";

export default {
    data() {
        return {
            resetService: new Reseter,
            loggedIn: Helpers.loggedIn(),
            storyRepository: new StoryRepository,
            current: null,
        }
    },
    mounted() {
        this.$listen('open-reset-modal', this.open);
    },
    methods: {
        open() {
            this.current = this.storyRepository.current();
            this.$refs['modal'].open();
        },
        async reset() {
            const campaignId = this.current ? this.current.campaignId : 'local';
            await this.resetService.reset(campaignId);
            await this.$nextTick();
            this.$bus.$emit('campaigns-changed');
        }
    }
}
</script>
