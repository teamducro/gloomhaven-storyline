// The ?join= token and the token of a /login/<id>/<token> link are credentials; keep them out of anything Sentry records.
const redactUrl = text => text.replace(/\?[^#\s]*/g, '').replace(/(\/login\/[^/?#\s]+\/)[^/?#\s"']+/gi, '$1[token]');

const redactKeys = (object, keys) => keys
    .filter(key => typeof object?.[key] === 'string')
    .forEach(key => object[key] = redactUrl(object[key]));

// What Sentry may drop and must redact. Drop by source, never by message: that hides our own errors too.
export default {
    // Component props (JoinSharedCampaign, ShareIcons) carry the token.
    attachProps: false,
    // Scripts that in-app browsers and extensions inject.
    denyUrls: [/^iabjs:\/\//, /^(chrome|moz|safari|safari-web)-extension:\/\//],
    beforeBreadcrumb(breadcrumb) {
        redactKeys(breadcrumb, ['message']);
        redactKeys(breadcrumb.data, ['from', 'to', 'url']);
        // The raw console arguments: the message has the same text, redacted.
        delete breadcrumb.data?.arguments;

        return breadcrumb;
    },
    beforeSend(event, hint) {
        // Offline requests are expected (offline-first, sync retries); online, a Network Error means the API is unreachable.
        if (navigator.onLine === false && hint.originalException?.message === 'Network Error') {
            return null;
        }
        redactKeys(event.request, ['url']);
        redactKeys(event.request?.headers, ['Referer']);
        // An error without a stack gets the page URL as the file name of its only frame.
        event.exception?.values?.flatMap(value => value.stacktrace?.frames || [])
            .forEach(frame => redactKeys(frame, ['filename']));

        return event;
    },
};
