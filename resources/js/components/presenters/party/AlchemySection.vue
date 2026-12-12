<template>
    <div v-if="alchemist">
        <template v-for="chart in charts" :key="chart.title">
            <div v-if="alchemist.level >= chart.level" class="flex flex-wrap">
                <div>
                    <h2 class="my-4">{{ $t(chart.title) }}</h2>
                    <div class="grid gap-4" :style="{gridTemplateColumns: 'repeat('+chart.chart[0].length+', minmax(0, 1fr))'}">
                        <template v-for="(row, rowIndex) in chart.chart" :key="rowIndex">
                            <template v-for="(cell, cellIndex) in row" :key="cellIndex">
                                <span v-if="cell === ''"/>
                                <div v-else-if="cell === 'any'" class="relative">
                                    <div v-for="(resource, index) in resources" :key="resource">
                                        <inline-svg :src="'resources/'+resource"
                                                    class="absolute w-full left-0 transition-opacity duration-500"
                                                    :class="[index === anyIndex ? 'opacity-100' : 'opacity-0']"/>
                                    </div>
                                </div>
                                <inline-svg  v-else-if="typeof cell === 'string'" :src="'resources/'+cell"/>
                                <a v-else-if="isUnlocked(cell)" @click.prevent="openItem(cell.item)" class="relative rounded-sm overflow-hidden cursor-pointer" href="#">
                                    <webp :src="cell.item.image" width="45" class="top-0 absolute max-w-none rounded-sm item-thumbnail"
                                          :alt="$t(cell.item.name)" :animate="true"/>
                                </a>
                                <a v-else @click.prevent="brew(cell)" class="cursor-pointer outline-gray rounded-sm"
                                   :class="{'outline-green-700': canAfford(cell.item.cost)}" href="#"/>
                            </template>
                        </template>
                    </div>
                </div>
            </div>
        </template>

        <Teleport to="body">
            <modal ref="brew-potion-modal" :title="$t('Brew a new potion!')">
                <template v-slot:content>
                    <p class="flex">{{ $t('Are you sure you want to brew a potion using') + ': ' }}
                        <span v-if="brewingCell" class="inline-flex">
                            <add-links-and-icons v-if="brewingCell.ingredients" :text="brewingCell.ingredients" class="inline-flex"/>
                            <template v-if="!brewingCell.ingredients">
                                <template v-for="(count, resource) in brewingCell.item.cost" :key="resource">
                                    <inline-svg  v-if="resource !== 'any'" :src="'resources/'+resource"/>
                                    <div v-if="resource === 'any'" class="relative">
                                        <div v-for="(resource, index) in resources" :key="resource">
                                            <inline-svg :src="'resources/'+resource"
                                                        class="absolute w-full left-0 transition-opacity duration-500"
                                                        :class="[index === anyIndex ? 'opacity-100' : 'opacity-0']"/>
                                        </div>
                                        <span class="ml-6">x {{ count }}</span>
                                    </div>
                                </template>
                            </template>
                        </span>
                    </p>
                </template>
                <template v-slot:buttons>
                    <button type="button" class="mdc-button mdc-dialog__button" data-mdc-dialog-action="no">
                        <span class="mdc-button__ripple"></span>
                        <span class="mdc-button__label">{{ $t('Cancel') }}</span>
                    </button>
                    <button type="button" class="mdc-button mdc-dialog__button mdc-button--raised" data-mdc-dialog-action="yes"
                            :disabled="appData.read_only" @click="unlock">
                        <span class="mdc-button__ripple"></span>
                        <span class="mdc-button__label">{{ $t('Confirm') }}</span>
                    </button>
                </template>
            </modal>
        </Teleport>
    </div>
</template>

<script>

import GameData from "../../../services/GameData";
import BuildingRepository from "../../../repositories/BuildingRepository";
import ItemRepository from "../../../repositories/ItemRepository";
import AddLinksAndIcons from "../../elements/AddLinksAndIcons.vue";
import {shuffle} from "lodash";

export default {
    emits: ['change'],
    inject: ['appData'],
    components: {AddLinksAndIcons},
    props: {
        sheet: {
            type: Object,
            default: {}
        },
        loading: {
            type: Boolean,
            default: false
        }
    },
    data() {
        return {
            anyIndex: 0,
            resources: ['flamefruit', 'corpsecap', 'axenut', 'snowthistle', 'rockroot', 'arrowvine'],
            charts: [],
            alchemist: null,
            brewingCell: null,
            buildingRepository: new BuildingRepository,
            itemRepository: new ItemRepository,
        }
    },
    mounted() {
        this.resources = shuffle(this.resources);
        this.anyIconTimer = setInterval(this.cycleAnyIcon, 3000);

        this.render();

        this.$listen('campaigns-changed', this.render);
    },
    unmounted() {
        clearInterval(this.anyIconTimer);
    },
    watch: {

    },
    methods: {
        render() {
            this.alchemist = this.buildingRepository.findName('Alchemist');

            if (!this.alchemist) {
                return;
            }

            // Fill chart with item instances
            const gameData = new GameData;
            const charts = gameData.alchemy(this.appData.game);
            this.charts = charts.map((chart) => {
                chart.chart = chart.chart.map((row) => {
                    return row.map((cell) => {
                        if (cell !== '' && !isNaN(cell)) {
                            return {
                                item: this.itemRepository.find(cell),
                            }
                        } else if (typeof cell === 'string' && cell.substring(0, 1) === ':') {
                            let recipe = chart.recipes[cell]
                            return {
                                recipe: cell,
                                ingredients: recipe.ingredients,
                                item: this.itemRepository.find(recipe.item),
                            }
                        }
                        return cell;
                    });
                });
                return chart;
            })
        },
        cycleAnyIcon() {
            if(this.anyIndex === this.resources.length - 1) {
                this.anyIndex = 0;
            } else {
                this.anyIndex++;
            }
        },
        canAfford(cost) {
            if (!cost) {
                return true;
            }

            const remaining = {...this.sheet.resources};
            let anyNeeded = 0;

            for (const [resource, count] of Object.entries(cost)) {
                if (resource === 'any') {
                    anyNeeded = count;
                } else if (resource !== 'item') {
                    if ((remaining[resource] || 0) < count) {
                        return false;
                    }
                    remaining[resource] -= count;
                }
            }

            return Object.values(remaining).reduce((sum, count) => sum + count, 0) >= anyNeeded;
        },
        isUnlocked(cell) {
            if (cell.recipe) {
                return this.sheet.recipes[cell.recipe] || false;
            }
            else {
                return this.sheet.itemDesigns[cell.item._id] || false;
            }
        },
        openItem(item) {
            this.$bus.$emit('open-item', {item});
        },
        brew(cell) {
            this.brewingCell = cell;
            this.$refs['brew-potion-modal'].open();
        },
        unlock() {
            if (this.brewingCell) {
                if (this.brewingCell.recipe) {
                    this.sheet.recipes[this.brewingCell.recipe] = true;
                }
                this.sheet.itemDesigns[this.brewingCell.item._id] = true;
                this.$emit('change');
            }
        },
    }
}
</script>
<style scoped lang="scss">
.item-thumbnail {
    margin-left: -23%;
    margin-top: -40%;
}
</style>
