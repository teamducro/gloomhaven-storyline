<template>
    <div>
        <modal ref="modal" :title="card ? ($t(card.translatedType) + ' ' + (card.label || '#' + card.id)) : ''" :max-width="'348px'"
               :overflowHidden="animating">
            <template #content>
                <div v-if="card" class="w-full h-full flex flex-col outline-hidden">
                    <div class="relative w-full" style="max-width: 300px;">
                        <flip-card :flipped="flipped" :front="card.images[0]" :back="card.images[1]"
                                   :alt="$t(card.translatedType) + ' ' + (card.label || '#' + card.id)"/>

                    </div>
                </div>
            </template>
        </modal>
    </div>
</template>

<script>

import Card from "../../models/Card";
import PreloadImage from "../../services/PreloadImage";
import Helpers from "../../services/Helpers";

export default {
    data() {
        return {
            card: null,
            flipped: true,
            animating: false,
            preloadImage: new PreloadImage(),
        }
    },
    mounted() {
        this.$listen('open-default-card', this.open);
    },
    methods: {
        async open(card) {
            this.card = card instanceof Card ? card : new Card(card.id, card.game);
            this.flipped = true;
            this.animating = false;
            this.$refs['modal'].open();
            await this.preloadImage.handle(card.images[0]);
            await Helpers.sleep(100);
            this.flip();
        },
        async flip() {
            this.flipped = false;
            this.animating = true;

            // animation done
            await Helpers.sleep(600);
            this.animating = false;
        }
    }
}
</script>
