<template>
    <tabs :tabs="labels"
          :icons="['assignment', 'person', 'style', 'home']"
          :urls="urls"
          :active="labels[urls.indexOf(active)]"
    />
</template>

<script>
import GameData from "../../../services/GameData";
import {Game} from "../../../models/Game";

export default {
    props: {
        game: {
            type: String,
            required: true
        },
        // The url of the current page: 'party', 'characters', 'items' or 'buildings'
        active: {
            type: String,
            required: true
        }
    },
    computed: {
        // Only Frosthaven has buildings
        urls() {
            return this.game === Game.fh
                ? ['party', 'characters', 'items', 'buildings']
                : ['party', 'characters', 'items'];
        },
        labels() {
            return [
                this.$t(new GameData().sheetLabel(this.game)),
                this.$t('Characters'),
                this.$t('Items'),
                this.$t('Buildings')
            ].slice(0, this.urls.length);
        }
    }
}
</script>
