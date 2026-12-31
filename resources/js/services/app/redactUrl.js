// The ?join= token and the token of a /login/<id>/<token> link are credentials; keep them out of anything Sentry records.
export default function redactUrl(text) {
    return text.replace(/\?[^#]*/, '').replace(/(\/login\/[^/?#\s]+\/)[^/?#\s"']+/g, '$1[token]');
}
