<template>
    <button class="mdc-button">
        <span class="mdc-button__ripple"></span>
        <i v-if="icon" class="material-icons mdc-button__icon">{{ icon }}</i>
        <span class="mdc-button__label" :class="labelClass"><slot></slot></span>
    </button>
</template>

<script>
export default {
    props: {
        icon: {type: String, default: null},
        labelClass: {type: String, default: null}
    }
}
</script>
