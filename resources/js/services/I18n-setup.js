// import axios from 'axios';
import reloadForNewBuild from "./app/reloadForNewBuild";

const loadedLanguages = ['en']; // our default language that is preloaded
// The backend stores 2-letter codes: 'br' is Brazilian Portuguese (not Breton), 'zh'/'tw' Simplified/Traditional Chinese.
const htmlLanguages = {br: 'pt-BR', zh: 'zh-Hans', tw: 'zh-Hant'};

export const languages = {
    'en': 'English',
    'fr': 'Français',
    'it': 'Italiano',
    'de': 'Deutsch',
    'es': 'Español',
    'pl': 'Polski',
    'ru': 'Pусский',
    'hu': 'Magyar',
    'pt': 'Português',
    'br': 'Português (Brasil)',
    'cs': 'Čeština',
    'ko': '한국어',
    'th': 'ไทย',
    'zh': '简体中文',
    'tw': '繁體中文',
};

function setI18nLanguage(lang) {
    i18n.locale = lang;
    app.$i18n.locale = lang;
    // axios.defaults.headers.common['Accept-Language'] = lang;
    document.querySelector('html').setAttribute('lang', htmlLanguages[lang] ?? lang);
    return lang;
}

export function loadLanguageAsync(lang) {
    // An unsupported language falls back to the preloaded one
    if (!Object.prototype.hasOwnProperty.call(languages, lang)) {
        lang = i18n.fallbackLocale;
    }

    // The language is the current one or was already loaded
    if (i18n.locale === lang || loadedLanguages.includes(lang)) {
        return Promise.resolve(setI18nLanguage(lang));
    }

    // If the language hasn't been loaded yet
    return import(/* webpackChunkName: "lang-[request]" */ `../lang/${lang}/${lang}.js`).then(
        messages => {
            i18n.setLocaleMessage(lang, messages.default);
            loadedLanguages.push(lang);
            return setI18nLanguage(lang);
        }
    ).catch(() => {
        reloadForNewBuild();
        return i18n.locale;
    })
}
