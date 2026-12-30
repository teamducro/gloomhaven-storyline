import store from "store/dist/store.modern";
import deviceSettings from "../DeviceSettings";
import {languages, loadLanguageAsync} from "../I18n-setup";

export function getInitialLanguage() {
    let lang = deviceSettings.language.get();

    // 'pt' used to be Brazilian Portuguese, before European Portuguese was added.
    if (!store.get('ptSplit')) {
        store.set('ptSplit', true);
        if (lang === 'pt') {
            lang = 'br';
            deviceSettings.language.set(lang);
        }
    }

    if (!lang) {
        const locale = browserLanguage(navigator.language);
        if (Object.prototype.hasOwnProperty.call(languages, locale)) {
            lang = locale;
            deviceSettings.language.set(lang);
        }
    }

    return lang;
}

export default function setInitialLanguage() {
    const initialLanguage = getInitialLanguage();
    if (initialLanguage !== window.i18n.fallbackLocale) {
        loadLanguageAsync(initialLanguage);
    }
}

function browserLanguage(locale) {
    if (locale === 'pt-BR') {
        return 'br';
    }
    if (/^zh-(TW|HK|MO|Hant)/.test(locale)) {
        return 'tw';
    }
    return locale.substring(0, 2);
}
