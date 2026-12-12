<template>
    <div>
        <material-select class="font-switch mb-4" :label="$t('Font')" :options="options"
                         :model-value="settings.current" @update:model-value="selectFont"/>
        <checkbox-with-label id="font-apply-headers"
                             :label="$t('Apply font to headers')"
                             v-model:checked="settings.headers"
                             :auto-disable="false"
                             @change="changeFont"/>
        <checkbox-with-label id="font-apply-storyline"
                             :label="$t('Apply font to storyline')"
                             v-model:checked="settings.storyline"
                             :auto-disable="false"
                             @change="changeFont"/>
    </div>
</template>

<script>

import deviceSettings from "../../services/DeviceSettings";
import {applyFont, readFontSettings} from "../../services/app/getFont";

export default {
    data() {
        return {
            settings: {
                current: 'Nyala',
                headers: false,
                storyline: false
            },
            fonts: {
                'Nyala': 'Nyala',
                'Pirata One': 'Pirata One',
                'sans-serif': 'Sans Serif',
                'Arial': 'Arial',
                'Calibri': 'Calibri',
                'Moyenage': 'Moyenage'
            }
        }
    },
    beforeMount() {
        this.init();
    },
    computed: {
        options() {
            return Object.entries(this.fonts).map(([value, label]) => ({value, label, style: {'font-family': value}}));
        },
    },
    methods: {
        open() {
            document.querySelector('.font-switch .mdc-select__anchor').click();
        },
        selectFont(font) {
            // Ignore invalid fonts
            if (!this.validateFont(font)) {
                return;
            }

            this.settings.current = font;
            this.changeFont();
        },
        changeFont() {
            // Apply font and store it in local storage
            deviceSettings.font.set(this.settings);
            this.rerender();
        },
        init() {
            this.settings = readFontSettings();
            this.rerender();
        },
        validateFont(font) {
            return this.fonts.hasOwnProperty(font);
        },
        rerender() {
            applyFont(this.settings);
        },
    }
}
</script>

