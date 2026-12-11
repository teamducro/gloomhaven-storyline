<template>
    <transition name="fade">
        <div v-if="show" class="toast fixed right-0 bottom-0 mr-4 mb-4 z-1"
             @mouseover="hoverStart"
             @mouseleave="hoverEnd"
             @touchstart="hoverStart"
             @touchend="hoverEnd"
             @touchcancel="hoverEnd">
            <alert :type="success ? 'success' : 'error'">
                <span v-html="message"></span>
                <button v-if="action" type="button" class="ml-3 font-bold underline" data-test="toast-action"
                        @click="act">{{ action.label }}</button>
            </alert>
        </div>
    </transition>
</template>

<script>
export default {
    data() {
        return {
            message: '',
            show: false,
            success: true,
            // Optional {label, callback}, like Undo.
            action: null,
            timer: null,
            seconds: 5
        }
    },
    mounted() {
        this.$listen('toast', this.open)
    },
    methods: {
        open(message, isSuccess = true, action = null) {
            this.message = message;
            this.success = isSuccess;
            this.action = action;
            this.show = true;
            this.hoverStart();
            this.hoverEnd();
        },
        act() {
            this.show = false;
            this.action.callback();
        },
        hoverStart() {
            if (this.timer) {
                clearTimeout(this.timer);
            }
        },
        hoverEnd() {
            this.timer = setTimeout(() => {
                this.show = false;
            }, this.seconds * 1000);
        }
    }
}
</script>
