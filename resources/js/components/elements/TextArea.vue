<template>
    <textarea :value="modelValue" class="w-full p-2 rounded bg-black2-25" @input="$emit('update:modelValue', $event.target.value)"></textarea>
</template>

<script>
// Plain multi-line text, without the character count and licence hint of <notes>.
export default {
    props: {
        modelValue: {type: String, default: ''},
    },
    emits: ['update:modelValue'],
}
</script>
