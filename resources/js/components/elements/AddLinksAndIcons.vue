<template>
    <component v-bind:is="render()"></component>
</template>

<script>
import ItemTextParser from "../../services/ItemTextParser";
import ScenarioTextParser from "../../services/ScenarioTextParser";
import ScenarioRepository from "../../repositories/ScenarioRepository";
import Helpers from "../../services/Helpers";
import GameData from "../../services/GameData";
import textIcons from "../../services/TextIcons";
import ItemRepository from "../../repositories/ItemRepository";

// Building the icon table translates about a hundred labels, too slow to repeat for every text on a page
const iconsPerLanguage = {};

export default {
    inject: ['appData'],
    props: {
        text: {
            type: String,
            required: true
        },
        tag: {
            type: String,
            default: 'span'
        }
    },
    data() {
        return {
            itemTextParser: new ItemTextParser,
            scenarioTextParser: new ScenarioTextParser,
            itemRepository: new ItemRepository,
            scenarioRepository: new ScenarioRepository,
            gameData: new GameData,
            scenarios: {}
        }
    },
    methods: {
        render() {
            let output = Helpers.nl2br(this.text);
            output = this.addItemLinks(output);
            output = this.addScenarioLinks(output);
            output = this.addCharacterIcons(output);
            output = this.addIcons(output);
            const scenarios = this.scenarios;

            return {
                data() {
                    return {
                        scenarios
                    }
                },
                template: `<${this.tag}>${output}</${this.tag}>`
            };
        },
        addItemLinks(text) {
            this.itemTextParser.parse(text).each((itemText, id) => {
                const item = this.itemRepository.find(id);
                if (!item) {
                    return;
                }
                const linkContent = itemText.replace(`“${item._name}”`, `“${this.$t(item.name)}”`);
                text = text.replace(itemText, `<a class="link" href="#" @click.prevent="$bus.$emit('open-item', {id:'${id}'})">${linkContent}</a>`);
            });

            return text;
        },
        addScenarioLinks(text) {
            this.scenarioTextParser.parse(text).each((name, id) => {
                const scenario = this.scenarioRepository.find(id);
                if (scenario) {
                    if (scenario.isVisible()) {
                        this.scenarios[id] = scenario;
                        text = text.replace(name, `<scenario-number :scenario="scenarios[${id}]" :showName="true"/>`);
                    } else {
                        text = text.replace(name, this.$t('Hidden Scenario'));
                    }
                }
            });

            return text;
        },
        addCharacterIcons(text) {
            const characters = this.gameData.characterOrder(this.appData.game);

            if (text.match(new RegExp('{' + characters.join('|'))) !== null) {
                characters.forEach((character) => {
                    text = text.replace(`{${character}_CIRCLE}`, `<span class="rounded-full border border-white inline-flex relative top-1"><character-icon class="w-4" character="${character}" /></span>`);
                    text = text.replace(`{${character}}`, `<character-icon class="w-6 -ml-1 -mb-2 inline-block" character="${character}" />`);
                });
            }

            return text;
        },
        addIcons(text) {
            if (text.includes('{')) {
                iconsPerLanguage[this.$i18n.locale] ??= Object.entries(textIcons(key => this.$t(key)));
                iconsPerLanguage[this.$i18n.locale].forEach(([token, icon]) => {
                    text = text.replaceAll('{' + token + '}', icon);
                });
            }

            return text;
        }
    }
}
</script>
