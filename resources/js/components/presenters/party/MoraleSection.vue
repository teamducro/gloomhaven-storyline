<template>
    <div class="mt-4 col-span-2 flex flex-row">
        <div class="mb-4 xs:mb-0 w-1/2">
            <div class="mb-2 flex items-center">
                <h2>{{ $t('Morale') }}</h2>
                <rollback :loading="loading" ref="rollback"
                          v-model:value="sheet.morale"/>
            </div>
            <number-field v-model:value="sheet.morale" :min="0" :max="20" id="morale"
                          @change="$emit('change')"/>
        </div>
        <div>
            <h2 class="mb-2">{{ $t('Defense') }}</h2>
            <p v-if="sheet.morale > 0" class="font-title text-lg">{{ $t('From morale') + ': ' + (defense >= 0 ? '+'+defense : defense) }}</p>
            <p v-if="wallDefense > 0" class="font-title text-lg">{{ $t('From walls') + ': +' + wallDefense }}</p>
        </div>
    </div>
</template>

<script>
import Sheet from "../../../models/Sheet";
import OverlayRepository from "../../../repositories/OverlayRepository";
import SheetCalculations from "../../../services/SheetCalculations";
import CampaignSheet from "../../../models/CampaignSheet";
import HasRollback from "../../../mixins/HasRollback";

export default {
    emits: ['change'],
    mixins: [SheetCalculations, HasRollback],
    props: {
        sheet: {
            type: [Sheet, CampaignSheet],
            required: true
        }
    },
    data() {
        return {
            defense: this.calculateDefense(this.sheet.morale),
            overlayRepository: new OverlayRepository,
        }
    },
    computed: {
        wallDefense() {
            return this.overlayRepository.where(o => o._name === 'Wall' && o.present).count() * 5;
        }
    },
    watch: {
        'sheet.morale': function () {
            this.defense = this.calculateDefense(this.sheet.morale);
        }
    }
}
</script>
