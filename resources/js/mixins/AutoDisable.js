// Fields that are read-only for a read-only campaign unless `auto-disable` is turned off
export default {
    inject: ['appData'],
    props: {
        disabled: {
            type: Boolean,
            default: false
        },
        autoDisable: {
            type: Boolean,
            default: true
        }
    },
    computed: {
        isDisabled() {
            return this.disabled || (this.autoDisable && this.appData.read_only);
        }
    }
};
