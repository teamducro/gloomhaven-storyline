<template>
    <select v-model="model" class="bg-dark-gray2-75 p-2 rounded-sm">
        <slot></slot>
    </select>
</template>

<script>
export default {
    emits: ['update:modelValue'],
    props: {
        modelValue: {},
    },
    computed: {
        model: {
            get() {
                return this.modelValue;
            },
            set(value) {
                this.$emit('update:modelValue', value);
            }
        }
    }
}
</script>
