<template>
    <div v-if="sheet && !loading" class="pt-12 pb-4 px-2 sm:px-4 md:px-8">
        <div id="party" class="relative bg-dark-gray2-75 p-4 rounded-lg m-auto mt-4 max-w-party">

            <sheet-tabs :game="sheet.game" active="party"/>
            <h1 class="mt-4 text-xl">{{ campaignName }}</h1>

            {{ $t('Party sheet is in working progress.') }}

            <reputation-section
                ref="reputation"
                :sheet="sheet"
                :loading="loading"
                @change="store"/>
            <donations-section
                ref="donations"
                :sheet="sheet"
                :loading="loading"
                :threshold="0"
                @change="store"/>
            <prosperity-section
                ref="prosperity"
                :sheet="sheet"
                :loading="loading"
                v-model:prosperity="prosperity"
                @change="store"/>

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
                <event-deck
                    id="road-events"
                    :title="$t('Road Event Decks')"
                    :label="$t('Add road events')"
                    v-model:items="sheet.road"
                    @change="store"
                    @view="(item) => openCard(item, 'R')"
                    @draw="(items) => draw(items, 'R')"
                    ref="road-events"
                />
            </div>

            <sheet-log :sheet="sheet" :is-local-campaign="isLocalCampaign" @change="store"/>

            <div class="w-full mt-8">
                <h2 class="mb-2">{{ $t('Unlocks') }}</h2>

                <p>
                    {{
                        $t('Every time your party successfully completes five scenarios, check any one of the boxes and gain the corresponding reward.')
                    }}</p>
                <p>
                    {{ completedCount }} {{ $t('completed scenarios') }},
                    {{ unlockCount }} {{ $t('unlocked') }}.
                </p>

                <div class="w-full mb-4 grid grid-cols-1 md:grid-cols-2 gap-y-2 gap-x-4">
                    <div v-for="(unlock, index) in unlocks" :key="'unlock'+index"
                         class="flex items-center border-b border-gray-600">
                        <div class="-ml-2">
                            <checkbox group="unlocks"
                                      :id="'unlock'+index"
                                      :checked="sheet.unlocks[index]"
                                      @change="(_, isChecked) => {unlockChecked(index, isChecked)}"></checkbox>
                        </div>
                        <div class="w-full flex items-center flex-wrap">
                            <label :for="'unlock'+index" class="cursor-pointer">
                                {{ unlock.reward }}
                            </label>
                            <scenario-number class="ml-2" v-if="unlock.scenario"
                                             :id="unlock.scenario"
                                             show-name/>
                        </div>
                    </div>
                </div>

                <unlock-characters :sheet="sheet"/>
            </div>

        </div>
    </div>
</template>

<script>
import PartyGh from "./PartyGh";
import {ScenarioState} from "../models/ScenarioState";

export default {
    extends: PartyGh,
    data() {
        return {
            prosperity: 0,
            unlocks: [
                {
                    reward: 'Gain +3 Prosperity'
                },
                {
                    reward: 'Add City and Road Event 59 to the top of the corresponding decks'
                },
                {
                    reward: 'Gain +3 Prosperity'
                },
                {
                    reward: 'Add City and Road Event 60 to the top of the corresponding decks'
                },
                {
                    reward: 'Gain +3 Prosperity'
                },
                {
                    reward: 'Unlock',
                    scenario: 51
                },
                {
                    reward: 'Gain +3 Prosperity'
                },
                {
                    reward: 'Unlock',
                    scenario: 52
                },
                {
                    reward: 'Gain +3 Prosperity'
                },
                {
                    reward: 'Unlock',
                    scenario: 53
                },
                {
                    reward: 'Gain +3 Prosperity'
                },
                {
                    reward: 'Unlock',
                    scenario: 54
                },
                {
                    reward: 'Gain +3 Prosperity'
                },
                {
                    reward: 'Unlock',
                    scenario: 55
                }
            ]
        }
    },
    computed: {
        completedCount() {
            return this.scenarioRepository.whereState(ScenarioState.complete).count();
        },
        unlockCount() {
            return parseInt(this.completedCount / 5)
        }
    },
    methods: {
        unlockChecked(index, isChecked) {
            if (this.unlocks[index].scenario) {
                const state = isChecked
                    ? ScenarioState.incomplete
                    : ScenarioState.hidden;
                this.scenarioRepository.changeState(this.unlocks[index].scenario, state);
            }
            this.sheet.unlocks[index] = isChecked;
            this.store()
        }
    }
}
</script>
