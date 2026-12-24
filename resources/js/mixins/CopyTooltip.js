export default {
    methods: {
        // For a copy button: shows "Copied" for a moment after a click
        copyTooltip(targets) {
            return this.$tippy(targets, {
                trigger: 'click',
                // Not at creation: the language may still be loading
                onShow: tippy => {
                    tippy.setContent(this.$t('Copied'));
                },
                onShown(tippy) {
                    setTimeout(() => {
                        tippy.hide();
                    }, 1500);
                }
            });
        }
    }
};
