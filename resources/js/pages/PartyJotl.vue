<template>
    <div v-if="sheet" class="pt-12 pb-4 px-2 sm:px-4 md:px-8">
        <div id="party" class="relative bg-dark-gray2-75 p-4 rounded-lg m-auto mt-4 max-w-party">

            <sheet-tabs :game="sheet.game" active="party"/>
            <h1 class="mt-4 text-xl">{{ campaignName }}</h1>

            <div class="lg:flex">
                <event-deck
                    id="city-events"
                    :title="$t('City Event Decks')"
                    :label="$t('Add city events')"
                    v-model:items="sheet.city"
                    @change="store"
                    @view="(item) => openCard(item, 'C')"
                    @draw="(items) => draw(items, 'C')"
                    ref="city-events"
                />
            </div>

            <sheet-log :sheet="sheet" :is-local-campaign="isLocalCampaign" @change="store"/>

            <div class="w-full mt-8">
                <unlock-characters :sheet="sheet"></unlock-characters>
            </div>

        </div>
    </div>
</template>

<script>
import PartyGh from "./PartyGh";

export default {
    extends: PartyGh
}
</script>
