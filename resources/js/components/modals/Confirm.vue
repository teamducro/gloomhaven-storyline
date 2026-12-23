<template>
    <modal ref="modal" :title="title || $t('Confirm')">
        <template v-slot:content>
            <p v-if="message">{{ message }}</p>
            <p v-if="note">{{ note }}</p>
        </template>
        <template v-slot:buttons>
            <mdc-button type="button" class="mdc-dialog__button" data-mdc-dialog-action="no">{{ $t('Cancel') }}</mdc-button>
            <mdc-button type="button" class="mdc-dialog__button" data-mdc-dialog-action="yes"
                        @click="confirm">{{ confirmLabel || $t('Confirm') }}</mdc-button>
        </template>
    </modal>
</template>

<script>
export default {
    data() {
        return {
            title: null,
            message: null,
            callback: null,
            note: null,
            confirmLabel: null,
        }
    },
    mounted() {
        this.$listen('open-confirm', this.open);
    },
    methods: {
        open(data) {
            this.title = data.title || null;
            this.message = data.message || null;
            this.note = data.note || null;
            this.callback = data.callback;
            this.confirmLabel = data.confirmLabel || null;

            this.$refs['modal'].open();
        },

        confirm() {
            this.$refs['modal'].close();
            this.callback();
        }
    }
}
</script>
