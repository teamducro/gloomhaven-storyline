<template>
    <modal ref="modal" :title="$t('share-modal.title')" @closed="reset">
        <template v-slot:content>
            <template v-if="story && story.is_shared">
                <p>{{ $t('share-campaign-link.not-allowed') }}</p>
            </template>
            <template v-else-if="links.length">
                <p>
                    <!-- The non-breaking space keeps the icon on the line of the last word. -->
                    {{ $t('share-campaign-link.1') }}&nbsp;<span class="share-link-info material-icons outlined align-middle text-base cursor-help" tabindex="0"
                          :aria-label="$t('share-campaign-link.2')">info</span>
                </p>

                <div v-if="shownLink" :key="shownLink.id" class="share-link my-6 text-center sm:text-left" :data-read-only="shownLink.read_only">
                    <h3 class="font-bold mb-2">
                        {{ shownLink.read_only ? $t('share-campaign-link.read-only-title') : $t('share-campaign-link.edit-title') }}
                    </h3>
                    <!-- Only the hash is stored, so an existing link is shown again by replacing it. -->
                    <div v-if="!shownLink.token" class="share-link-existing">
                        <p class="mb-3">{{ $t('share-campaign-link.existing') }}</p>
                        <div class="flex flex-wrap justify-center sm:justify-start gap-2">
                            <button type="button" class="share-link-replace mdc-button mdc-button--raised" :disabled="busy"
                                    @click="resetLink(shownLink, true)">
                                <span class="mdc-button__ripple"></span>
                                <span class="mdc-button__label">{{ $t('share-campaign-link.new-link') }}</span>
                            </button>
                            <button type="button" class="share-link-reset mdc-button" :disabled="busy"
                                    @click="confirmReset(shownLink)">
                                <span class="mdc-button__ripple"></span>
                                <span class="mdc-button__label">{{ $t('share-campaign-link.reset') }}</span>
                            </button>
                        </div>
                    </div>
                    <div v-else class="flex items-center flex-col sm:flex-row">
                        <img v-if="qrCodes[shownLink.token]" :src="qrCodes[shownLink.token]" class="qr-code bg-white rounded shrink-0"
                             width="160" height="160" alt="QR code">
                        <div class="w-full sm:w-auto sm:flex-1 min-w-0 mt-3 sm:mt-0 sm:ml-4">
                            <p class="share-link-url truncate mb-2">{{ shownLink.url() }}</p>
                            <div class="flex flex-wrap justify-center sm:justify-start gap-2">
                                <button type="button" v-clipboard:copy="shownLink.url()"
                                        class="share-link-copy mdc-button mdc-button--raised" :disabled="busy">
                                    <span class="mdc-button__ripple"></span>
                                    <span class="mdc-button__label">{{ $t('share-campaign-link.copy') }}</span>
                                </button>
                                <button type="button" class="share-link-reset mdc-button" :disabled="busy"
                                        @click="confirmReset(shownLink)">
                                    <span class="mdc-button__ripple"></span>
                                    <span class="mdc-button__label">{{ $t('share-campaign-link.reset') }}</span>
                                </button>
                            </div>
                            <share-icons class="mt-3 justify-center sm:justify-start"
                                         :url="shownLink.url()"
                                         :copy="false"
                                         :networks="['whatsapp', 'email', 'messages']"
                                         :description="$t('share-campaign-link.share-description')"
                            />
                        </div>
                    </div>
                </div>

                <checkbox-with-label
                    id="read-only"
                    :label="$t('share-campaign-link.read-only')"
                    :checked="showReadOnly"
                    :disabled="busy"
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

// The API returns a token only when it is created, so reopening the modal shows it until the page reloads.
const knownTokens = {};

export default {
    mixins: [Confirm],
    data() {
        return {
            story: null,
            links: [],
            qrCodes: {},
            showReadOnly: false,
            busy: false,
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
    watch: {
        // The copy button is re-rendered for the other link, so it needs its tooltip again.
        async shownLink() {
            await this.$nextTick();
            this.addCopyTippies();
        }
    },
    computed: {
        shownLink() {
            return this.links.find(link => link.read_only === this.showReadOnly);
        }
    },
    methods: {
        async open(story) {
            this.reset();
            this.story = story;
            this.$refs['modal'].open();

            // Only the owner gets links; the server refuses a shared campaign with a 403.
            if (story.is_shared) {
                return;
            }

            try {
                const links = await this.linkRepository.list(story);
                // Closed or opened for another campaign meanwhile; this is a stale response.
                if (this.story?.id !== story.id) {
                    return;
                }
                await this.setLinks(links);
            } catch {
                if (this.story?.id !== story.id) {
                    return;
                }
                this.$refs['modal'].close();
                this.fail();
            }
        },
        async toggleReadOnlyLink(id, checked) {
            if (!checked || this.links.some(link => link.read_only)) {
                this.showReadOnly = checked;
                return;
            }

            // Set first, so reverting on failure changes the checkbox's prop and unticks it
            this.showReadOnly = true;
            this.busy = true;
            const story = this.story;
            try {
                const link = await this.linkRepository.createReadOnly(story);
                if (this.story?.id !== story.id) {
                    return;
                }
                await this.setLinks([...this.links, link]);
            } catch {
                if (this.story?.id !== story.id) {
                    return;
                }
                this.showReadOnly = false;
                this.fail();
            } finally {
                this.busy = false;
            }
        },
        confirmReset(link) {
            this.confirm(
                this.$t('share-campaign-link.reset'),
                this.$t('share-campaign-link.reset-confirm'),
                () => this.resetLink(link)
            );
        },
        async resetLink(link, keepSessions = false) {
            this.busy = true;
            const story = this.story;
            try {
                const fresh = await this.linkRepository.reset(story, link, keepSessions);
                if (this.story?.id !== story.id) {
                    return;
                }
                await this.setLinks(this.links.map(l => l.id === fresh.id ? fresh : l));
                if (!keepSessions) {
                    this.$bus.$emit('toast', this.$t('share-campaign-link.reset-done'));
                }
            } catch {
                if (this.story?.id !== story.id) {
                    return;
                }
                this.fail();
            } finally {
                this.busy = false;
            }
        },
        async setLinks(links) {
            for (const link of links) {
                if (link.token) {
                    knownTokens[link.id] = link.token;
                } else {
                    link.token = knownTokens[link.id] ?? null;
                }
            }
            this.links = links;

            for (const link of links.filter(link => link.token)) {
                try {
                    this.qrCodes[link.token] ??= await QRCode.toDataURL(link.url(), {margin: 1, width: 320});
                } catch {
                    // The link still works without its QR code, so this is no API failure.
                }
            }

            await this.$nextTick();
            this.addCopyTippies();
        },
        fail() {
            this.$bus.$emit('toast', this.$t('share-campaign-link.failed'), false);
        },
        reset() {
            this.story = null;
            this.busy = false;
            this.links = [];
            this.showReadOnly = false;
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
            }).concat(tippy('.share-link-info', {content: this.$t('share-campaign-link.2')}));
        },
        destroyCopyTippies() {
            this.copyTippies.forEach(instance => instance.destroy());
            this.copyTippies = [];
        }
    }
}
</script>
