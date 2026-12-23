<template>
    <div v-if="sheet && hasBuildings" class="pt-12 pb-4 px-2 sm:px-4 md:px-8">
        <div class="relative bg-dark-gray2-75 p-4 rounded-lg m-auto mt-4 max-w-party">

            <sheet-tabs :game="sheet.game" active="buildings"/>
            <h1 class="mt-4 text-xl">{{ campaignName }}</h1>
            
            <buildings-section
                @enhancer-built="enableEnhancements"
                @change="store"/>

        </div>
    </div>
</template>

<script>
import CampaignPage from "../mixins/CampaignPage";
import GameData from "../services/GameData";

export default {
    mixins: [CampaignPage],
    data() {
        return {
            gameData: new GameData
        }
    },
    computed: {
        hasBuildings() {
            return !!this.gameData.buildings(this.appData.game)?.length;
        }
    },
    methods: {
        async render() {
            // Only Frosthaven has buildings; the page is unreachable from the menu for other games.
            if (!this.hasBuildings) {
                this.$router.replace('/party');
                return;
            }

            this.loading = true;

            this.sheet = this.sheetRepository.make(this.appData.game);
            this.campaignName = this.getCampaignName();

            await this.$nextTick();
            this.loading = false;
        },
        // Building the Enhancer unlocks enhancements.
        enableEnhancements() {
            this.sheet.enhancementsEnabled = true;
        },
    }
}
</script>
