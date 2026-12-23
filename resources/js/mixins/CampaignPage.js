import StorySyncer from "../services/StorySyncer";
import SheetRepository from "../repositories/SheetRepository";
import GetCampaignName from "../services/GetCampaignName";

// Pages that show the campaign sheet: the page implements render(), which runs again when the campaign changes.
export default {
    mixins: [GetCampaignName],
    inject: ['appData'],
    data() {
        return {
            sheet: null,
            campaignName: null,
            loading: true,
            storySyncer: new StorySyncer,
            sheetRepository: new SheetRepository,
        }
    },
    mounted() {
        this.render();

        this.$listen('campaigns-changed', this.render);
    },
    methods: {
        store() {
            if (this.loading) {
                return;
            }

            this.sheet.store();
            this.storySyncer.store();
        }
    }
}
