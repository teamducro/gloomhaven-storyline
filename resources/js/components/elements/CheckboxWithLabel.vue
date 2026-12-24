<template>
    <div class="mdc-form-field flex items-center">
        <checkbox
            :id="id"
            :group="group"
            :checked="checked"
            :disabled="disabled"
            :auto-disable="autoDisable"
            @update:checked="$emit('update:checked', $event)"
            @change="(id, checked) => $emit('change', id, checked)"></checkbox>
        <slot>
            <label :for="id" class="font-bold" :class="{'text-white2-25': disabled}">{{ label }}</label>
        </slot>
    </div>
</template>

<script>
export default {
    emits: ['change', 'update:checked'],
    props: {
        id: {
            type: String
        },
        group: {
            type: String
        },
        label: {
            type: String,
            default: ''
        },
        checked: {
            type: Boolean,
            default: false
        },
        disabled: {
            type: Boolean,
            default: false
        },
        autoDisable: {
            type: Boolean,
            default: true
        },
    }
}
</script>
