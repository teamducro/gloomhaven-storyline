<template>
    <div>
        <modal ref="modal" :title="$t('Compare items')" max-width="calc(100vw - 32px)" class="compare-items-modal">
            <template #content>
                <autocomplete id="compare-item-search"
                              :label="$t('Search name or nr')"
                              :list="Object.keys(items)"
                              :disabled="selected"
                              :deselectable="true"
                              :clear-on-select="true"
                              :auto-disable="false"
                              :filter-closure="filterClosure"
                              width="w-auto"
                              class="mb-4"
                              @change="add"
                              @remove="remove">
                    <template v-for="(item, id) in items" v-slot:[slugify(id)]>
                        <span class="flex items-center">
                            <webp v-if="item.slot" :src="item.slot" width="20" class="mr-2"/>
                            <span>{{ item.number }} {{ $t(item.name) }}</span>
                        </span>
                    </template>
                </autocomplete>

                <!-- Always one card high (2:3 cards, 12rem wide), so the modal doesn't jump when the first card is added. -->
                <div id="compare-items-cards" class="flex gap-2 overflow-x-auto pb-2 min-h-74">
                    <div v-for="id in selected" :key="id" class="relative w-48 shrink-0 cursor-pointer" @click="openItem(id)">
                        <webp :src="items[id].image" :alt="$t(items[id].name)" class="w-full rounded-lg"/>
                        <button type="button"
                                class="mdc-icon-button material-icons p-1 bg-black2-50! rounded-full absolute top-0 right-0 m-1"
                                :title="$t('Remove')" @click.stop="remove(id)">
                            close
                        </button>
                    </div>
                </div>
            </template>
        </modal>
    </div>
</template>

<script>
import Helpers from "../../services/Helpers";
import Slugify from "../../services/Slugify";

export default {
    mixins: [Slugify],
    data() {
        return {
            max: 10,
            items: {},
            selected: [],
        }
    },
    mounted() {
        this.$listen('compare-items', this.open);
    },
    methods: {
        open({items}) {
            this.items = Object.fromEntries(items.map(item => [item.id, item]));
            this.selected = this.selected.filter(id => this.items[id]);
            this.$refs['modal'].open();
        },
        filterClosure(query) {
            return (id) => Helpers.sanitize(this.items[id].number).replace(/^#0*/, '').startsWith(query)
                || Helpers.sanitize(this.$t(this.items[id].name)).includes(query);
        },
        add(id) {
            if (this.selected.length < this.max) {
                this.selected.push(id);
            }
        },
        remove(id) {
            this.selected = this.selected.filter(selected => selected !== id);
        },
        openItem(id) {
            this.$bus.$emit('open-item', {item: this.items[id]});
        }
    }
}
</script>

<style lang="scss">
// Grows with the cards up to the viewport; the cards row scrolls beyond that.
.mdc-dialog.compare-items-modal .mdc-dialog__surface {
    width: auto;
    min-width: min(560px, calc(100vw - 32px));
}

// Overlays the cards; kept within their height so the dialog's scrolling content doesn't clip it.
.mdc-dialog.compare-items-modal .dropdown {
    max-height: 18rem;
    overflow-y: auto;
    // Wider than the field so names don't clip (overrides Dropdown's inline width); 80px is the dialog margin and padding.
    width: max-content !important;
    max-width: calc(100vw - 80px);
}
</style>
