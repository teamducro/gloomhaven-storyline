<template>
    <li>
        <router-link :to="to" class="mdc-deprecated-list-item" active-class="mdc-deprecated-list-item--activated">
            <span class="mdc-deprecated-list-item__ripple"></span>
            <slot name="icon">
                <i class="material-icons mdc-deprecated-list-item__graphic" aria-hidden="true">{{ icon }}</i>
            </slot>
            <span class="mdc-deprecated-list-item__text"><slot></slot></span>
        </router-link>
    </li>
</template>

<script>
export default {
    props: {
        to: {type: String, required: true},
        icon: {type: String, default: null}
    }
}
</script>
