<template xmlns="http://www.w3.org/1999/html">
    <div v-cloak>
        <button type="button" @click="toggle"
                class="mdc-icon-button material-icons mdc-button--raised fixed left-0 top-area-inset-top mt-1 p-2 mt-2 ml-2 z-5 bg-dark-gray2-75! rounded-full">
            menu
        </button>

        <aside ref="menu" class="mdc-drawer mdc-drawer--modal">
            <div class="mdc-drawer__header" style="min-height: 0;">
                <a href="/">
                    <webp class="w-3/4 mt-4" :alt="$t(game)" :src="'/img/logos/'+game+'.png'"/>
                </a>
            </div>
            <div class="mdc-drawer__content">
                <div class="mdc-deprecated-list-group">
                    <ul class="mdc-deprecated-list">
                        <drawer-item to="/campaigns" icon="supervisor_account" @click="toggle">
                            {{ $t('Campaigns') }}
                            <span v-if="!user" class="ml-2 text-gold font-bold">{{ $t('Pro') }}</span>
                        </drawer-item>

                        <li role="separator" class="mdc-deprecated-list-divider my-2!"></li>

                        <drawer-item to="/story" @click="toggle">
                            <template #icon>
                                <inline-svg src="icons/story" class="mdc-deprecated-list-item__graphic" aria-hidden="true"/>
                            </template>
                            {{ $t('Storyline') }}
                        </drawer-item>

                        <drawer-item v-if="hasMap" to="/map" icon="map" @click="toggle">{{ $t('Map') }}</drawer-item>

                        <drawer-item to="/scenarios" icon="list" @click="toggle">{{ $t('Scenario list') }}</drawer-item>

                        <drawer-item v-if="hasSummaries" to="/summaries" icon="menu_book" @click="toggle">{{ $t('Story summaries') }}</drawer-item>

                        <drawer-item to="/diary" icon="history_edu" @click="toggle">{{ $t('diary.title') }}</drawer-item>

                        <li @click="toggle">
                            <router-link to="/achievements" class="mdc-deprecated-list-item"
                                         active-class="mdc-deprecated-list-item--activated">
                                <span class="mdc-deprecated-list-item__ripple"></span>
                                <inline-svg style="width: 16px" src="icons/achievements"
                                            class="mdc-deprecated-list-item__graphic ml-1"
                                            aria-hidden="true"/>
                                <span class="mdc-deprecated-list-item__text pl-1">{{ $t('Achievements') }}</span>
                            </router-link>
                        </li>

                        <drawer-item to="/party" icon="assignment" @click="toggle">{{ $t(gameData.sheetLabel(game)) }}</drawer-item>

                        <drawer-item to="/characters" icon="person" @click="toggle">{{ $t('Character sheet') }}</drawer-item>

                        <drawer-item to="/items" @click="toggle">
                            <template #icon>
                                <i class="material-icons mdc-deprecated-list-item__graphic transform rotate-180"
                                   aria-hidden="true">style</i>
                            </template>
                            {{ $t('Items') }}
                        </drawer-item>

                        <drawer-item v-if="hasBuildings" to="/buildings" icon="home" @click="toggle">{{ $t('Buildings') }}</drawer-item>

                        <li role="separator" class="mdc-deprecated-list-divider my-2!"></li>
                    </ul>
                </div>
                <div class="mdc-deprecated-list-group">
                    <ul>
                        <li>
                            <a class="mdc-deprecated-list-item"
                               @click="shareCurrentStory">
                                <span class="mdc-deprecated-list-item__ripple"></span>
                                <i class="material-icons mdc-deprecated-list-item__graphic" aria-hidden="true">share</i>
                                <span class="mdc-deprecated-list-item__text">{{ $t('Share') }}</span>
                            </a>
                        </li>

                        <li role="separator" class="mdc-deprecated-list-divider my-2!"></li>
                    </ul>
                </div>

                <div class="mdc-deprecated-list-group">
                    <ul>
                        <li role="separator" class="mdc-deprecated-list-divider my-2!"></li>

                        <drawer-item to="/info" icon="info" @click="toggle">{{ $t('Info') }}</drawer-item>

                        <drawer-item to="/settings" icon="settings" @click="toggle">{{ $t('Settings') }}</drawer-item>

                        <li role="separator" class="mdc-deprecated-list-divider my-2!"></li>

                    </ul>
                </div>

                <div v-if="showCampaignSwitch" class="m-2" style="width: calc(100% - 1em);">
                    <campaign-switch ref="campaign-switch"></campaign-switch>
                </div>
                <div class="m-2" style="width: calc(100% - 1em);">
                    <game-switch></game-switch>
                </div>

                <div class="mdc-deprecated-list-group">
                    <ul>
                        <li v-if="!loggedIn" class="py-4 pl-4 flex" @click="toggle">
                            <become-patron-button transparent></become-patron-button>
                        </li>

                        <li v-if="!loggedIn" class="py-4 pl-4 w-full" @click="toggle">
                            <donate></donate>
                        </li>
                    </ul>
                </div>
            </div>
        </aside>

        <div class="mdc-drawer-scrim"></div>

        <div class="mdc-drawer-app-content w-full">
            <slot name="content"></slot>
        </div>
    </div>
</template>

<script>
import {MDCDrawer} from "@material/drawer/component";
import Helpers from "../../services/Helpers";
import StoryRepository from "../../repositories/StoryRepository";
import GameData from "../../services/GameData";

export default {
    computed: {
        game() {
            return this.appData.game;
        },
        hasMap() {
            return this.gameData.map(this.game) !== null;
        },
        hasBuildings() {
            return !!this.gameData.buildings(this.game)?.length;
        },
        hasSummaries() {
            return !!this.gameData.quests(this.game).length;
        }
    },
    inject: ['appData'],
    data() {
        return {
            drawer: null,
            user: null,
            loggedIn: Helpers.loggedIn(),
            showCampaignSwitch: false,
            gameData: new GameData(),
            storyRepository: new StoryRepository
        }
    },
    mounted() {
        this.drawer = MDCDrawer.attachTo(this.$refs['menu']);
        this.$listen('campaigns-changed', this.setUser);
    },
    methods: {
        toggle() {
            this.drawer.open = !this.drawer.open;
            // load campaign options
            if (this.drawer.open && this.showCampaignSwitch) {
                this.$refs['campaign-switch'].applyData();
            }
        },
        setUser() {
            this.user = app.user;

            if (this.user && this.shouldOpenShare()) {
                this.shareCurrentStory();
                Helpers.removeQueryString();
            }

            this.showCampaignSwitch = app.stories.count() > 0;
        },
        shouldOpenShare() {
            return location.search.includes('share');
        },
        shareCurrentStory() {
            if (app.campaignId === 'local') {
                this.$bus.$emit('open-share-modal');
            } else {
                this.$bus.$emit('open-share-campaign-link-modal', this.storyRepository.current());
            }
        }
    }
}
</script>

<style scoped lang="scss">
.mdc-drawer__content {
    overflow-x: hidden;
}
</style>
