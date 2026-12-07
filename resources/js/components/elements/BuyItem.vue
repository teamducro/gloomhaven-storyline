<template>
    <div>
        <p class="py-4">
            <template v-if="ignoreItemStock">{{ $t('Owned') }}: {{ ownedCount }} / {{ item.count }}</template>
            <template v-else>{{ $t('Availability') }}: {{ availability }} / {{ item.count }}</template>
            <template v-if="removedCount">
                <br>{{ $t('Removed from game') }}: {{ removedCount }}
                <button type="button" class="restore-item mdc-button ml-1 min-w-0! h-7! px-1! text-sm!" :disabled="appData.read_only" @click="restore">
                    <span class="mdc-button__ripple"></span>
                    <span class="mdc-button__label">{{ $t('Restore') }}</span>
                </button>
            </template>
        </p>
        <div v-if="character">
            <div class="relative pb-2 mb-4 border-b border-white2-25">
                <select id="character-select" name="character-select" v-model="selected"
                        class="block w-full bg-transparent absolute opacity-0 text-md -ml-1">
                    <option v-for="character in characters.items" :selected="selected === character.uuid"
                            :value="character.uuid">
                        {{ character.name }}
                    </option>
                </select>
                <label for="character-select" class="flex items-center">
                    <character-icon :key="character.uuid" class="w-6 mr-2 inline-block"
                                    :character="character"/>
                    <span>{{ character.name }}</span>
                    <span class="ml-auto material-icons">keyboard_arrow_down</span>
                </label>
            </div>

            <div class="flex flex-wrap gap-2">
                <button v-if="!owns && this.item.cost" class="mdc-button mdc-button--raised"
                        :disabled="appData.read_only || !hasEnoughGold || isOutOfStock" @click="buy">
                    <span class="mdc-button__ripple"></span>
                    <add-links-and-icons class="mr-2" :text="'{COINS}'"/>
                    <span class="mdc-button__label">{{ isNaN(cost) ? $t('Craft') : $t('Buy') }}</span>
                </button>
                <button v-if="!owns" class="mdc-button mdc-button--raised"
                        :disabled="appData.read_only || isOutOfStock" @click="add">
                    <span class="mdc-button__ripple"></span>
                    <i class="material-icons mdc-button__icon">add</i>
                    <span class="mdc-button__label">{{ $t('Add') }}</span>
                </button>
                <button v-if="owns" class="mdc-button mdc-button--raised" :disabled="appData.read_only"
                        @click="sell">
                    <span class="mdc-button__ripple"></span>
                    <i class="material-icons mdc-button__icon">local_offer</i>
                    <span class="mdc-button__label">{{ $t('Sell') }}</span>
                </button>
                <button v-if="owns" class="mdc-button mdc-button--raised" :disabled="appData.read_only"
                        @click="remove">
                    <span class="mdc-button__ripple"></span>
                    <i class="material-icons mdc-button__icon">remove</i>
                    <span class="mdc-button__label">{{ $t('Remove') }}</span>
                </button>
                <button v-if="owns" class="remove-from-game mdc-button mdc-button--raised" :disabled="appData.read_only"
                        @click="removeFromGame">
                    <span class="mdc-button__ripple"></span>
                    <i class="material-icons mdc-button__icon">delete_forever</i>
                    <span class="mdc-button__label">{{ $t('Sacrifice') }}</span>
                </button>
            </div>

            <!-- Games are made for up to 4 characters, so the item stock runs out for larger parties. -->
            <div v-if="!owns && isOutOfStock && characters.count() > 4 && !appData.read_only"
                 class="sold-out-hint mt-4 p-3 rounded-sm bg-black2-25 text-sm">
                <p>{{ $t('item-sold-out-large-party') }}</p>
                <div class="flex flex-wrap items-center gap-4 mt-2">
                    <button type="button" class="ignore-item-stock mdc-button mdc-button--raised" @click="ignoreStock">
                        <span class="mdc-button__ripple"></span>
                        <span class="mdc-button__label">{{ $t('Ignore item stock') }}</span>
                    </button>
                    <router-link to="/items" class="link" @click="$emit('close')">{{ $t('Item settings') }}</router-link>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
import Item from "../../models/Item";
import store from "store/dist/store.modern";
import StorySyncer from "../../services/StorySyncer";
import SheetCalculations from "../../services/SheetCalculations";
import SheetRepository from "../../repositories/SheetRepository";

export default {
    emits: ['change', 'close'],
    inject: ['appData'],
    mixins: [SheetCalculations],
    props: {
        item: {
            type: Item,
            required: true
        }
    },
    data() {
        return {
            selected: null,
            storedUuid: null,
            characters: collect({}),
            costModifier: 0,
            removedItems: {},
            ignoreItemStock: false,
            sheetRepository: new SheetRepository(),
            storySyncer: new StorySyncer,
        }
    },
    mounted() {
        this.getCharacters();
        this.setUuidToBuy();
    },
    computed: {
        character() {
            if (this.selected && this.characters.has(this.selected)) {
                return this.characters.get(this.selected)
            }

            return null;
        },
        availability() {
            return this.item.count - this.ownedCount - this.removedCount
        },
        ownedCount() {
            return this.characters.filter(character => character.items[this.item.id] === true).count();
        },
        isOutOfStock() {
            return !this.ignoreItemStock && this.availability <= 0;
        },
        removedCount() {
            return this.removedItems[this.item.id] || 0;
        },
        owns() {
            return this.character?.items[this.item.id]
        },
        hasEnoughGold() {
            if (!this.item.cost) {
                return true;
            }

            // Check resources to craft the item.
            if (isNaN(this.item.cost)) {
                return Object.entries(this.item.cost).every(([k, v]) => {
                    if (k == 'item') {
                        return v.every(i => this.character.items[this.appData.game + '-' + i]);
                    } else {
                        return this.character.resources[k] >= v;
                    }
                });
            }

            // Check gold to buy the item.
            return this.character.gold >= this.cost;
        },
        cost() {
            return this.item.cost + this.costModifier;
        },
        sellPrice() {
            if (!this.item.cost) {
                return 0;
            }
            if (isNaN(this.item.cost)) {
                return Object.entries(this.item.cost).reduce((sum, [k, v]) => sum + (k == 'item' ? v.length : v), 0) * 2;
            }
            return Math.floor(this.item.cost / 2);
        }
    },
    methods: {
        buy() {
            if (this.hasEnoughGold) {
                if (!this.item.cost) {
                    // pass
                }
                // Remove resources to craft it
                else if (isNaN(this.item.cost)) {
                    for (let [k, v] of Object.entries(this.item.cost)) {
                        if (k == 'item') {
                            for (let itemId of v) {
                                this.character.items[this.appData.game + '-' + itemId] = false;
                            }
                            this.store();
                        } else {
                            this.character.resources[k] -= v;
                        }
                    }
                } else {
                    // Remove gold
                    this.character.gold -= this.cost;
                }

                this.add();
            }
        },
        sell() {
            this.character.gold = (this.character.gold || 0) + this.sellPrice;
            this.remove();
        },
        add() {
            if (!this.isOutOfStock) {
                this.character.items[this.item.id] = true;
                this.store();
            }
        },
        remove() {
            this.character.items[this.item.id] = false;
            this.store();
        },
        // Out of the game for good (e.g. sacrificed in a scenario), unlike remove() which returns it to stock.
        removeFromGame() {
            this.updateRemovedItems(1);
            this.remove();
        },
        ignoreStock() {
            const sheet = this.sheetRepository.make(this.appData.game);
            sheet.ignoreItemStock = true;
            sheet.store();
            this.storySyncer.store();
            this.getCharacters();
            this.$emit('change');
            this.$bus.$emit('campaigns-changed');
        },
        restore() {
            this.updateRemovedItems(-1);
            this.storySyncer.store();
            this.getCharacters();
            this.$emit('change');
            this.$bus.$emit('campaigns-changed');
        },
        updateRemovedItems(delta) {
            const sheet = this.sheetRepository.make(this.appData.game);
            const count = (sheet.removedItems[this.item.id] || 0) + delta;

            if (count > 0) {
                sheet.removedItems[this.item.id] = count;
            } else {
                delete sheet.removedItems[this.item.id];
            }

            sheet.store();
        },
        setUuidToBuy() {
            this.storedUuid = this.readSelected();
            if (this.storedUuid && this.characters.has(this.storedUuid)) {
                this.selected = this.storedUuid;
            } else if (this.characters.count()) {
                this.selected = this.characters.first().uuid;
            }
        },
        refresh() {
            this.getCharacters();
            if (!this.selected || !this.characters.has(this.selected) || this.storedUuid !== this.readSelected()) {
                this.setUuidToBuy();
            }
        },
        getCharacters() {
            const sheet = this.sheetRepository.make(this.appData.game);
            this.characters = collect(sheet.characters);
            this.removedItems = {...sheet.removedItems};
            this.ignoreItemStock = sheet.ignoreItemStock;
            this.costModifier = this.calculateCostModifier(sheet.reputation, sheet.game);
        },
        store() {
            this.character.store();
            this.storySyncer.store();

            // Make sure changes are reflected in other components
            this.getCharacters();
            this.$emit('change');
            this.$bus.$emit('campaigns-changed');
        },
        readSelected() {
            return store.get('selectedCharacter');
        },
    }
}
</script>
