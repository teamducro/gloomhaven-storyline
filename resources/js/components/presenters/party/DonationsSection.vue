<template>
    <div class="w-full mt-8">
        <div class="mb-2 flex items-center">
            <h2>{{ $t('Sanctuary of the Great Oak') }}</h2>
            <rollback :loading="loading" ref="rollback"
                      v-model:value="sheet.donations"/>
        </div>
        <number-field v-model:value="sheet.donations" :min="0" :step="10" :id="'donations'"
                      @change="$emit('change')"></number-field>
        <p v-if="threshold && sheet.donations <= threshold" class="mt-2 text-sm">
            {{ $t('When 100 gold is donated, open envelope') }} <span class="font-title">B</span>
        </p>
        <p class="mt-2" v-if="donationProsperity">
            <span class="font-title">{{ donationProsperity }}</span>
            {{
                donationProsperity === 1
                    ? $t('gained prosperity checkbox by donations.')
                    : $t('gained prosperity checkboxes by donations.')
            }}
        </p>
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
        },
        threshold: {
            type: Number,
            default: 100
        },
    },
    data() {
        return {
            donationProsperity: this.calculateDonationProsperity(this.sheet.donations, this.sheet.game)
        }
    },
    watch: {
        'sheet.donations': function () {
            this.donationProsperity = this.calculateDonationProsperity(this.sheet.donations, this.sheet.game);
        }
    }
}
</script>
