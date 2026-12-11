<template>
    <modal ref="modal" :title="$t('share-modal.title')" @closed="reset">
        <template v-slot:content>
            <template v-if="story && story.is_shared">
                <p>{{ $t('share-campaign-link.not-allowed') }}</p>
            </template>
            <template v-else-if="links.length">
                <p>{{ $t('share-campaign-link.1') }}</p>
                <p class="mt-2 text-sm">{{ $t('share-campaign-link.2') }}</p>

                <div v-for="link in links" :key="link.id" class="share-link my-6" :data-read-only="link.read_only">
                    <h3 class="font-bold">
                        {{ link.read_only ? $t('share-campaign-link.read-only-title') : $t('share-campaign-link.edit-title') }}
                    </h3>
                    <div class="flex items-center flex-col sm:flex-row">
                        <img v-if="qrCodes[link.token]" :src="qrCodes[link.token]" class="qr-code bg-white rounded"
                             width="160" height="160" alt="QR code">
                        <div class="sm:ml-4 min-w-0">
                            <input type="text" readonly :value="link.url()" class="share-link-url w-full bg-transparent">
                            <div class="flex">
                                <button type="button" v-clipboard:copy="link.url()"
                                        class="share-link-copy mdc-button mdc-button--raised mr-2">
                                    <span class="mdc-button__ripple"></span>
                                    <span class="mdc-button__label">{{ $t('share-campaign-link.copy') }}</span>
                                </button>
                                <button type="button" class="share-link-reset mdc-button" @click="confirmReset(link)">
                                    <span class="mdc-button__ripple"></span>
                                    <span class="mdc-button__label">{{ $t('share-campaign-link.reset') }}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                    <share-icons v-if="!link.read_only"
                                 class="mt-2"
                                 :url="link.url()"
                                 :networks="['whatsapp', 'email']"
                                 :description="$t('share-campaign-link.share-description')"
                    />
                </div>

                <checkbox-with-label
                    id="read-only"
                    :label="$t('share-campaign-link.create-read-only')"
                    :checked="hasReadOnlyLink"
                    @change="toggleReadOnlyLink"></checkbox-with-label>
            </template>
        </template>
    </modal>
</template>

<script>
import tippy from 'tippy.js';
import QRCode from 'qrcode';
import StoryLinkRepository from "../../apiRepositories/StoryLinkRepository";
import Confirm from "../../mixins/Confirm";

export default {
    mixins: [Confirm],
    data() {
        return {
            story: null,
            links: [],
            qrCodes: {},
            hasReadOnlyLink: false,
            copyTippies: [],
            linkRepository: new StoryLinkRepository
        }
    },
    mounted() {
        this.$listen('open-share-campaign-link-modal', this.open);
    },
    unmounted() {
        this.destroyCopyTippies();
    },
    methods: {
        async open(story) {
            this.reset();
            this.story = story;
            this.$refs['modal'].open();

            // Only the owner gets links; the server refuses a shared campaign with a 401.
            if (story.is_shared) {
                return;
            }

            try {
                await this.setLinks(await this.linkRepository.all(story));
            } catch {
                this.$refs['modal'].close();
                this.fail();
            }
        },
        async toggleReadOnlyLink(id, checked) {
            if (checked) {
                return this.createReadOnlyLink();
            }

            // Stay ticked until confirmed; cancelling the confirm needs no handling then.
            this.hasReadOnlyLink = false;
            await this.$nextTick();
            this.hasReadOnlyLink = true;
            this.confirm(
                this.$t('share-campaign-link.remove-read-only'),
                this.$t('share-campaign-link.remove-read-only-confirm'),
                () => this.removeReadOnlyLink()
            );
        },
        async createReadOnlyLink() {
            // Set first, so reverting on failure changes the checkbox's prop and unticks it
            this.hasReadOnlyLink = true;
            try {
                await this.setLinks([...this.links, await this.linkRepository.createReadOnly(this.story)]);
            } catch {
                this.hasReadOnlyLink = false;
                this.fail();
            }
        },
        async removeReadOnlyLink() {
            try {
                await this.linkRepository.remove(this.story, this.links.find(link => link.read_only));
                await this.setLinks(this.links.filter(link => !link.read_only));
            } catch {
                this.fail();
            }
        },
        confirmReset(link) {
            this.confirm(
                this.$t('share-campaign-link.reset'),
                this.$t('share-campaign-link.reset-confirm'),
                () => this.resetLink(link)
            );
        },
        async resetLink(link) {
            try {
                const fresh = await this.linkRepository.reset(this.story, link);
                await this.setLinks(this.links.map(l => l.id === fresh.id ? fresh : l));
                this.$bus.$emit('toast', this.$t('share-campaign-link.reset-done'));
            } catch {
                this.fail();
            }
        },
        async setLinks(links) {
            this.links = links;
            this.hasReadOnlyLink = links.some(link => link.read_only);

            for (const link of links) {
                this.qrCodes[link.token] ??= await QRCode.toDataURL(link.url(), {margin: 1, width: 320});
            }

            await this.$nextTick();
            this.addCopyTippies();
        },
        fail() {
            this.$bus.$emit('toast', this.$t('share-campaign-link.failed'));
        },
        reset() {
            this.story = null;
            this.links = [];
            this.qrCodes = {};
            this.destroyCopyTippies();
        },
        addCopyTippies() {
            this.destroyCopyTippies();
            this.copyTippies = tippy('.share-link-copy', {
                trigger: 'click',
                content: this.$t('Copied'),
                onShown(tippy) {
                    setTimeout(() => {
                        tippy.hide();
                    }, 1500);
                }
            });
        },
        destroyCopyTippies() {
            this.copyTippies.forEach(instance => instance.destroy());
            this.copyTippies = [];
        }
    }
}
</script>
