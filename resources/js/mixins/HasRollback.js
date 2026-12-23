// Party sheet sections with a rollback button: it stays disabled while the page loads.
export default {
    props: {
        loading: {
            type: Boolean,
            default: false
        }
    },
    methods: {
        reset() {
            this.$refs['rollback']?.reset();
        }
    }
}
