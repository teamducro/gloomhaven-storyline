<template>
    <div class="text-left">
        <div v-if="showTrigger" class="contents" @click.prevent.stop="openPurchaseModal">
            <slot></slot>
        </div>
        <modal ref="choose-modal" :title="$t('Shared campaigns')">
            <template v-slot:content>
                <p class="mb-4">{{ $t('purchase.choose_text') }}</p>
                <table class="w-full">
                    <tr v-for="story in stories" :key="'choose-'+story.id" class="border-b border-white2-10">
                        <td class="py-2 pr-4">
                            <span class="font-title text-white2-87">{{ story.name }}</span>
                        </td>
                        <td class="py-2 pr-4 text-sm">
                            <span v-if="story.has_expired" class="text-red-400">{{ $t('Expired') }} {{ story.expires_at.format("ll") }}</span>
                            <span v-else class="text-white2-60">{{ $t('Expires') }} {{ story.expires_at.format("ll") }}</span>
                        </td>
                        <td class="py-2 text-right">
                            <mdc-button label-class="text-primary" type="button" @click.prevent="renewExisting(story)">{{ story.has_expired ? $t('Renew') : $t('Extend') }}</mdc-button>
                        </td>
                    </tr>
                </table>
            </template>
            <template v-slot:buttons>
                <mdc-button label-class="text-white2-75" type="button" class="mdc-dialog__button" data-mdc-dialog-action="no">{{ $t('Cancel') }}</mdc-button>
                <mdc-button label-class="text-primary" type="button" class="mdc-dialog__button" data-mdc-dialog-action="yes"
                            @click="purchaseNew">{{ $t('Buy new campaign') }}</mdc-button>
            </template>
        </modal>
        <modal ref="purchase-modal" :title="isRenew ? $t('Renew shared campaign') : $t('Buy shared campaign')">
            <template v-slot:content>
                <p>{{ isRenew ? $t('purchase.renew_text') : $t('purchase.new_text') }}</p>
                <table>
                    <tr v-for="(game) in gameData.purchasable()" :key="'game-'+game">
                        <td><checkbox group="purchasable-games"
                                      :id="idPrefix+game"
                                      :checked="games.includes(game)"
                                      :auto-disable="false"
                                      @change="(id, isChecked) => {changedGames(game, isChecked)}"></checkbox>
                        </td>
                        <td class="pr-2"><label :for="idPrefix+game">{{ $t(game) + (game === 'gh' ? ' ' + $t('purchase.editions') : '') }}</label></td>
                        <td class="whitespace-nowrap"><span class="font-title text-md text-white2-87">{{ price(1) }}</span> {{ $t('purchase.per_year') }}</td>
                    </tr>
                </table>

                <div class="flex items-center justify-between mt-4">
                    <number-field v-model:value="years" :min="1" :max="99" class="w-28" :auto-disable="false"
                                  :id="idPrefix+'years'" :label="$t('purchase.years')"/>
                    <span>{{ $t('purchase.total') }}: <span class="font-title text-md text-white2-87">{{ total }}</span></span>
                </div>

                <p class="mt-4 text-sm">{{ $t('purchase.following_free') }}: <span>{{ gameData.free().map(game => $t(game)).join(', ') }}</span></p>
            </template>
            <template v-slot:buttons>
                <mdc-button label-class="text-white2-75" type="button" class="mdc-dialog__button" data-mdc-dialog-action="no">{{ $t('Cancel') }}</mdc-button>
                <button type="button" class="mdc-button mdc-dialog__button" data-mdc-dialog-action="yes"
                        @click="purchase" :disabled="!games.length">
                    <span class="mdc-button__ripple"></span>
                    <span class="mdc-button__label text-primary" :class="!games.length ? 'opacity-50' : ''">{{ $t('Purchase') }}</span>
                </button>
            </template>
        </modal>
        <modal ref="expand-modal" :title="$t('purchase.expand_title.'+gameData.accessGame(expand))">
            <template v-slot:content>
                <p>{{ $t('purchase.expand_text.'+expand) }} {{ $t('purchase.expand_text.general') }}</p>
                <div class="flex items-center justify-between mt-4">
                    <number-field v-model:value="years" :min="1" :max="99" class="w-28" :auto-disable="false"
                                  :id="idPrefix+'expand-years'" :label="$t('purchase.years')"/>
                    <span>{{ $t('purchase.total') }}: <span class="font-title text-md text-white2-87">{{ total }}</span></span>
                </div>
                <p class="mt-4">{{ $t('purchase.local') }}</p>
            </template>
            <template v-slot:buttons>
                <mdc-button label-class="text-white2-75" type="button" class="mdc-dialog__button" data-mdc-dialog-action="no">{{ $t('Cancel') }}</mdc-button>
                <mdc-button label-class="text-white2-75" type="button" class="mdc-dialog__button" data-mdc-dialog-action="yes"
                            @click="local">{{ $t('purchase.Go to local') }}</mdc-button>
                <mdc-button label-class="text-primary" type="button" class="mdc-dialog__button" data-mdc-dialog-action="yes"
                            @click="purchaseExpand">{{ $t('Purchase') +' '+ $t(gameData.accessGame(expand)) }}</mdc-button>
            </template>
        </modal>
    </div>
</template>

<script>
import Helpers from "../../services/Helpers";
import CheckoutRepository from "../../apiRepositories/CheckoutRepository";
import GameData from "../../services/GameData";
import StoryRepository from "../../repositories/StoryRepository";
import ApiStoryRepository from "../../apiRepositories/StoryRepository";

export default {
    props: {
        storyId: {
            type: Number
        },
        showTrigger: {
            type: Boolean,
            default: true
        },
        preselect: {
            type: String,
            default: null
        }
    },
    computed: {
        isRenew() {
            return !!(this.selectedStoryId || this.storyId)
        },
        effectiveStoryId() {
            return this.selectedStoryId || this.storyId
        },
        total() {
            return this.price((this.expand ? 1 : this.games.length) * this.years)
        }
    },
    data() {
        return {
            // Several purchase components share a page, unique ids keep each label on its own checkbox
            idPrefix: `purchase-${this.$.uid}-`,
            games: [],
            years: 1,
            stories: [],
            expand: null,
            gameData: new GameData,
            purchasing: false,
            selectedStoryId: null,
            storyRepository: new StoryRepository,
            checkout: new CheckoutRepository
        }
    },
    methods: {
        price(quantity) {
            return '€' + (quantity * 4.99).toFixed(2).replace('.', ',')
        },
        openPurchaseModal() {
            this.years = 1
            this.selectedStoryId = null

            if (!this.storyId) {
                // Read from storage: the website has no app.stories.
                this.stories = (new ApiStoryRepository).getStories().filter(s => !s.is_shared && s.expires_at).all()
                if (this.stories.length > 0) {
                    this.$refs['choose-modal'].open()
                    return
                }
            }

            this.games = this.storyId ? this.storyRepository.find(this.storyId).games : []
            this.expand = null

            if (this.games.length === 0 && this.preselect) {
                this.games = [this.preselect]
            }

            this.$refs['purchase-modal'].open();
        },
        renewExisting(story) {
            this.selectedStoryId = story.id
            this.games = story.games || []
            this.expand = null
            this.$refs['choose-modal'].close()
            this.$refs['purchase-modal'].open()
        },
        purchaseNew() {
            this.selectedStoryId = null
            this.games = this.preselect ? [this.preselect] : []
            this.expand = null
            this.$refs['purchase-modal'].open()
        },
        openExpandModal(game) {
            this.years = 1
            this.games = []
            this.expand = game

            this.$refs['expand-modal'].open();
        },
        changedGames(game, isChacked) {
            if (isChacked && !this.games.includes(game)) {
                this.games.push(game)
            }
            else if (!isChacked && this.games.includes(game)) {
                this.games = this.games.filter(g => g !== game)
            }
        },
        async purchaseExpand() {
            this.games = [this.gameData.accessGame(this.expand)]
            await this.purchase()
        },
        async purchase() {
            if (this.purchasing || this.games.length === 0) {
                return;
            }
            this.purchasing = true;

            const response = await this.checkout.checkout(this.effectiveStoryId, this.games, this.years)
                .catch(e => {
                    this.error(_.escape(e.response?.data?.message || e.message));
                });

            if (response) {
                location.href = response.data.url;
            } else {
                this.purchasing = false;
            }
        },
        local() {
            this.$bus.$emit('campaign-selected', 'local');
            this.$bus.$emit('toast', `"${this.$t('local')}" selected!`);
            setTimeout(() => {
                this.$bus.$emit('game-selected', this.expand);
            }, 0);
        },
        error(message) {
            this.$bus.$emit('toast', message, false);
        }
    }
}
</script>
