<template>
    <div ref="select" class="mdc-select mdc-select--filled w-full">
        <span v-if="hint" class="mdc-deprecated-list-item absolute z-1 pointer-events-none text-xs! -mt-2! text-white2-60!">
            {{ hint }}
        </span>
        <div class="mdc-select__anchor w-full" role="button" aria-haspopup="listbox" aria-expanded="false">
            <span class="mdc-select__ripple"></span>
            <span class="mdc-select__selected-text-container">
                <!-- MDC overwrites the first selected-text element; Vue renders the visible one -->
                <span class="mdc-select__selected-text" hidden></span>
                <span class="mdc-select__selected-text">
                    <slot name="selected" :option="selectedOption">{{ selectedOption?.label }}</slot>
                </span>
            </span>
            <select-dropdown-icon></select-dropdown-icon>
            <span v-if="label" class="mdc-floating-label mdc-floating-label--float-above">{{ label }}</span>
            <div class="mdc-line-ripple"></div>
        </div>

        <div class="mdc-select__menu mdc-menu mdc-menu-surface" style="min-width: 240px">
            <ul class="mdc-deprecated-list" role="listbox">
                <li v-for="option in options" :key="option.value" role="option" :data-value="option.value"
                    class="mdc-deprecated-list-item cursor-pointer whitespace-nowrap flex items-center"
                    :class="[option.class, {'mdc-deprecated-list-item--selected': option.value === modelValue}]"
                    :style="option.style"
                    :aria-selected="option.value === modelValue">
                    <span class="mdc-deprecated-list-item__ripple"></span>
                    <span class="mdc-deprecated-list-item__text">
                        <slot name="option" :option="option">{{ option.label }}</slot>
                    </span>
                    <slot name="after" :option="option"></slot>
                </li>
            </ul>
        </div>
    </div>
</template>

<script>
import {MDCSelect} from "@material/select/component";

// Controlled: it always shows modelValue, so a parent refuses a pick by not updating it.
export default {
    emits: ['update:modelValue'],
    props: {
        label: {type: String, default: null},
        // Small label inside the field, instead of the floating label
        hint: {type: String, default: null},
        // [{value, label, class?, style?}]
        options: {type: Array, default: () => []},
        modelValue: {type: String, default: ''},
    },
    data() {
        return {
            select: null,
        }
    },
    computed: {
        selectedOption() {
            return this.options.find(option => option.value === this.modelValue);
        },
    },
    mounted() {
        this.select = new MDCSelect(this.$refs['select']);
        this.sync();
        this.select.listen('MDCSelect:change', async () => {
            if (this.select.value === this.modelValue) {
                return;
            }
            this.$emit('update:modelValue', this.select.value);
            await this.$nextTick();
            this.sync();
        });
    },
    // Also runs after a modelValue change, as the template uses it
    updated() {
        // MDC caches the options, resync after Vue re-renders them
        this.select.layoutOptions();
        this.sync();
    },
    unmounted() {
        this.select?.destroy();
    },
    methods: {
        sync() {
            if (this.select && this.select.value !== this.modelValue) {
                this.select.setValue(this.modelValue, true);
            }
        },
    },
}
</script>
