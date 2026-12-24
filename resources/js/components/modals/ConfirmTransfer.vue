<template>
    <modal ref="modal" :title="$t('Transfer')">
        <template v-slot:content>
            <p>{{ $t('transfer.confirm', {from: fromName, to: toName}) }}</p>
        </template>
        <template v-slot:buttons>
            <mdc-button type="button" class="mdc-dialog__button" data-mdc-dialog-action="no">{{ $t('Cancel') }}</mdc-button>
            <mdc-button label-class="text-red-700" type="button" class="mdc-dialog__button" data-mdc-dialog-action="yes"
                        @click="transfer">{{ $t('Transfer') }}</mdc-button>
        </template>
    </modal>
</template>

<script>
import Transferor from "../../services/Transferor";
import StoryRepository from "../../repositories/StoryRepository";

export default {
    data() {
        return {
            story: null,
            fromName: null,
            toName: null,
            storyRepository: new StoryRepository,
            transferService: new Transferor,
        }
    },
    mounted() {
        this.$listen('open-transfer-modal', this.open);
    },
    methods: {
        open(value) {
            this.fromName = app.campaignId === 'local'
                ? this.$t('local')
                : this.storyRepository.current().name;
            this.story = null;

            if (value === 'local') {
                this.toName = this.$t('local');
            } else {
                this.story = this.storyRepository.find(value)
                this.toName = this.story.name;
            }

            this.$refs['modal'].open();
        },
        async transfer() {
            await this.transferService.transfer(this.story);

            this.$bus.$emit('load-campaign-data');
        }
    }
}
</script>
