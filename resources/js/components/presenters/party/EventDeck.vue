<template>
    <selectable-list ref="list">
        <template #after-field="{checkedItems}">
            <mdc-button icon="casino" @click="$emit('draw', checkedItems)"
                        :disabled="appData.read_only || !checkedItems.length"
                        class="ml-4 origin-left transform scale-90 mdc-button--raised">{{ $t('Draw') }}</mdc-button>
        </template>
    </selectable-list>
</template>

<script>
// A SelectableList of event cards with a button to draw one; other attributes and listeners go to the list.
export default {
    emits: ['draw'],
    inject: ['appData'],
    methods: {
        reset() {
            this.$refs['list'].reset();
        }
    }
}
</script>
