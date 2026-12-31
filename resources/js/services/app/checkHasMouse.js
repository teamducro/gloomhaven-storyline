export default function checkHasMouse($bus) {
    c('body').one('touchstart.test', (e) => {
        c('body').off('mousemove.test');
    }).one('mousemove.test', (e) => {
        $bus.$emit('has-mouse', true);
        // Listeners expect loaded scenarios; loading them emits this event as well.
        if (window.app?.scenarios) {
            $bus.$emit('scenarios-updated');
        }
    });
}
