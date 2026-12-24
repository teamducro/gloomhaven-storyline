<template>
    <div class="bg-dark-background inline-grid gap-px ml-1" :class="columnsClass">
        <add-links-and-icons v-for="icon in icons" :key="icon" :text="icon" class="outline-gray p-1"/>
        <div v-for="(cost, i) in costs" :key="i" class="outline-gray text-center">{{ cost }}</div>
        <slot></slot>
    </div>
</template>

<script>
// Costs under their resource icons, one column per icon.
export default {
    props: {
        icons: {
            type: Array,
            required: true
        },
        costs: {
            type: Array,
            required: true
        }
    },
    computed: {
        // Literal classes: Tailwind only generates classes it finds in the source.
        columnsClass() {
            return {3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5'}[this.icons.length];
        }
    }
}
</script>
