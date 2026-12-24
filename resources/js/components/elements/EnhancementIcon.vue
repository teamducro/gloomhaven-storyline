<template>
    <img :src="'/svg/icons/enhancements/' + svgName + '.svg'" :alt="type"
         class="enhancement-icon" :style="{width: size + 'px', height: size + 'px'}"/>
</template>

<script>

// Types whose svg is named differently
const svgIcons = {
    summon_move: 'move',
    summon_attack: 'attack',
    summon_range: 'range',
    summon_hp: 'hp',
    wild_element: 'wild',
    attack_hex: 'hex',
};

export default {
    props: {
        type: {
            type: String,
            required: true
        },
        size: {
            type: Number,
            default: 20
        }
    },
    computed: {
        svgName() {
            return svgIcons[this.type] || this.type;
        }
    }
}
</script>
