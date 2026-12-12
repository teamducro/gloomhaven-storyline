<template>
    <material-select class="language-switch" :label="$t('Language')" :options="options"
                     :model-value="current" @update:model-value="changeLanguage">
        <template #selected>{{ flags[current] }} {{ languages[current] }}</template>
        <template #option="{option}"><span class="mr-6">{{ flags[option.value] }}</span> {{ option.label }}</template>
    </material-select>
</template>

<script>
import {loadLanguageAsync} from "../../services/I18n-setup";
import deviceSettings from "../../services/DeviceSettings";
import Helpers from "../../services/Helpers";
import UserRepository from "../../apiRepositories/UserRepository";
import {getInitialLanguage, languages} from "../../services/app/setInitialLanguage";

export default {
    data() {
        return {
            current: null,
            languages,
            flags: {
                'en': '🇺🇸',
                'fr': '🇫🇷',
                'it': '🇮🇹',
                'de': '🇩🇪',
                'es': '🇪🇸',
                'pl': '🇵🇱',
                'ru': '🇷🇺',
                'hu': '🇭🇺',
                'pt': '🇵🇹',
                'br': '🇧🇷',
                'cs': '🇨🇿',
                'ko': '🇰🇷',
                'th': '🇹🇭',
                'zh': '🇨🇳',
                'tw': '🇹🇼',
            },
            userRepository: new UserRepository,
        }
    },
    beforeMount() {
        this.setInitialLanguage();
    },
    mounted() {
        if (this.current !== window.i18n.locale) {
            loadLanguageAsync(this.current)
                .then(() => this.updateUserLanguage())
        }
    },
    computed: {
        options() {
            return Object.entries(this.languages).map(([value, label]) => ({value, label}));
        },
    },
    methods: {
        open() {
            document.querySelector('.language-switch .mdc-select__anchor').click();
        },
        changeLanguage(lang) {
            this.current = lang;
            loadLanguageAsync(this.current);
            deviceSettings.language.set(this.current);
            this.updateUserLanguage();
        },
        setInitialLanguage() {
            this.current = getInitialLanguage() || window.i18n.locale;
        },
        updateUserLanguage(wait = true) {
            if (Helpers.loggedIn() && typeof app.user?.lang === 'undefined' && wait === true) {
                setTimeout(() => this.updateUserLanguage(false), 500);
            } else if (Helpers.loggedIn() && app.user && app.user.lang !== this.current) {
                app.user.lang = this.current;
                this.userRepository.update(app.user);
            }
        }
    }
}
</script>
