<template>
    <modal ref="modal" :title="$t('share-modal.title')">
        <template v-slot:content>
            <p class="mb-2">{{ $t('share-modal.1') }}</p>
            <p class="mb-8">
                <a ref="copy" v-clipboard:copy="url"
                   class="link">
                    {{ $t('share-modal.2') }}</a>
                {{ $t('share-modal.3') }}
            </p>

            <share-icons :url="url" :margin-center="true"/>
        </template>
    </modal>
</template>

<script>
    import ShareState from "../../services/ShareState";
    import CopyTooltip from "../../mixins/CopyTooltip";

    export default {
        mixins: [CopyTooltip],
        inject: ['appData'],
        data() {
            return {
                url: '',
                shareState: new ShareState,
                copyTippy: null
            }
        },
        mounted() {
            this.$listen('open-share-modal', this.open);
        },
        methods: {
            open() {
                const path = this.$route.path.split('/')[1];
                const game = this.appData.game;
                this.url = this.shareState.link('local', path, game);
                this.$refs['modal'].open();
                this.addCopyTippy();
            },
            addCopyTippy() {
                if (this.copyTippy) {
                    return;
                }

                this.copyTippy = this.copyTooltip(this.$refs['copy']);
            }
        }
    }
</script>
