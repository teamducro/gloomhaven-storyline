<template>
    <div>
        <modal ref="modal" :title="$t('Choose a scenario to unlock')" @closing="event => $emit('closing', event.detail.action)">
            <template v-slot:content>
                <div class="flex flex-col">
                    <radio v-for="scenario in scenarios"
                           :id="'choose-scenario' + scenario.id"
                           :key="opened + '-' + scenario.id"
                           :label="$t(scenario.name)"
                           group="choose"
                           @changed="selected = scenario"
                    ></radio>
                </div>
            </template>
            <template v-slot:buttons>
                <mdc-button class="mdc-dialog__button" data-mdc-dialog-action="close">{{ $t('Cancel') }}</mdc-button>
                <mdc-button :disabled="!selected"
                            class="mdc-dialog__button mdc-button--raised"
                            data-mdc-dialog-action="chosen"
                            @click="scenarioChosen(selected)">{{ $t('Choose') }}</mdc-button>
            </template>
        </modal>
    </div>
</template>

<script>
    import ScenarioRepository from "../../repositories/ScenarioRepository";

    export default {
        emits: ['closing', 'scenario-chosen'],
        props: {
            scenarioIds: Array
        },
        data() {
            return {
                scenarios: [],
                selected: null,
                // Part of the options' key: every opening starts with fresh radios
                opened: 0,
                scenarioRepository: new ScenarioRepository()
            }
        },
        mounted() {
            this.scenarios = this.scenarioRepository.findMany(this.scenarioIds);
        },
        methods: {
            open() {
                this.selected = null;
                this.opened++;
                this.$refs['modal'].open();
            },
            scenarioChosen(scenario) {
                this.$emit('scenario-chosen', scenario);
            }
        }
    }
</script>
