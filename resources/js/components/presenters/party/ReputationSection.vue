<template>
    <div class="mt-4 flex flex-col sm:flex-row">
        <div class="mb-8 sm:mb-0 sm:mr-4">
            <div class="mb-2 flex items-center">
                <h2>{{ $t('Reputation') }}</h2>
                <rollback :loading="loading" ref="rollback"
                          v-model:value="sheet.reputation"/>
            </div>
            <number-field v-model:value="sheet.reputation" :min="-20" :max="20" id="reputation"
                          @change="$emit('change')"/>
        </div>
        <div>
            <h2 class="mb-2">{{ $t('Shop modifier') }}</h2>
            <span class="font-title text-lg">{{ shop }} {{ $t('Gold') }}</span>
            <p class="text-sm">
                {{ $t('Modify the cost of items when buying by this amount.') }}
            </p>
        </div>
    </div>
</template>

<script>
import Sheet from "../../../models/Sheet";
import SheetCalculations from "../../../services/SheetCalculations";
import HasRollback from "../../../mixins/HasRollback";

export default {
    emits: ['change'],
    mixins: [SheetCalculations, HasRollback],
    props: {
        sheet: {
            type: Sheet,
            required: true
        }
    },
    computed: {
        shop() {
            return this.calculateCostModifier(this.sheet.reputation, this.sheet.game);
        }
    }
}
</script>
