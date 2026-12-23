import deviceSettings from "./DeviceSettings";

export default {
    inProduction() {
        return import.meta.env.MODE === 'production';
    },
    loggedIn() {
        return typeof deviceSettings.token.get() === 'string'
    },
    isFloat(number) {
        return !Number.isInteger(parseFloat(number)) && isFinite(number)
    },
    isNumeric(number) {
        return !isNaN(parseFloat(number)) && isFinite(number)
    },
    nl2br(string) {
        if (typeof string === 'undefined' || string === null) {
            return '';
        }

        return (string + '').replace(/([^>\r\n]?)(\r\n|\n\r|\r|\n)/g, '$1<br/>$2');
    },
    removeQueryString() {
        history.replaceState({}, document.title, location.href.replace(location.search, ''));
    },
    isMac() {
        return window.navigator.platform.match("Mac");
    },
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    },
    makeArrayWithNumbers(length, start = 1) {
        return Array.from({length}, (_, i) => i + start);
    },
    sanitize(str) {
        return str.trim()
            .toLowerCase()
            .replaceAll('-', ' ')
            .replaceAll("'", '');
    }
}
