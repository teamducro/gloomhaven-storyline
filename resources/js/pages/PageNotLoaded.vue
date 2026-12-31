<template>
    <div class="pt-12 px-4 text-center">
        <p v-if="isOffline" class="mt-4">{{ $t('page-not-loaded') }}</p>
    </div>
</template>

<script>
// Stands in for a page whose chunk failed to load; the reload that follows replaces it (see routes.js).
export default {
    data() {
        return {
            isOffline: navigator.onLine === false,
        }
    }
}
</script>
