export default class PreloadImage {
    handle(url) {
        let image = new Image();
        const baseUrl = import.meta.env.MIX_CDN_URL || '';
        image.src = baseUrl + this.webp(url);
        image.onerror = () => {
            image.src = baseUrl + url;
            image.onerror = null;
        };

        return new Promise((resolution, rejection) => {
            image.onload = () => {
                resolution(image.src.replace(baseUrl, ''));
            }
        });
    }

    webp(url) {
        return url.split('.').slice(0, -1) + '.webp';
    }
}
