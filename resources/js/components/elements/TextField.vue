<template>
    <div class="text-field-container">
        <label class="flex-1 mdc-text-field mdc-text-field--filled" ref="field">
            <span class="mdc-text-field__ripple"></span>
            <input class="mdc-text-field__input" :aria-labelledby="id" :disabled="isDisabled" :readonly="readonly"
                   type="text" :name="id" :value="text" @input="textInput" @change="textChanged">
            <span class="mdc-floating-label" :id="id"
                  :class="{'mdc-floating-label--float-above': text.length}">{{ label }}</span>
            <span class="mdc-line-ripple"></span>
        </label>
    </div>
</template>

<script>
import AutoDisable from "../../mixins/AutoDisable";
import {MDCTextField} from "@material/textfield/component";

export default {
    emits: ['change', 'update:value'],
    mixins: [AutoDisable],
    props: {
        id: {
            type: String
        },
        label: {
            type: String,
            default: null
        },
        value: {
            type: String,
            default: 0
        },
        max: {
            type: Number,
            default: null
        },
        readonly: {
            type: Boolean,
            default: false
        },
    },
    data() {
        return {
            text: '',
            field: null
        }
    },
    mounted() {
        this.text = this.value;
        this.field = new MDCTextField(this.$refs['field']);
    },
    watch: {
        value: function (value) {
            this.text = value;
        },
        text: function () {
            this.validateText();
        }
    },
    methods: {
        textInput(e) {
            this.text = e.target.value;
        },
        textChanged() {
            this.$emit('change', this.text);
        },
        validateText() {
            if (this.text && this.max && this.text.length > this.max) {
                this.text = this.text.substr(0, this.max);
            }

            if (this.text !== this.value) {
                this.$emit('update:value', this.text);
            }
        },
        refresh() {
            if (this.field) {
                this.field.destroy();
            }
            this.field = new MDCTextField(this.$refs['field']);
        }
    }
}
</script>
