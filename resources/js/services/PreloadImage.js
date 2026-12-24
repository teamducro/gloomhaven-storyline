export default class PreloadImage {
    // Resolves to the url that loaded, or null when neither the webp nor the original does (e.g. offline)
    handle(url) {
        let image = new Image();
        const baseUrl = import.meta.env.MIX_CDN_URL || '';
        image.src = baseUrl + this.webp(url);

        return new Promise(resolve => {
            image.onload = () => {
                resolve(image.src.replace(baseUrl, ''));
            };
            image.onerror = () => {
                image.onerror = () => resolve(null);
                image.src = baseUrl + url;
            };
        });
    }

    webp(url) {
        return url.split('.').slice(0, -1) + '.webp';
    }
}
