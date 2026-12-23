<template>
    <div>
        <modal ref="modal" :title="$t(config.title)" @closing="event => $emit('closing', event.detail.action || 'chosen')">
            <template v-slot:content>
                <div class="flex flex-col mb-4">
                    {{ $t(config.text) }}
                </div>
                <div class="flex flex-col">
                    <radio v-for="option in config.options"
                           :id="config.name + option.id"
                           :key="opened + '-' + option.id"
                           :label="$t(option.text)"
                           group="choose"
                           @changed="selected = option.id"
                    ></radio>
                </div>
            </template>
            <template v-slot:buttons>
                <mdc-button class="mdc-dialog__button" data-mdc-dialog-action="close">{{ $t('Cancel') }}</mdc-button>
                <mdc-button :disabled="selected === undefined"
                            class="mdc-dialog__button mdc-button--raised"
                            data-mdc-dialog-action="chosen"
                            @click="onChoose(selected)">{{ $t('Choose') }}</mdc-button>
            </template>
        </modal>
    </div>
</template>

<script>

import PromptConfig from "../../models/PromptConfig";
import ScenarioRepository from "../../repositories/ScenarioRepository";

export default {
    emits: ['closing'],
    props: {
        config: {
            type: PromptConfig,
            default: () => new PromptConfig
        }
    },
    data() {
        return {
            selected: undefined,
            // Part of the options' key: every opening starts with fresh radios
            opened: 0,
            scenarioRepository: new ScenarioRepository()
        }
    },
    methods: {
        open() {
            this.selected = undefined;
            this.opened++;
            this.$refs['modal'].open();
        },
        onChoose(selected) {
            this.config.callback(selected);
            this.scenarioRepository.scenarioValidator.validate();
            this.$bus.$emit('scenarios-updated');
            this.$bus.$emit('achievements-updated');
        }
    }
}
</script>
