<template>
    <modal ref="modal" :title="$t('share-modal.title')" @closed="clearTimer">
        <template v-slot:content>
            <template v-if="story && story.is_shared">
                <p>{{ $t('share-campaign-code.not-allowed') }}</p>
            </template>
            <template v-else-if="code && progress">
                <p>{{ $t('share-campaign-code.1') }}</p>
                <div class="flex items-center flex-col my-6">
                    <a v-clipboard:copy="code.code" class="cursor-pointer copied">
                        <countdown :label="code.code" :percentage="progress.percentage"></countdown>
                    </a>
                    <span>{{ $t('share-campaign-code.2') }}: <span class="font-bold">{{ progress.time }}</span></span>
                    <span class="text-sm">{{ $t('share-campaign-code.3') }}</span>
                </div>

                <checkbox-with-label
                    id="read-only"
                    :label="$t('Read only mode')"
                    :checked="code.read_only"
                    @change="updateReadOnly"></checkbox-with-label>
                <p class="mb-8">
                    {{ $t('share-campaign-code.4') }}
                </p>

                <share-icons v-if="url"
                             :url="url"
                             :networks="['whatsapp', 'email']"
                             :description="'Your campaign code: ' + code.code + ' (valid until: ' + progress.time+')'"
                />
            </template>
        </template>
    </modal>
</template>

<script>
import tippy from 'tippy.js';
import StoryCodeRepository from "../../apiRepositories/StoryCodeRepository";

export default {
    inject: ['appData'],
    data() {
        return {
            url: '',
            story: null,
            code: null,
            progress: null,
            timer: null,
            copyTippy: null,
            codeRepository: new StoryCodeRepository
        }
    },
    mounted() {
        this.$listen('open-share-campaign-code-modal', this.open);
    },
    unmounted() {
        this.clearTimer();
    },
    methods: {
        async open(story) {
            this.story = story;
            this.code = null;
            this.progress = null;
            this.url = '';
            this.$refs['modal'].open();

            // Only the owner gets a code; the server refuses a shared campaign with a 401.
            if (story.is_shared) {
                return;
            }

            try {
                await this.fetchCode();
            } catch {
                this.closeWithError();
                return;
            }

            this.setUrl();
            this.setTimer();
            this.addCopyTippy();
        },
        async fetchCode() {
            this.code = await this.codeRepository.find(this.story);
            this.updatePercentage();
        },
        async updateReadOnly(id, checked) {
            // Set first, so reverting on failure changes the checkbox's prop and unticks it
            this.code.read_only = checked;
            try {
                this.code = await this.codeRepository.update(this.story, checked);
            } catch {
                this.code.read_only = !checked;
                this.$bus.$emit('toast', this.$t('share-campaign-code.failed'));
            }
        },
        updatePercentage() {
            if (this.code) {
                this.progress = this.code.expirationProgress();
                if (this.progress.percentage === 0) {
                    this.fetchCode().catch(this.closeWithError);
                }
            }
        },
        closeWithError() {
            this.clearTimer();
            this.$refs['modal'].close();
            this.$bus.$emit('toast', this.$t('share-campaign-code.failed'));
        },
        addCopyTippy() {
            if (this.copyTippy) {
                return;
            }

            this.copyTippy = tippy('.copied', {
                trigger: 'click',
                content: this.$t('Copied'),
                onShown(tippy) {
                    setTimeout(() => {
                        tippy.hide();
                    }, 1500);
                }
            });
        },
        setTimer() {
            this.clearTimer();
            this.timer = setInterval(this.updatePercentage, 1000 * 60);
        },
        clearTimer() {
            if (this.timer) {
                clearInterval(this.timer);
            }
        },
        setUrl() {
            const url = import.meta.env.MIX_APP_URL;
            const query = new URLSearchParams({
                code: this.code.code,
                to_page: location.hash.replace('#/', ''),
                game: this.appData.game
            }).toString();

            this.url = `${url}/?${query}#/campaigns`;
        }
    }
}
</script>
