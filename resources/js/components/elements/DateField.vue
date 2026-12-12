<template>
    <input :value="modelValue" type="date" class="p-1 rounded bg-black2-25 cursor-pointer"
           @input="$emit('update:modelValue', $event.target.value)" @click="showPicker">
</template>

<script>
// A day without a time; its calendar opens on a click anywhere in the field, not only on its icon.
export default {
    props: {
        modelValue: {type: String, default: ''},
    },
    emits: ['update:modelValue'],
    methods: {
        showPicker(event) {
            try {
                event.target.showPicker();
            } catch {
                // Not supported, or not from a real click: the field still takes typing.
            }
        },
    },
}
</script>
