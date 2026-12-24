<template>
    <event-history :sheet="sheet" @change="$emit('change')"/>

    <div class="w-full mt-8">
        <h2 class="mb-2">{{ $t('Scenario level') }}</h2>
        <scenario-level v-model:value="sheet.scenarioLevel" id="scenario-level"
                        @change="$emit('change')" :characters="sheet.characters"
        ></scenario-level>
    </div>

    <div class="w-full mt-8">
        <h2 class="mb-2">{{ $t('Additional notes') }}</h2>
        <notes v-model:value="sheet.notes" id="notes" :label="$t('Notes')"
               @change="$emit('change')" :is-local-campaign="isLocalCampaign"
        ></notes>
    </div>
</template>

<script>
export default {
    emits: ['change'],
    props: {
        sheet: {
            type: Object,
            required: true
        },
        isLocalCampaign: {
            type: Boolean,
            default: true
        }
    }
}
</script>
