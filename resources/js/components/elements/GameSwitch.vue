<template>
    <div>
        <material-select class="game-switch" :class="{'with-transparency': withTransparency}"
                         :hint="$t('Selected Game')" :options="options"
                         :model-value="current || ''" @update:model-value="selected">
            <template #selected>{{ current ? $t(current) : $t('gh') }}</template>
        </material-select>
        <purchase v-if="story" ref="purchase"
                  :story-id="story.id" :showTrigger="false"></purchase>
    </div>
</template>

<script>

import GameData from "../../services/GameData"
import StoryRepository from "../../repositories/StoryRepository"
import SheetRepository from "../../repositories/SheetRepository"
import {Game} from "../../models/Game"

export default {
    inject: ['appData'],
    props: {
        withTransparency: {
            type: Boolean,
            default: true
        }
    },
    data() {
        return {
            current: null,
            story: null,
            games: [],
            storyRepository: new StoryRepository,
            sheetRepository: new SheetRepository,
            gameData: new GameData
        }
    },
    computed: {
        options() {
            return this.games.map(code => ({value: code, label: this.$t(code), class: code}))
        },
    },
    mounted() {
        this.$listen('campaigns-changed', this.setCurrent)
        this.$listen('game-selected', this.setSelected)
        this.$listen('enabled-games-changed', this.setGames)
    },
    methods: {
        open() {
            document.querySelector('.game-switch .mdc-select__anchor').click()
        },
        setCurrent() {
            this.setGames()
            this.current = this.appData.game
            this.story = this.storyRepository.current()

            if (this.isNotAvailable(this.current)) {
                this.current = this.story.games[0]
                this.$bus.$emit('game-selected', this.current)
            }
        },
        setGames(enabledGames) {
            enabledGames = enabledGames || app.enabledGames
            const hidden = [...this.gameData.crossover(), this.sheetRepository.gloomhavenGame() === Game.gh2 ? Game.gh : Game.gh2]
            // gh2 is played in the gh slot, turning off gh hides both editions
            if (!enabledGames.includes(Game.gh)) {
                hidden.push(Game.gh2)
            }
            this.games = enabledGames.filter(code => !hidden.includes(code))
        },
        isNotAvailable(code) {
            const accessGame = this.gameData.accessGame(code)
            return this.story && this.gameData.purchasable().includes(accessGame) && !this.story?.games?.includes(accessGame)
        },
        selected(code) {
            // The game is not purchased yet; current stays, so the select keeps showing it
            if (this.isNotAvailable(code)) {
                this.$refs.purchase.openExpandModal(code)
            }

            else if (this.current !== code) {
                this.$bus.$emit('game-selected', code)
            }
        },
        setSelected(code) {
            this.current = code
        }
    }
}
</script>
