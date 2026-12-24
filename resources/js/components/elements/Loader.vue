<template>
    <div class="loader"></div>
</template>

<style scoped lang="scss">
@reference "../../../sass/tailwind.css";
    .loader {
        @apply rounded-full w-6 h-6;
        border: 6px solid transparent;
        border-top-color: var(--color-primary);
        border-bottom-color: var(--color-primary);
        animation: spin-loader 1s ease-in-out infinite;
    }
</style>
