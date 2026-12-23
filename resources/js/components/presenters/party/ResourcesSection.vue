<template>
    <div class="mt-4 grid grid-cols-2 xs:grid-cols-3 gap-4">
        <counter-section
            v-for="(label, name) in resourceLabels"
            :key="name"
            ref="counters"
            :title="'{' + name.toUpperCase() + '}' + label"
            v-model:value="currentResources[name]"
            :loading="loading"/>
    </div>
</template>

<script>
export default {
    emits: ['change', 'update:resources'],
    props: {
        resources: {
            type: Object,
            required: true
        },
        loading: {
            type: Boolean,
            default: false
        }
    },
    data() {
        return {
            currentResources: this.resources
        }
    },
    computed: {
        resourceLabels() {
            return {
                lumber: this.$t('Lumber'),
                metal: this.$t('Metal'),
                hide: this.$t('Hide'),
                arrowvine: this.$t('Arrowvine'),
                axenut: this.$t('Axenut'),
                corpsecap: this.$t('Corpsecap'),
                flamefruit: this.$t('Flamefruit'),
                rockroot: this.$t('Rockroot'),
                snowthistle: this.$t('Snowthistle'),
            }
        }
    },
    watch: {
        resources: {
            handler(resources) {
                this.currentResources = resources;
            },
            deep: true
        },
        currentResources: {
            handler(resources) {
                // Update the parent component's resources
                this.$emit('update:resources', resources);
                this.$emit('change', resources);
            },
            deep: true
        },
    },
    methods: {
        reset() {
            this.$refs['counters']?.forEach(counter => counter.reset());
        }
    }
}
</script>
