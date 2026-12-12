<template>
    <div id="games-enabled"
         class="bg-dark-gray2-75 p-4 rounded-lg m-auto mt-8 w-full max-w-3xl">
        <h1 class="text-2xl sm:text-3xl mb-4 text-center md:text-left flex items-center">
            <i class="material-icons mr-4" aria-hidden="true">apps</i>
            {{ $t('games-enabled.title') }}
        </h1>

        <p class="text-base">
            {{ $t('games-enabled.text') }}
        </p>

        <ul :key="listKey">
            <li v-for="code in games.filter(code => code !== Game.gh2 && !packs.includes(code))" :key="code">
                <checkbox-with-label :id="code+'-enabled'"
                                     :label="$t(code)"
                                     v-model:checked="enabled[code]"
                                     :disabled="disabled[code]"
                                     :auto-disable="false"
                                     @change="toggle(code)"/>
                <div v-if="code === Game.gh && enabled[Game.gh]" id="gloomhaven-edition" class="ml-10 mb-2">
                    <radio v-for="edition in [Game.gh, Game.gh2]"
                           :key="edition"
                           :id="edition + '-edition'"
                           group="gloomhaven-edition"
                           :label="$t(edition)"
                           :checked="currentEdition === edition"
                           @changed="selectEdition(edition)"/>
                    <checkbox-with-label id="both-editions"
                                         :label="$t('games-enabled.both-editions')"
                                         v-model:checked="bothEditions"
                                         :auto-disable="false"
                                         @change="toggleBothEditions"/>
                    <p class="text-sm text-gray-400">
                        {{ $t('games-enabled.edition-note', {name: campaignName}) }}
                    </p>
                </div>
            </li>
        </ul>

        <h2 class="text-xl mt-4 mb-2">{{ $t('games-enabled.packs') }}</h2>
        <ul :key="listKey + '-packs'" id="packs-enabled">
            <li v-for="code in packs" :key="code">
                <checkbox-with-label :id="code+'-enabled'"
                                     :label="$t(code)"
                                     v-model:checked="enabled[code]"
                                     :auto-disable="false"
                                     @change="toggle(code)"/>
            </li>
        </ul>
    </div>
</template>

<script>

import GameData from "../../../services/GameData";
import deviceSettings from "../../../services/DeviceSettings";

import md5 from 'js-md5';
import {Game} from "../../../models/Game";
import {announceEnabledGames, enabledGamesMap} from "../../../services/app/getEnabledGames";
import Sheet from "../../../models/Sheet";
import SheetRepository from "../../../repositories/SheetRepository";
import GetCampaignName from "../../../services/GetCampaignName";

export default {
    mixins: [GetCampaignName],
    data() {
        return {
            games: [],
            packs: new GameData().crossover(),
            enabled: {},
            disabled: {},
            listKey: '',
            currentEdition: null,
            bothEditions: false,
            campaignName: '',
            sheetRepository: new SheetRepository,
        }
    },
    computed: {
        Game() {
            return Game
        }
    },
    beforeMount() {
        this.init();
    },
    mounted() {
        this.setEdition();
        this.$listen('campaigns-changed', this.setEdition);
    },
    methods: {
        init() {
            this.games = new GameData().games();
            Object.assign(this.enabled, enabledGamesMap());
            this.games.forEach(code => this.disabled[code] = false);
            this.checkDisabled();
        },
        toggle(code) {
            this.store();
            // Crossover content is merged in when campaign data is fetched
            if (new GameData().crossover().includes(code)) {
                app.campaignsChanged();
            }
        },
        store() {
            deviceSettings.gamesEnabled.set(this.enabled);
            announceEnabledGames(this.enabled);
            this.checkDisabled();
        },
        // gh and gh2 are separate games, the campaign picks which one is played as Gloomhaven
        selectEdition(game) {
            const sheet = new Sheet({game: Game.gh});
            sheet.edition = game === Game.gh2 ? 2 : 1;
            sheet.store();
            // Older clients drop `edition` from the gh sheet but never write the gh2 sheet, so migrateSheets restores it from this copy
            if (app.campaignData['sheet-gh2']) {
                const gh2Sheet = new Sheet({game: Game.gh2});
                gh2Sheet.edition = sheet.edition;
                gh2Sheet.store();
            }

            if ([Game.gh, Game.gh2].includes(app.game)) {
                this.$bus.$emit('game-selected', game);
            } else {
                this.$bus.$emit('campaign-selected', app.campaignId);
            }
        },
        toggleBothEditions() {
            const sheet = new Sheet({game: Game.gh});
            sheet.bothEditions = this.bothEditions;
            sheet.store();
            this.$bus.$emit('campaign-selected', app.campaignId);
        },
        setEdition() {
            this.currentEdition = this.sheetRepository.gloomhavenGame();
            this.bothEditions = !!this.sheetRepository.data(Game.gh)?.bothEditions;
            this.campaignName = this.getCampaignName();
            // Loading a campaign may enable gh2, re-read so store() doesn't overwrite it
            this.init();
        },
        checkDisabled() {
            const enabled = collect(this.enabled).filter(v => v);
            if (enabled.count() === 1) {
                this.disabled[enabled.keys().first()] = true;
            } else {
                Object.keys(this.disabled)
                    .forEach((code) => this.disabled[code] = false);
            }
            // The current game is always disabled, gh2 is played in the gh slot and FC uses GH's items
            this.disabled[app.game] = true;
            if ([Game.gh2, Game.fc].includes(app.game)) {
                this.disabled[Game.gh] = true;
            }
            this.rerender();
        },
        rerender() {
            this.listKey = md5(JSON.stringify(this.disabled) + this.currentEdition);
        }
    }
}
</script>
