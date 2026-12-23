import deviceSettings from "./DeviceSettings";

export default class ApiClient {
    useToken = true;
    token = null;

    async request(method, url, data = {}) {
        const options = {headers: await this.headers()};

        try {
            return ['get', 'delete', 'head'].includes(method)
                ? await window.axios[method](url, options)
                : await window.axios[method](url, data, options);
        } finally {
            // Reset after failures too, or the next request would reuse a shared campaign's token.
            this.withToken();
        }
    }

    async get(url) {
        return this.request('get', url);
    }

    async post(url, data) {
        return this.request('post', url, data);
    }

    async put(url, data) {
        return this.request('put', url, data);
    }

    async delete(url) {
        return this.request('delete', url);
    }

    async head(url) {
        return this.request('head', url);
    }

    async headers() {
        const headers = {Accept: 'application/json'};

        if (this.useToken) {
            const token = this.token || deviceSettings.token.get();
            if (token) {
                headers.Authorization = 'Bearer ' + token;
            }
        } else {
            await window.axios.get('/sanctum/csrf-cookie');
        }

        return headers;
    }

    withToken(token) {
        this.useToken = true;
        this.token = token;

        return this;
    }

    withoutToken() {
        this.useToken = false;

        return this;
    }
}
