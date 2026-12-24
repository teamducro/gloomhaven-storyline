<template>
    <div v-if="sheet" class="pt-12 pb-4 px-2 sm:px-4 md:px-8">
        <div id="party" class="relative bg-dark-gray2-75 p-4 rounded-lg m-auto mt-4 max-w-party">

            <sheet-tabs :game="sheet.game" active="party"/>
            <h1 class="mt-4 text-xl">{{ campaignName }}</h1>

            <calendar-section
                v-model:calendar="sheet.calendar"
                @change="store"
            />

            <div class="mt-4 flex flex-wrap">
                <div class="md:flex-1">
                    <div class="xs:grid xs:grid-cols-3">
                        <morale-section ref="morale" :sheet="sheet" :loading="loading" @change="store" />
                    </div>

                    <resources-section
                        ref="resources"
                        v-model:resources="sheet.resources"
                        :loading="loading"
                        @change="store"/>

                    <div class="mt-4 grid grid-cols-2 xs:grid-cols-3 gap-4">
                        <counter-section
                            ref="inspiration"
                            :title="$t('Inspiration')"
                            v-model:value="sheet.inspiration"
                            :loading="loading"
                            @change="store"/>

                        <counter-section
                            ref="total-defense"
                            :title="$t('Total Defense')"
                            v-model:value="sheet.totalDefense"
                            :loading="loading"
                            @change="store"/>

                        <soldiers-section
                            ref="soldiers"
                            :sheet="sheet"
                            :loading="loading"
                            @change="store"/>
                    </div>

                    <alchemy-section
                        class="lg:flex-1 text-white2-87"
                        :sheet="sheet"
                        @change="store"/>
                </div>

                <div class="mt-4 md:flex-1 flex flex-col">
                    <town-guard-perks v-model:checks="sheet.checks"
                                  v-model:perks="sheet.perks"
                                  :sheet="sheet"
                                  @change="store"/>

                    <town-guard-modifier-deck :perks="sheet.perks"
                                              :perkDescriptions="sheet.perkDescriptions"/>
                </div>
            </div>

            <prosperity-section
                ref="prosperity"
                :sheet="sheet"
                :loading="loading"
                v-model:prosperity="prosperity"
                @change="store"/>

            <checkbox-with-label
                id="toggle-season-events"
                class="mt-8"
                v-model:checked="showOtherSeasonEvents"
                :label="isSummer ? $t('Show winter events') : $t('Show summer events')"
            />

            <div class="lg:flex" v-if="isSummer || showOtherSeasonEvents">
                <event-deck
                    id="summer-outpost-events"
                    :title="$t('Summer Outpost Event Decks')"
                    :label="$t('Add summer outpost events')"
                    v-model:items="sheet.summerOutpost"
                    @change="store"
                    @view="(item) => openCard(item, 'SO')"
                    @draw="(items) => draw(items, 'SO')"
                    ref="summer-outpost-events"
                />
                <event-deck
                    id="summer-road-events"
                    :title="$t('Summer Road Event Decks')"
                    :label="$t('Add summer road events')"
                    v-model:items="sheet.summerRoad"
                    @change="store"
                    @view="(item) => openCard(item, 'SR')"
                    @draw="(items) => draw(items, 'SR')"
                    ref="summer-road-events"
                />
                <event-deck
                    v-if="boatBuilt && isSummer"
                    id="boat-events"
                    :title="$t('Boat Event Decks')"
                    :label="$t('Add boat events')"
                    v-model:items="sheet.boat"
                    @change="store"
                    @view="(item) => openCard(item, 'B')"
                    @draw="(items) => draw(items, 'B')"
                    ref="boat-events"
                />
            </div>

            <div class="lg:flex" v-if="!isSummer || showOtherSeasonEvents">
                <event-deck
                    id="winter-outpost-events"
                    :title="$t('Winter Outpost Event Decks')"
                    :label="$t('Add winter outpost events')"
                    v-model:items="sheet.winterOutpost"
                    @change="store"
                    @view="(item) => openCard(item, 'WO')"
                    @draw="(items) => draw(items, 'WO')"
                    ref="winter-outpost-events"
                />
                <event-deck
                    id="winter-road-events"
                    :title="$t('Winter Road Event Decks')"
                    :label="$t('Add winter road events')"
                    v-model:items="sheet.winterRoad"
                    @change="store"
                    @view="(item) => openCard(item, 'WR')"
                    @draw="(items) => draw(items, 'WR')"
                    ref="winter-road-events"
                />
                <event-deck
                    v-if="boatBuilt && !isSummer"
                    id="boat-events"
                    :title="$t('Boat Event Decks')"
                    :label="$t('Add boat events')"
                    v-model:items="sheet.boat"
                    @change="store"
                    @view="(item) => openCard(item, 'B')"
                    @draw="(items) => draw(items, 'B')"
                    ref="boat-events"
                />
            </div>

            <sheet-log :sheet="sheet" :is-local-campaign="isLocalCampaign" @change="store"/>

            <div class="w-full mt-8">
                <unlock-characters :sheet="sheet" :key="'b'+renderX"/>
            </div>

        </div>
    </div>
</template>

<script>
import PartyGh from "./PartyGh";
import OverlayRepository from "../repositories/OverlayRepository";

export default {
    extends: PartyGh,
    data() {
        return {
            showOtherSeasonEvents: false,
            overlayRepository: new OverlayRepository,
        }
    },
    computed: {
        isSummer() {
            return this.sheet?.isSummer();
        },
        boatBuilt() {
            return this.overlayRepository.find('A')?.present;
        }
    }
}
</script>
